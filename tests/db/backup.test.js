'use strict';

/*
 * A backup of books with everything in them (funds, months, month-end requests, opening balances, documents, postings,
 * reversals) is put back into an empty database and found the same, to the row, with its own guarantees still held.
 *
 * It runs with every database client on the machine, MySQL's and MariaDB's, because the server the app is on may have
 * either: a dump written by one is read by itself and by the other. They are looked for on the PATH; TEST_MYSQL_BIN and
 * TEST_MARIADB_BIN name a folder that holds them when they are not there. A client that is missing is said, by name.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const h = require('./harness').open('backup');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const excel = require('../../src/shared/excel');
const backup = require('../../src/shared/backup');

const { db } = h;
const ROOT = path.join(__dirname, '..', '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-backup-db-'));
process.env.BACKUP_KEY = crypto.randomBytes(32).toString('hex');

/** The dump and load programs of one maker, or null. */
function client(maker, folder, names) {
  const isMaria = maker === 'MariaDB';
  const found = names.map((pair) => pair.map((n) => (folder ? path.join(folder, n) : n))).find((pair) => pair.every((file) => {
    const r = spawnSync(file, ['--version'], { encoding: 'utf8' });
    return !r.error && /mariadb/i.test(r.stdout) === isMaria;
  }));
  return found ? { maker, dump: found[0], load: found[1], version: spawnSync(found[0], ['--version'], { encoding: 'utf8' }).stdout.trim() } : null;
}
const clients = {
  MySQL: client('MySQL', process.env.TEST_MYSQL_BIN, [['mysqldump', 'mysql']]),
  MariaDB: client('MariaDB', process.env.TEST_MARIADB_BIN, [['mariadb-dump', 'mariadb'], ['mysqldump', 'mysql']]),
};

const restored = [];
const drop = (name) => db.query(`DROP DATABASE IF EXISTS \`${name}\``);
let w;
let app;
let before;

/** Every table's rows, in the order of its key, as one text: what "the same" means. */
async function contents(database) {
  const out = {};
  const tables = (await db.query("SELECT TABLE_NAME AS name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY TABLE_NAME", [database])).map((t) => t.name);
  for (const t of tables) out[t] = (await db.query(`SELECT * FROM \`${database}\`.\`${t}\``)).map((r) => JSON.stringify(r)).sort();
  return out;
}

test.before(async () => {
  await h.create();
  w = await h.world({ first: '202610' });
  app = await start(h);
  const person = (username, fund) => app.person({ username, fund, may: EVERY });
  const [ada, ben, bea, bob] = [await person('ada', w.funds.a), await person('ben', w.funds.a), await person('bea', w.funds.b), await person('bob', w.funds.b)];
  const ok = (r) => { assert.ok(r.status < 300, JSON.stringify(r.body)); return r.body.data; };
  const columns = [{ key: 'account', header: 'Account Number' }, { key: 'debit', header: 'Debit' }, { key: 'credit', header: 'Credit' }];
  const opening = (bank) => excel.buildListWorkbook('Opening Balances', columns, [{ account: bank, debit: '1000.25', credit: '' }, { account: '3010-0001', debit: '', credit: '1000.25' }]);
  const enter = async (amount, over = {}) => ok(await ada.post('/api/documents', {
    kind: 'payment', date: '2026-12-10', reference: 'CHQ 1', narration: "Paper, 'quoted' \\ and ₦", send: true,
    lines: [{ accountId: w.acc.stationery, debit: amount }, { accountId: w.acc.bankA, credit: amount }], ...over,
  }));
  const settle = async (d) => ok(await ben.post(`/api/documents/${d.id}/approve`, { version: d.version }));
  const state = async (d) => ok(await ada.get(`/api/documents/${d.id}`));

  // Alpha: opening balances loaded, one payment reversed and one standing, its year closed, January's close waiting, a draft
  ok(await ada.file('/api/opening', await opening('1010-0001')));
  ok(await ben.post('/api/opening/approve'));
  const paid = await enter('250.10');
  await settle(paid);
  await settle(ok(await ada.post(`/api/documents/${paid.id}/reverse`, { version: (await state(paid)).version, date: '2026-12-11', reason: 'Twice' })));
  await settle(await enter('75.05'));
  // December closes with its year, and January's close is waiting: the document that closed it and what names it are in the backup too
  const seen = async (who) => ({ stamp: ok(await who.get('/api/periods/year-end')).closing.stamp });
  ok(await ada.post('/api/periods/year-end', await seen(ada)));
  ok(await ben.post('/api/periods/year-end/reject', { reason: 'Not yet' }));
  ok(await ada.post('/api/periods/year-end', await seen(ada)));
  ok(await ben.post('/api/periods/year-end/approve', await seen(ben)));
  clock.today = () => '2027-01-31';
  ok(await ada.post('/api/periods/month-end'));
  await enter('10.00', { send: false, date: '2027-01-10' });
  // Beta: one file of opening balances rejected, the next waiting
  ok(await bea.file('/api/opening', await opening('1010-0002')));
  ok(await bob.post('/api/opening/reject', { reason: 'The wrong file' }));
  ok(await bea.file('/api/opening', await opening('1010-0002')));
  before = await contents(h.database);
  for (const t of ['funds', 'fund_periods', 'month_end_requests', 'opening_balances', 'opening_balance_lines', 'documents', 'journal_entries', 'journal_lines', 'account_balances']) assert.ok(before[t].length > 1, `${t} holds too little to prove anything`);
});

test.after(async () => {
  await app.stop();
  for (const name of restored) await drop(name);
  await h.drop();
  fs.rmSync(work, { recursive: true, force: true });
});

for (const from of Object.keys(clients)) {
  for (const to of Object.keys(clients)) {
    const missing = [from, to].filter((m) => !clients[m]);
    test(`dumped by ${from}'s client, loaded by ${to}'s`, { skip: missing.length ? `${[...new Set(missing)].join(' and ')} client not on this machine` : false }, async () => {
      const database = `${h.database}_${from}_${to}`.toLowerCase();
      restored.push(database);
      await drop(database);
      await db.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      process.env.MYSQLDUMP_PATH = clients[from].dump;
      process.env.MYSQL_PATH = clients[to].load;
      const made = await backup.create({ dir: path.join(work, database), uploadsDir: path.join(work, 'none'), database: h.database });
      await backup.restore(made.file, { database, uploadsDir: path.join(work, 'back') });
      assert.deepEqual(await contents(database), before);

      // what the tables promise is in the copy too: one open month in a fund, and a status that cannot say otherwise
      const [a] = await db.query(`SELECT fund_id FROM \`${database}\`.fund_periods WHERE status = 'open' LIMIT 1`);
      await assert.rejects(db.query(`INSERT INTO \`${database}\`.fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202712', 'open')`, [a.fund_id, a.fund_id]), { code: 'ER_DUP_ENTRY' });
      await assert.rejects(db.query(`UPDATE \`${database}\`.fund_periods SET status = 'closed' WHERE status = 'open'`), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });

      const checked = spawnSync(process.execPath, ['scripts/ledger-check.js'], { cwd: ROOT, env: { ...process.env, DB_NAME: database }, encoding: 'utf8' });
      assert.equal(checked.status, 0, checked.stdout + checked.stderr);
      assert.match(checked.stdout, /no differences/);
    });
  }
}
