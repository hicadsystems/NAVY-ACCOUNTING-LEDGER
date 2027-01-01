'use strict';

/*
 * npm run test:import: import:read against a real SQL Server, over the made-up old books in the structure of the old database
 * (docs/legacy/ledger-structure/navyaccount.sql). It makes a database of its own and drops it. Without a server it says so and
 * skips:
 *
 *   docker run -d -p 127.0.0.1:14333:1433 -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD=... mcr.microsoft.com/mssql/server:2022-latest
 *   TEST_OLD_DB_HOST=127.0.0.1 TEST_OLD_DB_PORT=14333 TEST_OLD_DB_PASSWORD=... npm run test:import
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('node:child_process');
const ExcelJS = require('exceljs');
const made = require('../fixtures/old-books');
const F = require('../fixtures/old-books-folder');
const opening = require('../fixtures/opening-cases');
const store = require('../../scripts/import/store');

const ROOT = path.join(__dirname, '..', '..');
const env = process.env;
const server = { host: env.TEST_OLD_DB_HOST, port: Number.parseInt(env.TEST_OLD_DB_PORT || '1433', 10), password: env.TEST_OLD_DB_PASSWORD };
const skip = server.host && server.password ? false : 'No SQL Server is named (TEST_OLD_DB_HOST, TEST_OLD_DB_PORT, TEST_OLD_DB_PASSWORD), so reading the old database is not tested';

const DATABASE = `old_books_test_${process.pid}`;
const READER = { user: `${DATABASE}_reader`, password: `Aa1!${crypto.randomBytes(16).toString('hex')}` };
const SECRET = 'MADE-UP-HASH-THAT-MUST-STAY';
// what the old tables insist on besides the columns that are read
const MORE = { loanPerRank: { Datecreated: '2020-01-01' }, sr_SchoolRecord: { CreatedDate: '2020-01-01' }, sr_ParentRecord: { CreatedDate: '2020-01-01' }, sr_GuardianRecord: { CreatedDate: '2020-01-01' }, sr_SchoolRecordControl: { SchoolCount: '0' }, npf_Charts: { ispersonel: '0' } };

const connect = (database) => {
  const mssql = require('mssql'); // eslint-disable-line global-require
  return new mssql.ConnectionPool({ server: server.host, port: server.port, user: 'sa', password: server.password, database, options: { encrypt: true, trustServerCertificate: true }, requestTimeout: 60000 }).connect();
};
const quoted = (v) => (v === null || v === undefined ? 'NULL' : `N'${String(v).replace(/'/g, "''")}'`);
async function run(pool, sql) { return (await pool.request().batch(sql)).recordset; }
async function insert(pool, table, rows, { identity = true } = {}) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  const list = `INSERT INTO [${table}] (${columns.map((c) => `[${c}]`).join(', ')}) VALUES ${rows.map((r) => `(${columns.map((c) => quoted(r[c])).join(', ')})`).join(', ')}`;
  await run(pool, identity ? `SET IDENTITY_INSERT [${table}] ON; ${list}; SET IDENTITY_INSERT [${table}] OFF` : list);
}
const read = (folder, more = {}) => new Promise((resolve) => {
  const p = spawn(process.execPath, [path.join(ROOT, 'scripts', 'import', 'index.js'), 'read', '--folder', folder], { cwd: ROOT, env: { ...env, OLD_DB_HOST: server.host, OLD_DB_PORT: String(server.port), OLD_DB_NAME: DATABASE, OLD_DB_USER: READER.user, OLD_DB_PASSWORD: READER.password, ...more } });
  let screen = '';
  p.stdout.on('data', (d) => { screen += d; }); p.stderr.on('data', (d) => { screen += d; });
  p.on('close', (code) => resolve({ code, screen }));
});

/** The old books, with the loan register, the claims and the funds that opening balances are worked out with. */
const books = () => { const all = made.books(); Object.assign(all.tables, opening.tables()); return all; };

