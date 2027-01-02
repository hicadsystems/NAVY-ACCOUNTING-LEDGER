'use strict';

/*
 * The only file that writes the member register (npm run check refuses it anywhere else): the refresh from payroll,
 * and the joining of two records once a number is settled. The runs and what they changed are written here too.
 */
const db = require('../../db');
const lock = require('../../shared/alone');
const { FIELDS } = require('./members.payroll');

const CHUNK = 1000;
const PAYROLL_COLUMNS = Object.keys(FIELDS);
const COLUMNS = ['service_number', 'number_key', 'full_name', ...PAYROLL_COLUMNS, 'rank_id', 'status', 'in_payroll', 'gone_on'];
const FAMILY_COLUMNS = ['first_name', 'last_name', 'relationship', 'phone', 'kin_type', 'birth_date', 'married_on', 'active_text'];

function* chunks(rows, size = CHUNK) {
  for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}

// ---- one at a time ----

/** Runs `work` as the only one changing the register; when another is at it, `busy()` answers instead. */
const alone = (work, options) => lock.alone('members', work, options);
/** Whether something is changing the register at this moment. */
const isBusy = () => lock.isBusy('members');

// ---- the runs ----

/** Closes the runs that never ended. Called with the lock held, so whoever started them is dead. */
async function closeDeadRuns(problem) {
  await db.query("UPDATE member_refreshes SET status = 'failed', finished_at = NOW(), problem = ? WHERE status = 'running'", [problem]);
}

async function startRun(by, allowedGone) {
  return (await db.query('INSERT INTO member_refreshes (started_by, created_by, allowed_gone) VALUES (?, ?, ?)', [by, by, allowedGone])).insertId;
}

async function finishRun(id, r, conn = null) {
  await db.query(
    `UPDATE member_refreshes SET status = ?, finished_at = NOW(), people = ?, added = ?, changed = ?, has_left = ?, returned = ?, renumbered = ?, gone = ?,
            problem = ?, missing = ?, notices = ? WHERE id = ?`,
    [r.status, r.people || 0, r.added || 0, r.changed || 0, r.left || 0, r.returned || 0, r.renumbered || 0, r.gone || 0,
      r.problem ? r.problem.slice(0, 500) : null, r.missing ? JSON.stringify(r.missing) : null, r.notices ? JSON.stringify(r.notices) : null, id],
    conn
  );
}

// ---- what is here now ----

async function register(conn) {
  const members = await db.query(`SELECT id, joined_into_id, ${COLUMNS.join(', ')} FROM members WHERE status <> 'joined' ORDER BY id`, [], conn);
  const numbers = await db.query('SELECT member_id, number_key FROM member_numbers', [], conn);
  const open = await db.query("SELECT id, member_id, kind, status FROM member_settlements WHERE status IN ('open', 'proposed')", [], conn);
  const different = await db.query("SELECT member_id, other_id, suggested_id FROM member_settlements WHERE status = 'settled' AND answer = 'different' AND kind = 'double'", [], conn);
  return {
    members,
    numbers,
    open: new Map(open.map((o) => [o.member_id, o])),
    different: new Set(different.map((d) => `${d.member_id}-${d.other_id || d.suggested_id}`)),
  };
}

async function ranks(conn) {
  return db.query('SELECT id, name, code FROM ref_rank', [], conn);
}

async function familyRows(conn) {
  return db.query(`SELECT id, member_id, kind, payroll_key, ${FAMILY_COLUMNS.join(', ')} FROM member_family`, [], conn);
}

// ---- the writes ----

/** rows: [{ service_number, number_key, ... }] of new members. Answers Map(number key → id). */
async function addMembers(rows, conn) {
  const ids = new Map();
  for (const part of chunks(rows)) {
    await db.query(`INSERT INTO members (${COLUMNS.join(', ')}) VALUES ?`, [part.map((r) => COLUMNS.map((c) => r[c] ?? null))], conn);
    for (const r of await db.query('SELECT id, number_key FROM members WHERE number_key IN (?)', [part.map((p) => p.number_key)], conn)) ids.set(r.number_key, r.id);
  }
  return ids;
}

/** Whole rows of members that changed. Numbers that change hands are let go of first, so no two meet on the way. */
async function updateMembers(rows, conn) {
  const moved = rows.filter((r) => r.keyChanged).map((r) => r.id);
  for (const part of chunks(moved)) await db.query("UPDATE members SET number_key = CONCAT('#', id) WHERE id IN (?)", [part], conn);
  for (const r of rows.filter((x) => x.keyChanged)) await db.query('UPDATE members SET number_key = ? WHERE id = ?', [r.number_key, r.id], conn);
  const columns = ['id', ...COLUMNS];
  for (const part of chunks(rows)) {
    await db.query(
      `INSERT INTO members (${columns.join(', ')}) VALUES ? AS n ON DUPLICATE KEY UPDATE ${COLUMNS.map((c) => `${c} = n.${c}`).join(', ')}`,
      [part.map((r) => columns.map((c) => r[c] ?? null))],
      conn
    );
  }
}

