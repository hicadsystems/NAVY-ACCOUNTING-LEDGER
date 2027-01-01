'use strict';

/*
 * Migration 20270101_2301 on a database with claims used up before it: those students become Active, each with a line that says
 * why, and nothing else changes. The way back restores them.
 *
 *   U1 400,000 paid out of 400,000, On Claim     U2 brought in with all of it used, On Claim     U3 as U1, but has left
 *   L1 a kobo left, On Claim                     N1 no claim, Active                             W1 a claim that waits, Active
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('schclaim_migration');
const migrator = require('../../src/db/migrator');

const { db } = h;
const NEW = '20270101_2301';
const insert = async (sql, params) => (await db.query(sql, params)).insertId;
const ids = {};
/** Every school row as it stands, but what an UPDATE always moves. */
const TABLES = ['school_students', 'school_student_events', 'school_claims', 'school_terms', 'school_charges', 'documents', 'journal_lines'];
const rows = async () => JSON.stringify(await Promise.all(TABLES.map(async (t) => (await db.query(`SELECT * FROM ${t} ORDER BY id`)).map(({ version, updated_at, ...r }) => r))));
const standing = async () => Object.fromEntries((await db.query('SELECT reg_number, status FROM school_students ORDER BY id')).map((s) => [s.reg_number, s.status]));
const lines = () => db.query('SELECT s.reg_number, e.what, e.reason FROM school_student_events e JOIN school_students s ON s.id = e.student_id ORDER BY e.id');
const back = async () => migrator.migrateDown((await db.query('SELECT DISTINCT batch FROM migrations WHERE name >= ?', [NEW])).length);
const WHY = 'The claim was used up before the program made the student Active for it';
const USED = { U1: 'active', U2: 'active', U3: 'left', L1: 'on_claim', N1: 'active', W1: 'active' };
let before;

test.before(async () => {
  await h.create({ until: NEW });
  const w = await h.world();
  const state = await insert("INSERT INTO ref_state (name, code) VALUES ('Lagos', 'LA')");
  const school = await insert("INSERT INTO school_schools (code, name, level, address, city, state_id) VALUES ('S01', 'Test Ojo', 'secondary', '1 Demo Road', 'Ojo', ?)", [state]);
  const cls = (await db.query("SELECT id FROM school_classes WHERE name = 'JSS 1'"))[0].id;
  const GIVEN = { U1: ['on_claim', '0.00', '400000.00'], U2: ['on_claim', '400000.00', '0.00'], U3: ['left', '400000.00', '0.00'], L1: ['on_claim', '399999.99', '0.00'], N1: ['active'], W1: ['active', 'waits'] };
  for (const [reg, [status, used, paid]] of Object.entries(GIVEN)) {
    ids[reg] = await insert("INSERT INTO school_students (reg_number, reg_key, surname, first_name, full_name, gender, birth_date, school_id, class_id, boarding, enrolled_on, given_status, status, left_on, left_reason) VALUES (?, ?, ?, 'Test', ?, 'female', '2014-03-09', ?, ?, 'day', '2025-09-08', 'Ratings', ?, ?, ?)", [reg, reg, `Name${reg}`, `Name${reg} Test`, school, cls, status, ...(status === 'left' ? ['2026-12-01', 'suspended'] : [null, null])]);
    if (used === 'waits') await db.query("INSERT INTO school_claims (number, student_id, school_id, class_id, basis, reason, amount, entered_by, live_student_id) VALUES ('SCL-W1', ?, ?, ?, 'died', 'x', '400000.00', ?, ?)", [ids[reg], school, cls, w.people.enter.userId, ids[reg]]);
    else if (used) await db.query("INSERT INTO school_claims (number, student_id, school_id, class_id, origin, basis, reason, amount, used_before, paid_out, account_id, status, live_student_id) VALUES (?, ?, ?, ?, 'brought', 'died', 'x', '400000.00', ?, ?, ?, 'granted', ?)", [`SCL-${reg}`, ids[reg], school, cls, used, paid, w.acc.bankB, ids[reg]]);
  }
  before = await rows();
});
test.after(async () => { await h.drop(); });

test('up, down and up again: the students with a used-up claim become Active with a line each, and go back as they were', async () => {
  const was = await standing();
  await h.upgrade();
  assert.deepEqual([await standing(), await lines()], [USED, ['U1', 'U2'].map((r) => ({ reg_number: r, what: `Claim SCL-${r} used up: status changed from On Claim to Active`, reason: WHY }))]);
  await back();
  assert.deepEqual([await standing(), await rows()], [was, before]);
  await h.upgrade();
  assert.deepEqual([await standing(), (await lines()).length], [USED, 2]);
});

test('the way back also takes one the program made Active since, with a line that says so', async () => {
  await db.query("UPDATE school_claims SET used_before = '400000.00' WHERE live_student_id = ?", [ids.L1]);
  await db.query("UPDATE school_students SET status = 'active' WHERE id = ?", [ids.L1]);
  await back();
  assert.deepEqual(await standing(), { U1: 'on_claim', U2: 'on_claim', U3: 'left', L1: 'on_claim', N1: 'active', W1: 'active' });
  assert.deepEqual(await lines(), [{ reg_number: 'L1', what: 'Status changed from Active to On Claim', reason: 'The program went back to the version before' }]);
});
