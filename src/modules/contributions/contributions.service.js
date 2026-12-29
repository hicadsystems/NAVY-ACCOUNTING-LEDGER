'use strict';

/*
 * Contributions: the amount each rank gives a fund from a month on, what each member was due for a month against what
 * payroll brought, and the differences. Nothing here posts (contributions.credits.js gives the payroll link its
 * lines). The rules are in contributions.rules.js.
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readMonth, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const periodsRepo = require('../periods/periods.repo');
const receipts = require('./contributions.receipts.repo');
const { outstanding } = require('../payroll/payroll.outstanding');
const repo = require('./contributions.repo');

const STATES = ['matched', 'short', 'over', 'missing', 'not-taken'];
const OWN_TEXT = 'You entered these amounts, so another person must approve them.';

/** The session's fund, when it takes contributions. */
const taking = async (fund) => (await repo.funds()).find((f) => f.id === fund.id) || null;
const takesAny = async (fund) => !!(await taking(fund));
/** The same with who is due in it; refused when it takes none. */
async function contributing(fund) {
  const f = await taking(fund);
  if (f) return f;
  throw conflict(`${fund.name} takes no contributions. Choose another fund in the top bar.`, 'NO_CONTRIBUTIONS');
}

// ---- the amounts by rank ----

/** Where a set stands: approved ones are past, in force or to come, by the fund's open month. */
function standing(s, current, open) {
  if (s.status !== 'approved') return s.status;
  if (current && s.id === current.id) return 'in-force';
  return s.from_period > open ? 'to-come' : 'past';
}

async function rates(fund, user) {
  const { who } = await contributing(fund);
  const sets = await repo.sets(fund.id);
  const current = await repo.setFor(fund.id, fund.period);
  const amounts = await repo.amounts(sets.map((s) => s.id));
  const ranks = await repo.ranks();
  const shape = (s) => ({
    id: s.id, from: s.from_period, fromLabel: periods.label(s.from_period), state: standing(s, current, fund.period), enteredBy: person(s, 'entered'), enteredAt: s.entered_at,
    decidedBy: person(s, 'decided'), decidedAt: s.decided_at, reason: s.reason, own: s.entered_by === user.id,
    amounts: amounts.filter((a) => a.set_id === s.id).map((a) => ({ rankId: a.rank_id, rank: a.rank_name, code: a.rank_code, amount: a.amount }))
      .concat(ranks.filter((r) => r.amount_optional && !amounts.some((a) => a.set_id === s.id && a.rank_id === r.id)).map((r) => ({ rankId: r.id, rank: r.name, code: r.code, amount: null }))), // none is due
  });
  const list = sets.map(shape);
  return {
    who, period: fund.period, inForce: list.find((s) => s.state === 'in-force') || null, waiting: list.find((s) => s.state === 'waiting') || null, sets: list,
    ranks: ranks.map((r) => ({ id: r.id, name: r.name, code: r.code, optional: !!r.amount_optional })),
  };
}

