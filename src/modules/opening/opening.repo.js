'use strict';

/*
 * Opening balances' SQL. live_fund_id is what makes "loaded once" true in the database: the fund until the file is
 * rejected, NULL then. The table's own check refuses a write that forgets it.
 */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');
const { accountSql } = require('../ledger/ledger.api');

const { CODE, NAME, ORDER, JOIN, OF_FUND } = accountSql;
const CHUNK = 500;
// a batch of payroll's shows first what a person has to look at: the fund's own balance, the unnamed sum, what the office added
const FIRST = "FIELD(l.part, 'own', 'unnamed', 'office', 'file', 'member')";

/** The file that waits or is loaded, or null. */
async function live(fundId, conn = null) {
  return (await db.query(
    `SELECT o.*, d.number AS document_number, d.document_date, ${personColumns('e', 'entered')}, ${personColumns('a', 'approved')}
       FROM opening_balances o LEFT JOIN documents d ON d.id = o.document_id ${personJoin('e', 'o.entered_by')} ${personJoin('a', 'o.decided_by')}
      WHERE o.live_fund_id = ?`,
    [fundId],
    conn
  ))[0] || null;
}

async function countWaiting(fundId, conn = null) {
  return (await db.query("SELECT COUNT(*) AS n FROM opening_balances WHERE live_fund_id = ? AND status = 'waiting'", [fundId], conn))[0].n;
}

async function lockLive(fundId, conn) {
  return (await db.query('SELECT * FROM opening_balances WHERE live_fund_id = ? FOR UPDATE', [fundId], conn))[0] || null;
}

/** The last one rejected, to say why. */
async function lastRejected(fundId, conn = null) {
  return (await db.query(
    `SELECT o.file_name, o.reason, o.decided_at, ${personColumns('a', 'decided')} FROM opening_balances o ${personJoin('a', 'o.decided_by')}
      WHERE o.fund_id = ? AND o.status = 'rejected' ORDER BY o.id DESC LIMIT 1`,
    [fundId],
    conn
  ))[0] || null;
}

async function countLines(openingId, conn = null) {
  return (await db.query('SELECT COUNT(*) AS n FROM opening_balance_lines WHERE opening_id = ?', [openingId], conn))[0].n;
}

async function lines(openingId, { limit = 1000000, offset = 0 } = {}, conn = null) {
  return db.query(
    `SELECT l.id, l.row_no, l.account_id, l.part, l.debit, l.credit, ${CODE} AS code, ${NAME} AS name
       FROM opening_balance_lines l JOIN accounts a ON a.id = l.account_id ${JOIN} WHERE l.opening_id = ? ORDER BY ${FIRST}, l.row_no LIMIT ? OFFSET ?`,
    [openingId, limit, offset],
    conn
  );
}

/** The ordinary accounts by code, and whether this fund may post to them. */
async function accountsByCode(fundId, codes, conn = null) {
  if (!codes.length) return [];
  return db.query(
    `SELECT a.id, a.code, a.name, a.is_active AND m.is_active AS active, (${OF_FUND}) AS of_fund FROM accounts a ${JOIN} WHERE a.code IN (?)`,
    [fundId, fundId, codes],
    conn
  );
}

/** The ordinary accounts this fund may post to now, for the template's list: [{ code, name }]. */
async function accountsToOffer(fundId, conn = null) {
  return db.query(
    `SELECT a.code, a.name FROM accounts a ${JOIN} WHERE a.member_id IS NULL AND a.is_active = 1 AND m.is_active = 1 AND ${OF_FUND} ORDER BY ${ORDER}`,
    [fundId, fundId],
    conn
  );
}

/** The main accounts members' accounts hang on, in any fund: [{ fund_id, code, name, type }]. */
async function controls(conn = null) {
  return db.query(
    `SELECT f.id AS fund_id, m.code, m.name, m.is_active AS active, IF(m.id = f.loan_main_id, 'loan', 'contribution') AS type
       FROM funds f JOIN main_accounts m ON m.id IN (f.contribution_main_id, f.loan_main_id)`,
    [],
    conn
  );
}

/** Whether a line is on this member's own account. */
async function touchesMember(openingId, memberId, conn = null) {
  return (await db.query('SELECT 1 FROM opening_balance_lines l JOIN accounts a ON a.id = l.account_id WHERE l.opening_id = ? AND a.member_id = ? LIMIT 1', [openingId, memberId], conn)).length > 0;
}

async function insert(o, conn) {
  const res = await db.query("INSERT INTO opening_balances (fund_id, live_fund_id, file_name, origin, figures_hash, status, total, entered_by, created_by) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?, ?)", [o.fundId, o.fundId, o.fileName, o.origin || 'file', o.hash || null, o.total, o.enteredBy, o.enteredBy], conn);
  return res.insertId;
}

async function insertLines(openingId, rows, conn) {
  const values = rows.map((r) => [openingId, r.rowNumber, r.accountId, r.part || 'file', r.by || null, r.debit, r.credit]);
  for (let i = 0; i < values.length; i += CHUNK) {
    await db.query('INSERT INTO opening_balance_lines (opening_id, row_no, account_id, part, entered_by, debit, credit) VALUES ?', [values.slice(i, i + CHUNK)], conn);
  }
}

async function markLoaded(id, by, documentId, conn) {
  await db.query("UPDATE opening_balances SET status = 'loaded', decided_by = ?, decided_at = NOW(), document_id = ? WHERE id = ?", [by, documentId, id], conn);
}

