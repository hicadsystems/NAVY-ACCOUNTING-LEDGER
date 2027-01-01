'use strict';

/*
 * Initiate Term and New Session Processing. What will move is shown first, with what stops it; one person sends it and
 * another starts it, once. A new term charges every active student by the amounts in force in the month it starts; a new
 * session also moves each student up a class, and those of the last class leave as Graduated. A student on claim moves up
 * and is not charged (S7).
 *
 * Money held of a student who is charged is put to the new charge in the same document, up to the charge, the oldest first;
 * what is above it stays held. A student who is not charged keeps it.
 *
 * It is undone whole, the last one first, and only while nothing was done in it: its uploads, claims and deductions are
 * reversed before it. Then the charges no longer count, the money held is held again, the classes are put back and the term
 * before is the present one.
 */
const crypto = require('crypto');
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { conflict, validationError } = require('../../shared/errors');
const { toId } = require('../../shared/request');
const { can } = require('../../middleware/access');
const ledger = require('../ledger/ledger.api');
const accounts = require('./accounts.service');
const accountsRepo = require('./accounts.repo');
const heldRepo = require('./held.repo');
const papers = require('./papers');
const repo = require('./terms.repo');
const rules = require('./money.rules');
const setup = require('./setup.repo');
const { TERMS, LEVELS, PARENT_STATUSES, BOARDING, isSession } = require('./school.rules');

const SCREEN = 'school.terms';
const TABLE = 'school_terms';
const FEES_OF_A_TERM = Object.keys(LEVELS).length * Object.keys(PARENT_STATUSES).length * Object.keys(BOARDING).length;
const NONE = 'Start the first term under School Administration, Initiate Term.';
const monthOf = (day) => day.slice(0, 7).replace('-', '');
const count = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const jobOf = (kind) => (kind === 'session' ? 'New Session Processing' : 'Initiate Term');

const termShape = (t) => ({ id: t.id, session: t.session, term: t.term, label: rules.termLabel(t), starts: t.starts_on, status: t.status, kind: t.kind });

/** The present term, or a refusal that says where the first is started. */
async function present(conn = null) {
  const t = await repo.current(conn);
  if (!t) throw conflict(`There is no term yet. ${NONE}`, 'NO_TERM');
  return t;
}
/** A term that counts, by id; the present one without one. */
async function chosen(rawId, conn = null) {
  if (!rawId) return present(conn);
  const t = toId(rawId) ? await repo.find(toId(rawId), conn) : null;
  if (!t || !['current', 'past'].includes(t.status)) throw validationError('Choose the term from the list.', { term: 'Choose the term from the list.' });
  return t;
}
const list = async () => (await repo.live()).map(termShape);

// ---- what would move ----

/** Every class with the one after it in its level, or null: Map(id -> { row, next }). */
async function ladder(conn) {
  const rows = await setup.classes(conn);
  return new Map(rows.map((c) => [c.id, { row: c, next: rows.find((x) => x.level === c.level && x.is_active && x.position > c.position) || null }]));
}

/** What money held pays of the new charges; `chargeOf` a row of it is what its student is charged, or null for one who is not. */
async function heldFor(chargeOf, conn) {
  const ready = (await heldRepo.ready(conn)).filter((h) => chargeOf(h) !== null);
  const uses = rules.putHeld(new Map(ready.map((h) => [h.student_id, money.parse(chargeOf(h))])), ready);
  const by = (key) => uses.reduce((m, u) => m.set(u.from[key], (m.get(u.from[key]) || 0n) + u.amount), new Map());
  return {
    students: by('student_id').size, schools: by('school_id'), accounts: [...by('account_id')].map(([id, amount]) => ({ id, amount })).sort((a, b) => a.id - b.id),
    uses: uses.map(({ from, amount }) => ({ studentId: from.student_id, lineId: from.line_id, broughtId: from.brought_id, accountId: from.account_id, amount: money.toDecimal(amount) })),
  };
}

/**
 * What starting `next` on `starts` would do: { schools: [{ id, name, level, students, each, total, fromHeld, toPay }], classes, charged, total, moved, graduated,
 * held: { students, total, accounts: [{ id, amount }], uses }, toPay, problem }. `uses` says which money held pays which student's charge.
 * `next.kind` 'session' moves the classes too.
 */
