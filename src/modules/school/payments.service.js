'use strict';

/*
 * Payment Processing: the schedule of who is charged, what each school says was paid, every difference settled by a person,
 * and the posting of it, which a second person approves.
 *
 * A file is read whole and checked before anything is saved. Saved, it is a draft: each row is set against what its student
 * owes, and each student the file leaves out is a row of its own. A row that agrees needs nothing; any other is settled by an
 * action with a reason (money.rules.js, settle). Payment Update sends it once every one is settled. Whoever took the file
 * in, sent it or settled a row of it cannot approve it. Money held is put to the student's next charge when that is made
 * (terms.service.js): what is then left of the charge is what the schedule asks for and what a file is set against.
 *
 * A defaulter may pay later, the whole or a part: one payment, one row, sent for approval at once and posted the same way.
 */
const crypto = require('crypto');
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, paging, readFields, readReason, searchText, throwIf, toId } = require('../../shared/request');
const { can } = require('../../middleware/access');
const ledger = require('../ledger/ledger.api');
const accounts = require('./accounts.service');
const accountsRepo = require('./accounts.repo');
const heldRepo = require('./held.repo');
const papers = require('./papers');
const repo = require('./payments.repo');
const rules = require('./money.rules');
const setup = require('./setup.repo');
const terms = require('./terms.service');
const { LEVELS, SCHEME_NAME, TERMS, isSession, regKey } = require('./school.rules');

const SCREEN = 'school.payments';
const TABLE = 'school_uploads';
const MAX_ROWS = 10000;
const SHOWN = 100;
const EFFECT = ['student_id', 'charge_id', 'expected', 'state', 'is_settled', 'applied', 'held', 'is_defaulter'];
const COLUMNS = [
  { key: 'reg', header: 'REG_NUMBER', width: 20, required: true, text: true, aliases: ['Reg_Number', 'RegNumber', 'Registration Number'], accepts: 'The student’s registration number, once in the file.', example: 'WS/0001' },
  { key: 'school', header: 'SCHOOLNAME', width: 30, required: true, text: true, aliases: ['School', 'School Name', 'SchoolName'], accepts: 'The name of the school the file is for. Its code is taken too.' },
  { key: 'amount', header: 'AMOUNT', width: 16, required: true, kind: 'money', aliases: ['Amount Paid', 'Paid'], accepts: 'What was paid for the student, above zero.', example: '1000.00' },
];
const NOTES = [
  ['One school', 'A file is of one school and one term, both chosen on the page.'],
  ['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.'],
  ['Differences', 'Who paid less, more or nothing, and who is not on the schedule, is listed after the file is saved and settled there.'],
];
const kobo = (text) => money.parse(text || '0.00');
const record = (tx, actor, number, action, changes) => audit.record(tx, actor, { action, table: TABLE, recordId: number, changes });
const set = (field, to, from = null) => ({ field, from, to });

// ---- the schedule and where each school stands ----

const chargeShape = (c) => ({
  id: c.id, studentId: c.student_id, regNumber: c.reg_number, name: c.full_name, surname: c.surname, firstName: c.first_name, schoolId: c.school_id, school: c.school_name, city: c.city, level: LEVELS[c.level],
  session: c.session, term: c.term, termLabel: rules.termLabel(c), amount: c.amount, fromHeld: c.held_paid, toPay: c.to_pay, paid: c.paid, owed: c.owed, defaulterOn: c.defaulter_on, why: c.defaulter_reason,
  ...(c.owed === '0.00' ? { status: 'paid', statusLabel: 'Paid' } : c.defaulter_on ? { status: 'defaulter', statusLabel: 'Defaulter' } : { status: 'due', statusLabel: 'Due' }),
});
async function readSchedule(query) {
  const term = await terms.chosen(query.term);
  return { term, f: { termId: term.id, schoolId: toId(query.schoolId), asked: true, q: searchText(query.q) } };
}
/** The sums of a schedule: { n, charged, from_held, total_amount (what is asked for), whole: { n, amount } of those not on it, whose whole charge money held paid }. */
async function scheduleTotals(f) {
  const [c, whole] = [await repo.countCharges(f), await repo.countCharges({ ...f, asked: false })];
  return { n: c.n, charged: c.amount, from_held: c.held, total_amount: c.to_pay, whole: { n: whole.n, amount: whole.amount } };
}
/** Who is asked to pay for the term, and how much: the charge less what money held paid of it. Nobody with nothing to pay is on it. */
async function schedule(query) {
  const { term, f } = await readSchedule(query);
  const { n, ...sums } = await scheduleTotals(f);
  const p = paging(n, query.page);
  return { ...p, rows: (await repo.charges(f, { limit: PAGE_SIZE, offset: p.offset })).map(chargeShape), meta: { ...sums, term: terms.termShape(term) } };
}

