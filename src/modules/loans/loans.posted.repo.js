'use strict';

/* The SQL of the two things that post for loans from their own pages: payments (Batch Approval) and repayments outside payroll. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

const NOW = { toSqlString: () => 'NOW()' };
// each table, what it is searched by, and the column that is freed when it no longer stands
const TABLES = Object.freeze({
  loan_payments: { search: ['p.label', 'p.cheque_number'], live: 'live_cheque', items: 'loan_payment_items', link: 'payment_id' },
  loan_repayments: { search: ['p.reference', 'p.note'], live: 'live_reference', items: 'loan_repayment_items', link: 'repayment_id' },
});
const PEOPLE = [['eu', 'entered_user', 'p.entered_by'], ['du', 'decided_user', 'p.decided_by'], ['au', 'asked_user', 'p.reversal_by'], ['fu', 'refused_user', 'p.reversal_refused_by'], ['ru', 'reversed_user', 'p.reversed_by']];
const COLUMNS = `p.*, f.name AS fund_name, f.code AS fund_code, a.code AS bank_code, a.name AS bank_name, d.number AS document_number, d.document_date, r.number AS reversal_number, r.document_date AS reversal_date`;
const JOINS = 'JOIN funds f ON f.id = p.fund_id JOIN accounts a ON a.id = p.bank_account_id LEFT JOIN documents d ON d.id = p.document_id LEFT JOIN documents r ON r.id = p.reversal_document_id';
const STATUSES = ['waiting', 'posted', 'rejected', 'reversed'];

function filter(table, f) {
  const where = ['p.fund_id IN (?)'];
  const params = [f.fundIds];
  if (f.status === 'waiting') where.push("(p.status = 'waiting' OR (p.status = 'posted' AND p.reversal_by IS NOT NULL))");
  else if (STATUSES.includes(f.status)) { where.push('p.status = ?'); params.push(f.status); }
  if (f.q) {
    const any = `%${escapeLike(f.q)}%`;
    const { search, items, link } = TABLES[table];
    const whose = table === 'loan_payments' ? 'JOIN loans l ON l.id = i.loan_id JOIN members m ON m.id = l.member_id' : 'JOIN members m ON m.id = i.member_id';
    where.push(`(${search.map((c) => `${c} LIKE ?`).join(' OR ')} OR EXISTS (SELECT 1 FROM ${items} i ${whose} WHERE i.${link} = p.id AND (m.service_number LIKE ? OR m.full_name LIKE ?)))`);
    params.push(...search.map(() => any), any, any);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}
const totals = async (table, f, conn = null) => { const { sql, params } = filter(table, f); return (await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(p.amount), 0.00) AS amount FROM ${table} p ${sql}`, params, conn))[0]; };
const list = async (table, f, limit, offset, conn = null) => { const { sql, params } = filter(table, f); return db.query(`SELECT ${COLUMNS}, ${personColumns('eu', 'entered_user')} FROM ${table} p ${JOINS} ${personJoin('eu', 'p.entered_by')} ${sql} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset], conn); };
const counts = async (table, fundIds, conn = null) => (await db.query(
  `SELECT COUNT(*) AS \`all\`, COALESCE(SUM(status = 'waiting' OR (status = 'posted' AND reversal_by IS NOT NULL)), 0) AS waiting, COALESCE(SUM(status = 'posted'), 0) AS posted, COALESCE(SUM(status = 'rejected'), 0) AS rejected, COALESCE(SUM(status = 'reversed'), 0) AS reversed
     FROM ${table} WHERE fund_id IN (?)`, [fundIds], conn
))[0];

const find = async (table, fundId, id, conn = null) => (await db.query(
  `SELECT ${COLUMNS}, ${PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')} FROM ${table} p ${JOINS} ${PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')} WHERE p.id = ? AND p.fund_id = ?`, [id, fundId], conn
))[0] || null;
const lock = async (table, fundId, id, conn) => (await db.query(`SELECT * FROM ${table} WHERE id = ? AND fund_id = ? FOR UPDATE`, [id, fundId], conn))[0] || null;
/** Every payment of the fund that waits, locked: what is approved in a fund goes one after the other, each seeing what the bank holds then. */
const lockWaiting = (fundId, conn) => db.query("SELECT id FROM loan_payments WHERE fund_id = ? AND status = 'waiting' ORDER BY id FOR UPDATE", [fundId], conn);

async function insert(table, row, conn) {
  const live = table === 'loan_payments' ? row.cheque_number : row.reference;
  return (await db.query(`INSERT INTO ${table} SET ?`, [{ ...row, [TABLES[table].live]: live, created_by: row.entered_by }], conn)).insertId;
}
/** Changes the row and its version; one that stands no longer frees its cheque or reference. */
const update = (table, id, values, conn) => db.query(`UPDATE ${table} SET ?, version = version + 1 WHERE id = ?`, [{ ...values, ...(['rejected', 'reversed'].includes(values.status) ? { [TABLES[table].live]: null } : {}), updated_at: NOW }, id], conn);

