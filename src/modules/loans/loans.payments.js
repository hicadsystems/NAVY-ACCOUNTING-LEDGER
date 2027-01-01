'use strict';

/*
 * Batch Approval: one cheque or transfer pays out the loans ticked, all of the fund. Approving it posts one document, a payment:
 *
 *   debit    each member's loan account     the amount and the whole interest
 *   credit   the fund's bank account        the amounts
 *   credit   the fund's interest account    the interest
 *
 * The rate of each loan is looked up once more, on its effective date, and is then the loan's for its life. The bank account has to hold
 * the batch (LN7). The first deduction is of the month after the cheque date. A payment is reversed whole, and only while nothing has
 * been repaid on any loan in it (LN11); its loans are then reversed too, and one that is still wanted is entered again.
 *
 * Order of the locks: the fund's waiting payments, the payment, the members' loan accounts, the loans, then the ledger's own.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { conflict, validationError } = require('../../shared/errors');
const { toId, readFields, throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const { bankAccounts } = require('../investments/investments.repo');
const rules = require('./loans.rules');
const loans = require('./loans.repo');
const receipts = require('./loans.money.repo');
const setup = require('./loans.setup.repo');
const repo = require('./loans.posted.repo');
const { rateFor, termsOf } = require('./loans.assess');
const { hold, reckon } = require('./loans.money');
const { readDate, BATCH } = require('./loans.work');
const { machine, set } = require('./loans.posted');

const MOST_LOANS = 2000;
const TABLE = 'loan_payments';
const USED = 'That cheque number is already on another payment or refund from this bank account.';
const sum = (rows, key) => rows.reduce((t, r) => money.add(t, money.parse(r[key])), 0n);

/** The loans with their terms as they are now: [{ ...loan, ...terms }]. */
async function withTerms(rows, conn = null) {
  const types = new Map();
  const out = [];
  for (const l of rows) {
    if (!types.has(l.type_id)) types.set(l.type_id, await setup.type(l.type_id, conn));
    const rate = await rateFor(types.get(l.type_id), l.effective_on, conn);
    const { last, ...terms } = termsOf(l.amount, rate.rate, l.months);
    out.push({ ...l, ...terms });
  }
  return out;
}

/** What approving posts now. The lines name the members' accounts together; the document has one for each loan. */
async function willPost(p, conn = null) {
  const fund = await setup.fund(p.fund_id, conn);
  const open = await ledger.openPeriod(p.fund_id, conn);
  const rows = await withTerms(await repo.paymentLoans(p.id, conn), conn);
  const [amount, interest] = [sum(rows, 'amount'), sum(rows, 'interest')];
  const held = money.parse(await ledger.balance({ fundId: p.fund_id, accountId: p.bank_account_id }, conn));
  const names = await repo.names([p.bank_account_id, fund.interest_account_id], conn);
  const of = (id) => ({ code: names.get(id).code, name: names.get(id).name });
  const [bank, date] = [of(p.bank_account_id), open ? rules.postingDate(p.cheque_date, open) : null];
  const problem = !fund.loan_main_id ? `${fund.name} has no loan account on Fund Type, so nothing can be posted.`
    : !open ? `${fund.name} has no open month, so nothing can be posted in it.`
      : !date ? `The cheque date is after ${periods.label(open)}, the open month.`
        : amount > held ? `${bank.name} holds ${money.format(held)}, and this pays ${money.format(amount)}.` : null;
  return {
    seen: `${open || 'none'}:${fund.interest_account_id}:${money.toDecimal(interest)}`, open, month: open ? periods.label(open) : null, date, late: !!date && date !== p.cheque_date, rows, fund,
    problem, code: open && date && amount > held ? 'NOT_ENOUGH_IN_BANK' : !fund.loan_main_id ? 'NO_CONTROL_ACCOUNT' : 'PERIOD_NOT_OPEN', held: money.toDecimal(held), short: amount > held ? money.toDecimal(amount - held) : null,
    lines: [
      { code: '', name: `Members’ loan accounts, ${rows.length}`, debit: money.toDecimal(amount + interest), credit: '0.00' }, { ...bank, debit: '0.00', credit: money.toDecimal(amount) },
      ...(interest > 0n ? [{ ...of(fund.interest_account_id), debit: '0.00', credit: money.toDecimal(interest) }] : []),
    ],
  };
}

