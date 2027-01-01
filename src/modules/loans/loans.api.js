'use strict';

/*
 * What other modules may ask of loans. Nothing else of this module is for them.
 *
 * For claims (WP8), inside its own work:
 *
 *   owes(memberId, conn)
 *     -> [{ fundId, fundCode, fund, owed, inCredit, loans: [{ id, number, typeCode, type, batch, amount, interest, total, months, monthly, paidOn, owed, pause }] }]
 *     Every fund the member still owes in, or has money above what was owed in, loan by loan, the oldest first. Amounts are decimal text.
 *     `owed` is the sum of the fund's loans. Give the transaction's connection to read them with a lock, as they stand now.
 *
 *   settle(tx, actor, { loanId, amount, claimFundId, sourceKey, reference, narration, enteredBy, enteredAt })
 *     -> { fundId, lines, document }
 *     Takes a loan, or a part of it, out of a claim, in the caller's transaction. `amount` is not above what the loan owes. `actor` approves
 *     and is not `enteredBy`. One call for each loan; every loan of a claim has a source key of its own, for example `claim-loan:<claim>:<loan>`.
 *
 *       the loan is of the claim's fund      `lines` is the credit of the member's loan account: put it into the claim's own document. No
 *                                            document is made here (null)
 *       the loan is of another fund          that fund is posted here, in its own open month: debit its bank account, credit the member's loan
 *                                            account. `document` is { id, number }. `lines` is what the claim's fund does for it: the credit of
 *                                            its bank account, "To <fund> for a loan deducted". Put it into the claim's own document
 *
 *     So in both the claim's document is: debit what the claim is worth, credit the bank with what the member is paid, and add `lines`. Each
 *     fund balances by itself, and the money moves from one bank to the other.
 *
 *       const deducted = [];
 *       for (const l of chosen) deducted.push(...(await loans.settle(tx, actor, { loanId: l.id, amount: l.owed, claimFundId: fund.id, sourceKey: `claim-loan:${claim.id}:${l.id}`, ... })).lines);
 *       await documents.createPosted(tx, actor, { ..., lines: [...claimLines, ...deducted] });
 *
 *   unsettle(tx, actor, { sourceKey, reason, enteredBy, enteredAt })
 *     The claim is reversed: the loan owes it again. A document made here in another fund is reversed here, { id, number }; the claim's own is
 *     reversed by claims. Call it once for each source key given to settle.
 *
 * For the load of the old books (WP11):
 *
 *   bringIn(tx, actor, { memberId, typeId, amount, rate, months, owed, effectiveOn, paidOn, firstPeriod, batch, number, remarks }) -> { id, number }
 *     A loan as it stands, with no posting of its own. What is owed must be in the opening balance of the member's loan account; the check
 *     (npm run loans:check) names every member where the two differ.
 *
 *   bringInAll(tx, actor, [the same])                            -> [{ id, number }]   many at once: a fund's opening balances
 *
 *   giveLoans(tx, fromId, toId)      one of two joined records gives the other its loans (members.settle.js)
 *   ofDocument(documentId, conn)     what of loans a document was posted by, or null: it is reversed from there and not from Documents
 */
const money = require('../../shared/money');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const repo = require('./loans.repo');
const setup = require('./loans.setup.repo');
const owed = require('./loans.owed.repo');
const rules = require('./loans.rules');
const { hold, receive, giveBack, giveLoans } = require('./loans.money');
const { bringIn, bringInAll } = require('./loans.work');
const { ofDocument } = require('./loans.documents');

const shape = (l) => ({
  id: l.id, number: l.application_number, typeCode: l.type_code, type: l.type_name, batch: l.batch, amount: l.amount, interest: l.interest, total: l.total, months: l.months, monthly: l.monthly, paidOn: l.paid_on, owed: l.owed, pause: l.pause,
});

