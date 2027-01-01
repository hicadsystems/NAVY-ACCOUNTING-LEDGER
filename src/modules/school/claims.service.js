'use strict';

/*
 * Student Claims. A claim sets a sum aside for a student whose parent or sponsor has died, or for another reason given in
 * writing: the whole of it is a cost the day a second person grants it (S2), and it stands on the student's own account. The
 * student is then On Claim and is charged no premium until the last of it is paid out (deductions.service.js), and Active again from then.
 * One claim a student, ever: one that is used up stands still, and only one rejected or reversed makes room for another.
 *
 * It is undone by the opposite entry while no fee is paid from it. The school fees it pays are in deductions.service.js.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const excel = require('../../shared/excel');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, paging, readReason, searchText, toId } = require('../../shared/request');
const { can } = require('../../middleware/access');
const ledger = require('../ledger/ledger.api');
const accounts = require('./accounts.service');
const accountsRepo = require('./accounts.repo');
const papers = require('./papers');
const payments = require('./payments.service');
const repo = require('./claims.repo');
const rules = require('./money.rules');
const setup = require('./setup.repo');
const students = require('./students.repo');
const terms = require('./terms.service');
const { LEVELS, SCHEME_NAME, STUDENT_STATUS, TERMS, nextSession, sessionOf, isSession } = require('./school.rules');

const SCREEN = 'school.claims';
const TABLE = 'school_claims';
const BASIS = Object.freeze({ died: 'The parent or sponsor has died', other: 'Another reason' });
const SHOW = Object.freeze({ standing: 'Waiting and Granted', over: 'No Longer on Claim', rejected: 'Rejected', all: 'All' });
const SHOWN = 100;
const kobo = (text) => money.parse(text || '0.00');
const set = (field, to, from = null) => ({ field, from, to });
const record = (tx, actor, number, action, changes) => audit.record(tx, actor, { action, table: TABLE, recordId: number, changes });

// ---- what may be claimed ----

/** Why this student cannot have a claim now, or null. `claim` is the one that waits or stands. */
function refusal(s, claim) {
  if (claim && claim.status === 'granted' && kobo(claim.claim_left) === 0n) return `${s.full_name} has had a claim, ${claim.number}, and it is used up. A student has one claim, ever.`;
  if (claim) return `${s.full_name} already has a claim, ${claim.number}. A student has one claim.`;
  if (s.status === 'left') return `${s.full_name} is inactive.`;
  return s.status === 'on_claim' ? `${s.full_name} is on claim already.` : null;
}
const sumFor = async (level, conn = null) => {
  const a = await setup.amountFor('claim', clock.today().slice(0, 7).replace('-', ''), conn);
  if (!a) throw conflict('No claim sum is approved for this month. Enter it under School Administration, Amounts.', 'NO_AMOUNT');
  return a[`${level}_amount`];
};
function readWhy(body) {
  const basis = Object.prototype.hasOwnProperty.call(BASIS, String(body && body.basis)) ? body.basis : null;
  if (!basis) throw validationError('Choose why the student is eligible.', { basis: 'Choose why the student is eligible.' });
  const reason = basis === 'died' && !String((body && body.reason) ?? '').trim() ? BASIS.died : readReason(body.reason);
  return { basis, reason };
}
async function insert(tx, actor, desk, rows) {
  let last = desk.claims;
  const made = [];
  for (const row of rows) {
    last += 1;
    const number = `SCL-${String(last).padStart(4, '0')}`;
    const id = await repo.insertClaim({ number, ...row.values, entered_by: actor.userId, created_by: actor.userId }, tx.connection);
    await record(tx, actor, number, 'INSERT', [set('student', `${row.student.full_name}, ${row.student.reg_number}`), set('amount', row.values.amount), set('reason', row.values.reason), ...(row.values.file_name ? [set('file', row.values.file_name)] : []), set('status', 'waiting')]);
    made.push({ id, number });
  }
  await accountsRepo.updateDesk({ claims: last }, tx.connection);
  return made;
}

