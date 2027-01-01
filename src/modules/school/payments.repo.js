'use strict';

/* What was charged for a term, what each school says was paid, and who did not pay. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { words } = require('../../shared/service-number');
const { regKey } = require('./school.rules');
const { PEOPLE, JOINS } = require('./papers');

const n = (v) => Number.parseInt(v || '0', 10);
const one = async (sql, params, conn) => (await db.query(sql, params, conn))[0] || null;

// ---- charges ----

const CHARGE = `c.id, c.term_id, c.student_id, c.school_id, c.account_id, c.amount, c.paid, c.held_paid, c.amount - c.held_paid AS to_pay, c.amount - c.paid AS owed, c.defaulter_on, c.defaulter_reason, c.defaulter_upload_id,
  s.reg_number, s.reg_key, s.surname, s.first_name, s.full_name, s.member_id, h.name AS school_name, h.city, h.level, t.session, t.term`;
const CHARGED = `school_charges c JOIN school_students s ON s.id = c.student_id JOIN school_schools h ON h.id = c.school_id JOIN school_terms t ON t.id = c.term_id`;

/** `f`: { termId, schoolId, session, defaulters, asked, q }; `asked` leaves out a charge that money held paid whole, or with false leaves only those. */
function chargeFilter({ termId, schoolId, session, studentId, defaulters, asked, q }) {
  const parts = ['c.is_live = 1'];
  const params = [];
  const add = (sql, ...values) => { parts.push(sql); params.push(...values); };
  if (termId) add('c.term_id = ?', termId);
  if (schoolId) add('c.school_id = ?', schoolId);
  if (studentId) add('c.student_id = ?', studentId);
  if (session) add('t.session = ?', session);
  if (defaulters) add('c.defaulter_on IS NOT NULL AND c.paid < c.amount');
  if (asked !== undefined) add(asked ? 'c.held_paid < c.amount' : 'c.held_paid = c.amount');
  const names = words(q);
  if (names.length) add(`((${names.map(() => 's.full_name LIKE ?').join(' AND ')}) OR s.reg_key LIKE ? OR h.name LIKE ?)`, ...names.map((w) => `%${escapeLike(w)}%`), `%${escapeLike(regKey(q))}%`, `%${escapeLike(q)}%`);
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}
async function countCharges(f, conn = null) {
  const { sql, params } = chargeFilter(f);
  const r = await one(`SELECT COUNT(*) AS n, COUNT(DISTINCT c.student_id) AS students, COALESCE(SUM(c.amount), 0.00) AS amount, COALESCE(SUM(c.held_paid), 0.00) AS held, COALESCE(SUM(c.amount - c.held_paid), 0.00) AS to_pay, COALESCE(SUM(c.amount - c.paid), 0.00) AS owed FROM ${CHARGED} ${sql}`, params, conn);
  return { n: r.n, students: r.students, amount: r.amount, held: r.held, to_pay: r.to_pay, owed: r.owed };
}
const ORDERS = { school: 'h.name, s.full_name, c.id', name: 's.full_name, t.session, t.term, c.id', term: 't.session, t.term, h.name, s.full_name, c.id' };
function charges(f, { limit, offset = 0, order = 'school' }, conn = null) {
  const { sql, params } = chargeFilter(f);
  return db.query(`SELECT ${CHARGE} FROM ${CHARGED} ${sql} ORDER BY ${ORDERS[order]} LIMIT ? OFFSET ?`, [...params, limit, offset], conn);
}
const findCharge = (id, conn = null) => one(`SELECT ${CHARGE}, c.is_live FROM ${CHARGED} WHERE c.id = ?`, [id], conn);
/** The sessions that still have a defaulter, newest first. */
const defaulterSessions = async () => (await db.query('SELECT DISTINCT t.session FROM school_charges c JOIN school_terms t ON t.id = c.term_id WHERE c.is_live = 1 AND c.defaulter_on IS NOT NULL AND c.paid < c.amount ORDER BY t.session DESC')).map((r) => r.session);

