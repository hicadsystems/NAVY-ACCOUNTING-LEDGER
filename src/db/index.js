'use strict';

const mysql = require('mysql2/promise');
const config = require('../config');

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
      waitForConnections: true,
      connectionLimit: config.db.connectionLimit,
      queueLimit: 0,
      charset: 'utf8mb4',
      // Return DATE columns directly as 'YYYY-MM-DD' strings (no timezone shift)
      dateStrings: ['DATE'],
      timezone: 'Z',
      // DECIMAL columns (and SUM, AVG) arrive as strings, so an amount never passes through a float:
      // work on it with src/shared/money.js. Never turn this on.
      decimalNumbers: false,
      multipleStatements: false,
    });
  }
  return pool;
}

// InnoDB has rolled the whole transaction back (deadlock), or a statement of it did not run (lock wait): the work
// can only be done again from the start.
const LOCK_FAILURES = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);
// connections whose transaction met one: every later statement is refused, so code that caught the error cannot go on
// and commit half of the work
const broken = new WeakMap();

/**
 * Execute a single parameterised SQL statement using `?` placeholders.
 * Pass `conn` when running inside `transaction()`.
 */
async function query(sql, params = [], conn = null) {
  if (conn && broken.has(conn)) throw broken.get(conn);
  const executor = conn || getPool();
  try {
    const [rows] = await executor.query(sql, params);
    return rows;
  } catch (err) {
    if (conn && LOCK_FAILURES.has(err.code)) broken.set(conn, err);
    throw err;
  }
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function runTransaction(callback) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const tx = {
      query: (sql, params = []) => query(sql, params, conn),
      connection: conn,
    };
    const result = await callback(tx);
    if (broken.has(conn)) throw broken.get(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {
      // Ignore rollback error so original error surfaces
    }
    throw err;
  } finally {
    broken.delete(conn);
    conn.release();
  }
}

/**
 * Run `callback(tx)` inside a single MySQL transaction.
 * `tx.query(sql, params)` binds every statement to the transaction connection.
 *
 * `attempts`: how many times the work may be tried when MySQL breaks a deadlock or a lock is waited for too long.
 * Each try starts again from nothing, so with more than one the callback must change only the database.
 */
async function transaction(callback, { attempts = 1 } = {}) {
  for (let tried = 1; ; tried += 1) {
    try {
      return await runTransaction(callback);
    } catch (err) {
      if (tried >= attempts || !LOCK_FAILURES.has(err.code)) throw err;
      // a short wait of uneven length, so two that met do not meet again
      await pause(tried * 15 + Math.floor(Math.random() * 35));
    }
  }
}

async function ping() {
  const conn = await getPool().getConnection();
  try {
    await conn.ping();
  } finally {
    conn.release();
  }
}

async function close() {
  if (pool) {
    const active = pool;
    pool = null;
    await active.end();
  }
}

module.exports = {
  getPool,
  query,
  transaction,
  ping,
  close,
};
