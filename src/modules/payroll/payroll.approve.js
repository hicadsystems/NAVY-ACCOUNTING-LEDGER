'use strict';

/*
 * What people do with a month taken in.
 *
 *   checking -> waiting -> posted -> reversed        rejected goes back to checking, to match again or to discard
 *
 * Approving posts it: one document for each fund its lines belong to, every fund or none, in the fund's open month. The
 * person approves what the page showed them: the month's version, the open month of each fund, and how many members of a fund of once a year
 * are collected from a second time in the year, come back with the approval, and the lines are matched once more to see that none has moved since.
 *
 * Lines that were left out and are right now, or came after the month was posted (payroll.changes.js, takeNewLines), go as a supplement: sent,
 * and approved by another person, in the same way.
 *
 * A month of before 30/12/2026, when Navy Payroll and IPPIS each had its own, is only reversed: nothing is matched again or added to it. And
 * nothing is posted for a class and month while such a one stands, whatever became of the tables (standsElsewhere).
 *
 * Order of the locks: the month, then the funds by their id, then the ledger's own.
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { toId, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const contributions = require('../contributions/contributions.credits');
const { twiceNow } = require('../contributions/contributions.service');
const loans = require('./payroll.loans');
const repo = require('./payroll.repo');
const matching = require('./payroll.match.repo');
const { NOT_THERE, labelOf, plan, plain, sums } = require('./payroll.months');
const { OWN_TEXT, ADDED_TEXT, mayNotApprove, mayNotApproveSupplement, sourceKey } = require('./payroll.choices');

const NOW = { checking: 'is still being checked', waiting: 'is waiting for approval', posted: 'is approved and posted', reversed: 'is reversed' };
const MATCH_AGAIN = 'The members, the pay codes or another class’s month changed since these lines were matched. Match them again and check them first.';

/** The month, locked, at one of the statuses, and as the person last saw it. */
async function hold(tx, rawId, body, statuses) {
  const id = toId(rawId);
  const m = id ? await repo.lock(id, tx.connection) : null;
  if (!m) throw notFound(NOT_THERE);
  if (!statuses.includes(m.status)) throw conflict(`This month ${NOW[m.status]}. Load the page again.`, 'STATUS_CHANGED');
  if (toId(body && body.version) !== m.version) throw conflict('Someone else changed this month after you opened it. Load the page again.', 'STATUS_CHANGED');
  return m;
}

const change = (tx, actor, m, changes) => audit.record(tx, actor, { action: 'UPDATE', table: 'payroll_months', recordId: labelOf(m), changes });
const statusFrom = (from, to) => ({ field: 'status', from, to });

function refuseStale(m) {
  if (m.payroll_state === 'same') return;
  throw conflict(m.payroll_state === 'withdrawn' ? 'Payroll has withdrawn this month since it was taken in.' : 'Payroll has changed this month since it was taken in. Discard it and take it in again.', 'PAYROLL_CHANGED');
}

/** Nothing is added to a month of before the two were one. */
function refuseOld(m) {
  if (m.source) throw conflict('This month was posted when Navy Payroll and IPPIS each had its own month. Nothing can be added to it: reverse it, then take the class’s month in.', 'POSTED_BEFORE');
}

const waitingSupplement = async (m, conn) => (await repo.supplements(m.id, conn)).find((s) => s.status === 'waiting') || null;

/** Matches the lines again; answers whether any of them stands differently now. */
async function rematch(m, conn) {
  const before = await matching.markOf(m.id, conn);
  await matching.match({ id: m.id, period: m.period }, conn);
  return before !== await matching.markOf(m.id, conn);
}

// ---- while it is checked ----

