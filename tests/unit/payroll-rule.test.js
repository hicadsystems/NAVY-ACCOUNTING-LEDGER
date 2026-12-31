'use strict';

/* The payroll rules of npm run check (scripts/checks/payroll.js), and the grant they lean on. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { scan, applies } = require('../../scripts/checks/payroll');
const { grants } = require('../../src/modules/payroll-source/payroll.grants');
const { TABLES } = require('../../src/modules/payroll-source/payroll.columns');
const { isYes, isActive } = require('../../src/modules/payroll-source/payroll.rules');
const { proposal } = require('../../src/modules/payroll/payroll.choices');

const SOURCE = 'src/modules/payroll-source/payroll.reader.js';
const OPENS = 'src/modules/payroll-source/payroll.db.js';
const bad = (file, code) => scan(file, code).length;

test('only one file opens the payroll connection', () => {
  for (const code of ["const p = config.payroll.host;", "process.env.PAYROLL_DB_HOST", "mysql.createPool({})", "require('mysql2/promise')", 'require("mysql2")']) {
    assert.ok(bad('src/modules/members/members.repo.js', code), code);
  }
  assert.equal(bad(OPENS, "require('mysql2/promise'); mysql.createPool({ host: config.payroll.host });"), 0);
  assert.equal(bad('src/db/index.js', "require('mysql2/promise'); mysql.createPool({})"), 0);
});

test('payroll is read by named columns, never a sign-in one, and never written', () => {
  for (const code of ['SELECT * FROM hr_employees', 'select e.* from hr_employees e', "password: ['password', 'P']", 'SELECT reset_hash', 'reset_expires_at', 'password_changed_at', "'token'",
    'INSERT INTO hr_employees', 'UPDATE hr_employees SET x = 1', 'DELETE FROM children', 'ALTER TABLE spouse']) {
    assert.ok(bad(SOURCE, code), code);
    assert.ok(bad(OPENS, code), code);
  }
  assert.equal(bad(OPENS, 'password: config.payroll.password,'), 0);
  assert.equal(bad(SOURCE, 'password: config.payroll.password,') > 0, true);
});

test('the register is written by the refresh alone', () => {
  for (const code of ["db.query('UPDATE members SET phone = 1')", 'INSERT INTO members (', 'INSERT IGNORE INTO `member_family`', 'DELETE FROM member_numbers', 'UPDATE member_ranks SET', 'TRUNCATE members']) {
    assert.ok(bad('src/modules/users/users.repo.js', code), code);
    assert.equal(bad('src/modules/members/members.refresh.repo.js', code), 0);
  }
  assert.equal(bad('src/modules/members/members.runs.repo.js', 'INSERT INTO member_settlements'), 0);
  assert.ok(applies('src/x.js', 'js') && applies('src/db/seeds/005_x.sql', 'sql') && !applies('docs/x.md', 'md'));
});

test('the login is given the listed columns by name, and nothing that is a sign-in column', () => {
  const list = grants({ database: 'pay_central', user: 'reader', host: 'localhost' });
  const columns = (of) => Object.values(TABLES).filter(of).reduce((n, t) => n + Object.keys(t.columns).length, 0);
  assert.equal(list.length, columns(() => true));
  assert.ok(list.every((g) => /^GRANT SELECT \(`\w+`\) ON `pay_central`\.`\w+` TO 'reader'@'localhost';$/.test(g.sql)));
  assert.ok(!list.some((g) => /password|token|reset/i.test(g.sql)));
  // each class database gets the tables of a class and none of the central ones; the same name twice is one database
  const all = grants({ database: 'pay_central', classes: ['pay_3', 'pay_4', 'pay_central'], user: 'reader', host: 'localhost' });
  assert.equal(all.length, list.length + 2 * columns((t) => t.of));
  assert.ok(!all.some((g) => g.database !== 'pay_central' && ['hr_employees', 'sync_publications', 'py_payrollclass'].includes(g.table)));
  assert.ok(all.some((g) => g.sql === "GRANT SELECT (`bpm`) ON `pay_3`.`py_ipis_payhistory` TO 'reader'@'localhost';"));
  for (const wrong of [{ classes: ['a`b'] }, { database: 'a`b' }, { user: "x'y" }, { host: "h' " }, { database: '' }]) assert.throws(() => grants({ database: 'pay', user: 'reader', host: 'localhost', ...wrong }));
});

test('only Yes and 1 are Yes, and a code is in use when it is Active, Yes or 1: spaces and capitals do not matter', () => {
  assert.deepEqual(['Yes', ' yes ', 'YES', '1', 1].map(isYes), [true, true, true, true, true]);
  assert.deepEqual(['No', '0', '', ' ', null, undefined, 'maybe', 'Yes?', 'y'].map(isYes), Array(9).fill(false));
  assert.deepEqual(['Active', 'active ', ' ACTIVE', 'Yes', '1'].map(isActive), Array(5).fill(true));
  assert.deepEqual(['Inactive', '', null, undefined, '0', 'No', 'XXXXX'].map(isActive), Array(7).fill(false));
});

test('what a pay code may be is proposed from its first two letters, and nothing for the rest', () => {
  assert.deepEqual(['PR401', 'pl501', 'BP1', 'BT05', 'PT1', 'FP9', 'XX1', ''].map(proposal), ['contribution', 'loan', 'none', 'none', 'none', 'none', null, null]);
});
