'use strict';

/*
 * A payroll month as people see it: the classes with where each stands, one month with its totals, its lists of lines, and
 * what it will post or posted. Nothing here changes anything.
 *
 * A class has one month, with the navy's lines and the IPPIS lines in it. One of before 30/12/2026, when each had its own, has a `source`: it is
 * shown under the name it had, and only read, printed, compared and reversed.
 */
const clock = require('../../shared/clock');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { notFound } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readMonth } = require('../../shared/request');
const { SOURCES, total } = require('../payroll-source/payroll.rules');
const payroll = require('../payroll-source/payroll.months');
const ledger = require('../ledger/ledger.api');
const contributions = require('../contributions/contributions.service');
const repo = require('./payroll.repo');
const { standing } = require('./payroll.match.repo');
const { outstanding } = require('./payroll.outstanding');
const loans = require('./payroll.loans');
const { OWN_TEXT, ADDED_TEXT, FROM, HELD, why, mayNotApprove, mayNotApproveSupplement, wording } = require('./payroll.choices');

const NOT_THERE = 'That payroll month is not there. It may have been discarded.';
const labelOf = (m) => `${m.source ? `${SOURCES[m.source]}, ` : ''}${m.class_name}, ${periods.label(m.period)}`;
// DECIMAL(,4) as people read it: two decimals unless there are more
const plain = (v) => (v === null || v === undefined ? null : total([v]));

const negative = (v) => (/^-/.test(v) ? v.slice(1) : `-${v}`);

// ---- every class ----

const MONTHS_BACK = 24;

async function monthChoices() {
  const now = clock.today().slice(0, 7).replace('-', '');
  const all = new Set(await repo.seenPeriods());
  for (let i = 0, p = now; i < MONTHS_BACK; i += 1, p = periods.previous(p)) all.add(p);
  return { now, all: [...all].sort().reverse() };
}

async function overview(query) {
  const { now, all } = await monthChoices();
  const known = (await repo.seenPeriods()).sort();
  const period = readMonth(query.month, known[known.length - 1] || now);
  const [classes, seen, taken, had, posts, fromIppis] = await Promise.all([repo.classes(), repo.seen(period), repo.months(period), repo.seenForLedger(period), repo.forLedger(period), repo.fromIppis(period)]);
  // what is for the ledger, and how much of it from each of payroll's tables: of a month taken in what it posts or posted, before that what payroll has
  const amounts = (rows) => { const of = (s) => total(rows.filter((r) => r.source === s).map((r) => r.amount)); return { total: total(rows.map((r) => r.amount)), navy: of('navy'), ippis: of('ippis') }; };
  const box = (c) => {
    const s = seen.find((x) => x.class_code === c.code);
    const own = taken.filter((x) => x.class_code === c.code);
    if (!own.length) {
      const lines = s && s.navy_lines !== null ? s.navy_lines + (s.ippis_lines || 0) : null;
      return {
        state: s ? s.state : 'not-looked', reason: s ? s.reason : '', id: null, lines, publishedAt: s ? s.published_at : null, noIppis: !!s && s.state === 'ready' && !s.ippis_lines && fromIppis.has(c.code), old: null,
        ...(s && s.has_codes ? amounts(had.filter((x) => x.class_code === c.code && (x.goes_to === 'contribution' || loans.ready))) : { total: null, navy: null, ippis: null }),
      };
    }
    const [m] = own;
    const of = (x) => posts.filter((r) => r.month_id === x.id);
    return {
      state: m.status, reason: '', id: m.id, lines: own.reduce((n, x) => n + x.line_count, 0), publishedAt: m.published_at, noIppis: !!m.no_ippis, ...amounts(own.flatMap(of)),
      payrollNow: (own.find((x) => x.payroll_state !== 'same') || m).payroll_state, reversalAsked: own.some((x) => x.reversal_by),
      old: m.source ? own.map((x) => ({ id: x.id, name: SOURCES[x.source], total: amounts(of(x)).total })) : null,
    };
  };
  const rows = classes.map((c) => ({ classCode: c.code, className: c.name, ...box(c) }));
  const count = (...states) => rows.filter((c) => states.includes(c.state)).length;
  const times = seen.map((s) => s.seen_at).sort((a, b) => b - a);
  return {
    period, label: periods.label(period), months: [...new Set([...all, period])].sort().reverse().map((p) => ({ code: p, label: periods.label(p) })), rows,
    counts: { ready: count('ready'), checking: count('checking'), waiting: count('waiting'), posted: count('posted'), changed: rows.filter((c) => c.payrollNow && c.payrollNow !== 'same').length },
    lookedAt: times[0] || null, isSetUp: payroll.isSetUp(),
  };
}

