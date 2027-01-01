'use strict';

/*
 * Loan Type: what may be borrowed, at what rate from which day (Review Loan Type), and how much by rank (Loan Per Rank).
 *
 * A new type, any change to one, a rate and a set of limits are each entered by one person and approved by another; one of a kind waits
 * for a type at a time. A rate that is approved is never changed: a review with another date follows it. The accounts are the fund's
 * own (Fund Type), so none is chosen here. The code of a type stays, and its fund too once it has a loan.
 *
 * The types are of every fund that lends, as the old Loan Type was: whoever may see the page sees them all.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const db = require('../../db');
const money = require('../../shared/money');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { readFields, readReason, throwIf, toId } = require('../../shared/request');
const { BROUGHT } = require('../../shared/old-records');
const rules = require('./loans.rules');
const repo = require('./loans.setup.repo');

const OWN = 'You entered this, so another person must approve it.';
const ATTEMPTS = { attempts: 5 };
const set = (field, to, from = null) => ({ field, from, to });
const record = (tx, actor, table, recordId, action, changes) => audit.record(tx, actor, { action, table, recordId, changes });
const decided = (r, user) => ({ id: r.id, status: r.status, enteredBy: person(r, 'entered_user'), enteredAt: r.entered_at, decidedBy: person(r, 'decided_user'), decidedAt: r.decided_at, reason: r.reason, own: r.entered_by === user.id, origin: r.brought ? BROUGHT : null });

// ---- what the page shows ----

const account = (code, name) => (code ? { code, name } : null);
function typeShape(t, rates) {
  const now = rules.rateOn(rates.filter((r) => r.type_id === t.id && r.approved_from), clock.today());
  return {
    id: t.id, code: t.code, name: t.name, fundId: t.fund_id, fund: t.fund_name, months: t.months, payCodes: t.pay_codes, active: !!t.is_active, loans: t.loans, rate: now ? rules.rateText(now.rate) : null,
    loanAccount: account(t.loan_code, t.loan_name), interestAccount: account(t.interest_code, t.interest_name), bankAccount: account(t.bank_code, t.bank_name), trusteeAccount: account(t.trustee_code, t.trustee_name),
  };
}
const changeShape = (c, user) => ({ ...decided(c, user), typeId: c.type_id, code: c.code, name: c.name, fundId: c.fund_id, fund: c.fund_name, months: c.months, payCodes: c.pay_codes, active: !!c.is_active });
const rateShape = (r, now, user) => ({ ...decided(r, user), typeId: r.type_id, from: r.from_date, rate: rules.rateText(r.rate), standing: r.status === 'waiting' ? 'waiting' : now && r.id === now.id ? 'now' : r.from_date > clock.today() ? 'to-come' : 'past' });

/** Everything of Loan Type: { types, changes, rates, ranks, limits, waitingLimits, funds }. limits: type id to { rank id: amount }. */
async function all(user) {
  const [types, changes, rates, ranks, sets, funds] = await Promise.all([repo.types(), repo.changesWaiting(), repo.rates(), repo.ranks(), repo.limitSets(), repo.funds()]);
  const amounts = await repo.limitsOf(sets.map((s) => s.id));
  const of = (s) => Object.fromEntries(amounts.filter((a) => a.set_id === s.id).map((a) => [a.rank_id, a.amount]));
  return {
    types: types.map((t) => typeShape(t, rates)), changes: changes.map((c) => changeShape(c, user)),
    rates: types.flatMap((t) => { const own = rates.filter((r) => r.type_id === t.id); const now = rules.rateOn(own.filter((r) => r.approved_from), clock.today()); return own.map((r) => rateShape(r, now, user)); }),
    ranks, limits: Object.fromEntries(sets.filter((s) => s.status === 'approved').map((s) => [s.type_id, of(s)])),
    waitingLimits: sets.filter((s) => s.status === 'waiting').map((s) => ({ ...decided(s, user), typeId: s.type_id, type: (types.find((t) => t.id === s.type_id) || {}).name, amounts: of(s) })), funds,
  };
}

async function get(rawId, user) {
  const id = toId(rawId);
  const t = id ? await repo.type(id) : null;
  if (!t) throw notFound('That loan type is not in the list.');
  return { ...typeShape(t, await repo.rates()), changes: (await repo.changesOf(id)).map((c) => changeShape(c, user)) };
}

// ---- the first person ----