const STAND = { draft: 'Being Settled', waiting: 'Waiting for Approval', posted: 'Posted' };
/** Every school charged in the term, with its file: { status, label, missed } where missed is that nothing came and nobody said so. */
async function standing(query) {
  const term = await terms.chosen(query.term);
  const [rows, files] = [await repo.standing(term.id), await repo.latest(term.id)];
  return {
    term: terms.termShape(term),
    rows: rows.map((r) => {
      const file = files.get(r.school_id);
      const open = file && file.status !== 'posted';
      const status = open || (file && !r.unpaid) ? file.status : r.unpaid ? 'none' : 'settled';
      return { schoolId: r.school_id, school: r.name, students: r.n, due: r.due, fromHeld: r.from_held, received: r.received, owed: r.owed, unpaid: r.unpaid, unpaidTotal: r.unpaid_total, status, label: STAND[status] || (status === 'none' ? 'Not Received' : 'Settled'), uploadId: file ? file.id : null, missed: !open && r.unpaid > 0 };
    }),
  };
}
/** Nothing came from a school: everybody of it who neither paid nor is one is recorded as a defaulter. No money moves. */
async function recordSchool(body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const term = await terms.chosen(body.term, conn);
    const school = await setup.findSchool(toId(body.schoolId) || 0, conn);
    if (!school) throw validationError('Choose the school from the list.', { schoolId: 'Choose the school from the list.' });
    const file = (await repo.latest(term.id, conn)).get(school.id);
    if (file && file.status !== 'posted') throw conflict('A file of this school is still being settled. Settle or set it aside first.', 'UPLOAD_OPEN');
    const count = await repo.recordDefaulters({ termId: term.id, schoolId: school.id, day: clock.today(), reason, by: actor.userId }, conn);
    if (!count) throw conflict('Nobody of this school is still to be recorded for this term.', 'STATUS_CHANGED');
    await audit.record(tx, actor, { action: 'UPDATE', table: 'school_charges', recordId: `${school.name}, ${rules.termLabel(term)}`.slice(0, 100), changes: [set('defaulters', count), set('reason', reason)] });
    return { count };
  });
}

// ---- reading a file ----

async function template() {
  const schools = (await setup.allSchools()).filter((s) => s.is_active);
  const list = { title: 'SCHOOLNAME', only: false, values: schools.map((s) => [s.name, s.code]) };
  const buffer = await excel.buildTemplateWorkbook('Payments', COLUMNS.map((c) => (c.key === 'school' ? { ...c, list, example: schools.length ? schools[0].name : '' } : c)), NOTES, { title: 'Payment Upload', about: [['Scheme', SCHEME_NAME]] });
  return { buffer, fileName: 'NAVY-LEDGER_payment-upload_template.xlsx' };
}
const plain = (text) => String(text || '').trim().replace(/\s+/g, ' ');
function readAmount(text) {
  try { return money.parse(plain(text)); } catch (_) { return null; }
}
/** The rows of a workbook in these columns, or a refusal; shared with the claims' files. */
async function sheetOf(file, columns, what) {
  let sheet;
  try { sheet = await excel.readUpload(file.buffer, columns); } catch (_) { throw validationError('The file could not be read. Save it as .xlsx and upload it again.'); }
  if (sheet.headerErrors.length) throw validationError(sheet.headerErrors.join(' '));
  if (!sheet.rows.length) throw validationError(`The file has no ${what}.`);
  if (sheet.rows.length > MAX_ROWS) throw validationError(`The file has more than ${MAX_ROWS} rows. Split it.`);
  return sheet.rows.map((r) => ({ number: r.rowNumber, ...Object.fromEntries(columns.map((c) => [c.key, plain(r.data[c.key])])), wrong: [] }));
}
/** Names a registration number that is missing, too long or on an earlier row. */
function checkNumbers(rows) {
  const first = new Map();
  for (const r of rows) {
    r.reg_key = regKey(r.reg);
    if (!r.reg_key) { r.wrong.push('No registration number.'); continue; }
    if (r.reg.length > 30) r.wrong.push('A registration number can be at most 30 characters.');
    if (first.has(r.reg_key)) r.wrong.push(`The registration number is twice in the file, first on row ${first.get(r.reg_key)}.`);
    else first.set(r.reg_key, r.number);
  }
}
/** The same rows in any order, under any name, are the same file. */
const hashOf = (rows) => crypto.createHash('sha256').update(rows.map((r) => `${r.reg_key}\t${money.toDecimal(r.kobo)}`).sort().join('\n')).digest('hex');

