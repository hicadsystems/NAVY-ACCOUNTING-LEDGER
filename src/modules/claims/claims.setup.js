'use strict';

/*
 * Claim Type: what can be claimed, the calculation it uses (C1: NAVIP, Dependant Fund or Discharge, chosen from a list), and the fund
 * it is paid from; what it pays from a month on (a NAVIP type's addition, a Dependant Fund type's amount for one dependant by rank, N1);
 * and the two accounts each fund pays claims with (its bank, and Claims Paid to Members for what is paid above the member's own
 * balance, section 10). Nothing is named in code. Every one of them is entered by one person and approved by another; one of a kind
 * waits at a time. An approved set is never changed: new figures are a new set from a later month.
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { readFields, readReason, throwIf, toId, searchText } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const rules = require('./claims.rules');
const repo = require('./claims.setup.repo');

const OWN = 'You entered this, so another person must approve it.';
const set = (field, to, from = null) => ({ field, from, to });
const record = (tx, actor, table, recordId, action, changes) => audit.record(tx, actor, { action, table, recordId, changes });
const decided = (r, user) => ({ id: r.id, status: r.status, enteredBy: person(r, 'entered_user'), enteredAt: r.entered_at, decidedBy: person(r, 'decided_user'), decidedAt: r.decided_at, reason: r.reason, own: r.entered_by === user.id });
const CODE = /^[A-Z0-9]{2,10}$/;
const MOST_AHEAD = 12; // months after the open one a set may start from

// ---- what the page shows ----

const typeShape = (t, user) => ({
  ...decided(t, user), code: t.code, name: t.name, calculation: t.calculation, calculationLabel: rules.CALCULATIONS[t.calculation], fundId: t.fund_id, fund: t.fund_name || null, oldCode: t.old_code, active: !!t.is_active,
  deducts: rules.DEDUCTS[t.calculation], claims: t.claims, version: t.version,
});
const amountsOf = (rows, setId) => Object.fromEntries(rows.filter((a) => a.set_id === setId).map((a) => [a.rank_id, a.amount]));
const accountsShape = (a, user) => ({ ...decided(a, user), fundId: a.fund_id, fund: a.fund_name, bank: { id: a.bank_account_id, code: a.bank_code, name: a.bank_name }, cost: { id: a.cost_account_id, code: a.cost_code, name: a.cost_name } });

/** Everything of Claim Type: { types, changes, sets, accounts, funds, ranks }. A set says whether it is in force now, past or to come. */
async function all(fund, user) {
  const [types, changes, sets, accounts, funds, ranks] = await Promise.all([repo.types(), repo.changesWaiting(), repo.sets(), repo.accountChoices(), repo.funds(), repo.ranks()]);
  const amounts = await repo.setAmounts(sets.map((s) => s.id));
  const standing = (s) => {
    if (s.status === 'waiting') return 'waiting';
    const now = rules.inForce(sets.filter((x) => x.type_id === s.type_id && x.status === 'approved').map((x) => ({ id: x.id, from: x.from_period })), fund.period);
    return now && now.id === s.id ? 'now' : periods.compare(s.from_period, fund.period) > 0 ? 'to-come' : 'past';
  };
  return {
    period: fund.period, month: periods.label(fund.period),
    types: types.map((t) => typeShape(t, user)),
    changes: changes.map((c) => ({ ...decided(c, user), typeId: c.type_id, code: c.code, name: c.name, active: !!c.is_active })),
    sets: sets.map((s) => ({ ...decided(s, user), typeId: s.type_id, type: s.type_name, calculation: s.calculation, from: s.from_period, month: periods.label(s.from_period), addition: s.addition, amounts: amountsOf(amounts, s.id), standing: standing(s) })),
    accounts: accounts.map((a) => accountsShape(a, user)),
    funds: funds.map((f) => ({ id: f.id, code: f.code, name: f.name, contributions: !!f.contribution_main_id })),
    ranks: ranks.map((r) => ({ id: r.id, code: r.code, name: r.name })),
    calculations: Object.entries(rules.CALCULATIONS).map(([key, label]) => ({ key, label, deducts: rules.DEDUCTS[key] })),
  };
}