/** Each school with a charge in the term: { school_id, name, city, level, n, due, received, from_held, owed, unpaid }; `received` counts what money held paid; `unpaid` neither paid nor a defaulter. */
const standing = (termId, conn = null) => db.query(
  `SELECT c.school_id, h.name, h.city, h.level, COUNT(*) AS n, SUM(c.amount) AS due, SUM(c.paid) AS received, SUM(c.held_paid) AS from_held, SUM(c.amount - c.paid) AS owed, CAST(SUM(c.paid < c.amount AND c.defaulter_on IS NULL) AS UNSIGNED) AS unpaid,
          SUM(IF(c.defaulter_on IS NULL, c.amount - c.paid, 0.00)) AS unpaid_total
     FROM school_charges c JOIN school_schools h ON h.id = c.school_id WHERE c.term_id = ? AND c.is_live = 1 GROUP BY c.school_id, h.name, h.city, h.level ORDER BY h.name, c.school_id`,
  [termId],
  conn
);
/** What a school still owes for a term, a row a student, held to the end of the transaction. */
const owed = (termId, schoolId, conn) => db.query(
  `SELECT c.id, c.student_id, c.account_id, c.amount - c.paid AS owed, c.defaulter_on, s.reg_number, s.reg_key FROM school_charges c JOIN school_students s ON s.id = c.student_id
    WHERE c.term_id = ? AND c.school_id = ? AND c.is_live = 1 AND c.paid < c.amount ORDER BY s.full_name, c.id FOR UPDATE`,
  [termId, schoolId],
  conn
);
/** Everybody of the school who owes for the term and is not yet a defaulter: how many. */
const recordDefaulters = async ({ termId, schoolId, day, reason, by }, conn) => (await db.query(
  'UPDATE school_charges SET defaulter_on = ?, defaulter_reason = ?, defaulter_by = ? WHERE term_id = ? AND school_id = ? AND is_live = 1 AND paid < amount AND defaulter_on IS NULL',
  [day, reason, by, termId, schoolId],
  conn
)).affectedRows;

// ---- uploads ----

// what was used of the money held, by the whole upload and by one row of it
const USED_OF = 'COALESCE((SELECT SUM(x.amount) FROM school_held_uses x JOIN school_upload_lines y ON y.id = x.line_id WHERE y.upload_id = p.id AND x.is_live = 1), 0.00) AS held_used';
const USED_OF_LINE = 'COALESCE((SELECT SUM(x.amount) FROM school_held_uses x WHERE x.line_id = l.id AND x.is_live = 1), 0.00) AS held_used';
const UPLOAD = `p.*, ${USED_OF}, h.name AS school_name, h.city, h.level, t.session, t.term, s.full_name AS late_name, s.reg_number AS late_reg, c.student_id AS late_student, ${PEOPLE}`;
const TAKEN = `school_uploads p JOIN school_schools h ON h.id = p.school_id JOIN school_terms t ON t.id = p.term_id LEFT JOIN school_charges c ON c.id = p.charge_id LEFT JOIN school_students s ON s.id = c.student_id ${JOINS}`;
const OPEN = "(p.status IN ('draft', 'waiting') OR (p.status = 'posted' AND p.reversal_by IS NOT NULL))";
const PENDING = "p.status IN ('draft', 'waiting')"; // whose differences are listed

