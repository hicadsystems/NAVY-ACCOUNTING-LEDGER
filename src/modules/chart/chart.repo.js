'use strict';

/* The chart's SQL. Balances come from the ledger (ledger.api.js), never from here. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { accountSql } = require('../ledger/ledger.api');

const { CODE, NAME, ORDER, JOIN } = accountSql;
const like = (q) => `%${escapeLike(q)}%`;
const one = async (sql, params, conn) => (await db.query(sql, params, conn))[0] || null;
const exists = async (sql, params, conn) => (await db.query(`${sql} LIMIT 1`, params, conn)).length > 0;

// ---- balance sheet lines ----

const lines = {
  all: (conn = null) => db.query('SELECT id, code, name FROM balance_sheet_lines ORDER BY code', [], conn),
  find: (id, conn = null) => one('SELECT * FROM balance_sheet_lines WHERE id = ?', [id], conn),
  lock: (id, conn) => one('SELECT * FROM balance_sheet_lines WHERE id = ? FOR UPDATE', [id], conn),
  insert: async (v, by, conn) => (await db.query('INSERT INTO balance_sheet_lines (code, name, created_by) VALUES (?, ?, ?)', [v.code, v.name, by], conn)).insertId,
  update: (id, v, conn) => db.query('UPDATE balance_sheet_lines SET name = ? WHERE id = ?', [v.name, id], conn),
  remove: (id, conn) => db.query('DELETE FROM balance_sheet_lines WHERE id = ?', [id], conn),
  inUse: (id, conn = null) => exists('SELECT 1 FROM main_accounts WHERE balance_sheet_line_id = ?', [id], conn),
};

// ---- main accounts ----

const MAIN = `m.id, m.code, m.name, m.kind, m.short_code, m.is_active, m.balance_sheet_line_id, l.code AS line_code, l.name AS line_name,
  EXISTS (SELECT 1 FROM funds f WHERE m.id IN (f.contribution_main_id, f.loan_main_id)) AS is_control`;
const MAIN_FROM = 'main_accounts m JOIN balance_sheet_lines l ON l.id = m.balance_sheet_line_id';
const mainFilter = (q) => (q ? { sql: 'WHERE m.code LIKE ? OR m.name LIKE ? OR m.short_code LIKE ?', params: [like(q), like(q), like(q)] } : { sql: '', params: [] });

const mains = {
  all: (conn = null) => db.query(`SELECT ${MAIN} FROM ${MAIN_FROM} ORDER BY m.code`, [], conn),
  count: async (q, conn = null) => (await one(`SELECT COUNT(*) AS n FROM main_accounts m ${mainFilter(q).sql}`, mainFilter(q).params, conn)).n,
  list: (q, limit, offset, conn = null) => db.query(`SELECT ${MAIN} FROM ${MAIN_FROM} ${mainFilter(q).sql} ORDER BY m.code LIMIT ? OFFSET ?`, [...mainFilter(q).params, limit, offset], conn),
  find: (id, conn = null) => one(`SELECT ${MAIN} FROM ${MAIN_FROM} WHERE m.id = ?`, [id], conn),
  lock: (id, conn) => one('SELECT * FROM main_accounts WHERE id = ? FOR UPDATE', [id], conn),
  raw: (id, conn) => one('SELECT * FROM main_accounts WHERE id = ?', [id], conn),
  /** The highest code of a class, locked so that two cannot be given the same next one. */
  highest: async (first, conn) => (await one('SELECT MAX(code) AS code FROM main_accounts WHERE code LIKE ? FOR UPDATE', [`${first}%`], conn)).code,
  insert: async (v, by, conn) => (await db.query('INSERT INTO main_accounts (code, name, kind, short_code, balance_sheet_line_id, created_by) VALUES (?, ?, ?, ?, ?, ?)', [v.code, v.name, v.kind, v.short_code, v.balance_sheet_line_id, by], conn)).insertId,
  update: (id, v, conn) => db.query('UPDATE main_accounts SET name = ?, kind = ?, short_code = ?, balance_sheet_line_id = ?, is_active = ? WHERE id = ?', [v.name, v.kind, v.short_code, v.balance_sheet_line_id, v.is_active, id], conn),
  remove: (id, conn) => db.query('DELETE FROM main_accounts WHERE id = ?', [id], conn),
  hasAccounts: (id, conn = null) => exists('SELECT 1 FROM accounts WHERE main_id = ?', [id], conn),
  /** The fund whose members' accounts hang on it, or null. */
  controlOf: async (id, conn = null) => one('SELECT f.id, f.name FROM funds f WHERE ? IN (f.contribution_main_id, f.loan_main_id)', [id], conn),
  /** A fund that names an account under it: { name, account }, or null. */
  fundUsing: async (id, conn = null) => one(
    `SELECT f.name, a.code AS account FROM funds f JOIN accounts a ON a.id IN (f.bank_account_id, f.trustee_account_id, f.income_account_id, f.interest_account_id, f.surplus_account_id)
      WHERE a.main_id = ? LIMIT 1`,
    [id],
    conn
  ),
};