/** body: { from, amounts: [{ rankId, amount }] }: every active rank, above zero, from a month that is not closed. Contract and Retired may be blank. */
async function enterRates(fund, body, actor) {
  await contributing(fund);
  const from = readMonth(body && body.from, '', 'from');
  if (!from) throw validationError('Choose the month the amounts take effect from.', { from: 'Choose the month.' });
  if (periods.compare(from, fund.period) < 0) throw validationError('The month cannot be one already closed.', { from: `${periods.label(fund.period)} or later.` });
  const ranks = await repo.ranks();
  const sent = new Map((Array.isArray(body.amounts) ? body.amounts : []).filter(Boolean).map((a) => [toId(a.rankId), a.amount]));
  const errors = {};
  const blank = (r) => !!r.amount_optional && String(sent.get(r.id) ?? '').trim() === '';
  const rows = ranks.filter((r) => !blank(r)).map((r) => {
    let kobo = 0n;
    try { kobo = money.parse(sent.get(r.id)); } catch (_) { kobo = 0n; }
    if (kobo <= 0n) errors[`amounts.${r.id}`] = 'Give an amount above zero, like 1,500.00.';
    return { rankId: r.id, amount: money.toDecimal(kobo), code: r.code };
  });
  if (!ranks.length) throw validationError('The Rank table is empty.');
  if (!rows.length) throw validationError('Give at least one amount.');
  if (Object.keys(errors).length) throw validationError('Every rank needs an amount above zero, with two decimals at most.', errors);
  try {
    return await ledger.transaction(async (tx) => {
      const sets = await repo.sets(fund.id, tx.connection);
      if (sets.some((s) => s.approved_period === from)) throw conflict(`Amounts from ${periods.label(from)} are already approved, and are never changed. Choose a later month.`, 'MONTH_HAS_AMOUNTS');
      const id = await repo.insertSet({ fundId: fund.id, from, by: actor.userId }, rows, tx.connection);
      await audit.record(tx, actor, {
        action: 'INSERT', table: 'contribution_rate_sets', recordId: `${fund.code} ${from}`,
        changes: [{ field: 'amounts', from: null, to: rows.map((r) => `${r.code} ${r.amount}`).join('; ') }, { field: 'status', from: null, to: 'waiting' }],
      });
      return { id };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('New amounts are already waiting for approval. Approve or reject them first.', 'STATUS_CHANGED');
    throw err;
  }
}

async function takeWaiting(tx, fund, rawId) {
  const id = toId(rawId);
  const s = id ? await repo.lockSet(fund.id, id, tx.connection) : null;
  if (!s) throw notFound('Those amounts are not in this fund.');
  if (s.status !== 'waiting') throw conflict(`These amounts are already ${s.status}.`, 'STATUS_CHANGED');
  return s;
}

async function approveRates(fund, rawId, actor) {
  try {
    return await ledger.transaction(async (tx) => {
      const s = await takeWaiting(tx, fund, rawId);
      if (s.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
      // a month closed since they were entered keeps the amounts it had
      const open = await ledger.openPeriod(fund.id, tx.connection);
      if (!open || s.from_period < open) throw conflict(`${periods.label(s.from_period)} is closed now. Reject these and enter them from a later month.`, 'PERIOD_NOT_OPEN');
      await ledger.holdOpenPeriod(tx, fund.id, open);
      await repo.approveSet(s.id, actor.userId, tx.connection);
      await audit.record(tx, actor, { action: 'UPDATE', table: 'contribution_rate_sets', recordId: `${fund.code} ${s.from_period}`, changes: [{ field: 'status', from: 'waiting', to: 'approved' }] });
      return { id: s.id };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('Amounts from that month are already approved.', 'MONTH_HAS_AMOUNTS');
    throw err;
  }
}

async function rejectRates(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const s = await takeWaiting(tx, fund, rawId);
    await repo.rejectSet(s.id, actor.userId, reason, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'contribution_rate_sets', recordId: `${fund.code} ${s.from_period}`, changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }] });
    return { id: s.id };
  });
}

// ---- a month ----

/** The batches of a fund whose posting still stands, of every month up to and with this one. */
async function standingBatches(fundId, upTo) {
  const all = await receipts.batches({ fundId, upTo });
  const keys = await ledger.standingKeys(all.map((b) => b.source_key));
  return all.filter((b) => keys.has(b.source_key));
}

/**
 * What a month of a fund (`f` is repo.funds()'s) is worked out from: its amounts, who is due, and the batches that still
 * stand. A class for which payroll has more to bring (`waiting`: payroll.outstanding.js) is not taken yet.
 */
async function monthOf(f, period, { batches = null, waiting = null } = {}) {
  const prior = periods.previous(period);
  const set = await repo.setFor(f.id, period);
  const all = (batches || await standingBatches(f.id, period)).filter((b) => b.period <= period);
  const more = waiting || await outstanding();
  const of = (p) => all.filter((b) => b.period === p);
  const codes = (p) => [...new Set(of(p).map((b) => b.class_code))].filter((c) => !(more.get(p) || new Set()).has(c));
  return {
    setId: set ? set.id : null, who: f.who, sent: all.map((b) => b.id), first: periods.firstDay(period), last: periods.lastDay(period),
    batches: of(period).map((b) => b.id), taken: codes(period), before: of(prior).map((b) => b.id), takenBefore: codes(prior),
  };
}

/** Why a row is among the discrepancies. */
const noteOf = (r) => ({
  missing: 'Nothing came from payroll', short: 'Less than the amount for the rank', over: 'More than the amount for the rank',
}[r.state] || (r.state === 'matched' && r.moved && r.moved !== '0.00' ? `Changed from last month by ${r.moved.startsWith('-') ? '' : '+'}${money.format(money.parse(r.moved), { symbol: false })}` : ''));

const rowShape = (r) => ({
  memberId: r.id, serviceNumber: r.service_number, name: r.full_name, rank: r.rank_name, rankCode: r.rank_code, expected: r.expected,
  received: r.state === 'not-taken' ? null : r.received, difference: r.difference, previous: r.previous, status: r.state, note: noteOf(r),
});

