'use strict';

/*
 * The statements that make the read-only login, for whoever keeps payroll's server to run (docs/runbooks/payroll-login.md).
 * SELECT on the listed columns by name, one statement a column: a column that payroll does not have fails alone and
 * the others are given. Nothing here connects to anything.
 */
const { TABLES } = require('./payroll.columns');

const SAFE = /^[A-Za-z0-9_$-]+$/;
const HOST = /^[A-Za-z0-9.%:_-]+$/;

/**
 * [{ database, table, column, sql }] for the login user@host. `database` is payroll's central one, which is class 1's
 * database as well; `classes` the other class databases (py_payrollclass.db_name says which, on payroll's server).
 */
function grants({ database, classes = [], user, host }) {
  for (const d of [database, ...classes]) if (!SAFE.test(d || '')) throw new Error('Give the names of payroll’s databases: letters, digits, _ and - only.');
  if (!SAFE.test(user || '')) throw new Error('Give a user name of letters, digits, _ and - only.');
  if (!HOST.test(host || '')) throw new Error('Give the address the ledger connects from, for example localhost.');
  return [...new Set([database, ...classes])].flatMap((d, i) => Object.values(TABLES).filter((t) => i === 0 || t.of).flatMap((t) => Object.values(t.columns).map(([column]) => ({
    database: d, table: t.table, column, sql: `GRANT SELECT (\`${column}\`) ON \`${d}\`.\`${t.table}\` TO '${user}'@'${host}';`,
  }))));
}

module.exports = { grants };
