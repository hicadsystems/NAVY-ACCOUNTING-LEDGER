'use strict';

/*
 * School Administration: the schools, their classes, the school fees, and the two amounts of the scheme, the termly charge
 * and the claim sum. A school, class or fee is used at once; an amount waits for a second person and starts with a month
 * later than this one, so what was charged or granted keeps its amount.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const db = require('../../db');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readFields, throwIf, readReason, readMonth } = require('../../shared/request');
const rules = require('./school.rules');
const repo = require('./setup.repo');
const people = require('./people.repo');

const KINDS = { charge: 'Termly Charge', claim: 'Claim Sum' };
const OWN_TEXT = 'You entered these amounts, so another person must approve them.';
const SESSIONS_AHEAD = 1;
const has = (map, key) => Object.prototype.hasOwnProperty.call(map, String(key));
const thisMonth = () => clock.today().slice(0, 7).replace('-', '');

const schoolShape = (s) => ({
  id: s.id, code: s.code, name: s.name, level: s.level, levelLabel: rules.LEVELS[s.level], address: s.address || '', city: s.city || '', localGovernment: s.local_government || '', stateId: s.state_id, state: s.state || '',
  strength: s.strength, students: s.students, active: !!s.is_active, used: !!s.used,
});

async function schools(query, pageSize = PAGE_SIZE) {
  const q = searchText(query.q);
  const p = paging(await repo.countSchools(q), query.page, pageSize);
  return { ...p, rows: (await repo.schools(q, { limit: pageSize, offset: p.offset })).map(schoolShape) };
}

/** What the school's forms choose from. */
async function options() {
  const [schoolRows, classRows, states, feeSessions, relationships] = await Promise.all([repo.allSchools(), repo.classes(), repo.states(), repo.feeSessions(), people.relationships()]);
  const session = rules.sessionOf(clock.today());
  const sessions = [...new Set([...feeSessions, session, ...Array.from({ length: SESSIONS_AHEAD }, (_, i) => rules.nextSession(session, i + 1))])].sort();
  const listOf = (map) => Object.entries(map).map(([value, label]) => ({ value, label }));
  return {
    schools: schoolRows.map((s) => ({ id: s.id, code: s.code, name: s.name, level: s.level, active: !!s.is_active })),
    classes: classRows.map((c) => ({ id: c.id, name: c.name, level: c.level, active: !!c.is_active })),
    states: states.map((s) => ({ id: s.id, name: s.name, active: !!s.is_active })),
    relationships: relationships.map((r) => ({ id: r.id, name: r.name, active: !!r.is_active })),
    session, sessions, today: clock.today(),
    levels: listOf(rules.LEVELS), terms: listOf(rules.TERMS), parentStatuses: listOf(rules.PARENT_STATUSES), boarding: listOf(rules.BOARDING), genders: listOf(rules.GENDERS), exitReasons: listOf(rules.EXIT_REASONS),
  };
}

const duplicate = (err, fields) => {
  if (!err || err.code !== 'ER_DUP_ENTRY') return err;
  const [, [field, text]] = Object.entries(fields).find(([key]) => String(err.sqlMessage || '').includes(key)) || [null, ['name', 'This is already in the list.']];
  return conflict(text, 'DUPLICATE', { [field]: text });
};
async function save(fields, work) {
  try { return await db.transaction(work); } catch (err) { throw duplicate(err, fields); }
}

// ---- schools ----

