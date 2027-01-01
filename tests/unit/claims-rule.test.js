'use strict';

/* The money rules of claims and NAVIP (src/modules/claims/claims.rules.js), with figures worked out by hand. */
const test = require('node:test');
const assert = require('node:assert/strict');
const money = require('../../src/shared/money');
const rules = require('../../src/modules/claims/claims.rules');

const K = (text) => money.parse(text);
const AB = 4;
const LS = 5;
const set = (from, amounts) => ({ from, amounts: new Map(Object.entries(amounts).map(([r, a]) => [Number(r), K(a)])) });
const everyYear = () => true; // collected once a year: each amount is the year's

test('months are calendar months, as the old procedure counts them', () => {
  assert.equal(rules.monthsBetween('2021-03-01', '2023-01-01'), 22);
  assert.equal(rules.monthsBetween('2021-03-31', '2021-04-01'), 1);
  assert.equal(rules.monthsBetween('2023-07-15', '2024-10-01'), 15);
  assert.equal(rules.monthsBetween('2024-10-01', '2024-10-31'), 0);
});

test('NAVIP: AB, then LS, with a change of the amount inside AB, and 12%', () => {
  // AB from 01/03/2021 at 2,000.00 a month, 2,500.00 from January 2023; LS from 01/07/2023 at 3,000.00; left 01/10/2024.
  // Pay Per-Rank holds the year's amount in a fund collected once a year: 24,000.00, 30,000.00 and 36,000.00.
  const s = rules.navipSchedule({
    held: [{ rankId: AB, rank: 'AB', from: '2021-03-01' }, { rankId: LS, rank: 'LS', from: '2023-07-01' }],
    left: '2024-10-01',
    sets: [set('202101', { [AB]: '24000.00', [LS]: '36000.00' }), set('202301', { [AB]: '30000.00', [LS]: '36000.00' })],
    yearlyIn: everyYear,
  });
  assert.equal(s.problem, null);
  // by hand: AB 22 x 2,000 = 44,000 and 6 x 2,500 = 15,000; LS 15 x 3,000 = 45,000
  assert.deepEqual(s.rows.map((r) => [r.rank, r.from, r.to, r.months, money.toDecimal(r.each), money.toDecimal(r.value)]), [
    ['AB', '2021-03-01', '2023-01-01', 22, '2000.00', '44000.00'], ['AB', '2023-01-01', '2023-07-01', 6, '2500.00', '15000.00'], ['LS', '2023-07-01', '2024-10-01', 15, '3000.00', '45000.00'],
  ]);
  assert.equal(money.toDecimal(s.sum), '104000.00');
  const addition = rules.additionOf(s.sum, '12.0000');
  assert.equal(money.toDecimal(addition), '12480.00');
  assert.equal(money.toDecimal(s.sum + addition), '116480.00');
});

