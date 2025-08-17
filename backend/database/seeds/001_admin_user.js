const bcrypt = require('bcryptjs');

exports.seed = function(knex) {
  // Deletes ALL existing entries
  return knex('users').del()
    .then(function () {
      // Hash the default admin password
      const hashedPassword = bcrypt.hashSync('admin123', 12);
      
      // Inserts seed entries
      return knex('users').insert([
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          email: 'admin@jiraboard.com',
          password: hashedPassword,
          first_name: 'Admin',
          last_name: 'User',
          role: 'admin',
          is_active: true
        },
        {
          id: '550e8400-e29b-41d4-a716-446655440001',
          email: 'user@jiraboard.com',
          password: bcrypt.hashSync('user123', 12),
          first_name: 'Regular',
          last_name: 'User',
          role: 'user',
          is_active: true
        }
      ]);
    });
};