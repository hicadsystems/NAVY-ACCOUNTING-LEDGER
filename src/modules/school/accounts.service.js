'use strict';

/*
 * School Administration, Accounts: the fund the school belongs to and the accounts it posts to. One person enters them and
 * another approves; a new set takes the place of the one in force. No fund and no code is written in the program: until a
 * set is approved nothing that posts can be approved, and NOT_SET says why.
 *
 * Two of the parts are main accounts. Under them the program opens an account for each school, at its first charge, and one
 * for each student, when the claim is granted (opened below), so that the ledger itself says what each school owes and what
 * is left of each claim. Once anything stands posted the fund and these two stay; the other four may still be changed, for
 * what is posted from then on.
 *
 * Whoever changes the school's money begins with hold(): one row, held to the end of the transaction, so that everything of
 * the school goes one after the other. Then their own rows, then the ledger's.
 */
const audit = require('../../shared/audit');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound } = require('../../shared/errors');
const { readReason, throwIf, toId } = require('../../shared/request');
const chart = require('../chart/chart.service');
const documents = require('../documents/documents.service');
const ledger = require('../ledger/ledger.api');
const { bankAccounts } = require('../investments/investments.repo');
const repo = require('./accounts.repo');

const PARTS = Object.freeze({
  bank: 'Bank', due: 'Premiums Due', premium: 'Premium Income', held: 'Money Held', cost: 'Claims', claim: 'Claim Balances',
});
const ONE_FOR_EACH = Object.freeze({ due: 'an account for each school', claim: 'an account for each student on claim' });
const NOT_SET = 'The fund and the accounts of the school are not set yet. Set them under School Administration, Accounts; a second person approves them. Nothing can be posted before.';
const SAME_PERSON = 'You entered this, so another person must approve it.';
const NAME_MOST = 150;

// ---- what is posted, for the page ----

const WHEN = Object.freeze([
  ['Initiate Term or New Session Processing', 'due', 'premium'], ['Payment Update', 'bank', 'due'], ['Money received that no charge takes', 'bank', 'held'],
  ['Initiate Claim or Claim Upload', 'cost', 'claim'], ['Claim School Reimbursement or Reimbursement Upload', 'claim', 'bank'],
]);

const shape = (s, user) => (s ? {
  id: s.id, status: s.status, fundId: s.fund_id, fund: s.fund_name, enteredBy: person(s, 'entered_user'), enteredAt: s.entered_at, decidedBy: person(s, 'decided_user'), decidedAt: s.decided_at, reason: s.reason, own: s.entered_by === user.id,
  accounts: Object.fromEntries(Object.keys(PARTS).map((k) => [k, { id: s[`${k}_id`], code: s[`${k}_code`], name: s[`${k}_name`] }])),
} : null);

/** The set in force, the one that waits, the last answer when it was a rejection, and what each part is for. */
async function accounts(user) {
  const sets = await repo.sets();
  const waiting = sets.find((s) => s.status === 'waiting');
  const last = [...sets].sort((a, b) => b.id - a.id)[0];
  return {
    parts: PARTS, forEach: ONE_FOR_EACH, when: WHEN.map(([what, debit, credit]) => ({ what, debit, credit })), funds: await repo.funds(), fixed: await repo.stands(),
    now: shape(sets.find((s) => s.status === 'approved'), user), waiting: shape(waiting, user), rejected: !waiting && last && last.status === 'rejected' ? shape(last, user) : null,
  };
}

/** What each part may be, of one fund: { bank: [{ id, code, name }], ... }. */
async function choices(rawFund, conn = null) {
  const fund = (await repo.funds(conn)).find((f) => f.id === toId(rawFund));
  if (!fund) throw notFound('Choose the fund from the list.');
  const [banks, accts, mains] = [await bankAccounts(fund.id, conn), await repo.choices(fund.id, conn), await repo.mainChoices(conn)];
  const of = (k) => (k === 'bank' ? banks : (repo.PARTS[k].table === 'accounts' ? accts : mains).filter((a) => a.class === repo.PARTS[k].class));
  return { fund: fund.name, choices: Object.fromEntries(Object.keys(PARTS).map((k) => [k, of(k).map(({ id, code, name }) => ({ id, code, name }))])) };
}

