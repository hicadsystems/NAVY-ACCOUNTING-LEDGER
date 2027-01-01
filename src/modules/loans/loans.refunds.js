'use strict';

/*
 * Loan Refund: money a member was deducted above what their loans came to, given back to them by cheque. Approving it posts one document,
 * a payment:
 *
 *   debit    the member's loan account     the amount
 *   credit   the fund's bank account       the amount
 *
 * All of what is in credit, or a part; never more than stands there less what already waits to be refunded. Not while a loan of the member
 * in that fund is owed, or is entered or approved and not yet paid out: that loan takes the money up. All of it is asked when the refund
 * is entered and again, with the member held, when it is approved.
 *
 * The refund is taken from the receipts that stand above, the oldest first, and they count without it from then on (loans.divide.js). So
 * they cannot be reversed while it stands (mayGiveBack of loans.money.js). Reversed, the money is in credit again; that is refused
 * while the member owes on a loan paid out since, which would take it.
 *
 * Order of the locks: the fund's waiting payments, its waiting refunds, the member's loan account, the loans, then the ledger's own.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { conflict, validationError } = require('../../shared/errors');
const { toId, readFields, throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const { bankAccounts } = require('../investments/investments.repo');
const rules = require('./loans.rules');
const receipts = require('./loans.money.repo');
const setup = require('./loans.setup.repo');
const repo = require('./loans.posted.repo');
const refunds = require('./loans.refunds.repo');
const { hold, reckon } = require('./loans.money');
const { readAmount, readDate } = require('./loans.work');
const { USED } = require('./loans.payments');
const { machine, set } = require('./loans.posted');

const TABLE = 'loan_refunds';
const least = (a, b) => (a < b ? a : b);

/** Why the money is not given back while this loan is there. */
const STANDS = { waiting: 'is entered and waits for approval', approved: 'is approved and not paid yet', paying: 'is approved and its payment waits' };
const why = (l) => (l.status === 'paid' ? `${l.type_name} ${l.application_number} still owes ${money.format(money.parse(l.owed))}, so nothing is refunded.` : `${l.type_name} ${l.application_number} ${STANDS[l.status]}: it takes this money up.`);

/** What may be given back to a member now, the member held when it is asked in a transaction: { credit, others, free, loan }. `before`: only refunds entered before this one count. */
async function free(fundId, memberId, waiting, { before = Infinity, held = null, conn = null } = {}) {
  const [s] = held || await refunds.inCredit({ fundIds: [fundId], memberId }, 1, 0, conn);
  const credit = s ? money.parse(s.in_credit) : 0n;
  const others = waiting.filter((r) => r.member_id === memberId && r.id < before).reduce((t, r) => money.add(t, money.parse(r.amount)), 0n);
  return { credit, others, free: credit > others ? credit - others : 0n, loan: await refunds.blocking(fundId, memberId, conn) };
}
const tooMuch = (f) => `${money.format(f.credit)} stands in credit${f.others > 0n ? ` and ${money.format(f.others)} of it already waits to be refunded` : ''}: no more than ${money.format(f.free)} can be refunded.`;

async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loan_refunds_cheque/.test(err.sqlMessage || err.message)) throw validationError(USED, { chequeNumber: USED });
    throw err;
  }
}

/** body: { memberId, amount, bankAccountId, chequeNumber, chequeDate }. */
async function enter(fund, body, actor) {
  const { values, errors } = readFields(body, { chequeNumber: ['The cheque number', 20, true] });
  if (values.chequeNumber && !errors.chequeNumber && !/^\d{6}$/.test(values.chequeNumber)) errors.chequeNumber = 'Give the 6 digits of the cheque number.';
  const memberId = toId(body && body.memberId);
  const member = memberId ? await refunds.member(memberId) : null;
  if (!member) errors.memberId = 'Choose the member.';
  const amount = readAmount(body && body.amount, 'amount', errors);
  const chequeDate = readDate(body && body.chequeDate, 'chequeDate', 'the cheque date', errors);
  if (chequeDate && !rules.postingDate(chequeDate, fund.period)) errors.chequeDate = `This is after ${periods.label(fund.period)}, the fund’s open month.`;
  const bank = (await bankAccounts(fund.id)).find((a) => a.id === toId(body && body.bankAccountId));
  if (!bank) errors.bankAccountId = 'Choose one of the fund’s bank accounts.';
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const waiting = await refunds.lockWaiting(fund.id, conn);
    const f = await free(fund.id, member.id, waiting, { held: await hold(tx, fund.id, [member.id]), conn });
    if (f.loan) throw conflict(why(f.loan), 'LOAN_TAKES_IT');
    if (money.parse(amount) > f.free) throw validationError(tooMuch(f), { amount: tooMuch(f) });
    if (await repo.chequeUsed(bank.id, values.chequeNumber, conn)) throw validationError(USED, { chequeNumber: USED });
    const label = member.service_number.slice(0, 60);
    const id = await repo.insert(TABLE, { fund_id: fund.id, member_id: member.id, label, bank_account_id: bank.id, cheque_number: values.chequeNumber, cheque_date: chequeDate, amount, entered_by: actor.userId }, conn);
    await flow.record(tx, actor, { label }, 'INSERT', [set('refund', amount), set('member', member.full_name), set('bank account', bank.name), set('cheque', values.chequeNumber), set('cheque date', chequeDate), set('status', 'waiting')]);
    return { id };
  }));
}