/** What the form shows of a student before it is sent: { amount, refusal, ... }. */
async function propose(rawStudent) {
  const s = toId(rawStudent) ? await students.find(toId(rawStudent)) : null;
  if (!s) throw notFound('That student is not here.');
  const why = refusal(s, await repo.ofStudent(s.id));
  return { id: s.id, name: s.full_name, regNumber: s.reg_number, school: s.school_name, class: s.class_name, level: LEVELS[s.level], status: STUDENT_STATUS[s.status], amount: why ? null : await sumFor(s.level), refusal: why };
}

/** body: { studentId, basis, reason }. */
async function enter(body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { desk } = await accounts.hold(tx);
    const term = await terms.present(conn);
    const s = toId(body && body.studentId) ? await students.find(toId(body.studentId), conn, true) : null;
    if (!s) throw validationError('Choose the student from the list.', { studentId: 'Choose the student from the list.' });
    const no = refusal(s, await repo.ofStudent(s.id, conn));
    if (no) throw conflict(no, 'NOT_ELIGIBLE', { studentId: no });
    const why = readWhy(body);
    const values = { student_id: s.id, school_id: s.school_id, class_id: s.class_id, term_id: term.id, ...why, amount: await sumFor(s.level, conn) };
    return (await insert(tx, actor, desk, [{ student: s, values }]))[0];
  });
}

// ---- Claim Upload ----