/** The total on the IPPIS schedule, typed in, for a month with IPPIS lines; the gap to their own sum is shown and stops nothing. */
async function outside(rawId, body, actor) {
  const none = String((body && body.total) ?? '').trim() === ''; // it is optional, and one entered by mistake can be taken out
  let kobo = null;
  try { kobo = none ? null : money.parse(body.total); } catch (_) { kobo = null; }
  if (!none && (kobo === null || kobo < 0n || kobo > 99999999999999999n)) throw validationError('Give the total on the IPPIS schedule, with at most two decimals.', { total: 'Give an amount.' });
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['checking']);
    if (!m.ippis_lines) throw conflict('This month has no IPPIS lines to compare the total with.', 'NO_IPPIS_LINES');
    const to = none ? null : money.toDecimal(kobo);
    await repo.update(m.id, { outside_total: to, outside_by: actor.userId }, tx.connection);
    await change(tx, actor, m, [{ field: 'IPPIS total', from: m.outside_total, to }]);
    return { id: m.id };
  });
}

async function matchAgain(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['checking', 'posted']);
    refuseOld(m);
    if (m.reversal_by) throw conflict('This month’s reversal waits for approval.', 'REVERSAL_WAITING');
    if (m.status === 'posted' && await waitingSupplement(m, tx.connection)) throw conflict('A supplement of this month waits for approval.', 'SUPPLEMENT_WAITING');
    const before = sums(await matching.standing(m.id, tx.connection));
    const changed = await rematch(m, tx.connection);
    const after = sums(await matching.standing(m.id, tx.connection));
    if (changed) {
      await repo.update(m.id, {}, tx.connection);
      await change(tx, actor, m, [{ field: 'lines to post', from: before.toPost.lines, to: after.toPost.lines }, { field: 'sum to post', from: before.toPost.amount, to: after.toPost.amount }, { field: 'matched', from: null, to: 'again' }]);
    }
    return { id: m.id, changed, toPost: after.toPost.lines, before: before.toPost.lines };
  });
}

async function discard(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['checking']);
    await repo.remove(m.id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'payroll_months', recordId: labelOf(m), changes: [{ field: 'lines', from: m.line_count, to: null }, { field: 'total', from: plain(m.line_total), to: null }] });
    return { id: m.id };
  });
}

async function send(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['checking']);
    refuseStale(m);
    if (await rematch(m, tx.connection)) throw conflict(MATCH_AGAIN, 'MATCH_AGAIN');
    const bad = (await plan(m, 0, tx.connection)).find((p) => p.problem);
    if (bad) throw conflict(`${bad.problem} Nothing can be posted in it.`, 'FUND_NOT_READY');
    await repo.update(m.id, { status: 'waiting', sent_by: actor.userId, sent_at: repo.NOW, rejected_by: null, rejected_at: null, reject_reason: null }, tx.connection);
    await change(tx, actor, m, [statusFrom('checking', 'waiting')]);
    return { id: m.id };
  });
}

// ---- the second person ----

async function reject(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['waiting']);
    await repo.update(m.id, { status: 'checking', rejected_by: actor.userId, rejected_at: repo.NOW, reject_reason: reason }, tx.connection);
    await change(tx, actor, m, [statusFrom('waiting', 'checking'), { field: 'reason', from: null, to: reason }]);
    return { id: m.id };
  });
}

