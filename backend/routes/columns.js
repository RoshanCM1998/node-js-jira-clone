const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/connection');
const { authenticateToken } = require('../middleware/auth');
const { validate, columnSchemas } = require('../middleware/validation');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// @route   GET /api/columns/board/:boardId
// @desc    Get all columns for a specific board
// @access  Private
router.get('/board/:boardId', async (req, res) => {
  try {
    const { boardId } = req.params;

    // Check if board exists
    const board = await db('boards').where({ id: boardId, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Get columns for this board
    const columns = await db('columns')
      .select('*')
      .where({ board_id: boardId, is_active: true })
      .orderBy('position', 'asc');

    // Get ticket count for each column
    const columnsWithCounts = await Promise.all(
      columns.map(async (column) => {
        const [ticketCount] = await db('tickets')
          .count('* as count')
          .where({ column_id: column.id, is_active: true });

        return {
          ...column,
          ticket_count: ticketCount.count
        };
      })
    );

    res.json({
      success: true,
      data: { columns: columnsWithCounts }
    });
  } catch (error) {
    console.error('Get columns error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching columns'
    });
  }
});

// @route   GET /api/columns/:id
// @desc    Get column by ID with tickets
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Get column details
    const column = await db('columns')
      .select('*')
      .where({ id, is_active: true })
      .first();

    if (!column) {
      return res.status(404).json({
        success: false,
        message: 'Column not found'
      });
    }

    // Get tickets for this column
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
      .where({ column_id: id, is_active: true })
      .orderBy('position', 'asc');

    res.json({
      success: true,
      data: {
        column: {
          ...column,
          tickets
        }
      }
    });
  } catch (error) {
    console.error('Get column error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching column'
    });
  }
});

// @route   POST /api/columns
// @desc    Create new column
// @access  Private
router.post('/', validate(columnSchemas.create), async (req, res) => {
  try {
    const { name, description, board_id, color } = req.body;

    // Check if board exists
    const board = await db('boards').where({ id: board_id, is_active: true }).first();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: 'Board not found'
      });
    }

    // Get the next position
    const [maxPosition] = await db('columns')
      .max('position as max_position')
      .where({ board_id, is_active: true });

    const nextPosition = (maxPosition.max_position || -1) + 1;

    // Create column
    const columnId = uuidv4();
    await db('columns').insert({
      id: columnId,
      name,
      description,
      board_id,
      position: nextPosition,
      color: color || '#6B73FF'
    });

    // Get created column
    const column = await db('columns')
      .select('*')
      .where({ id: columnId })
      .first();

    res.status(201).json({
      success: true,
      message: 'Column created successfully',
      data: { column }
    });
  } catch (error) {
    console.error('Create column error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating column'
    });
  }
});

// @route   PUT /api/columns/:id
// @desc    Update column
// @access  Private
router.put('/:id', validate(columnSchemas.update), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, color, position } = req.body;

    // Check if column exists
    const column = await db('columns').where({ id, is_active: true }).first();
    if (!column) {
      return res.status(404).json({
        success: false,
        message: 'Column not found'
      });
    }

    // If position is being updated, handle reordering
    if (position !== undefined && position !== column.position) {
      await db.transaction(async (trx) => {
        const boardId = column.board_id;
        const oldPosition = column.position;
        const newPosition = position;

        if (newPosition > oldPosition) {
          // Moving column down - shift columns up
          await trx('columns')
            .where({ board_id: boardId, is_active: true })
            .where('position', '>', oldPosition)
            .where('position', '<=', newPosition)
            .increment('position', -1);
        } else {
          // Moving column up - shift columns down
          await trx('columns')
            .where({ board_id: boardId, is_active: true })
            .where('position', '>=', newPosition)
            .where('position', '<', oldPosition)
            .increment('position', 1);
        }

        // Update the column
        const updateData = {
          position: newPosition,
          updated_at: new Date()
        };

        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (color !== undefined) updateData.color = color;

        await trx('columns').where({ id }).update(updateData);
      });
    } else {
      // Simple update without position change
      const updateData = {
        updated_at: new Date()
      };

      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (color !== undefined) updateData.color = color;

      await db('columns').where({ id }).update(updateData);
    }

    // Get updated column
    const updatedColumn = await db('columns')
      .select('*')
      .where({ id })
      .first();

    res.json({
      success: true,
      message: 'Column updated successfully',
      data: { column: updatedColumn }
    });
  } catch (error) {
    console.error('Update column error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating column'
    });
  }
});

