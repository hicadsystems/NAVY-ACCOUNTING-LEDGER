'use strict';

/*
 * Payroll again, against what was taken in: every month that stands, or one of them.
 *
 *   compareAll(actor)            { months, changed, withdrawn, unknown, notes }     the daily job and the button
 *   compareOne(id, actor)        the same for one month
 *
 * A month payroll changed or withdrew gets a mark and the list of the lines that differ. Nothing is reversed by itself: a
 * person asks for that and another approves it (payroll.approve.js, the owner's answer P5). A month published again with the
 * same lines, or with others only in codes that are not for the ledger, is no change. When payroll cannot be asked, the mark
 * stays as it was and the page says so.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const { conflict, notFound } = require('../../shared/errors');
const { keyOf } = require('../../shared/service-number');
const { toId } = require('../../shared/request');
const { total } = require('../payroll-source/payroll.rules');
const payroll = require('../payroll-source/payroll.months');
const lock = require('../../shared/alone');
const repo = require('./payroll.repo');
const matching = require('./payroll.match.repo');
const { asked } = require('./payroll.take');
const { NOT_THERE, labelOf } = require('./payroll.months');

/** The lines that differ: rows for payroll_differences. Spellings of one number are one, and so are lines of one code. */
async function differ(m, now, conn) {
  await repo.saveCodes([...new Set(now.map((l) => l.code))].map((code) => ({ code, name: '' })), conn);
  const ids = await repo.codeIds([...new Set(now.map((l) => l.code))], conn);
  const none = await matching.notOurs(m, conn);
  const rows = new Map();
  const at = (number, key, codeId) => {
    const k = `${key}|${codeId}`;
    if (!rows.has(k)) rows.set(k, { number, key, codeId, was: [], now: [], ours: !none.has(codeId) });
    return rows.get(k);
  };
  for (const l of await repo.taken(m.id, conn)) Object.assign(at(l.payroll_number, l.number_key, l.code_id), { was: [l.amount], ours: l.ours === 1 });
  for (const l of now) at(l.number, keyOf(l.number), ids.get(l.code)).now.push(l.amount);
  const sum = (list) => (list.length ? total(list) : null);
  return [...rows.values()].map((r) => ({ ...r, was: sum(r.was), now: sum(r.now) })).filter((r) => r.was !== r.now)
    .map((r) => [r.number, r.key, r.codeId, r.was, r.now, r.ours ? 1 : 0]);
}

/** Keeps what was found of one month: { state, reason }, where state 'unknown' leaves its mark alone. */
async function keep(found, actor) {
  const { id } = found;
  let { state } = found;
  let { reason } = found;
  let read = null;
  if (state === 'other') {
    try {
      read = await payroll.take({ classCode: found.classCode, source: found.source, period: found.period });
    } catch (err) {
      if (!(err instanceof payroll.PayrollFault)) throw err;
      state = 'unknown';
      reason = err.message;
    }
  }
  return db.transaction(async (tx) => {
    const m = await repo.lock(id, tx.connection);
    if (!m || m.status === 'reversed') return { state: 'gone', reason: '' };
    if (state === 'unknown') {
      await tx.query('UPDATE payroll_months SET compare_problem = ? WHERE id = ?', [reason.slice(0, 255), id]);
      return { state, reason };
    }
    if (state !== 'withdrawn') {
      const rows = read ? await differ(m, read.lines, tx.connection) : [];
      await repo.saveDifferences(id, rows, tx.connection);
      state = rows.some((r) => r[5] === 1) ? 'changed' : 'same';
    }
    const moved = m.payroll_state !== state;
    await tx.query(`UPDATE payroll_months SET payroll_state = ?, payroll_state_at = IF(?, NOW(), payroll_state_at), compared_at = NOW(), compare_problem = NULL, version = version + ? WHERE id = ?`, [state, moved ? 1 : 0, moved ? 1 : 0, id]);
    if (moved) await audit.record(tx, actor, { action: 'UPDATE', table: 'payroll_months', recordId: labelOf(m), changes: [{ field: 'payroll now', from: m.payroll_state, to: state }] });
    return { state, reason: '' };
  }, { attempts: 5 });
}

async function compare(months, actor) {
  return lock.alone('payroll compare', async () => {
    const found = await asked(() => payroll.compare(months.map((m) => ({ id: m.id, classCode: m.class_code, source: m.source, period: m.period, mark: m.mark }))));
    const out = { months: 0, changed: 0, withdrawn: 0, unknown: 0, reasons: [] };
    for (const f of found) {
      const r = await keep(f, actor);
      if (r.state === 'gone') continue;
      out.months += 1;
      if (out[r.state] !== undefined) out[r.state] += 1;
      if (r.reason) out.reasons.push(r.reason);
    }
    return out;
  }, { busy: () => { throw conflict('The months are being compared with payroll now. Load the page again in a moment.', 'COMPARING'); } });
}

const compareAll = async (actor) => {
  const months = await repo.standingMonths();
  return months.length ? compare(months, actor) : { months: 0, changed: 0, withdrawn: 0, unknown: 0, reasons: [] };
};

async function compareOne(rawId, actor) {
  const id = toId(rawId);
  const months = id ? await repo.standingMonths(id) : [];
  if (!months.length) throw id && await repo.month(id) ? conflict('This month is reversed.', 'STATUS_CHANGED') : notFound(NOT_THERE);
  return compare(months, actor);
}

module.exports = { compareAll, compareOne };