async function accountOptions(query) {
  return (await repo.accountOptions(searchText(query.q))).map((a) => ({ id: a.id, code: a.code, name: a.name }));
}

// ---- the first person ----

async function once(work, message) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      const what = err.sqlMessage || err.message || '';
      if (/uq_claim_types_code/.test(what)) throw validationError('Another claim type has this code.', { code: 'Another claim type has this code.' });
      if (/uq_claim_types_name/.test(what)) throw validationError('Another claim type has this name.', { name: 'Another claim type has this name.' });
      if (/uq_claim_types_one/.test(what)) throw validationError('The fund already has a claim type of this calculation.', { calculation: 'The fund already has one of these.' });
      throw conflict(message, 'ALREADY_WAITING');
    }
    throw err;
  }
}

/** A new type: { code, name, calculation, fundId, oldCode }. */
async function enterType(body, actor) {
  const { values, errors } = readFields(body, { code: ['The code', 10, true], name: ['The name', 100, true], oldCode: ['The old code', 10, false] });
  values.code = values.code.toUpperCase();
  if (values.code && !errors.code && !CODE.test(values.code)) errors.code = 'Use 2 to 10 capital letters and digits.';
  const calculation = rules.CALCULATIONS[body && body.calculation] ? body.calculation : null;
  if (!calculation) errors.calculation = 'Choose the calculation from the list.';
  let fund = null;
  if (calculation && calculation !== 'discharge') {
    fund = await repo.fund(toId(body && body.fundId));
    if (!fund || !fund.is_active) errors.fundId = 'Choose the fund it is paid from.';
    else if (!fund.contribution_main_id) errors.fundId = `${fund.name} keeps no members’ contributions, so a claim cannot be charged to them.`;
  }
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const id = await repo.insertType({ code: values.code, name: values.name, calculation, fund_id: fund ? fund.id : null, old_code: values.oldCode || null, entered_by: actor.userId }, tx.connection);
    await record(tx, actor, 'claim_types', values.code, 'INSERT', [set('name', values.name), set('calculation', rules.CALCULATIONS[calculation]), set('fund', fund ? fund.name : 'every fund'), set('status', 'waiting')]);
    return { id };
  }), 'This waits for approval already.');
}

/** A change of an approved type: { name, active }. The code, the calculation and the fund stay. */
async function changeType(rawId, body, actor) {
  const { values, errors } = readFields(body, { name: ['The name', 100, true] });
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const t = await repo.lockType(toId(rawId), tx.connection);
    if (!t) throw notFound('That claim type is not in the list.');
    if (t.status !== 'approved') throw conflict('Only an approved claim type is changed. Approve or reject it first.', 'STATUS_CHANGED');
    const active = body && body.active !== undefined ? !!body.active : !!t.is_active;
    if (values.name === t.name && active === !!t.is_active) throw validationError('Nothing is changed.', { name: 'Nothing is changed.' });
    const id = await repo.insertChange({ type_id: t.id, name: values.name, is_active: active ? 1 : 0, entered_by: actor.userId }, tx.connection);
    await record(tx, actor, 'claim_types', t.code, 'UPDATE', [set('name', values.name, t.name), set('active', active ? 'Yes' : 'No', t.is_active ? 'Yes' : 'No'), set('change', 'waiting')]);
    return { id };
  }), 'A change of this claim type already waits for approval. Approve or reject that first.');
}

