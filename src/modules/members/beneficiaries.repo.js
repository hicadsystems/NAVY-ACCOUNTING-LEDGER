'use strict';

/*
 * The sets of beneficiaries. waiting_member_id and current_member_id make "one waiting, one in force" true in the
 * database; the table's own checks refuse a write that forgets them, or an approval by whoever entered the set.
 */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');

const SET = `SELECT s.*, ${personColumns('e', 'entered')}, ${personColumns('c', 'changed')}, ${personColumns('d', 'decided')}
  FROM beneficiary_sets s ${personJoin('e', 's.entered_by')} ${personJoin('c', 's.changed_by')} ${personJoin('d', 's.decided_by')}`;

const current = async (memberId, conn = null) => (await db.query(`${SET} WHERE s.current_member_id = ?`, [memberId], conn))[0] || null;
const waiting = async (memberId, conn = null) => (await db.query(`${SET} WHERE s.waiting_member_id = ?`, [memberId], conn))[0] || null;

/** Holds the member's own row, so two changes of one member's beneficiaries follow one another. */
async function lockMember(memberId, conn) {
  return (await db.query('SELECT id, service_number, full_name, status FROM members WHERE id = ? FOR UPDATE', [memberId], conn))[0] || null;
}

/** The people of these sets, in their order. */
async function people(setIds, conn = null) {
  if (!setIds.length) return [];
  return db.query(
    `SELECT b.id, b.set_id, b.position, b.name, b.relationship_id, r.name AS relationship, b.share, b.phone, b.address, b.bank_id, k.name AS bank, b.account_number
       FROM beneficiaries b JOIN ref_relationship r ON r.id = b.relationship_id LEFT JOIN ref_bank k ON k.id = b.bank_id
      WHERE b.set_id IN (?) ORDER BY b.set_id, b.position`,
    [setIds],
    conn
  );
}

async function countPast(memberId, conn = null) {
  return (await db.query("SELECT COUNT(*) AS n FROM beneficiary_sets WHERE member_id = ? AND status <> 'waiting'", [memberId], conn))[0].n;
}

async function past(memberId, { limit, offset }, conn = null) {
  return db.query(`${SET} WHERE s.member_id = ? AND s.status <> 'waiting' ORDER BY s.id DESC LIMIT ? OFFSET ?`, [memberId, limit, offset], conn);
}

/** Of these ids, the ones that may be chosen now: { relationships: Set, banks: Set }. */
async function choices(relationshipIds, bankIds, conn) {
  const active = async (table, ids) => new Set(ids.length ? (await db.query(`SELECT id FROM ${table} WHERE id IN (?) AND is_active = 1`, [ids], conn)).map((r) => r.id) : []);
  return { relationships: await active('ref_relationship', relationshipIds), banks: await active('ref_bank', bankIds) };
}

async function insertSet(memberId, by, conn) {
  return (await db.query("INSERT INTO beneficiary_sets (member_id, waiting_member_id, status, entered_by, created_by) VALUES (?, ?, 'waiting', ?, ?)", [memberId, memberId, by, by], conn)).insertId;
}

async function touchSet(setId, by, conn) {
  await db.query('UPDATE beneficiary_sets SET version = version + 1, changed_by = ? WHERE id = ?', [by, setId], conn);
}

async function writePeople(setId, rows, conn) {
  await db.query('DELETE FROM beneficiaries WHERE set_id = ?', [setId], conn);
  if (!rows.length) return;
  await db.query(
    'INSERT INTO beneficiaries (set_id, position, name, relationship_id, share, phone, address, bank_id, account_number) VALUES ?',
    [rows.map((r, i) => [setId, i + 1, r.name, r.relationshipId, r.share, r.phone || null, r.address || null, r.bankId, r.accountNumber || null])],
    conn
  );
}

/** The waiting set is in force from now on; the one before it is kept as replaced. */
async function putInForce(set, by, conn) {
  await db.query("UPDATE beneficiary_sets SET status = 'replaced', current_member_id = NULL, replaced_at = NOW() WHERE current_member_id = ?", [set.member_id], conn);
  await db.query("UPDATE beneficiary_sets SET status = 'approved', waiting_member_id = NULL, current_member_id = member_id, decided_by = ?, decided_at = NOW() WHERE id = ?", [by, set.id], conn);
}

async function reject(setId, by, reason, conn) {
  await db.query("UPDATE beneficiary_sets SET status = 'rejected', waiting_member_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, setId], conn);
}

// ---- two records of one member joined ----

async function countWaitingOf(memberIds, conn) {
  return (await db.query('SELECT id FROM beneficiary_sets WHERE waiting_member_id IN (?) FOR UPDATE', [memberIds], conn)).length;
}

/** The sets of the newer record go to the older. Of two in force, the one approved last stays; the other is history. */
async function giveSets(fromId, toId, conn) {
  const inForce = await db.query('SELECT id FROM beneficiary_sets WHERE current_member_id IN (?) ORDER BY decided_at DESC, id DESC FOR UPDATE', [[fromId, toId]], conn);
  for (const s of inForce.slice(1)) await db.query("UPDATE beneficiary_sets SET status = 'replaced', current_member_id = NULL, replaced_at = NOW() WHERE id = ?", [s.id], conn);
  await db.query("UPDATE beneficiary_sets SET member_id = ?, current_member_id = IF(status = 'approved', ?, NULL) WHERE member_id = ?", [toId, toId, fromId], conn);
}

module.exports = {
  current, waiting, lockMember, people, countPast, past, choices, insertSet, touchSet, writePeople, putInForce, reject, countWaitingOf, giveSets,
};
