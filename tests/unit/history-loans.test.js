'use strict';

/* What a member owes, out of the old register and payroll's history (scripts/import/history/loans.js). Every figure is worked out by hand. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { work, workedBack } = require('../../scripts/import/history/loans');
const { settle, koboOf, monthOf, periodOf } = require('../../scripts/import/history/read');

const RATES = [{ from_date: '2010-01-01', rate: '6.0000' }, { from_date: '2020-05-08', rate: '12.0000' }];
const LAST = monthOf('202701');
const COVER = { payroll: { first: monthOf('201501'), last: LAST, absent: new Set() }, ippis: { first: monthOf('201901'), last: LAST, absent: new Set([monthOf('202410')]) } };
/** n deductions of an amount from a month on; `skip` leaves some months out. */
const run = (from, n, kobo, { by = 'ippis', lent = false, skip = [] } = {}) => { const out = []; for (let m = monthOf(from); out.length < n; m += 1) if (!skip.includes(periodOf(m))) out.push({ month: m, kobo: typeof kobo === 'function' ? kobo(out.length) : kobo, source: by, lent }); return out; };
const go = (deductions, register = [], over = {}) => work({ register, deductions: deductions.flat().sort((a, b) => a.month - b.month), months: 24, rates: RATES, source: (s) => COVER[s], last: LAST, ...over });
const loan = (over) => ({ number: 'X1', batch: 'B1', date: '2026-01-15', amount: 25000000n, state: 'running', note: '', ...over });
// 250,000.00 at 12% is 280,000.00: 11,666.67 a month over 24, the last one 11,666.59
const WELFARE = 1166667n;
const brief = (b) => b.map((x) => [x.from, x.number, x.amount, x.taken, x.owed, x.effectiveOn, x.firstPeriod]);

test('a loan of the register: its months counted in payroll at its monthly amount, a kobo apart allowed', () => {
  const r = go([run('202602', 12, (i) => (i % 2 ? WELFARE : WELFARE - 1n))], [loan()]);
  assert.deepEqual(brief(r.bring), [['register', 'X1', 25000000n, 12, 28000000n - 12n * WELFARE, '2026-01-15', '202602']]); // 139,999.96
  assert.deepEqual([r.look, r.finished, r.unlent], [[], 0, null]);
});

test('a loan of the register deducted to the end is finished, and the next one of the same amount has its own months', () => {
  const r = go([run('202302', 30, WELFARE)], [loan({ number: 'OLD', date: '2023-01-10' }), loan({ number: 'NEW', date: '2025-01-20' })]);
  // February 2023 on: 24 are the old one's, to January 2025; 6 are the new one's, to July 2025, and nothing since
  assert.deepEqual(brief(r.bring), [['register', 'NEW', 25000000n, 6, 28000000n - 6n * WELFARE, '2025-01-20', '202502']]);
  assert.equal(r.finished, 1);
  assert.match(r.look[0].why, /stopped in 07\/2025\. What is left is still owed/);
  assert.equal(r.look[0].brought, true);
});

test('the rate is the one in force on the day of the loan', () => {
  // 120,000.00 at 6% is 127,200.00: 5,300.00 a month
  const r = go([run('202002', 10, 530000n)], [loan({ date: '2020-01-31', amount: 12000000n })]);
  assert.deepEqual([r.bring[0].rate, r.bring[0].owed], ['6.0000', 7420000n]); // 14 x 5,300.00
  assert.match(go([], [loan({ date: '2009-12-31' })]).look[0].why, /no rate in force on the day/);
});

test('stopped, closed by a claim, never deducted, from before the history, and other amounts deducted', () => {
  const stopped = go([run('202602', 3, WELFARE)], [loan({ state: 'stopped' })]);
  assert.deepEqual([stopped.bring, stopped.look.length], [[], 1]); // and its run is not a loan of payroll's own
  assert.match(stopped.look[0].why, /says it is stopped/);
  const closed = go([run('202602', 3, WELFARE)], [loan({ state: 'closed' })]);
  assert.deepEqual([closed.bring, closed.look, closed.finished], [[], [], 1]);
  const never = go([], [loan()]);
  assert.deepEqual(never.bring[0].owed, 28000000n);
  assert.match(never.look[0].why, /never deducted/);
  const old = go([run('201501', 5, 1104167n, { by: 'payroll' })], [loan({ date: '2014-08-01' })]); // 250,000.00 at 6%: 11,041.67 a month
  assert.deepEqual([old.bring, /before the history begins/.test(old.look[0].why)], [[], true]);
  const cut = go([run('201901', 5, 1104167n)], [loan({ date: '2018-08-01' })]); // IPPIS's history begins in January 2019
  assert.deepEqual([cut.bring, /before the history begins/.test(cut.look[0].why)], [[], true]);
  const other = go([run('202603', 11, 1400000n)], [loan()]);
  // 14,000.00 x 24 = 336,000.00, which is 300,000.00 at 12%
  assert.deepEqual(brief(other.bring), [['payroll', null, 30000000n, 11, 18200000n, '2026-03-01', '202603']]);
  assert.match(other.look[0].why, /other amounts than this loan’s 11,666\.67 a month/);
});

