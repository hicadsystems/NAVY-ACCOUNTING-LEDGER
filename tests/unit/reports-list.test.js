'use strict';

/* The list of the Reports page (public/js/core/reports.js) against the menu, the privileges and the approved demo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { privilegeCatalogue } = require('../../src/modules');

const ROOT = path.join(__dirname, '..', '..');
const source = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
/** The list as a person sees it whose role opens `may` (screen ids); every screen when it is null. */
function listFor(may) {
  const context = vm.createContext({ pageAllowed: (page) => !!page && (page.open || !may || may.includes(page.screen)), inFund: () => true });
  vm.runInContext(`${source('public/js/core/nav.js')}\n${source('public/js/core/reports.js')}\n;this.result = { PAGES, REPORTS, openReports, matchPattern };`, context);
  return context.result;
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test('every line opens a page of the menu that has a privilege of its own', () => {
  const { PAGES, REPORTS, matchPattern } = listFor(null);
  const screens = new Set(privilegeCatalogue().map((p) => p.screen));
  for (const r of REPORTS.flatMap((g) => g.reports)) {
    for (const route of r.routes || [r.route]) {
      const page = PAGES.find((p) => matchPattern(p.pattern, route));
      assert.ok(page && page.view, `${r.name}: ${route}`);
      assert.ok(screens.has(page.screen), `${r.name}: ${page.screen}`);
    }
  }
});

test('the names and their order are the approved demo’s, those not built left out', () => {
  const demo = fs.readFileSync(path.join(ROOT, 'docs/design/demo/76-reports.js'), 'utf8').split('function viewReports')[0];
  const wanted = [...demo.matchAll(/^ {4}\['([^']+)', '/gm)].map((m) => m[1]);
  const names = plain(listFor(null).REPORTS.flatMap((g) => g.reports.map((r) => r.name)));
  assert.ok(names.length >= 14);
  assert.deepEqual(names, wanted.filter((n) => names.includes(n)));
});

test('a person sees only what they may open, and no empty group; Static Table opens the first table they may', () => {
  const seen = (may) => plain(listFor(may).openReports().map((g) => [g.title, g.reports.map((r) => `${r.name}: ${r.route}`)]));
  assert.deepEqual(seen([]), []);
  assert.deepEqual(seen(['accounts.history', 'tables.bank']), [
    ['Trial Balance and Statements', ['Audit Trail: accounts/history']], ['Administration', ['Static Table: tables/bank']],
  ]);
  assert.deepEqual(seen(['reports.statements'])[0][1], ['Balance Sheet Report: reports/balance-sheet', 'Surplus & Deficit Report: reports/surplus']);
});
