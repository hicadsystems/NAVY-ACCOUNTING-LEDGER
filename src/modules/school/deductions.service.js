'use strict';

/*
 * School fees paid out of claims, two ways (S3). Claim School Reimbursement takes a school and a voucher number, and from
 * the claim of each student there the term's fee, once a term. Reimbursement Upload takes a file with an amount for each
 * student. Neither ever takes more than is left of a claim, what already waits for approval counted (S4). A second person
 * approves, and it is paid from the bank and taken from each claim at once. A student whose claim it takes the last of is Active
 * again at once, and is charged from the next term that starts; the reversal puts them back On Claim, while no term has charged them.
 */
const crypto = require('crypto');
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, paging, searchText, toId } = require('../../shared/request');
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
const { GENDERS, LEVELS, NOT_GIVEN, SCHEME_NAME, ageOn } = require('./school.rules');

const SCREEN = 'school.claims';
const TABLE = 'school_deductions';
const SHOWN = 100;
const kobo = (text) => money.parse(text || '0.00');
const set = (field, to, from = null) => ({ field, from, to });
const record = (tx, actor, voucher, action, changes) => audit.record(tx, actor, { action, table: TABLE, recordId: voucher, changes });

// ---- the voucher ----

const voucherOf = (n) => `SWS-PV-${String(n).padStart(4, '0')}`;
/** The next number not used: the one proposed on the form. */
async function nextVoucher(desk, conn = null) {
  let n = desk.vouchers + 1;
  while (await repo.voucherTaken(voucherOf(n), conn)) n += 1;
  return { n, voucher: voucherOf(n) };
}
async function readVoucher(body, conn) {
  const voucher = payments.plain(body && body.voucher);
  const wrong = !voucher ? 'Give the voucher number.' : voucher.length > 30 ? 'A voucher number can be at most 30 characters.' : (await repo.voucherTaken(voucher, conn)) ? 'That voucher number is already used.' : null;
  if (wrong) throw validationError(wrong, { voucher: wrong });
  return voucher;
}
/** The proposed number is not proposed again once it is taken. */
async function keepVoucher(desk, voucher, conn) {
  const own = /^SWS-PV-(\d{4,8})$/.exec(voucher);
  const n = own ? Number.parseInt(own[1], 10) : 0;
  if (n > desk.vouchers) await accountsRepo.updateDesk({ vouchers: n }, conn);
}

// ---- Claim School Reimbursement ----

const noStatus = (r) => (r.member_name ? 'The payroll class of the parent is not known here, so the school fee is not known. Refresh Personnel from payroll.' : 'The parental status is not given, so the school fee is not known. Enter it on Student Records.');
/** Every student on claim in the school with the term's fee and what is taken: [{ ..., toPay, why }]. */
async function planOf(school, term, conn = null) {
  const today = clock.today();
  return (await repo.onClaim({ schoolId: school.id, session: term.session, term: term.term, termId: term.id }, conn)).map((r) => {
    const t = rules.toTake({ fee: r.fee === null ? null : kobo(r.fee), free: r.reversal_by ? 0n : kobo(r.free), done: !!r.done });
    return {
      claimId: r.claim_id, number: r.number, studentId: r.student_id, regNumber: r.reg_number, name: r.full_name, parent: r.parent_name || null, sex: GENDERS[r.gender] || NOT_GIVEN, age: ageOn({ birthDate: r.birth_date, ageGiven: r.age_given, ageGivenOn: r.age_given_on }, today), class: r.class_name,
      left: r.claim_left, fee: r.fee, toPay: money.toDecimal(t.amount), why: r.reversal_by ? 'The reversal of the claim waits for approval.' : !r.done && !r.parent_status ? noStatus(r) : t.why,
    };
  });
}
const totalsOf = (rows) => ({ left: money.toDecimal(rules.sum(rows.map((r) => kobo(r.left)))), fee: money.toDecimal(rules.sum(rows.map((r) => kobo(r.fee)))), toPay: money.toDecimal(rules.sum(rows.map((r) => kobo(r.toPay)))) });
/** The form: a voucher to propose, and once a school is chosen what each student's claim pays. */
async function propose(query) {
  const term = await terms.present();
  const { voucher } = await nextVoucher(await accountsRepo.deskNow());
  const school = toId(query.schoolId) ? await setup.findSchool(toId(query.schoolId)) : null;
  if (query.schoolId && !school) throw validationError('Choose the school from the list.', { schoolId: 'Choose the school from the list.' });
  const rows = school ? await planOf(school, term) : [];
  return { voucher, term: terms.termShape(term), school: school ? { id: school.id, name: school.name, level: LEVELS[school.level] } : null, rows, totals: totalsOf(rows) };
}

