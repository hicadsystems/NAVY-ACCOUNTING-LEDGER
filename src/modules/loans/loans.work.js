'use strict';

/*
 * What people do with a loan before and after it is paid out.
 *
 *   an application   waiting -> approved -> (Batch Approval, loans.payments.js) paid -> repaid      or rejected, and entered again
 *   while it runs    STOP, REACTIVATE, and that the borrower retired: what is due waits, the balance stays owed until money or a claim
 *                    settles it
 *
 * One person enters and another approves. An application changes no balance. One that failed a test is sent as not passed, and is only
 * approved with a written reason. Nobody approves one of their own.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, readFields, readReason, readMonth, throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const receipts = require('./loans.money.repo');
const setup = require('./loans.setup.repo');
const { assess, rateFor, termsOf } = require('./loans.assess');
const { hold, reckon } = require('./loans.money');

const NOT_THERE = 'That loan is not in this fund.';
const CHANGED = 'Someone else changed this loan after you opened it. Load the page again.';
const OWN = 'You entered this, so another person must approve it.';
const AT_ONCE = 500; // loans brought in by one query
const ABOUT_ME = 'This is a loan of your own. Another person must approve it.';
const set = (field, to, from = null) => ({ field, from, to });
const record = (tx, actor, number, action, changes) => audit.record(tx, actor, { action, table: 'loans', recordId: number, changes });

// ---- reading what is typed ----

function readAmount(raw, key, errors, label = 'the amount') {
  let kobo = null;
  try { kobo = money.parse(String(raw ?? '').trim()); } catch (_) { kobo = null; }
  if (kobo === null || kobo <= 0n || kobo > rules.MOST) { errors[key] = `Give ${label}, above zero, with at most two decimals.`; return null; }
  return money.toDecimal(kobo);
}
function readDate(raw, key, label, errors) {
  const read = parseIsoDate(raw);
  if (!read.valid || !read.value) { errors[key] = `Give ${label} as dd/mm/yyyy.`; return null; }
  return read.value;
}
const BATCH = /^[A-Za-z0-9][A-Za-z0-9 ./-]*$/;

/** What is typed of an application, with its member and type: { a, remarks }. */
async function readApplication(fund, body, conn = null) {
  const { values, errors } = readFields(body, { batch: ['The batch number', 20, false], remarks: ['The remarks', 200, false] });
  if (values.batch && !errors.batch && !BATCH.test(values.batch)) errors.batch = 'Use letters, digits, spaces and . / - only.';
  const member = toId(body && body.memberId) ? await repo.member(toId(body.memberId), conn) : null;
  if (!member) errors.memberId = 'Choose the member.';
  const type = toId(body && body.typeId) ? await setup.type(toId(body.typeId), conn) : null;
  if (!type || !type.is_active || type.fund_id !== fund.id) errors.typeId = 'Choose a loan type of this fund that is in use.';
  const amount = readAmount(body && body.amount, 'amount', errors);
  const months = toId(body && body.months);
  if (!months || months > rules.MOST_MONTHS) errors.months = 'Give the tenure as a whole number of months.';
  const effectiveOn = readDate(body && body.effectiveOn, 'effectiveOn', 'the effective date', errors);
  throwIf(errors);
  return { a: { type, member, amount, months, effectiveOn, batch: values.batch, loanId: null }, remarks: values.remarks };
}

/** The application worked out while it is typed. It keeps nothing. */
async function check(fund, body) {
  const { a } = await readApplication(fund, body);
  const r = await assess(a);
  return { ...r.terms, rate: rules.rateText(r.terms.rate), rateFrom: r.rateFrom, months: a.months, tests: r.tests, passes: !r.failed.length };
}

/** Free application numbers for these applications, in order: the second of a member, type and month is ...-2. `others` are taken too. */
async function numbersFor(list, conn, others = []) {
  const starts = list.map((a) => rules.applicationNumber(a.member.service_number, a.type.code, a.appliedOn || clock.today()));
  const used = new Set(others);
  for (let i = 0; i < starts.length; i += 200) (await repo.numbersLike(starts.slice(i, i + 200), conn)).forEach((n) => used.add(n));
  return starts.map((start) => {
    let number = start;
    for (let n = 2; used.has(number); n += 1) number = `${start}-${n}`;
    used.add(number);
    return number;
  });
}

