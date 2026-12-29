'use strict';

process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { rankFinder } = require('../../src/modules/members/members.refresh');

// the Rank table as its seed makes it
const seed = fs.readFileSync(path.join(__dirname, '../../src/db/seeds/001_static_tables.sql'), 'utf8').split('ref_state')[0];
const ranks = [...seed.matchAll(/\('([^']+)', '([^']+)', (\d+)/g)].map(([, name, code, n]) => ({ id: Number(n), name, code }));

test('the seed has payroll’s 22 ranks in payroll’s order', () => {
  assert.deepEqual(ranks.map((r) => r.id), Array.from({ length: 22 }, (_, i) => i + 1));
  assert.equal(new Set(ranks.map((r) => r.code)).size, 22);
});

test('each of them is found as payroll writes it, whatever the case, spaces or slashes', () => {
  const find = rankFinder(ranks);
  const theirs = ['Trainee', 'OS', 'SM', 'AB', 'LS', 'PO', 'WO', 'MWO', 'Cadet', 'NWO', 'Midshipman', 'S/Lt', 'Lt', 'Lt/Cdr', 'Cdr', 'Capt', 'Cdre', 'R/Adm', 'V/Adm', 'Adm', 'Contract', 'Retired'];
  theirs.forEach((title, i) => {
    for (const written of [title, title.toUpperCase(), title.toLowerCase(), title.replace('/', ' '), title.replace('/', ' / '), title.replace('/', ''), ` ${title}. `]) assert.equal(find(written), i + 1, written);
  });
});

test('a title that is no rank is not guessed at', () => {
  const find = rankFinder(ranks, new Map([['TR', 'Trainee'], ['CPO', 'Chief Petty Officer']]));
  assert.equal(find('TR'), 1); // by what payroll's own list says it stands for
  for (const other of ['CPO', 'SURG LT', 'LT CDR (E)', 'A/SLT', '', null]) assert.equal(find(other), null, String(other));
});
