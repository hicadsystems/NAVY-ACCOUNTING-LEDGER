'use strict';

/* The SQL of claims: the claims, their payments, what paying them posted and whom it paid, the uploads, and what is read of members. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

const NOW = { toSqlString: () => 'NOW()' };

// ---- members, as the claims read them ----

const MEMBER = `m.id, m.service_number, m.full_name, m.rank_id, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code, m.date_left, m.joined_on, m.status, m.bank_code, m.bank_account,
                bb.id AS payroll_bank_id, bb.name AS payroll_bank_name`;
const member = async (id, conn = null) => (await db.query(`SELECT ${MEMBER} FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN ref_bank bb ON bb.code = m.bank_code WHERE m.id = ?`, [id], conn))[0] || null;
const membersByNumber = (keys, conn = null) => (keys.length ? db.query(`SELECT ${MEMBER}, m.number_key FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN ref_bank bb ON bb.code = m.bank_code WHERE m.number_key IN (?)`, [keys], conn) : []);
/** The beneficiaries in force (approved by a second person), the first named first. */
const beneficiaries = (memberId, conn = null) => db.query(
  `SELECT b.position, b.name, b.share, b.bank_id, b.account_number, r.name AS relationship, k.name AS bank_name
     FROM beneficiary_sets s JOIN beneficiaries b ON b.set_id = s.id LEFT JOIN ref_relationship r ON r.id = b.relationship_id LEFT JOIN ref_bank k ON k.id = b.bank_id
    WHERE s.member_id = ? AND s.status = 'approved' ORDER BY b.position`, [memberId], conn
);
/** Payroll's spouse and children of a member: whom a Dependant Fund claim may be for. */
const dependants = (memberId, conn = null) => db.query(
  "SELECT id, kind, TRIM(CONCAT_WS(' ', last_name, first_name)) AS name, relationship, birth_date FROM member_family WHERE member_id = ? AND kind IN ('spouse', 'child') AND (first_name IS NOT NULL OR last_name IS NOT NULL) ORDER BY kind DESC, birth_date, id", [memberId], conn
);
/** The funds whose members' contributions a claim can be charged to, with the codes members' accounts are written with. */
const funds = (conn = null) => db.query(
  `SELECT f.id, f.code, f.name, f.contribution_main_id, f.loan_main_id, c.code AS contribution_code, l.code AS loan_code FROM funds f LEFT JOIN main_accounts c ON c.id = f.contribution_main_id LEFT JOIN main_accounts l ON l.id = f.loan_main_id
    WHERE f.is_active = 1 ORDER BY f.id`, [], conn
);
const bank = async (id, conn = null) => (await db.query('SELECT id, code, name FROM ref_bank WHERE id = ?', [id], conn))[0] || null;
const banks = (conn = null) => db.query('SELECT id, code, name FROM ref_bank WHERE is_active = 1 ORDER BY sort_order, name', [], conn);
const accountNames = async (ids, conn = null) => new Map((ids.length ? await db.query('SELECT id, code, name FROM accounts WHERE id IN (?)', [ids], conn) : []).map((a) => [a.id, a]));

// ---- claims ----

const PEOPLE = [['eu', 'entered_user', 'c.entered_by'], ['au', 'approved_user', 'c.approved_by'], ['ju', 'rejected_user', 'c.rejected_by'], ['vu', 'reversal_user', 'c.reversal_by'], ['fu', 'refused_user', 'c.reversal_refused_by'], ['ru', 'reversed_user', 'c.reversed_by']];
const COLUMNS = `c.*, t.code AS type_code, t.name AS type_name, t.calculation, f.name AS fund_name, f.code AS fund_code, m.service_number, m.full_name, m.rank_id, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code,
                 b.name AS bank_name, b.code AS bank_code, p.label AS payment_label, p.status AS payment_status, p.cheque_number, p.cheque_date`;
