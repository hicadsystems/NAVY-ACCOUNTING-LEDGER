'use strict';

// The menu follows the fund in view: what a fund does not have is not in it (the owner, 02/01/2027).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');

/** The menu's lines for a fund with `uses`; `only` is what the role opens, every screen when it is null. */
function menu(uses, only = null) {
  const context = vm.createContext({});
  vm.runInContext(`${source('public/js/core/nav.js')}\n${source('public/js/core/access.js')}\n;this.it = { AREAS, PAGES, setAccess, setFundUses, moduleVisible };`, context);
  const { AREAS, PAGES, setAccess, setFundUses, moduleVisible } = context.it;
  setAccess({ privileges: Object.fromEntries(PAGES.filter((p) => p.screen && (!only || only.test(p.screen))).map((p) => [p.screen, ['view', p.action || 'view']])) });
  setFundUses(uses);
  return [...AREAS.flatMap((a) => a.modules).filter(moduleVisible).map((m) => m.key).filter((k) => ['contributions', 'payroll', 'loans', 'claims', 'navip'].includes(k) || k.startsWith('school'))];
}
const SCHOOL = ['school', 'school-students', 'school-payments', 'school-claims', 'school-admin', 'school-reports'];

test('a fund’s menu has what the fund has', () => {
  assert.deepEqual(menu(['contributions', 'navip']), ['contributions', 'payroll', 'claims', 'navip']);
  assert.deepEqual(menu(['contributions']), ['contributions', 'payroll', 'claims']);
  assert.deepEqual(menu(['loans']), ['payroll', 'loans', 'claims']); // a discharge claim settles the member's loan here
  assert.deepEqual(menu(['school']), SCHOOL);
  assert.deepEqual(menu([]), []);
  assert.equal(menu(null).length, 11); // not known: nothing is hidden
});

test('somebody whose work is the school alone has it in every fund', () => {
  assert.deepEqual(menu(['loans'], /^(dashboard|school)\./), SCHOOL);
  assert.deepEqual(menu(['contributions'], /^(dashboard|school|members)\./), SCHOOL);
  assert.deepEqual(menu(['loans'], /^(dashboard|school|loans)\./), ['loans']);
  assert.deepEqual(menu(['contributions'], /^(dashboard|loans)\./), []);
});
