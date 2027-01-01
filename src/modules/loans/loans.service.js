'use strict';

/*
 * What the register shows: the list and its figures, one loan with all that happened to it, a month of repayments, the payments, the
 * repayments and the refunds, and whether the register agrees with the ledger. The changes are in loans.work.js, loans.payments.js, loans.repayments.js and
 * loans.refunds.js.
 */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { can } = require('../../middleware/access');
const { conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging, readMonth } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const { bankAccounts } = require('../investments/investments.repo');
const { ALL_FUNDS, mayWorkInEvery } = require('../reports/reports.rules');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const setup = require('./loans.setup.repo');
const posted = require('./loans.posted.repo');
const months = require('./loans.months');
const work = require('./loans.work');
const payments = require('./loans.payments');
const repayments = require('./loans.repayments');
const refunds = require('./loans.refunds');
const credit = require('./loans.refunds.repo');
const { ofDocument } = require('./loans.documents');

const count = (n) => Number.parseInt(n, 10);
const naira = (v) => money.format(money.parse(v));
const less = (a, b) => money.toDecimal(money.subtract(money.parse(a), money.parse(b)));

// ---- what is asked for ----

/** The fund in view when it lends, or every fund that lends for a person who may work in all of them. */
async function scopeOf(fund, query = {}) {
  const all = query.funds === 'all';
  if (query.funds && !all) throw validationError('Choose the fund from the list.', { funds: 'Choose the fund from the list.' });
  const lending = await setup.funds();
  const mayAll = lending.length > 1 && await mayWorkInEvery(lending.map((f) => f.id));
  if (all && !mayAll) throw forbidden('All funds together is for a person who may work in every fund that lends.', 'NOT_EVERY_FUND');
  return { all, mayAll, lends: lending.some((f) => f.id === fund.id), name: all ? ALL_FUNDS : fund.name, code: all ? 'ALL' : fund.code, fundIds: all ? lending.map((f) => f.id) : [fund.id] };
}

function readDate(raw, field) {
  const read = parseIsoDate(raw);
  if (!read.valid) throw validationError('Write the date as dd/mm/yyyy.', { [field]: 'Write the date as dd/mm/yyyy.' });
  return read.value;
}

/** The filters of the register, which its printouts and Excel files use as they are. */
async function readFilter(fund, query) {
  const scope = await scopeOf(fund, query);
  const f = {
    fundIds: scope.fundIds, tab: repo.TABS[query.tab] ? query.tab : 'approve', standing: repo.STANDING[query.status] ? query.status : '', typeId: toId(query.type), batch: searchText(query.batch),
    from: readDate(query.from, 'from'), to: readDate(query.to, 'to'), q: searchText(query.q),
  };
  if (f.from && f.to && f.from > f.to) throw validationError('From Date is after To Date.', { from: 'This is after To Date.' });
  return { scope, f };
}

// ---- shapes ----

const statusDate = (l) => (l.status === 'repaid' ? l.repaid_on : ['paid', 'reversed'].includes(l.status) ? l.paid_on : l.decided_at && l.status !== 'waiting' ? String(l.decided_at instanceof Date ? l.decided_at.toISOString() : l.decided_at).slice(0, 10) : null) || l.applied_on;
function shape(l) {
  const standing = rules.standing(l);
  return {
    id: l.id, number: l.application_number, fundId: l.fund_id, fund: l.fund_name, memberId: l.member_id, serviceNumber: l.service_number, name: l.full_name, rank: l.rank_name, rankCode: l.rank_code || l.rank_name, typeId: l.type_id, typeCode: l.type_code, type: l.type_name,
    batch: l.batch, remarks: l.remarks, months: l.months, amount: l.amount, rate: rules.rateText(l.rate), interest: l.interest, total: l.total, monthly: l.monthly, owed: ['paid', 'repaid'].includes(l.status) ? l.owed : null,
    status: l.status, standing: { key: standing, ...rules.STATUSES[standing] }, statusDate: statusDate(l), appliedOn: l.applied_on, effectiveOn: l.effective_on, paidOn: l.paid_on, waitingStop: l.stop_kind ? work.STOPS[l.stop_kind] : null,
  };
}