const JOINS = 'JOIN claim_types t ON t.id = c.type_id LEFT JOIN funds f ON f.id = c.fund_id JOIN members m ON m.id = c.member_id LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN ref_bank b ON b.id = c.bank_id LEFT JOIN claim_payments p ON p.id = c.payment_id';
const TABS = Object.freeze({ open: ['waiting', 'approved', 'paying'], paid: ['paid'], closed: ['rejected', 'reversed'], all: null });

function filter(f) {
  const where = ['1 = 1'];
  const params = [];
  if (f.tab && TABS[f.tab]) { where.push('c.status IN (?)'); params.push(TABS[f.tab]); }
  if (f.status) { where.push('c.status = ?'); params.push(f.status); }
  if (f.typeId) { where.push('c.type_id = ?'); params.push(f.typeId); }
  if (f.memberId) { where.push('c.member_id = ?'); params.push(f.memberId); }
  if (f.batch) { where.push('c.batch = ?'); params.push(f.batch); }
  if (f.from) { where.push('c.claim_date >= ?'); params.push(f.from); }
  if (f.to) { where.push('c.claim_date <= ?'); params.push(f.to); }
  if (f.standing) where.push("c.status NOT IN ('rejected', 'reversed')");
  if (f.reversal) where.push("c.status = 'paid' AND c.reversal_by IS NOT NULL");
  if (f.q) { const any = `%${escapeLike(f.q)}%`; where.push('(m.service_number LIKE ? OR m.full_name LIKE ? OR c.number LIKE ? OR c.batch LIKE ? OR c.beneficiary LIKE ?)'); params.push(any, any, any, any, any); }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}
const SORTS = Object.freeze({ newest: 'c.claim_date DESC, c.id DESC', oldest: 'c.claim_date, c.id', rank: 'k.sort_order IS NULL, k.sort_order DESC, m.full_name, c.id' });
const count = async (f, conn = null) => { const { sql, params } = filter(f); return (await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(c.due), 0.00) AS due FROM claims c JOIN members m ON m.id = c.member_id ${sql}`, params, conn))[0]; };
const list = async (f, limit, offset, conn = null) => { const { sql, params } = filter(f); return db.query(`SELECT ${COLUMNS} FROM claims c ${JOINS} ${sql} ORDER BY ${SORTS[f.sort] || SORTS.newest} LIMIT ? OFFSET ?`, [...params, limit, offset], conn); };
async function counts(f, conn = null) {
  const { sql, params } = filter({ ...f, tab: null });
  return (await db.query(
    `SELECT COUNT(*) AS \`all\`, COALESCE(SUM(c.status IN ('waiting','approved','paying')), 0) AS open, COALESCE(SUM(c.status = 'paid'), 0) AS paid, COALESCE(SUM(c.status IN ('rejected','reversed')), 0) AS closed,
            COALESCE(SUM(c.status = 'waiting'), 0) AS waiting, COALESCE(SUM(IF(c.status IN ('approved','paying'), c.due, 0)), 0.00) AS to_pay, COALESCE(SUM(c.status = 'paid' AND c.reversal_by IS NOT NULL), 0) AS reversals
       FROM claims c JOIN members m ON m.id = c.member_id ${sql}`, params, conn
  ))[0];
}
const paidInYear = async (year, conn = null) => (await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(due), 0.00) AS due FROM claims WHERE status = 'paid' AND YEAR(paid_on) = ?", [year], conn))[0];

