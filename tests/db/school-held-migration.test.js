'use strict';

/*
 * Migration 20270101_23 on a database that already holds money: nothing posted or recorded before is changed, what was held goes to the
 * first term approved after it, and the way back is refused once money held paid a charge.
 *
 * One school, two students at 1,000.00. By the older version: B1 paid 1,250.25 and B2 300.00 in the Second Term: held 250.25 and 300.00.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('schheld_migration');
const migrator = require('../../src/db/migrator');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');

clock.today = () => '2026-12-28';
const { db } = h;
const NEW = '20270101_23';
const insert = async (sql, params) => (await db.query(sql, params)).insertId;
let w; let held; let due; let school;
const students = [];
const TABLES = ['school_terms', 'school_charges', 'school_uploads', 'school_upload_lines', 'school_accounts', 'school_account_sets', 'documents', 'journal_entries', 'journal_lines', 'account_balances'];
/** Every row as it stands, without the columns that are new. */
const rows = async () => JSON.stringify(await Promise.all(TABLES.map(async (t) => (await db.query(`SELECT * FROM ${t} ORDER BY 1, 2, 3`)).map(({ held_paid, held_students, held_total, updated_at, ...r }) => r))));
const shape = async () => JSON.stringify(await db.query("SELECT TABLE_NAME AS t, COLUMN_NAME AS c, COLUMN_TYPE AS k, ORDINAL_POSITION AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'school%' ORDER BY 1, 4"));

test.before(async () => {
  await h.create({ until: NEW });
  w = await h.world();
  const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
  const main = (code, name) => insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'gl', ?)", [code, name, line]);
  const [dueMain, claimMain, other] = [await main('1410', 'Premiums Due'), await main('2310', 'Claim Balances'), await main('2390', 'Other Creditors')];
  const account = (mainId, serial, code, name) => insert('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mainId, serial, code, name]);
  held = await account(other, 1, '2390-0001', 'School Money Held');
  due = await account(dueMain, 1, '1410-0001', 'Premiums Due: Test Ojo');
  const [premium, cost] = [await account(w.mains.income, 5, '4010-0005', 'School Premiums'), await account(w.mains.expense, 5, '5010-0005', 'School Claims')];
  const [enter, approve] = [w.people.enter.userId, w.people.approve.userId];
  await insert("INSERT INTO school_account_sets (fund_id, bank_account_id, held_account_id, premium_account_id, cost_account_id, due_main_id, claim_main_id, status, current_one, entered_by, decided_by, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, NOW())", [w.funds.b, w.acc.bankB, held, premium, cost, dueMain, claimMain, enter, approve]);
  const state = await insert("INSERT INTO ref_state (id, name, code) VALUES (1, 'Lagos', 'LA')").catch(() => 1);
  school = await insert("INSERT INTO school_schools (code, name, level, address, city, state_id) VALUES ('S01', 'Test Ojo', 'secondary', '1 Demo Road', 'Ojo', ?)", [state || 1]);
  await insert('INSERT INTO school_accounts (account_id, main_id, school_id) VALUES (?, ?, ?)', [due, dueMain, school]);
  const cls = (await db.query("SELECT id FROM school_classes WHERE name = 'JSS 1'"))[0].id;
  const doc = (key, lines) => ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
    fundId: w.funds.b, date: '2026-12-10', kind: 'school', reference: 'R', narration: key, sourceKey: key, enteredBy: enter, lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit: debit || '0.00', credit: credit || '0.00' })),
  }));
  const first = await doc('school:term:1', [[due, '2000.00'], [premium, null, '2000.00']]);
  const term = await insert("INSERT INTO school_terms (session, term, starts_on, kind, status, live_session, current_one, charged, charged_total, document_id, entered_by, decided_by, decided_at) VALUES ('2026/2027', 2, '2026-12-01', 'first', 'current', '2026/2027', 1, 2, '2000.00', ?, ?, ?, NOW())", [first.id, enter, approve]);
  const second = await doc('school:upload:1', [[w.acc.bankB, '1550.25'], [due, null, '1000.00'], [held, null, '550.25']]);
  const upload = await insert("INSERT INTO school_uploads (number, kind, school_id, term_id, file_name, file_hash, live_hash, row_count, file_total, applied, held, held_account_id, status, document_id, entered_by, sent_by, sent_at, decided_by, decided_at) VALUES ('SWS-UP-2612-01', 'file', ?, ?, 'x.xlsx', REPEAT('a', 64), REPEAT('a', 64), 2, '1550.25', '1000.00', '550.25', ?, 'posted', ?, ?, 1, NOW(), ?, NOW())", [school, term, held, second.id, enter, approve]);
  for (const [i, [reg, paid, amount, applied, over, state_, action]] of [['B1', '1000.00', '1250.25', '1000.00', '250.25', 'over', 'hold'], ['B2', '0.00', '300.00', '0.00', '300.00', 'short', 'defaulter']].entries()) {
    const student = await insert("INSERT INTO school_students (reg_number, reg_key, surname, first_name, full_name, gender, birth_date, school_id, class_id, boarding, enrolled_on, given_status) VALUES (?, ?, ?, 'Test', ?, 'female', '2014-03-09', ?, ?, 'day', '2025-09-08', 'Ratings')", [reg, reg, `Name${reg}`, `Name${reg} Test`, school, cls]);
    students.push(student);
    const charge = await insert("INSERT INTO school_charges (term_id, student_id, school_id, account_id, origin, amount, paid, defaulter_on, defaulter_reason) VALUES (?, ?, ?, ?, 'charged', '1000.00', ?, ?, ?)", [term, student, school, due, paid, state_ === 'short' ? '2026-12-10' : null, state_ === 'short' ? 'Short' : null]);
    await insert("INSERT INTO school_upload_lines (upload_id, row_no, reg_number, school_name, student_id, charge_id, expected, file_amount, amount, state, action, action_reason, action_by, is_settled, applied, held) VALUES (?, ?, ?, 'Test Ojo', ?, ?, '1000.00', ?, ?, ?, ?, 'As the school said', ?, 1, ?, ?)", [upload, i + 2, reg, student, charge, amount, amount, state_, action, enter, applied, over]);
  }
});
test.after(async () => { await h.drop(); });