const COLUMNS = [
  { key: 'reg', header: 'Reg_Number', width: 20, required: true, text: true, aliases: ['REG_NUMBER', 'RegNumber', 'Registration Number'], accepts: 'The student’s registration number, once in the file.', example: 'WS/0001' },
  { key: 'cls', header: 'Class', width: 16, required: true, text: true, accepts: 'The class the student is in.' },
  { key: 'school', header: 'School', width: 30, required: true, text: true, aliases: ['SchoolName', 'School Name'], accepts: 'The school the student is in. Its code is taken too.' },
  { key: 'session', header: 'session', width: 14, required: true, text: true, accepts: 'The school session, as 2026/2027.' },
  { key: 'term', header: 'term', width: 16, required: true, text: true, accepts: 'First Term, Second Term or Third Term; 1, 2 and 3 are taken too.' },
];
const NOTES = [
  ['The amount', 'It is not in the file: it follows the level of the student’s school.'],
  ['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.'],
];
async function template() {
  const [all, classes] = await Promise.all([setup.allSchools(), setup.classes()]);
  const now = clock.today();
  const session = sessionOf(now);
  const own = {
    school: { list: { title: 'School', only: false, values: all.filter((s) => s.is_active).map((s) => [s.name, s.code]) }, example: all.length ? all[0].name : '' }, cls: { list: { title: 'Class', values: classes.filter((c) => c.is_active).map((c) => [c.name, LEVELS[c.level]]) }, example: classes.length ? classes[0].name : '' },
    session: { list: { title: 'Session', only: false, values: [session, nextSession(session)] }, example: session }, term: { list: { title: 'Term', only: false, values: Object.values(TERMS) }, example: TERMS[1] },
  };
  const buffer = await excel.buildTemplateWorkbook('Claims', COLUMNS.map((c) => ({ ...c, ...own[c.key] })), NOTES, { title: 'Claim Upload', about: [['Scheme', SCHEME_NAME]] });
  return { buffer, fileName: 'NAVY-LEDGER_claim-upload_template.xlsx' };
}
const readTerm = (text) => { const t = text.toLowerCase().replace(/\s*term$/, ''); return { 1: 1, first: 1, '1st': 1, 2: 2, second: 2, '2nd': 2, 3: 3, third: 3, '3rd': 3 }[t] || null; };
async function readFile(file, conn = null) {
  const rows = await payments.sheetOf(file, COLUMNS, 'claims');
  payments.checkNumbers(rows);
  const found = await repo.students([...new Set(rows.map((r) => r.reg_key).filter(Boolean))], conn);
  const claims = await repo.live([...found.values()].map((s) => s.id), conn);
  const known = new Map((await terms.list()).map((t) => [`${t.session} ${t.term}`, t]));
  const amounts = {};
  for (const level of Object.keys(LEVELS)) amounts[level] = await sumFor(level, conn);
  for (const r of rows) {
    const s = found.get(r.reg_key);
    r.student = s || null;
    if (!s) { if (r.reg_key) r.wrong.push('No student has this registration number.'); } else {
      const no = refusal(s, claims.get(s.id));
      if (no) r.wrong.push(no);
      if (![s.school_name.toLowerCase(), s.school_code.toLowerCase()].includes(r.school.toLowerCase())) r.wrong.push(`The student is not at ${r.school || 'a school the row names'}.`);
      else if (s.class_name.toLowerCase() !== r.cls.toLowerCase()) r.wrong.push(`The student is not in ${r.cls || 'a class the row names'}.`);
      r.amount = amounts[s.level];
    }
    const session = r.session.replace(/\s/g, '').replace('-', '/');
    const term = readTerm(r.term);
    if (!isSession(session) || !term) r.wrong.push('The session and term are needed.');
    else {
      r.of = known.get(`${session} ${term}`);
      if (!r.of) r.wrong.push(`${TERMS[term]} ${session} was not started.`);
    }
  }
  return rows;
}
function answer(file, rows) {
  const wrong = rows.filter((r) => r.wrong.length);
  return {
    ok: !wrong.length, file: file.originalname, count: rows.length, errorCount: wrong.length, total: wrong.length ? null : money.toDecimal(rules.sum(rows.map((r) => kobo(r.amount)))),
    rows: (wrong.length ? wrong : rows).slice(0, SHOWN).map((r) => ({ row: r.number, regNumber: r.reg, name: r.student ? r.student.full_name : null, school: r.school, class: r.cls, amount: r.student ? r.amount : null, wrong: r.wrong })),
  };
}
const check = async (file) => answer(file, await readFile(file));
/** Every claim of the file is sent, or none; each is then approved on its own. body: { basis, reason }, the same for all of it. */
async function save(file, body, actor) {
  const why = readWhy(body);
  return ledger.transaction(async (tx) => {
    const { desk } = await accounts.hold(tx);
    const rows = await readFile(file, tx.connection);
    if (rows.some((r) => r.wrong.length)) return { saved: 0, ...answer(file, rows) };
    const name = payments.plain(file.originalname).slice(0, 200) || 'File';
    const made = await insert(tx, actor, desk, rows.map((r) => ({ student: r.student, values: { student_id: r.student.id, school_id: r.student.school_id, class_id: r.student.class_id, term_id: r.of.id, origin: 'file', file_name: name, ...why, amount: r.amount } })));
    return { ok: true, saved: made.length };
  });
}

// ---- the second person ----

async function linesToPost(c, set_, conn) {
  const have = await accountsRepo.opened(set_.claim_main_id, 'student_id', [c.student_id], conn);
  const own = have.has(c.student_id) ? { accountId: have.get(c.student_id) } : { code: `${set_.claim_code}, new`, name: `Claim: ${c.reg_number} ${c.full_name}` };
  return rules.claimLines({ cost: { accountId: set_.cost_account_id } }, own, kobo(c.amount), c.number);
}
/** Puts a student's standing where the claim has it, with the line of history. */
async function putStudent(s, status, what, reason, by, conn) {
  if (s.status !== status) await students.update(s.id, { status }, conn);
  await students.addEvent(s.id, { kind: 'claim', on: clock.today(), what, reason, by }, conn);
}

