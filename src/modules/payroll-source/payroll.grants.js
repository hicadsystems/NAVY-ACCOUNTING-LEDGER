'use strict';

/*
 * The statements that make the read-only login, for whoever keeps payroll's server to run (docs/runbooks/payroll-login.md).
 * SELECT on the listed columns by name, one statement a column: a column that payroll does not have fails alone and
 * the others are given. Nothing here connects to anything.
 */
const { TABLES } = require('./payroll.columns');

const SAFE = /^[A-Za-z0-9_$-]+$/;
const HOST = /^[A-Za-z0-9.%:_-]+$/;

/** [{ table, column, sql }] for the login user@host on `database`. */
function grants({ database, user, host }) {
  if (!SAFE.test(database || '')) throw new Error('Give the name of payroll’s database: letters, digits, _ and - only.');
  if (!SAFE.test(user || '')) throw new Error('Give a user name of letters, digits, _ and - only.');
  if (!HOST.test(host || '')) throw new Error('Give the address the ledger connects from, for example localhost.');
  return Object.values(TABLES).flatMap((t) => Object.values(t.columns).map(([column]) => ({
    table: t.table, column, sql: `GRANT SELECT (\`${column}\`) ON \`${database}\`.\`${t.table}\` TO '${user}'@'${host}';`,
  })));
}

module.exports = { grants };
