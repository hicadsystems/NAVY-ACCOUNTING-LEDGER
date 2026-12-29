#!/usr/bin/env node
'use strict';

/*
 * npm run investments:check: sets the Investment Register beside the ledger's investment accounts, per fund and account,
 * and names every difference (src/modules/investments/investments.service.js, check). It repairs nothing. Exits 1 when
 * there is a difference.
 */
const db = require('../src/db');
const { check } = require('../src/modules/investments/investments.service');

db.query('SELECT id FROM funds')
  .then((funds) => (funds.length ? check(funds.map((f) => f.id)) : { compared: [], differences: [] }))
  .then(async ({ compared, differences }) => {
    differences.forEach((d) => console.error(d.says));
    compared.forEach((c) => console.log(`${c.fund}, ${c.code} ${c.name}: register ${c.register}, ledger ${c.ledger}`));
    console.log(`investments:check: ${compared.length} account(s): ${differences.length ? `${differences.length} difference(s)` : 'no differences'}`);
    await db.close();
    process.exitCode = differences.length ? 1 : 0;
  })
  .catch(async (err) => {
    console.error(`investments:check could not run: ${err.message}`);
    await db.close().catch(() => {});
    process.exitCode = 1;
  });