async function plan(next, starts, conn = null) {
  const [heads, classes, amount] = [await repo.headcount(conn), await ladder(conn), await setup.amountFor('charge', monthOf(starts), conn)];
  const session = next.kind === 'session';
  const leaves = (h) => session && !classes.get(h.class_id).next;
  const schools = new Map();
  const moves = new Map();
  let moved = 0;
  let graduated = 0;
  for (const h of heads) {
    if (session) {
      const { row, next: up } = classes.get(h.class_id);
      const m = moves.get(row.id) || { level: row.level, position: row.position, from: row.name, to: up ? up.name : 'Leaves: Graduated', students: 0 };
      m.students += h.n;
      moves.set(row.id, m);
      if (up) moved += h.n; else graduated += h.n;
    }
    if (h.status !== 'active' || leaves(h) || !amount) continue;
    const s = schools.get(h.school_id) || { id: h.school_id, name: h.school_name, level: h.level, students: 0, each: amount[`${h.level}_amount`] };
    s.students += h.n;
    schools.set(h.school_id, s);
  }
  const held = await heldFor((h) => (leaves(h) || !amount ? null : amount[`${h.level}_amount`]), conn);
  const rows = [...schools.values()].map((s) => {
    const [total, fromHeld] = [money.parse(s.each) * BigInt(s.students), held.schools.get(s.id) || 0n];
    return { ...s, total: money.toDecimal(total), fromHeld: money.toDecimal(fromHeld), toPay: money.toDecimal(total - fromHeld) };
  });
  const sumOf = (key) => money.toDecimal(rules.sum(rows.map((s) => money.parse(s[key]))));
  return {
    schools: rows, charged: rows.reduce((t, s) => t + s.students, 0), total: sumOf('total'), toPay: sumOf('toPay'), held: { students: held.students, total: sumOf('fromHeld'), accounts: held.accounts, uses: held.uses },
    classes: [...moves.values()].sort((a, b) => a.level.localeCompare(b.level) || a.position - b.position).map(({ from, to, students }) => ({ from, to, students })), moved, graduated,
    problem: amount ? null : `No termly charge is approved for ${periods.label(monthOf(starts))}. Enter it under Amounts.`,
    amount, next: [...classes.values()].map((c) => [c.row.id, c.next ? c.next.id : null]),
  };
}

/** What must be so before the next term starts. `at` names the tab where each is put right. */
async function checks(now, next, conn = null) {
  const found = await repo.open(now ? now.id : 0, conn);
  const fees = FEES_OF_A_TERM - (await setup.fees({ session: next.session, term: next.term }, conn)).length;
  const test = (ok, title, detail, at) => ({ ok, title, detail: ok ? 'Done.' : detail, at });
  const before = now ? [
    test(!found.uploads, 'Every payment upload is posted', `${count(found.uploads, 'upload is', 'uploads are')} still being settled or waiting for approval.`, ['payments', 'update', 'Payment Update']),
    test(!found.unpaid, `Every ${TERMS[now.term]} charge is paid or recorded as a defaulter`, `${count(found.unpaid, 'charge is', 'charges are')} neither, in ${count(found.unpaid_schools, 'school')}.`, ['payments', 'uploads', 'Payment Upload']),
    test(!found.claims, 'No claim is waiting for approval', `${count(found.claims, 'claim is', 'claims are')} waiting.`, ['claims', 'claims', 'Claim Payment Proposal']),
    test(!found.deductions, 'No fee deduction is waiting for approval', `${count(found.deductions, 'deduction is', 'deductions are')} waiting.`, ['claims', 'deductions', 'Claim School Reimbursement']),
  ] : [];
  return [...before, test(!fees, `School fees are entered for ${rules.termLabel(next)}`, `${count(fees, 'group has', 'groups have')} no fee.`, ['admin', 'fees', 'School Fee'])];
}

