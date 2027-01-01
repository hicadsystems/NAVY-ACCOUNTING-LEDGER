'use strict';

/* Schools, classes, school fees and the amounts of the scheme. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

// ---- schools ----

const SCHOOL = 'h.id, h.code, h.name, h.level, h.address, h.city, h.local_government, h.state_id, st.name AS state, h.strength, h.is_active';
const SCHOOLS = 'school_schools h LEFT JOIN ref_state st ON st.id = h.state_id';
const STUDENTS = "(SELECT COUNT(*) FROM school_students s WHERE s.school_id = h.id AND s.status <> 'left')";
const USED = 'EXISTS (SELECT 1 FROM school_students s WHERE s.school_id = h.id)';

function schoolFilter(q) {
  if (!q) return { sql: '', params: [] };
  const any = `%${escapeLike(q)}%`;
  return { sql: 'WHERE (h.code LIKE ? OR h.name LIKE ? OR h.city LIKE ? OR h.level LIKE ?)', params: [any, any, any, any] };
}
async function countSchools(q) {
  const { sql, params } = schoolFilter(q);
  return (await db.query(`SELECT COUNT(*) AS n FROM ${SCHOOLS} ${sql}`, params))[0].n;
}
async function schools(q, { limit, offset }) {
  const { sql, params } = schoolFilter(q);
  return db.query(`SELECT ${SCHOOL}, ${STUDENTS} AS students, ${USED} AS used FROM ${SCHOOLS} ${sql} ORDER BY h.level DESC, h.name, h.id LIMIT ? OFFSET ?`, [...params, limit, offset]);
}
const allSchools = (conn = null) => db.query('SELECT id, code, name, level, is_active FROM school_schools ORDER BY level DESC, name', [], conn);
/** `lock`: 'SHARE' for a student put in it, 'UPDATE' to change it. */
async function findSchool(id, conn = null, lock = '') {
  return (await db.query(`SELECT ${SCHOOL}, ${USED} AS used FROM ${SCHOOLS} WHERE h.id = ?${lock ? ` FOR ${lock} OF h` : ''}`, [id], conn))[0] || null;
}
const states = (conn = null) => db.query('SELECT id, name, is_active FROM ref_state ORDER BY sort_order, name', [], conn);