// ---- one month ----

async function find(rawId, conn = null) {
  const id = toId(rawId);
  const m = id ? await repo.month(id, conn) : null;
  if (!m) throw notFound(NOT_THERE);
  return m;
}

/** Counts and sums of the lines, by what they are: { posted, toPost, <state>: { lines, amount } }. */
function sums(rows) {
  const parts = {};
  for (const r of rows) {
    const key = r.state === 'matched' ? (r.posted ? 'posted' : 'toPost') : r.state;
    (parts[key] = parts[key] || []).push(r);
  }
  const of = (keys) => { const own = keys.flatMap((k) => parts[k] || []); return { lines: own.reduce((n, r) => n + r.line_count, 0), amount: total(own.map((r) => r.amount)) }; };
  return {
    posted: of(['posted']), toPost: of(['toPost']), unmatched: of(['no-member']), unknown: of(['no-code']), held: of(HELD), leftOut: of(['no-member', 'no-code', ...HELD]), loans: of(['loan']), notOurs: of(['not-ours']),
    all: of(Object.keys(parts)),
  };
}

/** What was found in each of payroll's tables, and how much of it is posted or to be posted: { navy, ippis: { lines, total, ledger } }. */
function tablesOf(rows) {
  const of = (source) => { const own = rows.filter((r) => r.source === source); return { lines: own.reduce((n, r) => n + r.line_count, 0), total: total(own.map((r) => r.amount)), ledger: total(own.filter((r) => r.state === 'matched').map((r) => r.amount)) }; };
  return { navy: of('navy'), ippis: of('ippis') };
}

/** What each fund will be posted: its trustee line, its members, and the month it goes in. */
async function plan(m, supplement = 0, conn = null) {
  const funds = await repo.toPost(m.id, conn);
  return funds.map((f) => ({
    fundId: f.fund_id, code: f.fund_code, fund: f.fund_name, members: f.members, lines: f.line_count, amount: f.amount, navy: total([f.amount, negative(f.ippis)]), ippis: f.ippis, open: f.open, openLabel: f.open ? periods.label(f.open) : null,
    otherMonth: !!f.open && f.open !== m.period,
    problem: !f.open ? `${f.fund_name} has no open month.` : !f.trustee_account_id ? `${f.fund_name} has no NHQ trustee account on Fund Type.` : null,
    ...(f.open ? wording({ className: m.class_name, period: m.period, open: f.open, supplement }) : {}),
  }));
}

/**
 * What is worth knowing of each fund's contributions in the month: [{ fundId, fund, how, year, collects, twice, notes, arrears }]. For a fund of once a
 * year that is who has been collected from already, above all (contributions.rules.js, Y4).
 */
async function collections(m, funds, late) {
  if (m.status === 'reversed') return [];
  const posted = m.status === 'posted';
  const all = await Promise.all(funds.map(async (f) => {
    const own = late.filter((r) => r.fund_id === f.id);
    const c = await contributions.ofPosting(f.id, { period: m.period, classCode: m.class_code, ...await repo.forContributions(m.id, f.id) }, { posted });
    return c && { fundId: f.id, fund: f.name, ...c, arrears: own.length ? { members: own.reduce((n, r) => n + r.members, 0), amount: total(own.map((r) => r.amount)) } : null };
  }));
  return all.filter(Boolean);
}

