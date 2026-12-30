'use strict';

/*
 * Payroll again, against what was taken in: every month that stands, or one of them.
 *
 *   compareAll(actor)            { months, changed, withdrawn, unknown, notes }     the daily job and the button
 *   compareOne(id, actor)        the same for one month
 *   takeNewLines(id, body, actor)   { id, lines, toPost }     what came later, taken into a month that is posted, for a supplement
 *
 * What is compared is what counts: the lines of the table each code comes from, by the Yes or No kept with the month, against the lines of the
 * table it comes from by payroll's Yes or No now. So an IPPIS file that came late and a Yes or No that changed show line by line, like an amount
 * that changed. A month of before 30/12/2026 is compared with its own table alone.
 *
 * A month payroll changed or withdrew gets a mark and the list of the lines that differ. Nothing is reversed by itself: a
 * person asks for that and another approves it (payroll.approve.js, the owner's answer P5). A month published again with the
 * same lines, or with others only in codes that are not for the ledger, is no change. Neither is a line that went to another class, or
 * came from one, with the person it belongs to: payroll moves all their months, and the money is in the books once either way. When payroll cannot be asked, the mark
 * stays as it was and the page says so.
 *
 * When nothing that is posted changed or went, what came is taken in without reversing anything (takeNewLines): the lines not posted are read again
 * whole, those posted are never touched, and what can be posted now goes as a supplement, by two people as ever. An IPPIS file that comes after
 * the month was posted is the usual case.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const { conflict, notFound } = require('../../shared/errors');
const { keyOf } = require('../../shared/service-number');
const { toId } = require('../../shared/request');
const { total } = require('../payroll-source/payroll.rules');
const { comesFrom } = require('./payroll.choices');
const payroll = require('../payroll-source/payroll.months');
const lock = require('../../shared/alone');
const repo = require('./payroll.repo');
const matching = require('./payroll.match.repo');
const ledger = require('../ledger/ledger.api');
const { asked, copyOf } = require('./payroll.take');
const { NOT_THERE, labelOf, sums } = require('./payroll.months');

/** The lines that count now, of what was read of a month: payroll's Yes or No for the code names the table. */
const counting = (m, lines, saysOf) => lines.filter((l) => !l.unpaid && (m.source ? true : comesFrom(saysOf(l)) === l.source));
const countingNow = (m, read) => counting(m, read.lines, (l) => read.flags && read.flags.get(l.code));

/** What payroll's other classes have now of the people whose lines are not here any more: Set of 'number key|code id|amount'. */
async function wentTo(m, now) {
  const ids = new Map((await repo.monthCodes(m.id)).map((c) => [c.code, c.id]));
  const here = new Set(now.map((l) => `${keyOf(l.number)}|${ids.get(l.code)}`));
  const gone = (await repo.taken(m)).filter((l) => !here.has(`${l.number_key}|${l.code_id}`));
  const found = await payroll.elsewhere({ classCode: m.class_code, source: m.source, period: m.period, numbers: [...new Set(gone.map((l) => l.payroll_number))] });
  return new Set(counting(m, found, (l) => l.byIppis).map((l) => `${keyOf(l.number)}|${ids.get(l.code)}|${l.amount}`));
}

/** The lines that differ: [{ row: for payroll_differences, ours, posted }]. Spellings of one number are one, and so are lines of one code. */
async function differ(m, now, moved, conn) {
  const codes = [...new Set(now.map((l) => l.code))];
  await repo.saveCodes(codes.map((code) => ({ code, name: '' })), conn);
  const ids = codes.length ? await repo.codeIds(codes, conn) : new Map();
  const where = await matching.goesTo(m.period, conn);
  const rows = new Map();
  const at = (number, key, codeId) => {
    const k = `${key}|${codeId}`;
    if (!rows.has(k)) rows.set(k, { number, key, codeId, was: null, wasFrom: null, now: [], nowFrom: null, ours: where.get(codeId) !== 'none', posted: false });
    return rows.get(k);
  };
  for (const l of await repo.taken(m, conn)) Object.assign(at(l.payroll_number, l.number_key, l.code_id), { was: total([l.amount]), wasFrom: l.source, ours: l.ours === 1, posted: l.posted === 1 });
  for (const l of now) {
    const r = at(l.number, keyOf(l.number), ids.get(l.code));
    r.now.push(l.amount);
    r.nowFrom = l.source;
  }
  const differs = [...rows.values()].map((r) => ({ ...r, now: r.now.length ? total(r.now) : null })).filter((r) => r.was !== r.now || (r.was !== null && r.wasFrom !== r.nowFrom));
  const held = new Set((await repo.inOtherClasses(m, [...new Set(differs.filter((r) => r.was === null).map((r) => r.key))], conn)).map((l) => `${l.number_key}|${l.code_id}|${total([l.amount])}`));
  const isMove = (r) => (r.now === null ? moved.has(`${r.key}|${r.codeId}|${r.was}`) : r.was === null && held.has(`${r.key}|${r.codeId}|${r.now}`));
  return differs.map((r) => {
    const ours = r.ours && !isMove(r);
    return { row: [r.number, r.key, r.codeId, r.was, r.wasFrom, r.now, r.nowFrom, ours ? 1 : 0], ours, posted: r.posted };
  });
}

