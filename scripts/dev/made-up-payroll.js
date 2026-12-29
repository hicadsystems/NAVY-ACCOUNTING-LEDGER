#!/usr/bin/env node
'use strict';

/*
 * npm run payroll:made-up [-- --people 60] [-- --later]
 *
 * Makes a made-up payroll database on the development server, in the shape docs/legacy/payroll.md gives, with the
 * read-only login, and prints the PAYROLL_DB_ lines for .env. Every person, number and account in it is invented.
 *
 *   without --later   the database is made again from nothing: a leaver, one number written in two ways, dates that are
 *                     no dates, a rank the Rank table does not have, no spouse table and no phone column
 *   --later           the same database some weeks on: a number changed (the same name and bank account), one changed
 *                     without a sign of whose it is, a leaver, a return, a new person, a changed account, a next of kin
 *
 * Class 1 is in that database itself; every other class has one of its own beside it (…_payroll_made_up_2 to _6).
 *
 * It only ever touches databases of that name, on this machine, in development. The tests use
 * create(), later() and login() below with databases of their own.
 */
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { grants } = require('../../src/modules/payroll-source/payroll.grants');
const months = require('./made-up-payroll-months');

const SURNAMES = ['ABARIGO', 'BELLOMI', 'CHUKWUDO', 'DANTARO', 'EZEKWA', 'FALADUN', 'GARBANA', 'HASSIBU', 'IGBOKA', 'JATTORI', 'KOLADEN', 'LAWALIN', 'MUSABE', 'NWOKELU', 'OKORIDE', 'PETERSI', 'SALIHAR', 'TANKORI', 'UMEHIN', 'YARIMAN'];
const FIRST = ['Adaora', 'Bashir', 'Chidi', 'Dorcas', 'Emeka', 'Fatima', 'Gbenga', 'Halima', 'Ifeanyi', 'Jumoke', 'Kabiru', 'Ladi', 'Musa', 'Ngozi', 'Obinna', 'Rahila', 'Segun', 'Tamara', 'Uche', 'Yemisi', 'Zainab'];
const MIDDLE = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'R'];
const RANKS = ['OS', 'SM', 'AB', 'LS', 'PO', 'WO', 'MWO', 'NWO', 'MID', 'SLT', 'LT', 'LCDR', 'CDR', 'CAPT'];
const CLASS_OF = { OS: '5', SM: '5', AB: '4', LS: '4', PO: '3', WO: '2', MWO: '2', NWO: '2' };

// what the sign-in columns hold here: a test looks for it where it must never be
const UNREADABLE = 'nobody-may-read-this';

const two = (n) => String(n).padStart(2, '0');
const number = (i) => `NN/${90000 + i}`;

/** The i-th made-up person, always the same one. */
function person(i) {
  const rank = RANKS[(i * 5) % RANKS.length];
  return {
    Empl_ID: number(i),
    Surname: SURNAMES[i % SURNAMES.length],
    OtherName: `${FIRST[(i * 7 + Math.floor(i / SURNAMES.length)) % FIRST.length]} ${MIDDLE[(i * 3 + Math.floor(i / 420)) % MIDDLE.length]}.`,
    Title: rank,
    gradelevel: two((i % 16) + 1),
    gradetype: 'NAVY',
    payrollclass: CLASS_OF[rank] || '1',
    bankcode: two((i % 4) + 1),
    BankACNumber: String(3000000000 + i * 37),
    location: `BASE ${(i % 6) + 1}`,
    command: `COMMAND ${(i % 3) + 1}`,
    branch: `BRANCH ${(i % 5) + 1}`,
    Status: 'ACTIVE',
    DateLeft: null,
    exittype: null,
    Sex: i % 3 ? 'M' : 'F',
    Birthdate: `${1970 + (i % 30)}-${two((i % 12) + 1)}-${two((i % 28) + 1)}`,
    DateEmpl: `${1995 + (i % 25)}-${two((i % 12) + 1)}-01`,
    datepmted: `${2015 + (i % 10)}-07-01`,
    email: `person${i}@example.test`,
    StateofOrigin: `STATE ${(i % 36) + 1}`,
    password: UNREADABLE,
    token: UNREADABLE,
    reset_hash: null,
    reset_expires_at: null,
    password_changed_at: null,
  };
}

