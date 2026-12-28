'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const clock = require('../../src/shared/clock');
const period = require('../../src/shared/period');

const { PeriodError } = period;

test('parse reads a YYYYMM period', () => {
  assert.deepEqual(period.parse('202612'), { year: 2026, month: 12, code: '202612' });
  assert.deepEqual(period.parse('202601'), { year: 2026, month: 1, code: '202601' });
});

test('parse refuses anything else', () => {
  for (const bad of [202612, '2026-12', '20261', '2026120', '202600', '202613', '002612', ' 202612', '', null, undefined]) {
    assert.throws(() => period.parse(bad), PeriodError, String(bad));
  }
});

test('next and previous cross the year', () => {
  assert.equal(period.next('202601'), '202602');
  assert.equal(period.next('202612'), '202701');
  assert.equal(period.previous('202601'), '202512');
  assert.equal(period.previous('202610'), '202609');
  assert.throws(() => period.next('999912'), PeriodError);
  assert.throws(() => period.previous('100001'), PeriodError);
});

test('the first and last day, in long, short and leap months', () => {
  assert.deepEqual([period.firstDay('202612'), period.lastDay('202612')], ['2026-12-01', '2026-12-31']);
  assert.deepEqual(['202609', '202602', '202802', '210002'].map(period.lastDay), ['2026-09-30', '2026-02-28', '2028-02-29', '2100-02-28']);
});

test('the day is Nigeria\'s: an hour ahead of UTC all year', () => {
  assert.equal(clock.today(new Date('2026-12-31T22:59:59Z')), '2026-12-31');
  assert.equal(clock.today(new Date('2026-12-31T23:00:00Z')), '2027-01-01');
  assert.equal(clock.today(new Date('2026-06-30T23:30:00Z')), '2026-07-01');
});

test('compare and label', () => {
  assert.equal(period.compare('202512', '202601'), -1);
  assert.equal(period.compare('202601', '202512'), 1);
  assert.equal(period.compare('202601', '202601'), 0);
  assert.throws(() => period.compare('202601', 'x'), PeriodError);
  assert.equal(period.label('202601'), 'January 2026');
  assert.equal(period.label('202612'), 'December 2026');
});
