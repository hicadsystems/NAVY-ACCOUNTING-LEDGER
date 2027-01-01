#!/usr/bin/env node
'use strict';

/*
 * npm run school:check: sets the school's records beside the ledger, to the kobo: what each school owes, what is left of
 * each claim, what is held for students and of nobody, and every posted term, upload, claim and deduction with its document (src/modules/school/check.service.js).
 * It names every difference and repairs none. Exits 1 when there is one.
 */
const db = require('../src/db');
const { check } = require('../src/modules/school/check.service');

check()
  .then(async (r) => {
    r.differences.forEach((d) => console.error(d.says));
    if (r.set) console.log(`${r.fund}: premiums due ${r.totals.due} of ${r.compared.schools} school(s), claims left ${r.totals.claims} of ${r.compared.students} student(s), money held ${r.totals.held.total} (${r.totals.held.students} of students, ${r.totals.held.nobody} of nobody known)`);
    else console.log('The accounts of the school are not set yet.');
    console.log(`school:check: ${r.differences.length ? `${r.differences.length} difference(s)` : 'no differences'}`);
    await db.close();
    process.exitCode = r.differences.length ? 1 : 0;
  })
  .catch(async (err) => {
    console.error(`school:check could not run: ${err.message}`);
    await db.close().catch(() => {});
    process.exitCode = 1;
  });
