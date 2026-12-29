#!/usr/bin/env node
'use strict';

/*
 * npm run payroll:grants -- --database <payroll's central database> [--classes db2,db3,...] [--user navy_ledger_reader] [--host localhost] [--tls]
 *
 * Prints the SQL that makes the ledger's read-only login on payroll's server. It connects to nothing: the server's
 * owner reads it, runs it and gives the ledger's .env the password (docs/runbooks/payroll-login.md).
 */
const { grants } = require('../src/modules/payroll-source/payroll.grants');

const arg = (name, fallback = '') => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : fallback;
};

try {
  const to = { database: arg('database'), classes: arg('classes').split(',').map((d) => d.trim()).filter(Boolean), user: arg('user', 'navy_ledger_reader'), host: arg('host', 'localhost') };
  const list = grants(to);
  console.log(`-- NAVY-ACCOUNTING-LEDGER: a login that reads ${list.length} named columns of ${[to.database, ...to.classes].join(', ')} and can do nothing else.`);
  if (!to.classes.length) console.log('-- The class databases are NOT in it: name them with --classes, as SELECT classcode, db_name FROM py_payrollclass gives them (class 1 is in the central one).');
  console.log('-- Run with:  mysql --force < this-file     (--force: a column payroll does not have gives an error of its own');
  console.log('-- and the rest are still granted. Errors 1054 "Unknown column" and 1146 "doesn\'t exist" are expected.)');
  console.log(`CREATE USER IF NOT EXISTS '${to.user}'@'${to.host}' IDENTIFIED BY '<a long random password>'${process.argv.includes('--tls') ? ' REQUIRE SSL' : ''} WITH MAX_USER_CONNECTIONS 4;`);
  let table = '';
  for (const g of list) {
    if (`${g.database}.${g.table}` !== table) { table = `${g.database}.${g.table}`; console.log(`-- ${table}`); }
    console.log(g.sql);
  }
  console.log(`-- What it ended up with:\nSHOW GRANTS FOR '${to.user}'@'${to.host}';`);
} catch (err) {
  console.error(`payroll:grants: ${err.message}\nUsage: npm run payroll:grants -- --database <name> [--classes <name,name>] [--user <name>] [--host <address>] [--tls]`);
  process.exitCode = 1;
}
