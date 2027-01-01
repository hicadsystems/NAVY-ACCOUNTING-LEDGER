#!/usr/bin/env node
'use strict';

/*
 * npm run claims:check: every claim paid here against its documents, and every loan settled out of a claim against the loans module
 * (src/modules/claims/claims.check.js). It repairs nothing. Exits 1 when there is a difference.
 */
const db = require('../src/db');
const { check } = require('../src/modules/claims/claims.check');

check()
  .then(async ({ claims, differences }) => {
    differences.forEach((d) => console.error(d.says));
    console.log(`claims:check: ${claims} claim(s) paid or reversed: ${differences.length ? `${differences.length} difference(s)` : 'no differences'}`);
    await db.close();
    process.exitCode = differences.length ? 1 : 0;
  })
  .catch(async (err) => {
    console.error(`claims:check could not run: ${err.message}`);
    await db.close().catch(() => {});
    process.exitCode = 1;
  });