test('up, down and up again on money already held: no row is changed and the tables are as they were', async () => {
  const [before, was] = [await rows(), await shape()];
  await h.upgrade();
  assert.equal(await rows(), before);
  assert.deepEqual(await db.query('SELECT held_students, held_total FROM school_terms'), [{ held_students: 0, held_total: '0.00' }]);
  const { check } = require('../../src/modules/school/check.service');
  const c = await check();
  assert.deepEqual([c.differences.map((d) => d.says), c.totals.held], [[], { total: '550.25', students: '550.25', nobody: '0.00' }]);
  await back();
  assert.deepEqual([await rows(), await shape()], [before, was]);
  await h.upgrade();
  assert.equal(await rows(), before);
});
/** Down to before this migration, whatever came after it. */
async function back() {
  const after = (await db.query('SELECT DISTINCT batch FROM migrations WHERE name >= ?', [NEW])).length;
  await migrator.migrateDown(after);
}

test('what was held before it goes to the first term approved after it, and then there is no way back', async () => {
  const heldRepo = require('../../src/modules/school/held.repo');
  assert.deepEqual((await heldRepo.ready()).map((r) => [r.student_id, r.held_left, r.account_id]), [[students[0], '250.25', held], [students[1], '300.00', held]]);
  const p = await require('../../src/modules/school/terms.service').plan({ session: '2026/2027', term: 3, kind: 'term' }, '2027-01-10');
  assert.deepEqual([p.charged, p.total, p.held.students, p.held.total, p.toPay], [2, '2000.00', 2, '550.25', '1449.75']);
  await db.query("INSERT INTO school_held_brought (student_id, account_id, amount, reason) VALUES (?, ?, '1.00', 'In the old records')", [students[0], held]);
  const at = await shape();
  await assert.rejects(back(), /refused_because_money_held_was_used_or_brought_in/);
  assert.equal(await shape(), at);
});