// ---- what each holds ----

const LOAN = `l.id AS loan_id, l.application_number, l.amount, l.interest, l.total, l.rate, l.months, l.monthly, l.owed, l.status, l.passed, l.pause, l.type_id, l.effective_on, l.batch, l.member_id, t.name AS type_name, t.code AS type_code,
              m.service_number, m.full_name, m.bank_code, m.bank_account, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code, b.name AS bank_name`;
const LOAN_JOINS = 'JOIN loan_types t ON t.id = l.type_id JOIN members m ON m.id = l.member_id LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN ref_bank b ON b.code = m.bank_code';
/** The loans of a payment, the highest rank first as the old batch list has them. */
const paymentLoans = (paymentId, conn = null) => db.query(`SELECT ${LOAN} FROM loan_payment_items i JOIN loans l ON l.id = i.loan_id ${LOAN_JOINS} WHERE i.payment_id = ? ORDER BY k.sort_order IS NULL, k.sort_order DESC, m.full_name, l.id`, [paymentId], conn);
const approvedLoans = (fundId, conn = null) => db.query(`SELECT ${LOAN} FROM loans l ${LOAN_JOINS} WHERE l.fund_id = ? AND l.status = 'approved' ORDER BY l.batch, m.full_name, l.id`, [fundId], conn);
const insertPaymentItems = (paymentId, loanIds, conn) => db.query('INSERT INTO loan_payment_items (payment_id, loan_id, live_loan_id) VALUES ?', [loanIds.map((id) => [paymentId, id, id])], conn);
const freePaymentItems = (paymentId, conn) => db.query('UPDATE loan_payment_items SET live_loan_id = NULL WHERE payment_id = ?', [paymentId], conn);
/** The payments a loan was in, the last one last. */
const paymentsOfLoan = (loanId, conn = null) => db.query(
  `SELECT ${COLUMNS}, ${PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')} FROM loan_payment_items i JOIN loan_payments p ON p.id = i.payment_id ${JOINS} ${PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')} WHERE i.loan_id = ? ORDER BY p.id`, [loanId], conn
);

const ITEM = `SELECT i.id, i.amount, i.loan_id, i.member_id, m.service_number, m.full_name, l.application_number, l.owed, t.name AS type_name FROM loan_repayment_items i JOIN members m ON m.id = i.member_id
                LEFT JOIN loans l ON l.id = i.loan_id LEFT JOIN loan_types t ON t.id = l.type_id`;
const repaymentItems = (repaymentId, { limit = 1000000, offset = 0 } = {}, conn = null) => db.query(`${ITEM} WHERE i.repayment_id = ? ORDER BY i.id LIMIT ? OFFSET ?`, [repaymentId, limit, offset], conn);
async function insertRepaymentItems(repaymentId, rows, conn) {
  for (let i = 0; i < rows.length; i += 1000) await db.query('INSERT INTO loan_repayment_items (repayment_id, member_id, loan_id, amount) VALUES ?', [rows.slice(i, i + 1000).map((r) => [repaymentId, r.memberId, r.loanId || null, r.amount])], conn);
}
/** What waits on a loan, or names nobody's loan but its member. */
const waitingOfLoan = (loanId, conn = null) => db.query(
  `SELECT p.id, p.status, p.amount, p.reference, p.received_on, p.version, p.entered_by, p.reversal_by, i.amount AS item_amount FROM loan_repayments p JOIN loan_repayment_items i ON i.repayment_id = p.id
    WHERE i.loan_id = ? AND (p.status = 'waiting' OR (p.status = 'posted' AND p.reversal_by IS NOT NULL)) ORDER BY p.id`, [loanId], conn
);
/** Whether a member is among those a payment or repayment is for. */
const touches = async (table, id, memberId, conn = null) => (await db.query(
  table === 'loan_payments' ? 'SELECT 1 FROM loan_payment_items i JOIN loans l ON l.id = i.loan_id WHERE i.payment_id = ? AND l.member_id = ? LIMIT 1' : 'SELECT 1 FROM loan_repayment_items WHERE repayment_id = ? AND member_id = ? LIMIT 1', [id, memberId], conn
)).length > 0;
const names = async (ids, conn = null) => new Map((await db.query('SELECT id, code, name FROM accounts WHERE id IN (?)', [ids], conn)).map((a) => [a.id, a]));

module.exports = {
  NOW, STATUSES, totals, list, counts, find, lock, lockWaiting, insert, update, paymentLoans, approvedLoans, insertPaymentItems, freePaymentItems, paymentsOfLoan, repaymentItems, insertRepaymentItems, waitingOfLoan, touches, names,
};
