'use strict';

/* What a term, a payment, a claim and a fee come to, by hand and in kobo; no database. */
const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../../src/modules/school/money.rules');
const money = require('../../src/shared/money');

const k = (text) => money.parse(text);
const did = (amount, action, owed, more = {}) => {
  const r = rules.settle({ amount: k(amount), action, ...more.row }, owed === null ? null : { owed: k(owed) }, more);
  return [r.state, r.settled, money.toDecimal(r.applied), money.toDecimal(r.held), r.defaulter];
};

test('only one term may follow another: the next, or the first of the next session', () => {
  assert.deepEqual(rules.termAfter({ session: '2026/2027', term: 1 }), { session: '2026/2027', term: 2, kind: 'term' });
  assert.deepEqual(rules.termAfter({ session: '2026/2027', term: 3 }), { session: '2027/2028', term: 1, kind: 'session' });
  assert.equal(rules.termLabel({ session: '2026/2027', term: 3 }), 'Third Term 2026/2027');
});

test('an exact payment pays; short is held and owes the whole charge; over pays the charge and the rest is held', () => {
  assert.deepEqual(did('1000.00', null, '1000.00'), ['matched', true, '1000.00', '0.00', false]);
  assert.deepEqual(did('999.99', null, '1000.00'), ['short', false, '0.00', '0.00', false]);
  assert.deepEqual(did('999.99', 'defaulter', '1000.00'), ['short', true, '0.00', '999.99', true]);
  assert.deepEqual(did('1000.01', null, '1000.00'), ['over', false, '0.00', '0.00', false]);
  assert.deepEqual(did('1000.01', 'hold', '1000.00'), ['over', true, '1000.00', '0.01', false]);
});

test('money no charge takes is held or left out, never lost unsaid; a student not in the file is a defaulter or stops it', () => {
  assert.deepEqual(did('50.00', null, null), ['unknown', false, '0.00', '0.00', false]);
  assert.deepEqual(did('50.00', 'hold', null), ['unknown', true, '0.00', '50.00', false]);
  assert.deepEqual(did('50.00', 'drop', '0.00'), ['unknown', true, '0.00', '0.00', false]);
  assert.deepEqual(did('0.00', null, '1000.00', { row: { inFile: false } }), ['missing', false, '0.00', '0.00', false]);
  assert.deepEqual(did('0.00', 'defaulter', '1000.00', { row: { inFile: false } }), ['missing', true, '0.00', '0.00', true]);
});

test('a defaulter may pay a part later, and what is above the debt is still held only by a person’s word', () => {
  assert.deepEqual(did('0.01', null, '1000.00', { later: true }), ['matched', true, '0.01', '0.00', false]);
  assert.deepEqual(did('1000.01', null, '1000.00', { later: true }), ['over', false, '0.00', '0.00', false]);
});

test('a fee takes no more than is left of the claim, once a term, and nothing with no fee', () => {
  const of = (fee, free, done = false) => { const r = rules.toTake({ fee: fee === null ? null : k(fee), free: k(free), done }); return [money.toDecimal(r.amount), r.why]; };
  assert.deepEqual(of('150000.50', '400000.00'), ['150000.50', '']);
  assert.deepEqual(of('99999.00', '99999.00'), ['99999.00', '']);
  assert.deepEqual(of('99999.00', '99998.99'), ['99998.99', 'Only what is left of the claim is taken.']);
  assert.deepEqual(of('1.00', '0.00'), ['0.00', 'Nothing is left of the claim.']);
  assert.deepEqual(of(null, '5.00'), ['0.00', 'No school fee is set for this student’s group.']);
  assert.deepEqual(of('1.00', '5.00', true), ['0.00', 'Already deducted for this term.']);
});

test('money held pays up to the new charge, the oldest first, and only of its own student', () => {
  const held = [[1, '300.00'], [1, '900.01'], [1, '5.00'], [2, '0.01'], [3, '50.00']].map(([student_id, held_left], at) => ({ student_id, held_left, at }));
  const put = (charges) => rules.putHeld(new Map(charges.map(([who, amount]) => [who, k(amount)])), held).map((u) => [u.from.at, money.toDecimal(u.amount)]);
  assert.deepEqual(put([[1, '1200.00'], [2, '600.00']]), [[0, '300.00'], [1, '900.00'], [3, '0.01']]); // 0.01 and 5.00 of the first stay held
  assert.deepEqual(put([[1, '300.00']]), [[0, '300.00']]);
  assert.deepEqual(put([[4, '1200.00']]), []);
});

test('every posting balances to the kobo, and one with nothing in it is none', () => {
  const [bank, held, premium, cost, a, b] = [1, 2, 3, 4, 5, 6].map((accountId) => ({ accountId }));
  const balanced = (lines) => assert.equal(rules.sum(lines.map((l) => k(l.debit))), rules.sum(lines.map((l) => k(l.credit))));
  const all = [
    rules.chargeLines([{ account: a, amount: k('0.01') }, { account: b, amount: k('6000.10') }], premium, 'Second Term'), rules.uploadLines({ bank, held }, [{ account: a, amount: k('4000.33') }], k('0.07'), 'U'),
    rules.claimLines({ cost }, a, k('400000.00'), 'C'), rules.deductionLines({ bank }, [{ account: a, amount: k('0.33') }, { account: b, amount: k('0.34') }], 'V'),
    rules.heldLines([{ account: held, amount: k('0.33') }, { account: bank, amount: k('0.01') }], [{ account: a, amount: k('0.20') }, { account: b, amount: k('0.14') }]),
  ];
  all.forEach(balanced);
  assert.deepEqual(all[1].map((l) => [l.accountId, l.debit, l.credit]), [[1, '4000.40', '0.00'], [5, '0.00', '4000.33'], [2, '0.00', '0.07']]);
  assert.deepEqual([rules.chargeLines([], premium, ''), rules.uploadLines({ bank, held }, [], 0n, '')], [[], []]);
});
