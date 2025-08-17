require('dotenv').config();

module.exports = {
  development: {
    client: 'sqlite3',
    connection: {
      filename: './backend/database/jira_board.db'
    },
    migrations: {
      directory: './backend/database/migrations'
    },
    seeds: {
      directory: './backend/database/seeds'
    },
    useNullAsDefault: true
  },

  test: {
    client: 'sqlite3',
    connection: ':memory:',
    migrations: {
      directory: './backend/database/migrations'
    },
    seeds: {
      directory: './backend/database/seeds'
    },
    useNullAsDefault: true
  },

  production: {
    client: 'pg',
    connection: {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    },
    pool: {
      min: 2,
      max: 10
    },
    migrations: {
      directory: './backend/database/migrations'
    },
    seeds: {
      directory: './backend/database/seeds'
    }
  }
};