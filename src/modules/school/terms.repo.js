'use strict';

/* The terms, the charges each made, and who a new session moved. */
const db = require('../../db');
const { PEOPLE, JOINS } = require('./papers');

const LIVE = "p.status IN ('current', 'past')";
const one = async (sql, params, conn) => (await db.query(sql, params, conn))[0] || null;
const n = (v) => Number.parseInt(v || '0', 10);

const current = (conn = null) => one('SELECT * FROM school_terms WHERE current_one = 1', [], conn);
const waiting = (conn = null) => one('SELECT * FROM school_terms WHERE waiting_one = 1', [], conn);
/** Those that count, newest first. */
const live = (conn = null) => db.query(`SELECT p.* FROM school_terms p WHERE ${LIVE} ORDER BY p.session DESC, p.term DESC`, [], conn);
const find = (id, conn = null) => one(`SELECT p.*, ${PEOPLE} FROM school_terms p ${JOINS} WHERE p.id = ?`, [id], conn);
/** Every one but the rejected, newest first, with the people. */
const history = (conn = null) => db.query(`SELECT p.*, ${PEOPLE} FROM school_terms p ${JOINS} WHERE p.status <> 'rejected' OR p.reject_reason IS NULL ORDER BY p.session DESC, p.term DESC, p.id DESC LIMIT 60`, [], conn);
const lastRejected = (conn = null) => one(`SELECT p.*, ${PEOPLE} FROM school_terms p ${JOINS} WHERE p.id = (SELECT MAX(id) FROM school_terms) AND p.status = 'rejected'`, [], conn);

async function insert(t, conn) {
  const row = { ...t, live_session: t.session, live_from_id: t.from_term_id || null, current_one: t.status === 'current' ? 1 : null, waiting_one: t.status === 'waiting' ? 1 : null };
  return (await db.query('INSERT INTO school_terms SET ?', [row], conn)).insertId;
}
/** The columns that count only while the term does. */
const counting = { current: { current_one: 1, waiting_one: null }, past: { current_one: null, waiting_one: null }, rejected: { live_session: null, live_from_id: null, current_one: null, waiting_one: null }, reversed: { live_session: null, live_from_id: null, current_one: null, waiting_one: null } };
const setStatus = (id, status, conn) => db.query('UPDATE school_terms SET ?, version = version + 1 WHERE id = ?', [{ status, ...counting[status] }, id], conn);

// ---- what would move ----

/** The students in the school, counted: [{ school_id, school_name, level, class_id, status, n }]. */
const headcount = (conn = null) => db.query(
  `SELECT s.school_id, h.name AS school_name, h.level, s.class_id, s.status, COUNT(*) AS n FROM school_students s JOIN school_schools h ON h.id = s.school_id
    WHERE s.status <> 'left' GROUP BY s.school_id, h.name, h.level, s.class_id, s.status ORDER BY h.level DESC, h.name, s.school_id`,
  [],
  conn
);
/** What stops a new term: { uploads, unpaid, unpaid_schools, claims, deductions }. */
async function open(termId, conn = null) {
  const r = await one(
    `SELECT (SELECT COUNT(*) FROM school_uploads u WHERE u.status IN ('draft', 'waiting') OR (u.status = 'posted' AND u.reversal_by IS NOT NULL)) AS uploads,
            (SELECT COUNT(*) FROM school_charges c WHERE c.term_id = ? AND c.is_live = 1 AND c.paid < c.amount AND c.defaulter_on IS NULL) AS unpaid,
            (SELECT COUNT(DISTINCT c.school_id) FROM school_charges c WHERE c.term_id = ? AND c.is_live = 1 AND c.paid < c.amount AND c.defaulter_on IS NULL) AS unpaid_schools,
            (SELECT COUNT(*) FROM school_claims c WHERE c.status = 'waiting' OR (c.status = 'granted' AND c.reversal_by IS NOT NULL)) AS claims,
            (SELECT COUNT(*) FROM school_deductions d WHERE d.status = 'waiting' OR (d.status = 'posted' AND d.reversal_by IS NOT NULL)) AS deductions`,
    [termId, termId],
    conn
  );
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, n(v)]));
}

// ---- making it ----