/** What approving posts now, and what the bank and the member's account hold after it. */
async function willPost(p, conn = null, tx = null) {
  const waiting = tx ? await refunds.lockWaiting(p.fund_id, conn) : null;
  const held = tx ? await hold(tx, p.fund_id, [p.member_id]) : null;
  const others = waiting || await refunds.waitingOf(p.fund_id, p.member_id);
  const f = await free(p.fund_id, p.member_id, others, { before: p.id, held, conn });
  const [member, fund, open] = [await refunds.member(p.member_id, conn), await setup.fund(p.fund_id, conn), await ledger.openPeriod(p.fund_id, conn)];
  const inBank = money.parse(await ledger.balance({ fundId: p.fund_id, accountId: p.bank_account_id }, conn));
  const amount = money.parse(p.amount);
  const date = open ? rules.postingDate(p.cheque_date, open) : null;
  const { code: bankCode, name: bankName } = (await repo.names([p.bank_account_id], conn)).get(p.bank_account_id);
  const bank = { code: bankCode, name: bankName };
  const [code, problem] = !fund.loan_main_id ? ['NO_CONTROL_ACCOUNT', `${fund.name} has no loan account on Fund Type, so nothing can be posted.`]
    : !open ? ['PERIOD_NOT_OPEN', `${fund.name} has no open month, so nothing can be posted in it.`]
      : !date ? ['PERIOD_NOT_OPEN', `The cheque date is after ${periods.label(open)}, the open month.`]
        : f.loan ? ['LOAN_TAKES_IT', why(f.loan)]
          : amount > f.free ? ['MORE_THAN_IN_CREDIT', tooMuch(f)]
            : amount > inBank ? ['NOT_ENOUGH_IN_BANK', `${bank.name} holds ${money.format(inBank)}, and this pays ${money.format(amount)}.`] : [null, null];
  return {
    seen: `${open || 'none'}:${money.toDecimal(f.credit)}`, open, month: open ? periods.label(open) : null, date, late: !!date && date !== p.cheque_date, member, problem, code, held: money.toDecimal(inBank), short: code === 'NOT_ENOUGH_IN_BANK' ? money.toDecimal(amount - inBank) : null,
    after: problem ? null : { bank: money.toDecimal(inBank - amount), credit: money.toDecimal(f.credit - amount) },
    lines: [{ code: '', name: `Loan account, ${member.full_name}`, debit: p.amount, credit: '0.00' }, { ...bank, debit: '0.00', credit: p.amount }],
  };
}

async function post(tx, actor, p, shown) {
  const conn = tx.connection;
  const accounts = await ledger.openMemberAccounts(tx, actor, { fundId: p.fund_id, memberIds: [p.member_id], type: 'loan' });
  const cheque = `Cheque ${p.cheque_number}`;
  let left = money.parse(p.amount);
  const parts = [];
  for (const r of await refunds.above(p.fund_id, p.member_id, conn)) {
    const part = least(left, money.parse(r.amount));
    if (part > 0n) parts.push({ receiptId: r.receipt_id, amount: money.toDecimal(part) });
    left -= part;
  }
  if (left > 0n) throw conflict('The register does not have the money that stands in credit. Run loans:check.', 'REGISTER_DIFFERS');
  await refunds.insertParts(p.id, parts, conn);
  const made = await documents.createPosted(tx, actor, {
    fundId: p.fund_id, kind: 'payment', date: shown.date, reference: cheque, narration: rules.narration(`Loan money above what was owed, refunded to ${shown.member.full_name}`, p.cheque_date, shown.date), sourceKey: `loan-refund:${p.id}`, enteredBy: p.entered_by, enteredAt: p.entered_at,
    lines: [{ accountId: accounts.get(p.member_id), debit: p.amount, credit: '0.00', memo: 'Loan refund' }, { accountId: p.bank_account_id, debit: '0.00', credit: p.amount, memo: cheque }],
  });
  await reckon(tx, p.fund_id, [p.member_id]);
  return { id: made.id, number: made.number, values: { receipts_before: await receipts.newestReceipt(p.fund_id, p.member_id, conn) } };
}

/** The money stands in credit again, so nothing may be owed that would take it. */
async function mayReverse(tx, p) {
  await hold(tx, p.fund_id, [p.member_id]);
  const l = await refunds.blocking(p.fund_id, p.member_id, tx.connection);
  if (l && l.status === 'paid') throw conflict(`${l.type_name} ${l.application_number}, paid out since, owes ${money.format(money.parse(l.owed))} and would take this money, so the refund cannot be reversed. Record what the member brings back as a repayment of that loan.`, 'LATER_LOAN');
}

const flow = machine({
  table: TABLE, log: TABLE, labelOf: (p) => p.label, notThere: 'That refund is not in this fund.', willPost, post, mayReverse,
  before: (tx, fund) => repo.lockWaiting(fund.id, tx.connection),
  async reversed(tx, actor, p) {
    await refunds.giveUpParts(p.id, tx.connection);
    await reckon(tx, p.fund_id, [p.member_id]);
  },
});

module.exports = { ...flow, TABLE, enter, willPost, why };
