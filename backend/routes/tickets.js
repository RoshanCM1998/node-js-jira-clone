const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/connection');
const { authenticateToken } = require('../middleware/auth');
const { validate, ticketSchemas } = require('../middleware/validation');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// @route   GET /api/tickets/board/:boardId
// @desc    Get all tickets for a specific board
// @access  Private
router.get('/board/:boardId', async (req, res) => {
  try {
    const { boardId } = req.params;
    const { 
      page = 1, 
      limit = 50, 
      priority, 
      ticket_type, 
      assigned_to, 
      search 
    } = req.query;
    const offset = (page - 1) * limit;

    // Check if board exists
    const board = await db('boards').where({ id: boardId, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    let query = db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'assigned_user.first_name as assigned_first_name',
        'assigned_user.last_name as assigned_last_name',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.board_id', boardId)
      .where('tickets.is_active', true);

    // Apply filters
    if (priority) {
      query = query.where('tickets.priority', priority);
    }

    if (ticket_type) {
      query = query.where('tickets.ticket_type', ticket_type);
    }

    if (assigned_to) {
      query = query.where('tickets.assigned_to', assigned_to);
    }

    if (search) {
      query = query.where(function() {
        this.where('tickets.title', 'like', `%${search}%`)
          .orWhere('tickets.description', 'like', `%${search}%`);
      });
    }

    // Get total count for pagination
    const totalQuery = query.clone();
    const [{ count }] = await totalQuery.count('tickets.id as count');

    // Apply pagination and get results
    const tickets = await query
      .orderBy('tickets.created_at', 'desc')
      .limit(parseInt(limit))
      .offset(offset);

    res.json({
      success: true,
      data: {
        tickets,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalTickets: count,
          hasNext: offset + limit < count,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get tickets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching tickets'
    });
  }
});

// @route   GET /api/tickets/:id
// @desc    Get ticket by ID
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const ticket = await db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'boards.name as board_name',
        'assigned_user.first_name as assigned_first_name',
        'assigned_user.last_name as assigned_last_name',
        'assigned_user.email as assigned_email',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name',
        'created_user.email as created_email'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('boards', 'tickets.board_id', 'boards.id')
      .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.id', id)
      .where('tickets.is_active', true)
      .first();

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    res.json({
      success: true,
      data: { ticket }
    });
  } catch (error) {
    console.error('Get ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching ticket'
    });
  }
});

// @route   POST /api/tickets
// @desc    Create new ticket
// @access  Private
router.post('/', validate(ticketSchemas.create), async (req, res) => {
  try {
    const {
      title,
      description,
      board_id,
      column_id,
      assigned_to,
      priority,
      ticket_type,
      due_date,
      estimated_hours,
      labels
    } = req.body;
    const userId = req.user.id;

    // Validate board and column
    const [board, column] = await Promise.all([
      db('boards').where({ id: board_id, is_active: true }).first(),
      db('columns').where({ id: column_id, is_active: true }).first()
    ]);

    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    if (!column || column.board_id !== board_id) {
      return res.status(404).json({
        success: false,
        message: 'Column not found or does not belong to the specified board'
      });
    }

    // Validate assigned user if provided
    if (assigned_to) {
      const assignedUser = await db('users').where({ id: assigned_to, is_active: true }).first();
      if (!assignedUser) {
        return res.status(404).json({
          success: false,
          message: 'Assigned user not found'
        });
      }
    }

    // Get the next position in the column
    const [maxPosition] = await db('tickets')
      .max('position as max_position')
      .where({ column_id, is_active: true });

    const nextPosition = (maxPosition.max_position || -1) + 1;

    // Create ticket
    const ticketId = uuidv4();
    await db('tickets').insert({
      id: ticketId,
      title,
      description,
      board_id,
      column_id,
      assigned_to,
      created_by: userId,
      priority: priority || 'medium',
      ticket_type: ticket_type || 'task',
      position: nextPosition,
      due_date,
      estimated_hours,
      labels: labels ? JSON.stringify(labels) : null
    });

    // Get created ticket with all details
    const ticket = await db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'assigned_user.first_name as assigned_first_name',
        'assigned_user.last_name as assigned_last_name',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.id', ticketId)
      .first();

    res.status(201).json({
      success: true,
      message: 'Ticket created successfully',
      data: { ticket }
    });
  } catch (error) {
    console.error('Create ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating ticket'
    });
  }
});