// ---- the register ----

async function list(fund, query) {
  const { scope, f } = await readFilter(fund, query);
  const t = await repo.totals(f);
  const p = paging(t.n, query.page);
  return { ...p, rows: (await repo.list(f, p.pageSize, p.offset)).map(shape), meta: { fund: scope.name, all: scope.all, mayAll: scope.mayAll, amount: t.amount, owed: t.owed } };
}

/** The figures over the register, how many are under each tab, what waits, and whether the register agrees with the ledger. */
async function overview(fund, query) {
  const scope = await scopeOf(fund, query);
  const typeId = toId(query.type);
  const [t, above, waiting, agree, types, ...tabs] = await Promise.all([
    repo.tiles(scope.fundIds), repo.inCredit(scope.fundIds), repo.waitingCounts(scope.fundIds), check(scope.fundIds), setup.types(), ...['approve', 'progressing', 'repaid', 'closed'].map((tab) => repo.totals({ fundIds: scope.fundIds, tab, typeId })),
  ]);
  return {
    fund: scope.name, all: scope.all, mayAll: scope.mayAll, lends: scope.lends, waiting: { count: count(t.waiting), amount: t.waiting_amount }, approved: { count: count(t.approved), amount: t.approved_amount }, running: count(t.running), owed: t.owed,
    credit: { members: count(above.members), amount: above.amount }, waitingFor: Object.fromEntries(Object.entries(waiting).map(([k, n]) => [k, count(n)])),
    counts: { approve: tabs[0].n, progressing: tabs[1].n, repaid: tabs[2].n, closed: tabs[3].n }, types: types.filter((x) => scope.fundIds.includes(x.fund_id)).map((x) => ({ id: x.id, name: x.name })), check: { agrees: agree.agrees, differences: agree.differences.slice(0, 20), count: agree.differences.length },
  };
}

/** What the forms pick from. */
async function start(fund) {
  const accounts = await bankAccounts(fund.id);
  const held = await ledger.balances(fund.id, accounts.map((a) => a.id));
  const own = await setup.fund(fund.id);
  const rates = await setup.rates();
  return {
    fund: fund.name, lends: !!own.loan_main_id, month: periods.label(fund.period), period: fund.period, last: periods.lastDay(fund.period), today: clock.today(),
    types: (await setup.types()).filter((t) => t.fund_id === fund.id && t.is_active).map((t) => ({ id: t.id, code: t.code, name: t.name, months: t.months, hasRate: rates.some((r) => r.type_id === t.id && r.approved_from) })),
    bankAccounts: accounts.map((a) => ({ id: a.id, code: a.code, name: a.name, own: !!a.own, balance: held.get(a.id) || '0.00' })),
  };
}

// ---- one loan ----

const PARTY = { payroll: 'Payroll', counter: 'Counter', claim: 'Claim' };
const receiptShape = (r, user) => ({
  id: r.id, kind: r.kind, from: PARTY[r.kind], month: periods.label(r.period), period: r.period, date: r.document_date || r.received_on, receivedOn: r.received_on, amount: r.amount, whole: r.whole, codes: r.codes, reference: r.reference || '',
  document: r.document_id ? { id: r.document_id, number: r.document_number } : null, repaymentId: r.repayment_id, people: r.item_count, reversalWaits: !!r.reversal_by,
  canReverse: r.kind === 'counter' && !r.reversal_by && can(user, 'loans.repayments', 'add'),
});
const stopShape = (s, user) => ({ id: s.id, kind: s.kind, label: work.STOPS[s.kind], from: s.from_period, month: periods.label(s.from_period), why: s.why, status: s.status, by: person(s, 'entered_user'), at: s.entered_at, decidedBy: person(s, 'decided_user'), decidedAt: s.decided_at, reason: s.reason, own: s.entered_by === user.id });