/** The lines the start would post, for the page. */
async function posting(set, p, next, conn = null) {
  if (!set || !p.schools.length) return [];
  const have = await accountsRepo.opened(set.due_main_id, 'school_id', p.schools.map((s) => s.id), conn);
  const account = (s) => (have.has(s.id) ? { accountId: have.get(s.id) } : { code: `${set.due_code}, new`, name: `Premiums Due: ${s.name}` });
  return accounts.shown([
    ...rules.chargeLines(p.schools.map((s) => ({ amount: money.parse(s.total), account: account(s) })), { accountId: set.premium_account_id }, rules.termLabel(next)),
    ...rules.heldLines(p.held.accounts.map((a) => ({ amount: a.amount, account: { accountId: a.id } })), p.schools.filter((s) => s.fromHeld !== '0.00').map((s) => ({ amount: money.parse(s.fromHeld), account: account(s) }))),
  ], conn);
}
/** What is approved is what was shown: the accounts, the open month, the figures, and which money held pays which charge. */
const seenOf = (standing, p) => `${standing.seen}:${p.charged}:${p.total}:${p.moved}:${p.graduated}:${p.held.students}:${p.held.total}:${crypto.createHash('sha256').update(JSON.stringify([p.schools.map((s) => [s.id, s.total, s.fromHeld]), p.held.uses])).digest('hex').slice(0, 16)}`;

// ---- the page ----

function dateProblem(now, starts) {
  if (now && starts <= now.starts_on) return 'The new term must start after the present one.';
  const year = `${Number.parseInt(clock.today().slice(0, 4), 10) + 1}${clock.today().slice(4)}`;
  return starts > year ? 'This is more than a year from today.' : null;
}
const bare = ({ schools, charged, total, toPay, held, classes, moved, graduated, problem }) => ({ schools, charged, total, toPay, held: { students: held.students, total: held.total }, classes, moved, graduated, problem });

async function preview(now, next, starts, conn = null) {
  const [p, tests, standing] = [await plan(next, starts, conn), await checks(now, next, conn), await accounts.standing(conn)];
  return { ...bare(p), starts, checks: tests, lines: await posting(standing.set, p, next, conn), month: accounts.monthOf(standing.open), notPosted: standing.problem, seen: seenOf(standing, p) };
}

/** The terms, the one that waits with all it would do, and what comes next. */
async function overview(user) {
  const [now, waits, history, rejected] = [await repo.current(), await repo.waiting(), await repo.history(), await repo.lastRejected()];
  const next = now ? rules.termAfter(now) : null;
  const waiting = waits ? { ...termShape(waits), job: jobOf(waits.kind), ...papers.told(history.find((t) => t.id === waits.id), user), ...(await preview(now, waits, waits.starts_on)) } : null;
  const undo = now && !waits ? await blocked(now) : 'A new term waits.';
  const standing = await accounts.standing();
  return {
    now: now ? termShape(now) : null, next: next ? { ...next, label: rules.termLabel(next), job: jobOf(next.kind) } : null, waiting, open: standing.seen, openMonth: accounts.monthOf(standing.open),
    rejected: rejected ? { label: rules.termLabel(rejected), ...papers.told(rejected, user) } : null,
    history: history.filter((t) => t.status !== 'waiting').map((t) => ({ ...termShape(t), charged: t.charged, total: t.charged_total, held: { students: t.held_students, total: t.held_total }, moved: t.moved, graduated: t.graduated, ...papers.told(t, user) })),
    can: { add: can(user, SCREEN, 'add'), reverse: !!now && !undo && can(user, SCREEN, 'add'), blocked: now && now.kind !== 'brought' && !waits ? undo : null },
  };
}

function readStart(raw) {
  const d = parseIsoDate(raw);
  if (!d.valid || !d.value) throw validationError('Give the date as dd/mm/yyyy.', { starts: 'Give the date as dd/mm/yyyy.' });
  return d.value;
}
/** The term asked for: what follows the present one, or for the first the one chosen. */
function readNext(now, body) {
  if (now) return rules.termAfter(now);
  const errors = {};
  const session = String((body && body.session) ?? '');
  const term = toId(body && body.term);
  if (!isSession(session)) errors.session = 'Choose the session.';
  if (!TERMS[term]) errors.term = 'Choose the term.';
  if (Object.keys(errors).length) throw validationError('Choose the first term.', errors);
  return { session, term, kind: 'first' };
}

/** Before it is sent: ?starts= (and &session= &term= for the first). `look`: what a new session would move, whatever term it is. */
async function propose(query) {
  const now = await repo.current();
  if (query.look === '1') {
    if (!now) throw conflict(`There is no term yet. ${NONE}`, 'NO_TERM');
    return bare(await plan({ session: now.session, term: 1, kind: 'session' }, clock.today()));
  }
  const next = readNext(now, query);
  const starts = readStart(query.starts);
  return { ...next, label: rules.termLabel(next), dateProblem: dateProblem(now, starts), ...(await preview(now, next, starts)) };
}

