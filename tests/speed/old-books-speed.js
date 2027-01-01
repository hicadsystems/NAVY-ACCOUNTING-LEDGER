#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:import: 15,000 made-up students of the old books beside 30,000 members, tried, loaded and loaded again.
 * Each over five minutes fails the run. A database of its own, dropped at the end.
 */
const h = require('../db/harness').open('ispeed');
const made = require('../fixtures/old-books');
const F = require('../fixtures/old-books-folder');
const load = require('../../scripts/import/load');

const { db } = h;
const LIMIT_MS = 5 * 60 * 1000;

async function main() {
  const folder = F.empty();
  let slow = 0;
  try {
    await h.create();
    await h.world();
    await F.seed(db);
    for (let at = 0; at < 30000; at += 5000) {
      await db.query('INSERT INTO members (service_number, number_key, full_name, surname, other_names) VALUES ?', [Array.from({ length: 5000 }, (_, n) => [`SP/${100000 + at + n}`, `SP${100000 + at + n}`, `Family${at + n} Given`, `Family${at + n}`, 'Given'])]);
    }
    const books = made.books();
    made.students(books.tables, 15000);
    await F.put(folder, books, { 1300: 'ALP', 1410: 'ALP', 1420: 'ALP', 1510: 'ALP', 1530: 'BET', 3200: 'ALP' });
    for (const [label, keep] of [['tried', false], ['loaded', true], ['loaded again', true]]) {
      const from = process.hrtime.bigint();
      const r = await load.run({ folder, username: 'enter', keep, say: () => {} });
      const ms = Number.parseInt(String((process.hrtime.bigint() - from) / 1000000n), 10);
      const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM school_students');
      if (ms > LIMIT_MS || r.failed || n !== (keep ? 15015 : 0)) slow += 1;
      console.log(`${label.padEnd(14)} ${String(ms).padStart(7)} ms, ${n} students in the ledger`);
    }
  } finally {
    F.remove(folder);
    await h.drop();
  }
  process.exitCode = slow ? 1 : 0;
}
main().catch((err) => { console.error(err); process.exitCode = 1; });
