const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/connection');
const { authenticateToken } = require('../middleware/auth');
const { validate, boardSchemas } = require('../middleware/validation');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// @route   GET /api/boards
// @desc    Get all boards
// @access  Private
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, search } = req.query;
    const offset = (page - 1) * limit;

    let query = db('boards')
      .select('boards.*', 'users.first_name', 'users.last_name')
      .leftJoin('users', 'boards.created_by', 'users.id')
      .where('boards.is_active', true);

    // Apply search filter
    if (search) {
      query = query.where('boards.name', 'like', `%${search}%`);
    }

    // Get total count for pagination
    const totalQuery = query.clone();
    const [{ count }] = await totalQuery.count('boards.id as count');

    // Apply pagination and get results
    const boards = await query
      .orderBy('boards.created_at', 'desc')
      .limit(parseInt(limit))
      .offset(offset);

    // Get column and ticket counts for each board
    const boardsWithCounts = await Promise.all(
      boards.map(async (board) => {
        const [columnCount] = await db('columns')
          .count('* as count')
          .where({ board_id: board.id, is_active: true });

        const [ticketCount] = await db('tickets')
          .count('* as count')
          .where({ board_id: board.id, is_active: true });

        return {
          ...board,
          column_count: columnCount.count,
          ticket_count: ticketCount.count
        };
      })
    );

    res.json({
      success: true,
      data: {
        boards: boardsWithCounts,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalBoards: count,
          hasNext: offset + limit < count,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get boards error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching boards'
    });
  }
});

// @route   GET /api/boards/:id
// @desc    Get board by ID with columns and tickets
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Get board details
    const board = await db('boards')
      .select('boards.*', 'users.first_name', 'users.last_name')
      .leftJoin('users', 'boards.created_by', 'users.id')
      .where('boards.id', id)
      .where('boards.is_active', true)
      .first();

    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Get columns for this board
    const columns = await db('columns')
      .select('*')
      .where({ board_id: id, is_active: true })
      .orderBy('position', 'asc');

    // Get tickets for each column
    const columnsWithTickets = await Promise.all(
      columns.map(async (column) => {
        const tickets = await db('tickets')
          .select(
            'tickets.*',
            'assigned_user.first_name as assigned_first_name',
            'assigned_user.last_name as assigned_last_name',
            'created_user.first_name as created_first_name',
            'created_user.last_name as created_last_name'
          )
          .leftJoin('users as assigned_user', 'tickets.assigned_to', 'assigned_user.id')
          .leftJoin('users as created_user', 'tickets.created_by', 'created_user.id')
          .where({ column_id: column.id, is_active: true })
          .orderBy('position', 'asc');

        return {
          ...column,
          tickets
        };
      })
    );

    res.json({
      success: true,
      data: {
        board: {
          ...board,
          columns: columnsWithTickets
        }
      }
    });
  } catch (error) {
    console.error('Get board error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching board'
    });
  }
});

// @route   POST /api/boards
// @desc    Create new board
// @access  Private
router.post('/', validate(boardSchemas.create), async (req, res) => {
  try {
    const { name, description } = req.body;
    const userId = req.user.id;

    // Create board
    const boardId = uuidv4();
    await db('boards').insert({
      id: boardId,
      name,
      description,
      created_by: userId
    });

    // Create default columns
    const defaultColumns = [
      { name: 'To Do', position: 0, color: '#6B73FF' },
      { name: 'In Progress', position: 1, color: '#FFB946' },
      { name: 'Review', position: 2, color: '#FF6B9D' },
      { name: 'Done', position: 3, color: '#4ECDC4' }
    ];

    const columnInserts = defaultColumns.map(column => ({
      id: uuidv4(),
      board_id: boardId,
      name: column.name,
      position: column.position,
      color: column.color
    }));

    await db('columns').insert(columnInserts);

    // Get created board with details
    const board = await db('boards')
      .select('boards.*', 'users.first_name', 'users.last_name')
      .leftJoin('users', 'boards.created_by', 'users.id')
      .where('boards.id', boardId)
      .first();

    res.status(201).json({
      success: true,
      message: 'Board created successfully',
      data: { board }
    });
  } catch (error) {
    console.error('Create board error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating board'
    });
  }
});

// @route   PUT /api/boards/:id
// @desc    Update board
// @access  Private
router.put('/:id', validate(boardSchemas.update), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    // Check if board exists
    const board = await db('boards').where({ id, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Update board
    const updateData = {
      updated_at: new Date()
    };

    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;

    await db('boards').where({ id }).update(updateData);

    // Get updated board
    const updatedBoard = await db('boards')
      .select('boards.*', 'users.first_name', 'users.last_name')
      .leftJoin('users', 'boards.created_by', 'users.id')
      .where('boards.id', id)
      .first();

    res.json({
      success: true,
      message: 'Board updated successfully',
      data: { board: updatedBoard }
    });
  } catch (error) {
    console.error('Update board error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating board'
    });
  }
});

// @route   DELETE /api/boards/:id
// @desc    Delete board (soft delete)
// @access  Private
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Check if board exists
    const board = await db('boards').where({ id, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Soft delete board and all related data
    await db.transaction(async (trx) => {
      // Soft delete board
      await trx('boards').where({ id }).update({
        is_active: false,
        updated_at: new Date()
      });

      // Soft delete columns
      await trx('columns').where({ board_id: id }).update({
        is_active: false,
        updated_at: new Date()
      });

      // Soft delete tickets
      await trx('tickets').where({ board_id: id }).update({
        is_active: false,
        updated_at: new Date()
      });
    });

    res.json({
      success: true,
      message: 'Board deleted successfully'
    });
  } catch (error) {
    console.error('Delete board error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting board'
    });
  }
});

// @route   GET /api/boards/:id/stats
// @desc    Get board statistics
// @access  Private
router.get('/:id/stats', async (req, res) => {
  try {
    const { id } = req.params;

    // Check if board exists
    const board = await db('boards').where({ id, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Get statistics
    const [totalTickets] = await db('tickets')
      .count('* as count')
      .where({ board_id: id, is_active: true });

    const ticketsByPriority = await db('tickets')
      .select('priority')
      .count('* as count')
      .where({ board_id: id, is_active: true })
      .groupBy('priority');

    const ticketsByType = await db('tickets')
      .select('ticket_type')
      .count('* as count')
      .where({ board_id: id, is_active: true })
      .groupBy('ticket_type');

    const ticketsByColumn = await db('tickets')
      .select('columns.name as column_name', 'columns.color')
      .count('tickets.id as count')
      .leftJoin('columns', 'tickets.column_id', 'columns.id')
      .where({ 'tickets.board_id': id, 'tickets.is_active': true })
      .groupBy('columns.id', 'columns.name', 'columns.color');

    res.json({
      success: true,
      data: {
        totalTickets: totalTickets.count,
        ticketsByPriority,
        ticketsByType,
        ticketsByColumn
      }
    });
  } catch (error) {
    console.error('Get board stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching board statistics'
    });
  }
});

module.exports = router;