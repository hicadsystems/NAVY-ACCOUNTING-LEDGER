'use strict';

/*
 * One at a time, whichever process of the app it is in: runs `work` holding a lock of MySQL's; when another holds it,
 * `busy()` answers instead. MySQL drops the lock by itself when this process dies, so a run that was cut off never
 * holds up the next.
 *
 *   await alone('members', () => theWork(), { busy: () => { throw conflict(...); } })
 *   await isBusy('members')
 *
 * The lock's name holds the database's: two of them on one server do not wait for each other.
 */
const crypto = require('crypto');
const db = require('../db');

async function lockName(what, conn = null) {
  const [{ name }] = await db.query('SELECT DATABASE() AS name', [], conn);
  return `${what.slice(0, 20)}:${crypto.createHash('sha1').update(`${name} ${what}`).digest('hex')}`;
}

async function alone(what, work, { busy }) {
  const conn = await db.getPool().getConnection();
  let lock = null;
  try {
    const name = await lockName(what, conn);
    const [{ ok }] = await db.query('SELECT GET_LOCK(?, 0) AS ok', [name], conn);
    if (ok !== 1) return await busy();
    lock = name;
    return await work();
  } finally {
    // a connection that will not let go of the lock is thrown away, which frees it
    if (lock) await db.query('SELECT RELEASE_LOCK(?)', [lock], conn).catch(() => conn.destroy());
    conn.release();
  }
}

async function isBusy(what) {
  const [{ free }] = await db.query('SELECT IS_FREE_LOCK(?) AS free', [await lockName(what)]);
  return free === 0;
}

module.exports = { alone, isBusy };
