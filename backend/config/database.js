const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL;

const shouldUseSSL =
  process.env.DB_SSL === 'true' ||
  (connectionString && connectionString.includes('sslmode=require'));

const pool = new Pool({
  connectionString,
  ssl: shouldUseSSL ? { rejectUnauthorized: false } : false,
  max: 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]:', err.message);
});

/**
 * Execute a parameterized SQL query using the shared pool.
 * @param {string} text - Parameterized SQL statement
 * @param {Array} params - Positional parameter values
 */
async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Execute a callback inside an explicit PostgreSQL transaction.
 * Automatically commits on success and rolls back on error.
 * @param {Function} callback - Async function receiving a connected pg client
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query,
  withTransaction
};
