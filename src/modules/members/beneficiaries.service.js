'use strict';

/*
 * A member's beneficiaries: who receives what is due to the member, and the one thing about a member that is entered
 * here. A change is sent as the whole list and waits; the list in force stays until a second person approves the new
 * one, and is then kept as history. Nobody enters, changes, approves or rejects their own.
 *
 * M7 (docs/decisions/Answers.md): the shares may add up to less than 100%, never to more; only `readList` knows it. No claim is
 * paid until they make 100%: the page says so, and the claims module refuses it when it pays by these shares.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const money = require('../../shared/money');
const { person } = require('../../shared/person');
const { AppError, conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, paging, readFields, readReason } = require('../../shared/request');
const { PHONE } = require('../users/users.service');
const members = require('./members.repo');
const { plain } = require('./members.payroll');
const repo = require('./beneficiaries.repo');

const MAX = 20;
const WHOLE = 10000n; // 100.00
const HISTORY_PAGE = 10;
const OWN_TEXT = 'You entered this change, so another person must approve it.';
const ABOUT_TEXT = 'These are your own beneficiaries, so other people must enter and approve them.';

const totalOf = (rows) => rows.reduce((t, r) => money.add(t, money.parse(r.share)), 0n);
const rowShape = (r) => ({
  name: r.name, relationshipId: r.relationship_id, relationship: r.relationship, share: r.share, phone: r.phone || '', address: r.address || '', bankId: r.bank_id, bank: r.bank, accountNumber: r.account_number || '',
});
const setShape = (s, rows) => ({
  id: s.id, version: s.version, status: s.status, enteredBy: person(s, 'entered'), enteredAt: s.entered_at, changedBy: person(s, 'changed'),
  decidedBy: person(s, 'decided'), decidedAt: s.decided_at, replacedAt: s.replaced_at, reason: s.reason, total: money.toDecimal(totalOf(rows)), rows: rows.map(rowShape),
});

/** The people payroll has beside a member, to pick from. A spouse or child without a name (payroll sends none) is not one. */
async function fromPayroll(memberId) {
  const relationships = await db.query('SELECT id, name, code FROM ref_relationship WHERE is_active = 1');
  const find = (text) => (text ? relationships.find((r) => plain(r.name) === plain(text) || (r.code && plain(r.code) === plain(text))) : null);
  return (await members.family([memberId])).filter((x) => x.first_name || x.last_name).map((x) => {
    const known = find(x.relationship);
    return {
      name: [x.last_name, x.first_name].filter(Boolean).join(' '), from: { kin: 'Next of Kin', spouse: 'Spouse', child: 'Child' }[x.kind],
      relationship: known ? known.name : x.relationship, relationshipId: known ? known.id : null, phone: x.phone || '',
    };
  });
}

async function get(memberId, user) {
  const [now, next] = [await repo.current(memberId), await repo.waiting(memberId)];
  const rows = await repo.people([now, next].filter(Boolean).map((s) => s.id));
  const of = (s) => (s ? setShape(s, rows.filter((r) => r.set_id === s.id)) : null);
  return {
    inForce: of(now),
    waiting: next ? { ...of(next), own: [next.entered_by, next.changed_by].includes(user.id) } : null,
    aboutMe: user.memberId === memberId,
    fromPayroll: await fromPayroll(memberId),
    past: await repo.countPast(memberId),
  };
}

async function history(memberId, query) {
  const p = paging(await repo.countPast(memberId), query.page, HISTORY_PAGE);
  const sets = await repo.past(memberId, { limit: HISTORY_PAGE, offset: p.offset });
  const rows = await repo.people(sets.map((s) => s.id));
  return { ...p, rows: sets.map((s) => setShape(s, rows.filter((r) => r.set_id === s.id))) };
}

// ---- entering ----

/** The list as sent, checked: every mistake with the row it is on. */
async function readList(body, conn) {
  const sent = Array.isArray(body && body.rows) ? body.rows : null;
  if (!sent) throw validationError('Send the whole list.');
  if (sent.length > MAX) throw validationError(`A member has at most ${MAX} beneficiaries.`);
  const errors = {};
  const rows = sent.map((raw, i) => {
    const { values, errors: found } = readFields(raw, { name: ['Name', 150, true], phone: ['Phone number', 30, false], address: ['Address', 255, false], accountNumber: ['Account number', 10, false] });
    const say = (field, text) => { found[field] = found[field] || text; };
    const r = { ...values, relationshipId: toId(raw && raw.relationshipId), bankId: toId(raw && raw.bankId), share: '0.00' };
    if (!r.relationshipId) say('relationshipId', 'Choose the relationship.');
    if (r.phone && !PHONE.test(r.phone)) say('phone', 'Enter a valid phone number.');
    if (r.accountNumber && !/^\d{10}$/.test(r.accountNumber)) say('accountNumber', 'The account number has 10 digits.');
    if (r.accountNumber && !r.bankId) say('bankId', 'Choose the bank of the account.');
    if (r.bankId && !r.accountNumber) say('accountNumber', 'Give the account number.');
    try {
      const share = money.parse(raw && raw.share);
      if (share <= 0n || share > WHOLE) say('share', 'The share is above 0 and at most 100.');
      else r.share = money.toDecimal(share);
    } catch (_) {
      say('share', 'Give the share in per cent, with at most two decimals.');
    }
    for (const [field, text] of Object.entries(found)) errors[`rows.${i}.${field}`] = text;
    return r;
  });
  const known = await repo.choices([...new Set(rows.map((r) => r.relationshipId).filter(Boolean))], [...new Set(rows.map((r) => r.bankId).filter(Boolean))], conn);
  rows.forEach((r, i) => {
    if (r.relationshipId && !known.relationships.has(r.relationshipId)) errors[`rows.${i}.relationshipId`] = 'Choose the relationship from the list.';
    if (r.bankId && !known.banks.has(r.bankId)) errors[`rows.${i}.bankId`] = 'Choose the bank from the list.';
  });
  const same = rows.findIndex((r, i) => r.name && rows.findIndex((x) => plain(x.name) === plain(r.name) && x.relationshipId === r.relationshipId) !== i);
  if (same >= 0) errors[`rows.${same}.name`] = 'This person is in the list twice.';
  if (Object.keys(errors).length) throw validationError('Check the highlighted fields.', errors);
  const total = totalOf(rows);
  if (total > WHOLE) throw validationError(`The shares add up to ${money.toDecimal(total)}%. They cannot be more than 100%.`, { total: 'Not more than 100%.' });
  return rows;
}

