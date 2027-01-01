'use strict';

/* The students and their history. */
const clock = require('../../shared/clock');
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { words } = require('../../shared/service-number');
const { personColumns, personJoin } = require('../../shared/person');
const { COMMISSIONED, regKey } = require('./school.rules');

// the same rule as parentStatus() in school.rules.js, for a filter
const STATUS = `CASE WHEN s.member_id IS NOT NULL THEN CASE WHEN m.class_code IS NULL THEN NULL WHEN m.class_code = '${COMMISSIONED}' THEN 'Officers' ELSE 'Ratings' END
  WHEN s.parent_id IS NOT NULL THEN 'Civilians' ELSE s.given_status END`;
// the date of birth of a child payroll has is payroll's, as it is there today
const COLUMNS = `s.id, s.reg_number, s.reg_key, s.surname, s.first_name, s.middle_name, s.full_name, s.gender, COALESCE(f.birth_date, s.birth_date) AS birth_date, s.age_given, s.age_given_on, s.phone, s.email,
  s.school_id, h.name AS school_name, h.level, h.code AS school_code, s.class_id, c.name AS class_name, s.class_category, s.boarding, s.member_id, s.child_key, s.parent_id, s.guardian_id,
  s.old_parent_name, s.given_status, s.status, s.enrolled_on, s.left_on, s.left_reason, s.version,
  m.service_number, m.full_name AS member_name, m.class_code, COALESCE(k.name, m.rank_text) AS member_rank, m.phone AS member_phone, m.email AS member_email,
  p.surname AS parent_surname, p.other_names AS parent_others, p.phone AS parent_phone, p.email AS parent_email, p.address AS parent_address, pr.name AS parent_relationship,
  g.surname AS guardian_surname, g.other_names AS guardian_others, g.phone AS guardian_phone, g.email AS guardian_email, g.address AS guardian_address, gr.name AS guardian_relationship`;
const FROM = `school_students s JOIN school_schools h ON h.id = s.school_id JOIN school_classes c ON c.id = s.class_id
  LEFT JOIN members m ON m.id = s.member_id LEFT JOIN ref_rank k ON k.id = m.rank_id
  LEFT JOIN member_family f ON f.member_id = s.member_id AND f.kind = 'child' AND f.payroll_key = s.child_key
  LEFT JOIN school_people p ON p.id = s.parent_id LEFT JOIN ref_relationship pr ON pr.id = p.relationship_id
  LEFT JOIN school_people g ON g.id = s.guardian_id LEFT JOIN ref_relationship gr ON gr.id = g.relationship_id`;
// nobody is linked yet; a guardian's student only while an old record names a parent
const TO_LINK = "s.member_id IS NULL AND s.parent_id IS NULL AND (s.guardian_id IS NULL OR s.old_parent_name IS NOT NULL) AND s.status <> 'left'";

// what the old books did not say and nobody has filled in yet; one that is shown as Not Given is found here
const LACKS = {
  gender: 's.gender IS NULL', age: 'COALESCE(f.birth_date, s.birth_date) IS NULL AND s.age_given IS NULL', enrolledOn: 's.enrolled_on IS NULL', parentStatus: `(${STATUS}) IS NULL`,
};

const SORTS = {
  name: 's.full_name', reg: 's.reg_key', school: 'h.name', class: 'h.level, c.position',
  // youngest first: by the date of birth, or by the day an age given puts it at
  age: 'COALESCE(f.birth_date, s.birth_date, DATE_SUB(s.age_given_on, INTERVAL s.age_given YEAR)) DESC',
};

