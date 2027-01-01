'use strict';

/*
 * Opening balances worked out from payroll's history by the load of the old records (scripts/import/steps/opening.js): a batch for each
 * fund that waits on Open Balance as an uploaded file does, with
 *
 *   member    each member's contributions and what they owe on loans, on their own accounts
 *   unnamed   one sum for the numbers that are no member's
 *   office    what the accounts office adds on the page while the batch waits: banks, investments, what else is owed
 *   own       the fund's own balance: what is left, worked out again at every change, so that the two sides are always equal
 *
 *   bring(tx, actor, { fund, name, rows, loans, unnamed, hash })   enters it, or puts newer figures in the place of those that wait:
 *                                                                 { id, done: 'added' | 'here' | 'replaced' | 'loaded' | 'file' }
 *   add(fund, body, actor)   remove(fund, lineId, body, actor)    a line of the office's
 *   loansOf(openingId, conn)                                      the loans the register gets when it is approved
 *
 * Nobody who entered it, replaced it or added to it approves it (opening_hands).
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { toId } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const repo = require('./opening.repo');

const CHANGED = 'Someone else changed these balances after you opened them. Load the page again.';
const ROW = Object.freeze({ own: 1, unnamed: 2, office: 10, member: 1000 }); // where each part's lines start; a fund has far under 900 accounts to add
const MOST = 64000; // members' balances in a fund: one posting holds 65,000 lines (ledger.service.js), and the office's come to these
const set = (field, to, from = null) => ({ field, from, to });
const sides = (kobo) => (kobo > 0n ? { debit: money.toDecimal(kobo), credit: '0.00' } : { debit: '0.00', credit: money.toDecimal(-kobo) });

/** The fund's own balance again, and the total of each side: the surplus account takes what is left. */
async function balance(tx, fund, openingId) {
  const conn = tx.connection;
  await repo.removeParts(openingId, ['own'], conn);
  const t = await repo.sums(openingId, conn);
  const [debit, credit] = [money.parse(t.debit), money.parse(t.credit)];
  if (debit !== credit) await repo.insertLines(openingId, [{ rowNumber: ROW.own, accountId: fund.surplusId, part: 'own', ...sides(credit - debit) }], conn);
  const total = money.toDecimal(debit > credit ? debit : credit);
  await repo.touch(openingId, total, conn);
  return total;
}

async function bring(tx, actor, { fund, name, rows, loans, unnamed, hash }) {
  const conn = tx.connection;
  await ledger.holdOpenPeriod(tx, fund.id, fund.period);
  const before = await repo.lockLive(fund.id, conn);
  if (before && before.status === 'loaded') return { id: before.id, done: 'loaded' };
  if (before && before.origin !== 'payroll') return { id: before.id, done: 'file' };
  if (before && before.figures_hash === hash) return { id: before.id, done: 'here' };

  for (const type of ['contribution', 'loan']) {
    const of = rows.filter((r) => r.type === type);
    const ids = of.length ? await ledger.openMemberAccounts(tx, actor, { fundId: fund.id, memberIds: of.map((r) => r.memberId), type }) : new Map();
    for (const r of of) r.accountId = ids.get(r.memberId);
  }
  let id = before && before.id;
  if (before) {
    await repo.removeParts(id, ['member', 'unnamed'], conn);
    await repo.removeLoans(id, conn);
    await repo.renew(id, { name, hash }, conn);
  } else id = await repo.insert({ fundId: fund.id, fileName: name, origin: 'payroll', hash, total: '0.00', enteredBy: actor.userId }, conn);
  if (unnamed && unnamed.amount > 0n) {
    if (await repo.hasAccount(id, unnamed.accountId, conn)) throw conflict('The account for the numbers that are no member’s was also added on Open Balance. Take it out there first.', 'ACCOUNT_TWICE');
    await repo.insertLines(id, [{ rowNumber: ROW.unnamed, accountId: unnamed.accountId, part: 'unnamed', ...sides(-unnamed.amount) }], conn);
  }
  await repo.insertLines(id, rows.map((r, i) => ({ rowNumber: ROW.member + i, accountId: r.accountId, part: 'member', ...sides(r.type === 'loan' ? r.amount : -r.amount) })), conn);
  await repo.insertLoans(id, loans, conn);
  const total = await balance(tx, fund, id);
  await repo.addHand(id, actor.userId, conn);
  await audit.record(tx, actor, {
    action: before ? 'UPDATE' : 'INSERT', table: 'opening_balances', recordId: fund.code,
    changes: [set('from', name, before ? before.file_name : null), set('members’ balances', rows.length), set('loans', loans.length), set('total', total, before ? before.total : null), ...(before ? [] : [set('status', 'waiting')])],
  });
  return { id, done: before ? 'replaced' : 'added' };
}

