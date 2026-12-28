'use strict';

/*
 * The daily jobs. The host may stop the app's process at any time, so nothing scheduled runs on a timer here: the
 * host's cron runs `npm run cron:daily` (scripts/cron/daily.js) once a day, which loads every job and runs the
 * ones not yet done today. A module adds its job in src/modules/<module>/<module>.jobs.js:
 *
 *   const jobs = require('../../shared/jobs');
 *   jobs.register('loans.reminders', async ({ today, tx, actor }) => {
 *     // write with tx, audit as actor; return a short note for the log
 *     return { note: '3 reminders due', afterCommit: () => sendTheMail() };
 *   });
 *
 *   register(name, run)   name: <module>.<job>. run({ today, tx, actor }) does the work inside its own database
 *                         transaction (tx) as the SYSTEM actor. It returns a note (a string), or
 *                         { note, afterCommit }: afterCommit runs only once the transaction has committed, which is
 *                         the only place a job sends e-mail. Its failure is noted and never undoes or repeats the job
 *   runDue({ today })     runs every registered job once for `today` (YYYY-MM-DD) → [{ name, status, note }]
 *   loadAll()             registers every module's <module>.jobs.js
 *
 * A job_runs row per job and day makes a second run the same day do nothing: the row is claimed before the job
 * starts, marked done when it ends, and marked failed (so the next run tries again) when it throws. A job's note
 * never holds a secret, a password or a code.
 */
const fs = require('fs');
const path = require('path');
const db = require('../../db');
const repo = require('./jobs.repo');

const JOBS = new Map();
const NAME = /^[a-z0-9-]+\.[a-z0-9.-]+$/;
const SYSTEM_ACTOR = Object.freeze({ userId: null, username: 'SYSTEM', ip: null, userAgent: 'cron' });

function register(name, run) {
  if (!NAME.test(name)) throw new Error(`Job name "${name}" must be <module>.<job>.`);
  if (typeof run !== 'function') throw new Error(`Job ${name} needs a run function.`);
  if (JOBS.has(name)) throw new Error(`Job ${name} is registered twice.`);
  JOBS.set(name, run);
}

function list() {
  return [...JOBS.keys()];
}

let loaded = false;
function loadAll() {
  if (loaded) return list();
  loaded = true;
  const modulesDir = path.join(__dirname, '..', '..', 'modules');
  for (const entry of fs.readdirSync(modulesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(modulesDir, entry.name, `${entry.name}.jobs.js`);
    // eslint-disable-next-line global-require, import/no-dynamic-require
    if (fs.existsSync(file)) require(file);
  }
  return list();
}

const text = (v) => String(v || '').slice(0, 255);

async function runOne(name, run, today) {
  const claimed = await repo.claim(name, today);
  if (!claimed) return { name, status: 'skipped', note: 'already run today' };
  let result;
  try {
    result = await db.transaction((tx) => run({ today, tx, actor: SYSTEM_ACTOR }));
  } catch (err) {
    // the message only: a database error's statement may carry values
    const reason = (err && err.message) || String(err);
    await repo.finish(name, today, 'failed', text(reason));
    return { name, status: 'failed', note: reason };
  }
  // the work is committed: the job is done for the day whatever happens to what follows it
  const { note, afterCommit } = typeof result === 'object' && result ? result : { note: result };
  let shown = note ? String(note) : '';
  if (afterCommit) {
    try {
      await afterCommit();
    } catch (err) {
      shown = `${shown ? `${shown}; ` : ''}after the commit: ${(err && err.message) || err}`;
    }
  }
  await repo.finish(name, today, 'done', shown ? text(shown) : null);
  return { name, status: 'done', note: shown };
}

async function runDue({ today }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today))) throw new Error('runDue needs today as YYYY-MM-DD.');
  const results = [];
  for (const [name, run] of JOBS) results.push(await runOne(name, run, today));
  return results;
}

module.exports = { register, list, loadAll, runDue, SYSTEM_ACTOR };
