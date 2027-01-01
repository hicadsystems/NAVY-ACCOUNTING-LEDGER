'use strict';

/* The money rules of loans, with figures worked out by hand. */
const test = require('node:test');
const assert = require('node:assert/strict');
const money = require('../../src/shared/money');
const rules = require('../../src/modules/loans/loans.rules');
const { divide } = require('../../src/modules/loans/loans.divide');

const k = (text) => money.parse(text);
const text = money.toDecimal;

test('LN2: interest once on the whole amount, whatever the months', () => {
  const t = rules.terms(k('100000.00'), '12.0000', 24);
  assert.deepEqual([t.interest, t.total, t.monthly, t.last].map(text), ['12000.00', '112000.00', '4666.67', '4666.59']);
  assert.equal(text(rules.terms(k('100000.00'), '12', 6).interest), '12000.00');
  assert.equal(text(rules.terms(k('33333.33'), '7.5', 12).interest), '2500.00'); // 2,499.99975
  assert.equal(text(rules.terms(k('500000.00'), '0', 12).interest), '0.00');
  assert.equal(text(rules.terms(k('200000.00'), '0.5', 10).interest), '1000.00');
});

test('LN4: the total over the months to the kobo, and the last month takes the rest', () => {
  const t = rules.terms(k('103000.00'), '0', 12);
  assert.deepEqual([t.monthly, t.last].map(text), ['8583.33', '8583.37']);
  const rows = rules.schedule({ amount: k('100000.00'), interest: k('12000.00'), months: 24, firstPeriod: '202701' });
  assert.equal(rows.length, 24);
  assert.deepEqual([rows[0].period, rows[11].period, rows[12].period, rows[23].period], ['202701', '202712', '202801', '202812']);
  assert.deepEqual([rows[0].deducted, rows[0].principal, rows[0].interest, rows[0].after].map(text), ['4666.67', '4166.67', '500.00', '107333.33']);
  assert.deepEqual([rows[23].before, rows[23].deducted, rows[23].principal, rows[23].interest, rows[23].after].map(text), ['4666.59', '4666.59', '4166.59', '500.00', '0.00']);
  for (const [key, of] of [['deducted', '112000.00'], ['principal', '100000.00'], ['interest', '12000.00']]) assert.equal(text(rows.reduce((s, r) => s + r[key], 0n)), of);
});

test('a plan is whole and ends at nothing, whatever the amount and months', () => {
  for (let i = 1; i < 400; i += 1) {
    const amount = BigInt(i) * 98765n + 1n;
    const months = (i % 60) + 1;
    const { interest } = rules.terms(amount, `${i % 20}.${i % 10}5`, months);
    const rows = rules.schedule({ amount, interest, months });
    assert.equal(rows[rows.length - 1].after, 0n);
    assert.equal(rows.reduce((s, r) => s + r.principal, 0n), amount);
    assert.equal(rows.reduce((s, r) => s + r.interest, 0n), interest);
    assert.ok(rows.every((r) => r.interest >= 0n && r.principal >= 0n && r.deducted > 0n));
  }
});

test('LN3: the review in force on the effective date, to the day, and not by the year alone', () => {
  const rates = [{ id: 1, from_date: '2026-01-01', rate: '12.0000' }, { id: 2, from_date: '2026-11-01', rate: '10.0000' }];
  assert.equal(rules.rateOn(rates, '2026-10-31').id, 1); // by the year alone the old procedures take 10%
  assert.equal(rules.rateOn(rates, '2026-11-01').id, 2);
  assert.equal(rules.rateOn(rates, '2025-12-31'), null);
});

test('a loan stopped and started again: nothing is due in between, and the plan moves on', () => {
  const list = rules.pauses([{ kind: 'stop', from_period: '202703' }, { kind: 'reactivate', from_period: '202706' }]);
  assert.deepEqual(list, [{ from: '202703', to: '202705' }]);
  assert.deepEqual(['202702', '202703', '202705', '202706'].map((p) => rules.isPaused(list, p)), [false, true, true, false]);
  const rows = rules.schedule({ amount: k('4000.00'), interest: 0n, months: 4, firstPeriod: '202701', paused: list });
  assert.deepEqual(rows.map((r) => r.period), ['202701', '202702', '202706', '202707']);
  // stopped, then retired, with no end: what comes after has no month
  const open = rules.pauses([{ kind: 'stop', from_period: '202703' }, { kind: 'retired', from_period: '202705' }]);
  assert.deepEqual(open, [{ from: '202703', to: null }]);
  assert.deepEqual(rules.schedule({ amount: k('4000.00'), interest: 0n, months: 4, firstPeriod: '202701', paused: open }).map((r) => r.period), ['202701', '202702', null, null]);
  // started again from the month it was stopped in: it never stood still
  assert.deepEqual(rules.pauses([{ kind: 'stop', from_period: '202703' }, { kind: 'reactivate', from_period: '202703' }]), []);
});