/** The register's row of an application that was worked out. */
const rowOf = (a, r, { number, remarks, actor, origin }) => ({
  member_id: a.member.id, fund_id: a.type.fund_id, type_id: a.type.id, origin, application_number: number, rank_id: a.member.rank_id, applied_on: clock.today(), effective_on: a.effectiveOn, batch: a.batch, remarks,
  amount: a.amount, rate: r.terms.rate, interest: r.terms.interest, total: r.terms.total, months: a.months, monthly: r.terms.monthly, passed: r.failed.length ? 0 : 1, tests: JSON.stringify(r.tests), entered_by: actor.userId,
});

async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loans_application/.test(err.sqlMessage || err.message)) throw conflict('Another application of this member was entered at the same moment. Send this one again.', 'NUMBER_USED');
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loan_stops_waiting/.test(err.sqlMessage || err.message)) throw conflict('Something on this loan already waits for approval. Approve or reject it first.', 'ALREADY_WAITING');
    throw err;
  }
}

/** body: { memberId, typeId, amount, months, effectiveOn, batch, remarks, notPassed }. notPassed: the person saw that it fails a test. */
async function apply(fund, body, actor) {
  const { a, remarks } = await readApplication(fund, body);
  return once(() => ledger.transaction(async (tx) => {
    const r = await assess(a, tx.connection);
    if (r.failed.length && body.notPassed !== true) throw conflict(`This does not pass: ${r.failed.map((t) => t.detail).join(' ')} Send it as not passed, or change it.`, 'DID_NOT_PASS');
    const [number] = await numbersFor([a], tx.connection);
    const id = await repo.insert(rowOf(a, r, { number, remarks, actor, origin: 'entered' }), tx.connection);
    await record(tx, actor, number, 'INSERT', [set('member', a.member.service_number), set('loan type', a.type.name), set('amount', a.amount), set('months', a.months), set('rate', r.terms.rate), set('to be repaid', r.terms.total), set('status', r.failed.length ? 'waiting, did not pass' : 'waiting')]);
    return { id, number };
  }));
}

// ---- the second person ----

/** The loan, held, at one of the statuses and as the person last saw it. */
async function take(tx, fund, rawId, body, statuses) {
  const id = toId(rawId);
  const l = id ? await repo.lock(fund.id, id, tx.connection) : null;
  if (!l) throw notFound(NOT_THERE);
  if (!statuses.includes(l.status)) throw conflict(`This loan is ${rules.STATUSES[rules.standing(l)].label.toLowerCase()} now. Load the page again.`, 'STATUS_CHANGED');
  if (toId(body && body.version) !== l.version) throw conflict(CHANGED, 'STATUS_CHANGED');
  return l;
}
function refuseOwn(l, actor, user) {
  if (l.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
  if (user && user.memberId && user.memberId === l.member_id) throw forbidden(ABOUT_ME, 'OWN_RECORD');
}

/** The loan worked out again as it stands now. */
async function assessLoan(l, conn = null) {
  const [member, type] = [await repo.member(l.member_id, conn), await setup.type(l.type_id, conn)];
  return { member, r: await assess({ type, member, amount: l.amount, months: l.months, effectiveOn: l.effective_on, batch: l.batch, loanId: l.id }, conn) };
}

/** body: { version, seen, reason }. The tests are made again; what they found has to be what the page showed. */
async function approve(fund, rawId, body, actor, user) {
  return ledger.transaction(async (tx) => {
    const l = await take(tx, fund, rawId, body, ['waiting']);
    refuseOwn(l, actor, user);
    const { member, r } = await assessLoan(l, tx.connection);
    if (r.seen !== String((body && body.seen) ?? '')) throw conflict('The rate, the limit or what the member owes changed after you opened this. Load the page again and look first.', 'WHAT_IS_SHOWN_CHANGED');
    const reason = r.failed.length ? readReason(body.reason, 'the reason it is approved although it does not pass') : null;
    await repo.update(l.id, {
      status: 'approved', decided_by: actor.userId, decided_at: repo.NOW, reason, passed: r.failed.length ? 0 : 1, tests: JSON.stringify(r.tests), rank_id: member.rank_id,
      rate: r.terms.rate, interest: r.terms.interest, total: r.terms.total, monthly: r.terms.monthly,
    }, tx.connection);
    await record(tx, actor, l.application_number, 'UPDATE', [set('status', 'approved', 'waiting'), ...(r.terms.total !== l.total ? [set('rate', r.terms.rate, l.rate), set('to be repaid', r.terms.total, l.total)] : []), ...(reason ? [set('did not pass', r.failed.map((t) => t.title).join('; ')), set('reason', reason)] : [])]);
    return { id: l.id };
  });
}

/** One that waits, or one approved and not in a payment. */
async function reject(fund, rawId, body, actor, user) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const l = await take(tx, fund, rawId, body, ['waiting', 'approved']);
    refuseOwn(l, actor, user);
    await repo.update(l.id, { status: 'rejected', decided_by: actor.userId, decided_at: repo.NOW, reason }, tx.connection);
    await record(tx, actor, l.application_number, 'UPDATE', [set('status', 'rejected', l.status), set('reason', reason)]);
    return { id: l.id };
  });
}

