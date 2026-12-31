'use strict';

/*
 * Pay codes: what each of payroll's is to the ledger, from a month on. Whether its amounts come from IPPIS or from the navy is payroll's own Yes
 * or No, class by class: it is shown here, and nobody changes it here (payroll.choices.js).
 *
 *   entered by one person -> waiting -> approved or rejected by another
 *
 * Payroll has many codes that are not in use. One is on the page when it is Active in a class, has a match, or had money in a month taken in; the
 * others are shown when they are asked for (`inactive`), so that one collected in one month of the year can be matched before it (payroll.choices.js).
 *
 * What is approved is never changed: another, from the same month or a later one, takes its place. Nothing here is deleted.
 * A line is matched by the one with the latest month not after its own, when the month is taken in or matched again.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging, readReason, MOST_PRINTED, throwIfTooMany } = require('../../shared/request');
const repo = require('./payroll.codes.repo');
const { proposal, proposedArrears } = require('./payroll.choices');
const { plain } = require('./payroll.months');

const GOES = Object.freeze({ contribution: 'A Contribution', loan: 'A Loan Repayment', none: 'Not for the Ledger' });
const OWN = 'You entered this, so another person must approve it.';
const STATES = ['unmatched', 'waiting', 'contribution', 'loan', 'none'];

const matchShape = (m, user) => ({
  id: m.id, from: m.from_period, fromLabel: periods.label(m.from_period), goesTo: m.goes_to, arrears: !!m.arrears, fundId: m.fund_id, fund: m.fund_name, status: m.status,
  enteredBy: person(m, 'entered_user'), enteredAt: m.entered_at, decidedBy: person(m, 'decided_user'), decidedAt: m.decided_at, reason: m.reason, own: m.entered_by === user.id,
});

const readFilter = (query) => ({ q: searchText(query.q), state: STATES.includes(query.state) ? query.state : '', inactive: query.inactive === '1' });

/** The codes as the page has them: what each is now, what waits, and the lines met of it that nobody has matched. */
async function shaped(codes, user) {
  const matches = await repo.matchesOf(codes.map((c) => c.id));
  const flags = await repo.flagsOf(codes.map((c) => c.id));
  return codes.map((c) => {
    const own = matches.filter((m) => m.code_id === c.id).map((m) => matchShape(m, user));
    const says = flags.filter((f) => f.code_id === c.id).map((f) => ({ className: f.class_name, says: f.by_ippis === 1 }));
    return {
      id: c.id, code: c.code, description: c.description, active: c.active === null ? null : c.active === 1, ...ippisOf(c, says), proposed: proposal(c.code), proposedArrears: proposal(c.code) === 'contribution' && proposedArrears(c.description), now: own.find((m) => m.status === 'approved') || null, waiting: own.find((m) => m.status === 'waiting') || null,
      unmatched: { lines: Number.parseInt(c.unmatched_lines, 10), amount: plain(c.unmatched_amount), from: c.first_period }, history: own,
    };
  });
}

/** The whole list the filters ask for, for paper. */
async function whole(query, user) {
  const f = readFilter(query);
  throwIfTooMany(await repo.count(f), 'pay codes', 'Choose a tab or search first.');
  return { ...f, rows: await shaped(await repo.list(f, { limit: MOST_PRINTED, offset: 0 }), user) };
}

/** The codes, twenty-five at a time, with what each is now, what waits, and the lines met of it that nobody has matched. */
async function list(query, user) {
  const f = readFilter(query);
  const [counts, total, funds] = await Promise.all([repo.counts(f), repo.count(f), repo.funds()]);
  const p = paging(total, query.page);
  return {
    ...p,
    rows: await shaped(await repo.list(f, { limit: p.pageSize, offset: p.offset }), user),
    meta: { counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number.parseInt(v, 10)])), funds: funds.map((x) => ({ id: x.id, name: x.name, contributions: !!x.contributions, loans: !!x.loans })), goes: GOES },
  };
}

