#!/usr/bin/env node
'use strict';

/*
 * npm run ledger:check: works every balance out again from the journal, per fund, and names every difference
 * (src/modules/ledger/ledger.check.js). It repairs nothing. Exits 1 when there is a difference.
 */
const db = require('../src/db');
const { check } = require('../src/modules/ledger/ledger.check');

check()
  .then(async ({ entries, lines, balances, problems }) => {
    problems.forEach((p) => console.error(p));
    console.log(`ledger:check: ${entries} entries, ${lines} lines, ${balances} balances: ${problems.length ? `${problems.length} difference(s)` : 'no differences'}`);
    await db.close();
    process.exitCode = problems.length ? 1 : 0;
  })
  .catch(async (err) => {
    console.error(`ledger:check could not run: ${err.message}`);
    await db.close().catch(() => {});
    process.exitCode = 1;
  });
