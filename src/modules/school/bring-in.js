'use strict';

/*
 * What stood before the program: a term, what a student was charged in it and had paid, a claim with what was used of it, and
 * money held of a student, which pays their next charge like any other. For the load of the old records (WP11) and the demo's; no page has it, and nothing here posts. The opening balances
 * must hold the same on the same accounts: toOpen() says which and how much, and the check names what does not agree.
 *
 * In the caller's transaction, in this order, once the school's accounts are approved:
 *   term(tx, actor, { session, term, startsOn, current })                                  { id }
 *   charges(tx, actor, { termId, rows: [{ studentId, amount, paid, defaulter: { on, reason } | null }] })
 *   claim(tx, actor, { studentId, basis, reason, amount, usedBefore, termId })             { id, number }
 *   held(tx, actor, { rows: [{ studentId, amount, reason, accountId }] })                  money held of a student; accountId: the one chosen now without it
 *   toOpen(conn)                                                                           [{ accountId, code, name, debit, credit }]
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const db = require('../../db');
const { conflict } = require('../../shared/errors');
const accounts = require('./accounts.service');
const accountsRepo = require('./accounts.repo');
const checkRepo = require('./check.repo');
const heldRepo = require('./held.repo');
const claims = require('./claims.repo');
const rules = require('./money.rules');
const students = require('./students.repo');
const terms = require('./terms.repo');

const set = (field, to, from = null) => ({ field, from, to });
const byIds = (ids, conn) => db.query('SELECT s.id, s.school_id, h.name AS school_name FROM school_students s JOIN school_schools h ON h.id = s.school_id WHERE s.id IN (?)', [ids], conn);

async function begin(tx) {
  const held = await accounts.hold(tx);
  if (!held.set) throw conflict(accounts.NOT_SET, 'ACCOUNTS_NOT_SET');
  return held;
}

async function term(tx, actor, v) {
  await begin(tx);
  const id = await terms.insert({ session: v.session, term: v.term, starts_on: v.startsOn, kind: 'brought', status: v.current ? 'current' : 'past', created_by: actor.userId }, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_terms', recordId: rules.termLabel(v), changes: [set('brought in', 'with the old records'), set('starts', v.startsOn)] });
  return { id };
}

async function charges(tx, actor, { termId, rows }) {
  const conn = tx.connection;
  const { set: at } = await begin(tx);
  if (!rows.length) return;
  const of = new Map((await byIds(rows.map((r) => r.studentId), conn)).map((s) => [s.id, s]));
  const schools = [...new Map([...of.values()].map((s) => [s.school_id, { id: s.school_id, name: s.school_name }])).values()];
  const accountOf = await accounts.schoolAccounts(tx, actor, at, schools);
  for (let i = 0; i < rows.length; i += 500) {
    await db.query(
      'INSERT INTO school_charges (term_id, student_id, school_id, account_id, origin, amount, paid, brought_paid, defaulter_on, defaulter_reason, created_by) VALUES ?',
      [rows.slice(i, i + 500).map((r) => {
        const s = of.get(r.studentId);
        return [termId, r.studentId, s.school_id, accountOf.get(s.school_id), 'brought', r.amount, r.paid || '0.00', r.paid || '0.00', r.defaulter ? r.defaulter.on : null, r.defaulter ? r.defaulter.reason : null, actor.userId];
      })],
      conn
    );
  }
  const total = money.toDecimal(rules.sum(rows.map((r) => money.parse(r.amount))));
  await db.query('UPDATE school_terms SET charged = charged + ?, charged_total = charged_total + ? WHERE id = ?', [rows.length, total, termId], conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_charges', recordId: `term ${termId}`, changes: [set('brought in', `${rows.length} charges`), set('total', total)] });
}

async function claim(tx, actor, v) {
  const conn = tx.connection;
  const { desk, set: at } = await begin(tx);
  const s = await students.find(v.studentId, conn, true);
  const number = `SCL-${String(desk.claims + 1).padStart(4, '0')}`;
  const accountId = (await accounts.claimAccounts(tx, actor, at, [{ id: s.id, name: s.full_name, reg: s.reg_number }])).get(s.id);
  const id = await claims.insertClaim({
    number, student_id: s.id, school_id: s.school_id, class_id: s.class_id, term_id: v.termId || null, origin: 'brought', basis: v.basis || 'other', reason: v.reason, amount: v.amount, used_before: v.usedBefore || '0.00', account_id: accountId, status: 'granted', created_by: actor.userId,
  }, conn);
  await accountsRepo.updateDesk({ claims: desk.claims + 1 }, conn);
  if (s.status === 'active' && money.parse(v.amount) > money.parse(v.usedBefore || '0.00')) await students.update(s.id, { status: 'on_claim' }, conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_claims', recordId: number, changes: [set('brought in', 'with the old records'), set('student', `${s.full_name}, ${s.reg_number}`), set('amount', v.amount), set('used before', v.usedBefore || '0.00')] });
  return { id, number };
}

async function held(tx, actor, { rows }) {
  const { set: at } = await begin(tx);
  if (!rows.length) return;
  const known = new Set((await byIds(rows.map((r) => r.studentId), tx.connection)).map((s) => s.id));
  if (!rows.every((r) => known.has(r.studentId))) throw conflict('Money held is brought in for a student who is here.', 'NO_STUDENT');
  await heldRepo.bring(rows.map((r) => ({ studentId: r.studentId, accountId: r.accountId || at.held_account_id, amount: r.amount, reason: r.reason })), actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_held_brought', recordId: 'School', changes: [set('brought in', `money held, students: ${new Set(rows.map((r) => r.studentId)).size}`), set('total', money.toDecimal(rules.sum(rows.map((r) => money.parse(r.amount)))))] });
}

/** What the opening balances must hold for what was brought in and stands: a debit for each school, a credit for each student on claim and for money held. */
async function toOpen(conn = null) {
  const kept = (await heldRepo.standing(conn)).filter((r) => r.standing !== '0.00').map((r) => ({ accountId: r.account_id, code: r.code, name: r.name, debit: '0.00', credit: r.standing }));
  return [...(await checkRepo.standing(conn)).filter((r) => r.standing !== '0.00').map((r) => ({ accountId: r.account_id, code: r.code, name: r.name, debit: r.whose === 'school' ? r.standing : '0.00', credit: r.whose === 'school' ? '0.00' : r.standing })), ...kept];
}

module.exports = { term, charges, claim, held, toOpen };
