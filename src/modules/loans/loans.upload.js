'use strict';

/*
 * Loan Application Upload and Loan Repayment Upload. Every row is checked before any is saved, each mistake is named with its row, and all
 * are saved or none. Neither makes a member: a number nobody has is a mistake (LN12). A number a member had before is theirs still.
 *
 *   applications   the columns of the old file. A row that fails a test is saved as not passed, as one that is typed; the status and the
 *                  months paid of the old file are not taken: a loan that is running is brought in with the old books, not here
 *   repayments     service number and amount, for one bank account, date and paper, as one repayment that a second person approves. The money
 *                  goes to the member's loans as a deduction does
 */
const audit = require('../../shared/audit');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const { parseTypedDate } = require('../../shared/dates');
const { keyOf } = require('../../shared/service-number');
const { validationError, conflict } = require('../../shared/errors');
const { throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const members = require('../members/members.repo');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const setup = require('./loans.setup.repo');
const receipts = require('./loans.money.repo');
const { assess } = require('./loans.assess');
const { numbersFor, rowOf, once, BATCH } = require('./loans.work');
const repayments = require('./loans.repayments');

const MAX_ROWS = 2000;
const SHOWN = 100; // rows and mistakes sent back to the screen
const plain = (text) => String(text ?? '').trim().replace(/\s+/g, ' ');
const NUMBER = { key: 'number', header: 'Service Number', width: 18, required: true, text: true, aliases: ['ServiceNumber', 'Service No', 'SVC No', 'svcno'], accepts: 'The service number of a member. Nobody is added to the register from here.', example: 'NN/0001' };
const COLUMNS = [
  NUMBER,
  { key: 'rank', header: 'Rank', width: 14, text: true, accepts: 'Not needed: the rank is payroll’s.', example: '' },
  { key: 'surname', header: 'Surname', width: 20, text: true, accepts: 'Only to read the file by. The name is the member’s own.', example: 'EXAMPLE' },
  { key: 'others', header: 'Other Names', width: 22, text: true, aliases: ['OtherNames', 'Other Name'], accepts: 'The same.', example: 'ADA' },
  { key: 'type', header: 'Loan Type', width: 26, required: true, text: true, aliases: ['LoanType'], accepts: 'The code or the description of a loan type of this fund.' },
  { key: 'amount', header: 'Amount', width: 18, required: true, kind: 'money', aliases: ['Loan Amount'], accepts: 'What is asked for, above zero.', example: '150000.00' },
  { key: 'months', header: 'Months', width: 10, required: true, kind: 'number', aliases: ['Tenure', 'Tenure (Months)'], accepts: 'The tenure in months.', example: '24' },
  { key: 'status', header: 'Status', width: 12, text: true, accepts: 'Not taken. Every row is a new application.', example: '' },
  { key: 'paid', header: 'Months Paid', width: 14, kind: 'number', aliases: ['MonthsPaid', 'Count'], accepts: 'Not taken: leave it empty or 0. A loan that is running is not loaded here.', example: '' },
  { key: 'batch', header: 'Batch', width: 16, text: true, aliases: ['Batch No', 'BatchNo'], accepts: 'The batch it is of, at most 20 characters.', example: 'WL-2612A' },
  { key: 'effective', header: 'Effective Date', width: 16, required: true, kind: 'date', aliases: ['EffectiveDate'], accepts: 'dd/mm/yyyy. The rate in force on this day applies.', example: '28/12/2026' },
];
const REPAID = [NUMBER, { key: 'amount', header: 'Amount', width: 18, required: true, kind: 'money', accepts: 'What was received from the member, above zero and not above what they owe in this fund.', example: '2500.00' }];
const ALL_OR_NONE = ['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.'];

async function template(fund) {
  const types = (await setup.types()).filter((t) => t.fund_id === fund.id && t.is_active);
  const list = { title: 'Loan Type', only: false, values: types.map((t) => [t.code, `${t.name}, ${t.months} months`]) };
  const own = { type: { list, example: types.length ? types[0].code : '' }, months: { example: types.length ? String(types[0].months) : '24' } };
  const buffer = await excel.buildTemplateWorkbook('Loan Applications', COLUMNS.map((c) => ({ ...c, ...own[c.key] })), [ALL_OR_NONE, ['Tests', 'A row that does not pass a test is shown, and may still be sent as not passed. It is then approved only with a written reason.']], { title: 'Loan Application Upload', about: [['Fund', fund.name]] });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_loan-application-upload_template.xlsx` };
}
async function repaymentTemplate(fund) {
  const buffer = await excel.buildTemplateWorkbook('Loan Repayments', REPAID, [ALL_OR_NONE, ['One paper', 'The file is one deposit: its date, its bank account and its teller or receipt number are given on the page.']], { title: 'Loan Repayment Upload', about: [['Fund', fund.name]] });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_loan-repayment-upload_template.xlsx` };
}