// @route   PUT /api/tickets/:id
// @desc    Update ticket
// @access  Private
router.put('/:id', validate(ticketSchemas.update), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      assigned_to,
      priority,
      ticket_type,
      due_date,
      estimated_hours,
      logged_hours,
      labels
    } = req.body;

    // Check if ticket exists
    const ticket = await db('tickets').where({ id, is_active: true }).first();
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Validate assigned user if provided
    if (assigned_to) {
      const assignedUser = await db('users').where({ id: assigned_to, is_active: true }).first();
      if (!assignedUser) {
        return res.status(404).json({
          success: false,
          message: 'Assigned user not found'
        });
      }
    }

    // Build update object
    const updateData = {
      updated_at: new Date()
    };

    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (assigned_to !== undefined) updateData.assigned_to = assigned_to;
    if (priority !== undefined) updateData.priority = priority;
    if (ticket_type !== undefined) updateData.ticket_type = ticket_type;
    if (due_date !== undefined) updateData.due_date = due_date;
    if (estimated_hours !== undefined) updateData.estimated_hours = estimated_hours;
    if (logged_hours !== undefined) updateData.logged_hours = logged_hours;
    if (labels !== undefined) updateData.labels = labels ? JSON.stringify(labels) : null;

    // Update ticket
    await db('tickets').where({ id }).update(updateData);

    // Get updated ticket with all details
    const updatedTicket = await db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'assigned_user.first_name as assigned_first_name',
        'assigned_user.last_name as assigned_last_name',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.id', id)
      .first();

    res.json({
      success: true,
      message: 'Ticket updated successfully',
      data: { ticket: updatedTicket }
    });
  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating ticket'
    });
  }
});

// @route   POST /api/tickets/:id/move
// @desc    Move ticket to different column
// @access  Private
router.post('/:id/move', validate(ticketSchemas.move), async (req, res) => {
  try {
    const { id } = req.params;
    const { column_id, position } = req.body;

    // Check if ticket exists
    const ticket = await db('tickets').where({ id, is_active: true }).first();
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Check if target column exists and belongs to same board
    const targetColumn = await db('columns')
      .where({ id: column_id, is_active: true })
      .first();

    if (!targetColumn || targetColumn.board_id !== ticket.board_id) {
      return res.status(404).json({
        success: false,
        message: 'Target column not found or does not belong to the same board'
      });
    }

    await db.transaction(async (trx) => {
      const oldColumnId = ticket.column_id;
      const oldPosition = ticket.position;

      if (oldColumnId === column_id) {
        // Moving within the same column
        if (position > oldPosition) {
          // Moving down - shift tickets up
          await trx('tickets')
            .where({ column_id, is_active: true })
            .where('position', '>', oldPosition)
            .where('position', '<=', position)
            .decrement('position', 1);
        } else if (position < oldPosition) {
          // Moving up - shift tickets down
          await trx('tickets')
            .where({ column_id, is_active: true })
            .where('position', '>=', position)
            .where('position', '<', oldPosition)
            .increment('position', 1);
        }
      } else {
        // Moving to different column
        // Shift tickets in old column up
        await trx('tickets')
          .where({ column_id: oldColumnId, is_active: true })
          .where('position', '>', oldPosition)
          .decrement('position', 1);

        // Shift tickets in new column down
        await trx('tickets')
          .where({ column_id, is_active: true })
          .where('position', '>=', position)
          .increment('position', 1);
      }

      // Update the ticket
      await trx('tickets')
        .where({ id })
        .update({
          column_id,
          position,
          updated_at: new Date()
        });
    });

    // Get updated ticket
    const updatedTicket = await db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'assigned_user.first_name as assigned_first_name',
        'assigned_user.last_name as assigned_last_name',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.id', id)
      .first();

    res.json({
      success: true,
      message: 'Ticket moved successfully',
      data: { ticket: updatedTicket }
    });
  } catch (error) {
    console.error('Move ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error moving ticket'
    });
  }
});

