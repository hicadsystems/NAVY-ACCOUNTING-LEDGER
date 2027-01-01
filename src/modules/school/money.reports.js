'use strict';

/*
 * What the terms, payments and claims come to: the figures and the waiting list of School Overview and of the dashboard, a
 * student's claim and payment history, and their printouts and workbooks. What a page lists is asked of the page's own
 * service, so that paper and screen say the same.
 */
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const { person } = require('../../shared/person');
const { renderPdf, today } = require('../../shared/printouts');
const { conflict } = require('../../shared/errors');
const { can } = require('../../middleware/access');
const accounts = require('./accounts.repo');
const claimsRepo = require('./claims.repo');
const heldRepo = require('./held.repo');
const claims = require('./claims.service');
const payments = require('./payments.service');
const paymentsRepo = require('./payments.repo');
const repo = require('./reports.repo');
const rules = require('./money.rules');
const students = require('./students.service');
const terms = require('./terms.service');
const termsRepo = require('./terms.repo');
const { GENDERS, LEVELS, NOT_GIVEN, SCHEME_NAME, ageOn } = require('./school.rules');

const MOST_PAPER = 8000;
const MOST_EXCEL = 60000;
const kobo = (text) => money.parse(text || '0.00');
const sum = (rows, key) => money.toDecimal(rules.sum(rows.map((r) => kobo(r[key]))));
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sub = (what) => `${what}  |  Printed ${today()}`;
const fact = (label, value, kind) => ({ label, value, ...(kind ? { kind } : {}) });
const stamp = () => clock.today();
const HELD_WHY = Object.freeze({ short: 'Less than the charge came', over: 'More than the charge came', unknown: 'Nothing was owed then' });

// ---- the overview, and the dashboard's part of it ----

const JOBS = Object.freeze({
  term: ['school.terms', 'Initiate Term', 'school/admin?tab=term'], session: ['school.terms', 'New Session Processing', 'school/admin?tab=session'], upload: ['school.payments', 'Payment Update', 'school/payments'], claim: ['school.claims', 'Initiate Claim', 'school/claims'],
  school: ['school.claims', 'Claim School Reimbursement', 'school/claims?deduction='], file: ['school.claims', 'Reimbursement Upload', 'school/claims?deduction='], accounts: ['school.setup', 'School Accounts', 'school/admin?tab=accounts'],
  amounts: ['school.setup', 'School Amounts', 'school/admin?tab=amounts'],
});
/** Everything of the school that waits for a second person and `user` may see: [{ title, text, amount, by, href }]. */
async function waiting(user) {
  return (await repo.waiting()).filter((w) => can(user, JOBS[w.job][0], 'view')).map((w) => {
    const [, title, href] = JOBS[w.job];
    const own = { upload: `${href}/${w.id}`, claim: `${href}/${w.id}`, school: `${href}${w.id}`, file: `${href}${w.id}` }[w.job] || href;
    const text = ['term', 'session'].includes(w.job) ? rules.termLabel({ session: w.number, term: Number.parseInt(w.name, 10) }) : [w.number, w.name].filter(Boolean).join(' · ');
    return { job: w.job, id: w.id, title: w.reversal ? `${title}: reversal` : title, text, amount: w.amount === '0.00' ? null : w.amount, by: person(w, 'entered'), at: w.at, href: own };
  });
}

/** The money of School Overview: the present term, its charge by school, the claims and the defaulters. */
async function figures() {
  const [term, claimed, owing] = [await termsRepo.current(), await claimsRepo.countClaims({ show: 'all' }), await paymentsRepo.countCharges({ defaulters: true })];
  const rows = term ? await paymentsRepo.standing(term.id) : [];
  return {
    term: term ? terms.termShape(term) : null, due: sum(rows, 'due'), received: sum(rows, 'received'), fromHeld: sum(rows, 'from_held'), owed: sum(rows, 'owed'), schools: new Map(rows.map((r) => [r.school_id, { due: r.due, received: r.received, fromHeld: r.from_held, owed: r.owed }])),
    leftOfClaims: claimed.claim_left, defaulters: { students: owing.students, owed: owing.owed },
  };
}

