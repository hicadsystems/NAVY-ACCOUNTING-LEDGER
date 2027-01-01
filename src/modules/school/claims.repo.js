'use strict';

/* The claims, and the school fees paid out of them. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { words } = require('../../shared/service-number');
const { regKey } = require('./school.rules');
const { PEOPLE, JOINS } = require('./papers');
const { STATUS } = require('./students.repo');

const one = async (sql, params, conn) => (await db.query(sql, params, conn))[0] || null;
const LEFT = 'p.amount - p.used_before - p.paid_out';
// what waits is counted as taken: two deductions at once never promise the same money
const WAITING = "(SELECT COALESCE(SUM(r.amount), 0.00) FROM school_deduction_rows r JOIN school_deductions d ON d.id = r.deduction_id AND d.status = 'waiting' WHERE r.claim_id = p.id)";

// ---- claims ----

const CLAIM = `p.*, ${LEFT} AS claim_left, s.full_name, s.reg_number, s.surname, s.gender, s.status AS student_status, s.left_on, s.member_id, s.class_id AS now_class_id, h.name AS school_name, h.level, nh.id AS now_school_id, nh.name AS now_school, nh.level AS now_level, nc.name AS now_class,
  c.name AS class_name, t.session, t.term, ${PEOPLE}`;
const FROM = `school_claims p JOIN school_students s ON s.id = p.student_id JOIN school_schools h ON h.id = p.school_id JOIN school_classes c ON c.id = p.class_id JOIN school_schools nh ON nh.id = s.school_id JOIN school_classes nc ON nc.id = s.class_id
  LEFT JOIN school_terms t ON t.id = p.term_id ${JOINS}`;
const STANDS = `(p.status = 'waiting' OR (p.status = 'granted' AND ${LEFT} > 0))`;
const SHOW = { standing: `${STANDS} AND s.status <> 'left'`, over: `(p.status = 'reversed' OR (p.status = 'granted' AND (s.status = 'left' OR ${LEFT} = 0)))`, rejected: "p.status = 'rejected'", all: '1 = 1' };

function claimFilter({ show = 'standing', schoolId, onClaim, q }) {
  const parts = [SHOW[show]];
  const params = [];
  if (onClaim) parts.push("p.status = 'granted' AND s.status = 'on_claim'");
  if (schoolId) { parts.push('s.school_id = ?'); params.push(schoolId); }
  const names = words(q);
  if (names.length) { parts.push(`((${names.map(() => 's.full_name LIKE ?').join(' AND ')}) OR s.reg_key LIKE ? OR p.number LIKE ?)`); params.push(...names.map((w) => `%${escapeLike(w)}%`), `%${escapeLike(regKey(q))}%`, `%${escapeLike(q)}%`); }
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}
async function countClaims(f) {
  const { sql, params } = claimFilter(f);
  return one(`SELECT COUNT(*) AS n, COALESCE(SUM(IF(p.status = 'granted', ${LEFT}, 0.00)), 0.00) AS claim_left, COALESCE(SUM(IF(p.status = 'granted', p.amount, 0.00)), 0.00) AS amount FROM school_claims p JOIN school_students s ON s.id = p.student_id ${sql}`, params);
}
const ORDERS = { newest: 'p.id DESC', school: 'nh.name, s.full_name, p.id' };
function claims(f, { limit, offset = 0, order = 'newest' }) {
  const { sql, params } = claimFilter(f);
  return db.query(`SELECT ${CLAIM} FROM ${FROM} ${sql} ORDER BY ${ORDERS[order]} LIMIT ? OFFSET ?`, [...params, limit, offset]);
}
const findClaim = (id, conn = null) => one(`SELECT ${CLAIM} FROM ${FROM} WHERE p.id = ?`, [id], conn);
/** The claim of a student that waits or stands, or null. */
const ofStudent = (studentId, conn = null) => one(`SELECT ${CLAIM} FROM ${FROM} WHERE p.live_student_id = ?`, [studentId], conn);
const insertClaim = async (row, conn) => (await db.query('INSERT INTO school_claims SET ?', [{ ...row, live_student_id: row.student_id }], conn)).insertId;
/** The standing or waiting claims of these students: [{ id, student_id, number, status, claim_left, free }]. */
async function live(studentIds, conn = null) {
  const found = [];
  for (let i = 0; i < studentIds.length; i += 1000) found.push(...await db.query(`SELECT p.id, p.student_id, p.number, p.status, p.reversal_by, p.account_id, ${LEFT} AS claim_left, ${LEFT} - ${WAITING} AS free FROM school_claims p WHERE p.live_student_id IN (?)`, [studentIds.slice(i, i + 1000)], conn));
  return new Map(found.map((c) => [c.student_id, c]));
}
const lockClaims = (ids, conn) => db.query(`SELECT p.*, ${LEFT} AS claim_left FROM school_claims p WHERE p.id IN (?) ORDER BY p.id FOR UPDATE`, [ids], conn);
/** Deductions that wait or stand on a claim: how many. */
const deductionsOn = async (claimId, conn = null) => (await one("SELECT COUNT(*) AS n FROM school_deduction_rows r JOIN school_deductions d ON d.id = r.deduction_id WHERE r.claim_id = ? AND d.status IN ('waiting', 'posted')", [claimId], conn)).n;
const students = async (keys, conn = null) => {
  const found = [];
  for (let i = 0; i < keys.length; i += 1000) {
    found.push(...await db.query(`SELECT s.id, s.reg_key, s.reg_number, s.full_name, s.status, s.member_id, s.school_id, s.class_id, h.name AS school_name, h.code AS school_code, h.level, c.name AS class_name
      FROM school_students s JOIN school_schools h ON h.id = s.school_id JOIN school_classes c ON c.id = s.class_id WHERE s.reg_key IN (?)`, [keys.slice(i, i + 1000)], conn));
  }
  return new Map(found.map((s) => [s.reg_key, s]));
};

