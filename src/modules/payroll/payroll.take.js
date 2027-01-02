'use strict';

/*
 * What payroll has, and taking a month in.
 *
 *   lookAt(period, actor)                      what stands ready, kept for the Months page
 *   take({ classCode, period, withoutIppis }, actor)
 *                                              { id, repeated }: the month's own copy of its lines, one amount of a code for a person, matched
 *   copyOf(read)                               { lineTotal, ippisLines, ippisTotal, rowsFor(ids) }: what was read, as the month keeps it
 *
 * Taking in is all or nothing, one at a time for a class and month, and asking twice gives the same month:
 * everything after it uses the copy, never a second reading. A month posted before 30/12/2026, when Navy Payroll and IPPIS each had its
 * own, is not the class's month: while it stands nothing is taken in beside it.
 *
 * When codes of the ledger come from IPPIS and it has no line for the month at all, NO_IPPIS says so and nothing is taken in, unless the
 * person was told and goes on (withoutIppis).
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const lock = require('../../shared/alone');
const periods = require('../../shared/period');
const { AppError, conflict, validationError } = require('../../shared/errors');
const { keyOf } = require('../../shared/service-number');
const payroll = require('../payroll-source/payroll.months');
const { SOURCES, total } = require('../payroll-source/payroll.rules');
const { comesFrom, ownLines, noIppis, oldMonth } = require('./payroll.choices');
const repo = require('./payroll.repo');
const { match, goesTo } = require('./payroll.match.repo');

const DUPLICATE = 'ER_DUP_ENTRY';

/** Payroll's fault in words for the screen: 409 when the month is not ready, 503 when payroll cannot be read. */
async function asked(work) {
  try {
    return await work();
  } catch (err) {
    if (err instanceof payroll.NotReady) throw conflict(err.message, 'NOT_READY');
    if (err instanceof payroll.PayrollFault) throw new AppError(503, 'PAYROLL_NOT_READ', err.message);
    throw err;
  }
}

async function lookAt(period) {
  const seen = await asked(() => payroll.look(period));
  await db.transaction(async (tx) => {
    await repo.addClasses(seen.classes, tx.connection);
    await repo.saveCodes(seen.codes, tx.connection);
    for (const r of seen.rows) {
      if (!r.flags) continue;
      await repo.saveCodes([...r.flags.keys()].filter((code) => !code.startsWith('PY')).map((code) => ({ code, name: '' })), tx.connection);
      await repo.saveClassCodes(r.classCode, r, tx.connection);
    }
    await repo.saveInUse(seen.codes, tx.connection);
    await repo.meetCodes([...new Set(seen.rows.flatMap((r) => r.met))], tx.connection);
    await repo.saveSeen(period, seen.rows, tx.connection);
  }, { attempts: 5 });
  return { period, ready: seen.rows.filter((r) => r.state === 'ready').length, published: seen.published };
}

/** The class and month asked for, or a refusal. */
async function readAsk(body) {
  let period = null;
  try { period = periods.parse(String((body && body.period) ?? '')).code; } catch (_) { throw validationError('Choose the month from the list.', { period: 'Choose the month.' }); }
  const classCode = String((body && body.classCode) ?? '').trim();
  const c = (await repo.classes()).find((x) => x.code === classCode);
  if (!c) throw validationError('Choose the class from the list. Look at payroll first when it is new.', { classCode: 'Choose the class.' });
  return { period, classCode, className: c.name, withoutIppis: !!(body && body.withoutIppis === true) };
}