const OVER_SHOWN = 100;
/** What is deducted for loans above what the member owes, in each fund still to be posted: [{ fundId, fund, members, amount, rows }]. It is posted all the same. */
async function aboveOwed(m, funds) {
  const all = await Promise.all(funds.map(async (f) => {
    const items = await repo.loanItems(m.id, f.fundId);
    const over = await loans.aboveOwed(f.fundId, items.map((i) => ({ memberId: i.member_id, amount: i.amount })));
    const who = new Map(items.map((i) => [i.member_id, i]));
    return over.length && {
      fundId: f.fundId, fund: f.fund, members: over.length, amount: total(over.map((r) => r.over)),
      rows: over.slice(0, OVER_SHOWN).map((r) => ({ serviceNumber: who.get(r.memberId).service_number, name: who.get(r.memberId).full_name, amount: r.amount, owed: r.owed, over: r.over })),
    };
  }));
  return all.filter(Boolean);
}

async function get(rawId, user) {
  const m = await find(rawId);
  const [rows, postings, supplements, differences, others, late, own] = await Promise.all([standing(m.id), repo.postings(m.id), repo.supplements(m.id), repo.differenceCounts(m.id), repo.fundsOf(m.id), repo.arrearsOf(m.id), repo.navyForIppis(m.id)]);
  const waiting = supplements.find((s) => s.status === 'waiting') || null;
  const s = sums(rows);
  const next = waiting ? waiting.number : Math.max(0, ...supplements.map((x) => x.number)) + 1;
  const planned = ['checking', 'waiting'].includes(m.status) ? plan(m) : m.status === 'posted' && !m.source && s.toPost.lines ? plan(m, next) : [];
  const [collected, posting] = await Promise.all([collections(m, others, late), planned]);
  const over = await aboveOwed(m, posting);
  const accounts = await repo.accountsOf([...new Set(posting.map((p) => p.fundId))]);
  // read from the books: what was posted before 31/12/2026 went to the fund's bank account
  const debited = await ledger.debitedBy(postings.map((p) => p.entry_id));
  const trusteeOf = (fundId) => { const a = accounts.get(fundId); return a && a.trustee_code ? { code: a.trustee_code, name: a.trustee_name } : null; };
  const problem = (posting.find((p) => p.problem) || {}).problem || null;
  const same = m.payroll_state === 'same';
  const open = m.status === 'checking' || m.status === 'waiting';
  return {
    id: m.id, version: m.version, status: m.status, label: labelOf(m), old: m.source ? SOURCES[m.source] : null, classCode: m.class_code, className: m.class_name, period: m.period, month: periods.label(m.period),
    readFrom: m.read_from, packageId: m.package_id, runId: m.run_id, publishedAt: m.published_at,
    lines: m.line_count, total: plain(m.line_total), sums: s, tables: tablesOf(rows), noIppis: !!m.no_ippis, navyForIppis: { lines: own.line_count, amount: plain(own.amount) }, addedBy: person(m, 'added_user'), addedAt: m.added_at,
    net: { ours: plain(m.net_total), published: plain(m.published_net), same: m.net_total === null || m.published_net === null ? null : plain(m.net_total) === plain(m.published_net) },
    staff: { ours: m.staff_count, published: m.published_staff, same: m.staff_count === null || m.published_staff === null ? null : m.staff_count === m.published_staff },
    outside: m.ippis_lines ? { total: m.outside_total, gap: m.gap === null ? null : plain(m.gap) } : null,
    takenBy: person(m, 'taken_user'), takenAt: m.taken_at, sentBy: person(m, 'sent_user'), sentAt: m.sent_at, approvedBy: person(m, 'approved_user'), approvedAt: m.approved_at,
    rejectedBy: person(m, 'rejected_user'), rejectedAt: m.rejected_at, rejectReason: m.reject_reason,
    payrollNow: { state: m.payroll_state, since: m.payroll_state_at, comparedAt: m.compared_at, problem: m.compare_problem, differences },
    reversal: m.reversal_by ? { by: person(m, 'reversal_user'), at: m.reversal_at, reason: m.reversal_reason, own: m.reversal_by === user.id, approvedBy: person(m, 'reversed_user'), approvedAt: m.reversed_at } : null,
    reversalRefused: m.reversal_refused ? { by: person(m, 'refused_user'), reason: m.reversal_refused } : null,
    posting: posting.map((p) => ({ ...p, into: trusteeOf(p.fundId) })), problem, opens: Object.fromEntries(posting.map((p) => [p.fundId, p.open])),
    collections: collected, twice: Object.fromEntries(collected.filter((c) => c.twice.members).map((c) => [c.fundId, c.twice.members])),
    aboveOwed: over, over: Object.fromEntries(over.map((f) => [f.fundId, f.amount])),
    postings: postings.map((p) => ({
      id: p.id, fundId: p.fund_id, fund: p.fund_name, documentId: p.document_id, number: p.number, date: p.document_date, month: periods.label(p.period), narration: p.narration, members: p.member_count, amount: p.amount, navy: total([p.amount, negative(p.ippis)]), ippis: p.ippis, supplement: p.supplement, into: debited.get(p.entry_id) || null,
      reversal: p.reversal_number ? { id: p.reversal_document_id, number: p.reversal_number } : null,
    })),
    supplements: supplements.map((x) => ({ id: x.id, number: x.number, status: x.status, sentBy: person(x, 'sent_user'), sentAt: x.sent_at, decidedBy: person(x, 'decided_user'), decidedAt: x.decided_at, reason: x.reason, own: mayNotApproveSupplement(m, x, user.id) })),
    funds: others,
    own: mayNotApprove(m, user.id), ownText: OWN_TEXT, addedText: ADDED_TEXT,
    can: {
      match: m.status === 'checking' || (m.status === 'posted' && !m.source && !waiting && !m.reversal_by), discard: m.status === 'checking', outside: m.status === 'checking' && m.ippis_lines > 0,
      send: m.status === 'checking' && same && !problem, decide: m.status === 'waiting',
      newLines: m.status === 'posted' && !m.source && m.payroll_state === 'changed' && differences.ours > 0 && !differences.posted && !waiting && !m.reversal_by,
      sendSupplement: m.status === 'posted' && !m.source && same && !waiting && !m.reversal_by && s.toPost.lines > 0 && !problem, decideSupplement: !!waiting,
      reverse: m.status === 'posted' && !m.reversal_by && !waiting, decideReversal: m.status === 'posted' && !!m.reversal_by, compare: open || m.status === 'posted',
    },
  };
}