// ---- accounts ----

const accountFilter = (q) => (q ? { sql: 'AND (a.code LIKE ? OR a.name LIKE ?)', params: [like(q), like(q)] } : { sql: '', params: [] });

const accounts = {
  count: async (q, conn = null) => (await one(`SELECT COUNT(*) AS n FROM accounts a WHERE a.member_id IS NULL ${accountFilter(q).sql}`, accountFilter(q).params, conn)).n,
  list: (q, limit, offset, conn = null) => db.query(`SELECT a.id, a.code, a.name, a.is_active, m.code AS main_code, m.kind, l.name AS line_name
    FROM accounts a ${JOIN} JOIN balance_sheet_lines l ON l.id = m.balance_sheet_line_id WHERE a.member_id IS NULL ${accountFilter(q).sql} ORDER BY a.code LIMIT ? OFFSET ?`, [...accountFilter(q).params, limit, offset], conn),
  find: (id, conn = null) => one(`SELECT a.id, a.main_id, a.code, a.name, a.is_active, m.code AS main_code, m.name AS main_name FROM accounts a ${JOIN} WHERE a.id = ? AND a.member_id IS NULL`, [id], conn),
  lock: (id, conn) => one('SELECT * FROM accounts WHERE id = ? AND member_id IS NULL FOR UPDATE', [id], conn),
  raw: (id, conn) => one('SELECT * FROM accounts WHERE id = ?', [id], conn),
  highest: async (mainId, conn) => (await one('SELECT MAX(serial) AS n FROM accounts WHERE main_id = ? FOR UPDATE', [mainId], conn)).n || 0,
  /** The highest serial under each main account: Map of main account id to serial. */
  highestByMain: async (conn = null) => new Map((await db.query('SELECT main_id, MAX(serial) AS n FROM accounts WHERE serial IS NOT NULL GROUP BY main_id', [], conn)).map((r) => [r.main_id, r.n])),
  insert: async (v, by, conn) => (await db.query('INSERT INTO accounts (main_id, serial, code, name, created_by) VALUES (?, ?, ?, ?, ?)', [v.main_id, v.serial, v.code, v.name, by], conn)).insertId,
  update: (id, v, conn) => db.query('UPDATE accounts SET name = ?, is_active = ? WHERE id = ?', [v.name, v.is_active, id], conn),
  remove: (id, conn) => db.query('DELETE FROM accounts WHERE id = ?', [id], conn),
  /** Whether a document or an opening balances file has it. */
  onPaper: async (id, conn = null) => (await exists('SELECT 1 FROM document_lines WHERE account_id = ?', [id], conn)) || exists('SELECT 1 FROM opening_balance_lines WHERE account_id = ?', [id], conn),
  /** The first fund that names it, with what for: { name, purpose }, or null. */
  fundUse: (id, conn = null) => one(
    `SELECT f.name, CASE ? WHEN f.bank_account_id THEN 'bank account' WHEN f.trustee_account_id THEN 'trustee account' WHEN f.income_account_id THEN 'income account'
                          WHEN f.interest_account_id THEN 'interest account' ELSE 'surplus account' END AS purpose
       FROM funds f WHERE ? IN (f.bank_account_id, f.trustee_account_id, f.income_account_id, f.interest_account_id, f.surplus_account_id) ORDER BY f.name LIMIT 1`,
    [id, id],
    conn
  ),
};

// ---- members' accounts of one fund ----

const memberFilter = (q) => { if (!q) return { sql: '', params: [] }; const s = accountSql.search(q); return { sql: `AND ${s.sql}`, params: s.params }; };
const members = {
  count: async (fundId, q, conn = null) => (await one(`SELECT COUNT(*) AS n FROM accounts a ${JOIN} WHERE a.fund_id = ? AND a.member_id IS NOT NULL ${memberFilter(q).sql}`, [fundId, ...memberFilter(q).params], conn)).n,
  list: (fundId, q, limit, offset, conn = null) => db.query(`SELECT a.id, a.member_id, ${CODE} AS code, ${NAME} AS name FROM accounts a ${JOIN} WHERE a.fund_id = ? AND a.member_id IS NOT NULL ${memberFilter(q).sql} ORDER BY ${ORDER} LIMIT ? OFFSET ?`, [fundId, ...memberFilter(q).params, limit, offset], conn),
  /** The fund's control main accounts: [{ code, name }]. */
  controls: (fundId, conn = null) => db.query('SELECT m.code, m.name FROM funds f JOIN main_accounts m ON m.id IN (f.contribution_main_id, f.loan_main_id) WHERE f.id = ? ORDER BY m.code', [fundId], conn),
};

const funds = (conn = null) => db.query('SELECT id, name FROM funds WHERE is_active = 1 ORDER BY name', [], conn);

module.exports = { lines, mains, accounts, members, funds };
