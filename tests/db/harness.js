'use strict';

/*
 * A real MySQL for the tests in this folder (npm run test:db). Each file asks for its own database, so the files run
 * at the same time: it is made empty, every migration runs, and it is dropped at the end. The server is the one .env
 * names; the databases are called <DB_NAME>_test_<name> and nothing else is touched.
 *
 *   const h = require('./harness').open('engine');     // before anything of src/ is required
 *   test.before(h.create); test.after(h.drop);
 *   const w = await h.world();                         // people, a small chart and two funds
 *
 * With { payroll: true } a second database stands beside it, a made-up payroll read by a login that has only the named
 * columns (h.payroll.make(), h.payroll.query()), and the app is set to read it. With { reader } the app reads the payroll
 * those settings name instead ({ host, port, database, user, password }: scripts/dev/payroll-rehearsal).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

function open(name, { payroll = false, reader = null } = {}) {
  const database = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_test_${name}`;
  if (!/^[a-z0-9_]+$/i.test(database)) throw new Error('The database name has a character it may not have.');
  if (!['development', 'test'].includes(process.env.NODE_ENV)) throw new Error('These tests are for a development database: set NODE_ENV=development in .env.');
  process.env.DB_NAME = database;
  process.env.DB_POOL_LIMIT = process.env.TEST_POOL || '20';
  const beside = payroll ? {
    database: `${database}_payroll_made_up`, user: `${database}_pay`.slice(-32), password: require('crypto').randomBytes(12).toString('hex'), // eslint-disable-line global-require
  } : null;
  const from = reader || (beside ? { host: process.env.DB_HOST || '127.0.0.1', port: process.env.DB_PORT || '3306', ...beside } : { host: '', port: '3306', database: '', user: '', password: '' });
  process.env.PAYROLL_DB_HOST = from.host;
  process.env.PAYROLL_DB_PORT = String(from.port);
  process.env.PAYROLL_DB_NAME = from.database;
  process.env.PAYROLL_DB_USER = from.user;
  process.env.PAYROLL_DB_PASSWORD = from.password;
  // eslint-disable-next-line global-require
  const mysql = require('mysql2/promise');
  // eslint-disable-next-line global-require
  const db = require('../../src/db');

  const server = {
    host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10),
    allowPublicKeyRetrieval: true, // the test server is on this machine
  };
  async function withServer(work, more = {}) {
    const conn = await mysql.createConnection({ ...server, user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', ...more });
    try { return await work(conn); } finally { await conn.end(); }
  }
  const onServer = (sql) => withServer((conn) => conn.query(sql));

  /** `until`: only the migrations before that name, for a database as an older version left it; h.upgrade() runs the rest. */
  async function create({ until = null } = {}) {
    await onServer(`DROP DATABASE IF EXISTS \`${database}\``);
    await onServer(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    // eslint-disable-next-line global-require
    await require('../../src/db/migrator').migrateUp({ until });
  }

  async function drop() {
    await db.close();
    await onServer(`DROP DATABASE IF EXISTS \`${database}\``);
    if (beside) {
      await withServer((conn) => madeUp.months.dropAll(conn, beside.database));
      await onServer(`DROP USER IF EXISTS '${beside.user}'@'%'`);
    }
  }

  // eslint-disable-next-line global-require
  const madeUp = payroll ? require('../../scripts/dev/made-up-payroll') : null;
  const payrollDb = payroll ? {
    ...beside,
    madeUp,
    /** The payroll made again from nothing, and its login: the columns that are not there. */
    make: (options) => withServer(async (conn) => { await madeUp.create(conn, beside.database, options); return madeUp.login(conn, { ...beside, host: '%', classes: !!(options && options.classes) }); }),
    /** As payroll's own people: anything. */
    query: (sql, params) => withServer(async (conn) => (await conn.query(sql, params))[0], { database: beside.database }),
    /** Something of made-up-payroll-months.js: months('publish', { ... }), months('history', '3', '202612', [...]). */
    months: (what, ...args) => withServer((conn) => madeUp.months[what](conn, beside.database, ...args)),
    later: (options) => withServer((conn) => madeUp.later(conn, beside.database, options)),
    add: (i, over) => withServer((conn) => madeUp.addPerson(conn, i, over), { database: beside.database }),
    /** As the ledger's own login. */
    asReader: (sql) => withServer(async (conn) => (await conn.query(sql))[0], { user: beside.user, password: beside.password, database: beside.database }),
  } : null;

  const actorOf = (id, username) => ({ userId: id, username, ip: '127.0.0.1', userAgent: 'test' });

  /**
   * Three people and two funds, Alpha and Beta, each with its own bank and trustee account, sharing the ordinary
   * accounts. The open month of both is `period`; the months before it back to `first` are closed. There are `members`
   * members, with the ids 1 upwards; in the app they come from payroll alone.
   */
  async function world({ first = '202611', period = '202612', members = 40 } = {}) {
    // eslint-disable-next-line global-require
    const periods = require('../../src/shared/period');
    const insert = async (sql, params) => (await db.query(sql, params)).insertId;
    const role = await insert("INSERT INTO roles (name, full_access) VALUES ('Test', 0)", []);
    const people = {};
    for (const [username, fullName] of [['enter', 'Enter Person'], ['approve', 'Approve Person'], ['third', 'Third Person']]) {
      const id = await insert(
        "INSERT INTO users (username, full_name, password_hash, role_id) VALUES (?, ?, 'x', ?)",
        [username, fullName, role]
      );
      people[username] = actorOf(id, username);
    }
    if (members) {
      await db.query('INSERT INTO members (id, service_number, number_key, full_name, surname, other_names) VALUES ?', [Array.from({ length: members }, (_, i) => [i + 1, `TT/${1000 + i}`, `TT${1000 + i}`, `MEMBER${i + 1} Test`, `MEMBER${i + 1}`, 'Test'])]);
    }
    const line = await insert("INSERT INTO balance_sheet_lines (code, name) VALUES ('T1', 'Test Line')", []);
    const main = (code, name) => insert('INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, ?, ?)', [code, name, 'gl', line]);
    const mains = {
      bank: await main('1010', 'Bank'), trustee: await main('1020', 'Trustee'), loanA: await main('1310', 'Members Loans A'), loanB: await main('1320', 'Members Loans B'),
      contributionA: await main('2110', 'Contributions A'), contributionB: await main('2120', 'Contributions B'),
      surplus: await main('3010', 'Surplus'), income: await main('4010', 'Income'), expense: await main('5010', 'Expenses'),
    };
    const codes = Object.fromEntries(await Promise.all(Object.entries(mains).map(async ([k, id]) => [k, (await db.query('SELECT code FROM main_accounts WHERE id = ?', [id]))[0].code])));
    const account = (m, serial, name) => insert(
      'INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)',
      [mains[m], serial, `${codes[m]}-${String(serial).padStart(4, '0')}`, name]
    );
    const acc = {
      bankA: await account('bank', 1, 'Alpha Bank'), bankB: await account('bank', 2, 'Beta Bank'),
      trusteeA: await account('trustee', 1, 'Alpha Trustee'), trusteeB: await account('trustee', 2, 'Beta Trustee'),
      surplus: await account('surplus', 1, 'Accumulated Surplus'),
      income: await account('income', 1, 'Interest Received'), other: await account('income', 2, 'Other Income'),
      stationery: await account('expense', 1, 'Stationery'), charges: await account('expense', 2, 'Bank Charges'),
    };
    const fund = async (code, name, c, l, bank, trustee) => {
      const id = await insert(
        `INSERT INTO funds (code, name, started_on, contribution_main_id, loan_main_id, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id)
         VALUES (?, ?, '2026-01-01', ?, ?, ?, ?, ?, ?, ?)`,
        [code, name, c, l, bank, trustee, acc.income, acc.income, acc.surplus]
      );
      for (let p = first; periods.compare(p, period) <= 0; p = periods.next(p)) {
        await insert('INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, ?)', [id, p === period ? id : null, p, p === period ? 'open' : 'closed']);
      }
      return id;
    };
    const funds = {
      a: await fund('ALP', 'Alpha Fund', mains.contributionA, mains.loanA, acc.bankA, acc.trusteeA),
      b: await fund('BET', 'Beta Fund', mains.contributionB, mains.loanB, acc.bankB, acc.trusteeB),
    };
    return { people, mains, acc, funds };
  }

  /** The migrations that `create({ until })` left out, or those of them before another name. */
  // eslint-disable-next-line global-require
  const upgrade = ({ until = null } = {}) => require('../../src/db/migrator').migrateUp({ until });

  return { db, create, upgrade, drop, world, actorOf, database, payroll: payrollDb };
}

module.exports = { open };
