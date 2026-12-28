'use strict';

// Every expected figure here is worked by hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const money = require('../../src/shared/money');

const { MoneyError } = money;

test('parse reads text into kobo', () => {
  assert.equal(money.parse('0'), 0n);
  assert.equal(money.parse('1'), 100n);
  assert.equal(money.parse('1.5'), 150n);
  assert.equal(money.parse('1.05'), 105n);
  assert.equal(money.parse('1250.00'), 125000n);
  assert.equal(money.parse('1,250,000.75'), 125000075n);
  assert.equal(money.parse('-0.01'), -1n);
  assert.equal(money.parse(' 10.10 '), 1010n);
});

test('parse keeps every kobo of a large amount, which a number would not', () => {
  assert.equal(money.parse('99999999999999999.99'), 9999999999999999999n);
  assert.equal(money.parse('-99999999999999999.99'), -9999999999999999999n);
  assert.equal(money.toDecimal(money.parse('90071992547409.93')), '90071992547409.93');
  assert.throws(() => money.parse('100000000000000000.00'), MoneyError);
});

test('parse refuses numbers, floats, exponents, extra decimals and bad commas', () => {
  for (const bad of [1, 1.5, 0.1 + 0.2, 100n, null, undefined, {}]) {
    assert.throws(() => money.parse(bad), MoneyError, String(bad));
  }
  for (const bad of ['', ' ', '1e3', '1E+3', '1.234', '0.001', '1.', '.5', '1,23.00', '12,3456', '1 000', '+1', '--1', '₦10', 'abc', 'NaN', 'Infinity', '0x10']) {
    assert.throws(() => money.parse(bad), MoneyError, JSON.stringify(bad));
  }
});

test('toDecimal and format write kobo back', () => {
  assert.equal(money.toDecimal(0n), '0.00');
  assert.equal(money.toDecimal(5n), '0.05');
  assert.equal(money.toDecimal(-5n), '-0.05');
  assert.equal(money.toDecimal(125000n), '1250.00');
  assert.equal(money.format(0n), '₦0.00');
  assert.equal(money.format(99999n), '₦999.99');
  assert.equal(money.format(100000n), '₦1,000.00');
  assert.equal(money.format(-123456789n), '-₦1,234,567.89');
  assert.equal(money.format(123456789n, { symbol: false }), '1,234,567.89');
  assert.equal(money.format(9999999999999999999n), '₦99,999,999,999,999,999.99');
});

test('add, subtract and compare', () => {
  // 0.10 + 0.20 = 0.30 exactly
  assert.equal(money.add(money.parse('0.10'), money.parse('0.20')), 30n);
  assert.equal(money.add(), 0n);
  assert.equal(money.add(125000n, -25000n, 1n), 100001n);
  // 100.00 - 250.50 = -150.50
  assert.equal(money.subtract(10000n, 25050n), -15050n);
  assert.equal(money.compare(1n, 2n), -1);
  assert.equal(money.compare(2n, 1n), 1);
  assert.equal(money.compare(-1n, -1n), 0);
  assert.throws(() => money.add(1n, 2), MoneyError);
  assert.throws(() => money.add('1.00'), MoneyError);
  assert.throws(() => money.subtract(1n, 0.5), MoneyError);
  assert.throws(() => money.add(money.MAX_KOBO, 1n), MoneyError);
});

test('multiply by a rate, each rounding', () => {
  // 1,000.00 at 7.5% = 75.00
  assert.equal(money.multiply(100000n, '0.075', 'half-up'), 7500n);
  // 0.25 x 0.5 = 12.5 kobo
  assert.equal(money.multiply(25n, '0.5', 'half-up'), 13n);
  assert.equal(money.multiply(25n, '0.5', 'half-even'), 12n);
  assert.equal(money.multiply(25n, '0.5', 'down'), 12n);
  assert.equal(money.multiply(25n, '0.5', 'up'), 13n);
  // 0.35 x 0.5 = 17.5 kobo: the even kobo is 18
  assert.equal(money.multiply(35n, '0.5', 'half-even'), 18n);
  // 1.00 x 0.333 = 33.3 kobo
  assert.equal(money.multiply(100n, '0.333', 'half-up'), 33n);
  assert.equal(money.multiply(100n, '0.333', 'up'), 34n);
  // a negative amount rounds as the mirror of the positive one
  assert.equal(money.multiply(-25n, '0.5', 'half-up'), -13n);
  assert.equal(money.multiply(-25n, '0.5', 'down'), -12n);
  assert.equal(money.multiply(25n, '-0.5', 'half-up'), -13n);
  // large: 90,000,000,000,000.01 x 2 = 180,000,000,000,000.02
  assert.equal(money.multiply(9000000000000001n, '2', 'half-up'), 18000000000000002n);
});

test('multiply refuses a number for a rate and a rounding left unsaid', () => {
  assert.throws(() => money.multiply(100n, 0.5, 'half-up'), MoneyError);
  assert.throws(() => money.multiply(100n, '1e2', 'half-up'), MoneyError);
  assert.throws(() => money.multiply(100n, '0.5'), MoneyError);
  assert.throws(() => money.multiply(100n, '0.5', 'nearest'), MoneyError);
  assert.throws(() => money.multiply(100, '0.5', 'down'), MoneyError);
});

test('split loses no kobo', () => {
  assert.deepEqual(money.split(100n, 3), [34n, 33n, 33n]);
  assert.deepEqual(money.split(101n, 3), [34n, 34n, 33n]);
  assert.deepEqual(money.split(-100n, 3), [-34n, -33n, -33n]);
  assert.deepEqual(money.split(2n, 4), [1n, 1n, 0n, 0n]);
  assert.deepEqual(money.split(500n, 1), [500n]);
  // 1,000,000.00 over 7 months: 100000000 kobo = 7 x 14285714 + 2
  const parts = money.split(100000000n, 7);
  assert.deepEqual(parts, [14285715n, 14285715n, 14285714n, 14285714n, 14285714n, 14285714n, 14285714n]);
  assert.equal(money.add(...parts), 100000000n);
  for (const bad of [0, -1, 1.5, '3', 3n]) assert.throws(() => money.split(100n, bad), MoneyError, String(bad));
});

test('the screen helper writes the same amounts as the server', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../../public/js/core/money.js'), 'utf8');
  const { formatMoney } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  for (const text of ['0.00', '0.05', '-0.05', '999.99', '1000.00', '-1234567.89', '99999999999999999.99']) {
    assert.equal(formatMoney(text), money.format(money.parse(text)), text);
  }
  assert.equal(formatMoney('5'), '₦5.00');
  assert.equal(formatMoney('-0.00'), '₦0.00');
  assert.equal(formatMoney('1234.5', { symbol: false }), '1,234.50');
  assert.equal(formatMoney(null), 'N/A');
  assert.equal(formatMoney('', { empty: '-' }), '-');
  assert.throws(() => formatMoney(12.5), TypeError);
  assert.throws(() => formatMoney('1.234'), TypeError);
  assert.throws(() => formatMoney('1e3'), TypeError);
});

test('a balance is read as an amount and its side, and nil has none', () => {
  assert.equal(money.sided(125050n), '1,250.50 Dr');
  assert.equal(money.sided(-125050n), '1,250.50 Cr');
  assert.equal(money.sided(0n), '0.00');
});
