'use strict';

/*
 * Settings: the values the business may change without a code change, kept in the `settings` table
 * (setting_key, value, description). A module adds its rows in its seed (INSERT IGNORE, so a value
 * someone has changed is never overwritten) and reads them here; nothing else reads the table.
 *
 *   const settings = require('../../shared/settings');
 *   const months = await settings.number('loans.max_months');     // throws when the row is missing
 *   const text = await settings.get('loans.rounding');
 *   const list = await settings.list('loans.');                   // [{ key, value, description }]
 *   await db.transaction((tx) => settings.set(tx, actor, 'loans.max_months', '24'));   // audited
 *
 * Values are text; number() refuses a value that is not a whole number, so a mistyped setting stops the
 * screen that needs it with a clear message instead of using a wrong rule. number() is for counts
 * (months, days), never for money: read an amount or a rate with get() and shared/money.js.
 */
const audit = require('../audit');
const { AppError } = require('../errors');
const repo = require('./settings.repo');

const settingError = (message) => new AppError(500, 'SETTING_INVALID', message);

async function get(key, conn = null) {
  const row = await repo.find(key, conn);
  if (!row) throw settingError(`The setting ${key} is missing. Run the seeds (npm run seed).`);
  return row.value;
}

async function number(key, conn = null) {
  const v = String(await get(key, conn)).trim();
  if (!/^-?\d+$/.test(v)) throw settingError(`The setting ${key} must be a whole number (it is "${v}").`);
  return Number.parseInt(v, 10);
}

async function list(prefix = '', conn = null) {
  return (await repo.all(prefix, conn)).map((r) => ({ key: r.setting_key, value: r.value, description: r.description, updatedAt: r.updated_at }));
}

/** Changes one setting inside the caller's transaction, with its audit row. */
async function set(tx, actor, key, value) {
  const before = await repo.find(key, tx.connection, true);
  if (!before) throw settingError(`The setting ${key} is missing.`);
  await repo.update(key, String(value), actor && actor.userId, tx.connection);
  const after = await repo.find(key, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'settings', recordId: key, before, after });
  return after.value;
}

module.exports = { get, number, list, set };