/** body: { schoolId, voucher, total }: total is what the page showed. */
async function enter(body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { desk } = await accounts.hold(tx);
    const term = await terms.present(conn);
    const school = toId(body && body.schoolId) ? await setup.findSchool(toId(body.schoolId), conn) : null;
    if (!school) throw validationError('Choose the school from the list.', { schoolId: 'Choose the school from the list.' });
    const voucher = await readVoucher(body, conn);
    const rows = (await planOf(school, term, conn)).filter((r) => kobo(r.toPay) > 0n);
    if (!rows.length) throw conflict('There is nothing to pay for this school this term.', 'NOTHING_TO_PAY');
    const total = totalsOf(rows).toPay;
    if (body.total !== undefined && body.total !== total) throw conflict('What is to be paid changed after you opened this. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
    const id = await repo.insertDeduction({ voucher, kind: 'school', term_id: term.id, school_id: school.id, row_count: rows.length, total, entered_by: actor.userId, created_by: actor.userId }, conn);
    await repo.insertRows(id, rows.map((r) => ({ claimId: r.claimId, fee: r.fee, amount: r.toPay, remark: r.why, onceTermId: term.id })), actor.userId, conn);
    await keepVoucher(desk, voucher, conn);
    await record(tx, actor, voucher, 'INSERT', [set('school', school.name), set('term', rules.termLabel(term)), set('students', rows.length), set('total', total), set('status', 'waiting')]);
    return { id, voucher };
  });
}

// ---- Reimbursement Upload ----

const COLUMNS = [
  { key: 'reg', header: 'Reg_Number', width: 20, required: true, text: true, aliases: ['REG_NUMBER', 'RegNumber', 'Registration Number'], accepts: 'The registration number of a student with a claim, once in the file.', example: 'WS/0001' },
  { key: 'cls', header: 'Class', width: 16, text: true, accepts: 'The class of the student. It is not needed and not checked.' },
  { key: 'school', header: 'School', width: 30, text: true, aliases: ['SchoolName', 'School Name'], accepts: 'The school of the student. It is not needed and not checked.' },
  { key: 'amount', header: 'Amount', width: 16, required: true, kind: 'money', accepts: 'What is paid from the claim, above zero and never more than is left of it.', example: '15000.00' },
  { key: 'remark', header: 'Remark', width: 40, text: true, aliases: ['Remarks'], accepts: 'What it is for, at most 200 characters.', example: '' },
];
const NOTES = [['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.']];
async function template() {
  const buffer = await excel.buildTemplateWorkbook('Reimbursements', COLUMNS, NOTES, { title: 'Reimbursement Upload', about: [['Scheme', SCHEME_NAME]] });
  return { buffer, fileName: 'NAVY-LEDGER_reimbursement-upload_template.xlsx' };
}
async function readFile(file, conn = null) {
  const term = await terms.present(conn);
  const rows = await payments.sheetOf(file, COLUMNS, 'payments');
  payments.checkNumbers(rows);
  const found = await repo.students([...new Set(rows.map((r) => r.reg_key).filter(Boolean))], conn);
  const claims = await repo.live([...found.values()].map((s) => s.id), conn);
  for (const r of rows) {
    const s = found.get(r.reg_key);
    const c = s ? claims.get(s.id) : null;
    r.student = s || null;
    r.claim = c || null;
    r.kobo = payments.readAmount(r.amount);
    if (r.kobo === null || r.kobo <= 0n) { r.kobo = null; r.wrong.push('Give an amount above zero.'); }
    if (!s) { if (r.reg_key) r.wrong.push('No student has this registration number.'); } else if (!c || c.status !== 'granted') r.wrong.push('The student has no claim.');
    else if (c.reversal_by) r.wrong.push('The reversal of the claim waits for approval.');
    else if (r.kobo !== null && r.kobo > kobo(c.free)) r.wrong.push(kobo(c.free) > 0n ? `Only ${money.format(kobo(c.free))} is left of the claim.` : 'Nothing is left of the claim.');
    if (r.remark.length > 200) r.wrong.push('The remark can be at most 200 characters.');
  }
  const total = money.toDecimal(rules.sum(rows.map((r) => r.kobo || 0n)));
  const hash = rows.some((r) => r.wrong.length) ? null : crypto.createHash('sha256').update(rows.map((r) => `${r.reg_key}\t${money.toDecimal(r.kobo)}\t${r.remark}`).sort().join('\n')).digest('hex');
  const taken = hash ? await repo.fileTaken(term.id, hash, conn) : null;
  return { term, rows, total, hash, fileErrors: taken ? [`This file has already been taken in for this term, on ${taken.voucher}.`] : [] };
}
function answer(file, r) {
  const wrong = r.rows.filter((x) => x.wrong.length);
  return {
    ok: !wrong.length && !r.fileErrors.length, file: file.originalname, count: r.rows.length, total: r.total, errorCount: wrong.length, fileErrors: r.fileErrors,
    rows: (wrong.length ? wrong : r.rows).slice(0, SHOWN).map((x) => ({ row: x.number, regNumber: x.reg, name: x.student ? x.student.full_name : null, amount: x.kobo ? money.toDecimal(x.kobo) : null, text: x.amount, remark: x.remark, wrong: x.wrong })),
  };
}
async function check(file) {
  const r = await readFile(file);
  return { ...answer(file, r), voucher: (await nextVoucher(await accountsRepo.deskNow())).voucher };
}
/** body: { voucher }. */
async function save(file, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { desk } = await accounts.hold(tx);
    const r = await readFile(file, conn);
    if (r.rows.some((x) => x.wrong.length) || r.fileErrors.length) return { saved: 0, ...answer(file, r) };
    const voucher = await readVoucher(body, conn);
    const name = payments.plain(file.originalname).slice(0, 200) || 'File';
    const id = await repo.insertDeduction({ voucher, kind: 'file', term_id: r.term.id, file_name: name, file_hash: r.hash, row_count: r.rows.length, total: r.total, entered_by: actor.userId, created_by: actor.userId }, conn);
    await repo.insertRows(id, r.rows.map((x) => ({ claimId: x.claim.id, amount: money.toDecimal(x.kobo), remark: x.remark })), actor.userId, conn);
    await keepVoucher(desk, voucher, conn);
    await record(tx, actor, voucher, 'INSERT', [set('file', name), set('term', rules.termLabel(r.term)), set('students', r.rows.length), set('total', r.total), set('status', 'waiting')]);
    return { ok: true, saved: r.rows.length, id, voucher };
  });
}