/** What happened to it, in order, with who did it. */
function story(l, pay, stops) {
  const at = (when, what, who, note = '') => (when ? { at: when, what, by: who, note } : null);
  if (l.origin === 'brought') return [at(l.entered_at, 'Brought in with the opening balances', person(l, 'entered_user'), `${naira(l.brought_owed)} was owed then.`), ...stops.flatMap((s) => stopStory(s))].filter(Boolean);
  const rejected = l.status === 'rejected';
  return [
    at(l.entered_at, l.origin === 'uploaded' ? 'Application uploaded' : 'Application entered', person(l, 'entered_user'), `${naira(l.amount)} over ${l.months} months. No balance changes.`),
    l.status !== 'waiting' ? at(l.decided_at, rejected ? 'Rejected' : l.passed ? 'Application approved' : 'Approved although it did not pass', person(l, 'decided_user'), l.reason || '') : null,
    ...pay.flatMap((p) => [
      at(p.entered_at, `Payment prepared, ${p.label}`, person(p, 'entered_user'), `Cheque ${p.cheque_number}`),
      p.decided_at ? at(p.decided_at, p.status === 'rejected' ? 'Payment rejected' : 'Payment approved and posted', person(p, 'decided_user'), p.reject_reason || '') : null,
      p.reversed_at ? at(p.reversed_at, 'Payment reversed', person(p, 'reversed_user'), p.reversal_reason) : null,
    ]),
    ...stops.flatMap(stopStory),
    l.status === 'repaid' ? at(`${l.repaid_on} 23:59:59`, 'Repaid: nothing is owed', null) : null,
  ].filter(Boolean).sort((a, b) => new Date(a.at) - new Date(b.at));
}
const stopStory = (s) => [
  { at: s.entered_at, what: `${work.STOPS[s.kind]} asked for, from ${periods.label(s.from_period)}`, by: person(s, 'entered_user'), note: s.why },
  ...(s.decided_at ? [{ at: s.decided_at, what: `${work.STOPS[s.kind]} ${s.status}`, by: person(s, 'decided_user'), note: s.reason || '' }] : []),
];

/** The plan of the whole loan, in decimal text. */
function planOf(l, paused = []) {
  return rules.schedule({ amount: money.parse(l.amount), interest: money.parse(l.interest), months: l.months, firstPeriod: l.first_period, paused }).map((r) => ({
    n: r.n, month: r.period ? periods.label(r.period) : `Month ${r.n}`, before: money.toDecimal(r.before), principal: money.toDecimal(r.principal), interest: money.toDecimal(r.interest), deducted: money.toDecimal(r.deducted), after: money.toDecimal(r.after),
  }));
}

