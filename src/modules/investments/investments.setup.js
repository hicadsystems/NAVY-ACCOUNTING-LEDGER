'use strict';

/*
 * What the register needs before anything is placed:
 *
 *   the accounts   for each fund, the four its investments post to: deposits, shares, interest and dividends. Entered by one
 *                  person and approved by another; a new set takes the place of the one in force. No code is written here
 *   the companies  the Stock List
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { readFields, readReason, throwIf, toId } = require('../../shared/request');
const repo = require('./investments.setup.repo');

const PARTS = Object.freeze({ deposit: 'Money Market Deposits', share: 'Shares', interest: 'Interest Received', dividend: 'Dividends Received' });
const OWN = 'You entered this, so another person must approve it.';
const NOT_SET = 'The accounts this fund’s investments post to are not set yet. Set them under Accounts first; a second person approves them.';

const shape = (s, user) => (s ? {
  id: s.id, status: s.status, enteredBy: person(s, 'entered_user'), enteredAt: s.entered_at, decidedBy: person(s, 'decided_user'), decidedAt: s.decided_at, reason: s.reason, own: s.entered_by === user.id,
  accounts: Object.fromEntries(Object.keys(PARTS).map((k) => [k, { id: s[`${k}_id`], code: s[`${k}_code`], name: s[`${k}_name`] }])),
} : null);

/** The fund's set in force, the one that waits, and the last answer when it was a rejection. */
async function accounts(fund, user) {
  const sets = await repo.sets(fund.id);
  const waiting = sets.find((s) => s.status === 'waiting');
  const choices = await repo.choices(fund.id);
  return {
    fund: fund.name, parts: PARTS,
    now: shape(sets.find((s) => s.status === 'approved'), user),
    waiting: shape(waiting, user),
    rejected: !waiting && sets.length && sets[0].status === 'rejected' ? shape(sets[0], user) : null,
    choices: Object.fromEntries(Object.keys(PARTS).map((k) => [k, choices.filter((a) => a.class === repo.PARTS[k]).map(({ id, code, name }) => ({ id, code, name }))])),
  };
}

const said = async (values, conn) => {
  const names = await repo.names(Object.values(values), conn);
  return Object.entries(PARTS).map(([k, label]) => ({ field: label, from: null, to: names.get(values[k]).code }));
};
const record = (tx, actor, fund, action, changes) => audit.record(tx, actor, { action, table: 'investment_accounts', recordId: fund.name, changes });

async function enterAccounts(fund, body, actor) {
  const allowed = await repo.choices(fund.id);
  const values = {};
  const errors = {};
  for (const [k, label] of Object.entries(PARTS)) {
    const id = toId(body && body[k]);
    if (allowed.some((a) => a.id === id && a.class === repo.PARTS[k])) values[k] = id;
    else errors[k] = `Choose the account for ${label}.`;
  }
  throwIf(errors);
  try {
    return await db.transaction(async (tx) => {
      const id = await repo.insertSet(fund.id, values, actor.userId, tx.connection);
      await record(tx, actor, fund, 'INSERT', [...await said(values, tx.connection), { field: 'status', from: null, to: 'waiting' }]);
      return { id };
    }, { attempts: 5 });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('Accounts for this fund already wait for approval. Approve or reject those first.', 'ALREADY_WAITING');
    throw err;
  }
}

async function hold(tx, fund, rawId, actor) {
  const id = toId(rawId);
  // the set in force first, always, so that what is posted and what is approved here never wait for each other
  await repo.lockCurrent(fund.id, tx.connection);
  const s = id ? await repo.lockSet(fund.id, id, tx.connection) : null;
  if (!s) throw notFound('Those accounts are not in this fund.');
  if (s.status !== 'waiting') throw conflict(`These accounts are ${s.status} already. Load the page again.`, 'STATUS_CHANGED');
  if (s.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN);
  return s;
}

async function approveAccounts(fund, rawId, actor) {
  return db.transaction(async (tx) => {
    const s = await hold(tx, fund, rawId, actor);
    const allowed = new Set((await repo.choices(fund.id, tx.connection)).map((a) => a.id));
    if (!Object.keys(PARTS).every((k) => allowed.has(s[`${k}_account_id`]))) throw conflict('One of these accounts can no longer be used. Reject them, and choose again.', 'ACCOUNT_CHANGED');
    await repo.replaceCurrent(fund.id, tx.connection);
    await repo.decide(s.id, fund.id, { status: 'approved', by: actor.userId }, tx.connection);
    await record(tx, actor, fund, 'UPDATE', [{ field: 'status', from: 'waiting', to: 'approved' }]);
    return { id: s.id };
  }, { attempts: 5 });
}

async function rejectAccounts(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return db.transaction(async (tx) => {
    const s = await hold(tx, fund, rawId, actor);
    await repo.decide(s.id, fund.id, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await record(tx, actor, fund, 'UPDATE', [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }]);
    return { id: s.id };
  }, { attempts: 5 });
}

// ---- the companies ----

const stockShape = (s) => ({ id: s.id, code: s.code, name: s.name, active: !!s.is_active, units: Number.parseInt(s.units, 10), cost: s.cost, holdings: Number.parseInt(s.holdings, 10) });
const stocks = async (fundIds) => (await repo.stocks(fundIds)).map(stockShape);

async function neverTwice(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw validationError('That code is already used.', { code: 'That code is already used.' });
    throw err;
  }
}

async function createStock(body, actor) {
  const { values, errors } = readFields(body, { code: ['The code', 10, true], name: ['The description', 150, true] });
  if (values.code && !errors.code && !/^[A-Za-z0-9][A-Za-z0-9.&/-]*$/.test(values.code)) errors.code = 'Use letters and digits, with no spaces.';
  throwIf(errors);
  values.code = values.code.toUpperCase();
  return neverTwice(() => db.transaction(async (tx) => {
    const id = await repo.insertStock(values, actor.userId, tx.connection);
    await audit.record(tx, actor, { action: 'INSERT', table: 'investment_stocks', recordId: values.code, after: await repo.stock(id, tx.connection) });
    return { id };
  }));
}

/** Its description, and whether it can still be bought. The code stays. */
async function updateStock(rawId, body, actor) {
  const id = toId(rawId);
  const { values, errors } = readFields(body, { name: ['The description', 150, true] });
  throwIf(errors);
  return db.transaction(async (tx) => {
    const before = id ? await repo.lockStock(id, tx.connection) : null;
    if (!before) throw notFound('That company is not in the list.');
    await repo.updateStock(id, { name: values.name, is_active: body.active === false ? 0 : 1 }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'investment_stocks', recordId: before.code, before, after: await repo.stock(id, tx.connection) });
    return { id };
  });
}

module.exports = { PARTS, NOT_SET, accounts, enterAccounts, approveAccounts, rejectAccounts, stocks, createStock, updateStock };
