'use strict';

/*
 * A real MySQL for the tests in this folder (npm run test:db). Each file asks for its own database, so the files run
 * at the same time: it is made empty, every migration runs, and it is dropped at the end. The server is the one .env
 * names; the databases are called <DB_NAME>_test_<name> and nothing else is touched.
 *
 *   const h = require('./harness').open('engine');     // before anything of src/ is required
 *   test.before(h.create); test.after(h.drop);
 *   const w = await h.world();                         // people, a small chart and two funds
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

function open(name) {
  const database = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_test_${name}`;
  if (!/^[a-z0-9_]+$/i.test(database)) throw new Error('The database name has a character it may not have.');
  if (!['development', 'test'].includes(process.env.NODE_ENV)) throw new Error('These tests are for a development database: set NODE_ENV=development in .env.');
  process.env.DB_NAME = database;
  process.env.DB_POOL_LIMIT = process.env.TEST_POOL || '20';
  // eslint-disable-next-line global-require
  const mysql = require('mysql2/promise');
  // eslint-disable-next-line global-require
  const db = require('../../src/db');

  async function onServer(sql) {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10),
      user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    });
    try { await conn.query(sql); } finally { await conn.end(); }
  }

  async function create() {
    await onServer(`DROP DATABASE IF EXISTS \`${database}\``);
    await onServer(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    // eslint-disable-next-line global-require
    await require('../../src/db/migrator').migrateUp();
    // the demo funds and chart make way for the small world below
    for (const table of ['fund_rates', 'fund_periods', 'funds', 'accounts', 'main_accounts', 'balance_sheet_lines']) await db.query(`DELETE FROM ${table}`);
  }

  async function drop() {
    await db.close();
    await onServer(`DROP DATABASE IF EXISTS \`${database}\``);
  }

  const actorOf = (id, username) => ({ userId: id, username, ip: '127.0.0.1', userAgent: 'test' });

  /**
   * Three people and two funds, Alpha and Beta, each with its own bank and trustee account, sharing the ordinary
   * accounts. The open month of both is `period`; the months before it back to `first` are closed.
   */
  async function world({ first = '202611', period = '202612' } = {}) {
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
        await insert('INSERT INTO fund_periods (fund_id, period, status) VALUES (?, ?, ?)', [id, p, p === period ? 'open' : 'closed']);
      }
      return id;
    };
    const funds = {
      a: await fund('ALP', 'Alpha Fund', mains.contributionA, mains.loanA, acc.bankA, acc.trusteeA),
      b: await fund('BET', 'Beta Fund', mains.contributionB, mains.loanB, acc.bankB, acc.trusteeB),
    };
    return { people, mains, acc, funds };
  }

  return { db, create, drop, world, actorOf, database };
}

module.exports = { open };
