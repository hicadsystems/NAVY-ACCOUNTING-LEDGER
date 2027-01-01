'use strict';

/* What the old books hold, tidied the way the uploads tidy a file (scripts/import/tidy.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const tidy = require('../../scripts/import/tidy');

test('spaces, case and the words that only filled a box', () => {
  assert.equal(tidy.text('  Ada \u200b  Eze '), 'Ada Eze');
  assert.equal(tidy.key(' Lt/Cdr. '), 'LTCDR');
  assert.equal(tidy.code(' 1300 - 0001'), '1300-0001');
  for (const v of ['N/A', 'nil', ' None ', '-', '0', '000', null, '']) assert.equal(tidy.filled(v), '');
  assert.equal(tidy.filled('0803'), '0803');
});

test('a date nobody gave is no date', () => {
  for (const v of ['0001-01-01', '1900-01-01', '', null, '2023-02-30']) assert.equal(tidy.date(v), null);
  assert.equal(tidy.date('2023-07-21'), '2023-07-21');
  assert.equal(tidy.shownDate('2023-07-21'), '21/07/2023');
});

test('an amount is taken to the kobo and never rounded', () => {
  assert.equal(tidy.amount('200000.0000'), 20000000n);
  assert.equal(tidy.amount('-0.5'), -50n);
  assert.equal(tidy.amount(null), null);
  assert.equal(tidy.tryAmount('10.1200').kobo, 1012n);
  assert.match(tidy.tryAmount('10.1201').wrong, /more than two decimals/);
  assert.match(tidy.tryAmount('10,5').wrong, /./);
});

test('two names share a word, and an initial is not one', () => {
  assert.equal(tidy.shareAWord('EZE Ada M.', 'eze-obi M'), true);
  assert.equal(tidy.shareAWord('EZE Ada M.', 'Musa M'), false);
});
