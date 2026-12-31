'use strict';

/*
 * Month-end. One person sends the open month for closing, another approves; the checks run at both, the second time
 * with the month locked, so nothing can be posted between the check and the close. Months close in order: only the open
 * one can be, and closing it opens the next. There is no way to open a closed month again, so a month that has not begun
 * is never closed; one that has begun and not ended can be, and the page says so.
 *
 * Working choice A4 (docs/legacy/differences.md 4.2; the database script answers it): closing posts nothing, and every check below stops it. Payroll's
 * checks join them with the payroll package.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict } = require('../../shared/errors');
const { paging, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const opening = require('../opening/opening.repo');
const contributions = require('../contributions/contributions.service');
const repo = require('./periods.repo');

const OWN_TEXT = 'You asked for this, so another person must approve it.';

const dmy = (iso) => iso.split('-').reverse().join('/');
const hasBegun = (period) => periods.firstDay(period) <= clock.today();
const notBegun = (period) => `${periods.label(period)} has not begun`;

/**
 * What stands between a month and its close: count 0 is done, `says` is what a check that is not done reads as.
 * rebuild: which balances are worked out again from the journal. 'month', this month's, for the Month End Processing
 * page, which must open at once however long the books are; 'all', every month's, when a close is sent and when it is
 * approved; 'none' for the dashboard, which shows what the nightly check found.
 */
async function checks(fundId, period, { rebuild = 'month' } = {}, conn = null) {
  const docs = await repo.unposted(fundId, period, conn);
  const trial = await ledger.trialAgrees(fundId, period, conn);
  const whole = rebuild === 'all';
  const rebuilt = rebuild === 'none' ? null : await ledger.check(whole ? { fundId } : { fundId, period }, conn);
  const count = (n) => Number.parseInt(n, 10);
  const list = [
    { key: 'begun', title: `${periods.label(period)} has begun`, count: hasBegun(period) ? 0 : 1, says: notBegun(period), detail: `It begins on ${dmy(periods.firstDay(period))}. A closed month is not opened again.`, href: '' },
    { key: 'opening', title: 'Opening balances waiting for approval', count: await opening.countWaiting(fundId, conn), says: 'Opening balances are waiting for approval', detail: 'Approve or reject them: they are dated in the open month.', href: 'accounts/opening' },
    { key: 'waiting', title: 'Documents waiting for approval', count: count(docs.waiting), detail: 'Approve or reject them.', href: 'accounts/documents' },
    { key: 'draft', title: 'Drafts and rejected documents', count: count(docs.unfinished), detail: 'Send them for approval or discard them.', href: 'accounts/documents' },
    { key: 'balance', title: 'Trial balance debits equal credits', count: trial.agrees ? 0 : 1, detail: 'The difference must be found first.', href: 'accounts/trial-balance' },
    rebuilt && { key: 'rebuild', title: whole ? 'Balances of every month agree with the journal' : 'Balances of this month agree with the journal', count: rebuilt.problems.length, detail: 'Every balance is worked out again from the postings. Tell the administrator: the daily check names each difference.', href: '' },
  ].filter(Boolean).map((c) => ({ ...c, blocks: true, says: c.says || `${c.title}: ${c.count}` }));
  return { list, blocking: list.filter((c) => c.count > 0).length };
}

async function monthEnd(fund, user) {
  const found = await checks(fund.id, fund.period);
  const [waiting, year] = await Promise.all([repo.waitingRequest(fund.id), contributions.yearLine(fund.id)]);
  return {
    // worth knowing, and never in the way: a fund collected once a year that has had nothing yet
    notes: [year].filter(Boolean),
    fund: fund.name, period: fund.period, month: periods.label(fund.period), next: periods.label(periods.next(fund.period)),
    checks: found.list, blocking: found.blocking, begun: hasBegun(fund.period), ended: periods.lastDay(fund.period) < clock.today(), lastDay: periods.lastDay(fund.period),
    request: waiting ? { by: person(waiting, 'requested'), at: waiting.requested_at, own: waiting.requested_by === user.id } : null,
  };
}

async function closedMonths(fund, query) {
  const p = paging(await repo.countClosed(fund.id), query.page);
  return {
    ...p,
    rows: (await repo.closed(fund.id, p.pageSize, p.offset)).map((r) => ({
      id: r.id, period: r.period, month: periods.label(r.period), closedBy: person(r, 'requested'), approvedBy: person(r, 'approved'), closedAt: r.closed_at,
    })),
  };
}