async function open(file, columns, what) {
  let sheet;
  try { sheet = await excel.readUpload(file.buffer, columns); } catch (_) { throw validationError('The file could not be read. Save it as .xlsx and upload it again.'); }
  if (sheet.headerErrors.length) throw validationError(sheet.headerErrors.join(' '));
  if (!sheet.rows.length) throw validationError(`The file has no ${what}.`);
  if (sheet.rows.length > MAX_ROWS) throw validationError(`The file has more than ${MAX_ROWS} rows. Split it.`);
  return sheet.rows.map((r) => ({ number: r.rowNumber, wrong: [], d: Object.fromEntries(columns.map((c) => [c.key, plain(r.data[c.key])])) }));
}

/** The members of these rows by the key of their number. */
async function membersOf(rows, conn) {
  const keys = [...new Set(rows.map((r) => keyOf(r.d.number)).filter(Boolean))];
  const ids = new Map();
  for (let i = 0; i < keys.length; i += 1000) for (const m of await members.byKeys(keys.slice(i, i + 1000), conn)) ids.set(m.key, m.id);
  const known = new Map((await repo.members([...new Set(ids.values())], conn)).map((m) => [m.id, m]));
  return (number) => known.get(ids.get(keyOf(number))) || null;
}
function readAmount(row) {
  let kobo = null;
  try { kobo = money.parse(row.d.amount); } catch (_) { kobo = null; }
  if (kobo === null || kobo <= 0n || kobo > rules.MOST) { row.wrong.push(row.d.amount ? `"${row.d.amount}" is not an amount above zero.` : 'The amount is missing.'); return null; }
  return money.toDecimal(kobo);
}
const nobody = (row) => row.wrong.push(row.d.number ? `No member has the number ${row.d.number}. Nobody is added to the register from here.` : 'The service number is missing.');

/** The rows of an applications file, each worked out and tested. */
async function readApplications(fund, file, conn = null) {
  const rows = await open(file, COLUMNS, 'applications');
  const memberOf = await membersOf(rows, conn);
  const types = (await setup.types(conn)).filter((t) => t.fund_id === fund.id);
  const seen = new Map();
  for (const r of rows) {
    const { d } = r;
    const member = memberOf(d.number);
    if (!member) nobody(r);
    const type = types.find((t) => [t.code, t.name].some((v) => v.toLowerCase() === d.type.toLowerCase()));
    if (!type) r.wrong.push(d.type ? `"${d.type}" is not a loan type of ${fund.name}.` : 'The loan type is missing.');
    else if (!type.is_active) r.wrong.push(`${type.name} takes no new applications.`);
    const amount = readAmount(r);
    const months = /^\d{1,3}$/.test(d.months) ? Number.parseInt(d.months, 10) : 0;
    if (!months || months > rules.MOST_MONTHS) r.wrong.push('The months are not a whole number.');
    if (d.paid && !/^0+$/.test(d.paid)) r.wrong.push('It has months paid. A loan that is running is not loaded here.');
    if (d.batch.length > 20 || (d.batch && !BATCH.test(d.batch))) r.wrong.push('The batch can be at most 20 letters, digits, spaces and . / - .');
    const day = parseTypedDate(d.effective.replace(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/, '$1/$2/$3'));
    if (!d.effective || !day.valid || !day.value) r.wrong.push(d.effective ? `"${d.effective}" is not a date.` : 'The effective date is missing.');
    if (member && type && d.batch) {
      const key = `${member.id}/${type.id}/${d.batch.toLowerCase()}`;
      if (seen.has(key)) r.wrong.push(`The same member is already in batch ${d.batch}, on row ${seen.get(key)}.`);
      else seen.set(key, r.number);
    }
    r.member = member;
    r.shown = { serviceNumber: member ? member.service_number : d.number, name: member ? member.full_name : [d.surname, d.others].filter(Boolean).join(' '), type: type ? type.name : d.type, batch: d.batch, amount: amount || '', months: d.months };
    if (r.wrong.length) continue;
    r.a = { type, member, amount, months, effectiveOn: day.value, batch: d.batch, loanId: null };
    try { r.result = await assess(r.a, conn); } catch (err) { if (err.status !== 422) throw err; r.wrong.push(err.message); continue; }
    // the old upload left out who was in the batch already; here the row is named instead
    if (r.result.failed.some((t) => t.key === 'batch')) r.wrong.push(`Already in batch ${d.batch}.`);
  }
  return rows;
}

