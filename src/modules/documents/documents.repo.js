'use strict';

/* The documents' SQL. Every query takes the fund and never leaves it out. The journal itself is the ledger's. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');
const { accountSql } = require('../ledger/ledger.api');

const { CODE, NAME, ORDER, JOIN, OF_FUND } = accountSql;
const CHUNK = 500;

// ---- lists ----

/** The list's conditions. An account in the search box is looked for by its code, then in the lines. */
function filter(fundId, { month, kind, status, q }) {
  const where = ['d.fund_id = ?'];
  const params = [fundId];
  if (month) { where.push('d.period = ?'); params.push(month); }
  if (kind) { where.push('d.kind = ?'); params.push(kind); }
  if (status) { where.push('d.status = ?'); params.push(status); }
  if (q) {
    const any = `%${escapeLike(q)}%`;
    where.push(`(d.number LIKE ? OR d.reference LIKE ? OR d.narration LIKE ?
      OR d.id IN (SELECT l.document_id FROM document_lines l JOIN accounts a ON a.id = l.account_id ${JOIN} WHERE ${CODE} LIKE ?))`);
    params.push(any, any, any, `${escapeLike(q)}%`);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

async function count(fundId, f, conn = null) {
  const { sql, params } = filter(fundId, f);
  return (await db.query(`SELECT COUNT(*) AS n FROM documents d ${sql}`, params, conn))[0].n;
}

async function list(fundId, f, limit, offset, conn = null) {
  const { sql, params } = filter(fundId, f);
  return db.query(
    `SELECT d.id, d.number, d.document_date, d.kind, d.narration, d.reference, d.total_debit, d.status
       FROM documents d ${sql} ORDER BY d.document_date DESC, d.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
    conn
  );
}

/** How many documents of the month and type stand at each status that waits for someone: { draft: 2, ... }. */
async function statusCounts(fundId, { month, kind }, conn = null) {
  const { sql, params } = filter(fundId, { month, kind });
  const rows = await db.query(`SELECT d.status, COUNT(*) AS n FROM documents d ${sql} AND d.status <> 'posted' GROUP BY d.status`, params, conn);
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

/** Documents waiting for a second person, the oldest first, with who entered them. */
async function waiting(fundId, limit, conn = null) {
  return db.query(
    `SELECT d.id, d.number, d.kind, d.narration, d.total_debit, d.entered_by, d.changed_by, ${personColumns('eu', 'entered_user')}
       FROM documents d ${personJoin('eu', 'd.entered_by')}
      WHERE d.fund_id = ? AND d.status = 'waiting' ORDER BY d.document_date, d.id LIMIT ?`,
    [fundId, limit],
    conn
  );
}

async function latestPosted(fundId, limit, conn = null) {
  return db.query(
    `SELECT d.id, d.number, d.kind, d.document_date, d.narration, d.total_debit FROM documents d
      WHERE d.fund_id = ? AND d.status IN ('posted', 'reversed') ORDER BY d.document_date DESC, d.id DESC LIMIT ?`,
    [fundId, limit],
    conn
  );
}

/** The documents behind these journal entries: Map of entry id to document id. */
async function byEntries(entryIds, conn = null) {
  if (!entryIds.length) return new Map();
  return new Map((await db.query('SELECT id, entry_id FROM documents WHERE entry_id IN (?)', [entryIds], conn)).map((d) => [d.entry_id, d.id]));
}

// ---- one document ----

const PEOPLE = [['eu', 'entered_user', 'd.entered_by'], ['cu', 'changed_user', 'd.changed_by'], ['su', 'sent_user', 'd.sent_by'], ['au', 'approved_user', 'd.approved_by'], ['ru', 'rejected_user', 'd.rejected_by']];

async function find(fundId, id, conn = null) {
  const rows = await db.query(
    `SELECT d.*, ${PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')},
            o.number AS original_number, r.id AS reversal_id, r.number AS reversal_number, r.status AS reversal_status
       FROM documents d ${PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')}
       LEFT JOIN documents o ON o.id = d.reverses_id
       LEFT JOIN documents r ON r.reverses_id = d.id
      WHERE d.id = ? AND d.fund_id = ?`,
    [id, fundId],
    conn
  );
  return rows[0] || null;
}

/** The row as it is stored, locked to the end of the transaction. */
async function lock(fundId, id, conn) {
  return (await db.query('SELECT * FROM documents WHERE id = ? AND fund_id = ? FOR UPDATE', [id, fundId], conn))[0] || null;
}

async function raw(id, conn) {
  return (await db.query('SELECT * FROM documents WHERE id = ?', [id], conn))[0] || null;
}

/** The document this one reverses. Set when it is made and never changed, so it may be read before the locks. */
async function reversesId(fundId, id, conn) {
  const rows = await db.query('SELECT reverses_id FROM documents WHERE id = ? AND fund_id = ? FOR SHARE', [id, fundId], conn);
  return rows[0] ? rows[0].reverses_id : null;
}

async function byRequestKey(key, conn = null) {
  return (await db.query('SELECT id, fund_id, entered_by FROM documents WHERE request_key = ?', [key], conn))[0] || null;
}

async function countLines(documentId, conn = null) {
  return (await db.query('SELECT COUNT(*) AS n FROM document_lines WHERE document_id = ?', [documentId], conn))[0].n;
}

async function lines(documentId, { limit = 1000000, offset = 0 } = {}, conn = null) {
  return db.query(
    `SELECT l.line_no, l.account_id, l.debit, l.credit, l.memo, ${CODE} AS code, ${NAME} AS name, a.is_active AND m.is_active AS active
       FROM document_lines l JOIN accounts a ON a.id = l.account_id ${JOIN}
      WHERE l.document_id = ? ORDER BY l.line_no LIMIT ? OFFSET ?`,
    [documentId, limit, offset],
    conn
  );
}

/** Whether a line is on this member's own account. */
async function touchesMember(documentId, memberId, conn = null) {
  const rows = await db.query(
    'SELECT 1 FROM document_lines l JOIN accounts a ON a.id = l.account_id WHERE l.document_id = ? AND a.member_id = ? LIMIT 1',
    [documentId, memberId],
    conn
  );
  return rows.length > 0;
}

// ---- the documents of a member ----

/*
 * Every document with a line on one of these members' accounts (a record joined to another is asked for with it),
 * whatever fund: the one list here that is not of a single fund, for the member's own record. Each row names its fund.
 */
const OF_MEMBERS = `FROM (SELECT l.document_id, SUM(l.debit) - SUM(l.credit) AS on_member
          FROM accounts a JOIN document_lines l ON l.account_id = a.id WHERE a.member_id IN (?) GROUP BY l.document_id) x
   JOIN documents d ON d.id = x.document_id JOIN funds f ON f.id = d.fund_id`;

async function countOfMembers(memberIds, conn = null) {
  return (await db.query(`SELECT COUNT(*) AS n ${OF_MEMBERS}`, [memberIds], conn))[0].n;
}

async function ofMembers(memberIds, { limit, offset }, conn = null) {
  return db.query(
    `SELECT d.id, d.number, d.document_date, d.kind, d.narration, d.reference, d.status, d.fund_id, f.name AS fund_name, x.on_member
       ${OF_MEMBERS} ORDER BY d.document_date DESC, d.id DESC LIMIT ? OFFSET ?`,
    [memberIds, limit, offset],
    conn
  );
}

// ---- writes ----

async function insert(d, conn) {
  const res = await db.query(
    `INSERT INTO documents (fund_id, kind, number, period, document_date, reference, narration, status, total_debit, total_credit,
       entered_by, entered_at, changed_by, sent_by, sent_at, reverses_id, reversal_reason, request_key, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), ?, ?, IF(? IS NULL, NULL, NOW()), ?, ?, ?, ?)`,
    [d.fundId, d.kind, d.number, d.period, d.date, d.reference, d.narration, d.status, d.debit, d.credit,
      d.enteredBy, d.enteredAt || null, d.changedBy || d.enteredBy, d.sentBy || null, d.sentBy || null, d.reversesId || null, d.reversalReason || null, d.requestKey || null, d.enteredBy],
    conn
  );
  return res.insertId;
}

async function insertLines(documentId, rows, conn) {
  const values = rows.map((l, i) => [documentId, i + 1, l.accountId, l.debit, l.credit, l.memo || null]);
  for (let i = 0; i < values.length; i += CHUNK) {
    await db.query('INSERT INTO document_lines (document_id, line_no, account_id, debit, credit, memo) VALUES ?', [values.slice(i, i + CHUNK)], conn);
  }
}

/** The lines of another document, debit for credit. */
async function insertOpposite(documentId, ofId, conn) {
  await db.query('INSERT INTO document_lines (document_id, line_no, account_id, debit, credit, memo) SELECT ?, line_no, account_id, credit, debit, memo FROM document_lines WHERE document_id = ?', [documentId, ofId], conn);
}

async function deleteLines(documentId, conn) {
  await db.query('DELETE FROM document_lines WHERE document_id = ?', [documentId], conn);
}

/** Saves an edit: the heading, the totals, who changed it, and its new status. What was rejected starts again. */
async function update(id, d, conn) {
  await db.query(
    `UPDATE documents SET period = ?, document_date = ?, reference = ?, narration = ?, total_debit = ?, total_credit = ?, status = ?,
            changed_by = ?, changed_at = NOW(), sent_by = ?, sent_at = IF(? IS NULL, NULL, NOW()), rejected_by = NULL, rejected_at = NULL, reject_reason = NULL, version = version + 1
      WHERE id = ?`,
    [d.period, d.date, d.reference, d.narration, d.debit, d.credit, d.status, d.changedBy, d.sentBy, d.sentBy, id],
    conn
  );
}

async function markSent(id, by, conn) {
  await db.query("UPDATE documents SET status = 'waiting', sent_by = ?, sent_at = NOW(), version = version + 1 WHERE id = ?", [by, id], conn);
}

async function markRejected(id, by, reason, conn) {
  await db.query("UPDATE documents SET status = 'rejected', rejected_by = ?, rejected_at = NOW(), reject_reason = ?, version = version + 1 WHERE id = ?", [by, reason, id], conn);
}

async function markPosted(id, by, entryId, conn) {
  await db.query("UPDATE documents SET status = 'posted', approved_by = ?, approved_at = NOW(), entry_id = ?, version = version + 1 WHERE id = ?", [by, entryId, id], conn);
}

async function markReversed(id, conn) {
  await db.query("UPDATE documents SET status = 'reversed', version = version + 1 WHERE id = ?", [id], conn);
}

async function remove(id, conn) {
  await db.query('DELETE FROM documents WHERE id = ?', [id], conn);
}

// ---- the accounts a line may name ----

/*
 * A bank account of the fund: the one named as its Bank Account on Fund Type, or an account it may post to under a main
 * account of the sub type Bank, which is how the old system knew one (its sub type 4). Takes the fund id once.
 */
const IS_BANK = "(a.id = (SELECT f.bank_account_id FROM funds f WHERE f.id = ?) OR (a.member_id IS NULL AND m.kind = 'Bank'))";

/** Which of these accounts, all of them the fund's own, are its bank accounts: their ids. */
async function banksAmong(fundId, ids, conn = null) {
  if (!ids.length) return [];
  return (await db.query(`SELECT a.id FROM accounts a ${JOIN} WHERE a.id IN (?) AND ${IS_BANK}`, [ids, fundId], conn)).map((a) => a.id);
}

/** Which of these accounts the fund may post to now. */
async function postable(fundId, ids, conn) {
  if (!ids.length) return [];
  return db.query(`SELECT a.id FROM accounts a ${JOIN} WHERE a.id IN (?) AND a.is_active = 1 AND m.is_active = 1 AND ${OF_FUND}`, [ids, fundId, fundId], conn);
}

/**
 * The account box's answers: ten at a time, by code or name. Every account of the fund; `usable` leaves out the
 * inactive ones, which can still be read about but not posted to.
 */
async function accountOptions(fundId, { q, usable, limit, offset }, conn = null) {
  const found = q ? accountSql.search(q) : null;
  return db.query(
    `SELECT a.id, ${CODE} AS code, ${NAME} AS name, a.is_active AND m.is_active AS active, ${IS_BANK} AS bank
       FROM accounts a ${JOIN}
      WHERE ${OF_FUND} ${usable ? 'AND a.is_active = 1 AND m.is_active = 1' : ''} ${found ? `AND ${found.sql}` : ''}
      ORDER BY ${ORDER} LIMIT ? OFFSET ?`,
    [fundId, fundId, fundId, ...(found ? found.params : []), limit, offset],
    conn
  );
}

async function accountOption(fundId, id, conn = null) {
  return (await db.query(`SELECT a.id, ${CODE} AS code, ${NAME} AS name FROM accounts a ${JOIN} WHERE a.id = ? AND ${OF_FUND}`, [id, fundId, fundId], conn))[0] || null;
}

async function fundBank(fundId, conn = null) {
  return (await db.query(`SELECT a.id, ${CODE} AS code, ${NAME} AS name FROM funds f JOIN accounts a ON a.id = f.bank_account_id ${JOIN} WHERE f.id = ?`, [fundId], conn))[0] || null;
}

module.exports = {
  count, list, byEntries, statusCounts, waiting, latestPosted, find, lock, raw, reversesId, byRequestKey, countLines, lines, touchesMember, countOfMembers, ofMembers,
  insert, insertLines, insertOpposite, deleteLines, update, markSent, markRejected, markPosted, markReversed, remove, postable, banksAmong, accountOptions, accountOption, fundBank,
};