const find = async (id, conn = null) => (await db.query(
  `SELECT ${COLUMNS}, ${PEOPLE.map(([a, as]) => personColumns(a, as)).join(', ')} FROM claims c ${JOINS} ${PEOPLE.map(([a, , col]) => personJoin(a, col)).join(' ')} WHERE c.id = ?`, [id], conn
))[0] || null;
const lock = async (id, conn) => (await db.query('SELECT * FROM claims WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const lockMany = (ids, conn) => (ids.length ? db.query('SELECT * FROM claims WHERE id IN (?) ORDER BY id FOR UPDATE', [ids], conn) : []);
/** The claims of a member, every status, the newest first. */
const ofMember = (memberId, conn = null) => db.query(`SELECT ${COLUMNS} FROM claims c ${JOINS} WHERE c.member_id = ? ORDER BY c.claim_date DESC, c.id DESC`, [memberId], conn);
/** The claims of a member that stand: waiting, approved, being paid or paid. */
const standing = (memberId, conn = null) => db.query(`SELECT c.id, c.number, c.type_id, c.dependant, c.status, t.name AS type_name, t.calculation FROM claims c JOIN claim_types t ON t.id = c.type_id WHERE c.member_id = ? AND c.status NOT IN ('rejected', 'reversed')${conn ? ' FOR UPDATE' : ''}`, [memberId], conn);

async function insert(v, conn) {
  const id = (await db.query('INSERT INTO claims SET ?', [{ ...v, created_by: v.entered_by }], conn)).insertId;
  const at = String(v.claim_date);
  await db.query('UPDATE claims SET number = ? WHERE id = ?', [`CLM-${at.slice(2, 4)}${at.slice(5, 7)}-${String(id).padStart(5, '0')}`, id], conn);
  return id;
}
/** Changes the claim and its version; one that no longer stands frees its place (one_key). */
const update = (ids, values, conn) => db.query('UPDATE claims SET ?, version = version + 1 WHERE id IN (?)', [{ ...values, ...(['rejected', 'reversed'].includes(values.status) ? { one_key: null } : {}) }, [].concat(ids)], conn);

// ---- payments ----

const PAY_PEOPLE = [['eu', 'entered_user', 'p.entered_by'], ['du', 'decided_user', 'p.decided_by']];
function payFilter(f) {
  const where = ['1 = 1'];
  const params = [];
  if (f.status) { where.push('p.status = ?'); params.push(f.status); }
  if (f.q) { const any = `%${escapeLike(f.q)}%`; where.push('(p.label LIKE ? OR p.cheque_number LIKE ? OR EXISTS (SELECT 1 FROM claim_payment_items i JOIN claims c ON c.id = i.claim_id JOIN members m ON m.id = c.member_id WHERE i.payment_id = p.id AND (m.service_number LIKE ? OR m.full_name LIKE ? OR c.number LIKE ?)))'); params.push(any, any, any, any, any); }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}
const payCount = async (f, conn = null) => { const { sql, params } = payFilter(f); return (await db.query(`SELECT COUNT(*) AS n FROM claim_payments p ${sql}`, params, conn))[0].n; };
const payList = async (f, limit, offset, conn = null) => { const { sql, params } = payFilter(f); return db.query(`SELECT p.*, ${personColumns('eu', 'entered_user')} FROM claim_payments p ${personJoin('eu', 'p.entered_by')} ${sql} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset], conn); };
const payCounts = async (conn = null) => (await db.query("SELECT COUNT(*) AS `all`, COALESCE(SUM(status = 'waiting'), 0) AS waiting, COALESCE(SUM(status = 'posted'), 0) AS posted, COALESCE(SUM(status = 'rejected'), 0) AS rejected FROM claim_payments", [], conn))[0];
const payFind = async (id, conn = null) => (await db.query(`SELECT p.*, ${PAY_PEOPLE.map(([a, as]) => personColumns(a, as)).join(', ')} FROM claim_payments p ${PAY_PEOPLE.map(([a, , col]) => personJoin(a, col)).join(' ')} WHERE p.id = ?`, [id], conn))[0] || null;
const payLock = async (id, conn) => (await db.query('SELECT * FROM claim_payments WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const payInsert = async (v, conn) => (await db.query('INSERT INTO claim_payments SET ?', [{ ...v, live_cheque: v.cheque_number, created_by: v.entered_by }], conn)).insertId;
const payUpdate = (id, v, conn) => db.query('UPDATE claim_payments SET ?, version = version + 1 WHERE id = ?', [{ ...v, ...(v.status === 'rejected' ? { live_cheque: null } : {}) }, id], conn);
const payItemsInsert = (paymentId, claimIds, conn) => db.query('INSERT INTO claim_payment_items (payment_id, claim_id, live_claim_id) VALUES ?', [claimIds.map((id) => [paymentId, id, id])], conn);
const payItemsFree = (paymentId, conn) => db.query('UPDATE claim_payment_items SET live_claim_id = NULL WHERE payment_id = ?', [paymentId], conn);
const payClaimIds = async (paymentId, conn = null) => (await db.query('SELECT claim_id FROM claim_payment_items WHERE payment_id = ? ORDER BY claim_id', [paymentId], conn)).map((r) => r.claim_id);
const payClaims = (paymentId, conn = null) => db.query(`SELECT ${COLUMNS} FROM claim_payment_items i JOIN claims c ON c.id = i.claim_id ${JOINS} WHERE i.payment_id = ? ORDER BY k.sort_order IS NULL, k.sort_order DESC, m.full_name, c.id`, [paymentId], conn);
/** Whether a member is among those a payment pays. */
const payTouches = async (paymentId, memberId, conn = null) => (await db.query('SELECT 1 FROM claim_payment_items i JOIN claims c ON c.id = i.claim_id WHERE i.payment_id = ? AND c.member_id = ? LIMIT 1', [paymentId, memberId], conn)).length > 0;
/** Every payment that waits, locked: they are approved one after the other. */
const payLockWaiting = (conn) => db.query("SELECT id FROM claim_payments WHERE status = 'waiting' ORDER BY id FOR UPDATE", [], conn);

// ---- what paying posted ----

const documentInsert = (v, conn) => db.query('INSERT INTO claim_documents SET ?', [v], conn);
const documentsOf = (claimIds, conn = null) => (claimIds.length ? db.query(
  `SELECT x.*, d.number, d.document_date, d.total_debit, d.status AS document_status, f.name AS fund_name, f.code AS fund_code, r.number AS reversal_number, r.document_date AS reversal_date
     FROM claim_documents x JOIN documents d ON d.id = x.document_id JOIN funds f ON f.id = x.fund_id LEFT JOIN documents r ON r.id = x.reversal_document_id WHERE x.claim_id IN (?) ORDER BY x.claim_id, x.id`, [claimIds], conn
) : []);
const documentReversed = (id, reversalId, conn) => db.query('UPDATE claim_documents SET reversal_document_id = ? WHERE id = ?', [reversalId, id], conn);
/** What of claims a document was posted by or reversed with, or null. */
const ofDocument = async (documentId, conn = null) => (await db.query(
  'SELECT x.claim_id, c.number, c.status FROM claim_documents x JOIN claims c ON c.id = x.claim_id WHERE x.document_id = ? OR x.reversal_document_id = ? LIMIT 1', [documentId, documentId], conn
))[0] || null;
const loanInsert = (v, conn) => db.query('INSERT INTO claim_loans SET ?', [v], conn);
const loansOf = (claimIds, conn = null) => (claimIds.length ? db.query(
  `SELECT x.*, l.application_number, t.name AS type_name, f.name AS fund_name, lf.name AS loan_fund_name FROM claim_loans x JOIN loans l ON l.id = x.loan_id JOIN loan_types t ON t.id = l.type_id JOIN funds f ON f.id = x.from_fund_id JOIN funds lf ON lf.id = l.fund_id
    WHERE x.claim_id IN (?) ORDER BY x.claim_id, x.id`, [claimIds], conn
) : []);
const loansUnsettled = (claimId, conn) => db.query('UPDATE claim_loans SET unsettled = 1 WHERE claim_id = ?', [claimId], conn);
const payeesInsert = (claimId, rows, conn) => (rows.length ? db.query('INSERT INTO claim_payees (claim_id, position, name, relationship, share, bank_id, account_number, amount) VALUES ?', [rows.map((r) => [claimId, r.position, r.name, r.relationship || null, r.share, r.bankId || null, r.accountNumber || null, r.amount])], conn) : null);
const payeesOf = (claimIds, conn = null) => (claimIds.length ? db.query('SELECT p.*, b.name AS bank_name FROM claim_payees p LEFT JOIN ref_bank b ON b.id = p.bank_id WHERE p.claim_id IN (?) ORDER BY p.claim_id, p.position', [claimIds], conn) : []);
const payeesClear = (claimId, conn) => db.query('DELETE FROM claim_payees WHERE claim_id = ?', [claimId], conn);

// ---- uploads ----

const uploadTaken = async (hash, batch, conn = null) => (await db.query('SELECT file_hash = ? AS same_file, batch = ? AS same_batch, file_name FROM claim_uploads WHERE file_hash = ? OR batch = ? LIMIT 1', [hash, batch, hash, batch], conn))[0] || null;
const batchUsed = async (batch, conn = null) => (await db.query('SELECT 1 FROM claims WHERE batch = ? LIMIT 1', [batch], conn)).length > 0;
const uploadInsert = async (v, conn) => (await db.query('INSERT INTO claim_uploads SET ?', [{ ...v, created_by: v.entered_by }], conn)).insertId;
const typesByName = (conn = null) => db.query("SELECT id, code, name, calculation, fund_id FROM claim_types WHERE status = 'approved' AND is_active = 1", [], conn);
const banksByCode = (conn = null) => db.query('SELECT id, code, name FROM ref_bank WHERE code IS NOT NULL', [], conn);

// ---- the check ----

/** Every claim paid or reversed, with what its documents hold on each side: for claims:check. */
const paidForCheck = (conn = null) => db.query(
  `SELECT c.id, c.number, c.status, c.gross, c.due, c.deducted, m.full_name, m.service_number,
          (SELECT COUNT(*) FROM claim_documents x WHERE x.claim_id = c.id) AS documents,
          (SELECT COUNT(*) FROM claim_documents x WHERE x.claim_id = c.id AND x.reversal_document_id IS NULL) AS standing,
          (SELECT COALESCE(SUM(d.total_debit), 0.00) FROM claim_documents x JOIN documents d ON d.id = x.document_id WHERE x.claim_id = c.id) AS posted,
          (SELECT COALESCE(SUM(d.status = 'posted'), 0) FROM claim_documents x JOIN documents d ON d.id = x.document_id WHERE x.claim_id = c.id) AS posted_documents,
          (SELECT COALESCE(SUM(p.amount), 0.00) FROM claim_payees p WHERE p.claim_id = c.id) AS payees,
          (SELECT COALESCE(SUM(x.amount), 0.00) FROM claim_loans x WHERE x.claim_id = c.id) AS loans
     FROM claims c JOIN members m ON m.id = c.member_id WHERE c.status IN ('paid', 'reversed') AND c.origin <> 'brought' ORDER BY c.id`, [], conn
);

module.exports = {
  NOW, TABS, member, membersByNumber, beneficiaries, dependants, funds, bank, banks, accountNames, count, list, counts, paidInYear, find, lock, lockMany, ofMember, standing, insert, update,
  payCount, payList, payCounts, payFind, payLock, payInsert, payUpdate, payItemsInsert, payItemsFree, payClaimIds, payClaims, payTouches, payLockWaiting,
  documentInsert, documentsOf, documentReversed, ofDocument, loanInsert, loansOf, loansUnsettled, payeesInsert, payeesOf, payeesClear, uploadTaken, batchUsed, uploadInsert, typesByName, banksByCode, paidForCheck,
};