async function take(body, actor) {
  const ask = await readAsk(body);
  const known = async () => {
    const m = await repo.live(ask);
    if (m && m.source) throw conflict(oldMonth(`${SOURCES[m.source]}, ${m.class_name}, ${periods.label(m.period)}`), 'POSTED_BEFORE');
    return m ? { id: m.id, repeated: true } : null;
  };
  const before = await known();
  if (before) return before;
  const label = `${ask.className}, ${periods.label(ask.period)}`;
  return lock.alone(`payroll ${ask.classCode} ${ask.period}`, async () => {
    const done = await known();
    if (done) return done;
    const m = await asked(() => payroll.take(ask));
    try {
      return { id: await db.transaction((tx) => keep(tx, ask, m, label, actor), { attempts: 5 }), repeated: false };
    } catch (err) {
      const made = err && err.code === DUPLICATE ? await known() : null;
      if (made) return made;
      throw err;
    }
  }, { busy: () => { throw conflict(`${label} is being taken in now. Load the page again in a moment.`, 'TAKING_IN'); } });
}

/** What was read, as a month keeps it: one amount of a code for a person (payroll.choices.js). `codes` are those of its lines; ids is Map(code -> id). */
function copyOf(m) {
  const lines = ownLines(m.lines, (l) => m.flags.get(l.code));
  const ippis = lines.filter((l) => l.source === 'ippis');
  return {
    codes: [...new Set(lines.map((l) => l.code))], lineCount: lines.length, lineTotal: total(lines.map((l) => l.amount)), ippisLines: ippis.length, ippisTotal: total(ippis.map((l) => l.amount)),
    publication: { ...m.publication, staff: /^\d+$/.test(m.publication.staff || '') ? m.publication.staff : null }, net: m.net === null ? null : total(m.net), staff: m.staff,
    rowsFor: (ids) => lines.map((l) => {
      const key = keyOf(l.number);
      return [l.source, l.number, key, (m.people.get(key) || '').slice(0, 255) || null, ids.get(l.code), l.amount, l.unpaid ? 1 : 0];
    }),
  };
}

/** What payroll said of each code when the month was read: Map(code id -> { byIppis, active }). */
const saidOf = (m, ids) => new Map([...ids].map(([code, codeId]) => [codeId, { byIppis: m.flags.get(code) === true, active: m.active.has(code) ? m.active.get(code) : false }]));

/** Whether a code of the ledger comes from IPPIS in this class and month. */
async function wantsIppis(period, flags, conn) {
  const from = [...flags].filter(([code, says]) => comesFrom(says) === 'ippis' && !code.startsWith('PY')).map(([code]) => code);
  if (!from.length) return false;
  const where = await goesTo(period, conn);
  return [...(await repo.codeIds(from, conn)).values()].some((id) => ['contribution', 'loan'].includes(where.get(id)));
}

async function keep(tx, ask, m, label, actor) {
  const conn = tx.connection;
  const copy = copyOf(m);
  const without = !copy.ippisLines && await wantsIppis(ask.period, m.flags, conn);
  if (without && !ask.withoutIppis) throw conflict(`${noIppis(ask.period)} Some of this class’s pay codes come from IPPIS. Wait for it, or take the month in with the Navy’s own figures for them.`, 'NO_IPPIS');
  await repo.meetCodes(copy.codes, conn);
  const ids = await repo.codeIds(copy.codes, conn);
  const id = await repo.insertMonth({ ...ask, ...copy, from: m.from, mark: m.mark, noIppis: without, by: actor.userId }, conn);
  await repo.insertLines(id, copy.rowsFor(ids), conn);
  await repo.saveMonthCodes(id, saidOf(m, ids), conn);
  await match({ id, period: ask.period }, conn);
  await audit.record(tx, actor, {
    action: 'INSERT', table: 'payroll_months', recordId: label,
    changes: [{ field: 'status', from: null, to: 'checking' }, { field: 'package', from: null, to: m.publication.packageId }, { field: 'lines', from: null, to: copy.lineCount }, { field: 'total', from: null, to: copy.lineTotal },
      { field: 'IPPIS lines', from: null, to: copy.ippisLines }, ...(without ? [{ field: 'taken in without IPPIS', from: null, to: 'yes' }] : [])],
  });
  return id;
}

module.exports = { lookAt, take, asked, copyOf, saidOf };