const SCHOOL_WRITTEN = ['code', 'name', 'level', 'address', 'city', 'local_government', 'state_id', 'strength'];
const given = (row) => (c) => (row[c] === undefined || row[c] === '' ? null : row[c]);
const insertSchool = async (row, by, conn) => (await db.query(`INSERT INTO school_schools (${SCHOOL_WRITTEN.join(', ')}, created_by) VALUES (${SCHOOL_WRITTEN.map(() => '?').join(', ')}, ?)`, [...SCHOOL_WRITTEN.map(given(row)), by], conn)).insertId;
const updateSchool = (id, row, conn) => db.query(`UPDATE school_schools SET ${SCHOOL_WRITTEN.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...SCHOOL_WRITTEN.map(given(row)), id], conn);
const useSchool = (id, active, conn) => db.query('UPDATE school_schools SET is_active = ? WHERE id = ?', [active ? 1 : 0, id], conn);

// ---- classes ----

const classes = (conn = null) => db.query(
  `SELECT c.id, c.name, c.level, c.position, c.is_active, (SELECT COUNT(*) FROM school_students s WHERE s.class_id = c.id AND s.status <> 'left') AS students
     FROM school_classes c ORDER BY c.level, c.position, c.id`,
  [],
  conn
);
const findClass = async (id, conn = null, lock = '') => (await db.query(`SELECT id, name, level, position, is_active FROM school_classes WHERE id = ?${lock ? ` FOR ${lock}` : ''}`, [id], conn))[0] || null;
const insertClass = async (row, by, conn) => (await db.query('INSERT INTO school_classes (name, level, position, created_by) VALUES (?, ?, ?, ?)', [row.name, row.level, row.position, by], conn)).insertId;
const orderOf = (level, conn) => db.query('SELECT id, name, position FROM school_classes WHERE level = ? ORDER BY position FOR UPDATE', [level], conn);
/** Every class of the level from this place on, one place later. */
const moveOn = (level, position, conn) => db.query('UPDATE school_classes SET position = position + 1 WHERE level = ? AND position >= ? ORDER BY position DESC', [level, position], conn);
const updateClass = (id, row, conn) => db.query('UPDATE school_classes SET name = ?, position = ? WHERE id = ?', [row.name, row.position, id], conn);
const useClass = (id, active, conn) => db.query('UPDATE school_classes SET is_active = ? WHERE id = ?', [active ? 1 : 0, id], conn);

// ---- fees ----

const FEE = 'id, session, term, level, parent_status, boarding, amount';
const fees = ({ session, term = null }, conn = null) => db.query(
  `SELECT ${FEE} FROM school_fees WHERE session = ?${term ? ' AND term = ?' : ''} ORDER BY term, level, parent_status, boarding`,
  term ? [session, term] : [session],
  conn
);
const feeSessions = async () => (await db.query('SELECT DISTINCT session FROM school_fees ORDER BY session')).map((r) => r.session);
const findFee = async (id, conn = null, lock = false) => (await db.query(`SELECT ${FEE} FROM school_fees WHERE id = ?${lock ? ' FOR UPDATE' : ''}`, [id], conn))[0] || null;
const insertFee = async (f, by, conn) => (await db.query('INSERT INTO school_fees (session, term, level, parent_status, boarding, amount, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', [f.session, f.term, f.level, f.parentStatus, f.boarding, f.amount, by], conn)).insertId;
const updateFee = (id, amount, conn) => db.query('UPDATE school_fees SET amount = ? WHERE id = ?', [amount, id], conn);

// ---- amounts ----

const amounts = () => db.query(
  `SELECT a.*, ${personColumns('eu', 'entered')}, ${personColumns('du', 'decided')} FROM school_amounts a ${personJoin('eu', 'a.entered_by')} ${personJoin('du', 'a.decided_by')} ORDER BY a.kind, a.from_period DESC, a.id DESC`
);
/** The approved amounts of a month: the latest that starts in it or before. `kind`: 'charge' or 'claim'. */
const amountFor = async (kind, period, conn = null) => (await db.query("SELECT * FROM school_amounts WHERE kind = ? AND status = 'approved' AND from_period <= ? ORDER BY from_period DESC LIMIT 1", [kind, period], conn))[0] || null;
const lockAmount = async (id, conn) => (await db.query('SELECT * FROM school_amounts WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const approvedFrom = async (kind, period, conn) => (await db.query('SELECT id FROM school_amounts WHERE kind = ? AND approved_period = ?', [kind, period], conn))[0] || null;
const insertAmount = async (a, by, conn) => (await db.query("INSERT INTO school_amounts (kind, from_period, primary_amount, secondary_amount, status, waiting_kind, entered_by, created_by) VALUES (?, ?, ?, ?, 'waiting', ?, ?, ?)", [a.kind, a.from, a.primary, a.secondary, a.kind, by, by], conn)).insertId;
const approveAmount = (id, by, conn) => db.query("UPDATE school_amounts SET status = 'approved', approved_period = from_period, waiting_kind = NULL, decided_by = ?, decided_at = NOW() WHERE id = ?", [by, id], conn);
const rejectAmount = (id, by, reason, conn) => db.query("UPDATE school_amounts SET status = 'rejected', waiting_kind = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, id], conn);

module.exports = {
  countSchools, schools, allSchools, findSchool, states, insertSchool, updateSchool, useSchool, classes, findClass, orderOf, moveOn, insertClass, updateClass, useClass,
  fees, feeSessions, findFee, insertFee, updateFee, amounts, amountFor, lockAmount, approvedFrom, insertAmount, approveAmount, rejectAmount,
};