/** body: { version, seen }. */
async function approve(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const c = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(c, actor);
    const s = await students.find(c.student_id, conn, true);
    papers.assertNotOwnChild(user, [s.member_id]);
    const no = refusal(s, null);
    if (no) throw conflict(`${no} Reject the claim.`, 'NOT_ELIGIBLE');
    const to = await accounts.toPost(tx, body && body.seen);
    const accountId = (await accounts.claimAccounts(tx, actor, to.set, [{ id: s.id, name: s.full_name, reg: s.reg_number }])).get(s.id);
    const doc = await accounts.post(tx, actor, to.set, {
      reference: c.number, narration: `Claim granted: ${s.full_name}, ${s.reg_number}`, sourceKey: `school:claim:${c.id}`, enteredBy: c.entered_by, enteredAt: c.entered_at,
      lines: rules.claimLines({ cost: { accountId: to.set.cost_account_id } }, { accountId }, kobo(c.amount), c.number),
    });
    await papers.write(TABLE, c.id, { ...papers.approved(actor, doc, 'granted'), account_id: accountId }, conn);
    await putStudent(s, 'on_claim', `Claim ${c.number} granted`, c.reason, actor.userId, conn);
    await record(tx, actor, c.number, 'UPDATE', [set('status', 'granted', 'waiting'), set('document', doc.number), set('student', 'On Claim', STUDENT_STATUS[s.status])]);
    return { id: c.id, number: doc.number };
  });
}
async function reject(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const c = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(c, actor);
    const reason = await papers.reject(tx, actor, TABLE, c, body && body.reason, { live_student_id: null });
    await record(tx, actor, c.number, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: c.id };
  });
}

// ---- undoing it ----

async function blocked(c, conn = null) {
  if (c.status !== 'granted') return 'Only a claim that is granted is reversed.';
  if (!c.document_id) return 'This claim was brought in with the opening balances, so there is nothing of it to reverse.';
  return (await repo.deductionsOn(c.id, conn)) ? 'School fees were paid from this claim, or wait to be. Reverse or reject those first, the last one first.' : null;
}
async function askReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const c = await papers.take(tx, TABLE, rawId, body && body.version);
    const why = await blocked(c, tx.connection);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const reason = await papers.askReversal(tx, actor, TABLE, c, body && body.reason);
    await record(tx, actor, c.number, 'UPDATE', [set('reversal', 'waiting'), set('reason', reason)]);
    return { id: c.id };
  });
}
async function approveReversal(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const c = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertReversal(c, actor);
    const s = await students.find(c.student_id, conn, true);
    papers.assertNotOwnChild(user, [s.member_id]);
    const why = await blocked(c, conn);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const doc = await papers.postReversal(tx, actor, (await accounts.toPost(tx, body && body.seen)).set, c);
    await papers.write(TABLE, c.id, { ...papers.reversed(actor, doc), live_student_id: null }, conn);
    // one who left meanwhile stays out; only the standing the claim gave is taken away
    await putStudent(s, s.status === 'on_claim' ? 'active' : s.status, `Claim ${c.number} reversed`, c.reversal_reason, actor.userId, conn);
    await record(tx, actor, c.number, 'UPDATE', [set('status', 'reversed', 'granted'), set('document', doc.number)]);
    return { id: c.id, number: doc.number };
  });
}
async function refuseReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const c = await papers.take(tx, TABLE, rawId, body && body.version);
    const reason = await papers.refuseReversal(tx, actor, TABLE, c, body && body.reason);
    await record(tx, actor, c.number, 'UPDATE', [set('reversal', 'refused', 'waiting'), set('reason', reason)]);
    return { id: c.id };
  });
}

// ---- the lists and the page of one ----

