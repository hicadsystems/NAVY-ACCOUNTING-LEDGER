'use strict';

/*
 * Migrations 20261231_20 on a database with rows: they add tables alone, so nothing that was there changes, and the loans begin
 * empty. The way back takes the register and leaves the books: the documents a loan posted stay posted.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('loans_migration');
const migrator = require('../../src/db/migrator');

const { db } = h;
const NEW = '20261231_20';
const NEXT = '20261231_21'; // what comes after ours changes tables of its own, so ours are measured without it
let w;
let first;
/** Every table that is no loan table and no list of migrations, with its columns and its rows. */
async function everything() {
  const names = (await db.query('SHOW TABLES')).map((r) => Object.values(r)[0]).filter((t) => !t.startsWith('loan') && t !== 'migrations' && t !== 'audit_trail').sort();
  const out = {};
  for (const t of names) out[t] = [Object.values((await db.query(`SHOW CREATE TABLE \`${t}\``))[0])[1].replace(/ AUTO_INCREMENT=\d+/, ''), await db.query(`SELECT * FROM \`${t}\` ORDER BY 1`)];
  return out;
}
const everyLoanTable = async () => (await db.query("SHOW TABLES LIKE 'loan%'")).map((r) => Object.values(r)[0]).sort();
/** Those of our own block: the refunds came later, with 20270101_27. */
const loanTables = async () => (await everyLoanTable()).filter((t) => !t.startsWith('loan_refund'));

test.before(async () => {
  await h.create({ until: NEW });
  w = await h.world({ members: 3 });
});
test.after(h.drop);

test('up: nothing that was there changes, and no loan is made up', async () => {
  first = await everything();
  assert.deepEqual(await loanTables(), []);
  await h.upgrade({ until: NEXT });
  assert.deepEqual(await everything(), first);
  const made = await loanTables();
  assert.ok(made.includes('loans') && made.includes('loan_types') && made.includes('loan_receipts'), made.join(' '));
  for (const t of made) assert.equal((await db.query(`SELECT COUNT(*) AS n FROM \`${t}\``))[0].n, 0, t);
});

test('down and up again with loans in it: the books keep every document, and the check names what the register no longer has', async () => {
  await h.upgrade(); // the app's own code needs the newest tables
  // required here, as the tables are there only now
  const ledger = require('../../src/modules/ledger/ledger.api'); // eslint-disable-line global-require
  const documents = require('../../src/modules/documents/documents.service'); // eslint-disable-line global-require
  const setup = require('../../src/modules/loans/loans.setup'); // eslint-disable-line global-require
  const service = require('../../src/modules/loans/loans.service'); // eslint-disable-line global-require
  const { bringIn } = require('../../src/modules/loans/loans.api'); // eslint-disable-line global-require
  const { enter, approve } = w.people;
  const { typeId } = await setup.approve('types', (await setup.enterType(null, { code: 'WL', name: 'Welfare Loan', fundId: w.funds.a, months: 24, payCodes: '' }, enter)).id, approve);
  await ledger.transaction(async (tx) => {
    await bringIn(tx, enter, { memberId: 1, typeId, amount: '100000.00', rate: '12', months: 24, owed: '88666.65', effectiveOn: '2026-06-15', batch: '', remarks: '' });
    const accounts = await ledger.openMemberAccounts(tx, enter, { fundId: w.funds.a, memberIds: [1], type: 'loan' });
    await documents.createPosted(tx, approve, { fundId: w.funds.a, kind: 'journal', date: '2026-12-01', reference: 'OLD', narration: 'Old loans', sourceKey: 'test:old', enteredBy: enter.userId, lines: [{ accountId: accounts.get(1), debit: '88666.65', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '88666.65' }] });
  });
  assert.deepEqual((await service.check([w.funds.a])).differences, []);
  const shape = await Promise.all((await loanTables()).map(async (t) => Object.values((await db.query(`SHOW CREATE TABLE \`${t}\``))[0])[1].replace(/ AUTO_INCREMENT=\d+/, '')));
  await migrator.migrateDown(1); // what came after ours
  const without = await everything();
  assert.deepEqual((await everyLoanTable()).length, shape.length, 'the refunds are gone with the block that made them');
  await migrator.migrateDown(1); // ours
  assert.deepEqual(await everyLoanTable(), []);
  assert.deepEqual(await everything(), without);
  await h.upgrade({ until: NEXT });
  assert.deepEqual(await everything(), without);
  assert.deepEqual(await Promise.all((await loanTables()).map(async (t) => Object.values((await db.query(`SHOW CREATE TABLE \`${t}\``))[0])[1].replace(/ AUTO_INCREMENT=\d+/, ''))), shape);
  await h.upgrade(); // what came after ours, which the app's own code needs
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.match((await service.check([w.funds.a])).differences[0].says, /has 88666\.65 on the loan account and the register 0\.00/);
});