/** Every student of the school with the class to go to (null: out), by `next`: [[from class, to class or null], ...]. */
async function keepMoves(termId, next, by, conn) {
  if (!next.length) return;
  const cases = next.filter(([, to]) => to);
  await db.query(
    `INSERT INTO school_term_students (term_id, student_id, from_class_id, to_class_id, was, created_by)
     SELECT ?, s.id, s.class_id, ${cases.length ? `CASE s.class_id ${cases.map(() => 'WHEN ? THEN ?').join(' ')} ELSE NULL END` : 'NULL'}, s.status, ? FROM school_students s WHERE s.status <> 'left'`,
    [termId, ...cases.flat(), by],
    conn
  );
}
async function applyMoves(termId, { day, by, session }, conn) {
  await db.query('UPDATE school_students s JOIN school_term_students t ON t.student_id = s.id SET s.class_id = t.to_class_id, s.version = s.version + 1 WHERE t.term_id = ? AND t.to_class_id IS NOT NULL', [termId], conn);
  await db.query("UPDATE school_students s JOIN school_term_students t ON t.student_id = s.id SET s.status = 'left', s.left_on = ?, s.left_reason = 'graduated', s.version = s.version + 1 WHERE t.term_id = ? AND t.to_class_id IS NULL", [day, termId], conn);
  await db.query(
    `INSERT INTO school_student_events (student_id, kind, happened_on, what, reason, created_by)
     SELECT t.student_id, IF(t.to_class_id IS NULL, 'left', 'promoted'), ?, IF(t.to_class_id IS NULL, CONCAT('Status changed from ', IF(t.was = 'active', 'Active', 'On Claim'), ' to Inactive'), CONCAT('Promoted from ', a.name, ' to ', b.name)),
            IF(t.to_class_id IS NULL, CONCAT('Graduated from ', a.name), CONCAT('New session ', ?)), ?
       FROM school_term_students t JOIN school_classes a ON a.id = t.from_class_id LEFT JOIN school_classes b ON b.id = t.to_class_id WHERE t.term_id = ?`,
    [day, session, by, termId],
    conn
  );
}
/** Charges every active student: the amount of the school's level, on the school's account under `mainId`. */
const charge = async (termId, { mainId, primary, secondary, by }, conn) => (await db.query(
  `INSERT INTO school_charges (term_id, student_id, school_id, account_id, amount, created_by)
   SELECT ?, s.id, s.school_id, a.account_id, IF(h.level = 'primary', ?, ?), ? FROM school_students s JOIN school_schools h ON h.id = s.school_id
     JOIN school_accounts a ON a.main_id = ? AND a.school_id = s.school_id WHERE s.status = 'active'`,
  [termId, primary, secondary, by, mainId],
  conn
)).affectedRows;
/** What was charged, by school: [{ school_id, account_id, n, total }]. */
const charged = (termId, conn = null) => db.query('SELECT school_id, account_id, COUNT(*) AS n, SUM(amount) AS total FROM school_charges WHERE term_id = ? AND is_live = 1 GROUP BY school_id, account_id ORDER BY MIN(id)', [termId], conn);

// ---- undoing it ----

/** What was done in the term and counts still: { uploads, claims, deductions, paid }. Money held that paid its charges is the term's own doing. */
async function doneIn(termId, conn = null) {
  const r = await one(
    `SELECT (SELECT COUNT(*) FROM school_uploads WHERE term_id = ? AND status IN ('draft', 'waiting', 'posted')) AS uploads, (SELECT COUNT(*) FROM school_claims WHERE term_id = ? AND status IN ('waiting', 'granted')) AS claims,
            (SELECT COUNT(*) FROM school_deductions WHERE term_id = ? AND status IN ('waiting', 'posted')) AS deductions, (SELECT COUNT(*) FROM school_charges WHERE term_id = ? AND is_live = 1 AND paid > held_paid) AS paid`,
    [termId, termId, termId, termId],
    conn
  );
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, n(v)]));
}
/** The first student whose class or standing was changed after the new session moved them, or null. */
const changedSince = (termId, conn = null) => one(
  `SELECT s.full_name, s.reg_number FROM school_term_students t JOIN school_students s ON s.id = t.student_id
    WHERE t.term_id = ? AND ((t.to_class_id IS NOT NULL AND (s.class_id <> t.to_class_id OR s.status = 'left')) OR (t.to_class_id IS NULL AND (s.class_id <> t.from_class_id OR s.status <> 'left' OR s.left_reason <> 'graduated')))
    ORDER BY s.full_name LIMIT 1`,
  [termId],
  conn
);
async function putBack(termId, { day, by, session }, conn) {
  await db.query('UPDATE school_students s JOIN school_term_students t ON t.student_id = s.id SET s.class_id = t.from_class_id, s.version = s.version + 1 WHERE t.term_id = ? AND t.to_class_id IS NOT NULL', [termId], conn);
  await db.query(
    `UPDATE school_students s JOIN school_term_students t ON t.student_id = s.id LEFT JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' AND c.amount > c.used_before + c.paid_out
        SET s.status = IF(c.id IS NULL, 'active', 'on_claim'), s.left_on = NULL, s.left_reason = NULL, s.version = s.version + 1 WHERE t.term_id = ? AND t.to_class_id IS NULL`,
    [termId],
    conn
  );
  await db.query(
    `INSERT INTO school_student_events (student_id, kind, happened_on, what, reason, created_by)
     SELECT t.student_id, 'promoted', ?, IF(t.to_class_id IS NULL, CONCAT('Status changed from Inactive to ', IF(s.status = 'active', 'Active', 'On Claim')), CONCAT('Put back from ', b.name, ' to ', a.name)), CONCAT('New session ', ?, ' reversed'), ?
       FROM school_term_students t JOIN school_students s ON s.id = t.student_id JOIN school_classes a ON a.id = t.from_class_id LEFT JOIN school_classes b ON b.id = t.to_class_id WHERE t.term_id = ?`,
    [day, session, by, termId],
    conn
  );
}
const endCharges = (termId, conn) => db.query('UPDATE school_charges SET is_live = 0 WHERE term_id = ?', [termId], conn);

module.exports = { LIVE, current, waiting, live, find, history, lastRejected, insert, setStatus, headcount, open, keepMoves, applyMoves, charge, charged, doneIn, changedSince, putBack, endCharges };