/** The payroll month a posted document came from, or that it reverses. */
async function ofDocument(rawId) {
  const id = toId(rawId);
  const m = id ? await repo.monthOfDocument(id) : null;
  if (!m) throw notFound('That document is not from payroll.');
  return { id: m.id, label: labelOf(m) };
}

// ---- its lists ----

const LISTS = Object.freeze({ matched: ['matched'], unmatched: ['no-member'], 'left-out': HELD, all: ['matched', 'no-member', 'no-code', ...HELD] });

const lineShape = (l) => ({
  id: l.id, number: l.payroll_number, name: l.full_name || l.payroll_name || null, memberId: l.member_id, serviceNumber: l.service_number || null, former: !!l.former,
  code: l.code, description: l.description, amount: plain(l.amount), state: l.state, fund: l.fund_name, goesTo: l.goes_to, posted: !!l.posting_id, from: l.source, fromLabel: FROM[l.source],
  why: why(l.state, l.source), repeats: l.repeats_id ? { number: l.other_number, className: l.other_class, sameMonth: l.other_month === l.month_id } : null,
});

/** list: matched, unmatched or left-out (or all, for a file); from: navy or ippis, for the lines of one of payroll's tables. */
async function lines(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const list = LISTS[query.list] ? query.list : 'matched';
  const state = list === 'left-out' && HELD.includes(query.state) ? query.state : '';
  const f = { states: state ? [state] : LISTS[list], source: SOURCES[query.from] ? query.from : null, fundId: toId(query.fund), q: searchText(query.q) };
  const p = paging(await repo.countLines(m.id, f), query.page, pageSize);
  return { ...p, rows: (await repo.lines(m.id, f, { limit: p.pageSize, offset: p.offset })).map(lineShape), month: m };
}

