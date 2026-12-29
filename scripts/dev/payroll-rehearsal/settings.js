'use strict';

/*
 * The settings of the payroll rehearsal (index.js). Everything is on this machine and has a default:
 *
 *   REHEARSAL_PAYROLL     the folder of the payroll app (a clone of NAVY-PAYROLL with its packages installed)
 *   REHEARSAL_EXPORTER    the folder of its exporter (a clone of navy-payslip-sync with its packages installed)
 *   REHEARSAL_DIR         where keys, packages and logs are put: outside every repository
 *   REHEARSAL_OFFICE      host:port of the MySQL server the office payroll is on, where the month is worked
 *   REHEARSAL_ONLINE      host:port of the MySQL server the online payroll is on, which receives the packages
 *   REHEARSAL_DB_USER, REHEARSAL_DB_PASSWORD    a login of both servers that may make databases (root, no password)
 *
 * The office and the online payroll have databases of the same names, so they need a MySQL server each.
 */
const os = require('os');
const path = require('path');

const env = process.env;
const HOME = path.join(__dirname, '..', '..', '..', '..');
const LOCAL = /^(localhost|127(\.\d{1,3}){3})$/;

function server(text, fallback) {
  const [host, port] = String(text || fallback).split(':');
  if (!LOCAL.test(host)) throw new Error('The rehearsal is for MySQL servers on this machine only.');
  return { host, port: Number.parseInt(port || '3306', 10) };
}

// the payroll classes: code, name, database here, and the key a package names it by
const CLASSES = [
  { code: '1', name: 'OFFICERS', database: 'hicaddata', key: 'officers' },
  { code: '2', name: 'W_OFFICERS', database: 'hicaddata1', key: 'wofficers' },
  { code: '3', name: 'RATE A', database: 'hicaddata2', key: 'ratings' },
  { code: '4', name: 'RATE B', database: 'hicaddata3', key: 'ratingsA' },
  { code: '5', name: 'RATE C', database: 'hicaddata4', key: 'ratingsB' },
  { code: '6', name: 'TRAINEE', database: 'hicaddata5', key: 'juniorTrainee' },
];

module.exports = {
  CLASSES,
  CENTRAL: 'hicaddata',
  STRUCTURE: path.join(__dirname, '..', '..', '..', 'docs', 'legacy', 'payroll-structure', 'hicaddata.sql'),
  payroll: path.resolve(env.REHEARSAL_PAYROLL || path.join(HOME, 'hicadsystems', 'navy-payroll')),
  exporter: path.resolve(env.REHEARSAL_EXPORTER || path.join(HOME, 'navy-payslip-sync')),
  dir: path.resolve(env.REHEARSAL_DIR || path.join(os.tmpdir(), 'payroll-rehearsal')),
  login: { user: env.REHEARSAL_DB_USER || 'root', password: env.REHEARSAL_DB_PASSWORD || '' },
  sites: {
    office: { ...server(env.REHEARSAL_OFFICE, '127.0.0.1:3307'), web: 5601 },
    online: { ...server(env.REHEARSAL_ONLINE, '127.0.0.1:3306'), web: 5602 },
  },
  START: { year: 2026, month: 11 },
};