let pool; let dir;
test.before(async () => {
  if (skip) return;
  const master = await connect('master');
  await run(master, `CREATE DATABASE [${DATABASE}]`);
  await run(master, `CREATE LOGIN [${READER.user}] WITH PASSWORD = '${READER.password}'`);
  await master.close();
  pool = await connect(DATABASE);
  const structure = fs.readFileSync(path.join(ROOT, 'docs', 'legacy', 'ledger-structure', 'navyaccount.sql'), 'utf8');
  // a table that refers to one further down waits for it
  let left = [...structure.matchAll(/^CREATE TABLE \[[\s\S]*?^\);/gm)].map(([table]) => table);
  while (left.length) {
    const wait = [];
    for (const table of left) await run(pool, table).catch(() => wait.push(table));
    if (wait.length === left.length) await run(pool, wait[0]); // none could be made: its own error
    left = wait;
  }
  const { tables } = books();
  for (const name of ['pf_Funds', 'Npf_ClaimRegisters', 'pf_LoanRegisters', 'person']) MORE[name] = await needed(name, Object.keys(tables[name][0]));
  for (const [name, rows] of Object.entries(tables)) await insert(pool, name, rows.map((r) => ({ ...r, ...(MORE[name] || {}) })));
  await insert(pool, 'npf_Charts', made.ACCOUNTS_OF_MEMBERS.map(([acctcode, description, mainAccountCode]) => ({ acctcode, description, mainAccountCode, ispersonel: '1' })), { identity: false });
  await insert(pool, 'person', [{ PersonID: '900', SVC_NO: 'HIDDEN PERSON', ...MORE.person }]); // has no loan, so is not read
  await insert(pool, 'AspNetUsers', [{ Id: '1', UserName: 'made.up', PasswordHash: SECRET, EmailConfirmed: '0', PhoneNumberConfirmed: '0', TwoFactorEnabled: '0', LockoutEnabled: '0', AccessFailedCount: '0', ...(await needed('AspNetUsers', ['Id', 'UserName', 'PasswordHash', 'EmailConfirmed', 'PhoneNumberConfirmed', 'TwoFactorEnabled', 'LockoutEnabled', 'AccessFailedCount'])) }]);
  await run(pool, `CREATE USER [${READER.user}] FOR LOGIN [${READER.user}]; ALTER ROLE db_datareader ADD MEMBER [${READER.user}]`);
  dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'old-read-')), 'books');
});
/** The other columns a table insists on, filled with something plain. */
async function needed(table, have) {
  const columns = await run(pool, `SELECT COLUMN_NAME AS name, DATA_TYPE AS type FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '${table}' AND IS_NULLABLE = 'NO' AND COLUMN_DEFAULT IS NULL`);
  const given = new Set(have);
  return Object.fromEntries(columns.filter((c) => !given.has(c.name)).map((c) => [c.name, /date/.test(c.type) ? '2020-01-01' : '0']));
}
test.after(async () => {
  if (skip) return;
  if (pool) await pool.close();
  const master = await connect('master');
  await run(master, `ALTER DATABASE [${DATABASE}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${DATABASE}]; DROP LOGIN [${READER.user}]`);
  await master.close();
  if (dir) fs.rmSync(path.dirname(dir), { recursive: true, force: true });
});

test('a sign-in that could write to the old database is refused', { skip }, async () => {
  const r = await read(dir, { OLD_DB_USER: 'sa', OLD_DB_PASSWORD: server.password });
  assert.equal(r.code, 1);
  assert.match(r.screen, /can still be written to/);
  assert.equal(fs.existsSync(path.join(dir, 'read.json')), false);
  // a wrong password: a code and no more
  const wrong = await read(dir, { OLD_DB_PASSWORD: 'not-it' });
  assert.deepEqual([wrong.code, /\(ELOGIN\)/.test(wrong.screen), wrong.screen.includes(READER.user)], [1, true, false], wrong.screen);
  const none = await read(dir, { OLD_DB_HOST: '' });
  assert.match(none.screen, /OLD_DB_HOST in \.env/);
});

test('the old books are read into files for that person alone, every value as it stands, and no member’s account or password', { skip }, async () => {
  const r = await read(dir);
  assert.equal(r.code, 0, r.screen);
  assert.match(r.screen, /0 of 13 main accounts have a fund/);
  assert.ok(!/Surname|HIDDEN|MU\/|Keeper/.test(r.screen), r.screen);

  const want = books();
  const got = store.read({ read: (name) => fs.readFileSync(path.join(dir, name)) });
  const byId = (rows) => [...rows].sort((a, b) => Number.parseInt(a.Id || a.id || a.PersonID, 10) - Number.parseInt(b.Id || b.id || b.PersonID, 10));
  for (const [name, rows] of Object.entries(want.tables)) assert.deepEqual(byId(got.old[name]), byId(rows), name);
  assert.deepEqual(got.old.membersUnder, want.membersUnder);
  assert.deepEqual(got.stays.filter((s) => s.count).map((s) => [s.name, s.count]), [['User accounts', 1], ['Members', 6]]);

  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  for (const name of fs.readdirSync(dir)) {
    assert.equal(fs.statSync(path.join(dir, name)).mode & 0o777, 0o600, name);
    assert.ok(!/HIDDEN PERSON|MADE-UP-HASH/.test(fs.readFileSync(path.join(dir, name), 'utf8')), name);
  }
});

test('read again, the fund file keeps what was filled in; a database set to read only is read by anybody', { skip }, async () => {
  const folder = { read: (name) => fs.readFileSync(path.join(dir, name)), write: (name, data) => fs.writeFileSync(path.join(dir, name), data, { mode: 0o600 }) };
  await F.fill(folder, { 1300: 'GEN', 1410: 'gen ' });
  await pool.close();
  const master = await connect('master');
  await run(master, `ALTER DATABASE [${DATABASE}] SET READ_ONLY WITH ROLLBACK IMMEDIATE`);
  await master.close();
  pool = await connect(DATABASE);
  const r = await read(dir, { OLD_DB_USER: 'sa', OLD_DB_PASSWORD: server.password });
  assert.equal(r.code, 0, r.screen);
  assert.match(r.screen, /2 of 13 main accounts have a fund/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(folder.read('funds.xlsx'));
  const rows = new Map();
  wb.worksheets[0].eachRow((row) => rows.set(String(row.getCell(1).value), [2, 3, 4, 5].map((i) => String(row.getCell(i).value ?? ''))));
  assert.deepEqual([rows.get('1300'), rows.get('1410'), rows.get('1510')], [['BANKS', '5', '0', 'GEN'], ['Welfare Investments', '2', '0', 'GEN'], ['Welfare Loans', '1', '2', '']]);
});
