'use strict';

/*
 * The months of the made-up payroll (made-up-payroll.js): the class databases, what is published, and the lines of each
 * month, in the shape docs/legacy/payroll.md gives. Every function takes a connection that may write there and the name
 * of the central database.
 *
 *   makeClasses(conn, database, { apart })   the class tables: in the central database for class 1, and in a database of its own for
 *                                         each of the others when `apart`
 *   publish(conn, database, { classCode, period, status, packageId, runId, staff, net, publishedAt })
 *   bt05(conn, database, classCode, { year, month, previous, stage })     the month a class is working on
 *   history / working / ippis(conn, database, classCode, period, [{ number, code, amount }])     the lines, put in
 *   empty(conn, database, classCode, period)      a month's lines, taken out again
 *   dropAll(conn, database)                all of them
 */
const { PACKAGES } = require('../../src/modules/payroll-source/payroll.rules');

// code, description, and whether IPPIS pays it; PL510 does not say
const CODES = [
  ['PR401', 'NAVIP CONTRIBUTION', 'Yes'], ['PR402', 'DEPENDANT FUND CONTR', 'Yes'], ['PR409', 'NAVIP ARREARS', 'No'], ['PR301', 'PENSION', 'Yes'], ['PL501', 'WELFARE LOAN', 'No'], ['PL502', 'CAR REFURBISHING LOAN', 'No'],
  ['PL510', 'SPECIAL LOAN 2026', null], ['PL601', 'HOUSING FUND LOAN', 'Yes'], ['BP101', 'BASIC SALARY', 'Yes'],
];

const classDatabase = (database, classCode) => (classCode === '1' ? database : `${database}_${classCode}`);
const at = (database, classCode, table) => `\`${classDatabase(database, classCode)}\`.${table}`;
const months = Array.from({ length: 12 }, (_, i) => `amtthismth${i + 1}`);

const CLASS_TABLES = {
  py_stdrate: 'type VARCHAR(10) NOT NULL PRIMARY KEY, ord INT, mth INT, pmth INT, sun DECIMAL(19,2)',
  py_payhistory: `his_empno VARCHAR(30) NOT NULL, his_year INT NOT NULL, his_type VARCHAR(6), ${months.map((m) => `${m} DECIMAL(19,4) NOT NULL DEFAULT 0`).join(', ')}, KEY k (his_year)`,
  py_masterpayded: 'his_empno VARCHAR(30) NOT NULL, his_type VARCHAR(6), amtthismth DECIMAL(19,4), totpaidtodate DECIMAL(19,4), KEY k (his_empno)',
  py_mastercum: 'his_empno VARCHAR(30) NOT NULL, his_type INT NOT NULL, his_netmth DECIMAL(19,4), PRIMARY KEY (his_empno, his_type)',
  py_ipis_payhistory: 'numb VARCHAR(30) NOT NULL, period VARCHAR(6) NOT NULL, Type VARCHAR(6), bpm DECIMAL(19,4), KEY k (period)',
};
const make = (conn, where, table, columns) => conn.query(`CREATE TABLE ${where} (${columns}) ENGINE=InnoDB DEFAULT CHARSET=latin1 COMMENT='${table}'`);

async function makeClasses(conn, database, { apart = true } = {}) {
  await make(conn, at(database, '1', 'py_elementtype'), 'codes', 'PaymentType VARCHAR(6) NOT NULL PRIMARY KEY, elmDesc VARCHAR(60), ipis VARCHAR(3)');
  await conn.query(`INSERT INTO ${at(database, '1', 'py_elementtype')} VALUES ?`, [CODES]);
  await make(conn, at(database, '1', 'sync_publications'), 'published', `database_name VARCHAR(30) NOT NULL, period VARCHAR(6) NOT NULL, status VARCHAR(20), staff_count INT, total_net DECIMAL(19,4), package_id VARCHAR(40),
    run_id INT, published_at DATETIME, PRIMARY KEY (database_name, period)`);
  for (const code of Object.keys(PACKAGES)) {
    if (code !== '1' && !apart) continue;
    if (code !== '1') await conn.query(`DROP DATABASE IF EXISTS \`${classDatabase(database, code)}\``);
    if (code !== '1') await conn.query(`CREATE DATABASE \`${classDatabase(database, code)}\` CHARACTER SET latin1`);
    for (const [table, columns] of Object.entries(CLASS_TABLES)) await make(conn, at(database, code, table), table, columns);
    await bt05(conn, database, code, { year: 2026, month: 12, previous: 11, stage: 999 });
  }
}

async function dropAll(conn, database) {
  if (!/_payroll_made_up$/.test(database)) throw new Error('A made-up payroll database has a name ending in _payroll_made_up.');
  for (const code of Object.keys(PACKAGES)) await conn.query(`DROP DATABASE IF EXISTS \`${classDatabase(database, code)}\``);
}

async function bt05(conn, database, classCode, { year, month, previous, stage = 999 }) {
  await conn.query(`REPLACE INTO ${at(database, classCode, 'py_stdrate')} (type, ord, mth, pmth, sun) VALUES ('BT05', ?, ?, ?, ?)`, [year, month, previous, stage]);
}

async function publish(conn, database, { classCode, period, status = 'published', packageId = `PKG-${period}-${classCode}`, runId = 1, staff = null, net = null, publishedAt = '2026-12-21 09:00:00' }) {
  await conn.query(`REPLACE INTO ${at(database, '1', 'sync_publications')} (database_name, period, status, staff_count, total_net, package_id, run_id, published_at) VALUES (?)`, [[PACKAGES[classCode], period, status, staff, net, packageId, runId, publishedAt]]);
}

async function put(conn, table, columns, rows) {
  for (let i = 0; i < rows.length; i += 5000) await conn.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ?`, [rows.slice(i, i + 5000)]);
}

async function history(conn, database, classCode, period, rows) {
  const month = Number.parseInt(period.slice(4), 10);
  await put(conn, at(database, classCode, 'py_payhistory'), ['his_empno', 'his_year', 'his_type', `amtthismth${month}`], rows.map((r) => [r.number, period.slice(0, 4), r.code, r.amount]));
}

/** The lines of the month being worked on; `paid`: the numbers with a pay row this month (everybody in the lines without it), each with its net pay. */
async function working(conn, database, classCode, period, rows, paid = null) {
  await put(conn, at(database, classCode, 'py_masterpayded'), ['his_empno', 'his_type', 'amtthismth'], rows.map((r) => [r.number, r.code, r.amount]));
  const people = paid || [...new Set(rows.map((r) => r.number))].map((number) => ({ number, net: '1000.00' }));
  await put(conn, at(database, classCode, 'py_mastercum'), ['his_empno', 'his_type', 'his_netmth'], people.map((p) => [p.number, Number.parseInt(period.slice(4), 10), p.net]));
}

async function ippis(conn, database, classCode, period, rows) {
  await put(conn, at(database, classCode, 'py_ipis_payhistory'), ['numb', 'period', 'Type', 'bpm'], rows.map((r) => [r.number, period, r.code, r.amount]));
}

async function empty(conn, database, classCode, period) {
  const month = Number.parseInt(period.slice(4), 10);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_payhistory')} WHERE his_year = ? AND amtthismth${month} <> 0`, [period.slice(0, 4)]);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_ipis_payhistory')} WHERE period = ?`, [period]);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_masterpayded')}`);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_mastercum')}`);
}

module.exports = { CODES, classDatabase, makeClasses, dropAll, bt05, publish, history, working, ippis, empty };