const textOf = (r) => JSON.stringify([r.name, r.relationshipId, r.share, r.phone || '', r.address || '', r.bankId || null, r.accountNumber || '']);

/** Adding needs the privilege to add, and changing or taking off one the privilege to edit. */
function assertMay(can, before, after) {
  const was = new Map(before.map((r) => [textOf(rowShape(r)), 1]));
  const kept = after.filter((r) => was.has(textOf(r))).length;
  const touched = before.length - kept;
  if (touched > 0 && !can('members.beneficiaries', 'edit')) throw forbidden('You may add a beneficiary, not change or take off one.');
  if (after.length - kept > touched && !can('members.beneficiaries', 'add')) throw forbidden('You may change a beneficiary, not add one.');
}

async function takeMember(tx, memberId, user) {
  if (user.memberId === memberId) throw forbidden(ABOUT_TEXT, 'OWN_RECORD');
  const m = await repo.lockMember(memberId, tx.connection);
  if (!m || m.status === 'joined') throw notFound('That member is not there.');
  return m;
}

const auditList = (rows) => rows.map((r) => `${r.name} ${r.share}%`).join('; ') || 'Nobody';
const moved = () => conflict('Someone else changed these beneficiaries after you opened them. Load the page again.', 'STATUS_CHANGED');

/**
 * Sends the whole list for approval: body { rows, inForce, waiting, version }, the ids of the sets the person was
 * looking at (null for none) and the version of the waiting one. A list that already waits is changed, not doubled.
 */
async function save(memberId, body, user, actor, can) {
  return db.transaction(async (tx) => {
    const m = await takeMember(tx, memberId, user);
    const now = await repo.current(memberId, tx.connection);
    const next = await repo.waiting(memberId, tx.connection);
    if (toId(body && body.inForce) !== (now ? now.id : null) || toId(body && body.waiting) !== (next ? next.id : null)) throw moved();
    if (next && toId(body.version) !== next.version) throw moved();
    const rows = await readList(body, tx.connection);
    const inForce = now ? await repo.people([now.id], tx.connection) : [];
    const before = next ? await repo.people([next.id], tx.connection) : inForce;
    if (!rows.length && !inForce.length) throw validationError('Give at least one beneficiary.');
    if (rows.map(textOf).join() === before.map((r) => textOf(rowShape(r))).join()) throw validationError('Nothing was changed.');
    assertMay(can, before, rows);
    const setId = next ? next.id : await repo.insertSet(memberId, actor.userId, tx.connection);
    if (next) await repo.touchSet(setId, actor.userId, tx.connection);
    await repo.writePeople(setId, rows, tx.connection);
    await audit.record(tx, actor, {
      action: next ? 'UPDATE' : 'INSERT', table: 'beneficiary_sets', recordId: m.service_number,
      changes: [{ field: 'beneficiaries', from: auditList(before), to: auditList(rows) }, { field: 'status', from: next ? 'waiting' : null, to: 'waiting' }],
    });
    return { id: setId };
  }, { attempts: 3 });
}

// ---- the second person ----

async function takeWaiting(tx, memberId, body, user) {
  const m = await takeMember(tx, memberId, user);
  const set = await repo.waiting(memberId, tx.connection);
  if (!set || set.id !== toId(body && body.waiting) || set.version !== toId(body.version)) throw moved();
  return { m, set };
}

async function approve(memberId, body, user, actor) {
  return db.transaction(async (tx) => {
    const { m, set } = await takeWaiting(tx, memberId, body, user);
    if (set.entered_by === user.id || set.changed_by === user.id) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    const now = await repo.current(memberId, tx.connection);
    const before = now ? await repo.people([now.id], tx.connection) : [];
    const after = await repo.people([set.id], tx.connection);
    await repo.putInForce(set, actor.userId, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE', table: 'beneficiary_sets', recordId: m.service_number,
      changes: [{ field: 'in force', from: auditList(before), to: auditList(after) }, { field: 'status', from: 'waiting', to: 'approved' }],
    });
    return { id: set.id };
  }, { attempts: 3 });
}

async function reject(memberId, body, user, actor) {
  const reason = readReason(body && body.reason);
  return db.transaction(async (tx) => {
    const { m, set } = await takeWaiting(tx, memberId, body, user);
    await repo.reject(set.id, actor.userId, reason, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'beneficiary_sets', recordId: m.service_number, changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }] });
    return { id: set.id };
  }, { attempts: 3 });
}

module.exports = { get, history, save, approve, reject, OWN_TEXT, ABOUT_TEXT };