/** The loan, in the fund in view: another fund's is not found here. */
async function get(fund, rawId, user) {
  const id = toId(rawId);
  const l = id ? await repo.find(fund.id, id) : null;
  if (!l) throw notFound('That loan is not in this fund. Choose its fund at the top of the page.');
  const lent = ['paid', 'repaid'].includes(l.status);
  const [stops, received, paused, pay, waiting] = [await repo.stopsOf(id), lent ? await repo.receiptsOf(id) : [], (await months.pausesOf([id])).get(id) || [], await posted.paymentsOfLoan(id), lent ? await posted.waitingOfLoan(id) : []];
  const now = l.status === 'waiting' ? (await work.assessLoan(l).catch((err) => { if (err.status === 422 || err.status === 400) return { problem: err.message }; throw err; })) : null;
  const plan = lent ? await months.ofLoan(l, l.class_code, fund.period) : [];
  const last = pay[pay.length - 1] || null;
  const waits = stops.find((s) => s.status === 'waiting') || null;
  const about = !!user.memberId && user.memberId === l.member_id;
  const may = (screen, action) => can(user, `loans.${screen}`, action);
  const repaidSince = last && last.status === 'posted' ? (await repo.repaidOn(id)) : false;
  const terms = now && now.r ? now.r.terms : null;
  return {
    ...shape(l), ...(terms ? { rate: rules.rateText(terms.rate), interest: terms.interest, total: terms.total, monthly: terms.monthly } : {}), last: less(terms ? terms.total : l.total, money.toDecimal(money.parse(terms ? terms.monthly : l.monthly) * BigInt(l.months - 1))),
    version: l.version, origin: l.origin, reason: l.reason, firstMonth: l.first_period ? periods.label(l.first_period) : null, repaid: lent ? less(l.total, l.owed) : null, repaidOn: l.repaid_on, broughtOwed: l.brought_owed,
    enteredBy: person(l, 'entered_user'), enteredAt: l.entered_at, decidedBy: person(l, 'decided_user'), decidedAt: l.decided_at, own: l.entered_by === user.id, about,
    tests: now && now.r ? now.r.tests : l.tests ? (typeof l.tests === 'string' ? JSON.parse(l.tests) : l.tests) : [], failed: now && now.r ? now.r.failed.map((t) => t.title) : [], seen: now && now.r ? now.r.seen : null, problem: now && now.problem ? now.problem : null, rateFrom: now && now.r ? now.r.rateFrom : null,
    schedule: planOf(terms ? { ...l, ...terms } : l, paused), byMonth: plan, behind: plan.filter((m) => ['short', 'missed'].includes(m.state)).length,
    received: received.map((r) => receiptShape(r, user)), waiting: waiting.map((w) => ({ id: w.id, reference: w.reference, amount: w.item_amount, reversal: w.status === 'posted', receivedOn: w.received_on })),
    stops: stops.map((s) => stopShape(s, user)), waitingStop: waits ? stopShape(waits, user) : null,
    payment: last ? { id: last.id, label: last.label, status: last.status, cheque: last.cheque_number, date: last.cheque_date, reversalWaits: last.status === 'posted' && !!last.reversal_by, document: last.document_id ? { id: last.document_id, number: last.document_number } : null } : null,
    story: story(l, pay, stops), postings: await repo.postingsOf(id), openLabel: fund.period ? periods.label(fund.period) : '', openPeriod: fund.period,
    can: {
      decide: l.status === 'waiting' && may('register', 'approve'), reject: ['waiting', 'approved'].includes(l.status) && may('register', 'approve'), pay: l.status === 'approved' && may('payments', 'add'), repay: l.status === 'paid' && may('repayments', 'add'),
      stop: l.status === 'paid' && !waits && may('register', 'add') ? (l.pause === 'retired' ? ['reactivate'] : l.pause ? ['reactivate', 'retired'] : ['stop', 'retired']) : [], decideStop: !!waits && may('register', 'approve'),
      reversePayment: l.status === 'paid' && !!last && last.status === 'posted' && !last.reversal_by && !repaidSince && may('payments', 'add') ? last.id : null,
    },
  };
}

// ---- a month of repayments ----

const IN_TAB = { all: () => true, discrepancy: (r) => months.DIFFERENT.includes(r.state), ...Object.fromEntries(Object.keys(months.STATES).map((k) => [k, (r) => r.state === k])) };
const matches = (r, q) => !q || [r.serviceNumber, r.name, r.type, r.number].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase())) || String(r.serviceNumber).replace(/[^A-Za-z0-9]/g, '').toLowerCase().includes(q.replace(/[\s./_-]/g, '').toLowerCase() || '\u0000');
const sum = (rows, key) => money.toDecimal(rows.reduce((t, r) => t + r.kobo[key], 0n));