/** The months the funds are open in, as the page showed them; another now, and the person looks again first. */
function sameMonths(funds, body) {
  const shown = (body && body.opens) || {};
  const moved = funds.find((f) => shown[f.fundId] !== f.open);
  if (moved || Object.keys(shown).length !== funds.length) throw conflict(moved && moved.open ? `${moved.fund} is posted in ${periods.label(moved.open)} now. Load the page again and look at it first.` : 'What this will post changed after you opened it. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
}

/**
 * Members who are collected from a second time in a year are never held out: payroll deducted it. The person who approves has to have seen how many
 * there are (contributions.rules.js, Y4), so the number comes back with the approval, and it is asked again with the fund held.
 */
async function seenTwice(tx, m, f, body) {
  const n = await twiceNow(tx, f.fundId, { period: m.period, classCode: m.class_code, ...await repo.forContributions(m.id, f.fundId, tx.connection) });
  const shown = (body && body.twice) || {};
  if (!n || shown[f.fundId] === n) return;
  throw conflict(`${n} of these ${n === 1 ? 'members has' : 'members have'} been collected from already for ${f.fund} in ${periods.parse(m.period).year}. Load the page again and look at them first.`, 'COLLECTED_ALREADY');
}

/**
 * What is deducted for loans above everything the member owes is never held out either: it is posted and stands in credit on the member's loan account.
 * The person who approves has to have seen the sum, so it comes back with the approval, and it is asked again with the loans held.
 */
async function seenOver(tx, f, items, body) {
  await loans.hold(tx, f.fundId, items.map((i) => i.memberId));
  const over = (await loans.aboveOwed(f.fundId, items, tx.connection)).reduce((t, r) => money.add(t, money.parse(r.over)), 0n);
  const shown = (body && body.over) || {};
  if (over === 0n || shown[f.fundId] === money.toDecimal(over)) return;
  throw conflict(`${money.format(over)} deducted for loans of ${f.fund} is above what the members owe. Load the page again and look at them first.`, 'ABOVE_OWED');
}

/** Debits the fund's NHQ trustee account, as the old system did, and credits the members. Posts what is matched and not posted yet: [{ fund, number, amount }]. `people` entered it; `actor` approves. */
async function post(tx, actor, m, funds, people, body, supplement = null) {
  const conn = tx.connection;
  const done = [];
  if (await repo.standsElsewhere(m, conn)) throw conflict('This class and month is posted already. Reverse that first.', 'POSTED_BEFORE');
  for (const f of funds) {
    if (f.problem) throw conflict(f.problem, 'FUND_NOT_READY');
    await ledger.holdOpenPeriod(tx, f.fundId, f.open);
    const key = sourceKey({ fundCode: f.code, classCode: m.class_code, period: m.period, supplement: supplement ? supplement.number : 0 });
    const of = { fundId: f.fundId, period: m.period, classCode: m.class_code, sourceKey: key };
    const rows = await repo.credits(m.id, f.fundId, {}, conn);
    if (rows.some((r) => r.goes_to === 'contribution')) await seenTwice(tx, m, f, body);
    const parts = [];
    const given = rows.filter((r) => r.goes_to === 'contribution').map((r) => ({ memberId: r.member_id, amount: r.amount, arrears: r.arrears }));
    if (given.length) parts.push(await contributions.credits(tx, actor, { ...of, items: given }));
    const paid = rows.filter((r) => r.goes_to === 'loan').map((r) => ({ memberId: r.member_id, amount: r.amount }));
    if (paid.length) {
      await seenOver(tx, f, paid, body);
      const codes = new Map(paid.map((i) => [i.memberId, []]));
      for (const c of await repo.byCode(m.id, f.fundId, 'loan', conn)) codes.get(c.member_id).push({ code: c.code, amount: c.amount });
      parts.push(await loans.credits(tx, actor, { ...of, items: paid.map((i) => ({ ...i, codes: codes.get(i.memberId) })) }));
    }
    const amount = money.toDecimal(parts.reduce((t, p) => money.add(t, money.parse(p.total)), 0n));
    if (amount !== f.amount) throw new Error(`The credits of ${key} come to ${amount}, and its lines to ${f.amount}.`);
    const trustee = (await repo.toPost(m.id, conn)).find((x) => x.fund_id === f.fundId).trustee_account_id;
    const made = await documents.createPosted(tx, actor, {
      fundId: f.fundId, kind: 'payroll', date: await documents.dayInOpenMonth(f.fundId, conn), reference: f.reference, narration: f.narration, sourceKey: key, ...people,
      lines: [{ accountId: trustee, debit: amount, credit: '0.00', memo: '' }, ...parts.flatMap((p) => p.lines)],
    });
    await repo.addPosting({ monthId: m.id, supplementId: supplement ? supplement.id : null, fundId: f.fundId, sourceKey: key, documentId: made.id, members: f.members, amount, by: actor.userId }, m, conn);
    done.push({ fund: f.fund, number: made.number, amount });
  }
  return done;
}

/** A deduction another month posted first: the database keeps each once. */
async function neverTwice(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_payroll_posted/.test(err.sqlMessage || err.message)) throw conflict(MATCH_AGAIN, 'MATCH_AGAIN');
    throw err;
  }
}

