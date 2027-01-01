'use strict';

/* The SQL of loan money in credit and what was given back of it. The steps of a refund are those of loans.posted.repo.js. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');

// ---- who has money in credit ----

const BLOCKS = "('waiting', 'approved', 'paying', 'paid')"; // loans that take the money up
/** The refunds of a member that wait, in the fund of their standing. */
const WAITING = "(SELECT COALESCE(SUM(w.amount), 0.00) FROM loan_refunds w WHERE w.member_id = s.member_id AND w.fund_id = s.fund_id AND w.status = 'waiting')";
const SINCE = `(SELECT MIN(r.received_on) FROM loan_receipts r JOIN loan_receipt_parts p ON p.receipt_id = r.id AND p.loan_id IS NULL WHERE r.member_id = s.member_id AND r.fund_id = s.fund_id AND r.live_key IS NOT NULL)`;
const LOAN = `(SELECT MIN(b.id) FROM loans b WHERE b.member_id = s.member_id AND b.fund_id = s.fund_id AND b.status IN ${BLOCKS})`;
const COLUMNS = `s.fund_id, f.name AS fund_name, s.member_id, m.service_number, m.full_name, COALESCE(k.name, m.rank_text) AS rank_name, s.in_credit, ${WAITING} AS waiting, ${SINCE} AS since,
                 l.id AS loan_id, l.application_number, l.status AS loan_status, t.name AS type_name`;
const JOINS = `JOIN members m ON m.id = s.member_id JOIN funds f ON f.id = s.fund_id LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN loans l ON l.id = ${LOAN} LEFT JOIN loan_types t ON t.id = l.type_id`;