/** The rows of the page by its filters, all of them: { scope, period, all, rows, tab, q }. */
async function monthRows(fund, query) {
  const scope = await scopeOf(fund, query);
  const period = readMonth(query.month, fund.period);
  const typeId = toId(query.type);
  const type = typeId ? await setup.type(typeId) : null;
  const all = (await months.ofMonth(scope.fundIds, period)).filter((r) => !type || r.type === type.name);
  const tab = IN_TAB[query.tab] ? query.tab : 'all';
  const q = searchText(query.q);
  return { scope, period, all, rows: all.filter((r) => IN_TAB[tab](r) && matches(r, q)), tab, q };
}
const plain = ({ kobo, ...r }) => ({ ...r, stateLabel: months.STATES[r.state] });
async function month(fund, query) {
  const { period, all, rows, scope } = await monthRows(fund, query);
  const p = paging(rows.length, query.page);
  const taken = all.filter((r) => r.state !== 'not-taken');
  return {
    ...p, rows: rows.slice(p.offset, p.offset + p.pageSize).map(plain),
    meta: {
      period, label: periods.label(period), fund: scope.name, mayAll: scope.mayAll, loans: all.length, taken: taken.length, due: sum(taken, 'due'), came: sum(taken, 'came'), behind: all.filter((r) => ['short', 'missed'].includes(r.state)).length,
      counts: Object.fromEntries(Object.keys(IN_TAB).map((k) => [k, all.filter(IN_TAB[k]).length])),
    },
  };
}

// ---- payments, repayments and refunds ----

const STATUS = Object.freeze({ waiting: { label: 'Waiting for Approval', tone: 'warning' }, posted: { label: 'Posted', tone: 'success' }, rejected: { label: 'Rejected', tone: 'error' }, reversed: { label: 'Reversed', tone: 'neutral' } });
const REVERSAL = { label: 'Reversal Waiting', tone: 'warning' };
const standingOf = (p) => (p.status === 'posted' && p.reversal_by ? REVERSAL : STATUS[p.status]);
const postedShape = (p) => ({
  id: p.id, fundId: p.fund_id, fund: p.fund_name, amount: p.amount, status: p.status, standing: standingOf(p), by: person(p, 'entered_user'), at: p.entered_at, bank: `${p.bank_code} ${p.bank_name}`,
});
const paymentShape = (p) => ({ ...postedShape(p), label: p.label, cheque: p.cheque_number, date: p.cheque_date, loans: p.loan_count, interest: p.interest });
const repaymentShape = (p) => ({ ...postedShape(p), reference: p.reference, note: p.note, date: p.received_on, people: p.item_count, origin: p.origin });
const refundShape = (p) => ({ ...postedShape(p), label: p.full_name, cheque: p.cheque_number, date: p.cheque_date, memberId: p.member_id, name: p.full_name, serviceNumber: p.service_number, rank: p.rank_name });
const KINDS = Object.freeze({
  payments: { table: payments.TABLE, shape: paymentShape, screen: 'loans.payments', posts: payments.willPost, notThere: 'That payment is not in this fund.' },
  repayments: { table: repayments.TABLE, shape: repaymentShape, screen: 'loans.repayments', posts: repayments.willPost, notThere: 'That repayment is not in this fund.' },
  refunds: { table: refunds.TABLE, shape: refundShape, screen: 'loans.payments', posts: refunds.willPost, notThere: 'That refund is not in this fund.' },
});

async function postedList(kind, fund, query) {
  const scope = await scopeOf(fund, query);
  const f = { fundIds: scope.fundIds, status: posted.STATUSES.includes(query.status) ? query.status : '', q: searchText(query.q) };
  const t = await posted.totals(KINDS[kind].table, f);
  const p = paging(t.n, query.page);
  const counts = await posted.counts(KINDS[kind].table, scope.fundIds);
  return { ...p, rows: (await posted.list(KINDS[kind].table, f, p.pageSize, p.offset)).map(KINDS[kind].shape), meta: { fund: scope.name, mayAll: scope.mayAll, amount: t.amount, counts: Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, count(n)])) } };
}