test('NAVIP: three changes of the amount inside one rank, and where the old procedure counts otherwise', () => {
  // AB from 01/01/2021, left 01/01/2023; a month is 1,200.00, then 1,500.00 from July 2021, 1,800.00 from January 2022, 2,100.00 from July 2022
  const sets = [set('202101', { [AB]: '14400.00' }), set('202107', { [AB]: '18000.00' }), set('202201', { [AB]: '21600.00' }), set('202207', { [AB]: '25200.00' })];
  const s = rules.navipSchedule({ held: [{ rankId: AB, rank: 'AB', from: '2021-01-01' }], left: '2023-01-01', sets, yearlyIn: everyYear });
  // 6 x 1,200 + 6 x 1,500 + 6 x 1,800 + 6 x 2,100 = 7,200 + 9,000 + 10,800 + 12,600
  assert.deepEqual(s.rows.map((r) => [r.months, money.toDecimal(r.each), money.toDecimal(r.value)]), [[6, '1200.00', '7200.00'], [6, '1500.00', '9000.00'], [6, '1800.00', '10800.00'], [6, '2100.00', '12600.00']]);
  assert.equal(money.toDecimal(s.sum), '39600.00');

  // The old procedure (npf_calculate_navip) for one rank, as its loop is written: the first review it meets counts from the rank's date
  // to the review's end; every later one counts from its own start to the rank's END, so after the second change months count twice.
  function oldWay(from, to, reviews) {
    let hold = 0;
    let total = 0n;
    for (const r of reviews) {
      if (r.start > to) continue;
      if (from >= r.end) continue;
      let tmonth = rules.monthsBetween(to, r.end);
      if (hold > 0) tmonth = -10;
      if (tmonth > 1) { hold += 1; total += BigInt(rules.monthsBetween(from, to)) * r.each; continue; }
      total += hold === 0 ? BigInt(rules.monthsBetween(from, r.end)) * r.each : BigInt(rules.monthsBetween(r.start, to)) * r.each;
      hold += 1;
    }
    return total;
  }
  const reviews = [['2021-01-01', '2021-07-01', '1200.00'], ['2021-07-01', '2022-01-01', '1500.00'], ['2022-01-01', '2022-07-01', '1800.00'], ['2022-07-01', '2027-01-01', '2100.00']].map(([start, end, each]) => ({ start, end, each: K(each) }));
  // 7,200 + 18 x 1,500 + 12 x 1,800 + 6 x 2,100 = 7,200 + 27,000 + 21,600 + 12,600
  assert.equal(money.toDecimal(oldWay('2021-01-01', '2023-01-01', reviews)), '68400.00');
  // with one change the two agree: 6 x 1,200 + 18 x 1,500
  assert.equal(money.toDecimal(oldWay('2021-01-01', '2023-01-01', [reviews[0], { ...reviews[1], end: '2027-01-01' }])), '34200.00');
  const one = rules.navipSchedule({ held: [{ rankId: AB, rank: 'AB', from: '2021-01-01' }], left: '2023-01-01', sets: sets.slice(0, 2), yearlyIn: everyYear });
  assert.equal(money.toDecimal(one.sum), '34200.00');
});

test('NAVIP: a yearly collection of 30,000.00 is 2,500.00 a month, and twelve months of either come to the same', () => {
  const held = [{ rankId: AB, rank: 'AB', from: '2025-01-01' }];
  const yearly = rules.navipSchedule({ held, left: '2026-01-01', sets: [set('202501', { [AB]: '30000.00' })], yearlyIn: () => true });
  const monthly = rules.navipSchedule({ held, left: '2026-01-01', sets: [set('202501', { [AB]: '2500.00' })], yearlyIn: () => false });
  assert.equal(money.toDecimal(yearly.rows[0].each), '2500.00');
  assert.equal(money.toDecimal(yearly.sum), '30000.00');
  assert.equal(money.toDecimal(monthly.sum), '30000.00');
  // a year's amount that is not a whole number of kobo times 12: 7 months of 10,000.00 a year is 5,833.333..., so 5,833.33
  const odd = rules.navipSchedule({ held, left: '2025-08-01', sets: [set('202501', { [AB]: '10000.00' })], yearlyIn: () => true });
  assert.equal(money.toDecimal(odd.sum), '5833.33');
});

test('NAVIP: no date left, no rank, months before any amount', () => {
  assert.match(rules.navipSchedule({ held: [{ rankId: AB, rank: 'AB', from: '2021-03-01' }], left: null, sets: [], yearlyIn: everyYear }).problem, /no date left/);
  assert.match(rules.navipSchedule({ held: [], left: '2024-01-01', sets: [], yearlyIn: everyYear }).problem, /No rank/);
  const early = rules.navipSchedule({ held: [{ rankId: AB, rank: 'AB', from: '2020-07-01' }], left: '2021-07-01', sets: [set('202101', { [AB]: '24000.00' })], yearlyIn: everyYear });
  assert.deepEqual(early.rows.map((r) => [r.months, r.none, money.toDecimal(r.value)]), [[6, true, '0.00'], [6, false, '12000.00']]);
});

test('12% is rounded once on the sum, half a kobo upwards', () => {
  assert.equal(money.toDecimal(rules.additionOf(K('1000.05'), '12.0000')), '120.01'); // 120.006
  assert.equal(money.toDecimal(rules.additionOf(K('1000.04'), '12.0000')), '120.00'); // 120.0048
  assert.equal(rules.factorOf('12.0000'), '0.120000');
  assert.equal(rules.factorOf('7.5'), '0.075');
  assert.equal(rules.factorOf('100'), '1.00');
});

