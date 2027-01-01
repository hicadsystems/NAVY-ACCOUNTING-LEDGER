'use strict';

/*
 * Repayments outside payroll (LN8): Record a Repayment for one loan, and the upload for a list of people. Money at the counter or into the
 * bank. Approving posts one document, a receipt: debit the bank account chosen, credit each member's loan account.
 *
 * No more than is owed is taken, when it is entered and again when it is approved. One recorded for a loan goes to that loan; a row of a
 * file names the person alone and is divided as a deduction is (loans.divide.js). The month it counts for is the month it was received in.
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
const { hold, receive, mayGiveBack, giveBack } = require('./loans.money');
const { readAmount, readDate } = require('./loans.work');
const { machine, set } = require('./loans.posted');

const TABLE = 'loan_repayments';
const USED = 'That number is already on another repayment of this fund.';
const total = (rows) => money.toDecimal(rows.reduce((t, r) => money.add(t, money.parse(r.amount)), 0n));
const keyOf = (r) => `loan-repayment:${r.id}`;

/** What is typed of the paper: { bank, receivedOn, reference, note }; what is wrong goes to `errors`. */
async function readPaper(fund, body, errors) {
  const read = readFields(body, { reference: ['The teller or receipt number', 50, true], note: ['The note', 200, false] });
  Object.assign(errors, read.errors);
  const receivedOn = readDate(body && body.receivedOn, 'receivedOn', 'the date it was received', errors);
  if (receivedOn && !rules.postingDate(receivedOn, fund.period)) errors.receivedOn = `This is after ${periods.label(fund.period)}, the fund’s open month.`;
  const bank = (await bankAccounts(fund.id)).find((a) => a.id === toId(body && body.bankAccountId));
  if (!bank) errors.bankAccountId = 'Choose the bank account the money came into.';
  return { bank, receivedOn, reference: read.values.reference, note: read.values.note };
}

/** Why these rows cannot be taken: more than is owed, by the loan or, in a file, by the person. Null when they can. The rows: { memberId, loanId, amount, name }. */
async function tooMuch(fundId, rows, conn = null) {
  const owed = new Map((await receipts.owedBy(fundId, [...new Set(rows.map((r) => r.memberId))], conn)).map((r) => [r.member_id, money.parse(r.owed)]));
  const named = rows.map((r) => r.loanId).filter(Boolean);
  // inside a posting they are read with a lock, so what is owed is what is owed now
  const known = new Map((named.length ? await loans.lockMany(fundId, named, conn) : []).map((l) => [l.id, l]));
  for (const r of rows) {
    const loan = r.loanId ? known.get(r.loanId) || null : null;
    if (r.loanId && (!loan || loan.status !== 'paid')) return { row: r, says: 'This loan is not being repaid, so nothing can be received on it.' };
    const left = loan ? money.parse(loan.owed) : owed.get(r.memberId) || 0n;
    if (money.parse(r.amount) > left) return { row: r, says: loan ? `The loan owes ${money.format(left)}: more than that is not taken.` : `${r.name} owes ${money.format(left)} in this fund: more than that is not taken.` };
  }
  return null;
}

async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_loan_repayments_reference/.test(err.sqlMessage || err.message)) throw validationError(USED, { reference: USED });
    throw err;
  }
}

/** Keeps a repayment of these rows for the second person, in the caller's transaction: { id }. */
async function insert(tx, actor, fund, paper, rows, origin) {
  const amount = total(rows);
  const id = await repo.insert(TABLE, { fund_id: fund.id, origin, bank_account_id: paper.bank.id, received_on: paper.receivedOn, reference: paper.reference, note: paper.note, item_count: rows.length, amount, entered_by: actor.userId }, tx.connection);
  await repo.insertRepaymentItems(id, rows, tx.connection);
  await flow.record(tx, actor, paper, 'INSERT', [set('received', amount), set('people', rows.length), set('date', paper.receivedOn), set('bank account', paper.bank.name), set('status', 'waiting')]);
  return { id };
}

