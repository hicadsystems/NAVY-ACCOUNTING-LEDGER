#!/usr/bin/env node
'use strict';

/*
 * npm run payroll:rehearsal -- setup | run | drop
 *
 *   setup   makes the office payroll and the online payroll: six databases each, from the structure file, with made-up lists and people
 *   run     setup, then two months worked by payroll's own app and published to the online one, the ledger joined to it, and what
 *           goes wrong in life; every check is printed, and one that does not hold fails the command
 *   drop    takes the databases, the logins and the folder of keys and packages away again
 *
 * It needs the payroll app, its exporter and two MySQL servers on this machine (settings.js). Nothing of a real payroll is used.
 */
const fs = require('fs');
const { sites, dir } = require('./settings');
const databases = require('./databases');
const lists = require('./lists');
const people = require('./people');
const access = require('./access');
const app = require('./app');

async function setup(names = ['office', 'online']) {
  const hash = await app.passwordHash();
  await Promise.all(names.map(async (name) => {
    const site = sites[name];
    await databases.create(site);
    const conn = await databases.connect(site);
    try {
      await lists.fill(conn);
      await people.fill(conn, { hash });
      await access.fill(conn);
    } finally { await conn.end(); }
    app.forgetSessions(name);
  }));
  require('./publish').forget(); // eslint-disable-line global-require
}

async function drop() {
  await Promise.all(Object.values(sites).map((site) => databases.drop(site)));
  fs.rmSync(dir, { recursive: true, force: true });
}

async function main(what) {
  if (what === 'setup') { await setup(); console.log('payroll:rehearsal: the office and the online payroll are made.'); return; }
  if (what === 'drop') { await drop(); console.log('payroll:rehearsal: taken away.'); return; }
  if (what !== 'run') throw new Error('Say what to do: setup, run or drop.');
  await setup();
  const { failed } = await require('./run').run((label, value) => console.log(label + (value === undefined ? '' : ` ${JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ')}`))); // eslint-disable-line global-require
  console.log(failed.length ? `payroll:rehearsal: ${failed.length} check(s) did not hold.` : 'payroll:rehearsal: every check held.');
  if (failed.length) process.exitCode = 1;
}

module.exports = { setup, drop };
if (require.main === module) main(process.argv[2]).catch((err) => { console.error(`payroll:rehearsal: ${err.message}`); process.exitCode = 1; }).finally(() => process.exit());