/** Whether it comes from IPPIS, which only Yes says: { byIppis: true or false, null when the classes differ, byClass: [{ className, says }] when the classes do not say the same, else null }. */
function ippisOf(c, says) {
  if (!says.length) return { byIppis: c.by_ippis === 1, byClass: null }; // no class's list has been read yet: payroll's central one
  const same = says.every((s) => s.says === says[0].says);
  return { byIppis: same ? says[0].says : null, byClass: same ? null : says };
}

async function read(body) {
  const errors = {};
  const b = body || {};
  const code = toId(b.codeId) ? await repo.code(toId(b.codeId)) : null;
  if (!code) throw notFound('That pay code is not there.');
  if (!GOES[b.goesTo]) errors.goesTo = 'Choose what it is.';
  let from = null;
  try { from = periods.parse(String(b.from ?? '')).code; } catch (_) { errors.from = 'Choose the month.'; }
  let fundId = null;
  if (GOES[b.goesTo] && b.goesTo !== 'none') {
    const fund = (await repo.funds()).find((f) => f.id === toId(b.fundId));
    if (!fund) errors.fundId = 'Choose the fund.';
    else if (b.goesTo === 'contribution' && !fund.contributions) errors.fundId = `${fund.name} takes no contributions.`;
    else if (b.goesTo === 'loan' && !fund.loans) errors.fundId = `${fund.name} gives no loans.`;
    else fundId = fund.id;
  }
  // a contribution code says whether it is arrears: nobody has to guess it from the name later. Left out by a caller, it is not
  const arrears = b.goesTo === 'contribution' && [true, 1, '1', 'yes'].includes(b.arrears);
  const [first] = Object.values(errors);
  if (first) throw validationError(first, errors);
  return { code, goesTo: b.goesTo, arrears, from, fundId };
}

const textOf = (m) => `${GOES[m.goes_to || m.goesTo]}${m.arrears ? ' (arrears)' : ''}${m.fund_name ? `, ${m.fund_name}` : ''}, from ${periods.label(m.from_period || m.from)}`;

async function enter(body, actor) {
  const m = await read(body);
  try {
    return await db.transaction(async (tx) => {
      const id = await repo.insert({ ...m, codeId: m.code.id, by: actor.userId }, tx.connection);
      const saved = await repo.lock(id, tx.connection);
      await audit.record(tx, actor, { action: 'INSERT', table: 'payroll_code_matches', recordId: m.code.code, changes: [{ field: 'is', from: null, to: textOf(saved) }, { field: 'status', from: null, to: 'waiting' }] });
      return { id };
    }, { attempts: 5 });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('What this code is already waits for approval. Approve or reject that first.', 'ALREADY_WAITING');
    throw err;
  }
}

async function hold(tx, rawId) {
  const id = toId(rawId);
  const m = id ? await repo.lock(id, tx.connection) : null;
  if (!m) throw notFound('That is not there.');
  if (m.status !== 'waiting') throw conflict(`This is ${m.status} already. Load the page again.`, 'STATUS_CHANGED');
  return m;
}

const decided = (tx, actor, m, changes) => audit.record(tx, actor, { action: 'UPDATE', table: 'payroll_code_matches', recordId: m.code, changes });

async function approve(rawId, actor) {
  return db.transaction(async (tx) => {
    const m = await hold(tx, rawId);
    if (m.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
    await repo.replace(m, tx.connection);
    await repo.decide(m.id, { status: 'approved', by: actor.userId, period: m.from_period }, tx.connection);
    await decided(tx, actor, m, [{ field: 'status', from: 'waiting', to: 'approved' }, { field: 'is', from: null, to: textOf(m) }]);
    return { id: m.id };
  }, { attempts: 5 });
}

async function reject(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return db.transaction(async (tx) => {
    const m = await hold(tx, rawId);
    await repo.decide(m.id, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await decided(tx, actor, m, [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }]);
    return { id: m.id };
  }, { attempts: 5 });
}

module.exports = { whole, GOES, list, enter, approve, reject };