const ITEMS_SHOWN = 100;
const loanItem = (l) => ({ id: l.loan_id, number: l.application_number, serviceNumber: l.service_number, name: l.full_name, rank: l.rank_name, type: l.type_name, months: l.months, amount: l.amount, interest: l.interest, total: l.total });
const personItem = (i) => ({ id: i.loan_id, serviceNumber: i.service_number, name: i.full_name, type: i.type_name || 'Their loans in this fund', number: i.application_number || '', amount: i.amount });

/** One payment, repayment or refund: what it is for, what approving posts, what it posted, and what may be done with it. */
async function postedOne(kind, fund, rawId, user) {
  const { table, screen, posts } = KINDS[kind];
  const id = toId(rawId);
  const p = id ? await posted.find(table, fund.id, id) : null;
  if (!p) throw notFound(KINDS[kind].notThere);
  const will = p.status === 'waiting' ? await posts(p).catch((err) => { if (err.status && err.status < 500) return { problem: err.message, lines: [], seen: '' }; throw err; }) : null;
  const items = kind === 'refunds' ? [] : kind === 'payments' ? (will && will.rows ? will.rows : await posted.paymentLoans(id)).map(loanItem) : (await posted.repaymentItems(id, { limit: ITEMS_SHOWN })).map(personItem);
  const about = !!user.memberId && await posted.touches(table, id, user.memberId);
  const may = (action) => can(user, screen, action);
  return {
    ...KINDS[kind].shape(p), version: p.version, items: items.slice(0, ITEMS_SHOWN), itemCount: kind === 'refunds' ? 1 : kind === 'payments' ? p.loan_count : p.item_count, own: p.entered_by === user.id, about,
    enteredBy: person(p, 'entered_user'), enteredAt: p.entered_at, decidedBy: person(p, 'decided_user'), decidedAt: p.decided_at, rejectReason: p.reject_reason,
    posts: will ? { month: will.month, date: will.date, late: will.late, lines: will.lines, seen: will.seen, problem: will.problem, held: will.held, short: will.short, after: will.after || null } : null,
    document: p.document_id ? { id: p.document_id, number: p.document_number, date: p.document_date } : null, reversalDocument: p.reversal_document_id ? { id: p.reversal_document_id, number: p.reversal_number, date: p.reversal_date } : null,
    reversal: p.reversal_by ? { waiting: p.status === 'posted', by: person(p, 'asked_user'), at: p.reversal_at, reason: p.reversal_reason, approvedBy: person(p, 'reversed_user'), approvedAt: p.reversed_at, own: p.reversal_by === user.id } : null,
    refused: p.reversal_refused ? { by: person(p, 'refused_user'), reason: p.reversal_refused } : null, openPeriod: fund.period, openLabel: fund.period ? periods.label(fund.period) : '',
    can: { decide: p.status === 'waiting' && may('approve'), reverse: p.status === 'posted' && !p.reversal_by && may('add'), decideReversal: p.status === 'posted' && !!p.reversal_by && may('approve') },
  };
}

// ---- money in credit ----

