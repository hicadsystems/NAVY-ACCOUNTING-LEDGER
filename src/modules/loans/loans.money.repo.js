'use strict';

/*
 * The SQL of what came for loans: each member's loan account in a fund (loan_standings), the receipts, and how they are divided.
 * Everything a division is worked out from is read with a lock, so it is what stands now and not what stood when the transaction began.
 */
const db = require('../../db');

const CHUNK = 1000;
const chunks = (list) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));
/** One query for each thousand ids, their rows together. */
async function inParts(ids, of) {
  const rows = [];
  for (const part of chunks(ids)) rows.push(...await of(part));
  return rows;
}

/** Holds these members' loan accounts in the fund, always in the order of their ids. */
async function hold(fundId, memberIds, conn) {
  for (const part of chunks(memberIds)) {
    await db.query('INSERT INTO loan_standings (fund_id, member_id) VALUES ? ON DUPLICATE KEY UPDATE member_id = VALUES(member_id)', [part.map((id) => [fundId, id])], conn);
  }
  return inParts(memberIds, (part) => db.query('SELECT member_id, in_credit FROM loan_standings WHERE fund_id = ? AND member_id IN (?) ORDER BY member_id FOR UPDATE', [fundId, part], conn));
}

const LENT = `SELECT l.id, l.member_id, l.type_id, l.total, l.monthly, l.months, l.brought_owed, l.first_period, l.status, l.owed, l.repaid_on
                FROM loans l WHERE l.fund_id = ? AND l.member_id IN (?) AND l.status IN ('paid', 'repaid') ORDER BY l.member_id, l.paid_on, l.id`;
/** Their loans paid out and not reversed, the oldest first. */
const lent = (fundId, memberIds, conn, lock = 'FOR UPDATE') => inParts(memberIds, (part) => db.query(`${LENT} ${lock}`, [fundId, part], conn));

/** What was approved of stopping and starting these loans, in order. */
const stops = (loanIds, conn = null, lock = 'FOR SHARE') => inParts(loanIds, (part) => db.query(`SELECT loan_id, kind, from_period FROM loan_stops WHERE loan_id IN (?) AND status = 'approved' ORDER BY id ${lock}`, [part], conn));

/** The receipts of these members that stand, in the order they came. */
const standing = (fundId, memberIds, conn, lock = 'FOR SHARE') => inParts(memberIds, (part) => db.query(
  `SELECT r.id, r.member_id, r.period, r.received_on, r.loan_id, r.amount FROM loan_receipts r WHERE r.member_id IN (?) AND r.fund_id = ? AND r.live_key IS NOT NULL ORDER BY r.id ${lock}`, [part, fundId], conn
));
const codes = (receiptIds, conn) => inParts(receiptIds, (part) => db.query('SELECT receipt_id, type_id, amount FROM loan_receipt_codes WHERE receipt_id IN (?) ORDER BY id', [part], conn));
const parts = (receiptIds, conn) => inParts(receiptIds, (part) => db.query('SELECT id, receipt_id, loan_id, amount FROM loan_receipt_parts WHERE receipt_id IN (?) ORDER BY id FOR UPDATE', [part], conn));
/** What was given back of these receipts and stands (loans.refunds.js): Map(receipt id -> decimal text). */
const refunded = async (receiptIds, conn) => new Map((await inParts(receiptIds, (part) => db.query('SELECT receipt_id, SUM(amount) AS amount FROM loan_refund_parts WHERE receipt_id IN (?) AND reversed_at IS NULL GROUP BY receipt_id FOR SHARE', [part], conn))).map((r) => [r.receipt_id, r.amount]));

const removeParts = async (ids, conn) => { for (const part of chunks(ids)) await db.query('DELETE FROM loan_receipt_parts WHERE id IN (?)', [part], conn); };
const addParts = async (rows, conn) => { for (const part of chunks(rows)) await db.query('INSERT INTO loan_receipt_parts (receipt_id, loan_id, amount) VALUES ?', [part], conn); };

/** Writes what is owed of many loans: [{ id, owed, status, repaidOn }]. */
async function writeOwed(rows, conn) {
  for (const part of chunks(rows)) {
    await db.query(
      `UPDATE loans l JOIN (${part.map(() => 'SELECT ? AS id, CAST(? AS DECIMAL(19,2)) AS owed, ? AS status, CAST(? AS DATE) AS repaid_on').join(' UNION ALL ')}) v ON v.id = l.id
          SET l.owed = v.owed, l.status = v.status, l.repaid_on = v.repaid_on, l.version = l.version + 1`,
      part.flatMap((r) => [r.id, r.owed, r.status, r.repaidOn]),
      conn
    );
  }
}
/** Writes what stands in credit: [{ memberId, credit }]. */
async function writeCredit(fundId, rows, conn) {
  for (const part of chunks(rows)) {
    await db.query(
      `UPDATE loan_standings s JOIN (${part.map(() => 'SELECT ? AS member_id, CAST(? AS DECIMAL(19,2)) AS credit').join(' UNION ALL ')}) v ON v.member_id = s.member_id SET s.in_credit = v.credit WHERE s.fund_id = ?`,
      [...part.flatMap((r) => [r.memberId, r.credit]), fundId],
      conn
    );
  }
}