/** Keeps what was found of one month: { state, reason }, where state 'unknown' leaves its mark alone. */
async function keep(found, actor) {
  const { id } = found;
  let { state } = found;
  let { reason } = found;
  let read = null;
  let elsewhere = null;
  if (state === 'other') {
    try {
      const m = await repo.month(id);
      read = countingNow(m, await payroll.take({ classCode: found.classCode, source: found.source, period: found.period }));
      elsewhere = await wentTo(m, read);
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
      const differs = read ? await differ(m, read, elsewhere, tx.connection) : [];
      await repo.saveDifferences(id, differs.map((r) => r.row), tx.connection);
      state = differs.some((r) => r.ours) ? 'changed' : 'same';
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

/** body: { version }. The month is posted, payroll has more now, and nothing that is posted changed or went. */
async function takeNewLines(rawId, body, actor) {
  const id = toId(rawId);
  const seen = id ? await repo.month(id) : null;
  if (!seen) throw notFound(NOT_THERE);
  if (seen.status !== 'posted' || seen.source || seen.payroll_state !== 'changed') throw conflict('There is nothing new to take into this month. Load the page again.', 'STATUS_CHANGED');
  const read = await asked(() => payroll.take({ classCode: seen.class_code, period: seen.period }));
  const now = countingNow(seen, read);
  const elsewhere = await asked(() => wentTo(seen, now));
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const m = await repo.lock(id, conn);
    if (!m || toId(body && body.version) !== m.version || m.status !== 'posted') throw conflict('Someone else changed this month after you opened it. Load the page again.', 'STATUS_CHANGED');
    if (m.reversal_by) throw conflict('This month’s reversal waits for approval.', 'REVERSAL_WAITING');
    if ((await repo.supplements(id, conn)).some((s) => s.status === 'waiting')) throw conflict('A supplement of this month waits for approval.', 'SUPPLEMENT_WAITING');
    if ((await differ(m, now, elsewhere, conn)).some((r) => r.ours && r.posted)) throw conflict('Payroll has changed what is posted already, so nothing can be added. Compare again, then reverse the month and take it in again.', 'POSTED_CHANGED');
    const copy = copyOf(read);
    await repo.saveCodes(copy.codes.map((code) => ({ code, name: '' })), conn);
    const ids = await repo.codeIds(copy.codes, conn);
    const stays = await repo.removeOpenLines(id, conn);
    await repo.insertLines(id, copy.rowsFor(ids).filter(([source, , key, , codeId]) => !stays.has(`${source}|${key}|${codeId}`)), conn);
    const before = new Map((await repo.codeFlags(id, conn)).map((c) => [c.code_id, c.by_ippis === null ? null : c.by_ippis === 1])); // of a code that has only posted lines, moved to another class since
    await repo.saveMonthCodes(id, new Map([...before, ...[...ids].map(([code, codeId]) => [codeId, read.flags.get(code) ?? null])]), conn);
    await repo.saveDifferences(id, [], conn);
    await matching.match({ id, period: m.period }, conn);
    const t = await repo.lineTotals(id, conn);
    await repo.update(id, {
      mark: read.mark, line_count: t.lines, line_total: t.total, ippis_lines: t.ippis_lines, ippis_total: t.ippis_total, no_ippis: m.no_ippis && !t.ippis_lines ? 1 : 0, read_from: read.from,
      package_id: copy.publication.packageId, run_id: copy.publication.runId, published_at: copy.publication.publishedAt, published_net: copy.publication.net, published_staff: copy.publication.staff, net_total: copy.net, staff_count: copy.staff,
      payroll_state: 'same', payroll_state_at: repo.NOW, compared_at: repo.NOW, compare_problem: null, added_by: actor.userId, added_at: repo.NOW,
    }, conn);
    const { toPost } = sums(await matching.standing(id, conn));
    await audit.record(tx, actor, { action: 'UPDATE', table: 'payroll_months', recordId: labelOf(m), changes: [{ field: 'lines', from: m.line_count, to: t.lines }, { field: 'IPPIS lines', from: m.ippis_lines, to: t.ippis_lines }, { field: 'new lines to post', from: null, to: toPost.lines }, { field: 'payroll now', from: m.payroll_state, to: 'same' }] });
    return { id, lines: t.lines, toPost: toPost.lines };
  });
}

module.exports = { compareAll, compareOne, takeNewLines };
