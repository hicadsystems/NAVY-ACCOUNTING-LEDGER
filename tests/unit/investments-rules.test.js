'use strict';

/* The register's rules without a database: the comparison interest, the dates, and the lines each event posts, by hand. */
const test = require('node:test');
const assert = require('node:assert/strict');
const money = require('../../src/shared/money');
const rules = require('../../src/modules/investments/investments.rules');

const interest = (amount, rate, days) => money.toDecimal(rules.simpleInterest(money.parse(amount), rate, days));

test('simple interest of a 365-day year, half a kobo upwards', () => {
  // 2,000,000 x 10.75 / 100 x 180 / 365 = 38,700,000 / 365 = 106,027.397...
  assert.equal(interest('2000000.00', '10.75', 180), '106027.40');
  // 1,000,000 x 12.25 / 100 x 90 / 365 = 11,025,000 / 365 = 30,205.479...
  assert.equal(interest('1000000.00', '12.25', 90), '30205.48');
  assert.equal(interest('1000000.00', '12.2500', 90), '30205.48');
  // a whole year is the rate itself, and 36.50 at 10 a day is a kobo: 36.50 x 0.10 / 365 = 0.01
  assert.equal(interest('500000.00', '11.5', 365), '57500.00');
  assert.equal(interest('36.50', '10', 1), '0.01');
  assert.equal(interest('18.25', '10', 1), '0.01', 'half a kobo goes up');
  assert.equal(interest('18.24', '10', 1), '0.00');
  assert.equal(interest('99999999999999999.99', '99.9999', 365), money.toDecimal((9999999999999999999n * 999999n + 500000n) / 1000000n));
});

test('days, over a leap year and the end of a year', () => {
  assert.equal(rules.daysBetween('2026-12-05', '2027-03-05'), 90);
  assert.equal(rules.daysBetween('2027-12-31', '2028-03-01'), 61);
  assert.equal(rules.addDays('2028-02-28', 2), '2028-03-01');
});

test('a paper is posted on its own date, on the first of the open month when it is late, and not before its month', () => {
  assert.equal(rules.postingDate('2026-12-05', '202612'), '2026-12-05');
  assert.equal(rules.postingDate('2026-12-31', '202612'), '2026-12-31');
  assert.equal(rules.postingDate('2026-11-30', '202612'), '2026-12-01');
  assert.equal(rules.postingDate('2027-01-01', '202612'), null);
  const i = { kind: 'money', voucher: 'MM-1', bank_name: 'B'.repeat(250), principal: '5.00' };
  const text = rules.narration(i, { kind: 'interest', event_date: '2026-11-30' }, '2026-12-01');
  assert.equal(text.length, 200);
  assert.ok(text.endsWith(', dated 30/11/2026'));
});

test('where an investment stands, on the day itself and either side of thirty days', () => {
  const at = (due, today) => rules.standing({ kind: 'money', status: 'running', due_on: due }, today).label;
  assert.deepEqual([at('2026-12-30', '2026-12-31'), at('2026-12-31', '2026-12-31'), at('2027-01-30', '2026-12-31'), at('2027-01-31', '2026-12-31')], ['Past Due', 'Due Soon', 'Due Soon', 'Running']);
  assert.equal(rules.standing({ kind: 'shares', status: 'running' }, '2026-12-31').label, 'Held');
});

const ACCOUNTS = { interest_account_id: 30, dividend_account_id: 40 };
const lines = (e, i = {}) => rules.linesOf({ voucher: 'MM-1', cheque_number: '', ...i }, { principal: '0.00', rolled: '0.00', interest: '0.00', interest_added: 0, bank_account_id: 1, reference: 'R', ...e }, ACCOUNTS, 20).map((l) => [l.accountId, l.debit, l.credit]);
const balanced = (rows) => assert.equal(rows.reduce((t, r) => t + money.parse(r[1]) - money.parse(r[2]), 0n), 0n);

test('what each event posts', () => {
  assert.deepEqual(lines({ kind: 'placing', principal: '100.01' }), [[20, '100.01', '0.00'], [1, '0.00', '100.01']]);
  assert.deepEqual(lines({ kind: 'interest', interest: '7.07' }), [[1, '7.07', '0.00'], [30, '0.00', '7.07']]);
  assert.deepEqual(lines({ kind: 'dividend', interest: '7.07' }), [[1, '7.07', '0.00'], [40, '0.00', '7.07']]);
  assert.deepEqual(lines({ kind: 'taken-back', principal: '60.00', interest: '3.33' }), [[1, '63.33', '0.00'], [20, '0.00', '60.00'], [30, '0.00', '3.33']]);
  assert.deepEqual(lines({ kind: 'taken-back', principal: '60.00' }), [[1, '60.00', '0.00'], [20, '0.00', '60.00']]);
  // rolled whole: the interest into the new deposit, into the bank, and none at all, when nothing moved
  assert.deepEqual(lines({ kind: 'rolled-over', principal: '60.00', rolled: '60.00', interest: '3.33', interest_added: 1 }), [[20, '3.33', '0.00'], [30, '0.00', '3.33']]);
  assert.deepEqual(lines({ kind: 'rolled-over', principal: '60.00', rolled: '60.00', interest: '3.33' }), [[1, '3.33', '0.00'], [30, '0.00', '3.33']]);
  assert.deepEqual(lines({ kind: 'rolled-over', principal: '60.00', rolled: '60.00' }), []);
  // rolled in part: 40.00 goes on, 20.00 comes back
  assert.deepEqual(lines({ kind: 'rolled-over', principal: '60.00', rolled: '40.00', interest: '3.33', interest_added: 1 }), [[1, '20.00', '0.00'], [20, '3.33', '0.00'], [20, '0.00', '20.00'], [30, '0.00', '3.33']]);
  assert.deepEqual(lines({ kind: 'rolled-over', principal: '60.00', rolled: '40.00', interest: '3.33' }), [[1, '23.33', '0.00'], [20, '0.00', '20.00'], [30, '0.00', '3.33']]);
  for (const kind of ['taken-back', 'rolled-over']) for (const added of kind === 'rolled-over' ? [0, 1] : [0]) for (const rolled of kind === 'rolled-over' ? ['0.01', '33.34', '60.00'] : ['0.00']) balanced(lines({ kind, principal: '60.00', rolled, interest: '0.01', interest_added: added }));
});