/** body: { typeId, from, addition } for a NAVIP type; { typeId, from, amounts: { rankId: '1500.00' } } for a Dependant Fund type. */
async function enterSet(fund, body, actor) {
  const errors = {};
  const t = await repo.type(toId(body && body.typeId));
  if (!t || t.status !== 'approved') throw validationError('Choose an approved claim type.', { typeId: 'Choose an approved claim type.' });
  if (t.calculation === 'discharge') throw validationError('A Discharge is worked out from the ledger: it has no amounts of its own.', { typeId: 'A Discharge has no amounts.' });
  let from = null;
  try { from = periods.parse(body && body.from).code; } catch (_) { errors.from = 'Choose the month it takes effect from.'; }
  if (from && periods.compare(from, (() => { let p = fund.period; for (let i = 0; i < MOST_AHEAD; i += 1) p = periods.next(p); return p; })()) > 0) errors.from = `Choose a month no later than ${MOST_AHEAD} months after the open one.`;
  let addition = null;
  const amounts = [];
  if (t.calculation === 'navip') {
    const raw = String((body && body.addition) ?? '').trim();
    const m = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(raw);
    if (!m || BigInt(m[1]) > 100n || (BigInt(m[1]) === 100n && /[1-9]/.test(m[2] || ''))) errors.addition = 'Give the addition in per cent, from 0 to 100, with at most four decimals.';
    else addition = raw;
  } else {
    const ranks = await repo.ranks();
    const given = (body && body.amounts) || {};
    for (const r of ranks) {
      const raw = String(given[r.id] ?? '').trim();
      if (!raw) continue;
      let kobo = null;
      try { kobo = money.parse(raw); } catch (_) { kobo = null; }
      if (kobo === null || kobo <= 0n) errors[`amount-${r.id}`] = `${r.name}: give an amount above zero, or leave it empty.`;
      else amounts.push({ rankId: r.id, amount: money.toDecimal(kobo) });
    }
    if (!amounts.length && !Object.keys(errors).length) errors.amounts = 'Give the amount of at least one rank.';
  }
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await repo.lockType(t.id, conn);
    if (await repo.periodTaken(t.id, from, conn)) throw validationError(`${t.name} already has figures from ${periods.label(from)}. Choose another month.`, { from: 'Figures from this month are in force already.' });
    const id = await repo.insertSet({ type_id: t.id, from_period: from, addition, entered_by: actor.userId }, conn);
    await repo.insertAmounts(id, amounts, conn);
    await record(tx, actor, 'claim_sets', `${t.code} ${from}`, 'INSERT', [set('from', periods.label(from)), ...(addition !== null ? [set('addition', `${addition}%`)] : [set('ranks', amounts.length)]), set('status', 'waiting')]);
    return { id };
  }), 'Figures of this claim type already wait for approval. Approve or reject them first.');
}

/** body: { fundId, bankAccountId, costAccountId }. */
async function enterAccounts(body, actor) {
  const errors = {};
  const fund = await repo.fund(toId(body && body.fundId));
  if (!fund || !fund.is_active) errors.fundId = 'Choose the fund.';
  const bank = await repo.account(toId(body && body.bankAccountId));
  const cost = await repo.account(toId(body && body.costAccountId));
  if (!bank || !bank.is_active) errors.bankAccountId = 'Choose the bank account the fund pays claims from.';
  if (!cost || !cost.is_active) errors.costAccountId = 'Choose the account of Claims Paid to Members.';
  else if (!/^5/.test(cost.main_code)) errors.costAccountId = 'Claims Paid to Members is an expense: choose an account whose main account begins with 5.';
  if (bank && cost && bank.id === cost.id) errors.costAccountId = 'The bank and the cost are two accounts.';
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const id = await repo.insertAccounts({ fund_id: fund.id, bank_account_id: bank.id, cost_account_id: cost.id, entered_by: actor.userId }, tx.connection);
    await record(tx, actor, 'claim_fund_accounts', fund.code, 'INSERT', [set('bank', `${bank.code} ${bank.name}`), set('claims paid', `${cost.code} ${cost.name}`), set('status', 'waiting')]);
    return { id };
  }), 'The accounts of this fund already wait for approval. Approve or reject them first.');
}