// ---- sending it and starting it ----

const record = (tx, actor, t, action, changes) => audit.record(tx, actor, { action, table: TABLE, recordId: rules.termLabel(t), changes });
const set = (field, to, from = null) => ({ field, from, to });
const heldSaid = (p) => (p.held.students ? [set('students whose money held pays', p.held.students), set('paid from money held', p.held.total)] : []);
const stopped = (list_) => list_.filter((c) => !c.ok).map((c) => c.detail).join(' ');

async function enter(body, actor) {
  try {
    return await ledger.transaction(async (tx) => {
      const conn = tx.connection;
      await accounts.hold(tx);
      const now = await repo.current(conn);
      const next = readNext(now, body);
      const starts = readStart(body && body.starts);
      const wrong = dateProblem(now, starts);
      if (wrong) throw validationError(wrong, { starts: wrong });
      if (await repo.waiting(conn)) throw conflict('A new term already waits for approval. Approve or reject it first.', 'ALREADY_WAITING');
      const p = await plan(next, starts, conn);
      const stop = p.problem || stopped(await checks(now, next, conn));
      if (stop) throw conflict(stop, 'CHECKS_FAIL');
      const id = await repo.insert({ session: next.session, term: next.term, starts_on: starts, kind: next.kind, from_term_id: now ? now.id : null, status: 'waiting', entered_by: actor.userId, created_by: actor.userId }, conn);
      await record(tx, actor, next, 'INSERT', [set('starts', starts), set('students charged', p.charged), set('charge', p.total), ...heldSaid(p), ...(next.kind === 'session' ? [set('students moved up', p.moved), set('students leaving', p.graduated)] : []), set('status', 'waiting')]);
      return { id };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('This term was started, or waits, already. Load the page again.', 'STATUS_CHANGED');
    throw err;
  }
}

/** body: { version, seen }. */
async function approve(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const t = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(t, actor);
    const to = await accounts.toPost(tx);
    const now = await repo.current(conn);
    if ((now ? now.id : null) !== t.from_term_id) throw conflict('The present term is another one now. Reject this and prepare it again.', 'CHECKS_FAIL');
    const p = await plan(t, t.starts_on, conn);
    if (p.problem || stopped(await checks(now, t, conn))) throw conflict('A check no longer passes. Reject this and prepare it again.', 'CHECKS_FAIL');
    if (seenOf(to, p) !== String((body && body.seen) ?? '')) throw conflict('What it posts changed after you opened this. Load the page again and look at it first.', 'WHAT_IS_POSTED_CHANGED');

    const day = clock.today();
    const label = rules.termLabel(t);
    if (t.kind === 'session') {
      await repo.keepMoves(t.id, p.next, actor.userId, conn);
      await repo.applyMoves(t.id, { day, by: actor.userId, session: t.session }, conn);
    }
    await accounts.schoolAccounts(tx, actor, to.set, p.schools);
    const made = p.charged ? await repo.charge(t.id, { mainId: to.set.due_main_id, primary: p.amount.primary_amount, secondary: p.amount.secondary_amount, by: actor.userId }, conn) : 0;
    const charged = await repo.charged(t.id, conn);
    const total = money.toDecimal(rules.sum(charged.map((c) => money.parse(c.total))));
    if (made !== p.charged || total !== p.total) throw conflict('The students changed while this was approved. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
    await heldRepo.use(t.id, p.held.uses, actor.userId, conn);
    const used = await heldRepo.used(t.id, conn);
    const by = (key) => [...used.reduce((m, u) => m.set(u[key], (m.get(u[key]) || 0n) + money.parse(u.total)), new Map())].map(([accountId, amount]) => ({ amount, account: { accountId } }));
    if (money.toDecimal(rules.sum(used.map((u) => money.parse(u.total)))) !== p.held.total) throw conflict('The money held changed while this was approved. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
    const doc = made ? await accounts.post(tx, actor, to.set, {
      reference: `CHG ${label}`, narration: `${label}: premiums charged to ${count(made, 'student')}`, sourceKey: `school:term:${t.id}`, enteredBy: t.entered_by, enteredAt: t.entered_at,
      lines: [
        ...rules.chargeLines(charged.map((c) => ({ amount: money.parse(c.total), account: { accountId: c.account_id } })), { accountId: to.set.premium_account_id }, label),
        ...rules.heldLines(by('held_id').sort((a, b) => a.account.accountId - b.account.accountId), by('due_id')),
      ],
    }) : null;
    if (now) await repo.setStatus(now.id, 'past', conn);
    await papers.write(TABLE, t.id, { ...papers.approved(actor, doc, 'current'), waiting_one: null, current_one: 1, charged: made, charged_total: total, held_students: p.held.students, held_total: p.held.total, moved: p.moved, graduated: p.graduated }, conn);
    await record(tx, actor, t, 'UPDATE', [set('status', 'current', 'waiting'), set('students charged', made), set('charge', total), ...heldSaid(p), ...(t.kind === 'session' ? [set('students moved up', p.moved), set('students left', p.graduated)] : []), ...(doc ? [set('document', doc.number)] : [])]);
    return { id: t.id, number: doc ? doc.number : null, charged: made, total, held: p.held.total };
  });
}

async function reject(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const t = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(t, actor);
    const reason = await papers.reject(tx, actor, TABLE, t, body && body.reason, { live_session: null, live_from_id: null, waiting_one: null });
    await record(tx, actor, t, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: t.id };
  });
}

