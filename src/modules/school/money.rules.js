'use strict';

/*
 * The sums of the school's terms, payments and claims, with no database in them. Amounts are kobo (BigInt).
 *
 *   termAfter({ session, term })          the only term that may follow: { session, term, kind: 'term' | 'session' }
 *   settle(row, charge, { later })        what one row of a file does: { state, settled, expected, applied, held, defaulter }
 *   toTake({ fee, free, done })           what a term's fee takes from a claim, and why when it is not the whole fee
 *   putHeld(charges, held)                what money held pays of the charges, and from which of it
 *   chargeLines, heldLines, uploadLines, claimLines, deductionLines      the lines each posts, balanced
 *
 * The rules (docs/decisions/Answers.md): short is a defaulter for the whole charge, and what came is held; over pays the
 * charge and the rest is held (S5), and money held pays the student's next charge (the owner, 01/01/2027); a claim is a cost the day it is granted (S2); no fee takes more than is left (S4).
 */
const money = require('../../shared/money');
const { TERMS, nextSession } = require('./school.rules');

const LAST_TERM = 3;
const termLabel = ({ session, term }) => `${TERMS[term]} ${session}`;
function termAfter({ session, term }) {
  return term < LAST_TERM ? { session, term: term + 1, kind: 'term' } : { session: nextSession(session), term: 1, kind: 'session' };
}

const STATES = Object.freeze({ missing: 'Missing', short: 'Short', over: 'Over', unknown: 'Unknown Student', matched: 'Matched' });
const ACTIONS = Object.freeze({ defaulter: 'Record as Defaulter', correct: 'Amount Corrected', hold: 'Hold the Money', match: 'Matched to a Student', drop: 'Row Left Out' });
// what may be done about each difference; a row corrected or matched is judged again by what it then is
const FOR = Object.freeze({ missing: ['defaulter'], short: ['defaulter', 'correct'], over: ['hold', 'correct'], unknown: ['match', 'hold', 'drop'], matched: [] });

/**
 * `row`: { amount, action, inFile }; `charge`: { owed } of the student it is for, or null. `later`: one payment of a
 * defaulter, which may be a part of what is owed. A row that is not settled does nothing, and stops the whole file.
 */
function settle({ amount, action = null, inFile = true }, charge, { later = false } = {}) {
  const owed = charge ? charge.owed : 0n;
  const does = (state, more) => ({ state, expected: owed, settled: true, applied: 0n, held: 0n, defaulter: false, ...more });
  if (!inFile) return does('missing', action === 'defaulter' ? { defaulter: true } : { settled: false });
  if (owed <= 0n) {
    if (action === 'hold') return does('unknown', { held: amount });
    return does('unknown', { settled: action === 'drop' });
  }
  if (amount === owed || (later && amount < owed)) return does('matched', { applied: amount });
  if (amount < owed) return does('short', action === 'defaulter' ? { held: amount, defaulter: true } : { settled: false });
  return does('over', action === 'hold' ? { applied: owed, held: amount - owed } : { settled: false });
}

const least = (a, b) => (a < b ? a : b);
/** `fee` is null when none is set; `free` is what is left of the claim with what waits already counted; `done`: the term's fee was taken. */
function toTake({ fee, free, done }) {
  if (done) return { amount: 0n, why: 'Already deducted for this term.' };
  if (fee === null) return { amount: 0n, why: 'No school fee is set for this student’s group.' };
  if (free <= 0n) return { amount: 0n, why: 'Nothing is left of the claim.' };
  return { amount: least(fee, free), why: fee > free ? 'Only what is left of the claim is taken.' : '' };
}

/**
 * `charges`: Map(student id -> what is charged); `held`: [{ student_id, held_left, ... }], the oldest first. Each pays up to the charge of
 * its own student, and what is above it stays held: [{ from, amount }], `from` being the row of `held`.
 */
function putHeld(charges, held) {
  const owed = new Map(charges);
  const uses = [];
  for (const from of held) {
    const amount = least(owed.get(from.student_id) || 0n, money.parse(from.held_left));
    if (amount <= 0n) continue;
    owed.set(from.student_id, owed.get(from.student_id) - amount);
    uses.push({ from, amount });
  }
  return uses;
}

const sum = (amounts) => amounts.reduce((t, a) => money.add(t, a), 0n);
const text = (kobo) => money.toDecimal(kobo);
const debit = (account, kobo, memo) => ({ ...account, debit: text(kobo), credit: '0.00', memo });
const credit = (account, kobo, memo) => ({ ...account, debit: '0.00', credit: text(kobo), memo });

/** `schools`: [{ account, amount }]. `account` is { accountId }, or { code, name } for one not opened yet. */
const chargeLines = (schools, premium, label) => (schools.length ? [...schools.map((s) => debit(s.account, s.amount, 'Premiums due')), credit(premium, sum(schools.map((s) => s.amount)), label)] : []);
/** Posted with the charge: `accounts` [{ account, amount }] the money was held on, `schools` the same whose charge it pays. */
const heldLines = (accounts, schools) => [...accounts.map((a) => debit(a.account, a.amount, 'Money held, used')), ...schools.map((s) => credit(s.account, s.amount, 'Paid from money held'))];
const uploadLines = ({ bank, held }, schools, heldAmount, memo) => {
  const total = sum([...schools.map((s) => s.amount), heldAmount]);
  if (total === 0n) return [];
  return [debit(bank, total, memo), ...schools.map((s) => credit(s.account, s.amount, 'Premiums received')), ...(heldAmount > 0n ? [credit(held, heldAmount, 'Received and not applied')] : [])];
};
const claimLines = ({ cost }, account, amount, number) => [debit(cost, amount, 'Claim granted'), credit(account, amount, number)];
const deductionLines = ({ bank }, rows, voucher) => [...rows.map((r) => debit(r.account, r.amount, r.memo || voucher)), credit(bank, sum(rows.map((r) => r.amount)), voucher)];

module.exports = { LAST_TERM, STATES, ACTIONS, FOR, termLabel, termAfter, settle, toTake, putHeld, sum, chargeLines, heldLines, uploadLines, claimLines, deductionLines };