/** Each pay code of the month, once: its lines and their sum, where it comes from, how many of them are the navy's own because IPPIS has none (navyLines), and where it goes. `unmatched=1`: those nobody has matched. */
async function codes(rawId, query) {
  const m = await find(rawId);
  const rows = await repo.monthCodes(m.id, { unmatched: query.unmatched === '1' });
  return { month: m, rows: rows.map((c) => ({ id: c.id, code: c.code, description: c.description, lines: c.line_count, amount: plain(c.amount), from: c.source, fromLabel: FROM[c.source], navyLines: c.navy_lines, byIppis: c.by_ippis === null ? null : c.by_ippis === 1, active: c.active === null ? null : c.active === 1, goesTo: c.goes_to || null, fund: c.fund_name })) };
}

const AGAINST = { twice: 'twice', short: 'short', over: 'over', missing: 'missing', counted: 'counted', alone: 'alone', arrears: 'arrears' };

/** Who gives less, more or nothing, in one fund: contributions' own reckoning, with this month counted. */
async function against(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const funds = await repo.fundsOf(m.id);
  const fund = funds.find((f) => f.id === toId(query.fund)) || funds[0];
  const none = { ...paging(0, 1, pageSize), rows: [], meta: { counts: { short: 0, over: 0, missing: 0 }, funds, fundId: null, waits: false, hasAmounts: false }, month: m };
  if (!fund || m.status === 'reversed') return none;
  // lines the class still has to bring: IPPIS lines that had not come, or the other month of before the two were one
  const waits = m.source ? ((await outstanding({ period: m.period })).get(m.period) || new Set()).has(m.class_code) : !!m.no_ippis;
  const r = await contributions.ofTake(fund.id, { period: m.period, classCode: m.class_code, waits, ...await repo.forContributions(m.id, fund.id) }, { state: AGAINST[query.state] || 'different', q: query.q, page: query.page, pageSize });
  return r ? { ...r, meta: { ...r.meta, funds, fundId: fund.id }, month: m, fund } : none;
}

/** The credits a fund is about to be posted, or was: ?posting= names one that was. */
async function credits(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const posting = toId(query.posting) ? (await repo.postings(m.id)).find((p) => p.id === toId(query.posting)) : null;
  if (toId(query.posting) && !posting) throw notFound('That posting is not of this month.');
  const f = posting ? { fund_id: posting.fund_id, members: posting.member_count } : (await repo.toPost(m.id)).find((x) => x.fund_id === toId(query.fund));
  const p = paging(f ? f.members : 0, query.page, pageSize);
  const rows = f ? await repo.credits(m.id, f.fund_id, { limit: p.pageSize, offset: p.offset, postingId: posting ? posting.id : null }) : [];
  return { ...p, rows: rows.map((r) => ({ memberId: r.member_id, serviceNumber: r.service_number, name: r.full_name, kind: r.goes_to, amount: r.amount, arrears: r.arrears })) };
}

async function differences(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const c = await repo.differenceCounts(m.id);
  const ours = query.others !== '1';
  const p = paging(ours ? c.ours : c.others, query.page, pageSize);
  return {
    ...p, month: m,
    rows: (await repo.differences(m.id, { ours }, { limit: p.pageSize, offset: p.offset })).map((d) => ({ id: d.id, number: d.payroll_number, name: d.full_name, code: d.code, description: d.description, was: plain(d.was), wasFrom: FROM[d.was_source] || null, now: plain(d.is_now), nowFrom: FROM[d.now_source] || null, posted: !!d.posted })),
  };
}

module.exports = { NOT_THERE, labelOf, plain, negative, sums, plan, find, overview, get, ofDocument, lines, codes, against, credits, differences };