function filter({ status, schoolId, classId, parentStatus, lacks, toLink, q }) {
  const parts = [];
  const params = [];
  const add = (sql, ...values) => { parts.push(sql); params.push(...values); };
  if (status === 'current') add("s.status <> 'left'");
  else if (status) add('s.status = ?', status);
  if (toLink) add(TO_LINK);
  if (schoolId) add('s.school_id = ?', schoolId);
  if (classId) add('s.class_id = ?', classId);
  if (parentStatus) add(`${STATUS} = ?`, parentStatus);
  if (lacks) add(`(${(lacks === 'any' ? Object.values(LACKS) : [LACKS[lacks]]).map((l) => `(${l})`).join(' OR ')})`);
  const names = words(q);
  if (names.length) {
    const any = names.map((w) => `%${escapeLike(w)}%`);
    const every = (column) => names.map(() => `${column} LIKE ?`).join(' AND ');
    add(`((${every('s.full_name')}) OR s.reg_key LIKE ? OR (${every("CONCAT_WS(' ', m.full_name, p.surname, p.other_names, s.old_parent_name)")}))`, ...any, `%${escapeLike(regKey(q))}%`, ...any);
  }
  return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

async function count(f) {
  const { sql, params } = filter(f);
  return (await db.query(`SELECT COUNT(*) AS n FROM ${FROM} ${sql}`, params))[0].n;
}

async function list(f, { limit, offset, sort = 'name' }) {
  const { sql, params } = filter(f);
  return db.query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY ${SORTS[sort] || SORTS.name}, s.full_name, s.id LIMIT ? OFFSET ?`, [...params, limit, offset]);
}

async function counts() {
  const [r] = await db.query(`SELECT SUM(s.status <> 'left') AS current_n, SUM(s.status = 'left') AS left_n, SUM(s.status = 'on_claim') AS claim_n, SUM(${TO_LINK}) AS link_n FROM school_students s`);
  const n = (v) => Number.parseInt(v || '0', 10);
  return { current: n(r.current_n), former: n(r.left_n), claim: n(r.claim_n), link: n(r.link_n) };
}

/** With `conn` and lock, the row is held until the transaction ends. */
async function find(id, conn = null, lock = false) {
  if (lock) await db.query('SELECT id FROM school_students WHERE id = ? FOR UPDATE', [id], conn);
  return (await db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id = ?`, [id], conn))[0] || null;
}

const ofMember = (memberId, conn = null) => db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.member_id = ? ORDER BY s.full_name, s.id`, [memberId], conn);
const ofPerson = (personId) => db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.parent_id = ? OR s.guardian_id = ? ORDER BY s.full_name, s.id`, [personId, personId]);

/** The children payroll has for a member, each with the student it already is. */
async function payrollChildren(memberId, conn = null) {
  return db.query(
    `SELECT f.payroll_key, f.first_name, f.last_name, f.birth_date, s.id AS student_id, s.full_name AS student_name, s.reg_number
       FROM member_family f LEFT JOIN school_students s ON s.member_id = f.member_id AND s.child_key = f.payroll_key
      WHERE f.member_id = ? AND f.kind = 'child' ORDER BY f.birth_date, f.id`,
    [memberId],
    conn
  );
}

const WRITTEN = [
  'reg_number', 'reg_key', 'surname', 'first_name', 'middle_name', 'full_name', 'gender', 'birth_date', 'age_given', 'age_given_on', 'phone', 'email', 'school_id', 'class_id', 'class_category', 'boarding',
  'member_id', 'child_key', 'parent_id', 'guardian_id', 'old_parent_name', 'given_status', 'enrolled_on',
];
const valueOf = (row) => (c) => (row[c] === undefined || row[c] === '' ? null : row[c]);

async function insert(row, by, conn) {
  return (await db.query(`INSERT INTO school_students (${WRITTEN.join(', ')}, created_by) VALUES (${WRITTEN.map(() => '?').join(', ')}, ?)`, [...WRITTEN.map(valueOf(row)), by], conn)).insertId;
}
/** Many at once, and each one's first line of history. */
async function insertMany(rows, { by, what, reason }, conn) {
  for (let i = 0; i < rows.length; i += 500) {
    const part = rows.slice(i, i + 500);
    await db.query(`INSERT INTO school_students (${WRITTEN.join(', ')}, created_by) VALUES ?`, [part.map((r) => [...WRITTEN.map(valueOf(r)), by])], conn);
    await db.query(
      "INSERT INTO school_student_events (student_id, kind, happened_on, what, reason, created_by) SELECT id, 'enrolled', COALESCE(enrolled_on, ?), ?, ?, ? FROM school_students WHERE reg_key IN (?)",
      [clock.today(), what, reason, by, part.map((r) => r.reg_key)],
      conn
    );
  }
}
/** Students just brought in who have left already, all on one day for one reason, with the line of history that says so. */
async function leaveMany(regKeys, { on, reason, what, why, by }, conn) {
  await db.query("UPDATE school_students SET status = 'left', left_on = ?, left_reason = ? WHERE reg_key IN (?)", [on, reason, regKeys], conn);
  await db.query("INSERT INTO school_student_events (student_id, kind, happened_on, what, reason, created_by) SELECT id, 'left', ?, ?, ?, ? FROM school_students WHERE reg_key IN (?)", [on, what, why, by, regKeys], conn);
}
/** `fields`: some of the written columns, or the status and its dates. */
async function update(id, fields, conn) {
  const keys = Object.keys(fields);
  await db.query(`UPDATE school_students SET ${keys.map((k) => `${k} = ?`).join(', ')}, version = version + 1 WHERE id = ?`, [...keys.map(valueOf(fields)), id], conn);
}

