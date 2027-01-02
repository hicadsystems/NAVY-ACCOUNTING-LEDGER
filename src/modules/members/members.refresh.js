'use strict';

/*
 * The refresh: reads payroll and brings the member register up to it, all or nothing, one at a time. Payroll is only
 * read. With any fault, or nobody in the answer, the register stays as it was and the run says why.
 *
 *   start(actor, { allow })   { runId, done }     done resolves to the run's result and never rejects
 *   run(actor)                the same, waited for
 *
 * A run that would take more than a share of the members away (Settings, Members) writes nothing and asks: a person
 * then starts it again with `allow`, the id of the run that asked, and no more than that many may go.
 */
const db = require('../../db');
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const settings = require('../../shared/settings');
const { conflict } = require('../../shared/errors');
const source = require('../payroll-source/payroll.reader');
const { isLeftOut } = require('../payroll-source/payroll.columns');
const { compare } = require('./members.compare');
const payroll = require('./members.payroll');
const repo = require('./members.refresh.repo');
const reading = require('./members.runs.repo');

const CUT_OFF = 'It was cut off before it finished. Nothing was changed.';
const HERE = 'Something went wrong in this system. Nothing was changed.';
const LONG_AGO = '1901-01-01'; // the first rank known counts for every month before it too
const MAX_NOTICES = 200;
const FAMILY_KINDS = { child: 'children', kin: 'kin', spouse: 'spouses' };

class Stop extends Error {
  constructor(message, counts) { super(message); this.counts = counts; }
}

// ---- ranks ----

/** Payroll's code for a rank to a row of the Rank table, by its code or its name, or by what payroll says the code stands for. */
function rankFinder(ranks, titles = new Map()) {
  const known = new Map();
  for (const r of ranks) { known.set(payroll.plain(r.name), r.id); known.set(payroll.plain(r.code), r.id); }
  return (text) => (text ? known.get(payroll.plain(text)) || known.get(payroll.plain(titles.get(text.toUpperCase()))) || null : null);
}

// ---- the family ----

/** What to write for the spouses, children and next of kin that were sent, and what to say about the rest. */
function compareFamily(data, had, idOfKey, changes) {
  const out = { upserts: [], removes: [], notices: [] };
  const here = new Map();
  for (const r of had) here.set(`${r.member_id}|${r.kind}|${r.payroll_key}`, r);
  for (const [kind, sentAs] of Object.entries(FAMILY_KINDS)) {
    const { label } = payroll.FAMILY[kind];
    const before = had.filter((r) => r.kind === kind);
    if (!data[sentAs]) continue;
    if (!data[sentAs].length && before.length) {
      out.notices.push({ number: '', text: `${label}: payroll sent none at all, so what was here was kept.` });
      continue;
    }
    const { rows, notices } = payroll.family(kind, data[sentAs], data.sent[sentAs]);
    out.notices.push(...notices);
    const seen = new Set();
    const touched = new Set();
    let strangers = 0;
    for (const r of rows) {
      const memberId = idOfKey.get(r.key);
      if (!memberId) { if (memberId === undefined) strangers += 1; continue; }
      const id = `${memberId}|${kind}|${r.payrollKey}`;
      if (seen.has(id)) continue; // two spellings of one number, each with the same family
      seen.add(id);
      const old = here.get(id);
      if (old && Object.entries(r.set).every(([c, v]) => (old[c] ?? null) === v)) continue;
      out.upserts.push({ ...(old || {}), member_id: memberId, kind, payroll_key: r.payrollKey, ...r.set });
      if (old || before.length) touched.add(memberId);
    }
    for (const r of before) {
      if (!seen.has(`${r.member_id}|${kind}|${r.payroll_key}`)) { out.removes.push(r.id); touched.add(r.member_id); }
    }
    for (const memberId of touched) changes.push([memberId, 'changed', label, 'As it was', 'Brought again from payroll']);
    if (strangers) out.notices.push({ number: '', text: `${label}: ${strangers} of them belong to numbers that are not in payroll’s list of people, and were not taken.` });
  }
  return out;
}

// ---- writing ----

/**
 * People here whose class in payroll is not for the ledger: taken off the register when nothing is recorded of them, else
 * kept with what is recorded, as no longer in payroll. Nobody is asked about either. { ids, kept, notices }
 */
