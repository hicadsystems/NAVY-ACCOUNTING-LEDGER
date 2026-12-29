'use strict';

/*
 * The one place that opens the connection to payroll's database (npm run check refuses any other). Its own settings
 * (PAYROLL_DB_* in .env), its own login that may only read the granted columns, two connections at most, and a limit
 * on how long anything may take.
 *
 *   withPayroll(work)   work(select) at one moment of payroll's data, in a read-only transaction;
 *                       select(sql, params) gives the rows, every value as text
 *
 * The pool is made for one reading and closed after it: payroll is read once a day.
 */
const fs = require('fs');
const mysql = require('mysql2/promise');
const config = require('../../config');

const CONNECT_MS = 10000;

/** A fault to tell people about in plain words: nothing of the driver's message, which may name the login. */
class PayrollFault extends Error {
  constructor(message, cause = null) {
    super(message);
    this.name = 'PayrollFault';
    this.reason = cause ? cause.code || cause.name : null;
  }
}

function tls() {
  const { tls: on, tlsCa } = config.payroll;
  if (!on) return undefined;
  return { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(tlsCa ? { ca: fs.readFileSync(tlsCa) } : {}) };
}

function open() {
  const p = config.payroll;
  if (!p.configured) throw new PayrollFault('The payroll connection is not set up on this server.');
  return mysql.createPool({
    host: p.host,
    port: p.port,
    user: p.user,
    password: config.payroll.password,
    database: p.database,
    ssl: tls(),
    allowPublicKeyRetrieval: p.allowPublicKeyRetrieval,
    connectionLimit: 2,
    connectTimeout: CONNECT_MS,
    charset: 'utf8mb4',
    multipleStatements: false,
    // the types of payroll's columns are not known: everything is taken as the text the server gives
    typeCast: (field) => field.string(),
  });
}

function faultOf(err) {
  if (err instanceof PayrollFault) return err;
  const code = err && err.code;
  if (code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_DBACCESS_DENIED_ERROR') return new PayrollFault('Payroll refused the login of this system.', err);
  if (code === 'ER_COLUMNACCESS_DENIED_ERROR' || code === 'ER_TABLEACCESS_DENIED_ERROR') return new PayrollFault('Payroll does not let this system read what it needs.', err);
  // going live, payroll puts whole tables in the place of others: a reading that began before finds them changed under it, or not there for a moment
  if (code === 'ER_TABLE_DEF_CHANGED' || code === 'ER_NO_SUCH_TABLE') return new PayrollFault('Payroll was publishing while it was being read. Try again in a moment.', err);
  if (code === 'ER_QUERY_TIMEOUT' || code === 'PROTOCOL_SEQUENCE_TIMEOUT') return new PayrollFault('Payroll took too long to answer.', err);
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'EHOSTUNREACH' || code === 'ETIMEDOUT' || code === 'PROTOCOL_CONNECTION_LOST' || code === 'ECONNRESET') return new PayrollFault('Payroll could not be reached.', err);
  return new PayrollFault('Payroll could not be read.', err);
}

async function withPayroll(work) {
  let pool = null;
  let conn = null;
  try {
    pool = open();
    conn = await pool.getConnection();
    const timeout = config.payroll.timeoutSeconds * 1000;
    // MySQL's own limit; a server without it still has the driver's, on every question below
    await conn.query('SET SESSION max_execution_time = ?', [timeout]).catch((err) => { if (err.code !== 'ER_UNKNOWN_SYSTEM_VARIABLE') throw err; });
    // one moment of the data for every table, and a login that turned out to be able to write still could not
    await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    const select = async (sql, params = []) => (await conn.query({ sql, values: params, timeout }))[0];
    const result = await work(select);
    await conn.query('ROLLBACK');
    return result;
  } catch (err) {
    throw faultOf(err);
  } finally {
    if (conn) conn.destroy();
    if (pool) await pool.end().catch(() => {});
  }
}

/** Whether .env names a payroll database at all. */
const isSetUp = () => config.payroll.configured;

module.exports = { isSetUp, withPayroll, PayrollFault };
