'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { scan, applies } = require('../../scripts/checks/ledger');

const breaches = (file, code) => scan(file, code).length;

test('rule 1: outside the ledger module no file may name its tables, to write or to read', () => {
  for (const code of [
    "db.query('INSERT INTO journal_entries (id) VALUES (1)')",
    'UPDATE account_balances SET debit = 0',
    'delete from `journal_lines` where id = 1',
    'SELECT * FROM ledger_source_keys',
    "const table = 'journal_lines';",
  ]) {
    assert.ok(breaches('src/modules/loans/loans.repo.js', code), code);
    assert.ok(breaches('src/db/seeds/009_demo_x.sql', code), code);
    assert.ok(breaches('scripts/fix.js', code), code);
  }
  assert.equal(breaches('src/modules/loans/loans.repo.js', 'SELECT * FROM loans'), 0);
});

test('a migration may make the tables but never write a row', () => {
  const file = 'src/db/migrations/20270101_050000_x.sql';
  for (const code of ['ALTER TABLE journal_entries ADD COLUMN x INT NULL', 'DROP TABLE journal_lines', 'FOREIGN KEY (entry_id) REFERENCES journal_entries (id)']) assert.equal(breaches(file, code), 0, code);
  for (const code of ['INSERT INTO journal_entries VALUES (1)', 'INSERT IGNORE INTO account_balances VALUES (1)', 'UPDATE journal_lines SET debit = 1', 'DELETE FROM journal_entries', 'DELETE l FROM journal_lines l', 'TRUNCATE TABLE account_balances', 'REPLACE INTO ledger_source_keys VALUES (1)']) assert.ok(breaches(file, code), code);
});

test('rule 5: inside the module no journal row is changed or deleted, and only the repo writes', () => {
  const repo = 'src/modules/ledger/ledger.repo.js';
  for (const code of ["db.query('UPDATE journal_entries SET total = 1')", "db.query('UPDATE journal_lines l SET l.debit = 1')", "db.query('DELETE FROM journal_lines WHERE id = 1')", "db.query('DELETE FROM journal_entries')", "db.query('TRUNCATE TABLE journal_lines')"]) assert.ok(breaches(repo, code), code);
  for (const code of ["db.query('INSERT INTO journal_entries (id) VALUES (1)')", "db.query('UPDATE ledger_source_keys SET entry_id = 1')", "db.query('SELECT * FROM journal_lines FOR UPDATE')"]) assert.equal(breaches(repo, code), 0, code);
  assert.ok(breaches('src/modules/ledger/ledger.service.js', "db.query('INSERT INTO journal_entries (id) VALUES (1)')"));
});

test('the module as it stands passes', () => {
  const dir = path.join(__dirname, '..', '..', 'src', 'modules', 'ledger');
  for (const f of fs.readdirSync(dir)) {
    const code = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.deepEqual(scan(`src/modules/ledger/${f}`, code), [], f);
  }
  assert.equal(applies('src/modules/x/x.repo.js', 'js'), true);
  assert.equal(applies('tests/db/engine.test.js', 'js'), false);
});