async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loan_payments_cheque/.test(err.sqlMessage || err.message)) throw validationError(USED, { chequeNumber: USED });
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loan_payment_items_live/.test(err.sqlMessage || err.message)) throw conflict('One of these loans is in another payment now. Load the page again.', 'STATUS_CHANGED');
    throw err;
  }
}

/** body: { loanIds, batch, bankAccountId, chequeNumber, chequeDate }. A single loan needs no batch: its application number names the payment. */
async function enter(fund, body, actor) {
  const { values, errors } = readFields(body, { batch: ['The batch number', 20, false], chequeNumber: ['The cheque number', 20, true] });
  const ids = [...new Set((Array.isArray(body && body.loanIds) ? body.loanIds : []).map(toId).filter(Boolean))];
  if (!ids.length) errors.loanIds = 'Tick at least one loan.';
  if (ids.length > MOST_LOANS) errors.loanIds = `A payment holds at most ${MOST_LOANS} loans.`;
  if (values.chequeNumber && !errors.chequeNumber && !/^\d{6}$/.test(values.chequeNumber)) errors.chequeNumber = 'Give the 6 digits of the cheque number.';
  if (values.batch && !errors.batch && !BATCH.test(values.batch)) errors.batch = 'Use letters, digits, spaces and . / - only.';
  if (ids.length > 1 && !values.batch) errors.batch = 'Give the batch a number.';
  const chequeDate = readDate(body && body.chequeDate, 'chequeDate', 'the cheque date', errors);
  if (chequeDate && !rules.postingDate(chequeDate, fund.period)) errors.chequeDate = `This is after ${periods.label(fund.period)}, the fund’s open month.`;
  const bank = (await bankAccounts(fund.id)).find((a) => a.id === toId(body && body.bankAccountId));
  if (!bank) errors.bankAccountId = 'Choose one of the fund’s bank accounts.';
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    if (await repo.chequeUsed(bank.id, values.chequeNumber, conn)) throw validationError(USED, { chequeNumber: USED });
    const rows = await withTerms(await loans.lockMany(fund.id, ids, conn), conn);
    if (rows.length !== ids.length) throw conflict('One of these loans is not in this fund. Load the page again.', 'STATUS_CHANGED');
    const other = rows.find((l) => l.status !== 'approved');
    if (other) throw conflict(`${other.full_name}’s loan is ${rules.STATUSES[rules.standing(other)].label.toLowerCase()} now. Load the page again.`, 'STATUS_CHANGED');
    // the batch of a payment is the batch of every loan in it: a member is in one of a type once
    if (values.batch && rows.length > 1) {
      const twice = rows.find((l, i) => rows.findIndex((o) => o.member_id === l.member_id && o.type_id === l.type_id) !== i);
      if (twice) throw validationError(`${twice.full_name} has two loans of one type here. Pay them in two batches.`, { loanIds: 'A member has two loans of one type here.' });
    }
    const batch = values.batch || (rows.length === 1 ? rows[0].batch : '');
    const label = batch && (rows.length > 1 || values.batch) ? `Batch ${batch}` : rows[0].application_number;
    const id = await repo.insert(TABLE, { fund_id: fund.id, label, bank_account_id: bank.id, cheque_number: values.chequeNumber, cheque_date: chequeDate, loan_count: rows.length, amount: money.toDecimal(sum(rows, 'amount')), interest: money.toDecimal(sum(rows, 'interest')), entered_by: actor.userId }, conn);
    await repo.insertPaymentItems(id, ids, conn);
    await loans.update(ids, { status: 'paying', ...(batch ? { batch } : {}) }, conn);
    await flow.record(tx, actor, { label }, 'INSERT', [set('loans', rows.length), set('amount', money.toDecimal(sum(rows, 'amount'))), set('interest', money.toDecimal(sum(rows, 'interest'))), set('bank account', bank.name), set('cheque', values.chequeNumber), set('cheque date', chequeDate), set('status', 'waiting')]);
    return { id };
  }));
}