/** A member with money in credit: how much may be refunded, and the loan that stops it. */
function creditShape(r) {
  const [held, waits] = [money.parse(r.in_credit), money.parse(r.waiting)];
  return {
    fundId: r.fund_id, fund: r.fund_name, memberId: r.member_id, serviceNumber: r.service_number, name: r.full_name, rank: r.rank_name, credit: r.in_credit, since: r.since, waiting: r.waiting, free: r.loan_id || waits >= held ? '0.00' : money.toDecimal(held - waits),
    loan: r.loan_id ? { id: r.loan_id, number: r.application_number, type: r.type_name, says: refunds.why({ ...r, status: r.loan_status }) } : null,
  };
}
/** The members of the page by its filters: { scope, q, rows }. */
async function creditRows(fund, query) {
  const scope = await scopeOf(fund, query);
  const q = searchText(query.q);
  return { scope, q, totals: await credit.totals({ fundIds: scope.fundIds, q }), rows: async (limit = 1000000, offset = 0) => (await credit.inCredit({ fundIds: scope.fundIds, q }, limit, offset)).map(creditShape) };
}
async function creditList(fund, query) {
  const { scope, totals: t, rows } = await creditRows(fund, query);
  const p = paging(t.n, query.page);
  return { ...p, rows: await rows(p.pageSize, p.offset), meta: { fund: scope.name, mayAll: scope.mayAll, amount: t.amount, waiting: t.waiting } };
}
/** What a refund starts from: the member's money in this fund, and the bank accounts. */
async function refundStart(fund, rawId) {
  const [r] = toId(rawId) ? await credit.inCredit({ fundIds: [fund.id], memberId: toId(rawId) }, 1, 0) : [];
  if (!r) throw notFound('This member has no money in credit in this fund.');
  return { ...creditShape(r), last: periods.lastDay(fund.period), today: clock.today(), bankAccounts: (await bankAccounts(fund.id)).map((a) => ({ id: a.id, code: a.code, name: a.name })) };
}
/** The document a refund was posted by, whose voucher it has. */
async function refundDocument(fund, rawId) {
  const p = toId(rawId) ? await posted.find(refunds.TABLE, fund.id, toId(rawId)) : null;
  if (!p) throw notFound(KINDS.refunds.notThere);
  if (!p.document_id) throw conflict('A refund has a payment voucher once it is approved and posted.', 'STATUS_CHANGED');
  return p.document_id;
}

/** Every loan of a payment, for its paper. */
const paymentItems = async (fund, rawId) => { const p = await posted.find(payments.TABLE, fund.id, toId(rawId)); return p ? (await posted.paymentLoans(p.id)).map(loanItem) : []; };
/** The approved loans not paid yet, for the form of a payment. */
const toPay = async (fund) => (await posted.approvedLoans(fund.id)).map((l) => ({ ...loanItem(l), batch: l.batch }));
/** Loans being repaid, for Record a Repayment: ?q= a name or number. */
async function repayable(fund, query) {
  const f = { fundIds: [fund.id], tab: 'progressing', q: searchText(query.q), order: 'name' };
  return (await repo.list(f, 20, 0)).map((l) => ({ id: l.id, serviceNumber: l.service_number, name: l.full_name, type: l.type_name, number: l.application_number, owed: l.owed, monthly: l.monthly }));
}

async function documentOf(rawId) {
  const found = toId(rawId) ? await ofDocument(toId(rawId)) : null;
  if (!found) throw notFound('That document is not from loans.');
  return found;
}

// ---- the dashboard ----

/** What of a fund's loans waits for a second person, of what this person may see: { items: the first few, places: [{ name, href, count }] }. */
async function waiting(fundId, user, limit) {
  const n = await repo.waitingCounts([fundId]);
  const items = [];
  const places = [];
  const sees = (screen) => can(user, `loans.${screen}`, 'view');
  if (sees('register')) {
    const some = async (tab, title, by) => (await repo.list({ fundIds: [fundId], tab }, limit, 0)).map((l) => ({ title: title(l), text: `${l.full_name}, ${l.type_name}`, amount: l.amount, by: by(l), href: `loans/${l.id}` }));
    const names = new Map((await repo.enteredBy(fundId)).map((r) => [`${r.kind}:${r.id}`, person(r, 'entered_user')]));
    if (count(n.applications)) items.push(...await some('waiting', () => 'Loan Application', (l) => names.get(`loan:${l.id}`) || null));
    if (count(n.stops)) items.push(...await some('stops', (l) => `Loan: ${work.STOPS[l.stop_kind]}`, (l) => names.get(`stop:${l.id}`) || null));
    places.push({ name: 'Loan Register', href: 'loans', count: count(n.applications) }, { name: 'Loans to Stop or Start', href: 'loans?tab=progressing', count: count(n.stops) });
  }
  for (const [kind, screen, title, name, href] of [['payments', 'payments', 'Loan Payment', 'Batch Approval', 'loans/payments?status=waiting'], ['repayments', 'repayments', 'Loan Repayment', 'Loan Repayment', 'loans/repayments?view=waiting'], ['refunds', 'payments', 'Loan Refund', 'Loan Refund', 'loans/refunds?tab=waiting']]) {
    if (!sees(screen)) continue;
    if (count(n[kind])) items.push(...(await posted.list(KINDS[kind].table, { fundIds: [fundId], status: 'waiting' }, limit, 0)).map((p) => ({ title: p.status === 'posted' ? `Reversal: ${title}` : title, text: p.full_name || p.label || p.reference, amount: p.amount, by: person(p, 'entered_user'), href })));
    places.push({ name, href, count: count(n[kind]) });
  }
  return { items, places };
}
/** The figures of loans on the dashboard, or null when the fund lends nothing or the person may not see them. */
async function figures(fund, user) {
  if (!can(user, 'loans.register', 'view') || !(await setup.funds()).some((f) => f.id === fund.id)) return null;
  const [t, w] = await Promise.all([repo.tiles([fund.id]), waiting(fund.id, user, 0)]);
  return { waiting: w.places.reduce((n, p) => n + p.count, 0), waitingIn: w.places.filter((p) => p.count > 0), approved: count(t.approved), approvedAmount: t.approved_amount, running: count(t.running), owed: t.owed };
}