const postedChanges = (done) => done.map((d) => ({ field: 'posted', from: null, to: `${d.fund}: ${d.amount} by ${d.number}` }));

/** body: { version, opens: { fund id: its open month }, twice: { fund id: how many are collected from a second time }, over: { fund id: what is above what is owed on loans } }. Answers what was posted. */
async function approve(rawId, body, actor) {
  return neverTwice(() => ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['waiting']);
    if (mayNotApprove(m, actor.userId)) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    refuseStale(m);
    if (await rematch(m, tx.connection)) throw conflict(`${MATCH_AGAIN} Reject this month so that it can be.`, 'MATCH_AGAIN');
    const funds = await plan(m, 0, tx.connection);
    sameMonths(funds, body);
    const done = await post(tx, actor, m, funds, { enteredBy: m.sent_by, enteredAt: m.sent_at, changedBy: m.taken_by }, body);
    await repo.update(m.id, { status: 'posted', approved_by: actor.userId, approved_at: repo.NOW }, tx.connection);
    await change(tx, actor, m, [statusFrom('waiting', 'posted'), ...postedChanges(done)]);
    return { id: m.id, posted: done };
  }));
}

// ---- a supplement ----

async function sendSupplement(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['posted']);
    refuseOld(m);
    refuseStale(m);
    if (m.reversal_by) throw conflict('This month’s reversal waits for approval.', 'REVERSAL_WAITING');
    if (await waitingSupplement(m, tx.connection)) throw conflict('A supplement of this month waits for approval.', 'SUPPLEMENT_WAITING');
    if (await rematch(m, tx.connection)) throw conflict(MATCH_AGAIN, 'MATCH_AGAIN');
    const funds = await plan(m, 0, tx.connection);
    if (!funds.length) throw conflict('None of the lines left out can be posted yet.', 'NOTHING_TO_POST');
    const bad = funds.find((p) => p.problem);
    if (bad) throw conflict(`${bad.problem} Nothing can be posted in it.`, 'FUND_NOT_READY');
    const number = await repo.insertSupplement(m.id, actor.userId, tx.connection);
    await repo.update(m.id, {}, tx.connection);
    await change(tx, actor, m, [{ field: `supplement ${number}`, from: null, to: 'waiting' }]);
    return { id: m.id, number };
  });
}

async function holdSupplement(tx, rawId, body) {
  const m = await hold(tx, rawId, body, ['posted']);
  const s = await waitingSupplement(m, tx.connection);
  if (!s) throw conflict('No supplement of this month waits for approval. Load the page again.', 'STATUS_CHANGED');
  return { m, s };
}

async function approveSupplement(rawId, body, actor) {
  return neverTwice(() => ledger.transaction(async (tx) => {
    const { m, s } = await holdSupplement(tx, rawId, body);
    if (mayNotApproveSupplement(m, s, actor.userId)) throw new AppError(403, 'SAME_PERSON', ADDED_TEXT);
    refuseOld(m);
    refuseStale(m);
    if (await rematch(m, tx.connection)) throw conflict(`${MATCH_AGAIN} Reject this supplement so that it can be.`, 'MATCH_AGAIN');
    const funds = await plan(m, s.number, tx.connection);
    sameMonths(funds, body);
    const done = await post(tx, actor, m, funds, { enteredBy: s.sent_by, enteredAt: s.sent_at, ...(m.added_by ? { changedBy: m.added_by } : {}) }, body, s);
    await repo.decideSupplement(s.id, { status: 'posted', by: actor.userId }, tx.connection);
    await repo.update(m.id, {}, tx.connection);
    await change(tx, actor, m, [{ field: `supplement ${s.number}`, from: 'waiting', to: 'posted' }, ...postedChanges(done)]);
    return { id: m.id, posted: done };
  }));
}