// ---- what the office adds ----

/** The batch of payroll's that waits, held, as the person last saw it. */
async function take(tx, fund, body) {
  const o = await repo.lockLive(fund.id, tx.connection);
  if (!o || o.status !== 'waiting' || o.origin !== 'payroll') throw conflict('These opening balances do not wait any more. Load the page again.', 'STATUS_CHANGED');
  if (toId(body && body.version) !== o.version) throw conflict(CHANGED, 'STATUS_CHANGED');
  return o;
}
async function fundOf(fund, conn) {
  const own = await repo.fundAccounts(fund.id, conn);
  return { ...fund, surplusId: own.surplus_account_id };
}

/** body: { accountId, side: debit | credit, amount, version }. */
async function add(fund, body, actor) {
  const errors = {};
  const accountId = toId(body && body.accountId);
  const side = body && body.side;
  let kobo = null;
  if (!accountId) errors.account = 'Choose the account.';
  if (!['debit', 'credit'].includes(side)) errors.side = 'Choose Debit or Credit.';
  try { kobo = money.parse(String((body && body.amount) ?? '')); } catch (_) { errors.amount = 'Give the amount in digits, with at most two decimals.'; }
  if (kobo !== null && kobo <= 0n) errors.amount = 'Give an amount above zero. A balance on the other side is the other choice above.';
  if (Object.keys(errors).length) throw validationError('The account was not added.', errors);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await ledger.holdOpenPeriod(tx, fund.id, fund.period);
    const o = await take(tx, fund, body);
    const own = await fundOf(fund, conn);
    const a = await repo.ordinary(fund.id, accountId, conn);
    const wrong = !a || !a.of_fund ? `This is not an account of ${fund.name}.`
      : !a.active ? 'This account is inactive.'
        : a.id === own.surplusId ? 'This is the fund’s own balance, which is worked out: it is what is left after all the others.'
          : await repo.hasAccount(o.id, a.id, conn) ? 'This account is in these balances already. Take it out first to change it.' : '';
    if (wrong) throw validationError(wrong, { account: wrong });
    await repo.insertLines(o.id, [{ rowNumber: await repo.nextRow(o.id, ROW.office, ROW.member, conn), accountId: a.id, part: 'office', by: actor.userId, ...sides(side === 'debit' ? kobo : -kobo) }], conn);
    const total = await balance(tx, own, o.id);
    await repo.addHand(o.id, actor.userId, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'opening_balances', recordId: fund.code, changes: [set('account added', `${a.code}, ${money.toDecimal(kobo)} ${side}`), set('total', total, o.total)] });
    return { added: true };
  });
}

async function remove(fund, rawId, body, actor) {
  const id = toId(rawId);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const o = await take(tx, fund, body);
    const l = id ? await repo.officeLine(o.id, id, conn) : null;
    if (!l) throw notFound('That account is not among those the office added.');
    await repo.removeLine(l.id, conn);
    const total = await balance(tx, await fundOf(fund, conn), o.id);
    await repo.addHand(o.id, actor.userId, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'opening_balances', recordId: fund.code, changes: [set('account taken out', null, `${l.code}, ${l.debit === '0.00' ? `${l.credit} credit` : `${l.debit} debit`}`), set('total', total, o.total)] });
    return { removed: true };
  });
}

/** As loans.api.js bringInAll takes them. */
const loansOf = async (openingId, conn) => (await repo.loans(openingId, conn)).map((l) => ({
  memberId: l.member_id, typeId: l.type_id, number: l.number, amount: l.amount, rate: l.rate, months: l.months, owed: l.owed, effectiveOn: l.effective_on, firstPeriod: l.first_period, batch: l.batch, remarks: l.remarks,
}));

module.exports = { bring, add, remove, loansOf, CHANGED, MOST };