const loan = (id, total, monthly, months, more = {}) => ({ id, typeId: 1, start: k(total), monthly: k(monthly), rest: k(total) - k(monthly) * BigInt(months), firstPeriod: '202701', paused: [], ...more });
const came = (id, period, amount, more = {}) => ({ id, period, amount: k(amount), ...more });
const month = (n) => `2027${String(n).padStart(2, '0')}`;
const partsOf = (d, id) => d.parts.get(id).map((p) => [p.loanId, text(p.amount)]);

test('what is due comes from what is owed: short, missed and the last month', () => {
  const l = loan(1, '103000.00', '8583.33', 12);
  assert.equal(text(rules.dueIn(l, k('103000.00'), '202612')), '0.00'); // before the first month
  assert.equal(text(rules.dueIn(l, k('103000.00'), '202701')), '8583.33');
  assert.equal(text(rules.dueIn(l, k('98000.00'), '202702')), '8583.33'); // 5,000 came in January: the short 3,583.33 is not added
  assert.equal(text(rules.dueIn(l, k('8583.37'), '202712')), '8583.37'); // the last takes the 4 kobo
  assert.equal(text(rules.dueIn(l, k('17166.70'), '202712')), '8583.33'); // one was missed: it is due after the last
  assert.equal(text(rules.dueIn(l, k('8583.37'), '202801')), '8583.37');
  assert.equal(text(rules.dueIn(l, k('0.00'), '202712')), '0.00');
});

test('12 instalments bring a loan to exactly nothing', () => {
  const receipts = Array.from({ length: 12 }, (_, i) => came(i + 1, month(i + 1), i === 11 ? '8583.37' : '8583.33'));
  const d = divide([loan(1, '103000.00', '8583.33', 12)], receipts);
  assert.deepEqual([d.owed.get(1), d.credit, d.ended.get(1)], [0n, 0n, 12]);
});

test('above what is owed it stands in credit, and a loan paid out later takes it up', () => {
  const first = loan(1, '1000.00', '500.00', 2);
  const receipts = [came(1, '202701', '500.00'), came(2, '202702', '700.00')];
  const d = divide([first], receipts);
  assert.deepEqual([d.owed.get(1), text(d.credit)], [0n, '200.00']);
  assert.deepEqual(partsOf(d, 2), [[1, '500.00'], [null, '200.00']]);
  const e = divide([first, loan(2, '600.00', '300.00', 2, { firstPeriod: '202704' })], receipts);
  assert.deepEqual([text(e.owed.get(2)), e.credit], ['400.00', 0n]);
  assert.deepEqual(partsOf(e, 2), [[1, '500.00'], [2, '200.00']]);
  // somebody with no loan at all
  assert.equal(text(divide([], receipts).credit), '1200.00');
});

test('what was refunded of a receipt counts for nothing more: no later loan takes it, and the rest stays in credit', () => {
  const first = loan(1, '1000.00', '500.00', 2);
  const later = loan(2, '600.00', '300.00', 2, { firstPeriod: '202704' });
  const receipts = (refunded) => [came(1, '202701', '500.00'), came(2, '202702', '700.00', { refunded: k(refunded) })];
  const all = divide([first, later], receipts('200.00'));
  assert.deepEqual([all.owed.get(1), text(all.owed.get(2)), all.credit, partsOf(all, 2)], [0n, '600.00', 0n, [[1, '500.00']]]);
  const part = divide([first], receipts('50.05'));
  assert.deepEqual([text(part.credit), partsOf(part, 2)], ['149.95', [[1, '500.00'], [null, '149.95']]]);
  // somebody with no loan at all
  assert.equal(text(divide([], [came(1, '202701', '10.00', { refunded: k('9.99') })]).credit), '0.01');
});

test('two loans: the oldest first up to its instalment, then the next, and what is left to the oldest', () => {
  const loans = [loan(1, '12000.00', '1000.00', 12), loan(2, '6000.00', '500.00', 12)];
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '1500.00')]), 1), [[1, '1000.00'], [2, '500.00']]);
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '700.00')]), 1), [[1, '700.00']]);
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '1800.00')]), 1), [[1, '1300.00'], [2, '500.00']]);
  // a supplement of the same month goes on where the first posting ended
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '700.00'), came(2, '202701', '800.00')]), 2), [[1, '300.00'], [2, '500.00']]);
  // stopped: nothing of it is due, so it only takes what the other does not need
  const stopped = [{ ...loans[0], paused: [{ from: '202701', to: null }] }, loans[1]];
  assert.deepEqual(partsOf(divide(stopped, [came(1, '202701', '900.00')]), 1), [[2, '500.00'], [1, '400.00']]);
});

