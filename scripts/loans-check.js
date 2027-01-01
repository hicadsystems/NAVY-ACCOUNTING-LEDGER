#!/usr/bin/env node
'use strict';

/*
 * npm run loans:check: sets the loan register, what was refunded included, beside the ledger's loan account of every member, per fund, and names every
 * difference, and whatever in the register does not fit together (src/modules/loans/loans.service.js, check). It repairs
 * nothing. Exits 1 when there is a difference.
 */
const db = require('../src/db');
const { check } = require('../src/modules/loans/loans.service');

db.query('SELECT id FROM funds WHERE loan_main_id IS NOT NULL')
  .then((funds) => (funds.length ? check(funds.map((f) => f.id)) : { accounts: 0, refunds: 0, differences: [] }))
  .then(async ({ accounts, refunds, differences }) => {
    differences.forEach((d) => console.error(d.says));
    console.log(`loans:check: ${accounts} loan account(s), ${refunds} refund(s): ${differences.length ? `${differences.length} difference(s)` : 'no differences'}`);
    await db.close();
    process.exitCode = differences.length ? 1 : 0;
  })
  .catch(async (err) => {
    console.error(`loans:check could not run: ${err.message}`);
    await db.close().catch(() => {});
    process.exitCode = 1;
  });