async function monthList(fund, query, state, pageSize = PAGE_SIZE) {
  const taker = await contributing(fund);
  const period = readMonth(query.month, fund.period);
  const month = await monthOf(taker, period);
  const f = { state, q: searchText(query.q) };
  // each of these works the month out for every member, so they are asked side by side: the rows of the page asked for,
  // before it is known that there is such a page, and a count only when some members are left out
  const some = f.state || f.q;
  const asked = paging(Number.MAX_SAFE_INTEGER, query.page, pageSize);
  const read = (at) => repo.monthRows(month, f, { limit: pageSize, offset: at });
  const [totals, without, counted, first] = await Promise.all([repo.monthTotals(month), repo.withoutAmount(month), some ? repo.countMonth(month, f) : null, read(asked.offset)]);
  const p = paging(some ? counted : totals.members, query.page, pageSize);
  const rows = p.offset === asked.offset ? first : await read(p.offset);
  return {
    ...p,
    rows: rows.map(rowShape),
    meta: {
      month: period, monthLabel: periods.label(period), months: (await periodsRepo.months(fund.id)).map((m) => ({ code: m.period, label: periods.label(m.period), open: m.status === 'open' })),
      hasAmounts: !!month.setId, who: taker.who, anySent: month.sent.length > 0, members: totals.members, taken: Number.parseInt(totals.taken, 10),
      counts: Object.fromEntries([['matched', totals.matched], ['short', totals.short], ['over', totals.over_], ['missing', totals.missing], ['different', totals.different]].map(([k, n]) => [k, Number.parseInt(n, 10)])),
      expected: totals.expected, expectedAll: totals.expected_all, received: totals.received, difference: totals.difference,
      withoutAmount: without.map((w) => ({ rank: w.rank_name, members: w.n })),
    },
  };
}

const monthly = (fund, query, pageSize) => monthList(fund, query, STATES.includes(query.status) ? query.status : '', pageSize);
const discrepancies = (fund, query, pageSize) => monthList(fund, query, 'different', pageSize);

/**
 * For the payroll link: how a class's month agrees in a fund, with what it is about to bring counted already.
 *   take   { period, classCode, source, pending: { sql, params }, members: { sql, params } }   (contributions.repo.js, monthSql)
 * Answers a page of rows with meta { counts, hasAmounts, waits }, or null when the fund takes no contributions. `waits`: the
 * other payroll still has a month of this class to bring, so nobody is called missing or short yet unless something came.
 */
async function ofTake(fundId, { period, classCode, source, pending, members }, { state = '', q = '', page = 1, pageSize = PAGE_SIZE }) {
  const f = (await repo.funds()).find((x) => x.id === fundId);
  if (!f) return null;
  const waiting = await outstanding({ period, except: { period, classCode, source } });
  const waits = (waiting.get(period) || new Set()).has(classCode);
  const month = await monthOf(f, period, { waiting });
  Object.assign(month, { taken: waits ? month.taken : [...new Set([...month.taken, classCode])], pending, only: { classCode, ...members } });
  const filter = { state, q: searchText(q) };
  const [totals, total] = await Promise.all([repo.monthTotals(month), repo.countMonth(month, filter)]);
  const p = paging(total, page, pageSize);
  return {
    ...p, rows: (await repo.monthRows(month, filter, { limit: p.pageSize, offset: p.offset })).map(rowShape),
    meta: { counts: { short: Number.parseInt(totals.short, 10), over: Number.parseInt(totals.over_, 10), missing: Number.parseInt(totals.missing, 10) }, hasAmounts: !!month.setId, waits },
  };
}

/** One member's record: every fund that takes contributions, month by month, the newest first. `m` is members.repo's. */
async function ofMember(m) {
  const out = [];
  const accounts = await ledger.accountsOfMembers(m.ids);
  for (const f of await repo.funds()) {
    const own = accounts.filter((a) => a.fund_id === f.id && a.type === 'contribution');
    const held = await ledger.balances(f.id, own.map((a) => a.id));
    const rows = [];
    const months = await periodsRepo.months(f.id);
    const waiting = await outstanding();
    const batches = await standingBatches(f.id, months.reduce((last, p) => (p.period > last ? p.period : last), f.open || ''));
    for (const p of months) {
      const r = await repo.memberMonth(await monthOf(f, p.period, { batches, waiting }), m.id);
      if (r) rows.push({ month: p.period, monthLabel: periods.label(p.period), ...rowShape(r) });
    }
    const now = f.open ? await monthOf(f, f.open, { batches, waiting }) : null;
    // in a fund of those payroll sends, whoever was never sent is due nothing
    const isDue = !!now && (f.who !== 'sent' || await receipts.sentIn(now.sent, m.id));
    out.push({
      fundId: f.id, fund: f.name, month: f.open, monthLabel: f.open ? periods.label(f.open) : '',
      // an account the fund owes has a credit balance
      toDate: money.toDecimal(own.reduce((t, a) => money.subtract(t, money.parse(held.get(a.id) || '0.00')), 0n)),
      who: f.who, isDue, amount: isDue ? await repo.amountFor(now.setId, m.rank_id) : null, months: rows,
    });
  }
  return out;
}

module.exports = { takesAny, rates, enterRates, approveRates, rejectRates, monthly, discrepancies, ofTake, ofMember, STATES };