/** { term, school, rows, total, hash, fileErrors }: every row read, each mistake with its row. */
async function readFile(file, body, conn = null) {
  const term = await terms.chosen(body.term, conn);
  const school = await setup.findSchool(toId(body.schoolId) || 0, conn);
  const errors = {};
  if (!school) errors.schoolId = 'Choose the school.';
  const advice = plain(body.total) ? readAmount(body.total) : null;
  if (plain(body.total) && !(advice > 0n)) errors.total = 'Give an amount above zero, or leave it out.';
  throwIf(errors);
  const rows = await sheetOf(file, COLUMNS, 'payments');
  checkNumbers(rows);
  const schools = new Map((await setup.allSchools(conn)).flatMap((s) => [[s.name.toLowerCase(), s], [s.code.toLowerCase(), s]]));
  const names = await repo.byRegKeys([...new Set(rows.map((r) => r.reg_key).filter(Boolean))], conn);
  for (const r of rows) {
    r.kobo = readAmount(r.amount);
    if (!r.amount) r.wrong.push('The amount is blank.');
    else if (r.kobo === null || r.kobo <= 0n) { r.wrong.push(`“${r.amount}” is not an amount above zero.`); r.kobo = null; }
    const named = schools.get(r.school.toLowerCase());
    if (!named) r.wrong.push(r.school ? `No school is called ${r.school}.` : 'The school is needed.');
    else if (named.id !== school.id) r.wrong.push('The row is for another school.');
    const s = names.get(r.reg_key);
    r.name = s ? s.full_name : null;
  }
  const total = rules.sum(rows.map((r) => r.kobo || 0n));
  const hash = rows.some((r) => r.wrong.length) ? null : hashOf(rows);
  const fileErrors = [];
  if (hash && await repo.fileTaken(term.id, hash, conn)) fileErrors.push('This file has already been taken in for this term.');
  if (advice !== null && advice !== total) fileErrors.push(`The rows add up to ${money.format(total)}, not the total you gave.`);
  return { term, school, rows, total, hash, advice, fileErrors };
}
const bad = (r) => r.rows.filter((x) => x.wrong.length);
function answer(file, r) {
  const wrong = bad(r);
  return {
    ok: !wrong.length && !r.fileErrors.length, file: file.originalname, count: r.rows.length, total: money.toDecimal(r.total), errorCount: wrong.length, fileErrors: r.fileErrors,
    rows: (wrong.length ? wrong : r.rows).slice(0, SHOWN).map((x) => ({ row: x.number, regNumber: x.reg, name: x.name, school: x.school, amount: x.kobo ? money.toDecimal(x.kobo) : null, text: x.amount, wrong: x.wrong })),
  };
}
const check = async (file, body) => answer(file, await readFile(file, body));

/** The next number, as 'SWS-UP-2612-01': the month, and the file's place in it. */
async function nextNumber(desk, conn) {
  const month = clock.today().slice(2, 7).replace('-', '');
  const uploads = desk.upload_month === month ? desk.uploads + 1 : 1;
  await accountsRepo.updateDesk({ upload_month: month, uploads }, conn);
  return `SWS-UP-${month}-${String(uploads).padStart(2, '0')}`;
}

/** The same file again, checked again and saved as a draft with its differences. */
async function save(file, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { desk } = await accounts.hold(tx);
    const r = await readFile(file, body, conn);
    if (bad(r).length || r.fileErrors.length) return { saved: 0, ...answer(file, r) };
    const open = (await repo.latest(r.term.id, conn)).get(r.school.id);
    if (open && open.status !== 'posted') throw conflict(`A file of ${r.school.name} for ${rules.termLabel(r.term)} is still open. Post it or set it aside first.`, 'UPLOAD_OPEN');
    const charges = await repo.owed(r.term.id, r.school.id, conn);
    if (!charges.length) throw conflict(`Nothing is owed by ${r.school.name} for ${rules.termLabel(r.term)}.`, 'NOTHING_OWED');
    const number = await nextNumber(desk, conn);
    const upload = {
      number, kind: 'file', term_id: r.term.id, school_id: r.school.id, file_name: plain(file.originalname).slice(0, 200) || 'File', file_hash: r.hash, live_hash: r.hash, open_school_id: r.school.id, advice_total: r.advice === null ? null : money.toDecimal(r.advice),
      row_count: r.rows.length, file_total: money.toDecimal(r.total), entered_by: actor.userId, created_by: actor.userId,
    };
    const id = await repo.insertUpload(upload, conn);
    const lines = r.rows.map((x) => ({ row_no: x.number, reg_number: x.reg, reg_key: x.reg_key, school_name: r.school.name, file_amount: money.toDecimal(x.kobo), amount: money.toDecimal(x.kobo), action: null, match_student_id: null }));
    const j = await judge({ id, ...upload }, lines, charges, conn);
    await repo.insertLines(id, [...j.rows, ...j.added], actor.userId, conn);
    await papers.write(TABLE, id, j.totals, conn);
    await record(tx, actor, number, 'INSERT', [set('school', r.school.name), set('term', rules.termLabel(r.term)), set('file', upload.file_name), set('rows', r.rows.length), set('total', upload.file_total), set('differences', j.totals.difference_count)]);
    return { ok: true, saved: r.rows.length, id, number };
  });
}