/** Adds receipts: rows of { memberId, loanId, amount, codes: [{ code, typeId, amount }] } under one source key. */
async function insertReceipts({ fundId, kind, period, receivedOn, classCode = null, repaymentId = null, sourceKey, by }, rows, conn) {
  for (const part of chunks(rows)) {
    await db.query(
      'INSERT INTO loan_receipts (fund_id, member_id, kind, period, received_on, class_code, loan_id, repayment_id, amount, source_key, live_key, created_by) VALUES ?',
      [part.map((r) => [fundId, r.memberId, kind, period, receivedOn, classCode, r.loanId || null, repaymentId, r.amount, sourceKey, sourceKey, by])],
      conn
    );
  }
  const named = rows.filter((r) => r.codes && r.codes.length);
  if (!named.length) return;
  const ids = new Map((await db.query('SELECT id, member_id FROM loan_receipts WHERE live_key = ? FOR SHARE', [sourceKey], conn)).map((r) => [r.member_id, r.id]));
  for (const part of chunks(named.flatMap((r) => r.codes.map((c) => [ids.get(r.memberId), c.code, c.typeId || null, c.amount])))) {
    await db.query('INSERT INTO loan_receipt_codes (receipt_id, code, type_id, amount) VALUES ?', [part], conn);
  }
}

/** The members whose receipts stand under this key: [{ fund_id, member_id }]. */
const underKey = (sourceKey, conn, lock = '') => db.query(`SELECT DISTINCT fund_id, member_id FROM loan_receipts WHERE live_key = ? ORDER BY fund_id, member_id ${lock}`, [sourceKey], conn);
/** They count no more; the rows stay to be read. */
const reverseKey = (sourceKey, conn) => db.query('UPDATE loan_receipts SET live_key = NULL, reversed_at = NOW() WHERE live_key = ?', [sourceKey], conn);
const newestReceipt = async (fundId, memberId, conn) => (await db.query('SELECT COALESCE(MAX(id), 0) AS id FROM loan_receipts WHERE member_id = ? AND fund_id = ? FOR SHARE', [memberId, fundId], conn))[0].id;
/** The same of many: Map(member id -> receipt id), nobody without one. */
const newestReceipts = async (fundId, memberIds, conn) => new Map((await inParts(memberIds, (part) => db.query('SELECT member_id, MAX(id) AS id FROM loan_receipts WHERE member_id IN (?) AND fund_id = ? GROUP BY member_id FOR SHARE', [part, fundId], conn))).map((r) => [r.member_id, r.id]));

/** The loan types of the fund that name pay codes: [{ id, pay_codes }]. */
const namedTypes = (fundId, conn = null) => db.query("SELECT id, pay_codes FROM loan_types WHERE fund_id = ? AND pay_codes <> '' ORDER BY id", [fundId], conn);

/** What these members owe on all their loans in the fund: [{ member_id, loans, owed }]; nobody without a loan paid out is in it. */
const owedBy = (fundId, memberIds, conn = null) => inParts(memberIds, (part) => db.query(
  `SELECT member_id, SUM(status = 'paid') AS loans, SUM(owed) AS owed FROM loans WHERE fund_id = ? AND member_id IN (?) AND status IN ('paid', 'repaid') GROUP BY member_id${conn ? ' FOR SHARE' : ''}`, [fundId, part], conn
));

/** What of a loan came after it was paid out, which is what keeps its pay-out from being reversed. */
async function repaidSince(loanIds, conn) {
  return db.query(
    `SELECT l.id, l.application_number, SUM(p.amount) AS amount FROM loans l JOIN loan_receipt_parts p ON p.loan_id = l.id JOIN loan_receipts r ON r.id = p.receipt_id AND r.live_key IS NOT NULL
      WHERE l.id IN (?) AND p.receipt_id > COALESCE(l.receipts_before, 0) GROUP BY l.id, l.application_number ORDER BY l.id FOR SHARE`,
    [loanIds],
    conn
  );
}

/** Everything of one member goes to the record they are joined into (members.settle.js): the funds it touched. */
async function give(fromId, toId, conn) {
  const funds = (await db.query('SELECT fund_id FROM loan_standings WHERE member_id IN (?) ORDER BY fund_id FOR UPDATE', [[fromId, toId]], conn)).map((r) => r.fund_id);
  for (const table of ['loans', 'loan_receipts', 'loan_repayment_items', 'loan_refunds']) await db.query(`UPDATE ${table} SET member_id = ? WHERE member_id = ?`, [toId, fromId], conn);
  await db.query('DELETE FROM loan_standings WHERE member_id = ?', [fromId], conn);
  return [...new Set(funds)];
}

module.exports = {
  hold, lent, stops, standing, codes, parts, refunded, removeParts, addParts, writeOwed, writeCredit, insertReceipts, underKey, reverseKey, newestReceipt, newestReceipts, namedTypes, owedBy, repaidSince, give,
};
