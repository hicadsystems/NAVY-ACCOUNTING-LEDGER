#!/usr/bin/env node
'use strict';

/*
 * Bringing in the old books (docs/runbooks/old-records.md). Three commands, each safe to run again:
 *
 *   npm run import:read -- --folder <folder>                     the restored old database into the folder
 *   npm run import:try  -- --folder <folder> --as <user name>    the whole load, taken back
 *   npm run import:load -- --folder <folder> --as <user name>    the same, kept
 *
 * With payroll's history in the folder, try and load also take
 *
 *   --begins dd/mm/yyyy          the first day of the new books
 *   --unnamed ABC=3010-0009      for each fund, the account for the one sum of the numbers that are no member's; commas between funds
 *   --lost 07/2024,10/2024       months IPPIS's file is gone of: a loan deducted before and after one counts as deducted in it too
 *
 * The screen shows counts and nothing of a person. Exits 1 when something has to be looked at before going on.
 */
const db = require('../../src/db');
const folders = require('./folder');
const fundFile = require('./fund-file');
const load = require('./load');
const oldBooks = require('./old.repo');
const store = require('./store');
const { Refusal, codeOf } = require('./refusal');

const say = (line) => console.log(line);
const option = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? '' : String(process.argv[i + 1] || ''); };

function oldSettings() {
  const e = process.env;
  const missing = ['OLD_DB_HOST', 'OLD_DB_NAME', 'OLD_DB_USER', 'OLD_DB_PASSWORD'].filter((k) => !e[k]);
  if (missing.length) throw new Refusal(`Say where the old database stands: ${missing.join(', ')} in .env (docs/runbooks/old-records.md).`);
  return { host: e.OLD_DB_HOST, port: Number.parseInt(e.OLD_DB_PORT || '1433', 10), database: e.OLD_DB_NAME, user: e.OLD_DB_USER, password: e.OLD_DB_PASSWORD };
}

async function read() {
  const folder = folders.open(option('folder'), { make: true });
  const pool = await oldBooks.connect(oldSettings());
  let all;
  try {
    await oldBooks.assertReadOnly(pool);
    all = await oldBooks.readAll(pool);
  } finally {
    await pool.close();
  }
  store.write(folder, all);
  Object.entries(all.tables).forEach(([name, rows]) => say(`${name.padEnd(24)}${String(rows.length).padStart(8)}`));
  const funds = await fundFile.write(folder, all);
  say(`\nThe fund file is ${fundFile.FILE}, in the folder: ${funds.filled} of ${funds.mains} main accounts have a fund. Fill in the others, then run npm run import:try.`);
  return true;
}
async function bringIn(keep) {
  const r = await load.run({ folder: folders.open(option('folder')), username: option('as'), keep, say, begins: option('begins'), unnamed: option('unnamed'), lost: option('lost') });
  return !r.stops && !r.failed;
}

const COMMANDS = { read, try: () => bringIn(false), load: () => bringIn(true) };
const work = COMMANDS[process.argv[2]];
Promise.resolve()
  .then(() => { if (!work) throw new Refusal('Use npm run import:read, import:try or import:load.'); return work(); })
  .then((good) => { process.exitCode = good ? 0 : 1; })
  .catch((err) => {
    // an error's own words can quote what was being read, so only its code is shown
    console.error(err instanceof Refusal ? err.message : `It could not be done (${codeOf(err)}). Nothing was kept.`);
    process.exitCode = 1;
  })
  .finally(() => db.close().catch(() => {}));