function filter({ fundIds, q = '', memberId = null }) {
  const where = ['s.fund_id IN (?)', 's.in_credit > 0'];
  const params = [fundIds];
  if (memberId) { where.push('s.member_id = ?'); params.push(memberId); }
  if (q) {
    const any = `%${escapeLike(q)}%`;
    where.push('(m.service_number LIKE ? OR m.number_key LIKE ? OR m.full_name LIKE ?)');
    params.push(any, `%${escapeLike(q.replace(/[\s./_-]/g, '').toUpperCase()) || '\u0000'}%`, any);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}
const totals = async (f, conn = null) => { const { sql, params } = filter(f); return (await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(s.in_credit), 0.00) AS amount, COALESCE(SUM(${WAITING}), 0.00) AS waiting FROM loan_standings s JOIN members m ON m.id = s.member_id ${sql}`, params, conn))[0]; };
/** The members with money in credit, by name. */
const inCredit = (f, limit, offset, conn = null) => { const { sql, params } = filter(f); return db.query(`SELECT ${COLUMNS} FROM loan_standings s ${JOINS} ${sql} ORDER BY m.full_name, s.member_id, f.name LIMIT ? OFFSET ?`, [...params, limit, offset], conn); };

// ---- inside a transaction, the member held ----

/** Every refund of the fund that waits, locked, in order: [{ id, member_id, amount }]. */
const lockWaiting = (fundId, conn) => db.query("SELECT id, member_id, amount FROM loan_refunds WHERE fund_id = ? AND status = 'waiting' ORDER BY id FOR UPDATE", [fundId], conn);
const waitingOf = (fundId, memberId) => db.query("SELECT id, member_id, amount FROM loan_refunds WHERE member_id = ? AND fund_id = ? AND status = 'waiting' ORDER BY id", [memberId, fundId]);
/** The first loan of the member that takes the money up, or null. */
const blocking = async (fundId, memberId, conn = null) => (await db.query(
  `SELECT l.id, l.application_number, l.status, l.owed, t.name AS type_name FROM loans l JOIN loan_types t ON t.id = l.type_id WHERE l.member_id = ? AND l.fund_id = ? AND l.status IN ${BLOCKS} ORDER BY l.status <> 'paid', l.id LIMIT 1 ${conn ? 'FOR SHARE OF l' : ''}`, [memberId, fundId], conn
))[0] || null;
const member = async (id, conn = null) => (await db.query('SELECT id, service_number, full_name, status FROM members WHERE id = ?', [id], conn))[0] || null;
/** What is above on each receipt of the member, the oldest first: [{ receipt_id, amount }]. */
const above = (fundId, memberId, conn) => db.query(
  'SELECT p.receipt_id, p.amount FROM loan_receipts r JOIN loan_receipt_parts p ON p.receipt_id = r.id AND p.loan_id IS NULL WHERE r.member_id = ? AND r.fund_id = ? AND r.live_key IS NOT NULL ORDER BY r.id FOR UPDATE', [memberId, fundId], conn
);
const insertParts = (refundId, rows, conn) => db.query('INSERT INTO loan_refund_parts (refund_id, receipt_id, amount) VALUES ?', [rows.map((r) => [refundId, r.receiptId, r.amount])], conn);
const giveUpParts = (refundId, conn) => db.query('UPDATE loan_refund_parts SET reversed_at = NOW() WHERE refund_id = ? AND reversed_at IS NULL', [refundId], conn);

// ---- what stands in the way of taking a receipt back ----

const WHO = 'f.id, f.cheque_number, f.amount, f.document_id, m.full_name, m.service_number, d.number AS document_number';
/** The refund that stands on a receipt of this source key, or null. */
const takenFrom = async (sourceKey, conn) => (await db.query(
  `SELECT ${WHO} FROM loan_receipts r JOIN loan_refund_parts x ON x.receipt_id = r.id AND x.reversed_at IS NULL JOIN loan_refunds f ON f.id = x.refund_id JOIN members m ON m.id = f.member_id JOIN documents d ON d.id = f.document_id
    WHERE r.live_key = ? ORDER BY f.id DESC LIMIT 1 FOR SHARE OF r, x`, [sourceKey], conn
))[0] || null;
/** The refunds that stand, given back after a receipt of this source key had come: each with `going`, what the receipt brought. */
const after = (sourceKey, conn) => db.query(
  `SELECT ${WHO}, f.member_id, f.fund_id, f.receipts_before, r.amount AS going FROM loan_receipts r JOIN loan_refunds f ON f.member_id = r.member_id AND f.fund_id = r.fund_id AND f.status = 'posted' AND r.id <= f.receipts_before
     JOIN members m ON m.id = f.member_id JOIN documents d ON d.id = f.document_id WHERE r.live_key = ? ORDER BY f.id DESC FOR SHARE OF r, f`, [sourceKey], conn
);
/** How the member stood when a refund had been given back, out of what still stands: { came, lent, given }. */
async function standingAt(f, conn) {
  const own = [f.member_id, f.fund_id];
  const [[a], [b], [c]] = [
    await db.query('SELECT COALESCE(SUM(amount), 0.00) AS came FROM loan_receipts WHERE member_id = ? AND fund_id = ? AND live_key IS NOT NULL AND id <= ? FOR SHARE', [...own, f.receipts_before], conn),
    await db.query(
      `SELECT COALESCE(SUM(COALESCE(l.brought_owed, l.total)), 0.00) AS lent FROM loans l LEFT JOIN loan_payment_items i ON i.live_loan_id = l.id LEFT JOIN loan_payments y ON y.id = i.payment_id
        WHERE l.member_id = ? AND l.fund_id = ? AND l.status IN ('paid', 'repaid') AND (y.id IS NULL OR y.document_id < ?) FOR SHARE OF l`, [...own, f.document_id], conn
    ),
    await db.query("SELECT COALESCE(SUM(amount), 0.00) AS given FROM loan_refunds WHERE member_id = ? AND fund_id = ? AND status = 'posted' AND document_id <= ? FOR SHARE", [...own, f.document_id], conn),
  ];
  return { ...a, ...b, ...c };
}

/** A member's refunds in these funds, the newest first. */
const ofMember = (fundIds, memberId, conn = null) => db.query(
  `SELECT p.id, p.fund_id, f.name AS fund_name, p.amount, p.status, p.reversal_by, p.cheque_number, p.cheque_date, d.id AS document_id, d.number AS document_number FROM loan_refunds p JOIN funds f ON f.id = p.fund_id LEFT JOIN documents d ON d.id = p.document_id
    WHERE p.member_id = ? AND p.fund_id IN (?) ORDER BY p.id DESC LIMIT 100`, [memberId, fundIds], conn
);
const count = async (fundIds, conn = null) => (await db.query("SELECT COUNT(*) AS n FROM loan_refunds WHERE fund_id IN (?) AND status IN ('posted', 'reversed')", [fundIds], conn))[0].n;

module.exports = { totals, inCredit, lockWaiting, waitingOf, blocking, member, above, insertParts, giveUpParts, takenFrom, after, standingAt, ofMember, count };