// ---- one member ----

/** A member's loans in the funds of the person asking: { owed, credit, loans, refunds }. */
async function ofMember(memberId) {
  const lending = await setup.funds();
  const mine = [];
  for (const f of lending) if (await mayWorkInEvery([f.id])) mine.push(f.id);
  if (!mine.length) return { owed: '0.00', credit: [], loans: [], refunds: [] };
  const rows = (await repo.list({ fundIds: mine, tab: 'all', memberIds: [memberId] }, 200, 0)).map(shape);
  return {
    owed: money.toDecimal(rows.reduce((t, l) => money.add(t, money.parse(l.owed || '0.00')), 0n)), credit: (await repo.creditOf(mine, memberId)).map((c) => ({ fundId: c.fund_id, fund: c.fund_name, amount: c.in_credit })), loans: rows,
    refunds: (await credit.ofMember(mine, memberId)).map((p) => ({ id: p.id, fundId: p.fund_id, fund: p.fund_name, amount: p.amount, cheque: p.cheque_number, date: p.cheque_date, standing: standingOf(p), document: p.document_id ? { id: p.document_id, number: p.document_number } : null })),
  };
}

// ---- the register against the ledger ----

/** Every member whose loan account is not what the register has, and whatever else does not fit, in words. */
async function check(fundIds) {
  const rows = await repo.accounts(fundIds);
  const differences = [];
  for (const fundId of new Set(rows.map((r) => r.fund_id))) {
    const own = rows.filter((r) => r.fund_id === fundId);
    const held = await ledger.balances(fundId, own.map((r) => r.account_id));
    for (const r of own) {
      const books = held.get(r.account_id) || '0.00';
      const register = less(r.owed, r.in_credit);
      if (money.parse(books) !== money.parse(register)) differences.push({ fund: r.fund_name, says: `${r.fund_name}, ${r.service_number} ${r.full_name}: the ledger has ${books} on the loan account and the register ${register}, a difference of ${less(books, register)}.` });
    }
  }
  for (const r of await repo.withoutAccount(fundIds)) differences.push({ fund: r.fund_name, says: `${r.fund_name}, ${r.service_number}: ${r.application_number} owes ${r.owed}, and there is no loan account.` });
  for (const b of await repo.broken(fundIds)) differences.push({ fund: b.fund_name, says: `${b.fund_name}, ${b.what}: ${b.says}.` });
  return { agrees: !differences.length, accounts: rows.length, refunds: await credit.count(fundIds), differences };
}

module.exports = { STATUS, scopeOf, readFilter, shape, list, overview, start, planOf, get, monthRows, month, postedList, postedOne, paymentItems, toPay, repayable, creditRows, creditList, refundStart, refundDocument, waiting, figures, documentOf, ofMember, check };