// ---- setting the rows against what is owed ----

/**
 * What every row now is: { rows, added, gone, totals }. `rows` are the file's, each with its state and what it does;
 * `added` the students it leaves out who have no row yet; `gone` the ids of those who had one and no longer need it.
 */
async function judge(upload, lines, charges, conn) {
  const later = upload.kind === 'late';
  const byStudent = new Map(charges.map((c) => [c.student_id, c]));
  const inFile = lines.filter((l) => l.row_no !== null);
  const students = later ? new Map() : await repo.byRegKeys([...new Set(inFile.map((l) => l.reg_key || regKey(l.reg_number)))], conn);
  const has = new Set();
  const does = (l, charge, studentId, isIn) => {
    const e = rules.settle({ amount: kobo(l.amount), action: l.action, inFile: isIn }, charge ? { owed: kobo(charge.owed) } : null, { later });
    return { ...l, student_id: studentId, charge_id: charge ? charge.id : null, expected: money.toDecimal(e.expected), state: e.state, is_settled: e.settled ? 1 : 0, applied: money.toDecimal(e.applied), held: money.toDecimal(e.held), is_defaulter: e.defaulter ? 1 : 0 };
  };
  const rows = inFile.map((l) => {
    const known = students.get(l.reg_key || regKey(l.reg_number));
    const studentId = l.match_student_id || (later ? l.student_id : known && known.id) || null;
    // a student a person matched to another row is that row's
    const charge = studentId && !has.has(studentId) ? byStudent.get(studentId) || null : null;
    if (charge) has.add(studentId);
    return does(l, charge, studentId, true);
  });
  const old = new Map(lines.filter((l) => l.row_no === null).map((l) => [l.charge_id, l]));
  const missing = later ? [] : charges.filter((c) => !has.has(c.student_id) && !c.defaulter_on);
  const kept = missing.filter((c) => old.has(c.id)).map((c) => does(old.get(c.id), c, c.student_id, false));
  const added = missing.filter((c) => !old.has(c.id)).map((c) => does({ row_no: null, reg_number: c.reg_number, school_name: inFile[0].school_name, file_amount: '0.00', amount: '0.00', action: null }, c, c.student_id, false));
  const gone = [...old.values()].filter((l) => !missing.some((c) => c.id === l.charge_id)).map((l) => l.id);
  const all = [...rows, ...kept, ...added];
  const totals = {
    difference_count: all.filter((l) => l.state !== 'matched' || l.action).length, unsettled_count: all.filter((l) => !l.is_settled).length,
    applied: money.toDecimal(rules.sum(all.map((l) => kobo(l.applied)))), held: money.toDecimal(rules.sum(all.map((l) => kobo(l.held)))),
  };
  return { rows: [...rows, ...kept], added, gone, totals };
}
const chargesOf = async (u, conn) => (u.kind === 'late' ? (await repo.owed(u.term_id, u.school_id, conn)).filter((c) => c.id === u.charge_id) : repo.owed(u.term_id, u.school_id, conn));
const differs = (a, b) => EFFECT.some((k) => (a[k] ?? null) !== (b[k] ?? null));

/** Judges every row of a draft again after a change to one, and keeps what changed. */
async function rejudge(u, actor, conn) {
  const lines = await repo.lines(u.id, conn);
  const j = await judge(u, lines, await chargesOf(u, conn), conn);
  await repo.dropMissing(j.gone, conn);
  const before = new Map(lines.map((l) => [l.id, l]));
  const changed = j.rows.filter((l) => differs(before.get(l.id), l));
  // a charge leaves one row before another takes it
  for (const l of changed) if (before.get(l.id).charge_id) await repo.updateLine(l.id, { charge_id: null }, conn);
  for (const l of changed) await repo.updateLine(l.id, Object.fromEntries(EFFECT.map((k) => [k, l[k]])), conn);
  await repo.insertLines(u.id, j.added, actor.userId, conn);
  await papers.write(TABLE, u.id, j.totals, conn);
  return j.totals;
}

