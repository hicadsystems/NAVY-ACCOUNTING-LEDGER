'use strict';

/*
 * Migration 20261231_19 on a database with rows: nothing is guessed for what is there, and the way back keeps every
 * member's money. June 2027, Alpha Fund, class 5, by hand: member 1 5,000.00 and 700.00 of arrears, member 2 5,000.00,
 * member 3 300.00 of arrears alone. September: member 1 200.00 of arrears, with nothing beside them.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('collections_migration');
const migrator = require('../../src/db/migrator');

const { db } = h;
const NEW = '20261231_19';
let w;
const receipts = () => db.query('SELECT b.source_key, r.member_id, r.amount FROM contribution_receipts r JOIN contribution_batches b ON b.id = r.batch_id ORDER BY b.source_key, r.member_id, r.amount');
const flat = (rows) => rows.map((r) => `${r.source_key} ${r.member_id} ${r.amount}`);
const run = async (sql, params) => (await db.query(sql, params)).insertId;

test.before(async () => {
  await h.create({ until: NEW });
  w = await h.world({ members: 3 });
});
test.after(h.drop);

test('up: a fund that is there has nothing said of it, no match is arrears, and what came is as it was', async () => {
  const id = await run("INSERT INTO contribution_batches (fund_id, period, class_code, source_key) VALUES (?, '202612', '5', 'k:202612')", [w.funds.a]);
  await db.query("INSERT INTO contribution_receipts (batch_id, member_id, amount) VALUES (?, 1, '10.50')", [id]);
  const code = await run("INSERT INTO payroll_codes (code, description) VALUES ('PR317', 'NAVIP ARREARS')");
  await db.query("INSERT INTO payroll_code_matches (code_id, from_period, approved_period, goes_to, fund_id, status, entered_by, decided_by, decided_at) VALUES (?, '202601', '202601', 'contribution', ?, 'approved', ?, ?, NOW())", [code, w.funds.a, w.people.enter.userId, w.people.approve.userId]);
  await h.upgrade();
  assert.deepEqual(await db.query('SELECT * FROM fund_collections'), []);
  assert.deepEqual(await db.query('SELECT arrears FROM payroll_code_matches'), [{ arrears: 0 }]); // its name says ARREARS: a person says it, not the migration
  assert.deepEqual(await db.query('SELECT source_key, arrears FROM contribution_batches'), [{ source_key: 'k:202612', arrears: 0 }]);
  assert.deepEqual(flat(await receipts()), ['k:202612 1 10.50']);
});

test('the database holds the rules: a month with once a year and never without, one row a year, arrears of a contribution alone', async () => {
  const say = (year, how, month) => db.query('INSERT INTO fund_collections (fund_id, from_year, how, usual_month) VALUES (?, ?, ?, ?)', [w.funds.a, year, how, month]);
  await say(2027, 'year', 6);
  for (const bad of [[2028, 'year', null], [2028, 'month', 6], [2028, 'year', 13], [2028, 'year', 0]]) await assert.rejects(say(...bad), /ck_fund_collections_month/, bad.join(' '));
  await assert.rejects(say(2027, 'month', null), { code: 'ER_DUP_ENTRY' });
  await assert.rejects(db.query("UPDATE payroll_code_matches SET goes_to = 'none', fund_id = NULL, arrears = 1"), /ck_payroll_matches_arrears/);
});

test('down: the arrears of a posting join its batch, and those that stand alone stay; and up again', async () => {
  const batch = (key, period, arrears) => run('INSERT INTO contribution_batches (fund_id, period, class_code, source_key, arrears) VALUES (?, ?, ?, ?, ?)', [w.funds.a, period, '5', key, arrears]);
  const came = (id, rows) => db.query('INSERT INTO contribution_receipts (batch_id, member_id, amount) VALUES ?', [rows.map(([m, a]) => [id, m, a])]);
  await came(await batch('k:202706', '202706', 0), [[1, '5000.00'], [2, '5000.00']]);
  await came(await batch('k:202706', '202706', 1), [[1, '700.00'], [3, '300.00']]);
  await came(await batch('k:202709', '202709', 1), [[1, '200.00']]);
  await assert.rejects(batch('k:202706', '202706', 1), { code: 'ER_DUP_ENTRY' });
  await migrator.migrateDown(1);
  // 5,000.00 + 700.00; the others as they were
  const after = ['k:202612 1 10.50', 'k:202706 1 5700.00', 'k:202706 2 5000.00', 'k:202706 3 300.00', 'k:202709 1 200.00'];
  assert.deepEqual(flat(await receipts()), after);
  assert.deepEqual(await db.query('SELECT source_key FROM contribution_batches ORDER BY source_key'), [{ source_key: 'k:202612' }, { source_key: 'k:202706' }, { source_key: 'k:202709' }]);
  assert.equal((await db.query("SHOW TABLES LIKE 'fund_collections'")).length, 0);
  await h.upgrade();
  assert.deepEqual(flat(await receipts()), after);
  assert.deepEqual([await db.query('SELECT * FROM fund_collections'), await db.query('SELECT DISTINCT arrears FROM contribution_batches')], [[], [{ arrears: 0 }]]);
});
