'use strict';

/*
 * What a payment, a repayment outside payroll and a refund have in common:
 *
 *   waiting -> posted -> reversed        rejected frees what it held, and it is entered again
 *
 * One person enters it. Another approves it, and that posts one document in the fund's open month. A reversal is asked for by one person
 * and approved by another: the opposite entry, whole. Nobody approves one with their own loan or money in it.
 *
 *   machine({ table, log, own, whatOf, willPost, post, freed, mayReverse, reversed })
 *
 *   willPost(row, conn)            { seen, date, lines, problem, ... } what approving posts now; `seen` comes back with the approval
 *   before(tx, row)                locks taken before the row itself
 *   post(tx, actor, row, shown)    posts it: { id, number, changes }
 *   freed(tx, row)                 it was rejected
 *   mayReverse(tx, row)            throws when it cannot be
 *   reversed(tx, actor, row)       its document was reversed: { changes }
 */
const audit = require('../../shared/audit');
const { AppError, conflict, forbidden, notFound } = require('../../shared/errors');
const { toId, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const repo = require('./loans.posted.repo');

const OWN = 'You entered this, so another person must approve it.';
const OWN_REVERSAL = 'You asked for this reversal, so another person must approve it.';
const ABOUT_ME = 'A loan of your own is in this. Another person must approve it.';
const CHANGED = 'Someone else changed this after you opened it. Load the page again.';
const set = (field, to, from = null) => ({ field, from, to });

function machine({ table, log, labelOf, notThere, willPost, before = async () => {}, post, freed = async () => {}, mayReverse = async () => {}, reversed }) {
  const record = (tx, actor, row, action, changes) => audit.record(tx, actor, { action, table: log, recordId: labelOf(row), changes });

  async function take(tx, fund, rawId, body, status) {
    const id = toId(rawId);
    const row = id ? await repo.lock(table, fund.id, id, tx.connection) : null;
    if (!row) throw notFound(notThere);
    if (row.status !== status) throw conflict(`This is ${row.status} now. Load the page again.`, 'STATUS_CHANGED');
    if (toId(body && body.version) !== row.version) throw conflict(CHANGED, 'STATUS_CHANGED');
    return row;
  }
  async function refuseOwn(tx, row, by, text, actor, user) {
    if (by === actor.userId) throw new AppError(403, 'SAME_PERSON', text);
    if (user && user.memberId && await repo.touches(table, row.id, user.memberId, tx.connection)) throw forbidden(ABOUT_ME, 'OWN_RECORD');
  }

  /** body: { version, seen }. */
  async function approve(fund, rawId, body, actor, user) {
    return ledger.transaction(async (tx) => {
      const conn = tx.connection;
      await before(tx, fund);
      const row = await take(tx, fund, rawId, body, 'waiting');
      await refuseOwn(tx, row, row.entered_by, OWN, actor, user);
      const shown = await willPost(row, conn, tx);
      if (shown.problem) throw conflict(shown.problem, shown.code || 'PERIOD_NOT_OPEN');
      if (shown.seen !== String((body && body.seen) ?? '')) throw conflict('What this posts changed after you opened it. Load the page again and look at it first.', 'WHAT_IS_POSTED_CHANGED');
      await ledger.holdOpenPeriod(tx, fund.id, shown.open);
      const made = await post(tx, actor, row, shown);
      await repo.update(table, row.id, { status: 'posted', decided_by: actor.userId, decided_at: repo.NOW, document_id: made.id, ...(made.values || {}) }, conn);
      await record(tx, actor, row, 'UPDATE', [set('status', 'posted', 'waiting'), set('document', made.number), ...(made.changes || [])]);
      return { id: row.id, number: made.number };
    });
  }

  async function reject(fund, rawId, body, actor, user) {
    const reason = readReason(body && body.reason);
    return ledger.transaction(async (tx) => {
      const row = await take(tx, fund, rawId, body, 'waiting');
      await refuseOwn(tx, row, row.entered_by, OWN, actor, user);
      await repo.update(table, row.id, { status: 'rejected', decided_by: actor.userId, decided_at: repo.NOW, reject_reason: reason }, tx.connection);
      await freed(tx, row);
      await record(tx, actor, row, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
      return { id: row.id };
    });
  }

  async function askReversal(fund, rawId, body, actor) {
    const reason = readReason(body && body.reason, 'the reason for the reversal');
    return ledger.transaction(async (tx) => {
      const row = await take(tx, fund, rawId, body, 'posted');
      if (row.reversal_by) throw conflict('Its reversal already waits for approval.', 'ALREADY_WAITING');
      await mayReverse(tx, row);
      await repo.update(table, row.id, { reversal_by: actor.userId, reversal_at: repo.NOW, reversal_reason: reason, reversal_refused_by: null, reversal_refused: null }, tx.connection);
      await record(tx, actor, row, 'UPDATE', [set('reversal', 'waiting'), set('reason', reason)]);
      return { id: row.id };
    });
  }

  async function takeReversal(tx, fund, rawId, body, actor, user) {
    const row = await take(tx, fund, rawId, body, 'posted');
    if (!row.reversal_by) throw conflict('Nobody has asked for this to be reversed. Load the page again.', 'STATUS_CHANGED');
    await refuseOwn(tx, row, row.reversal_by, OWN_REVERSAL, actor, user);
    return row;
  }

  /** body: { version, open }. The opposite entry goes in today, or the nearest day of the open month, and never before what it reverses. */
  async function approveReversal(fund, rawId, body, actor, user) {
    return ledger.transaction(async (tx) => {
      const conn = tx.connection;
      const row = await takeReversal(tx, fund, rawId, body, actor, user);
      await mayReverse(tx, row);
      const day = await documents.dayInOpenMonth(fund.id, conn);
      if (String((body && body.open) ?? '') !== day.slice(0, 7).replace('-', '')) throw conflict('The open month changed after you opened this. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
      const { document_date: dated } = await repo.find(table, fund.id, row.id, conn);
      const made = await documents.createReversal(tx, actor, { fundId: fund.id, documentId: row.document_id, date: day < dated ? dated : day, reason: row.reversal_reason, enteredBy: row.reversal_by, enteredAt: row.reversal_at });
      await repo.update(table, row.id, { status: 'reversed', reversed_by: actor.userId, reversed_at: repo.NOW, reversal_document_id: made.id }, conn);
      const more = await reversed(tx, actor, row);
      await record(tx, actor, row, 'UPDATE', [set('status', 'reversed', 'posted'), set('document', made.number), ...((more && more.changes) || [])]);
      return { id: row.id, number: made.number };
    });
  }

  async function rejectReversal(fund, rawId, body, actor, user) {
    const reason = readReason(body && body.reason);
    return ledger.transaction(async (tx) => {
      const row = await takeReversal(tx, fund, rawId, body, actor, user);
      await repo.update(table, row.id, { reversal_by: null, reversal_at: null, reversal_reason: null, reversal_refused_by: actor.userId, reversal_refused: reason }, tx.connection);
      await record(tx, actor, row, 'UPDATE', [set('reversal', 'rejected', 'waiting'), set('reason', reason)]);
      return { id: row.id };
    });
  }

  return { approve, reject, askReversal, approveReversal, rejectReversal, record };
}

module.exports = { machine, OWN, OWN_REVERSAL, ABOUT_ME, set };
