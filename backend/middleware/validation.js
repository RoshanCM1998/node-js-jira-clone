const Joi = require('joi');

const validate = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: errorMessage
      });
    }
    
    next();
  };
};

// User validation schemas
const userSchemas = {
  register: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    first_name: Joi.string().min(2).max(50).required(),
    last_name: Joi.string().min(2).max(50).required(),
    role: Joi.string().valid('admin', 'user').default('user')
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  updateProfile: Joi.object({
    first_name: Joi.string().min(2).max(50),
    last_name: Joi.string().min(2).max(50),
    email: Joi.string().email()
  }),

  changePassword: Joi.object({
    current_password: Joi.string().required(),
    new_password: Joi.string().min(6).required()
  }),

  resetPassword: Joi.object({
    email: Joi.string().email().required()
  }),

  confirmResetPassword: Joi.object({
    token: Joi.string().required(),
    new_password: Joi.string().min(6).required()
  })
};

// Board validation schemas
const boardSchemas = {
  create: Joi.object({
    name: Joi.string().min(3).max(100).required(),
    description: Joi.string().max(500).optional()
  }),

  update: Joi.object({
    name: Joi.string().min(3).max(100),
    description: Joi.string().max(500).allow('')
  })
};

// Column validation schemas
const columnSchemas = {
  create: Joi.object({
    name: Joi.string().min(2).max(50).required(),
    description: Joi.string().max(200).optional(),
    board_id: Joi.string().uuid().required(),
    color: Joi.string().pattern(/^#[0-9A-F]{6}$/i).optional()
  }),

  update: Joi.object({
    name: Joi.string().min(2).max(50),
    description: Joi.string().max(200).allow(''),
    color: Joi.string().pattern(/^#[0-9A-F]{6}$/i),
    position: Joi.number().integer().min(0)
  }),

  reorder: Joi.object({
    columns: Joi.array().items(
      Joi.object({
        id: Joi.string().uuid().required(),
        position: Joi.number().integer().min(0).required()
      })
    ).required()
  })
};

// Ticket validation schemas
const ticketSchemas = {
  create: Joi.object({
    title: Joi.string().min(3).max(200).required(),
    description: Joi.string().max(2000).optional(),
    board_id: Joi.string().uuid().required(),
    column_id: Joi.string().uuid().required(),
    assigned_to: Joi.string().uuid().optional(),
    priority: Joi.string().valid('low', 'medium', 'high', 'urgent').default('medium'),
    ticket_type: Joi.string().valid('task', 'bug', 'feature', 'improvement').default('task'),
    due_date: Joi.date().iso().optional(),
    estimated_hours: Joi.number().integer().min(0).optional(),
    labels: Joi.array().items(Joi.string()).optional()
  }),

  update: Joi.object({
    title: Joi.string().min(3).max(200),
    description: Joi.string().max(2000).allow(''),
    assigned_to: Joi.string().uuid().allow(null),
    priority: Joi.string().valid('low', 'medium', 'high', 'urgent'),
    ticket_type: Joi.string().valid('task', 'bug', 'feature', 'improvement'),
    due_date: Joi.date().iso().allow(null),
    estimated_hours: Joi.number().integer().min(0).allow(null),
    logged_hours: Joi.number().integer().min(0),
    labels: Joi.array().items(Joi.string())
  }),

  move: Joi.object({
    column_id: Joi.string().uuid().required(),
    position: Joi.number().integer().min(0).required()
  }),

  reorder: Joi.object({
    tickets: Joi.array().items(
      Joi.object({
        id: Joi.string().uuid().required(),
        position: Joi.number().integer().min(0).required()
      })
    ).required()
  })
};

module.exports = {
  validate,
  userSchemas,
  boardSchemas,
  columnSchemas,
  ticketSchemas
};