'use strict';

/*
 * What stops the load of the old books: something entered differently here, a step that fails in the middle, a folder that is
 * not whole, two loads at once. And the chart to one set of books. The other rules are in tests/db/old-books.test.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('oldbooksb');
const made = require('../fixtures/old-books');
const F = require('../fixtures/old-books-folder');
const load = require('../../scripts/import/load');
const clock = require('../../src/shared/clock');
const { alone } = require('../../src/shared/alone');
const bringIn = require('../../src/modules/school/bring-in.students');

const { db } = h;
const FUNDS = { 1300: 'ALP', 1410: 'ALP', 1420: 'ALP', 1510: 'ALP', 1530: 'ALP', 3200: 'ALP' };
let w; let folder;
const id = async (sql, params = []) => (await db.query(sql, params)).insertId;
async function run(keep = true) {
  const lines = [];
  const r = await load.run({ folder, username: 'enter', keep, say: (l) => lines.push(l) });
  const list = await F.list(folder, `${keep ? 'load' : 'try'}-${clock.today()}.xlsx`);
  return { ...r, screen: lines.join('\n'), rows: list.rows, text: list.text };
}
const stops = (rows) => rows.filter((r) => r.result === 'Stops the Load').map((r) => `${r.what} ${r.number}`).sort();
const students = async () => (await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n;

test.before(async () => {
  await h.create();
  w = await h.world();
  await F.seed(db);
  folder = F.empty();
  await F.put(folder, made.books(), FUNDS);
});
test.after(async () => { F.remove(folder); await h.drop(); });

test('what somebody entered differently stops the whole load, and the list names each', async () => {
  const line = await id("INSERT INTO balance_sheet_lines (code, name) VALUES ('A1', 'Something Else')");
  const main = await id("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES ('1410', 'Other Investments', 'Bank', ?)", [line]);
  const same = await id("INSERT INTO main_accounts (code, name, kind, short_code, balance_sheet_line_id) VALUES ('1300', 'Banks', 'Bank', 'BANKS', ?)", [line]);
  await id("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 1, '1300-0001', 'Another Bank'), (?, 2, '1300-0002', 'Second made-up bank')", [same, same]);
  const change = await id("INSERT INTO loan_type_changes (code, name, fund_id, months, pay_codes, is_active, waiting_code, entered_by) VALUES ('10', 'Welfare Loan', ?, 36, '', 1, '10', ?)", [w.funds.a, w.people.third.userId]);
  await db.query("UPDATE school_schools SET level = 'secondary' WHERE name = 'NNPS Ojo'");
  const fee = await id("INSERT INTO school_fees (session, term, level, parent_status, boarding, amount) VALUES ('2022/2023', 1, 'primary', 'Ratings', 'day', '26000.00')");
  const ojo = (await db.query("SELECT id FROM school_schools WHERE name = 'NNSS Ojo'"))[0].id;
  const cls = (await db.query("SELECT id FROM school_classes WHERE name = 'JSS 1'"))[0].id;
  const child = (reg, name) => id("INSERT INTO school_students (reg_number, reg_key, surname, first_name, full_name, gender, birth_date, school_id, class_id, boarding, given_status, enrolled_on) VALUES (?, ?, 'X', 'Y', ?, 'male', '2012-01-01', ?, ?, 'day', 'Ratings', '2021-09-13')", [reg, reg, name, ojo, cls]);
  const other = await child('MU/0009', 'Quite Another');
  await child('MU/0011', 'SURNAME11 first11'); // the same one, typed by hand
  const then = await F.sizes(db);

  for (const keep of [false, true]) {
    const r = await run(keep);
    assert.deepEqual([r.kept, r.stops, r.failed], [false, 7, false]);
    assert.deepEqual(stops(r.rows), ['Account 1300-0001', 'Balance Sheet Line A1', 'Loan Type 10', 'Main Account 1410', 'School PX9', 'School Fee 1', 'Student MU/0009'].sort());
    assert.ok(r.rows.slice(0, 7).every((x) => x.result === 'Stops the Load'), 'they come first in the list');
    assert.match(r.screen, /7 thing\(s\) were entered differently/);
    assert.match(r.text, /Nothing was kept/);
    assert.ok(!/Quite Another|Another Bank|MU\/0009|26000/.test(r.screen));
    assert.deepEqual(await F.sizes(db), then);
  }

  // put right by a person, and then it goes through; what is the same is matched, and not doubled
  await db.query("UPDATE balance_sheet_lines SET name = 'Cash and Banks' WHERE id = ?", [line]);
  await db.query('DELETE FROM main_accounts WHERE id = ?', [main]);
  await db.query("UPDATE accounts SET name = 'First Made-up Bank, Apapa' WHERE code = '1300-0001'");
  await db.query('UPDATE loan_type_changes SET months = 24 WHERE id = ?', [change]);
  await db.query("UPDATE school_schools SET level = 'primary' WHERE name = 'NNPS Ojo'");
  await db.query("UPDATE school_fees SET amount = '25000.00' WHERE id = ?", [fee]);
  await db.query('DELETE FROM school_students WHERE id = ?', [other]);
  const r = await run(false);
  assert.deepEqual([r.stops, stops(r.rows)], [0, []]);
  const here = r.rows.filter((x) => x.result === 'There Already').map((x) => `${x.what} ${x.number}`);
  for (const x of ['Balance Sheet Line A1', 'Main Account 1300', 'Account 1300-0001', 'Account 1300-0002', 'Loan Type 10', 'School Fee 1', 'Student MU/0011']) assert.ok(here.includes(x), x);
});

test('a step that fails in the middle leaves nothing of itself, keeps those before it, and the next run goes on from there', async () => {
  const real = bringIn.students;
  const quoting = () => Object.assign(new Error("Duplicate entry 'Surname1 First1' for key"), { code: 'ER_MADE_UP' });
  // it fails in the try: nothing at all is kept
  const then = await F.sizes(db);
  bringIn.students = async (...a) => { await real(...a); throw quoting(); };
  let r = await run();
  assert.deepEqual([r.kept, r.failed], [false, true]);
  assert.deepEqual(await F.sizes(db), then);
  assert.match(r.screen, /The step Students failed \(ER_MADE_UP\)/);
  assert.ok(!r.screen.includes('Surname1'), 'the error’s own words are in the folder alone');
  assert.match(String(folder.read('problem.txt')), /Surname1 First1/);

  // it fails after the try went well: the steps before it stay
  let times = 0;
  bringIn.students = async (...a) => { const ids = await real(...a); times += 1; if (times > 1) throw quoting(); return ids; };
  r = await run();
  bringIn.students = real;
  assert.deepEqual([r.kept, r.failed], [true, true]);
  assert.match(r.text, /Kept up to the step before Students, which failed/);
  assert.equal(await students(), 1); // the one typed by hand
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM old_records WHERE kind IN ('student', 'person', 'claim')"))[0].n, 0);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM old_records WHERE kind = 'account'"))[0].n, 4);

  r = await run();
  assert.deepEqual([r.kept, r.failed, folder.has('problem.txt')], [true, false, false]);
  assert.equal(await students(), 18);
  assert.ok(r.rows.filter((x) => x.result === 'Added').every((x) => x.step === 'Students'));
});

test('one set of books is one fund for every main account; a fund given later is taken, and the balances will find it', async () => {
  const funds = async () => Object.fromEntries((await db.query("SELECT old_key, fund_code FROM old_records WHERE kind = 'main' ORDER BY old_key")).map((m) => [m.old_key, m.fund_code]));
  assert.deepEqual(await funds(), FUNDS);
  await F.fill(folder, { 1420: 'BET', 1460: 'ALP' });
  const r = await run();
  assert.deepEqual(await funds(), { ...FUNDS, 1420: 'BET', 1460: 'ALP' });
  assert.deepEqual(r.rows.filter((x) => x.result === 'Added').map((x) => `${x.what} ${x.number}`), ['Main Account 1460', 'Account 1460-0001', 'Loan Type 50']);
});

test('a folder that is not whole, and a second load beside the first, are refused', async () => {
  await assert.rejects(alone('old books', () => run(), { busy: () => null }), /are being loaded already/);
  folder.write('sr_state.json', '[]');
  await assert.rejects(run(), /not whole in that folder \(sr_state\)/);
  folder.write('read.json', '{}');
  await assert.rejects(run(), /not whole in that folder/);
});