async function markRejected(id, by, reason, conn) {
  await db.query("UPDATE opening_balances SET status = 'rejected', live_fund_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, id], conn);
}

// ---- a batch worked out from payroll's history (opening.history.js) ----

/** The fund's accounts a batch needs: { period, contribution_main_id, loan_main_id, surplus_account_id, ... }. */
const fundAccounts = async (fundId, conn = null) => (await db.query(
  `SELECT f.id, f.code, f.name, f.is_active, f.contribution_main_id, f.loan_main_id, f.surplus_account_id, p.period
     FROM funds f LEFT JOIN fund_periods p ON p.open_fund_id = f.id WHERE f.id = ?`, [fundId], conn
))[0] || null;
/** An ordinary account, and whether this fund may have it. */
const ordinary = async (fundId, accountId, conn) => (await db.query(
  `SELECT a.id, a.code, a.name, a.is_active AND m.is_active AS active, (${OF_FUND}) AS of_fund FROM accounts a ${JOIN} WHERE a.id = ? AND a.member_id IS NULL`, [fundId, fundId, accountId], conn
))[0] || null;
const sums = async (openingId, conn) => (await db.query('SELECT COALESCE(SUM(debit), 0.00) AS debit, COALESCE(SUM(credit), 0.00) AS credit FROM opening_balance_lines WHERE opening_id = ?', [openingId], conn))[0];
/** What each part comes to: [{ part, debits, debit, credits, credit }], how many lines and how much on each side. */
const byPart = (openingId, conn = null) => db.query(
  'SELECT part, SUM(debit > 0) AS debits, SUM(debit) AS debit, SUM(credit > 0) AS credits, SUM(credit) AS credit FROM opening_balance_lines WHERE opening_id = ? GROUP BY part', [openingId], conn
);
const removeParts = (openingId, parts, conn) => db.query('DELETE FROM opening_balance_lines WHERE opening_id = ? AND part IN (?)', [openingId, parts], conn);
const removeLine = (id, conn) => db.query('DELETE FROM opening_balance_lines WHERE id = ?', [id], conn);
const hasAccount = async (openingId, accountId, conn) => (await db.query('SELECT 1 FROM opening_balance_lines WHERE opening_id = ? AND account_id = ? LIMIT 1', [openingId, accountId], conn)).length > 0;
const nextRow = async (openingId, from, below, conn) => (await db.query('SELECT COALESCE(MAX(row_no) + 1, ?) AS n FROM opening_balance_lines WHERE opening_id = ? AND row_no >= ? AND row_no < ?', [from, openingId, from, below], conn))[0].n;
const officeLine = async (openingId, id, conn) => (await db.query(`SELECT l.id, l.debit, l.credit, ${CODE} AS code FROM opening_balance_lines l JOIN accounts a ON a.id = l.account_id ${JOIN} WHERE l.opening_id = ? AND l.id = ? AND l.part = 'office'`, [openingId, id], conn))[0] || null;
const touch = (id, total, conn) => db.query('UPDATE opening_balances SET total = ?, version = version + 1 WHERE id = ?', [total, id], conn);
const renew = (id, { name, hash }, conn) => db.query('UPDATE opening_balances SET file_name = ?, figures_hash = ? WHERE id = ?', [name, hash, id], conn);

const addHand = (openingId, userId, conn) => db.query('INSERT INTO opening_hands (opening_id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)', [openingId, userId], conn);
const hadAHand = async (openingId, userId, conn = null) => (await db.query('SELECT 1 FROM opening_hands WHERE opening_id = ? AND user_id = ?', [openingId, userId], conn)).length > 0;

const LOAN = ['member_id', 'type_id', 'number', 'amount', 'rate', 'months', 'owed', 'effective_on', 'first_period', 'batch', 'remarks'];
async function insertLoans(openingId, rows, conn) {
  const values = rows.map((l) => [openingId, l.memberId, l.typeId, l.number || null, l.amount, l.rate, l.months, l.owed, l.effectiveOn, l.firstPeriod, l.batch || '', l.remarks || '']);
  for (let i = 0; i < values.length; i += CHUNK) await db.query(`INSERT INTO opening_loans (opening_id, ${LOAN.join(', ')}) VALUES ?`, [values.slice(i, i + CHUNK)], conn);
}
const removeLoans = (openingId, conn) => db.query('DELETE FROM opening_loans WHERE opening_id = ?', [openingId], conn);
const loans = (openingId, conn = null) => db.query(`SELECT ${LOAN.join(', ')} FROM opening_loans WHERE opening_id = ? ORDER BY id`, [openingId], conn);
const countLoans = async (openingId, conn = null) => (await db.query('SELECT COUNT(*) AS n FROM opening_loans WHERE opening_id = ?', [openingId], conn))[0].n;
/** The loans that wait of a record joined to another go with it (members.settle.js). */
const giveWaitingLoans = (fromId, toId, conn) => db.query('UPDATE opening_loans SET member_id = ? WHERE member_id = ?', [toId, fromId], conn);

module.exports = {
  fundAccounts, ordinary, sums, byPart, removeParts, removeLine, hasAccount, nextRow, officeLine, touch, renew, addHand, hadAHand, insertLoans, removeLoans, loans, countLoans, giveWaitingLoans,
  live, countWaiting, lockLive, lastRejected, countLines, lines, accountsByCode, accountsToOffer, controls, touchesMember, insert, insertLines, markLoaded, markRejected,
};
