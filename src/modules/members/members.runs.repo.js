'use strict';

/* Reading the refreshes, what each changed and the numbers to settle. Nothing here changes a member. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');

const RUN = `r.*, ${personColumns('s', 'started')}`;
const FROM = `FROM member_refreshes r ${personJoin('s', 'r.started_by')}`;

async function lastRun(status = null, conn = null) {
  return (await db.query(`SELECT ${RUN} ${FROM} ${status ? 'WHERE r.status = ?' : ''} ORDER BY r.id DESC LIMIT 1`, status ? [status] : [], conn))[0] || null;
}

async function findRun(id) {
  return (await db.query(`SELECT ${RUN} ${FROM} WHERE r.id = ?`, [id]))[0];
}

async function countRuns() {
  return (await db.query('SELECT COUNT(*) AS n FROM member_refreshes'))[0].n;
}

async function runs({ limit, offset }) {
  return db.query(`SELECT ${RUN} ${FROM} ORDER BY r.id DESC LIMIT ? OFFSET ?`, [limit, offset]);
}

async function countChanges(refreshId, kinds) {
  return (await db.query('SELECT COUNT(*) AS n FROM member_refresh_changes WHERE refresh_id = ? AND kind IN (?)', [refreshId, kinds]))[0].n;
}

async function changes(refreshId, kinds, { limit, offset }) {
  return db.query(
    `SELECT c.id, c.member_id, c.kind, c.field, c.was, c.is_now, m.service_number, m.full_name, m.rank_text, k.name AS rank_name, m.class_code, p.name AS class_name, m.date_left
       FROM member_refresh_changes c JOIN members m ON m.id = c.member_id LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN payroll_classes p ON p.code = m.class_code
      WHERE c.refresh_id = ? AND c.kind IN (?) ORDER BY c.id LIMIT ? OFFSET ?`,
    [refreshId, kinds, limit, offset]
  );
}

// ---- numbers to settle ----

const SIDE = (alias, as) => ['id', 'service_number', 'full_name', 'birth_date', 'rank_text', 'class_code', 'in_payroll', 'status'].map((c) => `${alias}.${c} AS ${as}_${c}`).join(', ');
const SETTLEMENT = `SELECT s.*, ${SIDE('m', 'older')}, ${SIDE('n', 'newer')}, ${personColumns('p', 'proposer')}, ${personColumns('d', 'decider')}, ${personColumns('x', 'refuser')}
  FROM member_settlements s JOIN members m ON m.id = s.member_id LEFT JOIN members n ON n.id = COALESCE(s.other_id, s.suggested_id)
  ${personJoin('p', 's.proposed_by')} ${personJoin('d', 's.decided_by')} ${personJoin('x', 's.refused_by')}`;

async function countToSettle(conn = null) {
  return (await db.query("SELECT COUNT(*) AS n FROM member_settlements WHERE status IN ('open', 'proposed')", [], conn))[0].n;
}

async function toSettle({ limit, offset }) {
  return db.query(`${SETTLEMENT} WHERE s.status IN ('open', 'proposed') ORDER BY s.id LIMIT ? OFFSET ?`, [limit, offset]);
}

async function settlement(id, conn = null) {
  return (await db.query(`${SETTLEMENT} WHERE s.id = ?`, [id], conn))[0] || null;
}

async function lockSettlement(id, conn) {
  return (await db.query('SELECT * FROM member_settlements WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
}

async function propose(id, { answer, otherId, reason, by }, conn) {
  await db.query(
    `UPDATE member_settlements SET status = 'proposed', version = version + 1, answer = ?, other_id = ?, reason = ?, proposed_by = ?, proposed_at = NOW(), refused_by = NULL, refused_reason = NULL WHERE id = ?`,
    [answer, otherId, reason, by, id],
    conn
  );
}

async function refuse(id, { reason, by }, conn) {
  await db.query("UPDATE member_settlements SET status = 'open', version = version + 1, answer = NULL, other_id = NULL, reason = NULL, proposed_by = NULL, proposed_at = NULL, refused_by = ?, refused_reason = ? WHERE id = ?", [by, reason, id], conn);
}

async function settle(id, by, conn) {
  await db.query("UPDATE member_settlements SET status = 'settled', open_member_id = NULL, decided_by = ?, decided_at = NOW() WHERE id = ?", [by, id], conn);
}

/** What two joined records leave: questions about the newer one, or about the two of them, that nobody can answer now. */
async function closeAfterJoin(olderId, newerId, conn) {
  await db.query(
    `UPDATE member_settlements SET status = 'closed', open_member_id = NULL
      WHERE open_member_id = ? OR (open_member_id = ? AND COALESCE(other_id, suggested_id) = ?)`,
    [newerId, olderId, newerId],
    conn
  );
  await db.query("UPDATE member_settlements SET suggested_id = ? WHERE suggested_id = ? AND open_member_id IS NOT NULL", [olderId, newerId], conn);
}

module.exports = { lastRun, findRun, countRuns, runs, countChanges, changes, countToSettle, toSettle, settlement, lockSettlement, propose, refuse, settle, closeAfterJoin };