const PEOPLE_TABLE = `CREATE TABLE hr_employees (
  Empl_ID VARCHAR(30) NOT NULL PRIMARY KEY, Surname VARCHAR(60), OtherName VARCHAR(100), Title VARCHAR(30), gradelevel VARCHAR(10), gradetype VARCHAR(20),
  payrollclass VARCHAR(5), bankcode VARCHAR(10), BankACNumber VARCHAR(20), location VARCHAR(60), command VARCHAR(60), branch VARCHAR(60), Status VARCHAR(20),
  DateLeft DATETIME NULL, exittype VARCHAR(20), Sex VARCHAR(10), Birthdate VARCHAR(20), DateEmpl VARCHAR(20), datepmted DATE NULL, email VARCHAR(100), StateofOrigin VARCHAR(40),
  password VARCHAR(100), token VARCHAR(100), reset_hash VARCHAR(100), reset_expires_at DATETIME NULL, password_changed_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1`;
const TABLES = [
  PEOPLE_TABLE,
  'CREATE TABLE children (child_id INT NOT NULL PRIMARY KEY, Empl_ID VARCHAR(30), dateofbirth DATE NULL, chactive TINYINT) ENGINE=InnoDB DEFAULT CHARSET=latin1',
  'CREATE TABLE nextofkin (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, Empl_ID VARCHAR(30), FirstName VARCHAR(60), LastName VARCHAR(60), RShipcode VARCHAR(20), MobileNumber VARCHAR(30), NextofkinType VARCHAR(20), IsActive TINYINT) ENGINE=InnoDB DEFAULT CHARSET=latin1',
  'CREATE TABLE py_payrollclass (classcode VARCHAR(5) NOT NULL PRIMARY KEY, classname VARCHAR(50), status VARCHAR(10), db_name VARCHAR(50)) ENGINE=InnoDB DEFAULT CHARSET=latin1',
  'CREATE TABLE sync_runs (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, status VARCHAR(20), started_at DATETIME NULL, finished_at DATETIME NULL, live_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=latin1',
];

async function insert(conn, table, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 1000) {
    await conn.query(`INSERT INTO ${table} (${keys.map((k) => `\`${k}\``).join(', ')}) VALUES ?`, [rows.slice(i, i + 1000).map((r) => keys.map((k) => r[k]))]);
  }
}

/**
 * Makes `database` from nothing with `people` persons in it. awkward: false leaves the odd cases out; classes: true makes the
 * database of each class too, all empty (made-up-payroll-months.js fills them).
 */
async function create(conn, database, { people = 60, awkward = true, classes = false } = {}) {
  if (!/_payroll_made_up$/.test(database)) throw new Error('A made-up payroll database has a name ending in _payroll_made_up.');
  await conn.query(`DROP DATABASE IF EXISTS \`${database}\``);
  await conn.query(`CREATE DATABASE \`${database}\` CHARACTER SET latin1`);
  await conn.query(`USE \`${database}\``);
  for (const sql of TABLES) await conn.query(sql);
  const list = Array.from({ length: people }, (_, i) => person(i + 1));
  if (awkward) {
    Object.assign(list[4], { DateLeft: '2026-06-30 00:00:00', exittype: 'RETIRED', Status: 'LEFT' }); // 90005 has left
    list.push({ ...list[6], Empl_ID: 'nn 90007' }); // 90007 is there twice, written in two ways
    list[7].Birthdate = '31/02/1980'; // no such day
    list[8].Birthdate = '1900-01-01'; // payroll's way of saying none
    list[9].Birthdate = '15/08/1984'; // a day, written the other way round
    list[10].Title = 'XYZ'; // no such rank
  }
  await insert(conn, 'hr_employees', list);
  await insert(conn, 'children', list.filter((_, i) => i % 2 === 0 && i < people).map((p, i) => ({ child_id: i + 1, Empl_ID: p.Empl_ID, dateofbirth: `${2008 + (i % 14)}-03-${two((i % 28) + 1)}`, chactive: 1 })));
  await insert(conn, 'nextofkin', list.slice(0, people).map((p, i) => ({ Empl_ID: p.Empl_ID, FirstName: FIRST[(i * 11) % FIRST.length], LastName: p.Surname, RShipcode: ['WIFE', 'SON', 'BROTHER'][i % 3], MobileNumber: `0800${String(1000000 + i)}`, NextofkinType: 'PRIMARY', IsActive: 1 })));
  await insert(conn, 'py_payrollclass', [['1', 'Officers'], ['2', 'Warrant Officers'], ['3', 'RATE A'], ['4', 'RATE B'], ['5', 'RATE C'], ['6', 'TRAINEES']].map(([classcode, classname]) => ({ classcode, classname, status: 'ACTIVE', db_name: months.classDatabase(database, classcode) })));
  await months.makeClasses(conn, database, { apart: classes });
  await insert(conn, 'sync_runs', [{ status: 'done', started_at: '2026-12-01 05:00:00', finished_at: '2026-12-01 05:04:00', live_at: '2026-12-01 05:05:00' }]);
}

const addPerson = (conn, i, over = {}) => insert(conn, 'hr_employees', [{ ...person(i), ...over }]);

