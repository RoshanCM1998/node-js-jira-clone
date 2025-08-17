exports.up = function(knex) {
  return knex.schema.createTable('tickets', table => {
    table.uuid('id').primary().defaultTo(knex.raw('(lower(hex(randomblob(4))) || "-" || lower(hex(randomblob(2))) || "-4" || substr(lower(hex(randomblob(2))),2) || "-" || substr("89ab",abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || "-" || lower(hex(randomblob(6))))'));
    table.string('title').notNullable();
    table.text('description').nullable();
    table.uuid('board_id').references('id').inTable('boards').onDelete('CASCADE');
    table.uuid('column_id').references('id').inTable('columns').onDelete('CASCADE');
    table.uuid('assigned_to').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.uuid('created_by').references('id').inTable('users').onDelete('CASCADE');
    table.enum('priority', ['low', 'medium', 'high', 'urgent']).defaultTo('medium');
    table.enum('ticket_type', ['task', 'bug', 'feature', 'improvement']).defaultTo('task');
    table.integer('position').notNullable().defaultTo(0);
    table.date('due_date').nullable();
    table.integer('estimated_hours').nullable();
    table.integer('logged_hours').defaultTo(0);
    table.json('labels').nullable(); // Store as JSON array
    table.json('attachments').nullable(); // Store file paths as JSON array
    table.boolean('is_active').defaultTo(true);
    table.timestamps(true, true);
    
    // Ensure unique position per column
    table.unique(['column_id', 'position']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('tickets');
};