async function markGone(ids, today, conn) {
  for (const part of chunks(ids)) await db.query('UPDATE members SET in_payroll = 0, gone_on = ? WHERE id IN (?)', [today, part], conn);
}

// where a member can be named, beside what the refresh itself writes of them: [table, columns]
const RECORDS = [
  ['accounts', 'member_id'], ['users', 'member_id'], ['members', 'joined_into_id'], ['beneficiary_sets', 'member_id'], ['contribution_receipts', 'member_id'], ['payroll_lines', 'member_id'],
  ['payroll_posted', 'member_id'], ['school_students', 'member_id'], ['loans', 'member_id'], ['loan_repayment_items', 'member_id'], ['loan_standings', 'member_id'], ['loan_receipts', 'member_id'],
  ['loan_refunds', 'member_id'], ['opening_loans', 'member_id'], ['claims', 'member_id'], ['navip_records', 'member_id'],
];
/** Of these members, those something is recorded of: Set of ids. */
async function withRecords(ids, conn) {
  const out = new Set();
  for (const part of chunks(ids)) {
    for (const [table, column] of RECORDS) for (const r of await db.query(`SELECT DISTINCT ${column} AS id FROM ${table} WHERE ${column} IN (?)`, [part], conn)) out.add(r.id);
    for (const r of await db.query("SELECT member_id, suggested_id, other_id FROM member_settlements WHERE status <> 'open' AND (member_id IN (?) OR suggested_id IN (?) OR other_id IN (?))", [part, part, part], conn)) [r.member_id, r.suggested_id, r.other_id].forEach((id) => out.add(id));
  }
  return out;
}
/** Takes members nothing is recorded of off the register, with what the refresh wrote of them. */
async function takeOff(ids, conn) {
  for (const part of chunks(ids)) {
    await db.query('UPDATE member_settlements SET suggested_id = NULL WHERE suggested_id IN (?)', [part], conn);
    for (const table of ['member_settlements', 'member_refresh_changes', 'member_family', 'member_ranks', 'member_numbers']) await db.query(`DELETE FROM ${table} WHERE member_id IN (?)`, [part], conn);
    await db.query('DELETE FROM members WHERE id IN (?)', [part], conn);
  }
}

/** rows: [[member id, number, key, until]] */
async function addFormerNumbers(rows, conn) {
  for (const part of chunks(rows)) {
    await db.query('INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES ? AS n ON DUPLICATE KEY UPDATE until_date = n.until_date', [part], conn);
  }
}

/** A number in use again is not a former one. */
async function dropFormerNumbers(pairs, conn) {
  for (const [memberId, key] of pairs) await db.query('DELETE FROM member_numbers WHERE member_id = ? AND number_key = ?', [memberId, key], conn);
}

/** rows: [[member id, from date, rank id, rank text]] */
async function addRanks(rows, conn) {
  for (const part of chunks(rows)) {
    await db.query('INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) VALUES ? AS n ON DUPLICATE KEY UPDATE rank_id = n.rank_id, rank_text = n.rank_text', [part], conn);
  }
}

/** A rank that has been added to the Rank table since: the ranks kept by payroll's word for it get it too. */
async function matchOldRanks(pairs, conn) {
  for (const [text, id] of pairs) await db.query('UPDATE member_ranks SET rank_id = ? WHERE rank_text = ? AND NOT rank_id <=> ?', [id, text, id], conn);
}

async function writeFamily({ upserts, removes }, conn) {
  const columns = ['member_id', 'kind', 'payroll_key', ...FAMILY_COLUMNS];
  for (const part of chunks(upserts)) {
    await db.query(
      `INSERT INTO member_family (${columns.join(', ')}) VALUES ? AS n ON DUPLICATE KEY UPDATE ${FAMILY_COLUMNS.map((c) => `${c} = n.${c}`).join(', ')}`,
      [part.map((r) => columns.map((c) => r[c] ?? null))],
      conn
    );
  }
  for (const part of chunks(removes)) await db.query('DELETE FROM member_family WHERE id IN (?)', [part], conn);
}

async function writeClasses(classes, conn) {
  if (classes.length) await db.query('INSERT INTO payroll_classes (code, name) VALUES ? AS n ON DUPLICATE KEY UPDATE name = n.name', [classes], conn);
}