// ---- entering and approving ----

const record = (tx, actor, action, changes) => audit.record(tx, actor, { action, table: 'school_account_sets', recordId: 'School', changes });

/** The fund and the two main accounts of a set, against the one in force when something stands posted. */
async function assertFixed(v, now, conn) {
  if (!now || !(await repo.stands(conn))) return {};
  const errors = {};
  const stays = 'The school has posted already, so this stays.';
  if (v.fund !== now.fund_id) errors.fund = stays;
  if (v.due !== now.due_main_id) errors.due = stays;
  if (v.claim !== now.claim_main_id) errors.claim = stays;
  return errors;
}

async function enter(body, actor) {
  try {
    return await ledger.transaction(async (tx) => {
      const conn = tx.connection;
      await repo.desk(conn);
      const errors = {};
      const v = { fund: toId(body && body.fund) };
      const offered = (await repo.funds(conn)).some((f) => f.id === v.fund) ? (await choices(v.fund, conn)).choices : null;
      if (!offered) errors.fund = 'Choose the fund.';
      const said = [];
      for (const [k, label] of Object.entries(PARTS)) {
        const chosen = offered && offered[k].find((a) => a.id === toId(body && body[k]));
        if (chosen) { v[k] = chosen.id; said.push({ field: label, from: null, to: chosen.code }); } else errors[k] = `Choose the account for ${label}.`;
      }
      throwIf(errors);
      throwIf(await assertFixed(v, await repo.current(conn), conn));
      const id = await repo.insertSet(v.fund, v, actor.userId, conn);
      await record(tx, actor, 'INSERT', [{ field: 'fund', from: null, to: (await repo.funds(conn)).find((f) => f.id === v.fund).name }, ...said, { field: 'status', from: null, to: 'waiting' }]);
      return { id };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('Accounts already wait for approval. Approve or reject those first.', 'ALREADY_WAITING');
    throw err;
  }
}

async function holdSet(tx, rawId, actor) {
  await repo.desk(tx.connection);
  const s = toId(rawId) ? await repo.lockSet(toId(rawId), tx.connection) : null;
  if (!s) throw notFound('Those accounts are not there.');
  if (s.status !== 'waiting') throw conflict(`These accounts are ${s.status} already. Load the page again.`, 'STATUS_CHANGED');
  if (s.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', SAME_PERSON);
  return s;
}

async function approve(rawId, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const s = await holdSet(tx, rawId, actor);
    const v = { fund: s.fund_id, ...Object.fromEntries(Object.keys(PARTS).map((k) => [k, s[repo.PARTS[k].column]])) };
    const offered = (await repo.funds(conn)).some((f) => f.id === v.fund) ? (await choices(v.fund, conn)).choices : null;
    if (!offered || !Object.keys(PARTS).every((k) => offered[k].some((a) => a.id === v[k]))) throw conflict('The fund or one of these accounts can no longer be used. Reject them, and choose again.', 'ACCOUNT_CHANGED');
    if (Object.keys(await assertFixed(v, await repo.current(conn), conn)).length) throw conflict('The school has posted since these were entered, so the fund and the two main accounts stay. Reject them, and choose again.', 'ACCOUNT_CHANGED');
    await repo.replaceCurrent(conn);
    await repo.decide(s.id, { status: 'approved', by: actor.userId }, conn);
    await record(tx, actor, 'UPDATE', [{ field: 'status', from: 'waiting', to: 'approved' }]);
    return { id: s.id };
  });
}

async function reject(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const s = await holdSet(tx, rawId, actor);
    await repo.decide(s.id, { status: 'rejected', by: actor.userId, reason }, tx.connection);
    await record(tx, actor, 'UPDATE', [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }]);
    return { id: s.id };
  });
}

// ---- for everything of the school that posts ----

