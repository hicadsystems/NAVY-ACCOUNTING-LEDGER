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
const rules = require('./contributions.rules');
const years = require('./contributions.year');
const yearRepo = require('./contributions.year.repo');

const STATES = ['matched', 'short', 'over', 'missing', 'not-taken', 'twice', 'counted', 'alone', 'arrears'];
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
  const { who, said } = await contributing(fund);
  const sets = await repo.sets(fund.id);
  const current = await repo.setFor(fund.id, fund.period);
  const amounts = await repo.amounts(sets.map((s) => s.id));
  const ranks = await repo.ranks();
  const shape = (s) => ({
    id: s.id, from: s.from_period, fromLabel: periods.label(s.from_period), how: rules.howIn(said, s.from_period).yearly ? 'year' : 'month', state: standing(s, current, fund.period), enteredBy: person(s, 'entered'), enteredAt: s.entered_at,
    decidedBy: person(s, 'decided'), decidedAt: s.decided_at, reason: s.reason, own: s.entered_by === user.id,
    amounts: amounts.filter((a) => a.set_id === s.id).map((a) => ({ rankId: a.rank_id, rank: a.rank_name, code: a.rank_code, amount: a.amount }))
      .concat(ranks.filter((r) => r.amount_optional && !amounts.some((a) => a.set_id === s.id && a.rank_id === r.id)).map((r) => ({ rankId: r.id, rank: r.name, code: r.code, amount: null }))), // none is due
  });
  const list = sets.map(shape);
  return {
    who, how: rules.howIn(said, fund.period).yearly ? 'year' : 'month', period: fund.period, inForce: list.find((s) => s.state === 'in-force') || null, waiting: list.find((s) => s.state === 'waiting') || null, sets: list,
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
async function standingBatches(fundId, upTo, conn = null) {
  const all = await receipts.batches({ fundId, upTo }, conn);
  const keys = await ledger.standingKeys([...new Set(all.map((b) => b.source_key))], conn);
  return all.filter((b) => keys.has(b.source_key));
}
/** The last month whose batches a month is worked out from: its own, or the end of its year. */
const reach = (f, period) => (rules.howIn(f.said, period).yearly ? years.endOf(rules.yearOf(period)) : period);

/**
 * What a month of a fund (`f` is repo.funds()'s) is worked out from: its amounts, who is due, and the batches that still
 * stand. A class for which payroll has more to bring (`waiting`: payroll.outstanding.js) is not taken yet. Arrears are apart: they are
 * shown and count for nothing (contributions.rules.js, Y7).
 */
async function monthOf(f, period, { batches = null, waiting = null } = {}) {
  const prior = periods.previous(period);
  const set = await repo.setFor(f.id, period);
  const every = (batches || await standingBatches(f.id, period)).filter((b) => b.period <= period);
  const all = every.filter((b) => !b.arrears);
  const more = waiting || await outstanding();
  // a month is never compared with a year: the first month after one has none before it
  const of = (p) => (p === prior && rules.howIn(f.said, prior).yearly ? [] : all.filter((b) => b.period === p));
  const codes = (p) => [...new Set(of(p).map((b) => b.class_code))].filter((c) => !(more.get(p) || new Set()).has(c));
  return {
    setId: set ? set.id : null, who: f.who, sent: all.map((b) => b.id), first: periods.firstDay(period), last: periods.lastDay(period),
    batches: of(period).map((b) => b.id), late: every.filter((b) => b.arrears && b.period === period).map((b) => b.id), taken: codes(period), before: of(prior).map((b) => b.id), takenBefore: codes(prior),
  };
}

/** The same for a month of a fund collected once a year, with what is said of the year: { month, say }. pending and only: contributions.repo.js, monthSql. */
async function yearMonth(f, period, { batches = null, waiting = null, pending = null, only = null } = {}) {
  const all = batches || await standingBatches(f.id, reach(f, period));
  const year = rules.yearOf(period);
  const found = await years.find(f, year, { batches: all, pending });
  const here = [...found.collected.values()].some((m) => m.period === period);
  const [before, more, say] = await Promise.all([here ? years.findBefore(f, year, { batches: all }) : null, waiting || outstanding(), years.sayOf(f, period, { batches: all, found, late: !!(pending && pending.arrears) })]);
  return { month: await years.monthOf(f, period, { batches: all, waiting: more, found, before, pending, only }), say };
}

const signed = (v) => `${v.startsWith('-') ? '' : '+'}${money.format(money.parse(v), { symbol: false })}`;
const from = (r) => periods.label(r.again_from);

/** Why a row is among the discrepancies, and what is worth knowing of the others. */
function noteOf(r, yearly) {
  const again = r.again ? `Collected from in ${from(r)} too${r.within ? ', and no more than the amount in the year' : ''}` : '';
  const arrears = r.arrears && r.arrears !== '0.00' ? `Arrears of ${money.format(money.parse(r.arrears), { symbol: false })}, not counted` : '';
  const say = {
    missing: yearly ? 'Nothing came in the year' : 'Nothing came from payroll', short: 'Less than the amount for the rank', over: again ? '' : 'More than the amount for the rank',
    counted: r.at_ ? `Counts for the collection of ${periods.label(r.at_)}` : '', alone: r.at_ ? `Not due in the collection of ${periods.label(r.at_)}` : 'The class is not collected in this year',
  }[r.state] || (r.state === 'matched' && r.moved && r.moved !== '0.00' ? `Changed from ${yearly ? 'the collection before' : 'last month'} by ${signed(r.moved)}` : '');
  return [again, say, arrears].filter(Boolean).join('. ');
}

/** `came` is what came in the month, and `received` what is set against the amount: the same but for a fund of once a year, whose months add up. */
const rowShape = (r, yearly = false) => ({
  memberId: r.id, serviceNumber: r.service_number, name: r.full_name, rank: r.rank_name, rankCode: r.rank_code, expected: r.expected,
  received: r.state === 'not-taken' ? null : r.received, came: r.came, arrears: r.arrears, difference: r.difference, previous: r.previous, status: r.state, twice: !!r.again, note: noteOf(r, yearly),
});
const whole = (n) => Number.parseInt(n, 10);
/** Where the totals of a month (monthTotals) hold how many members a filter gives; of a state that is not here, and of a search, they are counted. */
const COUNTED = Object.freeze({ '': 'members', matched: 'matched', short: 'short', over: 'over_', missing: 'missing', different: 'different', twice: 'twice', alone: 'alone', counted: 'counted' });
/** How many at each state. What only a year has is counted for a fund of once a year, and the arrears where there are any. */
const countsOf = (t, yearly) => ({
  matched: whole(t.matched), short: whole(t.short), over: whole(t.over_), missing: whole(t.missing), different: whole(t.different),
  ...(yearly ? { twice: whole(t.twice), counted: whole(t.counted), alone: whole(t.alone) } : {}), ...(whole(t.arrears_members) ? { arrears: whole(t.arrears_members) } : {}),
});

/** Y4 as it is said: who of the month is collected from twice, and since when. `posted`: the month stands already, so a later one did not come "already". */
function againOf(month, totals, posted = false) {
  const n = whole(totals.twice);
  const again = totals.again_from.map((a) => ({ period: a.period, label: periods.label(a.period), members: a.members }));
  const within = whole(totals.within);
  return { members: n, within, months: again, text: rules.againText({ again, within, already: !posted || again.every((a) => a.period < month.period) }) };
}

/** The months of the fund's books, the newest first; and those of the year's collections, which may be of before the books began or not opened yet. */
function monthChoices(books, say) {
  const all = books.map((m) => ({ code: m.period, label: periods.label(m.period), open: m.status === 'open' }));
  const more = say ? say.months.filter((c) => !all.some((m) => m.code === c.period)).map((c) => ({ code: c.period, label: c.label, open: false })) : [];
  return more.length ? [...all, ...more].sort((a, b) => periods.compare(b.code, a.code)) : all;
}

async function monthList(fund, query, state, pageSize = PAGE_SIZE) {
  const taker = await contributing(fund);
  const period = readMonth(query.month, fund.period);
  const { yearly } = rules.howIn(taker.said, period);
  const { month, say } = yearly ? await yearMonth(taker, period) : { month: await monthOf(taker, period), say: null };
  const f = { state, q: searchText(query.q) };
  // each of these works the month out for every member, so they are asked side by side: the rows of the page asked for,
  // before it is known that there is such a page, and a count of its own only where the totals do not hold it (COUNTED)
  const asked = paging(Number.MAX_SAFE_INTEGER, query.page, pageSize);
  const read = (at) => repo.monthRows(month, f, { limit: pageSize, offset: at });
  const [totals, without, counted, first] = await Promise.all([repo.monthTotals(month), repo.withoutAmount(month), f.q || !COUNTED[f.state] ? repo.countMonth(month, f) : null, read(asked.offset)]);
  const p = paging(counted === null ? whole(totals[COUNTED[f.state]]) : counted, query.page, pageSize);
  const rows = p.offset === asked.offset ? first : await read(p.offset);
  return {
    ...p,
    rows: rows.map((r) => rowShape(r, yearly)),
    meta: {
      month: period, monthLabel: periods.label(period), months: monthChoices(await periodsRepo.months(fund.id), say),
      hasAmounts: !!month.setId, who: taker.who, how: yearly ? 'year' : 'month', anySent: month.sent.length > 0 || (yearly && month.year.length > 0), members: totals.members, taken: whole(totals.taken),
      counts: countsOf(totals, yearly), expected: totals.expected, expectedAll: totals.expected_all, received: totals.received, difference: totals.difference, came: totals.came, arrears: totals.arrears,
      withoutAmount: without.map((w) => ({ rank: w.rank_name, members: w.n })),
      year: say ? { ...say, before: month.beforeYear, twice: againOf(month, totals, true) } : null,
    },
  };
}

const monthly = (fund, query, pageSize) => monthList(fund, query, STATES.includes(query.status) ? query.status : '', pageSize);
const discrepancies = (fund, query, pageSize) => monthList(fund, query, 'different', pageSize);

/**
 * For the payroll link: how a class's month agrees in a fund, with what it is about to bring counted already.
 *   take   { period, classCode, waits, pending: { sql, params, arrears }, members: { sql, params } }   (contributions.repo.js, monthSql)
 * Answers a page of rows with meta { counts, hasAmounts, waits, how, year }, or null when the fund takes no contributions. `waits`: the class has more to
 * bring for this month (payroll.outstanding.js), so nobody is called missing or short yet unless something came.
 */
async function ofTake(fundId, { period, classCode, waits, pending, members }, { state = '', q = '', page = 1, pageSize = PAGE_SIZE }) {
  const f = (await repo.funds()).find((x) => x.id === fundId);
  if (!f) return null;
  const waiting = await outstanding({ period });
  const { yearly } = rules.howIn(f.said, period);
  const only = { classCode, ...members };
  let say = null;
  let month;
  if (yearly) {
    ({ month, say } = await yearMonth(f, period, { waiting, pending: { ...pending, classCode, period }, only }));
    if (!waits && month.classes.includes(classCode)) month.taken = [...new Set([...month.taken, classCode])];
  } else {
    month = await monthOf(f, period, { waiting });
    Object.assign(month, { taken: waits ? month.taken : [...new Set([...month.taken, classCode])], pending, only });
  }
  const filter = { state, q: searchText(q) };
  // side by side, as in monthList
  const asked = paging(Number.MAX_SAFE_INTEGER, page, pageSize);
  const read = (at) => repo.monthRows(month, filter, { limit: pageSize, offset: at });
  const [totals, counted, first] = await Promise.all([repo.monthTotals(month), filter.q || !COUNTED[state] ? repo.countMonth(month, filter) : null, read(asked.offset)]);
  const p = paging(counted === null ? whole(totals[COUNTED[state]]) : counted, page, pageSize);
  const { matched, different, ...counts } = countsOf(totals, yearly);
  return {
    ...p, rows: (p.offset === asked.offset ? first : await read(p.offset)).map((r) => rowShape(r, yearly)),
    meta: {
      counts, hasAmounts: !!month.setId, waits: !!waits, how: yearly ? 'year' : 'month',
      year: say ? { ...say, before: month.beforeYear, collects: month.classes.includes(classCode), twice: againOf(month, totals) } : null,
    },
  };
}

/** Whoever of a payroll month is collected from in another month of the year too (Y4): [{ period, members }]; [] in a fund of every month. */
async function collectedTwice(f, { period, classCode, pending }, batches, conn = null) {
  if (!rules.howIn(f.said, period).yearly) return [];
  const year = batches.filter((b) => !b.arrears && rules.yearOf(b.period) === rules.yearOf(period));
  const ids = (list) => list.map((b) => b.id);
  return yearRepo.again({ own: ids(year.filter((b) => b.period === period && b.class_code === classCode)), others: ids(year.filter((b) => b.period !== period)), pending }, conn);
}

/**
 * For whoever approves a payroll month: what is worth knowing of it in a fund, before anything is posted and after. `take`: as ofTake()'s.
 * { how, year, collects, twice: { members, within, months, text }, notes: [{ kind, text }] }, or null for a fund that takes no contributions.
 */
async function ofPosting(fundId, take, { posted = false } = {}) {
  const f = (await repo.funds()).find((x) => x.id === fundId);
  if (!f) return null;
  const { period, classCode, pending } = take;
  const { yearly } = rules.howIn(f.said, period);
  const none = { members: 0, within: 0, months: [], text: '' };
  if (!yearly) return { how: 'month', year: null, collects: false, twice: none, notes: [] };
  const year = rules.yearOf(period);
  const batches = await standingBatches(f.id, years.endOf(year));
  const due = { ...pending, classCode, period };
  // how many of those collected from twice still come to no more than what is due is asked of the whole reckoning, and only where the year has another month
  const other = batches.some((b) => !b.arrears && rules.yearOf(b.period) === year && b.period !== period);
  const reckon = async () => {
    const [all, waiting] = await Promise.all([years.find(f, year, { batches, pending: due }), outstanding()]);
    return { all, within: other ? await repo.monthWithin(await years.monthOf(f, period, { batches, waiting, found: all, before: null, pending: due, only: { classCode, ...take.members } })) : 0 };
  };
  const [again, { all, within }] = await Promise.all([collectedTwice(f, take, batches), reckon()]);
  const found = years.ofClass(all, classCode);
  const say = await years.sayOf(f, period, { batches, found });
  const at = found.collected.get(classCode);
  const collects = !!at && at.period === period;
  const members = again.reduce((n, a) => n + a.members, 0);
  const notes = say.notes.filter((n) => ['early', 'stray'].includes(n.kind));
  if (at && !collects && found.came.has(period) && !members) notes.push({ kind: 'counted', text: rules.countsText({ className: say.months[0].classes[0], months: say.months }) });
  return { how: 'year', year, collects, twice: { members, within, months: again.map((a) => ({ ...a, label: periods.label(a.period) })), text: rules.againText({ again, within, already: !posted }) }, notes };
}

/**
 * In the transaction that posts, with the fund held against another posting of its own: how many are collected from twice now. The batches of
 * the year are looked at as they are this moment: one that came after this transaction began to read is refused, not missed.
 */
async function twiceNow(tx, fundId, take) {
  const conn = tx.connection;
  const f = (await repo.funds(conn)).find((x) => x.id === fundId);
  if (!f || !rules.howIn(f.said, take.period).yearly) return 0;
  const year = rules.yearOf(take.period);
  const now = await yearRepo.holdYear(fundId, year, conn);
  const seen = new Set((await receipts.batches({ fundId }, conn)).map((b) => b.id));
  if (now.some((id) => !seen.has(id))) throw conflict(`Contributions of ${f.name} came in for ${year} just now. Load the page again and look at it first.`, 'WHAT_IS_POSTED_CHANGED');
  return (await collectedTwice(f, take, await standingBatches(fundId, years.endOf(year), conn), conn)).reduce((n, a) => n + a.members, 0);
}

/** Y8: the line of a fund of once a year whose year has had no collection yet, or null. For the dashboard and Month End Processing. */
async function yearLine(fundId) {
  const f = (await repo.funds()).find((x) => x.id === fundId);
  const { yearly, usual } = f && f.open ? rules.howIn(f.said, f.open) : {};
  if (!yearly) return null;
  const { year, month } = periods.parse(f.open);
  const batches = await standingBatches(f.id, years.endOf(year));
  const had = async (y) => (await years.find(f, y, { batches })).collected.size > 0;
  if (month < usual && !rules.howIn(f.said, years.endOf(year - 1)).yearly) return null;
  return rules.yearLine({ fund: f.name, open: f.open, usual, collected: await had(year), before: month < usual ? await had(year - 1) : null });
}

/** A member's months in a fund's years of once a year: the month of each collection they are due in, and each month something came in. */
async function yearRows(f, m, all, { batches, waiting }) {
  const mine = await yearRepo.batchesOf(m.id);
  const own = batches.filter((b) => mine.has(b.id));
  const out = [];
  for (const year of [...new Set([...all, ...own.map((b) => b.period)].filter((p) => rules.howIn(f.said, p).yearly).map(rules.yearOf))]) {
    const classes = [...new Set([m.class_code, ...own.map((b) => b.class_code)])].filter(Boolean);
    const found = await years.find(f, year, { batches, classes });
    const at = [...found.collected.values()].map((c) => c.period);
    for (const p of [...new Set([...at, ...own.map((b) => b.period).filter((x) => rules.yearOf(x) === year)])]) {
      const before = at.includes(p) ? await years.findBefore(f, year, { batches, classes }) : null;
      const r = await repo.memberMonth(await years.monthOf(f, p, { batches, waiting, found, before }), m.id);
      if (r) out.push({ month: p, monthLabel: periods.label(p), ...rowShape(r, true) });
    }
  }
  return out;
}

/** One member's record: every fund that takes contributions, month by month, the newest first. `m` is members.repo's. */
async function ofMember(m) {
  const out = [];
  const accounts = await ledger.accountsOfMembers(m.ids);
  const waiting = await outstanding();
  for (const f of await repo.funds()) {
    const own = accounts.filter((a) => a.fund_id === f.id && a.type === 'contribution');
    const held = await ledger.balances(f.id, own.map((a) => a.id));
    const rows = [];
    const months = (await periodsRepo.months(f.id)).map((p) => p.period);
    const { yearly, usual } = f.open ? rules.howIn(f.said, f.open) : {};
    const latest = months.reduce((last, p) => (p > last ? p : last), f.open || '');
    const batches = await standingBatches(f.id, latest && rules.howIn(f.said, latest).yearly ? years.endOf(rules.yearOf(latest)) : latest);
    for (const p of months.filter((x) => !rules.howIn(f.said, x).yearly)) {
      const r = await repo.memberMonth(await monthOf(f, p, { batches, waiting }), m.id);
      if (r) rows.push({ month: p, monthLabel: periods.label(p), ...rowShape(r) });
    }
    if (f.said.length) rows.push(...await yearRows(f, m, months, { batches, waiting }));
    rows.sort((a, b) => periods.compare(b.month, a.month));
    const set = f.open ? await repo.setFor(f.id, f.open) : null;
    // in a fund of those payroll sends, whoever was never sent is due nothing
    const isDue = !!f.open && (f.who !== 'sent' || await receipts.sentIn(batches.filter((b) => !b.arrears && b.period <= (yearly ? years.endOf(rules.yearOf(f.open)) : f.open)).map((b) => b.id), m.id));
    const collected = yearly ? rows.find((r) => r.expected !== null && r.month.slice(0, 4) === f.open.slice(0, 4)) : null;
    out.push({
      fundId: f.id, fund: f.name, month: f.open, monthLabel: f.open ? periods.label(f.open) : '',
      // an account the fund owes has a credit balance
      toDate: money.toDecimal(own.reduce((t, a) => money.subtract(t, money.parse(held.get(a.id) || '0.00')), 0n)),
      who: f.who, how: yearly ? 'year' : 'month', year: yearly ? { year: rules.yearOf(f.open), usual, collected: collected ? collected.monthLabel : null } : null,
      isDue, amount: isDue ? await repo.amountFor(set ? set.id : null, m.rank_id) : null, months: rows,
    });
  }
  return out;
}

module.exports = { takesAny, rates, enterRates, approveRates, rejectRates, monthly, discrepancies, ofTake, ofPosting, twiceNow, yearLine, ofMember, STATES };