async function leaveOut(here, plan, leftOut, conn) {
  const back = new Set(plan.updates.filter((u) => u.set.in_payroll).map((u) => u.member.id));
  const gone = new Set(plan.gone.map((g) => g.member.id));
  const theirs = here.members.filter((m) => (gone.has(m.id) || (!m.in_payroll && !back.has(m.id))) && (isLeftOut(m.class_code) || (m.in_payroll && leftOut.has(m.number_key))));
  if (!theirs.length) return { ids: [], kept: [], notices: [] };
  const ids = theirs.map((m) => m.id);
  const these = new Set(ids);
  const recorded = await repo.withRecords(ids, conn);
  plan.gone = plan.gone.filter((g) => !these.has(g.member.id));
  plan.events = plan.events.filter((e) => !these.has(e.ref.id));
  const off = theirs.filter((m) => !recorded.has(m.id));
  await repo.takeOff(off.map((m) => m.id), conn);
  const kept = theirs.filter((m) => recorded.has(m.id) && m.in_payroll).map((m) => m.id);
  const notices = [];
  if (off.length) notices.push({ number: '', text: `${off.length} ${off.length === 1 ? 'person' : 'people'} of a payroll class that is not for the ledger taken off the register: nothing was recorded of them.` });
  if (kept.length) notices.push({ number: '', text: `${kept.length} of that class ${kept.length === 1 ? 'is' : 'are'} kept as no longer in payroll, because money or other records here are theirs.` });
  return { ids, kept, notices };
}

async function apply(runId, data, actor, allowed) {
  return db.transaction(async (tx) => {
    const conn = tx.connection;
    const today = clock.today();
    const here = await repo.register(conn);
    const numberOf = new Map(here.members.map((m) => [m.number_key, m.service_number]));
    const read = payroll.people(data.people, data.sent.people);
    const chosen = payroll.chooseSpelling(read.groups, (key) => numberOf.get(key));
    const plan = compare(here, chosen.rows, today);
    const noClass = await leaveOut(here, plan, data.leftOut, conn);
    const count = (kind) => plan.events.filter((e) => e.kind === kind).length;
    const counts = { people: chosen.rows.length, left: count('left'), returned: count('returned'), renumbered: count('renumbered'), gone: plan.gone.length, added: plan.adds.length };
    if (!chosen.rows.length) throw new Stop('Payroll answered with nobody who has a service number.', counts);

    // more than the set share gone or left at once is a broken answer far more often than the truth
    const inPayroll = here.members.filter((m) => m.in_payroll && m.status === 'active').length;
    const going = plan.gone.filter((g) => g.member.status === 'active').length + counts.left;
    const percent = await settings.number('members.gone_percent', conn);
    if (going * 100 > inPayroll * percent && going > (allowed ?? 0)) {
      throw new Stop(`${going} of the ${inPayroll} active members would be marked as gone or left, more than ${percent}% of them. Nothing was changed: look at payroll first, then say whether to go on.`, { ...counts, asks: going });
    }

    const rankOf = rankFinder(await repo.ranks(conn), data.titles);
    const strange = new Map();
    const rankId = (text) => {
      const id = rankOf(text);
      if (text && !id) strange.set(text, (strange.get(text) || 0) + 1);
      return id;
    };

    // the numbers before the people who take them
    await repo.addFormerNumbers(plan.renumbered.map(({ member }) => [member.id, member.service_number, member.number_key, today]), conn);
    await repo.dropFormerNumbers(plan.renumbered.map(({ member, row }) => [member.id, row.key]), conn);
    await repo.markGone(noClass.kept, today, conn);
    const setOf = new Map(plan.updates.map((u) => [u.member.id, u]));
    const updates = [];
    const ranksToAdd = [];
    const goneIds = new Set([...plan.gone.map((g) => g.member.id), ...noClass.ids]);
    for (const m of here.members) {
      if (goneIds.has(m.id)) continue;
      const u = setOf.get(m.id);
      const after = { ...m, ...(u ? u.set : {}) };
      after.rank_id = rankId(after.rank_text);
      if (!u && after.rank_id === m.rank_id) continue;
      updates.push({ ...after, keyChanged: after.number_key !== m.number_key });
      if (u && u.rankChanged) ranksToAdd.push([m.id, today, after.rank_id, after.rank_text]);
    }
    await repo.updateMembers(updates, conn);

    const ids = await repo.addMembers(plan.adds.map(({ row, status }) => {
      const m = { ...row.set, service_number: row.number, number_key: row.key, status, in_payroll: 1, gone_on: null };
      return { ...m, full_name: payroll.fullName(m) || row.number, rank_id: rankId(m.rank_text) };
    }), conn);
    for (const { row } of plan.adds) ranksToAdd.push([ids.get(row.key), LONG_AGO, rankOf(row.set.rank_text), row.set.rank_text ?? null]);
    await repo.addRanks(ranksToAdd, conn);
    await repo.matchOldRanks([...new Set([...here.members, ...updates].map((m) => m.rank_text).filter(Boolean))].map((t) => [t, rankOf(t)]).filter(([, id]) => id), conn);
    await repo.markGone(plan.gone.map((g) => g.member.id), today, conn);

    const idOf = (ref) => (ref ? ref.id || ids.get(ref.key) : null);
    await repo.closeQuestions(plan.closes, conn);
    await repo.ask(runId, [
      ...plan.gone.map((g) => ({ memberId: g.member.id, kind: 'gone', suggestedId: idOf(g.suggested) })),
      ...plan.doubles.map((d) => ({ memberId: idOf(d.older), kind: 'double', suggestedId: idOf(d.newer) })),
    ], conn);

    const lines = [];
    const familyHere = await repo.familyRows(conn);
    // rows still under a former number belong to who had it. A member who is gone (null) keeps the family that was here
    const seenIds = new Set(here.members.filter((m) => !goneIds.has(m.id) && (m.in_payroll || setOf.has(m.id))).map((m) => m.id));
    const idOfKey = new Map([
      ...here.numbers.map((n) => [n.number_key, n.member_id]), ...plan.renumbered.map(({ member }) => [member.number_key, member.id]),
      ...here.members.map((m) => [(setOf.get(m.id) || { set: {} }).set.number_key || m.number_key, seenIds.has(m.id) ? m.id : null]), ...ids,
    ]);
    const family = compareFamily(data, familyHere.filter((r) => seenIds.has(r.member_id)), idOfKey, lines);
    await repo.writeFamily(family, conn);
    if (data.classes) await repo.writeClasses(data.classes.map((c) => [payroll.clean(c.code).slice(0, 20), payroll.clean(c.name).slice(0, 100)]).filter(([c, n]) => c && n), conn);

    for (const u of plan.updates) for (const c of u.changes) lines.push([u.member.id, 'changed', c.field, c.was, c.now]);
    for (const e of plan.events) lines.push([idOf(e.ref), e.kind, e.field, e.was, e.now]);
    for (const { row } of plan.adds) lines.push([ids.get(row.key), 'added', null, null, null]);
    await repo.writeChanges(lines.map((l) => [runId, ...l]), conn);
    counts.changed = new Set(lines.filter((l) => l[1] === 'changed').map((l) => l[0])).size;

    for (const u of await repo.usersToRename(conn)) {
      await repo.renameUser(u.id, u.name, conn);
      await audit.record(tx, actor, { action: 'UPDATE', table: 'users', recordId: u.username, changes: [{ field: 'name', from: u.full_name, to: u.name }, { field: 'because', from: null, to: 'The member it belongs to' }] });
    }

    const notices = [
      ...noClass.notices, ...read.notices, ...chosen.notices, ...plan.notices, ...family.notices,
      ...[...strange].map(([text, n]) => ({ number: '', text: `The rank "${text}" of ${n} ${n === 1 ? 'member' : 'members'} is not in the Rank table, so no contribution can be worked out for them.` })),
    ];
    const result = { ...counts, status: 'done', missing: data.missing, notices: { total: notices.length, list: notices.slice(0, MAX_NOTICES) } };
    await repo.finishRun(runId, result, conn);
    if (lines.length) {
      await audit.record(tx, actor, {
        action: 'UPDATE', table: 'members', recordId: `Refresh ${runId}`,
        changes: ['added', 'changed', 'left', 'returned', 'renumbered', 'gone'].filter((k) => counts[k]).map((k) => ({ field: k, from: null, to: counts[k] })),
      });
    }
    return result;
  }, { attempts: 3 });
}