test('a loan only payroll knows: a run of IPPIS, two months missing allowed, the amount worked back', () => {
  const r = go([run('202506', 18, WELFARE, { skip: ['202509', '202510'] })]);
  assert.deepEqual(brief(r.bring), [['payroll', null, 25000000n, 18, 28000000n - 18n * WELFARE, '2025-06-01', '202506']]);
  assert.deepEqual(r.look, []);
  // three missing: two runs, of which the first stopped
  const two = go([run('202501', 4, WELFARE), run('202508', 18, WELFARE)]);
  assert.deepEqual(two.bring.map((b) => [b.taken, b.effectiveOn]), [[4, '2025-01-01'], [18, '2025-08-01']]);
  assert.match(two.look[0].why, /stopped in 04\/2025/);
  // October 2024 is missing for everybody, so it is not one of the two
  assert.equal(go([run('202406', 26, WELFARE, { skip: ['202409', '202410', '202411'] })]).finished, 1);
  // part of it by the Navy's own payroll before
  assert.deepEqual(go([run('202506', 5, WELFARE, { by: 'payroll' }), run('202511', 15, WELFARE)]).bring.map((b) => [b.taken, b.effectiveOn]), [[20, '2025-06-01']]);
});

test('after 24 months another loan begins, and one that is done is not brought in', () => {
  const r = go([run('202401', 37, WELFARE, { skip: [] })]);
  assert.deepEqual([r.finished, r.bring.map((b) => [b.taken, b.effectiveOn])], [1, [[13, '2026-01-01']]]);
  const done = go([run('202001', 24, WELFARE)]);
  assert.deepEqual([done.finished, done.bring, done.look], [1, [], []]);
});

test('an amount that is not a whole number of hundreds is brought in and listed; the kobo agree', () => {
  assert.deepEqual(workedBack(WELFARE, ['12.0000'], 24), { amount: 25000000n, rate: '12.0000', whole: true });
  // 10,000.00 x 24 = 240,000.00, and over 1.12 it is 214,285.71
  assert.deepEqual(workedBack(1000000n, ['12.0000'], 24), { amount: 21428571n, rate: '12.0000', whole: false });
  const r = go([run('202608', 6, 1000000n)]);
  assert.deepEqual([r.bring[0].amount, r.bring[0].monthly, r.bring[0].owed], [21428571n, 1000000n, 18000000n]);
  assert.match(r.look[0].why, /214,285\.71: not a whole number of hundreds/);
});

test('payroll deducts whole naira, and lent at another rate of the type', () => {
  // 400,000.00 at 6% is 17,666.67 a month, and payroll takes 17,667.00; 120,000.00 at 4% is 5,200.00
  assert.deepEqual(workedBack(1766700n, ['6.0000', '4.0000'], 24), { amount: 40000000n, rate: '6.0000', whole: true });
  assert.deepEqual(workedBack(520000n, ['6.0000', '4.0000'], 24), { amount: 12000000n, rate: '4.0000', whole: true });
  // of the register: 250,000.00 at 12% is 11,666.67, deducted as 11,667.00 and then 11,666.00
  const r = go([run('202602', 3, 1166700n), run('202605', 2, 1166600n)], [loan()]);
  assert.deepEqual(r.bring.map((b) => [b.from, b.taken, b.owed]), [['register', 5, 28000000n - 5n * WELFARE]]);
});

test('of the Navy’s own payroll only a run that is not finished and is of the last two years is listed', () => {
  const old = go([run('202301', 10, 1400000n, { by: 'payroll' })]);
  assert.deepEqual([old.bring, old.look, old.unlent], [[], [], { sum: 14000000n, months: 10 }]);
  assert.equal(go([run('202601', 10, 1400000n, { by: 'payroll' })]).look.length, 1);
});

test('a run from the first month of its source cannot be dated, nor what follows it; a single deduction is no loan unless it is the newest', () => {
  const r = go([run('201901', 30, WELFARE)]);
  assert.deepEqual([r.bring, r.look.length, /cannot be dated/.test(r.look[0].why)], [[], 1, true]);
  const single = go([run('202301', 1, WELFARE)]);
  assert.deepEqual([single.bring, single.look[0].what], [[], 'One deduction alone']);
  assert.deepEqual(go([run('202701', 1, WELFARE)]).bring.map((b) => [b.taken, b.effectiveOn]), [[1, '2027-01-01']]);
});

