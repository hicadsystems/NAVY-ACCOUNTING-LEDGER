'use strict';

/*
 * The months' SQL: fund_periods and the requests to close one. open_fund_id and waiting_fund_id are what make "only one"
 * true in the database: the fund while the row is open or waiting, NULL after. They are written with the status here, and
 * a write that forgets is refused by the table's own check.
 */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');

async function months(fundId, conn = null) {
  return db.query('SELECT period, status FROM fund_periods WHERE fund_id = ? ORDER BY period DESC', [fundId], conn);
}

/** The fund's open month, locked: no posting and no new document passes until this transaction ends. */
async function lockOpen(fundId, conn) {
  return (await db.query("SELECT id, period FROM fund_periods WHERE fund_id = ? AND status = 'open' FOR UPDATE", [fundId], conn))[0] || null;
}

async function close(periodId, requestedBy, approvedBy, conn) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL, requested_by = ?, approved_by = ?, closed_at = NOW() WHERE id = ?", [requestedBy, approvedBy, periodId], conn);
}

async function open(fundId, period, by, conn) {
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status, created_by) VALUES (?, ?, ?, 'open', ?)", [fundId, fundId, period, by], conn);
}

async function countClosed(fundId, conn = null) {
  return (await db.query("SELECT COUNT(*) AS n FROM fund_periods WHERE fund_id = ? AND status = 'closed'", [fundId], conn))[0].n;
}

async function closed(fundId, limit, offset, conn = null) {
  return db.query(
    `SELECT p.id, p.period, p.closed_at, ${personColumns('q', 'requested')}, ${personColumns('a', 'approved')}
       FROM fund_periods p ${personJoin('q', 'p.requested_by')} ${personJoin('a', 'p.approved_by')}
      WHERE p.fund_id = ? AND p.status = 'closed' ORDER BY p.period DESC LIMIT ? OFFSET ?`,
    [fundId, limit, offset],
    conn
  );
}

/** Documents of the month at the statuses that stop it, counted: { waiting, unfinished }. */
async function unposted(fundId, period, conn = null) {
  return (await db.query(
    `SELECT COALESCE(SUM(status = 'waiting'), 0) AS waiting, COALESCE(SUM(status IN ('draft', 'rejected')), 0) AS unfinished
       FROM documents WHERE fund_id = ? ${period ? 'AND period = ?' : ''} AND status IN ('waiting', 'draft', 'rejected')`,
    period ? [fundId, period] : [fundId],
    conn
  ))[0];
}

async function waitingRequest(fundId, conn = null) {
  return (await db.query(
    `SELECT r.id, r.period, r.requested_by, r.requested_at, ${personColumns('q', 'requested')}
       FROM month_end_requests r ${personJoin('q', 'r.requested_by')} WHERE r.waiting_fund_id = ?`,
    [fundId],
    conn
  ))[0] || null;
}

async function lockRequest(fundId, conn) {
  return (await db.query('SELECT id, period, requested_by FROM month_end_requests WHERE waiting_fund_id = ? FOR UPDATE', [fundId], conn))[0] || null;
}

async function insertRequest(fundId, period, by, conn) {
  await db.query("INSERT INTO month_end_requests (fund_id, waiting_fund_id, period, status, requested_by, created_by) VALUES (?, ?, ?, 'waiting', ?, ?)", [fundId, fundId, period, by, by], conn);
}

/** Approved or rejected: either way it waits no more. */
async function decide(id, status, by, reason, conn) {
  await db.query('UPDATE month_end_requests SET status = ?, waiting_fund_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?', [status, by, reason, id], conn);
}

module.exports = { months, lockOpen, close, open, countClosed, closed, unposted, waitingRequest, lockRequest, insertRequest, decide };