async function rejectSupplement(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const { m, s } = await holdSupplement(tx, rawId, body);
    await repo.decideSupplement(s.id, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await repo.update(m.id, {}, tx.connection);
    await change(tx, actor, m, [{ field: `supplement ${s.number}`, from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }]);
    return { id: m.id };
  });
}

// ---- reversing the whole month ----

async function askReversal(rawId, body, actor) {
  const reason = readReason(body && body.reason, 'the reason for the reversal');
  return ledger.transaction(async (tx) => {
    const m = await hold(tx, rawId, body, ['posted']);
    if (m.reversal_by) throw conflict('This month’s reversal waits for approval.', 'REVERSAL_WAITING');
    if (await waitingSupplement(m, tx.connection)) throw conflict('A supplement of this month waits for approval. Approve or reject it first.', 'SUPPLEMENT_WAITING');
    for (const p of await repo.postings(m.id, tx.connection)) await loans.mayReverse(tx, p.source_key);
    await repo.update(m.id, { reversal_by: actor.userId, reversal_at: repo.NOW, reversal_reason: reason, reversal_refused_by: null, reversal_refused: null }, tx.connection);
    await change(tx, actor, m, [{ field: 'reversal', from: null, to: 'waiting' }, { field: 'reason', from: null, to: reason }]);
    return { id: m.id };
  });
}

async function holdReversal(tx, rawId, body) {
  const m = await hold(tx, rawId, body, ['posted']);
  if (!m.reversal_by) throw conflict('Nobody has asked for this month to be reversed. Load the page again.', 'STATUS_CHANGED');
  return m;
}

/** Every document of the month, its supplements' too, in every fund, or none. The month can be taken in again at once. */
async function approveReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const m = await holdReversal(tx, rawId, body);
    if (m.reversal_by === actor.userId) throw new AppError(403, 'SAME_PERSON', 'You asked for this reversal, so another person must approve it.');
    const done = [];
    for (const p of (await repo.postings(m.id, tx.connection)).sort((a, b) => a.fund_id - b.fund_id || a.id - b.id)) {
      const made = await documents.createReversal(tx, actor, {
        fundId: p.fund_id, documentId: p.document_id, date: await documents.dayInOpenMonth(p.fund_id, tx.connection), reason: m.reversal_reason, enteredBy: m.reversal_by, enteredAt: m.reversal_at,
      });
      await loans.reversed(tx, p.source_key);
      await repo.markReversed(p.id, made.id, tx.connection);
      done.push({ fund: p.fund_name, number: made.number, amount: p.amount });
    }
    await repo.update(m.id, { status: 'reversed', live: null, reversed_by: actor.userId, reversed_at: repo.NOW }, tx.connection);
    await repo.takePlace(m, tx.connection);
    await change(tx, actor, m, [statusFrom('posted', 'reversed'), ...done.map((d) => ({ field: 'reversed', from: null, to: `${d.fund}: ${d.amount} by ${d.number}` }))]);
    return { id: m.id, posted: done };
  });
}

async function rejectReversal(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const m = await holdReversal(tx, rawId, body);
    await repo.update(m.id, { reversal_by: null, reversal_at: null, reversal_reason: null, reversal_refused_by: actor.userId, reversal_refused: reason }, tx.connection);
    await change(tx, actor, m, [{ field: 'reversal', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }]);
    return { id: m.id };
  });
}

module.exports = { outside, matchAgain, discard, send, reject, approve, sendSupplement, approveSupplement, rejectSupplement, askReversal, approveReversal, rejectReversal };