/** The same database some weeks on (made with 20 people or more). */
async function later(conn, database, { people = 60 } = {}) {
  await conn.query(`USE \`${database}\``);
  await conn.query("UPDATE hr_employees SET Empl_ID = 'NN/98012' WHERE Empl_ID = 'NN/90012'"); // changed, plainly the same person
  await conn.query("UPDATE hr_employees SET Empl_ID = 'NN/98013', BankACNumber = '3999999999' WHERE Empl_ID = 'NN/90013'"); // changed, no telling
  await conn.query("UPDATE hr_employees SET DateLeft = '2026-12-15', Status = 'LEFT', exittype = 'RETIRED' WHERE Empl_ID = 'NN/90014'");
  await conn.query("UPDATE hr_employees SET DateLeft = NULL, Status = 'ACTIVE', exittype = NULL WHERE Empl_ID = 'NN/90005'");
  await conn.query("UPDATE hr_employees SET BankACNumber = '3888888888', Title = 'CDR' WHERE Empl_ID = 'NN/90015'");
  await conn.query("UPDATE nextofkin SET MobileNumber = '08009999999' WHERE Empl_ID = 'NN/90016'");
  await addPerson(conn, people + 1);
}

/** Makes (again) the read-only login, by the statements people are given to run; answers those that failed. */
async function login(conn, { database, user, host = 'localhost', password, classes = false }) {
  await conn.query(`DROP USER IF EXISTS '${user}'@'${host}'`);
  await conn.query(`CREATE USER '${user}'@'${host}' IDENTIFIED BY ${conn.escape(password)}`);
  const failed = [];
  const apart = classes ? ['2', '3', '4', '5', '6'].map((c) => months.classDatabase(database, c)) : [];
  for (const g of grants({ database, classes: apart, user, host })) {
    try {
      await conn.query(g.sql);
    } catch (err) {
      if (!['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(err.code)) throw err;
      if (g.database === database) failed.push(`${g.table}.${g.column}`);
    }
  }
  return failed;
}

/** For demo:members: the made-up payroll .env names, made again with the login .env names. later() moves it on. */
async function fromEnv({ people }) {
  const { NODE_ENV, PAYROLL_DB_HOST: host = '', PAYROLL_DB_NAME: database = '', PAYROLL_DB_USER: user, PAYROLL_DB_PASSWORD: password } = process.env;
  if (NODE_ENV !== 'development' || !/^(localhost|::1|127(\.\d{1,3}){3})$/i.test(host) || !/_payroll_made_up$/.test(database) || !user || !password) {
    throw new Error('This is for a development database on this machine, with a made-up payroll (npm run payroll:made-up) named in .env.');
  }
  const conn = await mysql.createConnection({ host, port: Number.parseInt(process.env.PAYROLL_DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await create(conn, database, { people, classes: true });
  await login(conn, { database, user, host: '%', password, classes: true });
  return { conn, database, months, later: () => later(conn, database, { people }), close: () => conn.end() };
}

async function main() {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') }); // eslint-disable-line global-require
  const env = process.env;
  const host = env.DB_HOST || '127.0.0.1';
  if (env.NODE_ENV !== 'development' || !/^(localhost|::1|127(\.\d{1,3}){3})$/i.test(host)) throw new Error('This is for a development database on this machine only.');
  const at = process.argv.indexOf('--people');
  const people = at > -1 ? Math.max(20, Number.parseInt(process.argv[at + 1], 10) || 60) : 60;
  const database = `${env.DB_NAME || 'navy_ledger'}_payroll_made_up`;
  const conn = await mysql.createConnection({ host, port: Number.parseInt(env.DB_PORT || '3306', 10), user: env.DB_USER, password: env.DB_PASSWORD });
  try {
    if (process.argv.includes('--later')) {
      await later(conn, database, { people });
      console.log(`payroll:made-up: ${database} has moved on. Refresh the members to see what changed.`);
      return;
    }
    await create(conn, database, { people, classes: true });
    const password = crypto.randomBytes(18).toString('base64url');
    const user = 'made_up_payroll_reader';
    const missing = await login(conn, { database, user, host: '%', password, classes: true });
    console.log(`payroll:made-up: ${database} made with ${people} invented people. Not there, on purpose: ${missing.join(', ')}.\nPut these in .env:\n`);
    console.log(`PAYROLL_DB_HOST=${host}\nPAYROLL_DB_PORT=${env.DB_PORT || 3306}\nPAYROLL_DB_NAME=${database}\nPAYROLL_DB_USER=${user}\nPAYROLL_DB_PASSWORD=${password}`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  main().catch((err) => { console.error(`payroll:made-up: ${err.message}`); process.exitCode = 1; });
}

module.exports = { UNREADABLE, months, fromEnv, create, later, login, person, addPerson, insert };
