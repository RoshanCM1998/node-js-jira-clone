exports.up = function(knex) {
  return knex.schema.createTable('columns', table => {
    table.uuid('id').primary().defaultTo(knex.raw('(lower(hex(randomblob(4))) || "-" || lower(hex(randomblob(2))) || "-4" || substr(lower(hex(randomblob(2))),2) || "-" || substr("89ab",abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || "-" || lower(hex(randomblob(6))))'));
    table.string('name').notNullable();
    table.text('description').nullable();
    table.uuid('board_id').references('id').inTable('boards').onDelete('CASCADE');
    table.integer('position').notNullable().defaultTo(0);
    table.string('color').defaultTo('#6B73FF');
    table.boolean('is_active').defaultTo(true);
    table.timestamps(true, true);
    
    // Ensure unique position per board
    table.unique(['board_id', 'position']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('columns');
};