test('a pay code that names a type goes to its loans first, and to the others only when those are paid', () => {
  const loans = [loan(1, '12000.00', '1000.00', 12), loan(2, '900.00', '500.00', 2, { typeId: 7 })];
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '500.00', { codes: [{ typeId: 7, amount: k('500.00') }] })]), 1), [[2, '500.00']]);
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '1100.00', { codes: [{ typeId: 7, amount: k('1100.00') }] })]), 1), [[2, '900.00'], [1, '200.00']]);
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '1500.00', { codes: [{ typeId: null, amount: k('1000.00') }, { typeId: 7, amount: k('500.00') }] })]), 1), [[2, '500.00'], [1, '1000.00']]);
});

test('what repaid a loan stays there when a loan of the type its code names is paid out later', () => {
  const old = loan(1, '1000.00', '500.00', 2);
  const later = (after) => loan(2, '600.00', '300.00', 2, { typeId: 7, firstPeriod: '202704', after });
  const coded = (id, period, amount) => came(id, period, amount, { codes: [{ typeId: 7, amount: k(amount) }] });
  const before = [coded(1, '202701', '500.00'), coded(2, '202702', '500.00')];
  const d = divide([old, later(2)], before);
  assert.deepEqual([d.owed.get(1), text(d.owed.get(2)), partsOf(d, 1), partsOf(d, 2)], [0n, '600.00', [[1, '500.00']], [[1, '500.00']]]);
  // what stood in credit is taken up, and before what comes next
  const e = divide([old, later(2)], [before[0], coded(2, '202702', '650.00'), coded(3, '202704', '500.00')]);
  assert.deepEqual([partsOf(e, 2), partsOf(e, 3), text(e.credit)], [[[1, '500.00'], [2, '150.00']], [[2, '450.00'], [null, '50.00']], '50.00']);
  // what comes after it goes to it first
  const f = divide([old, later(1)], [before[0], coded(2, '202704', '300.00')]);
  assert.deepEqual([partsOf(f, 2), text(f.owed.get(1))], [[[2, '300.00']], '500.00']);
});

test('a repayment given for a loan goes to that loan', () => {
  const loans = [loan(1, '12000.00', '1000.00', 12), loan(2, '6000.00', '500.00', 12)];
  assert.deepEqual(partsOf(divide(loans, [came(1, '202701', '6000.00', { loanId: 2 })]), 1), [[2, '6000.00']]);
});

test('nothing is lost and nothing is over while anything is owed, for any loans and receipts', () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 300; round += 1) {
    const loans = Array.from({ length: random(4) }, (_, i) => {
      const months = random(24) + 1;
      const start = BigInt(random(5000000) + 100);
      const monthly = rules.over(start, months) || 1n;
      return { id: i + 1, typeId: random(2) + 1, start, monthly, rest: start - monthly * BigInt(months), firstPeriod: month(random(12) + 1), paused: random(4) ? [] : [{ from: month(random(12) + 1), to: null }], after: random(20) };
    });
    const receipts = Array.from({ length: random(20) }, (_, i) => {
      const amount = BigInt(random(700000) + 1);
      const named = loans.length && !random(5) ? random(loans.length) + 1 : null;
      return { id: i + 1, period: month(random(12) + 1), amount, loanId: named && loans[named - 1].after < i + 1 ? named : null, codes: named ? [] : [{ typeId: [1, 2, null][random(3)], amount }] };
    });
    const d = divide(loans, receipts);
    const owed = [...d.owed.values()].reduce((a, b) => a + b, 0n);
    const lent = loans.reduce((a, l) => a + l.start, 0n);
    const paid = receipts.reduce((a, r) => a + r.amount, 0n);
    assert.equal(owed - d.credit, lent - paid);
    assert.ok(owed === 0n || d.credit === 0n);
    assert.ok([...d.owed.values()].every((v) => v >= 0n));
    for (const r of receipts) assert.equal(d.parts.get(r.id).reduce((a, p) => a + p.amount, 0n), r.amount);
  }
});

test('an application number is the service number, the type and the month', () => {
  assert.equal(rules.applicationNumber('TT/1001', 'WL', '2026-12-09'), 'TT1001WL202612');
  assert.equal(rules.rateText('12.0000'), '12');
  assert.equal(rules.rateText('12.5000'), '12.5');
  assert.equal(rules.rateText('100'), '100');
});