/** 'pl306, PL318' as 'PL306, PL318', each once. */
function readPayCodes(raw, errors) {
  const list = [...new Set(String(raw ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  const text = list.join(', ');
  if (list.some((c) => !/^[A-Z0-9_./-]{1,40}$/.test(c)) || text.length > 200) errors.payCodes = 'Give the pay codes with commas between them, for example PL306, PL318.';
  return text;
}

async function neverTwice(work, message = 'A change of this loan type already waits for approval. Approve or reject that first.') {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict(message, 'ALREADY_WAITING');
    throw err;
  }
}

/** Another type of the fund that names one of these codes. */
async function assertCodesFree(v, typeId, conn = null) {
  const own = v.pay_codes.split(', ').filter(Boolean);
  const other = own.length ? (await repo.types(conn)).find((t) => t.id !== typeId && t.fund_id === v.fund_id && t.pay_codes.split(', ').some((c) => own.includes(c))) : null;
  if (other) throw validationError(`${other.name} already has one of these pay codes.`, { payCodes: `${other.name} already has one of these.` });
}

// Each of the three has its work in the caller's transaction (putType, putRate, putLimits), for the load of the old books too.

async function putType(tx, rawId, body, actor) {
  const conn = tx.connection;
  const id = rawId === null ? null : toId(rawId);
  const known = id ? await repo.type(id, conn) : null;
  if (rawId !== null && !known) throw notFound('That loan type is not in the list.');
  const { values, errors } = readFields(body, { ...(known ? {} : { code: ['The code', 6, true] }), name: ['The description', 100, true] });
  const code = known ? known.code : (values.code || '').toUpperCase();
  if (!known && code && !errors.code && !/^[A-Z0-9]+$/.test(code)) errors.code = 'Use letters and digits, with no spaces.';
  if (!known && !errors.code && await repo.codeTaken(code, conn)) errors.code = 'That code is already used.';
  const fund = (await repo.funds(conn)).find((f) => f.id === toId(body && body.fundId));
  if (!fund) errors.fundId = 'Choose the fund type.';
  else if (known && known.loans && fund.id !== known.fund_id) errors.fundId = 'Loans of this type are in the register, so its fund stays.';
  const months = toId(body && body.months);
  if (!months || months > rules.MOST_MONTHS) errors.months = `Give the tenure as a whole number of months, at most ${rules.MOST_MONTHS}.`;
  const row = { type_id: id, code, name: values.name, fund_id: fund ? fund.id : null, months, pay_codes: readPayCodes(body && body.payCodes, errors), is_active: body && body.active === false ? 0 : 1, entered_by: actor.userId };
  throwIf(errors);
  await assertCodesFree(row, id, conn);
  if (known && ['name', 'fund_id', 'months', 'pay_codes', 'is_active'].every((k) => row[k] === known[k])) throw validationError('Nothing was changed.');
  const change = await repo.insertChange(row, conn);
  await record(tx, actor, 'loan_types', code, 'INSERT', [set(known ? 'change' : 'new type', 'waiting'), set('description', row.name), set('fund', fund.name), set('months', months), set('pay codes', row.pay_codes), set('in use', row.is_active ? 'yes' : 'no')]);
  return { id: change };
}
/** body: { code, name, fundId, months, payCodes, active }. With an id it is a change to that type, and its code is not asked. */
const enterType = (rawId, body, actor) => neverTwice(() => db.transaction((tx) => putType(tx, rawId, body, actor), ATTEMPTS));

async function putRate(tx, body, actor) {
  const conn = tx.connection;
  const errors = {};
  const t = toId(body && body.typeId) ? await repo.type(toId(body.typeId), conn) : null;
  if (!t) errors.typeId = 'Choose the loan type.';
  const rate = String((body && body.rate) ?? '').trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(rate)) errors.rate = 'Give the rate as a number, with at most two decimals.';
  const from = parseIsoDate(body && body.from);
  if (!from.valid || !from.value) errors.from = 'Give the date as dd/mm/yyyy.';
  else if (t && (await repo.approvedRates(t.id, conn)).some((r) => r.from_date === from.value)) errors.from = 'This type already has a rate from that date. Give a later one.';
  throwIf(errors);
  const id = await repo.insertRate({ type_id: t.id, rate, from_date: from.value, entered_by: actor.userId }, conn);
  await record(tx, actor, 'loan_rates', t.code, 'INSERT', [set('rate', rate), set('from', from.value), set('status', 'waiting')]);
  return { id };
}
/** body: { typeId, rate, from }. */
const enterRate = (body, actor) => neverTwice(() => db.transaction((tx) => putRate(tx, body, actor), ATTEMPTS), 'A rate of this loan type already waits for approval. Approve or reject that first.');

async function putLimits(tx, body, actor) {
  const conn = tx.connection;
  const errors = {};
  const t = toId(body && body.typeId) ? await repo.type(toId(body.typeId), conn) : null;
  if (!t) errors.typeId = 'Choose the loan type.';
  const amounts = [];
  for (const r of await repo.ranks(conn)) {
    const typed = String(((body && body.amounts) || {})[r.id] ?? '').trim();
    let kobo = null;
    try { kobo = typed ? money.parse(typed) : null; } catch (_) { kobo = null; }
    if (kobo === null || kobo < 0n || kobo > rules.MOST) errors[`rank-${r.id}`] = `Give the limit for ${r.name}. Use 0 for a rank that may not borrow.`;
    else amounts.push([r.id, money.toDecimal(kobo)]);
  }
  throwIf(errors, Object.values(errors)[0]);
  const id = await repo.insertLimits(t.id, amounts, actor.userId, conn);
  await record(tx, actor, 'loan_limits', t.code, 'INSERT', [set('limits', `${amounts.length} ranks`), set('status', 'waiting')]);
  return { id };
}
/** body: { typeId, amounts: { rank id: amount } }: every rank of the Rank table; 0 for one that may not borrow. */
const enterLimits = (body, actor) => neverTwice(() => db.transaction((tx) => putLimits(tx, body, actor), ATTEMPTS), 'Limits of this loan type already wait for approval. Approve or reject those first.');

// ---- the second person ----

const KINDS = Object.freeze({
  types: { table: 'loan_type_changes', log: 'loan_types', what: 'That change', codeOf: async (r) => r.code },
  rates: { table: 'loan_rates', log: 'loan_rates', what: 'That rate', codeOf: async (r, conn) => (await repo.type(r.type_id, conn)).code },
  limits: { table: 'loan_limit_sets', log: 'loan_limits', what: 'That set of limits', codeOf: async (r, conn) => (await repo.type(r.type_id, conn)).code },
});

async function hold(tx, kind, rawId, actor) {
  const id = toId(rawId);
  const r = id ? await repo.lock(KINDS[kind].table, id, tx.connection) : null;
  if (!r) throw notFound(`${KINDS[kind].what} is not there.`);
  if (r.status !== 'waiting') throw conflict(`This was ${r.status} already. Load the page again.`, 'STATUS_CHANGED');
  if (r.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
  return r;
}

/** What approving a row of each kind puts in force. */
const PUT = {
  async types(tx, r) {
    const conn = tx.connection;
    if (!(await repo.funds(conn)).some((f) => f.id === r.fund_id)) throw conflict('That fund has no loan account any more, or is not in use. Reject this.', 'FUND_CHANGED');
    await assertCodesFree(r, r.type_id, conn);
    if (!r.type_id) {
      if (await repo.codeTaken(r.code, conn)) throw conflict('That code was used in the meantime. Reject this.', 'CODE_USED');
      return { type_id: await repo.insertType(r, conn) };
    }
    const now = await repo.lockType(r.type_id, conn);
    if (now.fund_id !== r.fund_id && (await repo.type(r.type_id, conn)).loans) throw conflict('Loans of this type were entered since, so its fund stays. Reject this.', 'TYPE_IN_USE');
    await repo.updateType(r.type_id, r, conn);
    return {};
  },
  async rates(tx, r) {
    await repo.lockType(r.type_id, tx.connection);
    if ((await repo.approvedRates(r.type_id, tx.connection)).some((x) => x.from_date === r.from_date)) throw conflict('This type has a rate from that date now. Reject this.', 'DATE_USED');
    return {};
  },
  async limits(tx, r) {
    await repo.lockType(r.type_id, tx.connection);
    await repo.replaceLimits(r.type_id, tx.connection);
    return {};
  },
};

async function approve(kind, rawId, actor) {
  return db.transaction(async (tx) => {
    const r = await hold(tx, kind, rawId, actor);
    const more = await PUT[kind](tx, r);
    await repo.decide(KINDS[kind].table, r, { status: 'approved', by: actor.userId, more }, tx.connection);
    await record(tx, actor, KINDS[kind].log, await KINDS[kind].codeOf(r, tx.connection), 'UPDATE', [set('status', 'approved', 'waiting')]);
    return { id: r.id, typeId: more.type_id || r.type_id };
  }, ATTEMPTS);
}

async function reject(kind, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return db.transaction(async (tx) => {
    const r = await hold(tx, kind, rawId, actor);
    await repo.decide(KINDS[kind].table, r, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await record(tx, actor, KINDS[kind].log, await KINDS[kind].codeOf(r, tx.connection), 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: r.id };
  }, ATTEMPTS);
}

module.exports = { OWN, all, get, putType, enterType, putRate, enterRate, putLimits, enterLimits, approve, reject };