// ---- undoing it ----

/** Why this term cannot be reversed now, or null. */
async function blocked(t, conn = null) {
  if (t.status !== 'current') return 'Only the present term is reversed: the last one first.';
  if (t.kind === 'brought') return 'This term was brought in with the old records, so there is nothing of it to reverse.';
  const done = await repo.doneIn(t.id, conn);
  const left = [[done.uploads, 'payment upload'], [done.claims, 'claim'], [done.deductions, 'fee deduction']].filter(([k]) => k).map(([k, what]) => count(k, what));
  if (left.length || done.paid) return `${left.join(', ') || 'A payment'} of this term still ${left.length === 1 && left[0].startsWith('1 ') ? 'stands' : 'stand'}. Reverse what was done in it first, the last one first.`;
  const other = t.kind === 'session' ? await repo.changedSince(t.id, conn) : null;
  return other ? `${other.full_name}, ${other.reg_number}, was changed after the new session. Put the class or the status back first.` : null;
}

async function askReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const t = await papers.take(tx, TABLE, rawId, body && body.version);
    const why = (await repo.waiting(tx.connection)) ? 'A new term waits for approval. Reject it first.' : await blocked(t, tx.connection);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const reason = await papers.askReversal(tx, actor, TABLE, t, body && body.reason);
    await record(tx, actor, t, 'UPDATE', [set('reversal', 'waiting'), set('reason', reason)]);
    return { id: t.id };
  });
}

/** body: { version, seen }: seen is the accounts and the open month shown. */
async function approveReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const t = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertReversal(t, actor);
    const why = (await repo.waiting(conn)) ? 'A new term waits for approval. Reject it first.' : await blocked(t, conn);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const doc = t.document_id ? await papers.postReversal(tx, actor, (await accounts.toPost(tx, body && body.seen)).set, t) : null;
    if (t.kind === 'session') await repo.putBack(t.id, { day: clock.today(), by: actor.userId, session: t.session }, conn);
    await heldRepo.putBack(t.id, conn);
    await repo.endCharges(t.id, conn);
    await papers.write(TABLE, t.id, { ...papers.reversed(actor, doc), live_session: null, live_from_id: null, current_one: null }, conn);
    if (t.from_term_id) await repo.setStatus(t.from_term_id, 'current', conn);
    await record(tx, actor, t, 'UPDATE', [set('status', 'reversed', 'current'), ...(t.held_students ? [set('held again', t.held_total)] : []), ...(doc ? [set('document', doc.number)] : [])]);
    return { id: t.id, number: doc ? doc.number : null };
  });
}

async function refuseReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const t = await papers.take(tx, TABLE, rawId, body && body.version);
    const reason = await papers.refuseReversal(tx, actor, TABLE, t, body && body.reason);
    await record(tx, actor, t, 'UPDATE', [set('reversal', 'refused', 'waiting'), set('reason', reason)]);
    return { id: t.id };
  });
}

module.exports = { TABLE, present, chosen, list, termShape, overview, propose, enter, approve, reject, askReversal, approveReversal, refuseReversal, plan, checks };