/** Throws unless the month has begun and every check is done. */
async function assertClosable(fund, period, conn) {
  if (!hasBegun(period)) throw conflict(`${notBegun(period)}, so it cannot be closed. It begins on ${dmy(periods.firstDay(period))}.`, 'MONTH_NOT_BEGUN');
  const { list, blocking } = await checks(fund.id, period, { rebuild: 'all' }, conn);
  if (!blocking) return;
  const [first] = list.filter((c) => c.count > 0);
  throw conflict(`${periods.label(period)} cannot be closed yet: ${first.title.toLowerCase()} (${first.count})${blocking > 1 ? `, and ${blocking - 1} more` : ''}.`, 'MONTH_NOT_READY');
}

async function send(fund, actor) {
  try {
    await ledger.transaction(async (tx) => {
      const open = await repo.lockOpen(fund.id, tx.connection);
      await assertClosable(fund, open.period, tx.connection);
      await repo.insertRequest(fund.id, open.period, actor.userId, tx.connection);
      await audit.record(tx, actor, { action: 'INSERT', table: 'month_end_requests', recordId: `${fund.code} ${open.period}`, changes: [{ field: 'status', from: null, to: 'waiting' }] });
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('This month has already been sent for closing.', 'STATUS_CHANGED');
    throw err;
  }
}

async function takeRequest(tx, fund) {
  const r = await repo.lockRequest(fund.id, tx.connection);
  if (!r) throw conflict('No month is waiting to be closed. Load the page again.', 'STATUS_CHANGED');
  return r;
}

async function approve(fund, actor) {
  return ledger.transaction(async (tx) => {
    const request = await takeRequest(tx, fund);
    if (request.requested_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    // the lock every posting takes too: they are all before this, or refused after it
    const open = await repo.lockOpen(fund.id, tx.connection);
    if (!open || open.period !== request.period) throw conflict(`${periods.label(request.period)} is not the open month any more.`, 'STATUS_CHANGED');
    await assertClosable(fund, open.period, tx.connection);
    const next = periods.next(open.period);
    await repo.close(open.id, request.requested_by, actor.userId, tx.connection);
    await repo.open(fund.id, next, actor.userId, tx.connection);
    await repo.decide(request.id, 'approved', actor.userId, null, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'fund_periods', recordId: `${fund.code} ${open.period}`, changes: [{ field: 'status', from: 'open', to: 'closed' }] });
    await audit.record(tx, actor, { action: 'INSERT', table: 'fund_periods', recordId: `${fund.code} ${next}`, changes: [{ field: 'status', from: null, to: 'open' }] });
    return { closed: periods.label(open.period), open: periods.label(next) };
  });
}

async function reject(fund, body, actor) {
  const reason = readReason(body && body.reason);
  await ledger.transaction(async (tx) => {
    const request = await takeRequest(tx, fund);
    await repo.decide(request.id, 'rejected', actor.userId, reason, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE', table: 'month_end_requests', recordId: `${fund.code} ${request.period}`,
      changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }],
    });
  });
}

/**
 * The year of the open month: its income, expenses and surplus so far, and what still stands before its close. What
 * year-end posts is not known (question A5), so nothing here closes a year and there is no route that does.
 */
async function yearEnd(fund) {
  const year = fund.period.slice(0, 4);
  const figures = await ledger.incomeAndExpenses(fund.id, `${year}01`, fund.period);
  const docs = await repo.unposted(fund.id, null);
  const closed = (await repo.months(fund.id)).filter((p) => p.status === 'closed' && p.period.startsWith(year)).length;
  const unposted = Number.parseInt(docs.waiting, 10) + Number.parseInt(docs.unfinished, 10);
  return {
    fund: fund.name, year, hasPostings: await ledger.hasEntries(fund.id), ...figures,
    checks: [
      { key: 'months', title: `Months of ${year} still open`, count: 1, blocks: true, detail: `${periods.label(fund.period)} is still open (${closed} ${closed === 1 ? 'month' : 'months'} closed).`, href: 'accounts/month-end' },
      { key: 'documents', title: 'Documents not yet posted', count: unposted, blocks: true, detail: 'Post or discard them.', href: 'accounts/documents' },
    ],
  };
}

module.exports = { checks, monthEnd, closedMonths, send, approve, reject, yearEnd };