/** rows: [[refresh id, member id, kind, field, was, now]] */
async function writeChanges(rows, conn) {
  const cut = (v) => (v === null || v === undefined ? null : String(v).slice(0, 255));
  for (const part of chunks(rows)) {
    await db.query('INSERT INTO member_refresh_changes (refresh_id, member_id, kind, field, was, is_now) VALUES ?', [part.map((r) => [r[0], r[1], r[2], r[3], cut(r[4]), cut(r[5])])], conn);
  }
}

// ---- numbers to settle ----

/** rows: [{ memberId, kind, suggestedId }]. A question about two numbers becomes one about a number that is gone. */
async function ask(refreshId, rows, conn) {
  for (const r of rows) {
    const asked = await db.query("UPDATE member_settlements SET kind = 'gone' WHERE open_member_id = ? AND ? = 'gone'", [r.memberId, r.kind], conn);
    if (asked.affectedRows) continue;
    await db.query(
      'INSERT INTO member_settlements (member_id, open_member_id, kind, suggested_id, refresh_id) VALUES (?, ?, ?, ?, ?)',
      [r.memberId, r.memberId, r.kind, r.suggestedId, refreshId],
      conn
    );
  }
}

async function closeQuestions(ids, conn) {
  if (ids.length) await db.query("UPDATE member_settlements SET status = 'closed', open_member_id = NULL WHERE id IN (?) AND status IN ('open', 'proposed')", [ids], conn);
}

// ---- the accounts linked to a member carry the member's name ----

/** Linked users whose name is not the member's any more, locked: [{ id, username, full_name, name }]. */
async function usersToRename(conn) {
  return db.query('SELECT u.id, u.username, u.full_name, LEFT(m.full_name, 150) AS name FROM users u JOIN members m ON m.id = u.member_id WHERE u.full_name <> LEFT(m.full_name, 150) FOR UPDATE OF u', [], conn);
}

async function renameUser(id, name, conn) {
  await db.query('UPDATE users SET full_name = ? WHERE id = ?', [name, id], conn);
}

// ---- joining two records of one person ----

async function lockMembers(ids, conn) {
  return db.query('SELECT * FROM members WHERE id IN (?) ORDER BY id FOR UPDATE', [ids], conn);
}

/**
 * Two records become one: the older one keeps its id and holds what payroll says under the number in use, the other
 * number becomes a former one, and the newer record points at the older. `current` is the one of the two whose number
 * is in use.
 */
async function joinMembers(older, newer, current, today, conn) {
  const past = current === older ? newer : older;
  await db.query("UPDATE members SET status = 'joined', joined_into_id = ?, number_key = NULL WHERE id = ?", [older.id, newer.id], conn);
  await db.query('UPDATE members SET joined_into_id = ? WHERE joined_into_id = ?', [older.id, newer.id], conn);
  await db.query('UPDATE IGNORE member_numbers SET member_id = ? WHERE member_id = ?', [older.id, newer.id], conn);
  await db.query('DELETE FROM member_numbers WHERE member_id = ?', [newer.id], conn);
  await addFormerNumbers([[older.id, past.service_number, past.number_key, today]], conn);
  await dropFormerNumbers([[older.id, current.number_key]], conn);
  if (current === older) return;
  await db.query(`UPDATE members SET ${COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...COLUMNS.map((c) => newer[c]), older.id], conn);
  if (older.rank_id !== newer.rank_id || older.rank_text !== newer.rank_text) await addRanks([[older.id, today, newer.rank_id, newer.rank_text]], conn);
  // payroll's family rows of the number in use take the place of the other's, when it has any
  const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM member_family WHERE member_id = ?', [newer.id], conn);
  if (n) {
    await db.query('DELETE FROM member_family WHERE member_id = ?', [older.id], conn);
    await db.query('UPDATE member_family SET member_id = ? WHERE member_id = ?', [older.id, newer.id], conn);
  }
}

/** Who has left payroll for good: the number was no other person's. */
async function markLeft(id, conn) {
  await db.query("UPDATE members SET status = 'left' WHERE id = ?", [id], conn);
}

module.exports = {
  COLUMNS, FAMILY_COLUMNS, alone, isBusy, closeDeadRuns, startRun, finishRun, register, ranks, familyRows, addMembers, updateMembers, markGone, withRecords, takeOff, addFormerNumbers,
  dropFormerNumbers, addRanks, matchOldRanks, writeFamily, writeClasses, writeChanges, ask, closeQuestions, usersToRename, renameUser, lockMembers, joinMembers, markLeft,
};