async function post(tx, actor, p, shown) {
  const conn = tx.connection;
  const memberIds = shown.rows.map((l) => l.member_id);
  await hold(tx, p.fund_id, memberIds);
  await loans.lockMany(p.fund_id, shown.rows.map((l) => l.loan_id), conn);
  const accounts = await ledger.openMemberAccounts(tx, actor, { fundId: p.fund_id, memberIds, type: 'loan' });
  const [amount, interest] = [sum(shown.rows, 'amount'), sum(shown.rows, 'interest')];
  const cheque = `Cheque ${p.cheque_number}`;
  const made = await documents.createPosted(tx, actor, {
    fundId: p.fund_id, kind: 'payment', date: shown.date, reference: cheque, narration: rules.narration(`Loans paid out, ${p.label}`, p.cheque_date, shown.date), sourceKey: `loan-payment:${p.id}`, enteredBy: p.entered_by, enteredAt: p.entered_at,
    lines: [
      ...shown.rows.map((l) => ({ accountId: accounts.get(l.member_id), debit: l.total, credit: '0.00', memo: `${l.type_name}, ${l.application_number}`.slice(0, 200) })),
      { accountId: p.bank_account_id, debit: '0.00', credit: money.toDecimal(amount), memo: cheque },
      ...(interest > 0n ? [{ accountId: shown.fund.interest_account_id, debit: '0.00', credit: money.toDecimal(interest), memo: 'Interest charged once' }] : []),
    ],
  });
  for (const l of shown.rows) {
    await loans.update(l.loan_id, {
      status: 'paid', paid_on: p.cheque_date, first_period: periods.next(rules.periodOf(p.cheque_date)), rate: l.rate, interest: l.interest, total: l.total, monthly: l.monthly, owed: l.total,
      receipts_before: await receipts.newestReceipt(p.fund_id, l.member_id, conn),
    }, conn);
  }
  await reckon(tx, p.fund_id, memberIds);
  return { id: made.id, number: made.number, values: { interest: money.toDecimal(interest) }, changes: p.interest !== money.toDecimal(interest) ? [set('interest', money.toDecimal(interest), p.interest)] : [] };
}

/** Nothing may be repaid on any loan in it. */
async function mayReverse(tx, p) {
  const rows = await repo.paymentLoans(p.id, tx.connection);
  await hold(tx, p.fund_id, rows.map((l) => l.member_id));
  const [paid] = await receipts.repaidSince(rows.map((l) => l.loan_id), tx.connection);
  if (!paid) return;
  const l = rows.find((r) => r.loan_id === paid.id);
  throw conflict(`${l.full_name} has repaid ${money.format(money.parse(paid.amount))} of ${paid.application_number}, so this cannot be reversed. Reverse what was repaid first.`, 'ALREADY_REPAID');
}

async function reversed(tx, actor, p) {
  const rows = await repo.paymentLoans(p.id, tx.connection);
  await loans.update(rows.map((l) => l.loan_id), { status: 'reversed', owed: '0.00', repaid_on: null, pause: null }, tx.connection);
  await repo.freePaymentItems(p.id, tx.connection);
  await reckon(tx, p.fund_id, rows.map((l) => l.member_id));
  return { changes: [set('loans', 'reversed', 'being repaid')] };
}

const flow = machine({
  table: TABLE, log: 'loan_payments', labelOf: (p) => p.label, notThere: 'That payment is not in this fund.', willPost, post, mayReverse, reversed, before: (tx, fund) => repo.lockWaiting(fund.id, tx.connection),
  async freed(tx, p) {
    const ids = (await repo.paymentLoans(p.id, tx.connection)).map((l) => l.loan_id);
    await repo.freePaymentItems(p.id, tx.connection);
    await loans.update(ids, { status: 'approved' }, tx.connection);
  },
});

module.exports = { ...flow, TABLE, USED, enter, willPost };