/** The dashboard's lines, for the school's own fund and whoever may see them: [{ title, text, amount, by, href }]. */
async function waitingOf(fundId, user) {
  const set = await accounts.current();
  return set && set.fund_id !== fundId ? [] : waiting(user);
}

// ---- one student's money ----

/** Money held of a student, each with what it paid: [{ uploadId, from, why, amount, used, left, uses: [{ termLabel, amount }] }]. */
async function heldOf(studentId) {
  const uses = await heldRepo.usesOf(studentId);
  return (await heldRepo.ofStudent(studentId)).map((k) => ({
    uploadId: k.upload_id, from: k.upload_id ? k.number : 'Brought in', termLabel: k.upload_id ? rules.termLabel(k) : '', why: k.upload_id ? HELD_WHY[k.state] : k.reason,
    amount: k.amount, used: k.used, left: money.toDecimal(money.subtract(kobo(k.amount), kobo(k.used))),
    uses: uses.filter((u) => (k.line_id ? u.line_id === k.line_id : u.brought_id === k.brought_id)).map((u) => ({ termLabel: rules.termLabel(u), amount: u.amount })),
  }));
}
/** Claim history, payment history and money held: { student, claim, claims, charges, held, totals }. */
async function studentMoney(rawStudent) {
  const of = await claims.ofStudent(rawStudent);
  const charges = (await paymentsRepo.charges({ studentId: of.student.id }, { limit: 500, order: 'term' })).map(payments.chargeShape);
  const held = await heldOf(of.student.id);
  return { ...of, charges, held, totals: { charged: sum(charges, 'amount'), fromHeld: sum(charges, 'fromHeld'), held: sum(held, 'amount'), heldUsed: sum(held, 'used'), heldLeft: sum(held, 'left'), paid: sum(charges, 'paid'), owed: sum(charges, 'owed'), claimed: sum(of.paid, 'amount') } };
}
async function printStudentMoney(rawStudent, generatedBy) {
  const [r, s] = [await studentMoney(rawStudent), await students.get(rawStudent)];
  const buffer = await renderPdf('student-record', { fund: SCHEME_NAME,
    title: 'STUDENT FINANCIAL RECORD', ref: s.regNumber, generatedBy, subtitle: sub(s.school),
    facts: [fact('Name', s.name), fact('School', s.school), fact('Class', s.class), fact('Status', s.statusLabel), fact('Parent', s.parentName || s.oldParentName), fact('Parent Status', s.parentStatusLabel)],
    groups: [
      {
        heading: 'Claim History', empty: 'No school fee has been paid from a claim.', columns: [{ label: 'Date', key: 'date', kind: 'date', w: '13%' }, { label: 'Voucher No', key: 'voucher', kind: 'code', w: '20%' }, { label: 'Term', key: 'termLabel', kind: 'name' }, { label: 'School Fee Paid', key: 'amount', kind: 'money', w: '20%' }],
        rows: r.paid, totals: r.paid.length ? { termLabel: 'Total', amount: r.totals.claimed } : null,
      },
      {
        heading: 'Payment History', empty: 'No term has been charged.', columns: [{ label: 'Term', key: 'termLabel', kind: 'name' }, { label: 'Charged', key: 'amount', kind: 'money', w: '17%' }, { label: 'From Money Held', key: 'fromHeld', kind: 'money', w: '17%' }, { label: 'Paid', key: 'paid', kind: 'money', w: '17%' }, { label: 'Owed', key: 'owed', kind: 'money', w: '17%' }],
        rows: r.charges, totals: r.charges.length ? { termLabel: 'Total', amount: r.totals.charged, fromHeld: r.totals.fromHeld, paid: r.totals.paid, owed: r.totals.owed } : null,
      },
      {
        heading: 'Money Held', empty: 'No money is held for the student.', columns: [{ label: 'From', key: 'from', kind: 'code', w: '20%' }, { label: 'Why', key: 'why', kind: 'name' }, { label: 'Paid', key: 'paid', w: '24%' }, { label: 'Held', key: 'amount', kind: 'money', w: '13%' }, { label: 'Used', key: 'used', kind: 'money', w: '13%' }, { label: 'Left', key: 'left', kind: 'money', w: '13%' }],
        rows: r.held.map((k) => ({ ...k, paid: k.uses.map((u) => `${u.termLabel}: ${money.format(kobo(u.amount))}`).join(', ') })), totals: r.held.length ? { why: 'Total', amount: r.totals.held, used: r.totals.heldUsed, left: r.totals.heldLeft } : null,
      },
    ],
  });
  return { buffer, fileName: `NAVY-LEDGER_student-record_${s.regNumber.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf` };
}
async function printClaimSummary(rawStudent, generatedBy) {
  const { student: s, claim: c, paid } = await claims.ofStudent(rawStudent);
  if (!c) throw conflict(`No claim has been granted to ${s.name}.`, 'NO_CLAIM');
  const buffer = await renderPdf('school-claim-summary', { fund: SCHEME_NAME,
    title: 'CLAIM SUMMARY', ref: s.regNumber, generatedBy, subtitle: sub(c.number),
    facts: [fact('Name', s.name), fact('School', s.school), fact('Class', s.class), fact('Claim Amount', c.amount, 'money'), fact('Paid to Date', c.paidOut, 'money'), fact('Left', c.left, 'money')],
    table: {
      columns: [{ label: 'Date', key: 'date', kind: 'date', w: '13%' }, { label: 'Voucher No', key: 'voucher', kind: 'code', w: '20%' }, { label: 'Term', key: 'termLabel', kind: 'name' }, { label: 'Amount', key: 'amount', kind: 'money', w: '18%' }],
      rows: paid, totals: paid.length ? { termLabel: 'Total', amount: sum(paid, 'amount') } : null, empty: 'No school fee has been paid from the claim.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_claim-summary_${s.regNumber.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf` };
}

// ---- the schedule, the discrepancies and the defaulters ----

const few = (n, most, what) => { if (n > most) throw conflict(`This list has ${n} rows, too many for one ${what}. Choose a school first.`, 'TOO_MANY'); };
const REG = { label: 'Reg No', key: 'regNumber', kind: 'code', w: '11%' };
const NAME = { label: 'Name', key: 'name', kind: 'name' };
const NO = { label: 'No', kind: 'index', w: '5%' };
const cash = (label, key, w = '12%') => ({ label, key, kind: 'money', w });
const column = (key, header, width) => ({ key, header, width, text: true });
const naira = (key, header, width = 16) => ({ key, header, width, kind: 'money' });
const ABOUT = ['Scheme', SCHEME_NAME];
const file = (name, kind) => `NAVY-LEDGER_${name}_${stamp()}.${kind}`;

async function scheduleRows(query, most, what) {
  const { term, f } = await payments.readSchedule(query);
  const c = await payments.scheduleTotals(f);
  few(c.n, most, what);
  const rows = (await paymentsRepo.charges(f, { limit: most })).map(payments.chargeShape);
  const notListed = c.whole.n ? `Not listed: ${count(c.whole.n, 'student')} whose whole charge, ${money.format(kobo(c.whole.amount))}, money held paid.` : '';
  return { term, rows, c, notListed, school: f.schoolId ? (rows[0] || { school: 'One school' }).school : 'All Schools', q: f.q };
}
async function printSchedule(query, generatedBy) {
  const { term, rows, c, notListed, school, q } = await scheduleRows(query, MOST_PAPER, 'printout');
  const label = rules.termLabel(term);
  const buffer = await renderPdf('school-schedule', { fund: SCHEME_NAME,
    title: 'PAYMENT SCHEDULE', generatedBy, orientation: 'landscape', subtitle: sub(label), facts: [fact('School', school), fact('Term', label), fact('Students', String(rows.length)), ...(notListed ? [fact('Not Listed', notListed.replace('Not listed: ', ''))] : []), ...(q ? [fact('Search', q)] : [])],
    table: { columns: [NO, REG, NAME, { label: 'School', key: 'school', w: '18%' }, { label: 'City', key: 'city', w: '10%' }, { label: 'Type', key: 'level', w: '8%' }, cash('Charge', 'amount', '11%'), cash('From Money Held', 'fromHeld', '11%'), cash('Amount to Pay', 'toPay', '11%')], rows, totals: { name: 'Total', amount: c.charged, fromHeld: c.from_held, toPay: c.total_amount }, empty: 'No student was charged for this term.' },
  });
  return { buffer, fileName: file('payment-schedule', 'pdf') };
}
/** In the columns of the payment file, so that a school can fill in what was paid and send it back. */
async function exportSchedule(query, by) {
  const { term, rows, c, notListed, school } = await scheduleRows(query, MOST_EXCEL, 'workbook');
  const buffer = await excel.buildExportWorkbook('Payment Schedule', {
    title: 'Payment Schedule', by, about: [ABOUT, ['Term', rules.termLabel(term)], ['School', school], ['Students', String(rows.length)]],
    columns: [column('regNumber', 'REG_NUMBER', 20), column('school', 'SCHOOLNAME', 28), naira('toPay', 'AMOUNT'), column('surname', 'SURNAME', 20), column('firstName', 'FIRST_NAME', 20), column('city', 'CITY', 16), column('level', 'TYPE', 12), column('session', 'PERIOD', 12), column('termName', 'TERM', 14), naira('amount', 'CHARGE'), naira('fromHeld', 'FROM_MONEY_HELD', 20)],
    rows: rows.map((r) => ({ ...r, termName: rules.termLabel(r).replace(` ${r.session}`, '') })), totals: { regNumber: 'Total', toPay: c.total_amount, amount: c.charged, fromHeld: c.from_held }, notes: [...(rows.length ? [] : ['No student was charged for this term.']), ...(notListed ? [notListed] : [])],
  });
  return { buffer, fileName: file('payment-schedule', 'xlsx') };
}

/** What was used of money held is known once the upload is posted. */
const posted = (upload) => !!upload && upload.status === 'posted';
async function differenceRows(query, most, what) {
  const upload = query.upload ? await payments.find(query.upload) : null;
  const f = { uploadId: upload ? upload.id : null, pending: !upload, differs: true, q: String(query.q || '').trim().slice(0, 100) };
  const c = await paymentsRepo.countLines(f);
  few(c.n, most, what);
  return { upload, unsettled: c.unsettled, rows: (await paymentsRepo.listLines(f, { limit: most })).map(payments.lineShape).map((l) => ({ ...l, name: l.name || 'Not found', act: l.actionLabel || (l.settled ? 'None needed' : 'Not settled') })) };
}
async function printDifferences(query, generatedBy) {
  const { upload, rows, unsettled } = await differenceRows(query, MOST_PAPER, 'printout');
  const buffer = await renderPdf('school-discrepancy', { fund: SCHEME_NAME,
    title: 'PAYMENT DISCREPANCIES', ref: upload ? upload.number : undefined, generatedBy, orientation: 'landscape', subtitle: sub(upload ? `${upload.school_name}, ${rules.termLabel(upload)}` : 'Uploads not yet posted'),
    facts: [fact('Upload', upload ? upload.number : 'All open uploads'), fact('Differences', String(rows.length)), fact('Still to Settle', String(unsettled))],
    table: {
      columns: [NO, REG, NAME, ...(upload ? [] : [{ label: 'School', key: 'school', w: '12%' }, { label: 'City', key: 'city', w: '7%' }, { label: 'Type', key: 'level', w: '8%' }]), cash('Amount', 'expected', '8%'), cash('Paid', 'amount', '8%'), { label: 'What', key: 'what', w: '8%' }, { label: 'Action', key: 'act', w: '12%' }, cash('Held', 'held', '8%'), ...(posted(upload) ? [cash('Used', 'used', '8%'), cash('Left', 'left', '8%')] : [])],
      rows, totals: { name: 'Total', expected: sum(rows, 'expected'), amount: sum(rows, 'amount'), held: sum(rows, 'held'), used: sum(rows, 'used'), left: sum(rows, 'left') }, empty: 'No difference.',
    },
  });
  return { buffer, fileName: file(upload ? `discrepancies_${upload.number}` : 'discrepancies', 'pdf') };
}
async function exportDifferences(query, by) {
  const { upload, rows } = await differenceRows(query, MOST_EXCEL, 'workbook');
  const buffer = await excel.buildExportWorkbook('Discrepancies', {
    title: 'Payment Discrepancies', by, about: [ABOUT, ['Upload', upload ? upload.number : 'All open uploads'], ['Differences', String(rows.length)]],
    columns: [column('regNumber', 'REG_NUMBER', 20), column('surname', 'SURNAME', 20), column('school', 'SCHOOLNAME', 28), column('city', 'SCHOOL_CITY', 16), column('level', 'SCHOOL_TYPE', 14), naira('expected', 'EXPECTED'), naira('amount', 'PAID'), column('session', 'PERIOD', 12), column('termName', 'TERM', 14), column('what', 'WHAT', 18), column('act', 'ACTION', 24), naira('held', 'HELD'), ...(posted(upload) ? [naira('used', 'USED'), naira('left', 'LEFT')] : [])],
    rows, totals: { regNumber: 'Total', expected: sum(rows, 'expected'), amount: sum(rows, 'amount'), held: sum(rows, 'held'), ...(posted(upload) ? { used: sum(rows, 'used'), left: sum(rows, 'left') } : {}) }, notes: rows.length ? [] : ['No difference.'],
  });
  return { buffer, fileName: file(upload ? `discrepancies_${upload.number}` : 'discrepancies', 'xlsx') };
}

async function defaulterRows(query, most, what) {
  const f = payments.readDefaulters(query);
  const c = await paymentsRepo.countCharges(f);
  few(c.n, most, what);
  return { f, c, rows: (await paymentsRepo.charges(f, { limit: most, order: 'term' })).map(payments.chargeShape).map((r) => ({ ...r, termName: rules.termLabel(r).replace(` ${r.session}`, '') })) };
}
async function printDefaulters(query, generatedBy) {
  const { f, c, rows } = await defaulterRows(query, MOST_PAPER, 'printout');
  const buffer = await renderPdf('school-defaulters', { fund: SCHEME_NAME,
    title: 'DEFAULTERS', generatedBy, orientation: 'landscape', subtitle: sub(f.session ? `Session ${f.session}` : 'All sessions'), facts: [fact('Session', f.session || 'All'), fact('Students', String(c.students)), fact('Total Owed', c.owed, 'money'), ...(f.q ? [fact('Search', f.q)] : [])],
    table: { columns: [NO, REG, NAME, { label: 'School', key: 'school', w: '20%' }, { label: 'Session', key: 'session', w: '9%' }, { label: 'Term', key: 'termName', w: '10%' }, cash('Owed', 'owed')], rows, totals: { name: 'Total', owed: c.owed }, empty: 'No defaulter.' },
  });
  return { buffer, fileName: file('defaulters', 'pdf') };
}
async function exportDefaulters(query, by) {
  const { f, c, rows } = await defaulterRows(query, MOST_EXCEL, 'workbook');
  const buffer = await excel.buildExportWorkbook('Defaulters', {
    title: 'Defaulters', by, about: [ABOUT, ['Session', f.session || 'All'], ['Charges', String(rows.length)]],
    columns: [column('regNumber', 'REG_NUMBER', 20), column('name', 'FULL_NAME', 30), column('school', 'SCHOOL', 28), column('session', 'PERIOD', 12), column('termName', 'TERM', 14), naira('owed', 'AMOUNT')],
    rows, totals: { regNumber: 'Total', owed: c.owed }, notes: rows.length ? [] : ['No defaulter.'],
  });
  return { buffer, fileName: file('defaulters', 'xlsx') };
}

// ---- the claims ----

/** The students on claim, school by school, with this term's school fee. */
async function claimRows(query) {
  const term = await terms.present();
  const f = claims.readList(query);
  const day = clock.today();
  const rows = (await claimsRepo.onClaim({ schoolId: f.schoolId, session: term.session, term: term.term, termId: term.id })).map((r) => ({
    regNumber: r.reg_number, name: r.full_name, surname: r.surname, sex: GENDERS[r.gender] || NOT_GIVEN, age: String(ageOn({ birthDate: r.birth_date, ageGiven: r.age_given, ageGivenOn: r.age_given_on }, day) ?? NOT_GIVEN), parent: r.parent_name || '', class: r.class_name, school: r.school_name, level: LEVELS[r.level],
    claim: r.amount, fee: r.fee, left: r.claim_left,
  }));
  return { term, rows, totals: { claim: sum(rows, 'claim'), fee: sum(rows, 'fee'), left: sum(rows, 'left') } };
}
async function printClaims(query, generatedBy) {
  const { term, rows, totals } = await claimRows(query);
  few(rows.length, MOST_PAPER, 'printout');
  const label = rules.termLabel(term);
  const schools = [...new Set(rows.map((r) => r.school))];
  const buffer = await renderPdf('school-claim-report', { fund: SCHEME_NAME,
    title: 'CLAIM PAYMENT REPORT', generatedBy, orientation: 'landscape', subtitle: sub(label), facts: [fact('Term', label), fact('Students on Claim', String(rows.length)), fact('Left of Claims', totals.left, 'money')],
    table: {
      columns: [REG, NAME, { label: 'Sex', key: 'sex', w: '6%' }, { label: 'Age', key: 'age', kind: 'num', w: '4%' }, { label: 'Type', key: 'level', w: '8%' }, { label: 'Class', key: 'class', w: '9%' }, cash('Claim Amount', 'claim'), cash('School Fee', 'fee', '11%'), cash('Left', 'left', '11%')],
      rows: schools.flatMap((school) => [{ group: school }, ...rows.filter((r) => r.school === school).map((r) => ({ ...r, fee: r.fee || '' }))]), totals: { name: 'Total', ...totals }, empty: 'No student is on claim.',
    },
  });
  return { buffer, fileName: file('claim-payment-report', 'pdf') };
}
async function exportClaims(query, by) {
  const { term, rows, totals } = await claimRows(query);
  const buffer = await excel.buildExportWorkbook('Claim Payment Report', {
    title: 'Claim Payment Report', by, about: [ABOUT, ['Term', rules.termLabel(term)], ['Students on Claim', String(rows.length)]],
    columns: [column('regNumber', 'Reg_Number', 20), column('surname', 'Surname', 20), column('sex', 'Sex', 10), { key: 'age', header: 'Age', width: 8, kind: 'number' }, column('parent', 'ParentName', 28), column('class', 'ClassName', 14), column('school', 'Schoolname', 28), column('level', 'SchoolType', 14), naira('claim', 'ClaimAmount'), naira('fee', 'FeeAmount'), naira('left', 'Left'), column('period', 'Period', 24)],
    rows: rows.map((r) => ({ ...r, period: rules.termLabel(term) })), totals: { regNumber: 'Total', ...totals }, notes: rows.length ? [] : ['No student is on claim.'],
  });
  return { buffer, fileName: file('claim-payment-report', 'xlsx') };
}

/** For the document's own page: the record of the school that made it, { label, href }, or null. */
async function ofDocument(rawId, user) {
  const r = await repo.ofDocument(rawId);
  if (!r || !can(user, JOBS[r.job][0], 'view')) return null;
  const at = r.job === 'upload' || r.job === 'claim' ? `${JOBS[r.job][2]}/${r.id}` : ['school', 'file'].includes(r.job) ? `${JOBS[r.job][2]}${r.id}` : JOBS[r.job][2];
  return { label: `${JOBS[r.job][1]}: ${r.job === 'term' || r.job === 'session' ? rules.termLabel({ session: r.number, term: Number.parseInt(r.name, 10) }) : r.number}`, href: at };
}

module.exports = {
  waiting, waitingOf, figures, studentMoney, printStudentMoney, printClaimSummary, printSchedule, exportSchedule, printDifferences, exportDifferences, printDefaulters, exportDefaulters, printClaims, exportClaims, ofDocument,
};
