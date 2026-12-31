'use strict';

/*
 * The months of the made-up payroll (made-up-payroll.js): the class databases, what is published, and the lines of each
 * month, in payroll's own tables (payroll-structure.js). Every function takes a connection that may write there and the name
 * of the central database.
 *
 *   makeClasses(conn, database, { apart })   the class tables: in the central database for class 1, and in a database of its own for
 *                                         each of the others when `apart`
 *   publish(conn, database, { classCode, period, status, packageId, runId, staff, net, publishedAt })
 *   bt05(conn, database, classCode, { year, month, previous, stage })     the month a class is working on
 *   history / working / ippis(conn, database, classCode, period, [{ number, code, amount }])     the lines, put in
 *   says(conn, database, classCode, { code: 'Yes', 'No' or null })     whether a code of the class comes from IPPIS, by the class's own list; undefined takes the code out of it
 *   use(conn, database, classCode, { code: 'Active', 'Inactive' or anything else })     its Status in the class's own list
 *   empty(conn, database, classCode, period)      a month's lines, taken out again
 *   dropAll(conn, database)                all of them
 */
const { createTable } = require('./payroll-structure');
const { PACKAGES } = require('../../src/modules/payroll-source/payroll.rules');

// code, description, and whether it comes from IPPIS, the same in every class until says() changes one; PL510 has neither Yes nor No. All of them are Active until use() changes one
const CODES = [
  ['PR401', 'NAVIP CONTRIBUTION', 'Yes'], ['PR402', 'DEPENDANT FUND CONTR', 'Yes'], ['PR409', 'NAVIP ARREARS', 'No'], ['PR301', 'PENSION', 'Yes'], ['PL501', 'WELFARE LOAN', 'No'], ['PL502', 'CAR REFURBISHING LOAN', 'No'],
  ['PL510', 'SPECIAL LOAN 2026', null], ['PL601', 'HOUSING FUND LOAN', 'Yes'], ['BP101', 'BASIC SALARY', 'Yes'],
];

const classDatabase = (database, classCode) => (classCode === '1' ? database : `${database}_${classCode}`);
const at = (database, classCode, table) => `\`${classDatabase(database, classCode)}\`.${table}`;
const CLASS_TABLES = ['py_elementtype', 'py_stdrate', 'py_payhistory', 'py_masterpayded', 'py_mastercum', 'py_ipis_payhistory'];

async function makeClasses(conn, database, { apart = true } = {}) {
  await conn.query(createTable('sync_publications', at(database, '1', 'sync_publications')));
  for (const code of Object.keys(PACKAGES)) {
    if (code !== '1' && !apart) continue;
    if (code !== '1') await conn.query(`DROP DATABASE IF EXISTS \`${classDatabase(database, code)}\``);
    if (code !== '1') await conn.query(`CREATE DATABASE \`${classDatabase(database, code)}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    for (const table of CLASS_TABLES) await conn.query(createTable(table, at(database, code, table)));
    await conn.query(`INSERT INTO ${at(database, code, 'py_elementtype')} (PaymentType, elmDesc, ipis, bpay, yearend, Status) VALUES ?`, [CODES.map((c) => [...c, 'No', 'No', 'Active'])]);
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

async function says(conn, database, classCode, flags) {
  for (const [code, flag] of Object.entries(flags)) {
    if (flag === undefined) await conn.query(`DELETE FROM ${at(database, classCode, 'py_elementtype')} WHERE PaymentType = ?`, [code]);
    else await conn.query(`INSERT INTO ${at(database, classCode, 'py_elementtype')} (PaymentType, elmDesc, ipis, bpay, yearend, Status) VALUES (?, '', ?, 'No', 'No', 'Active') ON DUPLICATE KEY UPDATE ipis = VALUES(ipis)`, [code, flag]);
  }
}

async function use(conn, database, classCode, statuses) {
  for (const [code, status] of Object.entries(statuses)) await conn.query(`UPDATE ${at(database, classCode, 'py_elementtype')} SET Status = ? WHERE PaymentType = ?`, [status, code]);
}

async function publish(conn, database, { classCode, period, status = 'published', packageId = Number(`${period}${classCode}`), runId = 1, staff = null, net = null, publishedAt = '2026-12-21 09:00:00' }) {
  await conn.query(`REPLACE INTO ${at(database, '1', 'sync_publications')} (database_name, period, status, staff_count, total_net, package_id, run_id, published_at) VALUES (?)`, [[PACKAGES[classCode], period, status, staff, net, packageId, runId, publishedAt]]);
}

/** Payroll has one row for a person and a code: putting it in again gives it the new amount, which is the last column. */
async function put(conn, table, columns, rows) {
  const last = columns[columns.length - 1];
  for (let i = 0; i < rows.length; i += 5000) await conn.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ? ON DUPLICATE KEY UPDATE ${last} = VALUES(${last})`, [rows.slice(i, i + 5000)]);
}

/** The lines of a closed month. Whoever was paid has a PY01 line, their net pay: without any among the rows, everybody in them gets one. */
async function history(conn, database, classCode, period, rows) {
  const all = rows.some((r) => r.code === 'PY01') ? rows : [...rows, ...[...new Set(rows.map((r) => r.number))].map((number) => ({ number, code: 'PY01', amount: '1000.00' }))];
  const month = Number.parseInt(period.slice(4), 10);
  await put(conn, at(database, classCode, 'py_payhistory'), ['his_empno', 'his_year', 'his_type', `amtthismth${month}`], all.map((r) => [r.number, period.slice(0, 4), r.code, r.amount]));
}

/** The lines of the month being worked on; `paid`: the numbers with a pay row this month (everybody in the lines without it), each with its net pay. */
async function working(conn, database, classCode, period, rows, paid = null) {
  await put(conn, at(database, classCode, 'py_masterpayded'), ['his_empno', 'his_type', 'amtthismth'], rows.map((r) => [r.number, r.code, r.amount]));
  const people = paid || [...new Set(rows.map((r) => r.number))].map((number) => ({ number, net: '1000.00' }));
  await put(conn, at(database, classCode, 'py_mastercum'), ['his_empno', 'his_type', 'his_netmth'], people.map((p) => [p.number, Number.parseInt(period.slice(4), 10), p.net]));
}

async function ippis(conn, database, classCode, period, rows) {
  await put(conn, at(database, classCode, 'py_ipis_payhistory'), ['numb', 'period', 'bpc', 'Type', 'bpm'], rows.map((r) => [r.number, period, r.code.slice(0, 5), r.code, r.amount]));
}

async function empty(conn, database, classCode, period) {
  const month = Number.parseInt(period.slice(4), 10);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_payhistory')} WHERE his_year = ? AND amtthismth${month} <> 0`, [period.slice(0, 4)]);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_ipis_payhistory')} WHERE period = ?`, [period]);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_masterpayded')}`);
  await conn.query(`DELETE FROM ${at(database, classCode, 'py_mastercum')}`);
}

module.exports = { CODES, classDatabase, makeClasses, dropAll, bt05, says, use, publish, history, working, ippis, empty };