// ---- the second person ----

const KINDS = Object.freeze({ types: 'a claim type', changes: 'a change of a claim type', sets: 'figures of a claim type', accounts: 'the accounts of a fund' });

async function take(tx, kind, rawId) {
  const id = toId(rawId);
  const conn = tx.connection;
  const row = !id ? null : kind === 'types' ? await repo.lockType(id, conn) : kind === 'changes' ? await repo.lockChange(id, conn) : kind === 'sets' ? await repo.lockSet(id, conn) : await repo.lockAccounts(id, conn);
  if (!row) throw notFound('That is not there any more. Load the page again.');
  if (row.status !== 'waiting') throw conflict('It is no longer waiting for approval. Load the page again.', 'STATUS_CHANGED');
  return row;
}

async function approve(kind, rawId, actor) {
  if (!KINDS[kind]) throw notFound('That is not there.');
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const row = await take(tx, kind, rawId);
    if (row.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
    if (kind === 'types') {
      await repo.updateType(row.id, { status: 'approved', decided_by: actor.userId, decided_at: repo.NOW }, conn);
      await record(tx, actor, 'claim_types', row.code, 'UPDATE', [set('status', 'approved', 'waiting')]);
    } else if (kind === 'changes') {
      const t = await repo.lockType(row.type_id, conn);
      await repo.decideChange(row.id, { status: 'approved', decided_by: actor.userId, decided_at: repo.NOW }, conn);
      await repo.updateType(t.id, { name: row.name, is_active: row.is_active }, conn);
      await record(tx, actor, 'claim_types', t.code, 'UPDATE', [set('name', row.name, t.name), set('active', row.is_active ? 'Yes' : 'No', t.is_active ? 'Yes' : 'No'), set('change', 'approved', 'waiting')]);
    } else if (kind === 'sets') {
      if (await repo.periodTaken(row.type_id, row.from_period, conn)) throw conflict(`Figures from ${periods.label(row.from_period)} are in force already. Reject these.`, 'ALREADY_POSTED');
      await repo.decideSet(row.id, { status: 'approved', approved_period: row.from_period, decided_by: actor.userId, decided_at: repo.NOW }, conn);
      await record(tx, actor, 'claim_sets', row.id, 'UPDATE', [set('status', 'approved', 'waiting'), set('from', periods.label(row.from_period))]);
    } else {
      await repo.putInForce(row, actor.userId, conn);
      await record(tx, actor, 'claim_fund_accounts', row.id, 'UPDATE', [set('status', 'approved', 'waiting')]);
    }
    return { id: row.id };
  });
}

async function reject(kind, rawId, body, actor) {
  if (!KINDS[kind]) throw notFound('That is not there.');
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const row = await take(tx, kind, rawId);
    if (row.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
    const v = { status: 'rejected', decided_by: actor.userId, decided_at: repo.NOW, reason };
    if (kind === 'types') await repo.updateType(row.id, v, conn);
    else if (kind === 'changes') await repo.decideChange(row.id, v, conn);
    else if (kind === 'sets') await repo.decideSet(row.id, v, conn);
    else await repo.rejectAccounts(row.id, actor.userId, reason, conn);
    await record(tx, actor, { types: 'claim_types', changes: 'claim_types', sets: 'claim_sets', accounts: 'claim_fund_accounts' }[kind], row.code || row.id, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: row.id };
  });
}

// ---- for the rest of the module ----

/** The figures of a type in force in a month: { set, addition, amountOf(rankId) } or null. */
async function inForce(typeId, period, conn = null) {
  const found = rules.inForce(await repo.approvedSets(typeId, conn), period);
  return found ? { ...found, amountOf: (rankId) => (found.amounts.has(rankId) ? money.parse(found.amounts.get(rankId)) : 0n) } : null;
}

module.exports = { all, accountOptions, enterType, changeType, enterSet, enterAccounts, approve, reject, inForce, KINDS, OWN };
