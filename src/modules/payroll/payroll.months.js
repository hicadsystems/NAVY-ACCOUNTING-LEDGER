'use strict';

/*
 * A payroll month as people see it: the grid of classes by source, one month with its totals, its lists of lines, and
 * what it will post or posted. Nothing here changes anything.
 */
const clock = require('../../shared/clock');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { notFound } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readMonth } = require('../../shared/request');
const { SOURCES, total } = require('../payroll-source/payroll.rules');
const payroll = require('../payroll-source/payroll.months');
const contributions = require('../contributions/contributions.service');
const repo = require('./payroll.repo');
const { standing } = require('./payroll.match.repo');
const { OWN_TEXT, WHY, HELD, mayNotApprove, wording } = require('./payroll.choices');

const NOT_THERE = 'That payroll month is not there. It may have been discarded.';
const labelOf = (m) => `${SOURCES[m.source]}, ${m.class_name}, ${periods.label(m.period)}`;
// DECIMAL(,4) as people read it: two decimals unless there are more
const plain = (v) => (v === null || v === undefined ? null : total([v]));

// ---- the grid ----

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
  const [classes, seen, taken] = await Promise.all([repo.classes(), repo.seen(period), repo.months(period)]);
  const cell = (code, source) => {
    const s = seen.find((x) => x.class_code === code && x.source === source);
    const m = taken.find((x) => x.class_code === code && x.source === source);
    const has = s ? { lines: s.line_count, total: plain(s.line_total), publishedAt: s.published_at } : { lines: null, total: null, publishedAt: null };
    if (!m) return { source, state: s ? s.state : 'not-looked', reason: s ? s.reason : 'Payroll has not been looked at for this month.', id: null, ...has };
    return { source, state: m.status, reason: '', id: m.id, lines: m.line_count, total: plain(m.line_total), publishedAt: m.published_at, payrollNow: m.payroll_state, reversalAsked: !!m.reversal_by };
  };
  const rows = classes.map((c) => ({ classCode: c.code, className: c.name, cells: Object.keys(SOURCES).map((s) => cell(c.code, s)) }));
  const cells = rows.flatMap((r) => r.cells);
  const count = (...states) => cells.filter((c) => states.includes(c.state)).length;
  const times = seen.map((s) => s.seen_at).sort((a, b) => b - a);
  return {
    period, label: periods.label(period), months: [...new Set([...all, period])].sort().reverse().map((p) => ({ code: p, label: periods.label(p) })), sources: SOURCES, rows,
    counts: { ready: count('ready'), checking: count('checking'), waiting: count('waiting'), posted: count('posted'), changed: cells.filter((c) => c.payrollNow && c.payrollNow !== 'same').length },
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
  const out = {};
  const parts = {};
  for (const r of rows) {
    const key = r.state === 'matched' ? (r.posted ? 'posted' : 'toPost') : r.state;
    (parts[key] = parts[key] || []).push(r.amount);
    out[key] = { lines: (out[key] ? out[key].lines : 0) + r.line_count };
  }
  const of = (keys) => ({ lines: keys.reduce((n, k) => n + (out[k] ? out[k].lines : 0), 0), amount: total(keys.flatMap((k) => parts[k] || [])) });
  return { posted: of(['posted']), toPost: of(['toPost']), unmatched: of(['no-member']), unknown: of(['no-code']), held: of(HELD), leftOut: of(['no-member', 'no-code', ...HELD]), loans: of(['loan']), notOurs: of(['not-ours']), all: of(Object.keys(parts)) };
}

/** What each fund will be posted: its bank line, its members, and the month it goes in. */
async function plan(m, supplement = 0, conn = null) {
  const funds = await repo.toPost(m.id, conn);
  return funds.map((f) => ({
    fundId: f.fund_id, code: f.fund_code, fund: f.fund_name, members: f.members, lines: f.line_count, amount: f.amount, open: f.open, openLabel: f.open ? periods.label(f.open) : null,
    otherMonth: !!f.open && f.open !== m.period,
    problem: !f.open ? `${f.fund_name} has no open month.` : !f.bank_account_id ? `${f.fund_name} has no bank account on Fund Type.` : null,
    ...(f.open ? wording({ source: m.source, className: m.class_name, period: m.period, open: f.open, supplement }) : {}),
  }));
}

