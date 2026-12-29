'use strict';

/* Civilian parents and guardians, and the parents who are members, as the Parent and Guardian tabs list them. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { keyOf, words } = require('../../shared/service-number');

const COLUMNS = 'p.id, p.surname, p.other_names, p.relationship_id, r.name AS relationship, p.phone, p.email, p.address, p.is_parent, p.is_guardian, p.version';
const FROM = 'school_people p JOIN ref_relationship r ON r.id = p.relationship_id';
const childrenOf = (column, id) => `(SELECT GROUP_CONCAT(s.first_name ORDER BY s.first_name SEPARATOR ', ') FROM school_students s WHERE s.${column} = ${id})`;

/** Every parent: the members with a student, and the civilians entered as one. */
function parents(q) {
  const names = words(q);
  const any = names.map((w) => `%${escapeLike(w)}%`);
  const every = (column) => (names.length ? names.map(() => `${column} LIKE ?`).join(' AND ') : 'TRUE');
  const key = keyOf(q);
  const sql = `
    SELECT 'member' AS kind, m.id, m.full_name AS name, m.service_number, COALESCE(k.name, m.rank_text) AS rank_name, NULL AS relationship, NULL AS address, m.phone, m.email, ${childrenOf('member_id', 'm.id')} AS children
      FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id
     WHERE m.id IN (SELECT member_id FROM school_students WHERE member_id IS NOT NULL) AND ((${every('m.full_name')})${key ? ' OR m.number_key LIKE ?' : ''})
    UNION ALL
    SELECT 'civilian', p.id, CONCAT(p.surname, ' ', p.other_names), NULL, NULL, r.name, p.address, p.phone, p.email, ${childrenOf('parent_id', 'p.id')}
      FROM ${FROM} WHERE p.is_parent = 1 AND (${every("CONCAT(p.surname, ' ', p.other_names)")})`;
  return { sql, params: [...any, ...(key ? [`%${escapeLike(key)}%`] : []), ...any] };
}
function guardians(q) {
  const names = words(q);
  return {
    sql: `SELECT 'civilian' AS kind, p.id, CONCAT(p.surname, ' ', p.other_names) AS name, NULL AS service_number, NULL AS rank_name, r.name AS relationship, p.address, p.phone, p.email, ${childrenOf('guardian_id', 'p.id')} AS children
      FROM ${FROM} WHERE p.is_guardian = 1 AND (${names.length ? names.map(() => "CONCAT(p.surname, ' ', p.other_names) LIKE ?").join(' AND ') : 'TRUE'})`,
    params: names.map((w) => `%${escapeLike(w)}%`),
  };
}

const LISTS = { parents, guardians };
async function count(which, q) {
  const { sql, params } = LISTS[which](q);
  return (await db.query(`SELECT COUNT(*) AS n FROM (${sql}) x`, params))[0].n;
}
async function list(which, q, { limit, offset }) {
  const { sql, params } = LISTS[which](q);
  return db.query(`SELECT * FROM (${sql}) x ORDER BY x.name, x.kind, x.id LIMIT ? OFFSET ?`, [...params, limit, offset]);
}

async function options(q, limit) {
  const names = words(q);
  return db.query(
    `SELECT ${COLUMNS} FROM ${FROM} WHERE ${names.map(() => "CONCAT(p.surname, ' ', p.other_names, ' ', p.phone) LIKE ?").join(' AND ')} ORDER BY p.surname, p.other_names, p.id LIMIT ?`,
    [...names.map((w) => `%${escapeLike(w)}%`), limit]
  );
}

async function find(id, conn = null, lock = false) {
  return (await db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE p.id = ?${lock ? ' FOR UPDATE OF p' : ''}`, [id], conn))[0] || null;
}
const bySurname = (surnames) => (surnames.length ? db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE p.surname IN (?) ORDER BY p.surname, p.other_names, p.id`, [surnames]) : []);
const same = async (row, conn) => (await db.query('SELECT id FROM school_people WHERE surname = ? AND other_names = ? AND phone = ?', [row.surname, row.other_names, row.phone], conn))[0] || null;

const WRITTEN = ['surname', 'other_names', 'relationship_id', 'phone', 'email', 'address'];
const values = (row) => WRITTEN.map((c) => row[c] || null);
async function insert(row, role, by, conn) {
  return (await db.query(`INSERT INTO school_people (${WRITTEN.join(', ')}, is_parent, is_guardian, created_by) VALUES (${WRITTEN.map(() => '?').join(', ')}, ?, ?, ?)`, [...values(row), role === 'parent' ? 1 : 0, role === 'guardian' ? 1 : 0, by], conn)).insertId;
}
const update = (id, row, conn) => db.query(`UPDATE school_people SET ${WRITTEN.map((c) => `${c} = ?`).join(', ')}, version = version + 1 WHERE id = ?`, [...values(row), id], conn);
const giveRole = (id, role, conn) => db.query(`UPDATE school_people SET ${role === 'parent' ? 'is_parent' : 'is_guardian'} = 1 WHERE id = ?`, [id], conn);
const relationships = (conn = null) => db.query('SELECT id, name, is_active FROM ref_relationship ORDER BY sort_order, name', [], conn);

module.exports = { count, list, options, find, bySurname, same, insert, update, giveRole, relationships };
