'use strict';

/*
 * Migration 20261231_21 on a database with rows: what is posted and closed stays as it is, a December that waits is sent back, and the
 * way back keeps a closed year's posting and knows it again on the way up.
 *
 * Alpha, December 2026: interest 12.34 Cr, charges 2.00 Dr: a surplus of 10.34. Beta has nothing in income and expense.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('yearend_migration');
const { start, EVERY } = require('./api');
const migrator = require('../../src/db/migrator');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');

clock.today = () => '2026-12-31';
const { db } = h;
const NEW = '20261231_21';
let w;
let app;
const months = () => db.query('SELECT f.code, p.period, p.status FROM fund_periods p JOIN funds f ON f.id = p.fund_id ORDER BY f.code, p.period');
const books = async () => JSON.stringify([
  await db.query('SELECT id, fund_id, number, period, status, total_debit, entry_id, reverses_id FROM documents ORDER BY id'), await db.query('SELECT * FROM journal_entries ORDER BY id'),
  await db.query('SELECT * FROM journal_lines ORDER BY id'), await db.query('SELECT * FROM account_balances ORDER BY fund_id, account_id, period'), await db.query('SELECT * FROM ledger_source_keys ORDER BY source_key'), await months(),
]);
const kinds = async () => (await db.query("SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents' AND COLUMN_NAME = 'kind'"))[0].t;
const post = (fundId, key, lines) => ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
  fundId, date: '2026-12-10', kind: 'journal', reference: 'R', narration: key, sourceKey: `m:${key}`, enteredBy: w.people.enter.userId,
  lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit: debit || '0.00', credit: credit || '0.00' })),
}));

test.before(async () => {
  await h.create({ until: NEW });
  w = await h.world({ first: '202510' });
});
test.after(async () => { if (app) await app.stop(); await h.drop(); });

let was;
test('up: nothing posted or closed is touched, a waiting December is sent back with the reason, any other month waits on', async () => {
  const { acc, funds, people } = w;
  await post(funds.a, 'one', [[acc.bankA, '10.34'], [acc.charges, '2.00'], [acc.income, null, '12.34']]);
  const ask = 'INSERT INTO month_end_requests (fund_id, waiting_fund_id, period, status, requested_by) VALUES (?, ?, ?, ?, ?)';
  await db.query(ask, [funds.a, funds.a, '202612', 'waiting', people.enter.userId]);
  await db.query(ask, [funds.b, funds.b, '202611', 'waiting', people.enter.userId]);
  const [before, kindsBefore] = [await books(), await kinds()];
  await h.upgrade({ until: '20261231_22' });
  assert.equal(await books(), before);
  assert.equal(await kinds(), kindsBefore.replace(/\)$/, ",'closing')"), 'the kinds that were there are there still, in their order');
  assert.deepEqual(await db.query('SELECT fund_id, period, status, waiting_fund_id, decided_by, reason FROM month_end_requests ORDER BY id'), [
    { fund_id: funds.a, period: '202612', status: 'rejected', waiting_fund_id: null, decided_by: null, reason: 'December closes with the year now. Send it again from Year End Processing.' },
    { fund_id: funds.b, period: '202611', status: 'waiting', waiting_fund_id: funds.b, decided_by: null, reason: null },
  ]);
  assert.deepEqual((await db.query("SELECT username, record_id FROM audit_trail WHERE table_name = 'month_end_requests'")), [{ username: 'SYSTEM', record_id: 'ALP 202612' }]);
  // a December that was closed before this was closed as a month
  assert.deepEqual(await db.query('SELECT DISTINCT year_end, closing_document_id FROM fund_periods'), [{ year_end: 0, closing_document_id: null }]);
  await db.query("DELETE FROM month_end_requests WHERE status = 'waiting'");
});

test('down with two closed years, one with a document and one with none: what was posted stays; up again: the one with a document is known again', async () => {
  const { funds, acc } = w;
  app = await start(h);
  for (const fund of [funds.a, funds.b]) {
    const [ada, ben] = [await app.person({ username: `ada${fund}`, fund, may: EVERY }), await app.person({ username: `ben${fund}`, fund, may: EVERY })];
    const stamp = async (who) => ({ stamp: (await who.get('/api/periods/year-end')).body.data.closing.stamp });
    assert.equal((await ada.post('/api/periods/year-end', await stamp(ada))).status, 201);
    assert.equal((await ben.post('/api/periods/year-end/approve', await stamp(ben))).status, 200);
  }
  assert.equal(await ledger.balance({ fundId: funds.a, accountId: acc.surplus }), '-10.34');
  was = await books();
  const closed = "SELECT f.code, p.year_end, p.closing_document_id IS NOT NULL AS document FROM fund_periods p JOIN funds f ON f.id = p.fund_id WHERE p.period = '202612' ORDER BY f.code";
  assert.deepEqual(await db.query(closed), [{ code: 'ALP', year_end: 1, document: 1 }, { code: 'BET', year_end: 1, document: 0 }]);
  const names = "SELECT kind FROM documents WHERE narration LIKE 'Income and expenses%'";

  await migrator.migrateDown(1);
  assert.equal(await books(), was);
  assert.deepEqual(await db.query(names), [{ kind: 'journal' }]);
  assert.ok(!(await kinds()).includes('closing'));
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fund_periods' AND COLUMN_NAME IN ('year_end', 'closing_document_id')"))[0].n, 0);

  await h.upgrade();
  assert.equal(await books(), was);
  assert.deepEqual(await db.query(names), [{ kind: 'closing' }]);
  // nothing in the books says that Beta's December was closed with its year: it is a closed month, and its next year-end takes nothing more for it
  assert.deepEqual(await db.query(closed), [{ code: 'ALP', year_end: 1, document: 1 }, { code: 'BET', year_end: 0, document: 0 }]);
  assert.deepEqual((await ledger.check({})).problems, []);
});
