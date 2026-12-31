'use strict';

/* The funds' SQL. A fund's months are opened and closed by src/modules/periods; only the first is made here. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');

const FROM = `funds f
  LEFT JOIN fund_periods fp ON fp.open_fund_id = f.id
  LEFT JOIN main_accounts cm ON cm.id = f.contribution_main_id
  LEFT JOIN main_accounts lm ON lm.id = f.loan_main_id`;
const COLUMNS = `f.id, f.code, f.name, f.started_on, f.is_active, fp.period, f.contribution_main_id, f.contributions_due, f.loan_main_id,
  f.bank_account_id, f.trustee_account_id, f.income_account_id, f.interest_account_id, f.surplus_account_id,
  cm.code AS contribution_code, cm.name AS contribution_name, lm.code AS loan_code, lm.name AS loan_name`;

function filter(q) {
  if (!q) return { sql: '', params: [] };
  const like = `%${escapeLike(q)}%`;
  return { sql: 'WHERE f.code LIKE ? OR f.name LIKE ?', params: [like, like] };
}

async function count(q, conn = null) {
  const { sql, params } = filter(q);
  return (await db.query(`SELECT COUNT(*) AS n FROM funds f ${sql}`, params, conn))[0].n;
}

async function list(q, limit, offset, conn = null) {
  const { sql, params } = filter(q);
  return db.query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY f.name LIMIT ? OFFSET ?`, [...params, limit, offset], conn);
}

async function find(id, conn = null) {
  return (await db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE f.id = ?`, [id], conn))[0] || null;
}

/** The row as it is stored, for the audit trail; locked. */
async function lock(id, conn) {
  return (await db.query('SELECT * FROM funds WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
}

async function raw(id, conn) {
  return (await db.query('SELECT * FROM funds WHERE id = ?', [id], conn))[0] || null;
}

async function codeTaken(code, conn) {
  return (await db.query('SELECT 1 FROM funds WHERE code = ?', [code], conn)).length > 0;
}

async function nameTaken(name, exceptId, conn) {
  return (await db.query('SELECT 1 FROM funds WHERE name = ? AND id <> ?', [name, exceptId || 0], conn)).length > 0;
}

/** The chosen main accounts, held so that nothing is added under them meanwhile. */
async function lockMains(ids, conn) {
  if (!ids.length) return [];
  return db.query('SELECT m.id, m.code, m.name, m.is_active FROM main_accounts m WHERE m.id IN (?) ORDER BY m.id FOR UPDATE', [ids], conn);
}

/** Which of these main accounts have ordinary accounts under them: a Set of ids. */
async function withOrdinary(mainIds, conn) {
  if (!mainIds.length) return new Set();
  const rows = await db.query('SELECT DISTINCT main_id FROM accounts WHERE main_id IN (?) AND member_id IS NULL', [mainIds], conn);
  return new Set(rows.map((r) => r.main_id));
}

/** Funds other than `fundId` that use these main accounts for their members. */
async function controlOwners(mainIds, fundId, conn) {
  if (!mainIds.length) return [];
  return db.query(
    `SELECT f.name, f.contribution_main_id, f.loan_main_id FROM funds f
      WHERE f.id <> ? AND (f.contribution_main_id IN (?) OR f.loan_main_id IN (?))`,
    [fundId || 0, mainIds, mainIds],
    conn
  );
}

async function lockAccounts(ids, conn) {
  if (!ids.length) return [];
  return db.query('SELECT id, code, name, member_id, is_active FROM accounts WHERE id IN (?) ORDER BY id FOR UPDATE', [ids], conn);
}

async function hasMemberAccounts(fundId, mainId, conn) {
  return (await db.query('SELECT 1 FROM accounts WHERE fund_id = ? AND main_id = ? AND member_id IS NOT NULL LIMIT 1', [fundId, mainId], conn)).length > 0;
}

const FIELDS = ['name', 'contribution_main_id', 'contributions_due', 'loan_main_id', 'bank_account_id', 'trustee_account_id', 'income_account_id', 'interest_account_id', 'surplus_account_id'];

async function insert(code, startedOn, values, createdBy, conn) {
  const res = await db.query(
    `INSERT INTO funds (code, started_on, ${FIELDS.join(', ')}, created_by) VALUES (?, ?, ${FIELDS.map(() => '?').join(', ')}, ?)`,
    [code, startedOn, ...FIELDS.map((k) => values[k]), createdBy],
    conn
  );
  return res.insertId;
}

async function update(id, values, conn) {
  await db.query(`UPDATE funds SET ${FIELDS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...FIELDS.map((k) => values[k]), id], conn);
}

async function openFirstPeriod(fundId, period, createdBy, conn) {
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status, created_by) VALUES (?, ?, ?, 'open', ?)", [fundId, fundId, period, createdBy], conn);
}

/** The accounts the fund names, by id, for its details. */
async function accountNames(ids, conn = null) {
  if (!ids.length) return [];
  return db.query('SELECT id, code, name FROM accounts WHERE id IN (?)', [ids], conn);
}

async function rates(fundId, conn = null) {
  return db.query('SELECT id, from_period, interest, rate FROM fund_rates WHERE fund_id = ? ORDER BY from_period DESC, interest', [fundId], conn);
}

async function insertRate(fundId, r, createdBy, conn) {
  const res = await db.query('INSERT INTO fund_rates (fund_id, from_period, interest, rate, created_by) VALUES (?, ?, ?, ?, ?)', [fundId, r.from, r.interest, r.rate, createdBy], conn);
  return res.insertId;
}

/** How the fund collects its contributions, by the year each word of it applies from (contributions.rules.js, howIn). */
async function collections(fundId, conn = null) {
  return db.query('SELECT from_year, how, usual_month FROM fund_collections WHERE fund_id = ? ORDER BY from_year', [fundId], conn);
}

/** What is said from a year on takes the place of whatever was said of it and of later years. `row`: null when the years before say the same. */
async function setCollection(fundId, fromYear, row, createdBy, conn) {
  await db.query('DELETE FROM fund_collections WHERE fund_id = ? AND from_year >= ?', [fundId, fromYear], conn);
  if (row) await db.query('INSERT INTO fund_collections (fund_id, from_year, how, usual_month, created_by) VALUES (?, ?, ?, ?, ?)', [fundId, fromYear, row.how, row.usual, createdBy], conn);
}

/** What the form's dropdowns offer: main accounts of the first two classes, and every ordinary active account. */
async function choices(conn = null) {
  const mains = await db.query("SELECT id, code, name, is_active FROM main_accounts WHERE LEFT(code, 1) IN ('1', '2') ORDER BY code", [], conn);
  const accounts = await db.query('SELECT a.id, a.code, a.name, a.is_active FROM accounts a WHERE a.member_id IS NULL ORDER BY a.code', [], conn);
  return { mains, accounts };
}

module.exports = {
  count, list, find, lock, raw, codeTaken, nameTaken, lockMains, withOrdinary, controlOwners, lockAccounts, hasMemberAccounts,
  insert, update, openFirstPeriod, accountNames, rates, insertRate, collections, setCollection, choices,
};