test('the Navy’s own payroll: amounts that fall every month are counted and no loan is made; a steady run is looked at', () => {
  const falling = go([run('202401', 20, (i) => 3000000n - BigInt(i) * 10000n, { by: 'payroll' })]);
  // 20 x 30,000.00 less 100.00 x (0 + ... + 19 = 190)
  assert.deepEqual([falling.bring, falling.look, falling.unlent], [[], [], { sum: 58100000n, months: 20 }]);
  const steady = go([run('202401', 20, 3000000n, { by: 'payroll', lent: true })]);
  assert.deepEqual([steady.bring, steady.unlent], [[], null]);
  assert.match(steady.look[0].why, /though payroll holds an amount lent/);
});

test('an amount that changes: both are brought in, and the list says it may be one loan', () => {
  const r = go([run('202506', 8, WELFARE), run('202602', 12, 1400000n)]);
  assert.deepEqual(r.bring.map((b) => b.taken), [8, 12]);
  assert.match(r.look[0].why, /Deductions of 14,000\.00 began in 02\/2026: it may be the same loan, changed/);
  assert.match(go([[{ month: monthOf('202501'), kobo: -5n, source: 'ippis', lent: false }]]).look[0].why, /below nothing/);
});

test('one deduction for a code and month: IPPIS before payroll, and of two classes the one the person was in last', () => {
  const classes = ['one', 'two', 'three'];
  const row = (over) => ({ code: 'PR308', month: 100, kobo: 500n, cls: 0, source: 0, file: 0, lent: false, ...over });
  const r = settle([row({}), row({ cls: 1, kobo: 700n }), row({ cls: 1, month: 112 }), row({ month: 88 }), row({ code: 'PR317', kobo: 9n })], classes);
  assert.deepEqual(r.deductions.map((d) => [d.month, d.code, d.kobo]), [[88, 'PR308', 500n], [100, 'PR308', 700n], [100, 'PR317', 9n], [112, 'PR308', 500n]]);
  assert.deepEqual(r.differ, [{ code: 'PR308', month: 100, taken: 700n, other: 500n, from: 'two', by: 'one' }]);
  const both = settle([row({ lent: true }), row({ source: 1, kobo: 501n }), row({ month: 101 }), row({ month: 101, source: 1 })], classes);
  assert.deepEqual([both.both.length, both.differ, both.deductions.map((d) => [d.kobo, d.source, d.lent])], [1, [], [[501n, 'ippis', true], [500n, 'ippis', false]]]);
  // the same class twice, in an older and a newer file: the newer
  assert.equal(settle([row({}), row({ file: 1, kobo: 800n })], classes).deductions[0].kobo, 800n);
});

test('an amount as a spreadsheet keeps it, to the kobo and never rounded', () => {
  const of = { '11666.67': 1166667n, '11666.670000000001': 1166667n, '11666.669999999998': 1166667n, '1.5E+3': 150000n, '-20': -2000n, '1,250.00': 125000n, '0.1': 10n, '100.10000000000001': 10010n, '5.125': null, '1e-3': null, abc: null, '': null, '1.234567': null };
  for (const [text, kobo] of Object.entries(of)) assert.equal(koboOf(text), kobo, text);
  // a loan's alone: the nearest kobo
  for (const [text, kobo] of [['2666.6666', 266667n], ['541.6667', 54167n], ['133.3333', 13333n], ['-7.125', -713n], ['11666.67', 1166667n], ['x', null]]) assert.equal(koboOf(text, { near: true }), kobo, text);
});

test('a lost month counts as deducted only for a loan deducted before and after it, and only when it is named', () => {
  const lost = [monthOf('202407'), monthOf('202410')];
  // January 2024 on for 24 months, two of them lost: 22 recorded, and it is finished; not named, two months are still owed
  const whole = run('202401', 22, WELFARE, { skip: ['202407', '202410'] });
  assert.deepEqual([go([whole]).bring[0].taken, go([whole]).finished], [22, 0]);
  const r = go([whole], [], { lost });
  assert.deepEqual([r.bring, r.finished, r.filled], [[], 1, 2]);
  // of the register: March 2024 on, 10 recorded to February 2025, and 12 counted
  const own = go([run('202403', 10, WELFARE, { skip: ['202407', '202410'] })], [loan({ date: '2024-02-15' })], { lost });
  assert.deepEqual([own.bring[0].taken, own.bring[0].owed], [12, 28000000n - 12n * WELFARE]);
  // recorded in one of them: nothing is added to it; ended in the month before one, or begun in the month after: nothing either
  assert.equal(go([run('202403', 11, WELFARE, { skip: ['202410'] })], [], { lost }).filled, 1);
  assert.equal(go([run('202401', 9, WELFARE)], [], { lost: [monthOf('202410')] }).filled, 0);
  assert.equal(go([run('202411', 5, WELFARE)], [], { lost }).filled, 0);
  // another amount after it is another loan's
  assert.equal(go([run('202401', 9, WELFARE), run('202411', 5, 560000n)], [], { lost }).filled, 0);
  // what the Navy's own payroll took is not IPPIS's to lose
  assert.equal(go([run('202401', 20, WELFARE, { by: 'payroll', skip: ['202410'] })], [], { lost }).filled, 0);
});