// ---- the second person ----

/** Whether this row takes the last of the claim of a student who is on it. One who left stays out. */
const endsClaim = (r) => r.student_status === 'on_claim' && kobo(r.claim_left) === kobo(r.amount);
/** Gives each of these rows' students another standing, with the line of history. `says` tells it of one row. */
async function restand(rows, status, says, reason, by, conn) {
  for (const r of rows) {
    await students.update(r.student_id, { status }, conn);
    await students.addEvent(r.student_id, { kind: 'claim', on: clock.today(), what: says(r), reason, by }, conn);
  }
}
const namesOf = (rows) => rows.map((r) => `${r.full_name}, ${r.reg_number}`).join('; ');

const linesOf = (d, rows, set_) => rules.deductionLines({ bank: { accountId: set_.bank_account_id } }, rows.map((r) => ({ account: { accountId: r.account_id }, amount: kobo(r.amount), memo: r.remark || r.reg_number })), d.voucher);
const labelOf = (d) => (d.kind === 'school' ? d.school_name : 'Reimbursement upload');

/** body: { version, seen }. */
async function approve(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const d = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(d, actor);
    const rows = await repo.rowsOf(d.id, conn);
    papers.assertNotOwnChild(user, rows.map((r) => r.member_id));
    const claims = new Map((await repo.lockClaims(rows.map((r) => r.claim_id), conn)).map((c) => [c.id, c]));
    if (rows.some((r) => claims.get(r.claim_id).status !== 'granted' || kobo(r.amount) > kobo(claims.get(r.claim_id).claim_left))) throw conflict('A claim no longer has that much left. Reject it and prepare it again.', 'NOT_ENOUGH_LEFT');
    const to = await accounts.toPost(tx, body && body.seen);
    const full = await repo.findDeduction(d.id, conn);
    const doc = await accounts.post(tx, actor, to.set, {
      reference: d.voucher, narration: `School fees from claims: ${labelOf(full)}, ${rules.termLabel(full)}`, sourceKey: `school:deduction:${d.id}`, enteredBy: d.entered_by, enteredAt: d.entered_at, lines: linesOf(d, rows, to.set),
    });
    await repo.take(d.id, 1, conn);
    const ended = rows.filter(endsClaim);
    await restand(ended, 'active', (r) => `Claim ${r.claim_number} used up: status changed from On Claim to Active`, `School fees paid on ${d.voucher}`, actor.userId, conn);
    await papers.write(TABLE, d.id, papers.approved(actor, doc, 'posted'), conn);
    await record(tx, actor, d.voucher, 'UPDATE', [set('status', 'posted', 'waiting'), set('total', d.total), set('document', doc.number), ...(ended.length ? [set('claim used up, Active again', namesOf(ended))] : [])]);
    return { id: d.id, number: doc.number };
  });
}
const CLOSED = { live_voucher: null, live_hash: null };
async function reject(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const d = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(d, actor);
    const reason = await papers.reject(tx, actor, TABLE, d, body && body.reason, CLOSED);
    await repo.free(d.id, tx.connection);
    await record(tx, actor, d.voucher, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: d.id };
  });
}

