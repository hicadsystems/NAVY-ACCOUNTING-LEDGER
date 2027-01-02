'use strict';

/* What is known of payroll's months: where one is read from, December's traps, the column of a month, and amounts. */
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { whereIs, historyColumn, decimal, total } = require('../../src/modules/payroll-source/payroll.rules');
const { isDatabase } = require('../../src/modules/payroll-source/payroll.there');
const { TABLES } = require('../../src/modules/payroll-source/payroll.columns');
const { sourceKey, wording, comesFrom, ownLines, why, HELD, mayNotApprove, mayNotApproveSupplement } = require('../../src/modules/payroll/payroll.choices');

const at = (year, month, previous, stage = '999.00') => ({ year: String(year), month: String(month), previous: String(previous), stage: String(stage) });
const says = (row, period) => { const w = whereIs(row, period); return w.from || w.problem; };

test('a month is closed when the class has moved past it, and worked on when it is there and calculated', () => {
  assert.equal(says(at(2026, 12, 11), '202611'), 'history');
  assert.equal(says(at(2026, 11, 10), '202611'), 'working');
  assert.match(says(at(2026, 11, 10, 777), '202611'), /has not finished calculating November 2026/);
  assert.match(says(at(2026, 11, 10, 0), '202611'), /has not finished calculating/);
  assert.match(says(at(2026, 10, 9), '202611'), /still on October 2026/);
  assert.match(says(at(2026, 11, 11), '202611'), /not say for certain/);
});

test('December: month-end leaves the year and the month, and only the previous month says it is closed', () => {
  assert.equal(says(at(2026, 12, 11), '202612'), 'working');
  assert.equal(says(at(2026, 12, 12), '202612'), 'history'); // closed, and year-end has not run
  assert.equal(says(at(2026, 12, 12, 0), '202612'), 'history'); // closed whatever the stage
  assert.equal(says(at(2027, 1, 12, 0), '202612'), 'history'); // year-end has run
  assert.match(says(at(2026, 12, 11, 666), '202612'), /has not finished calculating December 2026/);
  assert.match(says(at(2026, 12, 10), '202612'), /not say for certain whether December 2026 is closed/);
  assert.match(says(at(2026, 12, 0), '202612'), /not say for certain/);
  // January 2027 while the class stands at December, closed or not: payroll is not there yet
  assert.match(says(at(2026, 12, 12), '202701'), /still on December 2026/);
  assert.equal(says(at(2027, 1, 12), '202701'), 'working');
});

test('a row that is missing or makes no sense is never taken for a month', () => {
  for (const row of [null, undefined, {}, at('', 12, 11), at(2026, 13, 12), at(2026, 0, 12), at('20x6', 12, 11), at(2026, 12, 11, ''), at(2026, 12, 'x'), at(2026, 12, 13)]) assert.match(says(row, '202612'), /cannot be read/, JSON.stringify(row));
});

test('the column of a month is one of the twelve named, from a month that was checked', () => {
  assert.deepEqual(['202601', '202609', '202612'].map((p) => TABLES.history.columns[historyColumn(p)][0]), ['amtthismth1', 'amtthismth9', 'amtthismth12']);
  for (const wrong of ['202613', '202600', '2026', "202601' OR 1", 1, null]) assert.throws(() => historyColumn(wrong));
});

test('amounts stay exact: two decimals, or as many as payroll has up to four', () => {
  assert.deepEqual(['1000', '1000.5000', '-0.0100', '0.0050', '0012.30', '-0.0000', '12345678901.2300'].map(decimal), ['1000.00', '1000.50', '-0.01', '0.005', '12.30', '0.00', '12345678901.23']);
  for (const no of ['', null, undefined, 'x', '1,000.00', '1.00005', '1e3', ' ']) assert.equal(decimal(no), null, String(no));
  assert.equal(total(['0.10', '0.20', '-0.05']), '0.25');
  assert.equal(total(['-100.00', '99.995']), '-0.005');
  assert.equal(total(['9007199254740993.01', '0.01']), '9007199254740993.02'); // past what a float can hold
  assert.equal(total([]), '0.00');
  assert.equal(total(['1.00', 'x']), null);
});

test('a class database’s name is checked before it is used', () => {
  for (const good of ['ratings', 'pay_3', 'Pay-Central', 'a$b']) assert.ok(isDatabase(good), good);
  for (const bad of ['', null, 'a`b', 'a b', 'a.b', 'a;b', "a'b", 'mysql', 'Information_Schema', 'sys', 'performance_schema', 'x'.repeat(65)]) assert.ok(!isDatabase(bad), String(bad));
});

test('source keys and words: one key for a class and month, another month is said, and a supplement has a key of its own', () => {
  assert.equal(sourceKey({ fundCode: 'NVP', classCode: '3', period: '202612' }), 'payroll:NVP:3:202612');
  assert.equal(sourceKey({ fundCode: 'NVP', classCode: '3', period: '202612', supplement: 2 }), 'payroll:NVP:3:202612:s2');
  const of = { className: 'RATE A', period: '202612' };
  assert.equal(wording({ ...of, open: '202612' }).narration, 'Payroll deductions of December 2026, RATE A');
  assert.equal(wording({ ...of, open: '202701', supplement: 1 }).narration, 'Payroll deductions of December 2026, RATE A, supplement 1, posted in January 2027');
});

test('Yes comes from IPPIS, and everything else from the Navy', () => {
  assert.deepEqual([true, false, null, undefined].map(comesFrom), ['ippis', 'navy', 'navy', 'navy']);
  for (const state of HELD) assert.ok(why(state), state);
  // one amount of a code for a person: IPPIS's, or the Navy's own where IPPIS has none; of any other code the Navy's alone
  const says = { PR401: true, PR409: false, PR777: null };
  const lines = [['AB/1', 'PR401', 'navy'], ['ab 1', 'PR401', 'ippis'], ['AB/2', 'PR401', 'navy'], ['AB/3', 'PR401', 'ippis'], ['AB/1', 'PR409', 'navy'], ['AB/1', 'PR409', 'ippis'], ['AB/2', 'PR409', 'ippis'], ['AB/1', 'PR777', 'navy'], ['AB/1', 'PR888', 'ippis']].map(([number, code, source]) => ({ number, code, source }));
  assert.deepEqual(ownLines(lines, (l) => says[l.code]).map((l) => `${l.number} ${l.code} ${l.source}`), ['ab 1 PR401 ippis', 'AB/2 PR401 navy', 'AB/3 PR401 ippis', 'AB/1 PR409 navy', 'AB/1 PR777 navy']);
});

test('whoever took a month in, or sent it, or took in the lines that came later, approves none of it', () => {
  assert.deepEqual([1, 2, 3].map((id) => mayNotApprove({ taken_by: 1, sent_by: 2 }, id)), [true, true, false]);
  assert.deepEqual([1, 2, 3, 4].map((id) => mayNotApproveSupplement({ taken_by: 1, added_by: 3 }, { sent_by: 2 }, id)), [false, true, true, false]);
});