const claimShape = (c) => ({
  id: c.id, number: c.number, studentId: c.student_id, name: c.full_name, regNumber: c.reg_number, studentStatus: STUDENT_STATUS[c.student_status], schoolId: c.now_school_id, school: c.now_school, class: c.now_class, claimedSchool: c.school_name, claimedClass: c.class_name, level: LEVELS[c.level],
  amount: c.amount, usedBefore: c.used_before, paidOut: money.toDecimal(kobo(c.used_before) + kobo(c.paid_out)), left: c.claim_left, usedUp: c.status === 'granted' && kobo(c.claim_left) === 0n,
  basis: BASIS[c.basis], reason: c.reason, file: c.file_name, origin: c.origin, termLabel: c.session ? rules.termLabel(c) : null, status: c.status, reversalWaits: papers.undoing(c), enteredAt: c.entered_at,
});
const readList = (query) => ({ show: Object.prototype.hasOwnProperty.call(SHOW, String(query.show)) ? query.show : 'standing', onClaim: query.onClaim === '1', schoolId: toId(query.schoolId), q: searchText(query.q) });
async function list(query) {
  const f = readList(query);
  const c = await repo.countClaims(f);
  const p = paging(c.n, query.page);
  return { ...p, rows: (await repo.claims(f, { limit: PAGE_SIZE, offset: p.offset })).map(claimShape), meta: { left: c.claim_left } };
}
/** Each fee paid from a claim, with what was used before the program first. */
async function history(c) {
  const before = kobo(c.used_before) > 0n ? [{ date: null, voucher: 'Brought in', deductionId: null, session: null, term: null, termLabel: 'Before the program', amount: c.used_before, school: null, remark: '' }] : [];
  return [...before, ...(await repo.paidFrom(c.id)).map((r) => ({ date: r.document_date, voucher: r.voucher, deductionId: r.deduction_id, session: r.session, term: r.term, termLabel: rules.termLabel(r), amount: r.amount, school: r.school_name, remark: r.remark }))];
}
async function get(rawId, user) {
  const c = toId(rawId) ? await repo.findClaim(toId(rawId)) : null;
  if (!c) throw notFound('That claim is not here.');
  const told = papers.told(c, user);
  const s = await accounts.standing();
  const waits = c.status === 'waiting';
  const undo = c.status === 'granted' && !told.reversalWaits ? await blocked(c) : null;
  return {
    ...claimShape(c), ...told, aboutMe: !!user.memberId && c.member_id === user.memberId, seen: s.seen, month: accounts.monthOf(s.open), notPosted: waits || told.reversalWaits ? s.problem : null,
    posting: waits && s.set ? await accounts.shown(await linesToPost(c, s.set)) : [], paid: c.status === 'granted' ? await history(c) : [],
    can: { reverse: c.status === 'granted' && !told.reversalWaits && !undo && can(user, SCREEN, 'add'), blocked: undo },
  };
}
/** Claim Status: the claim of one student and each fee paid from it; claim is null when there is none that waits or stands. */
async function ofStudent(rawStudent) {
  const s = toId(rawStudent) ? await students.find(toId(rawStudent)) : null;
  if (!s) throw notFound('That student is not here.');
  const c = await repo.ofStudent(s.id);
  return { student: { id: s.id, name: s.full_name, regNumber: s.reg_number, school: s.school_name, class: s.class_name, status: STUDENT_STATUS[s.status] }, claim: c ? claimShape(c) : null, paid: c && c.status === 'granted' ? await history(c) : [] };
}
async function options() {
  const [now, waits, onClaim] = [await terms.list(), await repo.waiting(), await repo.schoolsOnClaim()];
  const present = now.find((t) => t.status === 'current') || null;
  return { terms: now, present, basis: BASIS, show: SHOW, waiting: waits, schools: onClaim.map((s) => ({ id: s.id, name: s.name, level: LEVELS[s.level], students: s.n })) };
}

module.exports = { TABLE, SHOW, propose, enter, template, check, save, approve, reject, askReversal, approveReversal, refuseReversal, list, readList, get, ofStudent, options, claimShape };
