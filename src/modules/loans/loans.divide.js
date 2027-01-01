'use strict';

/*
 * How what came for a member is divided among their loans in a fund. The member has one loan account there, so the ledger does not
 * say which loan a deduction was for; this does, and the loan's page and Loan Repayment show it.
 *
 *   1  a repayment given for a loan goes to that loan
 *   2  what a pay code brought goes to the loans of the type that names the code (Loan Type, Pay Codes); a code no type names is for any.
 *      A code that took money back among them leaves the whole sum without a name
 *   3  the oldest loan first, each up to its instalment of the month; then what is left goes to the oldest still owed
 *   4  what is above everything owed stands in credit on the member's loan account. A loan paid out later takes it up
 *   5  what was refunded of a receipt (loans.refunds.js) was above everything owed, so the receipt counts without it
 *
 * It is worked out from the start each time, over the receipts that stand, so one that is reversed leaves nothing behind and the sum
 * of what is owed, less the credit, is always the ledger's balance. Pure: kobo in, kobo out.
 *
 *   loans      [{ id, typeId, start, monthly, rest, firstPeriod, paused }], the oldest first; start: what is owed before any receipt
 *   receipts   [{ id, period, loanId, amount, refunded, codes: [{ typeId, amount }] }], in the order they came; refunded may be left out
 *   -> { owed: Map(loan id -> kobo), ended: Map(loan id -> the receipt that brought it to nothing), parts: Map(receipt id -> [{ loanId, amount }]), credit }
 */
const { dueIn } = require('./loans.rules');

const least = (a, b) => (a < b ? a : b);

function divide(loans, receipts) {
  const owed = new Map(loans.map((l) => [l.id, l.start]));
  const ended = new Map();
  const parts = new Map();
  const inMonth = new Map(); // `${loan}:${period}` -> what it was given of the month
  const over = []; // receipts with something left, in order

  const give = (r, l, amount) => {
    if (amount <= 0n) return 0n;
    const mine = parts.get(r.id);
    const before = mine.find((p) => p.loanId === l.id);
    if (before) before.amount += amount;
    else mine.push({ loanId: l.id, amount });
    const left = owed.get(l.id) - amount;
    owed.set(l.id, left);
    if (left === 0n) ended.set(l.id, r.id);
    const key = `${l.id}:${r.period}`;
    inMonth.set(key, (inMonth.get(key) || 0n) + amount);
    return amount;
  };
  // an instalment is what the month asked before anything of it came
  const stillDue = (l, r) => {
    const had = inMonth.get(`${l.id}:${r.period}`) || 0n;
    const due = dueIn(l, owed.get(l.id) + had, r.period) - had;
    return due > 0n ? least(due, owed.get(l.id)) : 0n;
  };
  const spread = (r, own, amount) => {
    let left = amount;
    for (const l of own) left -= give(r, l, least(left, stillDue(l, r)));
    for (const l of own) left -= give(r, l, least(left, owed.get(l.id)));
    return left;
  };

  for (const r of receipts) {
    parts.set(r.id, []);
    let off = r.refunded || 0n;
    let left = 0n;
    if (r.loanId) {
      const named = loans.filter((l) => l.id === r.loanId);
      const counts = r.amount - off;
      left = counts - named.reduce((t, l) => t + give(r, l, least(counts, owed.get(l.id))), 0n);
    } else {
      const byType = new Map();
      for (const c of r.codes && r.codes.length && r.codes.every((c) => c.amount > 0n) ? r.codes : [{ typeId: null, amount: r.amount }]) byType.set(c.typeId || null, (byType.get(c.typeId || null) || 0n) + c.amount);
      const groups = [...byType].sort(([a], [b]) => (a === null) - (b === null) || a - b);
      // it is taken off what names no type first: that is what was above
      for (const g of [...groups].reverse()) { const cut = least(off, g[1]); g[1] -= cut; off -= cut; }
      for (const [typeId, amount] of groups) left += spread(r, typeId === null ? loans : loans.filter((l) => l.typeId === typeId), amount);
    }
    left = spread(r, loans, left);
    if (left > 0n) over.push([r, left]);
  }
  // nothing is over while anything is owed: a loan that began after the money came takes it up here
  let credit = 0n;
  for (const [r, amount] of over) {
    let left = amount;
    for (const l of loans) left -= give(r, l, least(left, owed.get(l.id)));
    if (left > 0n) { parts.get(r.id).push({ loanId: null, amount: left }); credit += left; }
  }
  return { owed, ended, parts, credit };
}

module.exports = { divide };