async function draft(tx, rawId, body) {
  await accounts.hold(tx);
  const u = await papers.take(tx, TABLE, rawId, body && body.version);
  if (u.status !== 'draft') throw conflict('This upload is no longer being settled. Load the page again.', 'STATUS_CHANGED');
  return u;
}

/** body: { version, action, reason, amount, studentId }; action 'undo' takes back what was chosen. */
async function settle(rawId, rawLine, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const u = await draft(tx, rawId, body);
    const l = toId(rawLine) ? await repo.findLine(u.id, toId(rawLine), conn) : null;
    if (!l) throw notFound('That row is not in this upload.');
    const what = l.student_name ? `${l.student_name}, ${l.reg_number}` : l.reg_number;
    const action = body && body.action;
    if (action === 'undo') {
      if (!l.action) throw conflict('Nothing was chosen for this row. Load the page again.', 'STATUS_CHANGED');
      await repo.updateLine(l.id, { action: null, action_reason: null, action_by: null, action_at: null, match_student_id: null, amount: l.file_amount }, conn);
      await record(tx, actor, u.number, 'UPDATE', [set(what, 'not settled', rules.ACTIONS[l.action])]);
      return { id: u.id, ...(await rejudge(u, actor, conn)) };
    }
    if (!rules.FOR[l.state].includes(action)) throw validationError('This cannot be done with this row. Load the page again.', { action: 'Choose what is done.' });
    const reason = readReason(body.reason);
    const fields = { action, action_reason: reason, action_by: actor.userId, action_at: papers.NOW };
    if (action === 'correct') {
      const amount = readAmount(body.amount);
      if (amount === null || amount <= 0n) throw validationError('Give an amount above zero.', { amount: 'Give an amount above zero.' });
      fields.amount = money.toDecimal(amount);
    }
    if (action === 'match') {
      const studentId = toId(body.studentId);
      const wrong = (text) => { throw validationError(text, { studentId: text }); };
      if (!studentId) wrong('Choose the student from the list.');
      const charge = (await repo.owed(u.term_id, u.school_id, conn)).find((c) => c.student_id === studentId);
      if (!charge) wrong('Nothing is owed for that student this term.');
      if ((await repo.lines(u.id, conn)).some((x) => x.id !== l.id && x.row_no !== null && x.student_id === studentId)) wrong('That student already has a row in this file.');
      fields.match_student_id = studentId;
    }
    await repo.updateLine(l.id, fields, conn);
    await record(tx, actor, u.number, 'UPDATE', [set(what, rules.ACTIONS[action]), ...(fields.amount ? [set('amount', fields.amount, l.amount)] : []), set('reason', reason)]);
    return { id: u.id, ...(await rejudge(u, actor, conn)) };
  });
}

/** Payment Update: sends a settled upload to the second person. */
async function send(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const u = await draft(tx, rawId, body);
    const totals = await rejudge(u, actor, tx.connection);
    if (totals.unsettled_count) throw conflict('Settle every difference first.', 'NOT_SETTLED');
    await papers.write(TABLE, u.id, { status: 'waiting', sent_by: actor.userId, sent_at: papers.NOW }, tx.connection);
    await record(tx, actor, u.number, 'UPDATE', [set('status', 'waiting', 'draft'), set('paying charges', totals.applied), set('held', totals.held)]);
    return { id: u.id };
  });
}
const CLOSED = { open_school_id: null, open_charge_id: null, live_hash: null };
async function setAside(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const u = await draft(tx, rawId, body);
    await papers.write(TABLE, u.id, { status: 'aside', reject_reason: reason, decided_by: actor.userId, decided_at: papers.NOW, ...CLOSED }, tx.connection);
    await record(tx, actor, u.number, 'UPDATE', [set('status', 'set aside', 'draft'), set('reason', reason)]);
    return { id: u.id };
  });
}

// ---- a defaulter pays later ----