// ---- stop, reactivate, retired ----

const STOPS = Object.freeze({ stop: 'Stop', reactivate: 'Reactivate', retired: 'Retired' });
/** Why a stop of this kind cannot be put on the loan, or null. */
function stopProblem(l, kind, from, before) {
  if (kind === 'reactivate' ? !l.pause : l.pause === 'retired' || (kind === 'stop' && l.pause)) return kind === 'reactivate' ? 'This loan is not stopped.' : `This loan is ${l.pause} already.`;
  if (from < l.first_period) return `The first deduction is for ${periods.label(l.first_period)}, so it cannot begin before that.`;
  const last = before.filter((s) => s.status === 'approved').pop();
  if (last && from < last.from_period) return `The last change began in ${periods.label(last.from_period)}, so this one begins then or later.`;
  return null;
}

/** body: { version, kind, from: month, why }. */
async function enterStop(fund, rawId, body, actor) {
  const kind = body && body.kind;
  if (!STOPS[kind]) throw validationError('Choose what happens.', { kind: 'Choose what happens.' });
  const from = readMonth(body.from, fund.period, 'from');
  const why = readReason(body.why, 'the reason');
  return once(() => ledger.transaction(async (tx) => {
    const l = await take(tx, fund, rawId, body, ['paid']);
    const problem = stopProblem(l, kind, from, await repo.stopsOf(l.id, tx.connection));
    if (problem) throw validationError(problem, { from: problem });
    await repo.insertStop({ loan_id: l.id, kind, from_period: from, why, entered_by: actor.userId }, tx.connection);
    await repo.update(l.id, {}, tx.connection);
    await record(tx, actor, l.application_number, 'UPDATE', [set(STOPS[kind].toLowerCase(), 'waiting'), set('from', from), set('reason', why)]);
    return { id: l.id };
  }));
}

/** The loan and what waits on it, held; the member's loan account first. */
async function holdStop(tx, fund, rawId, body, actor, user) {
  const known = toId(rawId) ? await repo.find(fund.id, toId(rawId)) : null;
  if (!known) throw notFound(NOT_THERE);
  await hold(tx, fund.id, [known.member_id]);
  const l = await take(tx, fund, rawId, body, ['paid', 'repaid']);
  const s = await repo.lockStop(l.id, tx.connection);
  if (!s) throw conflict('Nothing on this loan waits for approval. Load the page again.', 'STATUS_CHANGED');
  refuseOwn({ ...l, entered_by: s.entered_by }, actor, user);
  return { l, s };
}

async function approveStop(fund, rawId, body, actor, user) {
  return ledger.transaction(async (tx) => {
    const { l, s } = await holdStop(tx, fund, rawId, body, actor, user);
    if (l.status !== 'paid') throw conflict('This loan is repaid now, so there is nothing to stop. Reject this.', 'STATUS_CHANGED');
    await repo.decideStop(s.id, { status: 'approved', by: actor.userId }, tx.connection);
    await repo.update(l.id, { pause: { stop: 'stopped', retired: 'retired', reactivate: null }[s.kind] }, tx.connection);
    // what is due decides how a deduction is divided between two loans
    await reckon(tx, fund.id, [l.member_id]);
    await record(tx, actor, l.application_number, 'UPDATE', [set(STOPS[s.kind].toLowerCase(), 'approved', 'waiting'), set('from', s.from_period)]);
    return { id: l.id };
  });
}

async function rejectStop(fund, rawId, body, actor, user) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const { l, s } = await holdStop(tx, fund, rawId, body, actor, user);
    await repo.decideStop(s.id, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await repo.update(l.id, {}, tx.connection);
    await record(tx, actor, l.application_number, 'UPDATE', [set(STOPS[s.kind].toLowerCase(), 'rejected', 'waiting'), set('reason', reason)]);
    return { id: l.id };
  });
}

// ---- those that were there before the register ----

/**
 * Loans as they stand in the old books: in the register, with nothing posted, in the caller's transaction: [{ id, number }], in the order
 * given. It is for the load of the old books and for opening balances, and no screen has it. What is owed must already be on the members'
 * loan accounts by the opening balances; the check says when it is not.
 *   [{ memberId, typeId, amount, rate, months, owed, effectiveOn, paidOn, firstPeriod, batch, number, remarks, enteredBy }]
 * enteredBy is who entered what the actor approves, when that is another person. paidOn is effectiveOn when it is not known, and firstPeriod the month after it. The interest is the rate once on the amount. A number that
 * another loan has is not taken: the loan gets one of its own.
 */
