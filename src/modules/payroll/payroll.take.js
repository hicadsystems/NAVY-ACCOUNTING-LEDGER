'use strict';

/*
 * What payroll has, and taking a month in.
 *
 *   lookAt(period, actor)                                what stands ready, kept for the Months page
 *   take({ classCode, source, period }, actor)           { id, repeated }: the month's own copy of every line, matched
 *
 * Taking in is all or nothing, one at a time for a class, source and month, and asking twice gives the same month:
 * everything after it uses the copy, never a second reading.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const lock = require('../../shared/alone');
const periods = require('../../shared/period');
const { AppError, conflict, validationError } = require('../../shared/errors');
const { keyOf } = require('../../shared/service-number');
const payroll = require('../payroll-source/payroll.months');
const { SOURCES, total } = require('../payroll-source/payroll.rules');
const repo = require('./payroll.repo');
const { match } = require('./payroll.match.repo');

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
    await repo.saveSeen(period, seen.rows, tx.connection);
  }, { attempts: 5 });
  return { period, ready: seen.rows.filter((r) => r.state === 'ready').length, published: seen.published };
}

/** The class, source and month asked for, or a refusal. */
async function readAsk(body) {
  const source = body && body.source;
  if (!SOURCES[source]) throw validationError('Choose Navy Payroll or IPPIS.', { source: 'Choose one.' });
  let period = null;
  try { period = periods.parse(String((body && body.period) ?? '')).code; } catch (_) { throw validationError('Choose the month from the list.', { period: 'Choose the month.' }); }
  const classCode = String((body && body.classCode) ?? '').trim();
  const c = (await repo.classes()).find((x) => x.code === classCode);
  if (!c) throw validationError('Choose the class from the list. Look at payroll first when it is new.', { classCode: 'Choose the class.' });
  return { source, period, classCode, className: c.name };
}

async function take(body, actor) {
  const ask = await readAsk(body);
  const known = async () => { const m = await repo.live(ask); return m ? { id: m.id, repeated: true } : null; };
  const before = await known();
  if (before) return before;
  const label = `${SOURCES[ask.source]}, ${ask.className}, ${periods.label(ask.period)}`;
  return lock.alone(`payroll ${ask.source} ${ask.classCode} ${ask.period}`, async () => {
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

async function keep(tx, ask, m, label, actor) {
  const conn = tx.connection;
  const codes = [...new Set(m.lines.map((l) => l.code))];
  await repo.saveCodes(codes.map((code) => ({ code, name: '' })), conn);
  const ids = await repo.codeIds(codes, conn);
  const lineTotal = total(m.lines.map((l) => l.amount));
  const id = await repo.insertMonth({
    ...ask, from: m.from, publication: { ...m.publication, staff: /^\d+$/.test(m.publication.staff || '') ? m.publication.staff : null }, mark: m.mark, lineCount: m.lines.length, lineTotal,
    net: m.net === null ? null : total(m.net), staff: m.staff, by: actor.userId,
  }, conn);
  await repo.insertLines(id, m.lines.map((l) => {
    const key = keyOf(l.number);
    return [l.number, key, (m.people.get(key) || '').slice(0, 255) || null, ids.get(l.code), l.amount, l.unpaid ? 1 : 0];
  }), conn);
  await match({ id, source: ask.source, period: ask.period }, conn);
  await audit.record(tx, actor, {
    action: 'INSERT', table: 'payroll_months', recordId: label,
    changes: [{ field: 'status', from: null, to: 'checking' }, { field: 'package', from: null, to: m.publication.packageId }, { field: 'lines', from: null, to: m.lines.length }, { field: 'total', from: null, to: lineTotal }],
  });
  return id;
}

module.exports = { lookAt, take, asked };