const addEvent = (studentId, { kind, on, what, reason = null, by }, conn) => db.query('INSERT INTO school_student_events (student_id, kind, happened_on, what, reason, created_by) VALUES (?, ?, ?, ?, ?, ?)', [studentId, kind, on, what, reason, by], conn);
const events = (studentId) => db.query(`SELECT e.id, e.kind, e.happened_on, e.what, e.reason, e.created_at, ${personColumns('u', 'entered')} FROM school_student_events e ${personJoin('u', 'e.created_by')} WHERE e.student_id = ? ORDER BY e.id DESC`, [studentId]);
/** The last day the student came back, or null. */
async function lastReturn(studentId, conn) {
  return (await db.query("SELECT MAX(happened_on) AS day FROM school_student_events WHERE student_id = ? AND kind = 'returned'", [studentId], conn))[0].day;
}

const LEFT = 'amount - used_before - paid_out';
/** Whether something is left of a granted claim of the student: only then are they on claim. */
const hasClaim = async (studentId, conn) => (await db.query(`SELECT id FROM school_claims WHERE live_student_id = ? AND status = 'granted' AND ${LEFT} > 0`, [studentId], conn)).length > 0;
/** The granted claim of each of these students: a Map of student id to { amount, claim_left }. */
const claimsOf = async (ids) => new Map((ids.length ? await db.query(`SELECT live_student_id AS id, amount, ${LEFT} AS claim_left FROM school_claims WHERE status = 'granted' AND live_student_id IN (?)`, [ids]) : []).map((r) => [r.id, r]));
/** What is left on the claims of every student of a filter. */
async function leftOnClaims(f) {
  const { sql, params } = filter(f);
  return (await db.query(`SELECT COALESCE(SUM(${LEFT}), 0.00) AS n FROM school_claims WHERE status = 'granted' AND live_student_id IN (SELECT s.id FROM ${FROM} ${sql})`, params))[0].n;
}

const byRegKeys = (keys, conn = null) => (keys.length ? db.query('SELECT id, reg_key, reg_number, full_name FROM school_students WHERE reg_key IN (?)', [keys], conn) : []);

/** The members whose surname is one of these, for the proposals of To Link. */
const membersBySurname = (surnames) => (surnames.length ? db.query(
  `SELECT m.id, m.service_number, m.full_name, m.surname, m.other_names, m.status, COALESCE(k.name, m.rank_text) AS rank_name FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id
    WHERE m.status <> 'joined' AND m.surname IN (?) ORDER BY m.status, m.full_name, m.id`,
  [surnames]
) : []);

/** When two records of one member are joined: the students of the newer go to the older. */
async function sharedChildren(olderId, newerId, conn) {
  return db.query(
    `SELECT a.full_name, a.reg_number, b.reg_number AS other_reg FROM school_students a
       JOIN school_students b ON b.member_id = ? AND (b.child_key = a.child_key OR (b.first_name = a.first_name AND b.birth_date = a.birth_date))
      WHERE a.member_id = ?`,
    [newerId, olderId],
    conn
  );
}
const giveStudents = (fromId, toId, conn) => db.query('UPDATE school_students SET member_id = ?, version = version + 1 WHERE member_id = ?', [toId, fromId], conn);

// ---- counted ----

/** Every school with its students by status, day and boarding. */
const bySchool = () => db.query(
  `SELECT h.id, h.code, h.name, h.level, h.strength, h.is_active, CAST(COALESCE(SUM(s.status = 'active'), 0) AS UNSIGNED) AS active_n, CAST(COALESCE(SUM(s.status = 'on_claim'), 0) AS UNSIGNED) AS claim_n,
          CAST(COALESCE(SUM(s.status = 'left'), 0) AS UNSIGNED) AS left_n, CAST(COALESCE(SUM(s.status <> 'left' AND s.boarding = 'day'), 0) AS UNSIGNED) AS day_n,
          CAST(COALESCE(SUM(s.status <> 'left' AND s.boarding = 'boarding'), 0) AS UNSIGNED) AS boarding_n
     FROM school_schools h LEFT JOIN school_students s ON s.school_id = h.id GROUP BY h.id ORDER BY h.level DESC, h.name`
);
const byParentStatus = () => db.query(`SELECT ${STATUS} AS status, COUNT(*) AS n FROM school_students s LEFT JOIN members m ON m.id = s.member_id WHERE s.status <> 'left' GROUP BY 1`);

module.exports = {
  STATUS, count, list, counts, find, ofMember, ofPerson, payrollChildren, insert, insertMany, leaveMany, update, addEvent, events, lastReturn, hasClaim, claimsOf, leftOnClaims, byRegKeys, membersBySurname, sharedChildren, giveStudents, bySchool, byParentStatus,
};