// @route   POST /api/tickets/reorder
// @desc    Reorder tickets within a column
// @access  Private
router.post('/reorder', validate(ticketSchemas.reorder), async (req, res) => {
  try {
    const { tickets } = req.body;

    // Validate that all tickets exist and belong to the same column
    const ticketIds = tickets.map(ticket => ticket.id);
    const existingTickets = await db('tickets')
      .select('id', 'column_id')
      .whereIn('id', ticketIds)
      .where('is_active', true);

    if (existingTickets.length !== tickets.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more tickets not found'
      });
    }

    // Check if all tickets belong to the same column
    const columnIds = [...new Set(existingTickets.map(ticket => ticket.column_id))];
    if (columnIds.length > 1) {
      return res.status(400).json({
        success: false,
        message: 'All tickets must belong to the same column'
      });
    }

    // Update positions
    await db.transaction(async (trx) => {
      for (const ticket of tickets) {
        await trx('tickets')
          .where({ id: ticket.id })
          .update({
            position: ticket.position,
            updated_at: new Date()
          });
      }
    });

    res.json({
      success: true,
      message: 'Tickets reordered successfully'
    });
  } catch (error) {
    console.error('Reorder tickets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error reordering tickets'
    });
  }
});

// @route   DELETE /api/tickets/:id
// @desc    Delete ticket (soft delete)
// @access  Private
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Check if ticket exists
    const ticket = await db('tickets').where({ id, is_active: true }).first();
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    await db.transaction(async (trx) => {
      // Soft delete ticket
      await trx('tickets').where({ id }).update({
        is_active: false,
        updated_at: new Date()
      });

      // Reorder remaining tickets in the column
      await trx('tickets')
        .where({ column_id: ticket.column_id, is_active: true })
        .where('position', '>', ticket.position)
        .decrement('position', 1);
    });

    res.json({
      success: true,
      message: 'Ticket deleted successfully'
    });
  } catch (error) {
    console.error('Delete ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting ticket'
    });
  }
});

// @route   GET /api/tickets/user/:userId
// @desc    Get tickets assigned to a specific user
// @access  Private
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 20, status } = req.query;
    const offset = (page - 1) * limit;

    // Users can only view their own tickets unless they're admin
    if (req.user.role !== 'admin' && req.user.id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    let query = db('tickets')
      .select(
        'tickets.*',
        'columns.name as column_name',
        'columns.color as column_color',
        'boards.name as board_name',
        'created_user.first_name as created_first_name',
        'created_user.last_name as created_last_name'
      )
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .leftJoin('boards', 'tickets.board_id', 'boards.id')
      .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
      .where('tickets.assigned_to', userId)
      .where('tickets.is_active', true);

    // Filter by status if provided
    if (status) {
      query = query.whereIn('columns.name', status.split(','));
    }

    // Get total count for pagination
    const totalQuery = query.clone();
    const [{ count }] = await totalQuery.count('tickets.id as count');

    // Apply pagination and get results
    const tickets = await query
      .orderBy('tickets.created_at', 'desc')
      .limit(parseInt(limit))
      .offset(offset);

    res.json({
      success: true,
      data: {
        tickets,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalTickets: count,
          hasNext: offset + limit < count,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get user tickets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching user tickets'
    });
  }
});

module.exports = router;