async function owes(memberId, conn = null) {
  const [loans, credits] = [await owed.owing(memberId, conn), await owed.credits(memberId, conn)];
  const funds = new Map();
  for (const r of [...loans, ...credits]) if (!funds.has(r.fund_id)) funds.set(r.fund_id, { fundId: r.fund_id, fundCode: r.fund_code, fund: r.fund_name, owed: '0.00', inCredit: '0.00', loans: [] });
  for (const l of loans) funds.get(l.fund_id).loans.push(shape(l));
  for (const c of credits) funds.get(c.fund_id).inCredit = c.in_credit;
  for (const f of funds.values()) f.owed = money.toDecimal(f.loans.reduce((t, l) => money.add(t, money.parse(l.owed)), 0n));
  return [...funds.values()].sort((a, b) => a.fund.localeCompare(b.fund));
}

async function settle(tx, actor, { loanId, amount, claimFundId, sourceKey, reference, narration, enteredBy, enteredAt }) {
  const conn = tx.connection;
  if (!sourceKey || !claimFundId) throw new Error('Give the source key and the fund of the claim.');
  if (enteredBy === actor.userId) throw new AppError(403, 'SAME_PERSON', 'You entered this, so another person must approve it.');
  const known = await repo.fundOf(loanId, conn);
  if (!known) throw notFound('That loan is not in the register.');
  const fundId = known.fund_id;
  await hold(tx, fundId, [known.member_id]);
  const l = await repo.lock(fundId, loanId, conn);
  let kobo = null;
  try { kobo = money.parse(amount); } catch (_) { kobo = null; }
  if (kobo === null || kobo <= 0n) throw validationError('Give what is taken for the loan, above zero.');
  if (l.status !== 'paid' || kobo > money.parse(l.owed)) throw conflict(`${l.application_number} owes ${money.format(money.parse(l.owed))}: more than that is not taken from a claim.`, 'MORE_THAN_OWED');
  if (await owed.keyUsed(sourceKey, conn)) throw conflict('This is already taken from the claim.', 'ALREADY_POSTED');
  const accountId = (await ledger.openMemberAccounts(tx, actor, { fundId, memberIds: [l.member_id], type: 'loan' })).get(l.member_id);
  const value = money.toDecimal(kobo);
  const date = await documents.dayInOpenMonth(fundId, conn);
  await receive(tx, actor, { fundId, kind: 'claim', period: rules.periodOf(date), receivedOn: date, sourceKey, items: [{ memberId: l.member_id, loanId: l.id, amount: value }] });
  const credit = { accountId, debit: '0.00', credit: value, memo: `Loan ${l.application_number}, from a claim` };
  if (fundId === claimFundId) return { fundId, lines: [credit], document: null };

  const [own, claims] = [await setup.fund(fundId, conn), await setup.fund(claimFundId, conn)];
  const made = await documents.createPosted(tx, actor, {
    fundId, kind: 'receipt', date, reference: String(reference).slice(0, 50), narration: String(narration || `Loan ${l.application_number} deducted from a claim of ${claims.name}`).slice(0, 200), sourceKey, enteredBy, enteredAt,
    lines: [{ accountId: own.bank_account_id, debit: value, credit: '0.00', memo: `From ${claims.name} for a loan deducted`.slice(0, 200) }, credit],
  });
  await owed.setDocument(sourceKey, made.id, conn);
  return { fundId, lines: [{ accountId: claims.bank_account_id, debit: '0.00', credit: value, memo: `To ${own.name} for a loan deducted`.slice(0, 200) }], document: { id: made.id, number: made.number } };
}

async function unsettle(tx, actor, { sourceKey, reason, enteredBy, enteredAt }) {
  const conn = tx.connection;
  const r = await owed.byKey(sourceKey, conn);
  if (!r) throw conflict('This is not taken from a claim any more. Load the page again.', 'STATUS_CHANGED');
  let made = null;
  if (r.document_id) {
    const day = await documents.dayInOpenMonth(r.fund_id, conn);
    made = await documents.createReversal(tx, actor, { fundId: r.fund_id, documentId: r.document_id, date: day < r.received_on ? r.received_on : day, reason, enteredBy, enteredAt });
  }
  await giveBack(tx, sourceKey);
  return made;
}

module.exports = { owes, settle, unsettle, bringIn, bringInAll, giveLoans, ofDocument };