async function get(rawId, user) {
  const m = await find(rawId);
  const [rows, postings, supplements, differences, others] = await Promise.all([standing(m.id), repo.postings(m.id), repo.supplements(m.id), repo.differenceCounts(m.id), repo.fundsOf(m.id)]);
  const waiting = supplements.find((s) => s.status === 'waiting') || null;
  const s = sums(rows);
  const next = waiting ? waiting.number : Math.max(0, ...supplements.map((x) => x.number)) + 1;
  const posting = ['checking', 'waiting'].includes(m.status) ? await plan(m) : m.status === 'posted' && s.toPost.lines ? await plan(m, next) : [];
  const banks = await repo.accountsOf([...new Set([...posting.map((p) => p.fundId), ...postings.map((p) => p.fund_id)])]);
  const bankOf = (fundId) => { const b = banks.get(fundId); return b && b.bank_code ? { code: b.bank_code, name: b.bank_name } : null; };
  const problem = (posting.find((p) => p.problem) || {}).problem || null;
  const same = m.payroll_state === 'same';
  const open = m.status === 'checking' || m.status === 'waiting';
  return {
    id: m.id, version: m.version, status: m.status, label: labelOf(m), source: m.source, sourceLabel: SOURCES[m.source], classCode: m.class_code, className: m.class_name, period: m.period, month: periods.label(m.period),
    from: m.read_from, packageId: m.package_id, runId: m.run_id, publishedAt: m.published_at,
    lines: m.line_count, total: plain(m.line_total), sums: s,
    net: { ours: plain(m.net_total), published: plain(m.published_net), same: m.net_total === null || m.published_net === null ? null : plain(m.net_total) === plain(m.published_net) },
    staff: { ours: m.staff_count, published: m.published_staff, same: m.staff_count === null || m.published_staff === null ? null : m.staff_count === m.published_staff },
    outside: m.source === 'ippis' ? { total: m.outside_total, gap: m.gap === null ? null : plain(m.gap) } : null,
    takenBy: person(m, 'taken_user'), takenAt: m.taken_at, sentBy: person(m, 'sent_user'), sentAt: m.sent_at, approvedBy: person(m, 'approved_user'), approvedAt: m.approved_at,
    rejectedBy: person(m, 'rejected_user'), rejectedAt: m.rejected_at, rejectReason: m.reject_reason,
    payrollNow: { state: m.payroll_state, since: m.payroll_state_at, comparedAt: m.compared_at, problem: m.compare_problem, differences },
    reversal: m.reversal_by ? { by: person(m, 'reversal_user'), at: m.reversal_at, reason: m.reversal_reason, own: m.reversal_by === user.id, approvedBy: person(m, 'reversed_user'), approvedAt: m.reversed_at } : null,
    reversalRefused: m.reversal_refused ? { by: person(m, 'refused_user'), reason: m.reversal_refused } : null,
    posting: posting.map((p) => ({ ...p, bank: bankOf(p.fundId) })), problem, opens: Object.fromEntries(posting.map((p) => [p.fundId, p.open])),
    postings: postings.map((p) => ({
      id: p.id, fundId: p.fund_id, fund: p.fund_name, documentId: p.document_id, number: p.number, date: p.document_date, month: periods.label(p.period), narration: p.narration, members: p.member_count, amount: p.amount, supplement: p.supplement, bank: bankOf(p.fund_id),
      reversal: p.reversal_number ? { id: p.reversal_document_id, number: p.reversal_number } : null,
    })),
    supplements: supplements.map((x) => ({ id: x.id, number: x.number, status: x.status, sentBy: person(x, 'sent_user'), sentAt: x.sent_at, decidedBy: person(x, 'decided_user'), decidedAt: x.decided_at, reason: x.reason, own: x.sent_by === user.id })),
    funds: others,
    own: mayNotApprove(m, user.id), ownText: OWN_TEXT,
    can: {
      match: m.status === 'checking' || (m.status === 'posted' && !waiting && !m.reversal_by), discard: m.status === 'checking', outside: m.status === 'checking' && m.source === 'ippis',
      send: m.status === 'checking' && same && !problem && (m.source !== 'ippis' || m.outside_total !== null), decide: m.status === 'waiting',
      sendSupplement: m.status === 'posted' && same && !waiting && !m.reversal_by && s.toPost.lines > 0 && !problem, decideSupplement: !!waiting,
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
  code: l.code, description: l.description, amount: plain(l.amount), state: l.state, fund: l.fund_name, goesTo: l.goes_to, posted: !!l.posting_id,
  why: WHY[l.state] || '', repeats: l.repeats_id ? { number: l.other_number, className: l.other_class, sameMonth: l.other_month === l.month_id } : null,
});

/** list: matched, unmatched or left-out (or all, for a file). */
async function lines(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const list = LISTS[query.list] ? query.list : 'matched';
  const state = list === 'left-out' && HELD.includes(query.state) ? query.state : '';
  const f = { states: state ? [state] : LISTS[list], fundId: toId(query.fund), q: searchText(query.q) };
  const p = paging(await repo.countLines(m.id, f), query.page, pageSize);
  return { ...p, rows: (await repo.lines(m.id, f, { limit: p.pageSize, offset: p.offset })).map(lineShape), month: m };
}

/** Each pay code of the month: its lines and its sum, and where it goes. `unmatched=1`: those nobody has matched. */
async function codes(rawId, query) {
  const m = await find(rawId);
  const rows = await repo.monthCodes(m.id, { unmatched: query.unmatched === '1' });
  return { month: m, rows: rows.map((c) => ({ id: c.id, code: c.code, description: c.description, lines: c.line_count, amount: plain(c.amount), goesTo: c.goes_to || null, fund: c.fund_name })) };
}

const AGAINST = { short: 'short', over: 'over', missing: 'missing' };

/** Who gives less, more or nothing, in one fund: contributions' own reckoning, with this month counted. */
async function against(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const funds = await repo.fundsOf(m.id);
  const fund = funds.find((f) => f.id === toId(query.fund)) || funds[0];
  const none = { ...paging(0, 1, pageSize), rows: [], meta: { counts: { short: 0, over: 0, missing: 0 }, funds, fundId: null, waits: false, hasAmounts: false }, month: m };
  if (!fund || m.status === 'reversed') return none;
  const r = await contributions.ofTake(fund.id, { period: m.period, classCode: m.class_code, source: m.source, ...repo.forContributions(m.id, fund.id) }, { state: AGAINST[query.state] || 'different', q: query.q, page: query.page, pageSize });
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
  return { ...p, rows: rows.map((r) => ({ memberId: r.member_id, serviceNumber: r.service_number, name: r.full_name, kind: r.goes_to, amount: r.amount })) };
}

async function differences(rawId, query, pageSize = PAGE_SIZE) {
  const m = await find(rawId);
  const c = await repo.differenceCounts(m.id);
  const ours = query.others !== '1';
  const p = paging(ours ? c.ours : c.others, query.page, pageSize);
  return {
    ...p, month: m,
    rows: (await repo.differences(m.id, { ours }, { limit: p.pageSize, offset: p.offset })).map((d) => ({ id: d.id, number: d.payroll_number, name: d.full_name, code: d.code, description: d.description, was: plain(d.was), now: plain(d.is_now), posted: !!d.posted })),
  };
}

module.exports = { NOT_THERE, labelOf, plain, sums, plan, find, overview, get, ofDocument, lines, codes, against, credits, differences };