// ---- the school fee of each student on claim ----

/** The students on claim, of one school or of all, with the term's fee of the student's own group (null when none is set). */
const onClaim = ({ schoolId = null, session, term, termId, limit = 60000 }, conn = null) => db.query(
  `SELECT p.id AS claim_id, p.number, p.amount, ${LEFT} AS claim_left, ${LEFT} - ${WAITING} AS free, p.reversal_by, x.*, f.amount AS fee,
          EXISTS (SELECT 1 FROM school_deduction_rows r WHERE r.claim_id = p.id AND r.once_term_id = ?) AS done
     FROM school_claims p JOIN (
       SELECT s.id AS student_id, s.reg_number, s.surname, s.full_name, s.gender, COALESCE(k.birth_date, s.birth_date) AS birth_date, s.age_given, s.age_given_on, s.school_id, h.name AS school_name, h.level, s.class_id, c.name AS class_name, s.boarding,
              ${STATUS} AS parent_status, COALESCE(m.full_name, CONCAT_WS(' ', pp.surname, pp.other_names), s.old_parent_name) AS parent_name, m.full_name AS member_name, pp.surname AS parent_surname, s.old_parent_name
         FROM school_students s JOIN school_schools h ON h.id = s.school_id JOIN school_classes c ON c.id = s.class_id LEFT JOIN members m ON m.id = s.member_id LEFT JOIN school_people pp ON pp.id = s.parent_id
         LEFT JOIN member_family k ON k.member_id = s.member_id AND k.kind = 'child' AND k.payroll_key = s.child_key
        WHERE s.status = 'on_claim'${schoolId ? ' AND s.school_id = ?' : ''}) x ON x.student_id = p.student_id
     LEFT JOIN school_fees f ON f.session = ? AND f.term = ? AND f.level = x.level AND f.parent_status = x.parent_status AND f.boarding = x.boarding
    WHERE p.status = 'granted' ORDER BY x.school_name, x.full_name, p.id LIMIT ?`,
  [termId, ...(schoolId ? [schoolId] : []), session, term, limit],
  conn
);
const schoolsOnClaim = () => db.query("SELECT h.id, h.name, h.level, COUNT(*) AS n FROM school_students s JOIN school_schools h ON h.id = s.school_id WHERE s.status = 'on_claim' GROUP BY h.id, h.name, h.level ORDER BY h.name");

// ---- deductions ----

