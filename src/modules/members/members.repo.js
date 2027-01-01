'use strict';

/*
 * Reading the member register. Nothing here writes: the register is payroll's copy (members.refresh.repo.js).
 * A record joined to an older one is in no list; asked for by its id, the older one is answered.
 */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { keyOf, words } = require('../../shared/service-number');

const RANK = 'COALESCE(k.name, m.rank_text)';
const JOIN = 'LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN payroll_classes p ON p.code = m.class_code';
const TO_SETTLE = 'EXISTS (SELECT 1 FROM member_settlements s WHERE s.open_member_id = m.id)';

/** What a search box finds: a number however it is typed, a former one, every word of the name, or the rank. */
function search(q) {
  const key = keyOf(q);
  const names = words(q);
  if (!names.length) return { sql: '', params: [] };
  const any = (text) => `%${escapeLike(text)}%`;
  const parts = [`(${names.map(() => 'm.full_name LIKE ?').join(' AND ')})`, 'm.rank_id IN (SELECT id FROM ref_rank WHERE code = ? OR name = ?)'];
  const params = [...names.map(any), q, q];
  if (key) {
    parts.push('m.number_key LIKE ?', 'm.id IN (SELECT member_id FROM member_numbers WHERE number_key LIKE ?)');
    params.push(any(key), any(key));
  }
  return { sql: `AND (${parts.join(' OR ')})`, params };
}

function filter({ tab, classCode, q }) {
  const s = search(q);
  const params = [];
  let sql = tab === 'all' ? "WHERE m.status <> 'joined'" : 'WHERE m.status = ?';
  if (tab !== 'all') params.push(tab);
  if (classCode) { sql += ' AND m.class_code = ?'; params.push(classCode); }
  return { sql: `${sql} ${s.sql}`, params: [...params, ...s.params] };
}

async function count(f) {
  const { sql, params } = filter(f);
  return (await db.query(`SELECT COUNT(*) AS n FROM members m ${sql}`, params))[0].n;
}

async function list(f, { limit, offset }) {
  const { sql, params } = filter(f);
  return db.query(
    `SELECT m.id, m.service_number, m.full_name, ${RANK} AS rank_name, m.gender, m.bank_account, m.class_code, p.name AS class_name, m.status, m.in_payroll, ${TO_SETTLE} AS to_settle
       FROM members m ${JOIN} ${sql} ORDER BY m.number_key, m.id LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
}

async function counts() {
  const rows = await db.query("SELECT status, COUNT(*) AS n FROM members WHERE status <> 'joined' GROUP BY status");
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

const classes = () => db.query('SELECT code, name FROM payroll_classes ORDER BY code');

/** For the search select: whoever fits, those who have not left first. */
async function options(q, { limit, offset }) {
  const s = search(q);
  return db.query(
    `SELECT m.id, m.service_number, m.full_name, ${RANK} AS rank_name, m.status, m.in_payroll FROM members m ${JOIN}
      WHERE m.status <> 'joined' ${s.sql} ORDER BY m.status, m.number_key, m.id LIMIT ? OFFSET ?`,
    [...s.params, limit, offset]
  );
}

/** The record that stands for this id, with its former numbers and the ids of what was joined to it. */
async function find(id, conn = null) {
  const m = (await db.query(
    `SELECT m.*, ${RANK} AS rank_name, k.code AS rank_code, p.name AS class_name, b.name AS bank_name, ${TO_SETTLE} AS to_settle
       FROM members m ${JOIN} LEFT JOIN ref_bank b ON b.code = m.bank_code
      WHERE m.id = COALESCE((SELECT joined_into_id FROM members WHERE id = ?), ?)`,
    [id, id],
    conn
  ))[0];
  if (!m) return null;
  const former = await db.query('SELECT service_number, until_date FROM member_numbers WHERE member_id = ? ORDER BY until_date DESC, id DESC', [m.id], conn);
  const joined = await db.query('SELECT id FROM members WHERE joined_into_id = ?', [m.id], conn);
  return { ...m, former, ids: [m.id, ...joined.map((j) => j.id)] };
}

async function family(memberIds, conn = null) {
  return db.query('SELECT kind, first_name, last_name, relationship, phone, kin_type, birth_date, married_on, active_text FROM member_family WHERE member_id IN (?) ORDER BY kind, birth_date, id', [memberIds], conn);
}

/** Members by their number however it is written, or by one they had before: [{ key, id, service_number, full_name, former }]. */
async function byKeys(keys, conn = null) {
  if (!keys.length) return [];
  const now = await db.query("SELECT number_key AS `key`, id, service_number, full_name, class_code, 0 AS former FROM members WHERE number_key IN (?)", [keys], conn);
  const seen = new Set(now.map((r) => r.key));
  const rest = keys.filter((k) => !seen.has(k));
  if (!rest.length) return now;
  const before = await db.query(
    "SELECT n.number_key AS `key`, m.id, m.service_number, m.full_name, m.class_code, 1 AS former FROM member_numbers n JOIN members m ON m.id = n.member_id WHERE n.number_key IN (?) AND m.status <> 'joined'",
    [rest],
    conn
  );
  return [...now, ...before];
}

module.exports = { count, list, counts, classes, options, find, family, byKeys };
