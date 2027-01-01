'use strict';

/*
 * The one place the loans join in (WP7). A line whose code is a loan repayment is matched like a contribution, in months being checked and,
 * by Match Again, in months posted before the loans had joined: those go as a supplement.
 *
 *   credits(tx, actor, { fundId, period, classCode, sourceKey, items: [{ memberId, amount, codes: [{ code, amount }] }] }) -> { lines, total }
 *       called inside the posting's transaction, once for each fund, one row a member. What was really deducted is credited to the member's
 *       loan account, whatever was due (loans.rules.js, LN9)
 *   aboveOwed(fundId, items, conn)   who of these is deducted more than they owe: it is posted all the same and stands in credit on the
 *       member's loan account. The person who approves has to have seen the sum, so it comes back with the approval
 *   mayReverse(tx, sourceKey)        throws while a refund of what it brought stands (loans.refunds.js)
 *   reversed(tx, sourceKey)          a posting was reversed: what it brought counts no more
 *
 * The trustee line, the document, the source key, the preview and the reversal are payroll's.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { conflict } = require('../../shared/errors');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const { receive, mayGiveBack, giveBack, aboveOwed, hold } = require('../loans/loans.money');

async function credits(tx, actor, { fundId, period, classCode, sourceKey, items }) {
  if ((await ledger.standingKeys([sourceKey], tx.connection)).has(sourceKey)) throw conflict('These loan repayments are already taken in.', 'ALREADY_POSTED');
  const accounts = await ledger.openMemberAccounts(tx, actor, { fundId, memberIds: items.map((i) => i.memberId), type: 'loan' });
  await receive(tx, actor, { fundId, kind: 'payroll', period: periods.parse(period).code, receivedOn: await documents.dayInOpenMonth(fundId, tx.connection), classCode: String(classCode), sourceKey, items });
  return {
    lines: items.map((i) => ({ accountId: accounts.get(i.memberId), debit: '0.00', credit: i.amount, memo: 'Loan repayment' })),
    total: money.toDecimal(items.reduce((t, i) => money.add(t, money.parse(i.amount)), 0n)),
  };
}

module.exports = { ready: true, credits, aboveOwed, hold, mayReverse: mayGiveBack, reversed: giveBack };