// @route   DELETE /api/columns/:id
// @desc    Delete column (soft delete)
// @access  Private
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Check if column exists
    const column = await db('columns').where({ id, is_active: true }).first();
    if (!column) {
      return res.status(404).json({
        success: false,
        message: 'Column not found'
      });
    }

    // Check if column has tickets
    const [ticketCount] = await db('tickets')
      .count('* as count')
      .where({ column_id: id, is_active: true });

    if (ticketCount.count > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete column with existing tickets. Please move or delete tickets first.'
      });
    }

    await db.transaction(async (trx) => {
      // Soft delete column
      await trx('columns').where({ id }).update({
        is_active: false,
        updated_at: new Date()
      });

      // Reorder remaining columns
      await trx('columns')
        .where({ board_id: column.board_id, is_active: true })
        .where('position', '>', column.position)
        .decrement('position', 1);
    });

    res.json({
      success: true,
      message: 'Column deleted successfully'
    });
  } catch (error) {
    console.error('Delete column error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting column'
    });
  }
});

// @route   POST /api/columns/reorder
// @desc    Reorder columns
// @access  Private
router.post('/reorder', validate(columnSchemas.reorder), async (req, res) => {
  try {
    const { columns } = req.body;

    // Validate that all columns exist and belong to the same board
    const columnIds = columns.map(col => col.id);
    const existingColumns = await db('columns')
      .select('id', 'board_id')
      .whereIn('id', columnIds)
      .where('is_active', true);

    if (existingColumns.length !== columns.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more columns not found'
      });
    }

    // Check if all columns belong to the same board
    const boardIds = [...new Set(existingColumns.map(col => col.board_id))];
    if (boardIds.length > 1) {
      return res.status(400).json({
        success: false,
        message: 'All columns must belong to the same board'
      });
    }

    // Update positions
    await db.transaction(async (trx) => {
      for (const column of columns) {
        await trx('columns')
          .where({ id: column.id })
          .update({
            position: column.position,
            updated_at: new Date()
          });
      }
    });

    // Get updated columns
    const updatedColumns = await db('columns')
      .select('*')
      .whereIn('id', columnIds)
      .orderBy('position', 'asc');

    res.json({
      success: true,
      message: 'Columns reordered successfully',
      data: { columns: updatedColumns }
    });
  } catch (error) {
    console.error('Reorder columns error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error reordering columns'
    });
  }
});

// @route   POST /api/columns/:id/move-tickets
// @desc    Move all tickets from one column to another
// @access  Private
router.post('/:id/move-tickets', async (req, res) => {
  try {
    const { id } = req.params;
    const { target_column_id } = req.body;

    if (!target_column_id) {
      return res.status(400).json({
        success: false,
        message: 'Target column ID is required'
      });
    }

    // Check if both columns exist
    const [sourceColumn, targetColumn] = await Promise.all([
      db('columns').where({ id, is_active: true }).first(),
      db('columns').where({ id: target_column_id, is_active: true }).first()
    ]);

    if (!sourceColumn || !targetColumn) {
      return res.status(404).json({
        success: false,
        message: 'Source or target column not found'
      });
    }

    // Check if columns belong to the same board
    if (sourceColumn.board_id !== targetColumn.board_id) {
      return res.status(400).json({
        success: false,
        message: 'Columns must belong to the same board'
      });
    }

    await db.transaction(async (trx) => {
      // Get tickets in source column
      const tickets = await trx('tickets')
        .select('id')
        .where({ column_id: id, is_active: true })
        .orderBy('position', 'asc');

      // Get the current max position in target column
      const [maxPosition] = await trx('tickets')
        .max('position as max_position')
        .where({ column_id: target_column_id, is_active: true });

      let nextPosition = (maxPosition.max_position || -1) + 1;

      // Move all tickets to target column
      for (const ticket of tickets) {
        await trx('tickets')
          .where({ id: ticket.id })
          .update({
            column_id: target_column_id,
            position: nextPosition++,
            updated_at: new Date()
          });
      }
    });

    res.json({
      success: true,
      message: 'All tickets moved successfully'
    });
  } catch (error) {
    console.error('Move tickets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error moving tickets'
    });
  }
});

module.exports = router;