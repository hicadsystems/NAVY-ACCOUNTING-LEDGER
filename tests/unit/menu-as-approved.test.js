'use strict';

/*
 * The menu is the one the owner approved in the demo (docs/design/demo-src.html, MENU): the same groups, lines and tabs, by name
 * and in order. What is not built yet is left out, and what the owner agreed to afterwards is named here; anything else fails.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..', '..');
const NOT_BUILT = ['claims', 'navip'];
const AGREED_LATER = { 'Loan Processing': ['Loan Refund'] };

/** The demo's menu: [[group, [[line, [tab]]]]]. */
function approved() {
  const src = fs.readFileSync(path.join(ROOT, 'docs', 'design', 'demo-src.html'), 'utf8');
  const from = src.indexOf('const MENU = [');
  const text = src.slice(from + 'const MENU = '.length, src.indexOf('\n  ];', from) + '\n  ]'.length);
  // the tabs of these two are lists of their own there, and are checked in names-walkthrough
  const menu = new Function('TABLE_TABS', 'ADMIN_TABS', `return ${text}`)([], []);
  return menu.map(([group, lines]) => [group, lines.filter(([key]) => !NOT_BUILT.includes(key)).map(([, label, , tabs = []]) => [label, tabs.map(([, name]) => name)])]);
}

test('the menu has the groups, lines and tabs of the approved demo, in its order', async () => {
  const { AREAS } = await import(pathToFileURL(path.join(ROOT, 'public', 'js', 'core', 'nav.js')));
  const ours = AREAS.map((a) => [a.label, a.modules.map((m) => [m.label, ['tables', 'admin'].includes(m.key) ? [] : m.tabs.map((t) => t.label).filter((t) => !(AGREED_LATER[m.label] || []).includes(t))])]);
  assert.deepEqual(ours, approved());
});
