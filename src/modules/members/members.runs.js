'use strict';

/* The page of the refresh: how the last one went, what it changed, and asking for a new one. */
const { conflict, notFound, validationError } = require('../../shared/errors');
const { toId, paging } = require('../../shared/request');
const refresh = require('./members.refresh');
const register = require('./members.refresh.repo');
const repo = require('./members.runs.repo');
const { run } = require('./members.service');

const KINDS = { added: ['added'], changed: ['changed'], left: ['left'], returned: ['returned'], renumbered: ['renumbered'], gone: ['gone'] };
const CUT_OFF = 'It was cut off before it finished. Nothing was changed.';

/**
 * A run whose process is gone still says 'running' until the next one starts: it is given as what it is. One that ended
 * between the reading of its row and the look at the lock is no such run, so its row is read again.
 */
async function honest(r) {
  if (!r || r.status !== 'running' || await register.isBusy()) return r;
  const now = await repo.findRun(r.id);
  return now.status === 'running' ? { ...now, status: 'failed', problem: CUT_OFF } : now;
}

async function state() {
  const last = await honest(await repo.lastRun());
  const good = last && last.status === 'done' ? last : await repo.lastRun('done');
  return {
    setUp: refresh.isSetUp(), last: run(last), good: run(good), toSettle: await repo.countToSettle(),
    missing: good ? good.missing || [] : [], notices: good && good.notices ? good.notices : { total: 0, list: [] },
    // a run that stopped to ask, and has not been answered by a later one
    asks: last && last.status === 'stopped' ? { id: last.id, going: last.gone + last.has_left } : null,
  };
}

async function runs(query) {
  const p = paging(await repo.countRuns(), query.page);
  const rows = await repo.runs({ limit: p.pageSize, offset: p.offset });
  return { ...p, rows: (await Promise.all(rows.map(honest))).map(run) };
}

async function changes(rawId, query) {
  const id = toId(rawId);
  if (!id) throw notFound('That refresh is not there.');
  const kinds = KINDS[query.kind];
  if (!kinds) throw validationError('Choose what to see.', { kind: 'Choose from the list.' });
  const p = paging(await repo.countChanges(id, kinds), query.page);
  return {
    ...p,
    rows: (await repo.changes(id, kinds, { limit: p.pageSize, offset: p.offset })).map((c) => ({
      id: c.id, memberId: c.member_id, serviceNumber: c.service_number, name: c.full_name, rank: c.rank_name || c.rank_text, class: c.class_name || c.class_code, field: c.field, was: c.was, now: c.is_now, dateLeft: c.date_left,
    })),
  };
}

/** Starts one and answers at once: { runId }. The page asks for the state until it is not running any more. */
async function begin(actor, allow = null) {
  if (!refresh.isSetUp()) throw conflict('The payroll connection is not set up on this server.', 'NOT_SET_UP');
  const { runId, done } = await refresh.start(actor, { allow });
  done.catch(() => {}); // it never rejects; its result is in the run
  return { runId };
}

module.exports = { state, runs, changes, begin };