// ---- running ----

async function readAndApply(runId, actor, allowed) {
  try {
    return await apply(runId, await source.read(), actor, allowed);
  } catch (err) {
    let result;
    if (err instanceof Stop) result = { ...err.counts, status: err.counts.asks ? 'stopped' : 'failed', problem: err.message };
    else if (err instanceof source.PayrollFault) result = { status: 'failed', problem: `${err.message} Nothing was changed.` };
    else {
      result = { status: 'failed', problem: HERE };
      console.error(`[members.refresh] run ${runId}: ${err.code || err.name}: ${err.message}`);
    }
    await repo.finishRun(runId, result).catch((e) => console.error(`[members.refresh] run ${runId} could not be closed: ${e.message}`));
    return result;
  }
}

/** How many may go, when the last run stopped to ask and this is the answer to it. */
async function allowedBy(allow) {
  if (!allow) return null;
  const last = await reading.lastRun();
  if (!last || last.id !== allow || last.status !== 'stopped') throw conflict('That refresh is not the last one any more. Load the page again.', 'STATUS_CHANGED');
  return last.gone + last.has_left;
}

/** Answers once the run has begun: { runId, done }. `done` gives the result once the next refresh can begin. */
function start(actor, { allow = null } = {}) {
  return new Promise((resolve, reject) => {
    const whole = repo.alone(async () => {
      const allowed = await allowedBy(allow);
      await repo.closeDeadRuns(CUT_OFF);
      const runId = await repo.startRun(actor.userId, allowed);
      // `whole` ends after the lock is let go, so whoever waits for it is never told that this run is still going
      const work = readAndApply(runId, actor, allowed);
      resolve({ runId, done: work.then(() => whole) });
      return work;
    }, { busy: () => { throw conflict('Members are being refreshed now. Wait for it to finish.', 'REFRESH_RUNNING'); } });
    whole.catch(reject);
  });
}

async function run(actor, options) {
  const { runId, done } = await start(actor, options);
  return { runId, ...(await done) };
}

module.exports = { start, run, isSetUp: source.isSetUp, rankFinder };
