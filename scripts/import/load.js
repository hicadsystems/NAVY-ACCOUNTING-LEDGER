'use strict';

/*
 * The load of the old books, tried or kept. It reads the folder (read.js filled it) and never the old database.
 *
 *   run({ folder, username, keep, say, begins, unnamed, lost })     say: a line for the screen: counts and nothing else
 *                                                             begins, unnamed, lost: for payroll's history, as the person wrote them (history/take.js)
 *
 * The whole load is done once in one transaction that is always taken back. When it finds something that somebody entered
 * differently here, nothing more happens. To keep it, each step is then done again in a transaction of its own: one that fails
 * leaves nothing, and those before it stay. Every later part of the old books is one more step in STEPS. Payroll's history is read once,
 * before the first transaction.
 *
 * Answers { kept, stops, failed }.
 */
const db = require('../../src/db');
const audit = require('../../src/shared/audit');
const clock = require('../../src/shared/clock');
const { alone } = require('../../src/shared/alone');
const { BROUGHT } = require('../../src/shared/old-records');
const users = require('../../src/modules/users/users.repo');
const found = require('./found');
const fundFile = require('./fund-file');
const historyFiles = require('./history/take');
const settled = require('./history/settled');
const store = require('./store');
const { Refusal, codeOf } = require('./refusal');

const STEPS = [require('./steps/lists'), require('./steps/chart'), require('./steps/loans'), require('./steps/school'), require('./steps/students'), require('./steps/claims'), require('./steps/claims-paid'), require('./steps/opening')];
const BEHIND = 'Left Behind';
const TITLES = [...STEPS.map((s) => s.title), BEHIND];
const PROBLEM = 'problem.txt';
const TAKE_BACK = Symbol('take back');
const NOTHING_KEPT = 'Nothing was kept';

async function actorOf(username) {
  const user = username ? await users.findByUsername(username) : null;
  if (!user || !user.is_active) throw new Refusal('Say who runs it: --as and the user name of an active account in the ledger. What they enter, another person approves.');
  return { userId: user.id, username: user.username, ip: null, userAgent: 'load of the old books', origin: BROUGHT };
}

const within = (tx, ctx) => Object.assign(ctx, { tx, conn: tx.connection });

async function tryAll(ctx) {
  const all = found.open();
  let step = null;
  try {
    await db.transaction(async (tx) => {
      within(tx, ctx);
      for (step of STEPS) await step.run(ctx, all.at(step.title)); // eslint-disable-line no-restricted-syntax
      throw TAKE_BACK;
    });
  } catch (err) {
    if (err !== TAKE_BACK) return { all, failed: { step, err } };
  }
  return { all, failed: null };
}

async function keepEach(ctx, all, say) {
  for (const step of STEPS) {
    try {
      const part = await db.transaction(async (tx) => {
        const own = found.open();
        await step.run(within(tx, ctx), own.at(step.title));
        // somebody worked in the ledger between the try and this
        if (own.count('stops')) throw Object.assign(new Error('Something different was entered meanwhile.'), { code: 'ENTERED_MEANWHILE', own });
        if (own.count('added')) await audit.record(tx, { ...ctx.actor, origin: null }, { action: 'INSERT', table: 'old_records', recordId: step.title, changes: [{ field: 'brought in', from: null, to: own.count('added') }, { field: 'refused', from: null, to: own.count('refused') }] });
        return own;
      }, { attempts: 3 });
      all.rows.push(...part.rows);
      say(`${step.title}: kept, ${part.count('added')} added`);
    } catch (err) {
      if (err.own) all.rows.push(...err.own.rows);
      return { step, err };
    }
  }
  return null;
}

async function load({ folder, username, keep, say, begins = '', unnamed = '', lost = '' }) {
  const actor = await actorOf(username);
  const { old, stays, readOn } = store.read(folder);
  const funds = folder.has(fundFile.FILE) ? await fundFile.read(folder) : new Map();
  const history = await historyFiles.take(folder, { begins, unnamed, lost, say });
  // `heads`: what a step adds to the head of the list; `sheets`: its own sheets there; `counts`: its lines on the screen
  const ctx = { old, funds, actor, history, settled: history && !history.waits ? await settled.read(folder) : new Map(), heads: new Map(), sheets: new Map(), counts: new Map() };
  const given = new Map();
  [...funds.values()].filter(Boolean).forEach((f) => given.set(f, (given.get(f) || 0) + 1));

  folder.drop(PROBLEM);
  let { all, failed } = await tryAll(ctx);
  const stops = all.count('stops');
  const keeping = keep && !failed && !stops;
  if (keeping) {
    all = found.open();
    failed = await keepEach(ctx, all, say);
  }
  const behind = all.at(BEHIND);
  stays.forEach((s) => behind.out(s.name, '', '', `${s.count} in the old books. ${s.why}.`));

  const list = `${keep ? 'load' : 'try'}-${clock.today()}.xlsx`;
  const how = keeping ? (failed ? `Kept up to the step before ${failed.step.title}, which failed` : 'Kept') : NOTHING_KEPT;
  folder.write(list, await all.book({
    title: keep ? 'The Load of the Old Books' : 'A Try of the Load of the Old Books', by: username, steps: TITLES,
    about: [['What was done', how], ['The old books were read on', readOn], ['Funds in the fund file', [...given].map(([f, n]) => `${f}: ${n} main account${n === 1 ? '' : 's'}`).join(', ') || 'None is written'], ...[...ctx.heads.values()].flat()], sheets: [...ctx.sheets.values()].flat(),
  }));
  if (ctx.toSettle) await settled.write(folder, ctx.toSettle, username);
  say('');
  all.lines(TITLES).forEach(say);
  const counts = [...ctx.counts.values()].flat();
  if (counts.length) ['', ...counts].forEach(say);
  say('');
  if (failed) {
    folder.write(PROBLEM, `${failed.step.title}\n\n${failed.err.stack || failed.err}\n`);
    say(`The step ${failed.step.title} failed (${codeOf(failed.err)}), and nothing of it was kept. What it says is in ${PROBLEM}, in the folder.`);
  }
  if (stops) say(`${stops} thing(s) were entered differently in the ledger, so nothing is kept until they agree. They are first in the list.`);
  say(`${how}. The list, with every row and its reason: ${list}, in the folder.`);
  return { kept: keeping, stops, failed: !!failed };
}

const run = (o) => alone('old books', () => load(o), { busy: () => { throw new Refusal('The old books are being loaded already. Wait until that is done.'); } });

module.exports = { run, STEPS };