/** body: { amount, date, receipt }. */
async function payLate(rawCharge, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { desk } = await accounts.hold(tx);
    const c = toId(rawCharge) ? await repo.findCharge(toId(rawCharge), conn) : null;
    if (!c || !c.is_live) throw notFound('That charge is not here.');
    if (!c.defaulter_on || kobo(c.owed) === 0n) throw conflict('Nothing is owed on this charge any more, or nobody recorded it. Load the page again.', 'STATUS_CHANGED');
    const waits = await repo.lateWaiting(c.id, conn);
    if (waits) throw conflict(`${waits.number} already waits for approval for this charge.`, 'ALREADY_WAITING');
    const { values, errors } = readFields(body, { receipt: ['The receipt or teller number', 50, true] });
    const amount = readAmount(body && body.amount);
    if (amount === null || amount <= 0n || amount > kobo(c.owed)) errors.amount = `Give an amount above zero and not more than ${money.format(kobo(c.owed))}.`;
    const date = parseIsoDate(body && body.date);
    if (!date.valid || !date.value || date.value > clock.today()) errors.date = 'Give the date as dd/mm/yyyy, not after today.';
    throwIf(errors);
    const number = await nextNumber(desk, conn);
    const text = money.toDecimal(amount);
    const row = {
      number, kind: 'late', term_id: c.term_id, school_id: c.school_id, charge_id: c.id, open_charge_id: c.id, paid_on: date.value, receipt_number: values.receipt, row_count: 1, file_total: text, applied: text,
      status: 'waiting', entered_by: actor.userId, sent_by: actor.userId, sent_at: papers.NOW, created_by: actor.userId,
    };
    const id = await repo.insertUpload(row, conn);
    await repo.insertLines(id, [{ row_no: 1, reg_number: c.reg_number, school_name: c.school_name, file_amount: text, amount: text, student_id: c.student_id, charge_id: c.id, expected: c.owed, state: 'matched', is_settled: 1, applied: text, held: '0.00', is_defaulter: 0 }], actor.userId, conn);
    await record(tx, actor, number, 'INSERT', [set('later payment', `${c.full_name}, ${c.reg_number}`), set('term', rules.termLabel(c)), set('amount', text), set('paid on', date.value), set('receipt', values.receipt), set('status', 'waiting')]);
    return { id, number };
  });
}

// ---- the second person ----

async function linesToPost(u, s, conn) {
  const schools = (await repo.appliedByAccount(u.id, conn)).map((a) => ({ amount: kobo(a.total), account: { accountId: a.account_id } }));
  return rules.uploadLines({ bank: { accountId: s.set.bank_account_id }, held: { accountId: s.set.held_account_id } }, schools, kobo(u.held), u.number);
}
const labelOf = (u) => (u.kind === 'late' ? `Late payment: ${u.late_name}` : u.school_name);
async function assertOther(u, { user, actor }, conn) {
  if ((await repo.settledBy(u.id, conn)).includes(actor.userId)) throw new AppError(403, 'SAME_PERSON', 'You settled a difference of this, so another person must approve it.');
  papers.assertNotOwnChild(user, await repo.parentsIn(u.id, conn));
}

/** body: { version, seen }. */
async function approve(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const u = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(u, actor);
    await assertOther(u, { user, actor }, conn);
    const s = await accounts.toPost(tx, body && body.seen);
    // what is owed may have changed since it was sent: a later payment posted, a defaulter recorded
    const lines = await repo.lines(u.id, conn);
    const j = await judge(u, lines, await chargesOf(u, conn), conn);
    const before = new Map(lines.map((l) => [l.id, l]));
    if (j.totals.unsettled_count || j.added.length || j.rows.some((l) => l.charge_id !== before.get(l.id).charge_id || l.applied !== before.get(l.id).applied || l.held !== before.get(l.id).held)) {
      throw conflict('What is owed changed since this was sent. Reject it, and take it in again.', 'WHAT_IS_POSTED_CHANGED');
    }
    const post = await linesToPost(u, s, conn);
    const full = await repo.findUpload(u.id, conn);
    const doc = post.length ? await accounts.post(tx, actor, s.set, {
      reference: u.kind === 'late' ? u.receipt_number : u.number, narration: `${labelOf(full)}, ${rules.termLabel(full)}: ${u.kind === 'late' ? 'premium' : 'premiums'} received`, sourceKey: `school:upload:${u.id}`, enteredBy: u.sent_by, enteredAt: u.sent_at, lines: post,
    }) : null;
    await repo.applyLines(u.id, { day: clock.today(), by: actor.userId }, conn);
    await papers.write(TABLE, u.id, { ...papers.approved(actor, doc, 'posted'), held_account_id: kobo(u.held) > 0n ? s.set.held_account_id : null, open_school_id: null, open_charge_id: null }, conn);
    await record(tx, actor, u.number, 'UPDATE', [set('status', 'posted', 'waiting'), set('paying charges', u.applied), set('held', u.held), ...(doc ? [set('document', doc.number)] : [])]);
    return { id: u.id, number: doc ? doc.number : null };
  });
}
async function reject(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const u = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertWaiting(u, actor);
    const reason = await papers.reject(tx, actor, TABLE, u, body && body.reason, CLOSED);
    await record(tx, actor, u.number, 'UPDATE', [set('status', 'rejected', 'waiting'), set('reason', reason)]);
    return { id: u.id };
  });
}