// ---- undoing it ----

async function blocked(d, conn = null) {
  if (d.status !== 'posted') return 'Only what is posted is reversed.';
  const later = await repo.laterOn(d.id, conn);
  if (later) return `${later.voucher} came after it, from a claim of this one. Reverse or reject that first.`;
  const charged = await repo.chargedSince(d.id, conn);
  return charged ? `${charged.full_name}, ${charged.reg_number}, was charged in ${rules.termLabel(charged)} after the claim was used up. Reverse that term first.` : null;
}
async function askReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const d = await papers.take(tx, TABLE, rawId, body && body.version);
    const why = await blocked(d, tx.connection);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const reason = await papers.askReversal(tx, actor, TABLE, d, body && body.reason);
    await record(tx, actor, d.voucher, 'UPDATE', [set('reversal', 'waiting'), set('reason', reason)]);
    return { id: d.id };
  });
}
async function approveReversal(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const d = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertReversal(d, actor);
    const rows = await repo.rowsOf(d.id, conn);
    papers.assertNotOwnChild(user, rows.map((r) => r.member_id));
    const why = await blocked(d, conn);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    await repo.lockClaims(rows.map((r) => r.claim_id), conn);
    const doc = await papers.postReversal(tx, actor, (await accounts.toPost(tx, body && body.seen)).set, d);
    await repo.take(d.id, -1, conn);
    // nothing was left of these, and the student was made Active for it; one who left since stays out
    const again = rows.filter((r) => r.student_status === 'active' && kobo(r.claim_left) === 0n);
    await restand(again, 'on_claim', (r) => `${d.voucher} reversed, so claim ${r.claim_number} has money left again: status changed from Active to On Claim`, d.reversal_reason, actor.userId, conn);
    await repo.free(d.id, conn);
    await papers.write(TABLE, d.id, { ...papers.reversed(actor, doc), ...CLOSED }, conn);
    await record(tx, actor, d.voucher, 'UPDATE', [set('status', 'reversed', 'posted'), set('document', doc.number), ...(again.length ? [set('On Claim again', namesOf(again))] : [])]);
    return { id: d.id, number: doc.number };
  });
}
async function refuseReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const d = await papers.take(tx, TABLE, rawId, body && body.version);
    const reason = await papers.refuseReversal(tx, actor, TABLE, d, body && body.reason);
    await record(tx, actor, d.voucher, 'UPDATE', [set('reversal', 'refused', 'waiting'), set('reason', reason)]);
    return { id: d.id };
  });
}

// ---- the list and one of it ----

const shape = (d) => ({ id: d.id, voucher: d.voucher, kind: d.kind, label: d.kind === 'school' ? d.school_name : d.file_name, termLabel: rules.termLabel(d), date: d.document_date || String(d.entered_at).slice(0, 10), students: d.row_count, total: d.total, status: d.status, reversalWaits: papers.undoing(d) });
async function list(query) {
  const f = { q: searchText(query.q) };
  const p = paging(await repo.countDeductions(f), query.page);
  return { ...p, rows: (await repo.deductions(f, { limit: PAGE_SIZE, offset: p.offset })).map(shape) };
}
async function get(rawId, user) {
  const d = toId(rawId) ? await repo.findDeduction(toId(rawId)) : null;
  if (!d) throw notFound('That deduction is not here.');
  const told = papers.told(d, user);
  const [s, rows] = [await accounts.standing(), await repo.rowsOf(d.id)];
  const waits = d.status === 'waiting';
  const undo = d.status === 'posted' && !told.reversalWaits ? await blocked(d) : null;
  return {
    ...shape(d), ...told, aboutMe: !!user.memberId && rows.some((r) => r.member_id === user.memberId), seen: s.seen, month: accounts.monthOf(s.open), notPosted: waits || told.reversalWaits ? s.problem : null,
    rows: rows.map((r) => ({ claimId: r.claim_id, studentId: r.student_id, name: r.full_name, regNumber: r.reg_number, fee: r.fee, amount: r.amount, remark: r.remark, endsClaim: waits && endsClaim(r) })), totalFee: money.toDecimal(rules.sum(rows.map((r) => kobo(r.fee)))),
    posting: waits && s.set ? await accounts.shown(linesOf(d, rows, s.set)) : [], can: { reverse: d.status === 'posted' && !told.reversalWaits && !undo && can(user, SCREEN, 'add'), blocked: undo },
  };
}

module.exports = { TABLE, propose, enter, template, check, save, approve, reject, askReversal, approveReversal, refuseReversal, list, get, planOf };