const DEDUCTION = `p.*, h.name AS school_name, t.session, t.term, ${PEOPLE}`;
const PAID = `school_deductions p JOIN school_terms t ON t.id = p.term_id LEFT JOIN school_schools h ON h.id = p.school_id ${JOINS}`;
function deductionFilter({ q }) {
  return q ? { sql: 'WHERE (p.voucher LIKE ? OR h.name LIKE ? OR p.file_name LIKE ?)', params: Array(3).fill(`%${escapeLike(q)}%`) } : { sql: '', params: [] };
}
async function countDeductions(f) {
  const { sql, params } = deductionFilter(f);
  return (await one(`SELECT COUNT(*) AS n FROM ${PAID} ${sql}`, params)).n;
}
function deductions(f, { limit, offset }) {
  const { sql, params } = deductionFilter(f);
  return db.query(`SELECT ${DEDUCTION} FROM ${PAID} ${sql} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
}
const findDeduction = (id, conn = null) => one(`SELECT ${DEDUCTION} FROM ${PAID} WHERE p.id = ?`, [id], conn);
const insertDeduction = async (row, conn) => (await db.query('INSERT INTO school_deductions SET ?', [{ ...row, live_voucher: row.voucher, live_hash: row.file_hash || null }], conn)).insertId;
async function insertRows(deductionId, rows, by, conn) {
  for (let i = 0; i < rows.length; i += 500) {
    await db.query('INSERT INTO school_deduction_rows (deduction_id, claim_id, fee, amount, remark, once_term_id, created_by) VALUES ?', [rows.slice(i, i + 500).map((r) => [deductionId, r.claimId, r.fee ?? null, r.amount, r.remark || '', r.onceTermId ?? null, by])], conn);
  }
}
const ROW = `r.id, r.claim_id, r.fee, r.amount, r.remark, p.account_id, p.number AS claim_number, p.reversal_by, ${LEFT} AS claim_left, s.id AS student_id, s.full_name, s.reg_number, s.member_id, s.status AS student_status`;
const rowsOf = (deductionId, conn = null) => db.query(`SELECT ${ROW} FROM school_deduction_rows r JOIN school_claims p ON p.id = r.claim_id JOIN school_students s ON s.id = p.student_id WHERE r.deduction_id = ? ORDER BY s.full_name, r.id`, [deductionId], conn);
const voucherTaken = (voucher, conn = null) => one('SELECT id FROM school_deductions WHERE live_voucher = ?', [voucher], conn);
const fileTaken = (termId, hash, conn = null) => one('SELECT voucher FROM school_deductions WHERE term_id = ? AND live_hash = ?', [termId, hash], conn);
/** The posted deductions of a claim, the oldest first. */
const paidFrom = (claimId, conn = null) => db.query(
  `SELECT r.amount, r.fee, r.remark, d.id AS deduction_id, d.voucher, d.kind, t.session, t.term, doc.document_date, h.name AS school_name FROM school_deduction_rows r JOIN school_deductions d ON d.id = r.deduction_id AND d.status = 'posted'
     JOIN school_terms t ON t.id = d.term_id LEFT JOIN documents doc ON doc.id = d.document_id LEFT JOIN school_schools h ON h.id = d.school_id WHERE r.claim_id = ? ORDER BY d.document_id, r.id`,
  [claimId],
  conn
);
/** `sign` 1 takes a posted deduction from its claims; -1 gives it back. */
const take = (deductionId, sign, conn) => db.query(`UPDATE school_claims c JOIN school_deduction_rows r ON r.claim_id = c.id SET c.paid_out = c.paid_out ${sign < 0 ? '-' : '+'} r.amount WHERE r.deduction_id = ?`, [deductionId], conn);
const free = (deductionId, conn) => db.query('UPDATE school_deduction_rows SET once_term_id = NULL WHERE deduction_id = ?', [deductionId], conn);
/** A deduction after this one that counts and is from one of its claims: { voucher }, or null. */
const laterOn = (deductionId, conn = null) => one(
  `SELECT d.voucher FROM school_deduction_rows r JOIN school_deduction_rows o ON o.claim_id = r.claim_id AND o.deduction_id > r.deduction_id JOIN school_deductions d ON d.id = o.deduction_id AND d.status IN ('waiting', 'posted')
    WHERE r.deduction_id = ? ORDER BY d.id DESC LIMIT 1`,
  [deductionId],
  conn
);
/** The first student of a deduction whom a term approved after it charged: { full_name, reg_number, session, term }, or null. */
const chargedSince = (deductionId, conn = null) => one(
  `SELECT s.full_name, s.reg_number, t.session, t.term FROM school_deductions d JOIN school_deduction_rows r ON r.deduction_id = d.id JOIN school_claims p ON p.id = r.claim_id JOIN school_students s ON s.id = p.student_id
     JOIN school_charges c ON c.student_id = s.id AND c.is_live = 1 JOIN school_terms t ON t.id = c.term_id AND t.document_id > d.document_id WHERE d.id = ? ORDER BY t.document_id DESC, s.full_name LIMIT 1`,
  [deductionId],
  conn
);
/** What waits on these tabs: { claims, deductions }. */
const waiting = (conn = null) => one(
  "SELECT (SELECT COUNT(*) FROM school_claims WHERE status = 'waiting' OR (status = 'granted' AND reversal_by IS NOT NULL)) AS claims, (SELECT COUNT(*) FROM school_deductions WHERE status = 'waiting' OR (status = 'posted' AND reversal_by IS NOT NULL)) AS deductions",
  [],
  conn
);

module.exports = {
  countClaims, claims, findClaim, ofStudent, insertClaim, live, lockClaims, deductionsOn, students, onClaim, schoolsOnClaim, countDeductions, deductions, findDeduction, insertDeduction, insertRows, rowsOf, voucherTaken, fileTaken, paidFrom, take, free, laterOn, chargedSince, waiting,
};