// ---- undoing it ----

async function blocked(u, conn = null) {
  if (u.status !== 'posted') return 'Only what is posted is reversed.';
  const by = await heldRepo.usedBy(u.id, conn);
  if (by) return `Money it held paid ${money.format(kobo(by.total))} of the charge of ${rules.termLabel(by)}. Reverse that term first.`;
  const later = await repo.laterOn(u.id, conn);
  if (later) return `${later.number} came after it, for a student of this one. Reverse or set that aside first.`;
  return (await repo.liveCharges(u.id, conn)) ? null : 'The term that charged these was reversed.';
}
async function askReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const u = await papers.take(tx, TABLE, rawId, body && body.version);
    const why = await blocked(u, tx.connection);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const reason = await papers.askReversal(tx, actor, TABLE, u, body && body.reason);
    await record(tx, actor, u.number, 'UPDATE', [set('reversal', 'waiting'), set('reason', reason)]);
    return { id: u.id };
  });
}
async function approveReversal(rawId, body, { user, actor }) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await accounts.hold(tx);
    const u = await papers.take(tx, TABLE, rawId, body && body.version);
    papers.assertReversal(u, actor);
    papers.assertNotOwnChild(user, await repo.parentsIn(u.id, conn));
    const why = await blocked(u, conn);
    if (why) throw conflict(why, 'NOT_THE_LAST');
    const doc = u.document_id ? await papers.postReversal(tx, actor, (await accounts.toPost(tx, body && body.seen)).set, u) : null;
    await repo.undoLines(u.id, conn);
    await papers.write(TABLE, u.id, { ...papers.reversed(actor, doc), ...CLOSED }, conn);
    await record(tx, actor, u.number, 'UPDATE', [set('status', 'reversed', 'posted'), ...(doc ? [set('document', doc.number)] : [])]);
    return { id: u.id, number: doc ? doc.number : null };
  });
}
async function refuseReversal(rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    await accounts.hold(tx);
    const u = await papers.take(tx, TABLE, rawId, body && body.version);
    const reason = await papers.refuseReversal(tx, actor, TABLE, u, body && body.reason);
    await record(tx, actor, u.number, 'UPDATE', [set('reversal', 'refused', 'waiting'), set('reason', reason)]);
    return { id: u.id };
  });
}

// ---- the lists and the page of one ----

const NEXT = (u) => (papers.undoing(u) ? 'Approve the reversal' : u.status === 'waiting' ? 'Approve the update' : u.status === 'draft' ? (u.unsettled_count ? 'Settle each difference' : 'Send for approval') : '');
/** Of money held: what was used since, and what is still held. Both null before it is posted, and after a reversal. */
const leftOf = (r, posted = r.status === 'posted') => (posted ? { used: r.held_used, left: money.toDecimal(money.subtract(kobo(r.held), kobo(r.held_used))) } : { used: null, left: null });
const uploadShape = (u) => ({
  id: u.id, number: u.number, kind: u.kind, label: labelOf(u), schoolId: u.school_id, school: u.school_name, termId: u.term_id, termLabel: rules.termLabel(u), file: u.file_name || u.receipt_number, rows: u.row_count, total: u.file_total, advice: u.advice_total,
  differences: u.difference_count, unsettled: u.unsettled_count, applied: u.applied, held: u.held, ...leftOf(u), received: money.toDecimal(kobo(u.applied) + kobo(u.held)), status: u.status, reversalWaits: papers.undoing(u), next: NEXT(u), paidOn: u.paid_on, receipt: u.receipt_number, enteredAt: u.entered_at,
});
async function uploads(query) {
  const open = query.open === '1';
  const term = open ? null : await terms.chosen(query.term);
  const f = { termId: term ? term.id : null, open, q: searchText(query.q) };
  const p = paging(await repo.countUploads(f), query.page);
  return { ...p, rows: (await repo.uploads(f, { limit: PAGE_SIZE, offset: p.offset })).map(uploadShape), meta: { term: term ? terms.termShape(term) : null } };
}
async function find(rawId) {
  const u = toId(rawId) ? await repo.findUpload(toId(rawId)) : null;
  if (!u) throw notFound('That upload is not here.');
  return u;
}
async function get(rawId, user) {
  const u = await find(rawId);
  const told = papers.told(u, user);
  const s = await accounts.standing();
  const waits = u.status === 'waiting';
  const own = waits && (told.own || (await repo.settledBy(u.id)).includes(user.id));
  const children = user.memberId && (waits || told.reversalWaits) ? (await repo.parentsIn(u.id)).includes(user.memberId) : false;
  const undo = u.status === 'posted' && !told.reversalWaits ? await blocked(u) : null;
  return {
    ...uploadShape(u), ...told, own, aboutMe: children, sentBy: u.sent_by, seen: s.seen, month: accounts.monthOf(s.open), notPosted: (waits || told.reversalWaits) ? s.problem : null,
    posting: waits && s.set ? await accounts.shown(await linesToPost(u, s)) : [], student: u.kind === 'late' ? { id: u.late_student, name: u.late_name, regNumber: u.late_reg } : null,
    can: { settle: u.status === 'draft' && can(user, SCREEN, 'add'), reverse: u.status === 'posted' && !told.reversalWaits && !undo && can(user, SCREEN, 'add'), blocked: undo },
  };
}