/** body: { loanId, amount, receivedOn, bankAccountId, reference, note }. */
async function enter(fund, body, actor) {
  const errors = {};
  const loan = toId(body && body.loanId) ? await loans.find(fund.id, toId(body.loanId)) : null;
  if (!loan) errors.loanId = 'Choose the loan.';
  const amount = readAmount(body && body.amount, 'amount', errors);
  const paper = await readPaper(fund, body, errors);
  throwIf(errors);
  const rows = [{ memberId: loan.member_id, loanId: loan.id, amount, name: loan.full_name }];
  const bad = await tooMuch(fund.id, rows);
  if (bad) throw validationError(bad.says, { amount: bad.says });
  return once(() => ledger.transaction((tx) => insert(tx, actor, fund, paper, rows, 'entered')));
}

const forCheck = (i) => ({ memberId: i.member_id, loanId: i.loan_id, amount: i.amount, name: i.full_name });
async function willPost(p, conn = null, tx = null) {
  const items = (await repo.repaymentItems(p.id, {}, conn)).map(forCheck);
  // held before what is owed is read, so that it is still so when it is posted
  if (tx) await hold(tx, p.fund_id, items.map((i) => i.memberId));
  const fund = await setup.fund(p.fund_id, conn);
  const open = await ledger.openPeriod(p.fund_id, conn);
  const date = open ? rules.postingDate(p.received_on, open) : null;
  const names = await repo.names([p.bank_account_id], conn);
  const bad = await tooMuch(p.fund_id, items, conn);
  return {
    seen: `${open || 'none'}`, open, month: open ? periods.label(open) : null, date, late: !!date && date !== p.received_on, items,
    problem: !fund.loan_main_id ? `${fund.name} has no loan account on Fund Type, so nothing can be posted.` : !open ? `${fund.name} has no open month, so nothing can be posted in it.` : !date ? `It was received after ${periods.label(open)}, the open month.` : bad ? bad.says : null,
    code: !fund.loan_main_id ? 'NO_CONTROL_ACCOUNT' : open && date && bad ? 'MORE_THAN_OWED' : 'PERIOD_NOT_OPEN',
    lines: [{ code: names.get(p.bank_account_id).code, name: names.get(p.bank_account_id).name, debit: p.amount, credit: '0.00' }, { code: '', name: items.length === 1 ? `Loan account, ${items[0].name}` : `Members’ loan accounts, ${items.length}`, debit: '0.00', credit: p.amount }],
  };
}

async function post(tx, actor, p, shown) {
  const { items } = shown;
  const accounts = await ledger.openMemberAccounts(tx, actor, { fundId: p.fund_id, memberIds: items.map((i) => i.memberId), type: 'loan' });
  await receive(tx, actor, { fundId: p.fund_id, kind: 'counter', period: rules.periodOf(p.received_on), receivedOn: p.received_on, repaymentId: p.id, sourceKey: keyOf(p), items });
  const what = items.length === 1 ? `Loan repayment, ${items[0].name}` : `Loan repayments of ${items.length} people`;
  return documents.createPosted(tx, actor, {
    fundId: p.fund_id, kind: 'receipt', date: shown.date, reference: p.reference, narration: rules.narration(what, p.received_on, shown.date), sourceKey: keyOf(p), enteredBy: p.entered_by, enteredAt: p.entered_at,
    lines: [{ accountId: p.bank_account_id, debit: p.amount, credit: '0.00', memo: p.reference }, ...items.map((i) => ({ accountId: accounts.get(i.memberId), debit: '0.00', credit: i.amount, memo: 'Loan repayment' }))],
  });
}

const flow = machine({
  table: TABLE, log: 'loan_repayments', labelOf: (p) => p.reference, notThere: 'That repayment is not in this fund.', willPost, post,
  mayReverse: (tx, p) => mayGiveBack(tx, keyOf(p)),
  async reversed(tx, actor, p) { if (!await giveBack(tx, keyOf(p))) throw conflict('What this brought is not in the register any more. Load the page again.', 'STATUS_CHANGED'); },
});

module.exports = { ...flow, TABLE, USED, enter, insert, readPaper, once, tooMuch, willPost };