const answer = (file, rows) => {
  const bad = rows.filter((r) => r.wrong.length);
  const weak = rows.filter((r) => !r.wrong.length && r.result && r.result.failed.length);
  const list = (bad.length ? bad : [...weak, ...rows.filter((r) => !weak.includes(r))]).slice(0, SHOWN);
  return { ok: !bad.length, file: file.originalname, count: rows.length, errorCount: bad.length, notPassed: weak.length, rows: list.map((r) => ({ row: r.number, ...r.shown, wrong: r.wrong, fails: r.result ? r.result.failed.map((t) => t.title) : [] })) };
};
const check = async (fund, file) => answer(file, await readApplications(fund, file));

const nameOf = (file) => String(file.originalname || 'a file').slice(0, 100);
/** The same file, checked again and saved: all of it or nothing. */
async function save(fund, file, body, actor) {
  return once(() => ledger.transaction(async (tx) => {
    const rows = await readApplications(fund, file, tx.connection);
    const said = answer(file, rows);
    if (!said.ok) return { saved: 0, ...said };
    if (said.notPassed && String(body && body.notPassed) !== String(said.notPassed)) throw conflict(`${said.notPassed} of these do not pass a test. Check the file again and send them as not passed, or take them out.`, 'DID_NOT_PASS');
    const numbers = await numbersFor(rows.map((r) => r.a), tx.connection);
    await repo.insertMany(rows.map((r, i) => rowOf(r.a, r.result, { number: numbers[i], remarks: `From ${nameOf(file)}`.slice(0, 200), actor, origin: 'uploaded' })), tx.connection);
    await audit.record(tx, actor, { action: 'INSERT', table: 'loans', recordId: nameOf(file), changes: [{ field: 'applications', from: null, to: `${rows.length} from ${nameOf(file)}` }, { field: 'did not pass', from: null, to: said.notPassed }] });
    return { ok: true, saved: rows.length };
  }));
}

/** The rows of a repayments file: whose, how much, and whether they owe it. */
async function readRepayments(fund, file, conn = null) {
  const rows = await open(file, REPAID, 'repayments');
  const memberOf = await membersOf(rows, conn);
  const seen = new Map();
  for (const r of rows) {
    r.member = memberOf(r.d.number);
    if (!r.member) nobody(r);
    r.amount = readAmount(r);
    if (r.member && seen.has(r.member.id)) r.wrong.push(`The same member is already on row ${seen.get(r.member.id)}.`);
    else if (r.member) seen.set(r.member.id, r.number);
    r.shown = { serviceNumber: r.member ? r.member.service_number : r.d.number, name: r.member ? r.member.full_name : '', amount: r.amount || '' };
  }
  const owed = new Map((await receipts.owedBy(fund.id, [...seen.keys()], conn)).map((o) => [o.member_id, o.owed]));
  for (const r of rows.filter((x) => !x.wrong.length)) {
    const own = owed.get(r.member.id);
    if (!own || money.parse(own) === 0n) r.wrong.push(`This member owes on no loan of ${fund.name}.`);
    else if (money.parse(r.amount) > money.parse(own)) r.wrong.push(`They owe ${money.format(money.parse(own))}: more than that is not taken.`);
  }
  return rows;
}
const checkRepayments = async (fund, file) => { const rows = await readRepayments(fund, file); return { ...answer(file, rows), amount: money.toDecimal(rows.reduce((t, r) => money.add(t, money.parse(r.amount || '0.00')), 0n)) }; };

/** body: { receivedOn, bankAccountId, reference, note }. */
async function saveRepayments(fund, file, body, actor) {
  const errors = {};
  const paper = await repayments.readPaper(fund, body, errors);
  throwIf(errors);
  return repayments.once(() => ledger.transaction(async (tx) => {
    const rows = await readRepayments(fund, file, tx.connection);
    if (rows.some((r) => r.wrong.length)) return { saved: 0, ...answer(file, rows) };
    const { id } = await repayments.insert(tx, actor, fund, { ...paper, note: paper.note || `From ${nameOf(file)}` }, rows.map((r) => ({ memberId: r.member.id, loanId: null, amount: r.amount })), 'uploaded');
    return { ok: true, saved: rows.length, id };
  }));
}

module.exports = { template, repaymentTemplate, check, save, checkRepayments, saveRepayments };