const SCHOOL_KEYS = { uq_school_schools_code: ['code', 'Another school has this code.'], uq_school_schools_name: ['name', 'Another school has this name.'] };
async function readSchool(body, conn, old = null) {
  const { values: v, errors } = readFields(body, { code: ['School code', 8, true], name: ['Name', 150, true], address: ['Address', 255, true], city: ['City', 100, true], localGovernment: ['Local government', 100, false] });
  if (!has(rules.LEVELS, body && body.level)) errors.level = 'Choose the level.';
  else if (old && old.used && old.level !== body.level) errors.level = 'This school has students, so its level stays.';
  const state = (await repo.states(conn)).find((s) => s.id === toId(body && body.stateId));
  if (!state || (!state.is_active && !(old && old.state_id === state.id))) errors.stateId = 'Choose the state.';
  const n = String((body && body.strength) ?? '').replace(/,/g, '').trim();
  if (n && !/^\d{1,6}$/.test(n)) errors.strength = 'Give a whole number.';
  throwIf(errors);
  return { code: v.code.toUpperCase(), name: v.name, level: body.level, address: v.address, city: v.city, local_government: v.localGovernment || null, state_id: state.id, strength: n ? Number.parseInt(n, 10) : null };
}
const lockSchool = async (rawId, conn) => {
  const s = await repo.findSchool(toId(rawId) || 0, conn, 'UPDATE');
  if (!s) throw notFound('This school is not in the list.');
  return s;
};
/** In the caller's transaction, as addFee is: the page, and the load of the old books. */
const addSchool = async (tx, body, actor) => {
  const row = await readSchool(body, tx.connection);
  const id = await repo.insertSchool(row, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_schools', recordId: row.code, after: row });
  return schoolShape(await repo.findSchool(id, tx.connection));
};
const createSchool = (body, actor) => save(SCHOOL_KEYS, (tx) => addSchool(tx, body, actor));
const updateSchool = (rawId, body, actor) => save(SCHOOL_KEYS, async (tx) => {
  const old = await lockSchool(rawId, tx.connection);
  await repo.updateSchool(old.id, await readSchool(body, tx.connection, old), tx.connection);
  const now = await repo.findSchool(old.id, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_schools', recordId: old.code, before: old, after: now });
  return schoolShape(now);
});
const useSchool = (rawId, body, actor) => save(SCHOOL_KEYS, async (tx) => {
  const old = await lockSchool(rawId, tx.connection);
  await repo.useSchool(old.id, !!(body && body.active), tx.connection);
  const now = await repo.findSchool(old.id, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_schools', recordId: old.code, before: old, after: now });
  return schoolShape(now);
});

// ---- classes ----

const CLASS_KEYS = { uq_school_classes_name: ['name', 'This level already has a class of this name.'], uq_school_classes_position: ['position', 'Another class of this level has this order.'] };
async function classes() {
  const rows = await repo.classes();
  return rows.map((c) => {
    const next = rows.find((n) => n.level === c.level && n.is_active && n.position > c.position);
    return { id: c.id, name: c.name, level: c.level, levelLabel: rules.LEVELS[c.level], position: c.position, active: !!c.is_active, students: c.students, next: next ? next.name : '' };
  });
}
function readClass(body, old = null) {
  const { values: v, errors } = readFields(body, { name: ['Class name', 50, true], position: ['Order', 3, true] });
  if (!errors.position && (!/^\d{1,2}$/.test(v.position) || v.position === '0' || v.position === '00')) errors.position = 'Give a whole number from 1 to 99.';
  if (!old && !has(rules.LEVELS, body && body.level)) errors.level = 'Choose the level.';
  throwIf(errors);
  return { name: v.name, level: old ? old.level : body.level, position: Number.parseInt(v.position, 10) };
}
const lockClass = async (rawId, conn) => {
  const c = await repo.findClass(toId(rawId) || 0, conn, 'UPDATE');
  if (!c) throw notFound('This class is not in the list.');
  return c;
};
const createClass = (body, actor) => save(CLASS_KEYS, async (tx) => {
  const row = readClass(body);
  const id = await repo.insertClass(row, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_classes', recordId: row.name, after: row });
  return { id };
});
/** A class put in just before another of its level, whose place and those after it move on by one. For the load of the old books, in its transaction. */
async function addClassBefore(tx, { name, level, beforeId }, actor) {
  const conn = tx.connection;
  const order = await repo.orderOf(level, conn);
  const at = order.find((c) => c.id === beforeId).position;
  const free = at > 1 && !order.some((c) => c.position === at - 1);
  const row = readClass({ name, level, position: String(free ? at - 1 : at) });
  const moved = free ? [] : order.filter((c) => c.position >= at);
  if (moved.some((c) => c.position >= 99)) throw conflict('There is no place left before this class. Change the order of the classes first.');
  if (moved.length) await repo.moveOn(level, at, conn);
  const id = await repo.insertClass(row, actor.userId, conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_classes', recordId: row.name, after: row });
  if (moved.length) await audit.record(tx, actor, { action: 'UPDATE', table: 'school_classes', recordId: `Order of ${rules.LEVELS[level]}`, changes: moved.map((c) => ({ field: c.name, from: c.position, to: c.position + 1 })) });
  return { id };
}
const changeClass = (rawId, actor, work) => save(CLASS_KEYS, async (tx) => {
  const old = await lockClass(rawId, tx.connection);
  await work(old, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_classes', recordId: old.name, before: old, after: await repo.findClass(old.id, tx.connection) });
  return { id: old.id };
});
const updateClass = (rawId, body, actor) => changeClass(rawId, actor, (old, conn) => repo.updateClass(old.id, readClass(body, old), conn));
const useClass = (rawId, body, actor) => changeClass(rawId, actor, (old, conn) => repo.useClass(old.id, !!(body && body.active), conn));

// ---- school fees ----

const feeShape = (f) => ({
  id: f.id, session: f.session, term: f.term, termLabel: rules.TERMS[f.term], level: f.level, levelLabel: rules.LEVELS[f.level], parentStatus: f.parent_status, parentStatusLabel: rules.PARENT_STATUSES[f.parent_status],
  boarding: f.boarding, boardingLabel: rules.BOARDING[f.boarding], amount: f.amount,
});
/** Every group of a session's term, with its fee or null: 2 levels, 3 statuses, day and boarding. */
async function fees(query) {
  const session = rules.isSession(query.session) ? query.session : rules.sessionOf(clock.today());
  const term = has(rules.TERMS, query.term) ? Number.parseInt(query.term, 10) : 1;
  const set = await repo.fees({ session, term });
  const rows = [];
  for (const level of Object.keys(rules.LEVELS)) {
    for (const status of Object.keys(rules.PARENT_STATUSES)) {
      for (const boarding of Object.keys(rules.BOARDING)) {
        const f = set.find((x) => x.level === level && x.parent_status === status && x.boarding === boarding);
        rows.push(feeShape(f || { id: null, session, term, level, parent_status: status, boarding, amount: null }));
      }
    }
  }
  return { session, term, termLabel: rules.TERMS[term], rows, missing: rows.filter((r) => !r.id).length };
}
function readAmount(raw, field, errors) {
  try {
    const kobo = money.parse(String(raw ?? '').trim());
    if (kobo > 0n) return money.toDecimal(kobo);
  } catch (_) { /* told below */ }
  errors[field] = 'Give an amount above zero, like 1,500.00.';
  return null;
}
const FEE_KEYS = { uq_school_fees: ['amount', 'This group already has a fee for that term. Change that one.'] };
const addFee = async (tx, body, actor) => {
  const errors = {};
  const b = body || {};
  if (!rules.isSession(b.session)) errors.session = 'Choose the session.';
  if (!has(rules.TERMS, b.term)) errors.term = 'Choose the term.';
  if (!has(rules.LEVELS, b.level)) errors.level = 'Choose the class category.';
  if (!has(rules.PARENT_STATUSES, b.parentStatus)) errors.parentStatus = 'Choose the parental status.';
  if (!has(rules.BOARDING, b.boarding)) errors.boarding = 'Choose Day or Boarding.';
  const amount = readAmount(b.amount, 'amount', errors);
  throwIf(errors);
  const row = { session: b.session, term: Number.parseInt(b.term, 10), level: b.level, parentStatus: b.parentStatus, boarding: b.boarding, amount };
  const id = await repo.insertFee(row, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_fees', recordId: `${row.session} ${row.term}`, after: row });
  return feeShape(await repo.findFee(id, tx.connection));
};
const createFee = (body, actor) => save(FEE_KEYS, (tx) => addFee(tx, body, actor));
const updateFee = (rawId, body, actor) => save(FEE_KEYS, async (tx) => {
  const old = await repo.findFee(toId(rawId) || 0, tx.connection, true);
  if (!old) throw notFound('This fee is not in the list.');
  const errors = {};
  const amount = readAmount(body && body.amount, 'amount', errors);
  throwIf(errors);
  if (amount === old.amount) throw validationError('Nothing was changed.');
  await repo.updateFee(old.id, amount, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_fees', recordId: `${old.session} ${old.term}`, changes: [{ field: `${old.level} ${old.parent_status} ${old.boarding}`, from: old.amount, to: amount }] });
  return feeShape({ ...old, amount });
});

// ---- amounts ----

/** Every set of the two amounts, each with where it stands: waiting, rejected, in-force, to-come or past. */
async function amounts(user) {
  const rows = await repo.amounts();
  const now = thisMonth();
  const inForce = (kind) => rows.find((r) => r.kind === kind && r.status === 'approved' && r.from_period <= now); // newest first
  const sets = rows.map((r) => {
    const current = inForce(r.kind);
    const state = r.status !== 'approved' ? r.status : r.from_period > now ? 'to-come' : current && current.id === r.id ? 'in-force' : 'past';
    return {
      id: r.id, kind: r.kind, kindLabel: KINDS[r.kind], from: r.from_period, fromLabel: periods.label(r.from_period), primary: r.primary_amount, secondary: r.secondary_amount, state,
      enteredBy: person(r, 'entered'), enteredAt: r.entered_at, decidedBy: person(r, 'decided'), decidedAt: r.decided_at, reason: r.reason || '', own: !!r.entered_by && r.entered_by === user.id,
    };
  });
  return { sets, waiting: sets.filter((s) => s.state === 'waiting'), firstMonth: periods.next(now) };
}
const AMOUNT_KEYS = { uq_school_amounts_waiting: ['kind', 'New amounts of this kind are already waiting for approval.'], uq_school_amounts_approved: ['from', 'Amounts from that month are already approved.'] };
const HAS = (from) => conflict(`Amounts from ${periods.label(from)} are already approved, and are never changed. Choose a later month.`, 'MONTH_HAS_AMOUNTS', { from: 'Already has approved amounts.' });

const enterAmounts = (body, actor) => save(AMOUNT_KEYS, async (tx) => {
  const errors = {};
  const b = body || {};
  if (!has(KINDS, b.kind)) errors.kind = 'Choose what the amounts are.';
  const from = readMonth(b.from, '', 'from');
  if (!from) errors.from = 'Choose the month.';
  else if (from <= thisMonth()) errors.from = `${periods.label(periods.next(thisMonth()))} or later.`;
  const primary = readAmount(b.primary, 'primary', errors);
  const secondary = readAmount(b.secondary, 'secondary', errors);
  throwIf(errors);
  if (await repo.approvedFrom(b.kind, from, tx.connection)) throw HAS(from);
  const id = await repo.insertAmount({ kind: b.kind, from, primary, secondary }, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_amounts', recordId: `${b.kind} ${from}`, after: { primary, secondary, status: 'waiting' } });
  return { id };
});
async function takeWaiting(tx, rawId) {
  const a = await repo.lockAmount(toId(rawId) || 0, tx.connection);
  if (!a) throw notFound('Those amounts are not in the list.');
  if (a.status !== 'waiting') throw conflict(`These amounts are already ${a.status}.`, 'STATUS_CHANGED');
  return a;
}
const approveAmounts = (rawId, actor) => save(AMOUNT_KEYS, async (tx) => {
  const a = await takeWaiting(tx, rawId);
  if (a.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
  // approved late, they would change a month already charged
  if (a.from_period <= thisMonth()) throw conflict(`${periods.label(a.from_period)} has started. Reject these and enter them from a later month.`, 'MONTH_STARTED');
  if (await repo.approvedFrom(a.kind, a.from_period, tx.connection)) throw HAS(a.from_period);
  await repo.approveAmount(a.id, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_amounts', recordId: `${a.kind} ${a.from_period}`, changes: [{ field: 'status', from: 'waiting', to: 'approved' }] });
  return { id: a.id };
});
async function rejectAmounts(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return save(AMOUNT_KEYS, async (tx) => {
    const a = await takeWaiting(tx, rawId);
    await repo.rejectAmount(a.id, actor.userId, reason, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'school_amounts', recordId: `${a.kind} ${a.from_period}`, changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }] });
    return { id: a.id };
  });
}

module.exports = {
  KINDS, options, schools, schoolShape, addSchool, createSchool, updateSchool, useSchool, classes, addClassBefore, createClass, updateClass, useClass, fees, feeShape, addFee, createFee, updateFee, amounts, enterAmounts, approveAmounts, rejectAmounts,
};