/** The first lock of whoever changes the school's money: { desk, set }, `set` being null until one is approved. */
async function hold(tx) {
  const desk = await repo.desk(tx.connection);
  return { desk, set: await repo.current(tx.connection) };
}

/** What an approval would post into: { set, open, seen, problem }. `seen` comes back with the approval, so that what is approved is what was shown. */
async function standing(conn = null) {
  const set = await repo.current(conn);
  if (!set) return { set: null, open: null, seen: 'none', problem: NOT_SET };
  if (!set.fund_active) return { set, open: null, seen: `${set.id}:none`, problem: `${set.fund_name} is no longer used, so nothing can be posted in it.` };
  const open = await ledger.openPeriod(set.fund_id, conn);
  const seen = `${set.id}:${open || 'none'}`;
  return { set, open, seen, problem: open ? null : `${set.fund_name} has no open month, so nothing can be posted in it.` };
}

/** For an approval, after hold(): the standing, or the refusal it is; with the month held open. */
async function toPost(tx, seen) {
  const s = await standing(tx.connection);
  if (!s.set) throw conflict(NOT_SET, 'ACCOUNTS_NOT_SET');
  if (s.problem) throw conflict(s.problem, 'PERIOD_NOT_OPEN');
  if (seen !== undefined && String(seen ?? '') !== s.seen) throw conflict('The open month or the accounts changed after you opened this. Load the page again and look at what it posts first.', 'WHAT_IS_POSTED_CHANGED');
  await ledger.holdOpenPeriod(tx, s.set.fund_id, s.open);
  return s;
}

/** The account of each of these under a main account, opened now for those who have none: Map(id -> account id). */
async function open(tx, actor, mainId, whose, rows) {
  const have = await repo.opened(mainId, whose, rows.map((r) => r.id), tx.connection);
  for (const r of rows) {
    if (have.has(r.id)) continue;
    const { id: accountId } = await chart.openAccount(tx, actor, { mainId, name: r.name.slice(0, NAME_MOST) });
    await repo.keepOpened({ accountId, mainId, [whose === 'school_id' ? 'schoolId' : 'studentId']: r.id }, actor.userId, tx.connection);
    have.set(r.id, accountId);
  }
  return have;
}
/** `schools`: [{ id, name }]. */
const schoolAccounts = (tx, actor, set, schools) => open(tx, actor, set.due_main_id, 'school_id', schools.map((s) => ({ id: s.id, name: `Premiums Due: ${s.name}` })));
/** `students`: [{ id, name, reg }]. */
const claimAccounts = (tx, actor, set, students) => open(tx, actor, set.claim_main_id, 'student_id', students.map((s) => ({ id: s.id, name: `Claim: ${s.reg} ${s.name}` })));

/** Posts one document of the school: { id, number }. `d`: { reference, narration, sourceKey, enteredBy, enteredAt, lines }. */
async function post(tx, actor, set, d) {
  const date = await documents.dayInOpenMonth(set.fund_id, tx.connection);
  const lines = d.lines.map((l) => ({ debit: '0.00', credit: '0.00', memo: '', ...l }));
  return documents.createPosted(tx, actor, { fundId: set.fund_id, kind: 'school', date, ...d, reference: d.reference.slice(0, 50), narration: d.narration.slice(0, 200), lines });
}

/** The lines of a posting as the page shows them before it is approved: [{ code, name, debit, credit }]. A line without an accountId says itself what it is. */
async function shown(lines, conn = null) {
  const found = await repo.names([...new Set(lines.map((l) => l.accountId).filter(Boolean))], conn);
  return lines.map((l) => {
    const a = found.get(l.accountId);
    return { code: a ? a.code : l.code, name: a ? a.name : l.name, debit: l.debit || '0.00', credit: l.credit || '0.00' };
  });
}
const monthOf = (code) => (code ? periods.label(code) : null);

module.exports = { PARTS, NOT_SET, SAME_PERSON, accounts, choices, enter, approve, reject, hold, standing, toPost, schoolAccounts, claimAccounts, post, shown, monthOf };
