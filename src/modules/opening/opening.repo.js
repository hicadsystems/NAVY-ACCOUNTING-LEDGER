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
    `SELECT l.row_no, l.account_id, l.debit, l.credit, ${CODE} AS code, ${NAME} AS name
       FROM opening_balance_lines l JOIN accounts a ON a.id = l.account_id ${JOIN} WHERE l.opening_id = ? ORDER BY l.row_no LIMIT ? OFFSET ?`,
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
  const res = await db.query("INSERT INTO opening_balances (fund_id, live_fund_id, file_name, status, total, entered_by, created_by) VALUES (?, ?, ?, 'waiting', ?, ?, ?)", [o.fundId, o.fundId, o.fileName, o.total, o.enteredBy, o.enteredBy], conn);
  return res.insertId;
}

async function insertLines(openingId, rows, conn) {
  const values = rows.map((r) => [openingId, r.rowNumber, r.accountId, r.debit, r.credit]);
  for (let i = 0; i < values.length; i += CHUNK) {
    await db.query('INSERT INTO opening_balance_lines (opening_id, row_no, account_id, debit, credit) VALUES ?', [values.slice(i, i + CHUNK)], conn);
  }
}

async function markLoaded(id, by, documentId, conn) {
  await db.query("UPDATE opening_balances SET status = 'loaded', decided_by = ?, decided_at = NOW(), document_id = ? WHERE id = ?", [by, documentId, id], conn);
}

async function markRejected(id, by, reason, conn) {
  await db.query("UPDATE opening_balances SET status = 'rejected', live_fund_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, id], conn);
}

module.exports = { live, countWaiting, lockLive, lastRejected, countLines, lines, accountsByCode, accountsToOffer, controls, touchesMember, insert, insertLines, markLoaded, markRejected };