async function bringInAll(tx, actor, list) {
  const conn = tx.connection;
  const types = new Map();
  for (const id of new Set(list.map((v) => v.typeId))) types.set(id, await setup.type(id, conn));
  const members = new Map();
  const ids = [...new Set(list.map((v) => v.memberId))];
  for (let i = 0; i < ids.length; i += AT_ONCE) for (const m of await repo.members(ids.slice(i, i + AT_ONCE), conn)) members.set(m.id, m);
  for (const id of ids) if (!members.get(id) || members.get(id).status === 'joined') members.set(id, await repo.member(id, conn));
  const rows = list.map((v) => {
    const [member, type] = [members.get(v.memberId), types.get(v.typeId)];
    if (!member || !type) throw notFound('Give the member and the loan type.');
    const owed = money.parse(v.owed);
    if (owed < 0n) throw validationError('What is owed cannot be below nothing. Money above what was owed is brought in by the opening balance.');
    return { v, member, type, owed: money.toDecimal(owed), terms: termsOf(v.amount, v.rate, v.months), paidOn: v.paidOn || v.effectiveOn };
  });
  const given = rows.map((r) => r.v.number).filter(Boolean);
  const taken = new Set();
  for (let i = 0; i < given.length; i += AT_ONCE) (await repo.numbersAmong(given.slice(i, i + AT_ONCE), conn)).forEach((n) => taken.add(n.toUpperCase()));
  for (const r of rows) {
    if (!r.v.number || taken.has(r.v.number.toUpperCase())) continue;
    r.number = r.v.number;
    taken.add(r.number.toUpperCase());
  }
  const without = rows.filter((r) => !r.number);
  (await numbersFor(without.map((r) => ({ member: r.member, type: r.type, appliedOn: r.v.effectiveOn })), conn, taken)).forEach((n, i) => { without[i].number = n; });

  for (const fundId of [...new Set(rows.map((r) => r.type.fund_id))].sort((a, b) => a - b)) {
    const own = rows.filter((r) => r.type.fund_id === fundId);
    const memberIds = own.map((r) => r.member.id);
    await hold(tx, fundId, memberIds);
    const open = await ledger.openPeriod(fundId, conn);
    if (!open) throw conflict('The fund has no open month.', 'PERIOD_NOT_OPEN');
    const newest = await receipts.newestReceipts(fundId, [...new Set(memberIds)], conn);
    for (let i = 0; i < own.length; i += AT_ONCE) {
      await repo.insertMany(own.slice(i, i + AT_ONCE).map(({ v, member, type, owed, terms, paidOn, number }) => ({
        member_id: member.id, fund_id: fundId, type_id: type.id, origin: 'brought', application_number: number, rank_id: member.rank_id, applied_on: v.effectiveOn, effective_on: v.effectiveOn, batch: v.batch || '', remarks: v.remarks || '',
        amount: v.amount, rate: terms.rate, interest: terms.interest, total: terms.total, months: v.months, monthly: terms.monthly, status: owed === '0.00' ? 'repaid' : 'paid', entered_by: v.enteredBy || actor.userId, decided_by: actor.userId, decided_at: repo.NOW,
        paid_on: paidOn, first_period: v.firstPeriod || periods.next(rules.periodOf(paidOn)), brought_owed: owed, brought_period: open, owed, receipts_before: newest.get(member.id) || 0,
      })), conn);
    }
    await reckon(tx, fundId, memberIds);
  }
  const idOf = new Map();
  for (let i = 0; i < rows.length; i += AT_ONCE) (await repo.idsOf(rows.slice(i, i + AT_ONCE).map((r) => r.number), conn)).forEach((l) => idOf.set(l.application_number, l.id));
  for (const r of rows) await record(tx, actor, r.number, 'INSERT', [set('brought in', 'with the opening balances'), set('member', r.member.service_number), set('amount', r.v.amount), set('owed', r.owed)]);
  return rows.map((r) => ({ id: idOf.get(r.number), number: r.number }));
}
/** One of them: { id, number }. */
const bringIn = async (tx, actor, v) => (await bringInAll(tx, actor, [v]))[0];

module.exports = {
  STOPS, OWN, ABOUT_ME, BATCH, readAmount, readDate, check, numbersFor, rowOf, once, apply, assessLoan, refuseOwn, approve, reject, stopProblem, enterStop, approveStop, rejectStop, bringIn, bringInAll, rateFor,
};