test('Discharge: two contribution balances, a Welfare loan of another fund, and the 10% only shown', () => {
  // NAVIP 96,000.00 and Dependant Fund 24,000.00 owed to the member (credit balances); a Welfare loan of 45,500.50
  const sources = rules.dischargeSources([{ fundId: 2, balance: K('-24000.00') }, { fundId: 1, balance: K('-96000.00') }, { fundId: 3, balance: K('0.00') }]);
  assert.deepEqual(sources.map((s) => [s.fundId, money.toDecimal(s.available)]), [[1, '96000.00'], [2, '24000.00']]);
  const gross = sources.reduce((t, s) => t + s.available, 0n);
  const due = gross - K('45500.50');
  assert.equal(money.toDecimal(due), '74499.50');
  assert.equal(money.toDecimal(rules.tenPercent(gross)), '12000.00');
  const a = rules.allocate(sources, [{ loanId: 9, fundId: 3, owed: K('45500.50') }], [{ position: 1, amount: due }]);
  // NAVIP pays the Welfare loan 45,500.50 and the member 50,499.50; the Dependant Fund pays the member 24,000.00
  assert.deepEqual(a.taken.map((t) => [t.loanId, t.fromFundId, money.toDecimal(t.amount)]), [[9, 1, '45500.50']]);
  assert.deepEqual(a.paid.map((p) => [p.fromFundId, money.toDecimal(p.amount)]), [[1, '50499.50'], [2, '24000.00']]);
  // a loan of a fund the member has a balance in comes out of that balance first
  const own = rules.allocate(sources, [{ loanId: 7, fundId: 2, owed: K('1000.00') }], [{ position: 1, amount: gross - K('1000.00') }]);
  assert.deepEqual(own.taken.map((t) => [t.fromFundId, money.toDecimal(t.amount)]), [[2, '1000.00']]);
  assert.throws(() => rules.allocate(sources, [{ loanId: 7, fundId: 3, owed: K('120000.01') }], []), /more than the claim/);
});

test('NAVIP and Dependant Fund: charged to the member up to the balance, the rest a cost (section 10)', () => {
  const c = (gross, balance) => Object.values(rules.chargeOf(K(gross), K(balance))).map(money.toDecimal);
  assert.deepEqual(c('116480.00', '-96000.00'), ['96000.00', '20480.00']);
  assert.deepEqual(c('116480.00', '-130000.00'), ['116480.00', '0.00']); // 13,520.00 stays on the account
  assert.deepEqual(c('150000.00', '-24000.00'), ['24000.00', '126000.00']);
  assert.deepEqual(c('150000.00', '0.00'), ['0.00', '150000.00']);
  assert.deepEqual(c('150000.00', '500.00'), ['0.00', '150000.00']); // a debit balance is nothing owed to the member
});

test('Death of the member: by the shares, rounded down, the kobo to the first named; not until they make 100%', () => {
  const s = rules.sharesOf(K('111666.67'), [{ name: 'A', share: '40.00' }, { name: 'B', share: '30.00' }, { name: 'C', share: '30.00' }]);
  assert.equal(s.ready, true);
  assert.deepEqual(s.list.map((b) => money.toDecimal(b.amount)), ['44666.67', '33500.00', '33500.00']);
  const short = rules.sharesOf(K('111666.67'), [{ name: 'A', share: '60.00' }, { name: 'B', share: '30.00' }]);
  assert.equal(short.ready, false);
  assert.equal(money.toDecimal(short.total), '90.00');
  assert.equal(rules.sharesOf(K('100.00'), []).ready, false);
  // two decimals of a share: 33.33 + 33.33 + 33.34 of 100.00 is 33.33, 33.33 and 33.34
  assert.deepEqual(rules.sharesOf(K('100.00'), [{ share: '33.33' }, { share: '33.33' }, { share: '33.34' }]).list.map((b) => money.toDecimal(b.amount)), ['33.33', '33.33', '33.34']);
});

test('a fingerprint changes with any figure', () => {
  assert.equal(rules.fingerprint({ a: 1n }), rules.fingerprint({ a: 1n }));
  assert.notEqual(rules.fingerprint({ a: 1n }), rules.fingerprint({ a: 2n }));
  assert.equal(rules.fingerprint({}).length, 64);
});