function uploadFilter({ termId, open, q }) {
  const parts = ['1 = 1'];
  const params = [];
  if (termId) { parts.push('p.term_id = ?'); params.push(termId); }
  if (open) parts.push(OPEN);
  if (q) { parts.push('(p.number LIKE ? OR p.file_name LIKE ? OR p.receipt_number LIKE ? OR h.name LIKE ? OR s.full_name LIKE ?)'); params.push(...Array(5).fill(`%${escapeLike(q)}%`)); }
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}
async function countUploads(f) {
  const { sql, params } = uploadFilter(f);
  return (await one(`SELECT COUNT(*) AS n FROM ${TAKEN} ${sql}`, params)).n;
}
function uploads(f, { limit, offset }) {
  const { sql, params } = uploadFilter(f);
  return db.query(`SELECT ${UPLOAD} FROM ${TAKEN} ${sql} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
}
const findUpload = (id, conn = null) => one(`SELECT ${UPLOAD} FROM ${TAKEN} WHERE p.id = ?`, [id], conn);
/** For the tabs: { open, unsettled }. */
async function openCounts() {
  const r = await one(`SELECT COUNT(*) AS open, COALESCE(SUM(IF(p.status = 'draft', p.unsettled_count, 0)), 0) AS unsettled FROM school_uploads p WHERE ${OPEN}`, []);
  return { open: r.open, unsettled: n(r.unsettled) };
}
/** The file of each school in the term that counts most: a draft, one that waits, or the last posted. Map(school id -> { id, status }). */
async function latest(termId, conn = null) {
  const rows = await db.query("SELECT id, school_id, status, reversal_by FROM school_uploads WHERE term_id = ? AND kind = 'file' AND status IN ('draft', 'waiting', 'posted') ORDER BY FIELD(status, 'posted', 'waiting', 'draft'), id", [termId], conn);
  return new Map(rows.map((r) => [r.school_id, r]));
}
const insertUpload = async (row, conn) => (await db.query('INSERT INTO school_uploads SET ?', [row], conn)).insertId;
const fileTaken = (termId, hash, conn) => one('SELECT number FROM school_uploads WHERE term_id = ? AND live_hash = ?', [termId, hash], conn);

// ---- the rows of an upload ----

const LINE = `l.*, ${USED_OF_LINE}, s.full_name AS student_name, s.surname, s.reg_number AS student_reg, h.city, h.level, m.full_name AS match_name`;
const ROWS = 'school_upload_lines l JOIN school_uploads p ON p.id = l.upload_id JOIN school_schools h ON h.id = p.school_id LEFT JOIN school_students s ON s.id = l.student_id LEFT JOIN school_students m ON m.id = l.match_student_id';
const DIFFERS = "(l.state <> 'matched' OR l.action IS NOT NULL)";

const lines = (uploadId, conn = null) => db.query('SELECT * FROM school_upload_lines WHERE upload_id = ? ORDER BY row_no IS NULL, row_no, id', [uploadId], conn);
const findLine = (uploadId, id, conn) => one(`SELECT ${LINE} FROM ${ROWS} WHERE l.upload_id = ? AND l.id = ?`, [uploadId, id], conn);

/** `f`: { uploadId, pending, differs: true | false | undefined, q }. */
function lineFilter({ uploadId, pending, differs, q }) {
  const parts = ['1 = 1'];
  const params = [];
  if (uploadId) { parts.push('l.upload_id = ?'); params.push(uploadId); }
  if (pending) parts.push(PENDING);
  if (differs !== undefined) parts.push(differs ? DIFFERS : `NOT ${DIFFERS}`);
  const names = words(q);
  if (names.length) { parts.push(`((${names.map(() => 's.full_name LIKE ?').join(' AND ')}) OR l.reg_number LIKE ? OR p.number LIKE ?)`); params.push(...names.map((w) => `%${escapeLike(w)}%`), `%${escapeLike(q)}%`, `%${escapeLike(q)}%`); }
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}
async function countLines(f) {
  const { sql, params } = lineFilter(f);
  const r = await one(`SELECT COUNT(*) AS n, COALESCE(SUM(l.is_settled = 0), 0) AS unsettled FROM ${ROWS} ${sql}`, params);
  return { n: r.n, unsettled: n(r.unsettled) };
}
function listLines(f, { limit, offset = 0 }) {
  const { sql, params } = lineFilter(f);
  return db.query(`SELECT ${LINE}, p.number AS upload_number, p.status AS upload_status, t.session, t.term FROM ${ROWS} JOIN school_terms t ON t.id = p.term_id ${sql} ORDER BY p.id DESC, l.row_no IS NULL, l.row_no, l.id LIMIT ? OFFSET ?`, [...params, limit, offset]);
}

const LINE_COLUMNS = ['row_no', 'reg_number', 'school_name', 'file_amount', 'amount', 'student_id', 'charge_id', 'expected', 'state', 'is_settled', 'applied', 'held', 'is_defaulter'];
async function insertLines(uploadId, rows, by, conn) {
  for (let i = 0; i < rows.length; i += 500) await db.query(`INSERT INTO school_upload_lines (upload_id, ${LINE_COLUMNS.join(', ')}, created_by) VALUES ?`, [rows.slice(i, i + 500).map((r) => [uploadId, ...LINE_COLUMNS.map((c) => r[c] ?? null), by])], conn);
}
const updateLine = (id, fields, conn) => db.query('UPDATE school_upload_lines SET ? WHERE id = ?', [fields, id], conn);
/** Lines of students the file no longer leaves out. */
const dropMissing = (ids, conn) => (ids.length ? db.query('DELETE FROM school_upload_lines WHERE id IN (?) AND row_no IS NULL', [ids], conn) : null);

const byRegKeys = async (keys, conn = null) => {
  const found = [];
  for (let i = 0; i < keys.length; i += 1000) found.push(...await db.query('SELECT id, reg_key, reg_number, full_name FROM school_students WHERE reg_key IN (?)', [keys.slice(i, i + 1000)], conn));
  return new Map(found.map((s) => [s.reg_key, s]));
};

/** Who settled a row of it, and the members whose children are in it. */
const settledBy = async (uploadId, conn = null) => (await db.query('SELECT DISTINCT action_by AS id FROM school_upload_lines WHERE upload_id = ? AND action_by IS NOT NULL', [uploadId], conn)).map((r) => r.id);
const parentsIn = async (uploadId, conn = null) => (await db.query('SELECT DISTINCT s.member_id AS id FROM school_upload_lines l JOIN school_students s ON s.id = l.student_id WHERE l.upload_id = ? AND s.member_id IS NOT NULL', [uploadId], conn)).map((r) => r.id);

// ---- posting and undoing ----

/** What a posting takes, by the account each charge is on: [{ account_id, total }]. */
const appliedByAccount = (uploadId, conn = null) => db.query('SELECT c.account_id, SUM(l.applied) AS total FROM school_upload_lines l JOIN school_charges c ON c.id = l.charge_id WHERE l.upload_id = ? AND l.applied > 0 GROUP BY c.account_id ORDER BY c.account_id', [uploadId], conn);
async function applyLines(uploadId, { day, by }, conn) {
  await db.query('UPDATE school_charges c JOIN school_upload_lines l ON l.charge_id = c.id SET c.paid = c.paid + l.applied WHERE l.upload_id = ? AND l.applied > 0', [uploadId], conn);
  await db.query(
    'UPDATE school_charges c JOIN school_upload_lines l ON l.charge_id = c.id SET c.defaulter_on = ?, c.defaulter_reason = l.action_reason, c.defaulter_by = ?, c.defaulter_upload_id = l.upload_id WHERE l.upload_id = ? AND l.is_defaulter = 1 AND c.defaulter_on IS NULL',
    [day, by, uploadId],
    conn
  );
}
async function undoLines(uploadId, conn) {
  await db.query('UPDATE school_charges c JOIN school_upload_lines l ON l.charge_id = c.id SET c.paid = c.paid - l.applied WHERE l.upload_id = ? AND l.applied > 0', [uploadId], conn);
  await db.query('UPDATE school_charges SET defaulter_on = NULL, defaulter_reason = NULL, defaulter_by = NULL, defaulter_upload_id = NULL WHERE defaulter_upload_id = ?', [uploadId], conn);
}
/** An upload after this one that counts and is about one of its charges: { number }, or null. */
const laterOn = (uploadId, conn = null) => one(
  `SELECT p.number FROM school_upload_lines l JOIN school_upload_lines o ON o.charge_id = l.charge_id AND o.upload_id > l.upload_id JOIN school_uploads p ON p.id = o.upload_id AND p.status IN ('draft', 'waiting', 'posted')
    WHERE l.upload_id = ? ORDER BY p.id DESC LIMIT 1`,
  [uploadId],
  conn
);
const liveCharges = async (uploadId, conn) => (await one('SELECT COUNT(*) AS n FROM school_upload_lines l JOIN school_charges c ON c.id = l.charge_id WHERE l.upload_id = ? AND c.is_live = 0', [uploadId], conn)).n === 0;

/** The later payment that waits for a charge, or null. */
const lateWaiting = (chargeId, conn = null) => one("SELECT id, number FROM school_uploads WHERE open_charge_id = ?", [chargeId], conn);

module.exports = {
  countCharges, charges, findCharge, defaulterSessions, standing, owed, recordDefaulters, countUploads, uploads, findUpload, openCounts, latest, insertUpload, fileTaken, lines, findLine, countLines, listLines, insertLines, updateLine, dropMissing,
  byRegKeys, settledBy, parentsIn, appliedByAccount, applyLines, undoLines, laterOn, liveCharges, lateWaiting,
};