const lineShape = (l) => ({
  id: l.id, row: l.row_no, regNumber: l.reg_number, name: l.student_name || null, surname: l.surname || null, studentId: l.student_id, school: l.school_name, city: l.city, level: LEVELS[l.level], expected: l.expected, amount: l.amount, fileAmount: l.file_amount,
  state: l.state, what: rules.STATES[l.state], action: l.action, actionLabel: l.action ? rules.ACTIONS[l.action] : null, reason: l.action_reason, settled: !!l.is_settled, applied: l.applied, held: l.held, ...leftOf(l, l.upload_status === 'posted'), choices: l.is_settled || l.action === 'drop' ? [] : rules.FOR[l.state],
  uploadId: l.upload_id, upload: l.upload_number, session: l.session, term: l.term, termName: TERMS[l.term],
});
/** The rows of one upload, those that differ or those that agree; without an upload, the differences of every one still open. */
async function lines(query, uploadId = null) {
  const f = { uploadId, pending: !uploadId, differs: uploadId && query.tab === 'agree' ? false : true, q: searchText(query.q) };
  const c = await repo.countLines(f);
  const p = paging(c.n, query.page);
  return { ...p, rows: (await repo.listLines(f, { limit: PAGE_SIZE, offset: p.offset })).map(lineShape), meta: { unsettled: c.unsettled } };
}
const uploadLines = async (rawId, query) => lines(query, (await find(rawId)).id);

const readDefaulters = (query) => ({ session: isSession(query.session) ? query.session : null, schoolId: toId(query.schoolId), defaulters: true, q: searchText(query.q) });
async function defaulters(query) {
  const f = readDefaulters(query);
  const c = await repo.countCharges(f);
  const p = paging(c.n, query.page);
  return { ...p, rows: (await repo.charges(f, { limit: PAGE_SIZE, offset: p.offset, order: 'name' })).map(chargeShape), meta: { owed: c.owed, sessions: await repo.defaulterSessions() } };
}
async function defaulter(rawId) {
  const c = toId(rawId) ? await repo.findCharge(toId(rawId)) : null;
  if (!c || !c.is_live) throw notFound('That charge is not here.');
  const waits = await repo.lateWaiting(c.id);
  return { ...chargeShape(c), waiting: waits ? { id: waits.id, number: waits.number } : null };
}

/** What the tabs and pickers of the page need. */
async function options() {
  const [all, schools, open] = [await terms.list(), await setup.allSchools(), await repo.openCounts()];
  return { terms: all, schools: schools.map((s) => ({ id: s.id, name: s.name, level: s.level, active: !!s.is_active })), ...open };
}
/** The students a row of this upload may be matched to: those of its school who owe for its term and have no row. */
async function matches(rawId, query) {
  const u = await find(rawId);
  const taken = new Set((await repo.lines(u.id)).filter((l) => l.row_no !== null && l.charge_id).map((l) => l.student_id));
  const q = searchText(query.q);
  if (!q) return [];
  return (await repo.charges({ termId: u.term_id, schoolId: u.school_id, q }, { limit: 60, order: 'name' })).filter((c) => kobo(c.owed) > 0n && !taken.has(c.student_id)).slice(0, 20).map(chargeShape);
}

module.exports = {
  TABLE, schedule, scheduleTotals, readSchedule, standing, recordSchool, template, check, save, settle, send, setAside, payLate, approve, reject, askReversal, approveReversal, refuseReversal,
  uploads, get, find, uploadLines, lines, lineShape, defaulters, readDefaulters, defaulter, options, matches, chargeShape, uploadShape, sheetOf, checkNumbers, readAmount, plain,
};
