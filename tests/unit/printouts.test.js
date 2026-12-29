'use strict';

/* Every printout is headed the same way, from one place: the Navy, the directorate, then the fund (the owner's answer A9). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { signatures } = require('../../src/shared/organisation');

const root = path.join(__dirname, '..', '..', 'src');
const files = (dir, end) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter((f) => f.endsWith(end)).map((f) => path.join(root, dir, f));

test('what is printed names its fund first, or says it is of all funds', () => {
  const calls = files('modules', '.js').flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/renderPdf\(('[a-z-]+'|\w+), (\{\s*\w+|\w+)/g)].map((m) => [path.basename(f), m[1], m[2].replace(/\s+/g, ' ')]));
  const book = ([, template]) => template === "'user-guide-book'"; // the guide has a cover of its own
  assert.deepEqual(calls.filter((c) => !book(c) && c[2] !== '{ fund'), []);
  assert.ok(calls.filter((c) => !book(c)).length >= 14);
});

test('no template writes a heading of its own', () => {
  for (const f of files('templates/printouts', '.hbs')) {
    const text = fs.readFileSync(f, 'utf8');
    assert.ok(!/NIGERIAN NAVY|NON-P\w+ FUND/.test(text), f);
    if (!/partials|-book\.hbs$/.test(f)) assert.ok(text.includes('{{> header}}'), f);
  }
});

test('who signs: statements and vouchers', () => {
  assert.deepEqual(signatures('statement').map((s) => s.role), ['Prepared By', 'Checked By', 'Approved By']);
  assert.deepEqual(signatures('voucher', ['Ada', null]), [{ role: 'Entered By', name: 'Ada' }, { role: 'Approved By', name: '' }, { role: 'Received By', name: '' }]);
});
