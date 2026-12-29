'use strict';

/*
 * What the school's records say, on the screen, on paper and in Excel: the overview, the Nominal Roll, the list of
 * students, the schools, the school fees and the School Summary. A figure that needs the terms, payments or claims (WP9)
 * is left out here, not shown as nought.
 */
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const { renderPdf, today } = require('../../shared/printouts');
const { conflict } = require('../../shared/errors');
const { PAGE_SIZE, searchText, toId, paging } = require('../../shared/request');
const rules = require('./school.rules');
const repo = require('./students.repo');
const setupRepo = require('./setup.repo');
const students = require('./students.service');
const setup = require('./setup.service');

// one printout or workbook at most
const MOST_PAPER = 8000;
const MOST_EXCEL = 60000;
const ROLL_STATUS = { current: 'Current', active: 'Active', on_claim: 'On Claim', left: 'Former', all: 'All' };
const SORTS = { name: 'Name', reg: 'Registration Number', school: 'School', class: 'Class', age: 'Age' };
const pick = (map, key, fallback) => (Object.prototype.hasOwnProperty.call(map, String(key)) ? key : fallback);
const sub = (what) => `${rules.SCHEME_NAME}  |  ${what}  |  Printed ${today()}`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const total = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0);

// ---- the overview and the summary ----

function schoolRow(r) {
  return { id: r.id, code: r.code, school: r.name, level: r.level, levelLabel: rules.LEVELS[r.level], strength: r.strength, students: r.active_n + r.claim_n, day: r.day_n, boarding: r.boarding_n, left: r.left_n, active: !!r.is_active };
}
async function overview() {
  const [rows, counts, statuses, amounts] = await Promise.all([repo.bySchool(), repo.counts(), repo.byParentStatus(), setup.amounts({ id: 0 })]);
  const schools = rows.map(schoolRow).filter((s) => s.active || s.students);
  return {
    schools, counts,
    levels: Object.entries(rules.LEVELS).map(([level, label]) => ({ level, label, schools: schools.filter((s) => s.level === level).length, students: total(schools.filter((s) => s.level === level), 'students') })),
    parents: Object.entries(rules.PARENT_STATUSES).map(([status, label]) => ({ status, label, students: (statuses.find((s) => s.status === status) || { n: 0 }).n })),
    waiting: amounts.waiting.map(({ id, kindLabel, fromLabel, enteredBy, enteredAt }) => ({ id, kindLabel, fromLabel, enteredBy, enteredAt })),
  };
}
async function summary() {
  const rows = (await repo.bySchool()).map(schoolRow).filter((s) => s.active || s.students || s.left);
  return { groups: [['secondary', 'NNSS (Secondary)'], ['primary', 'NNPS (Primary)']].map(([level, heading]) => {
    const of = rows.filter((r) => r.level === level);
    return { level, heading, rows: of, totals: Object.fromEntries(['strength', 'students', 'day', 'boarding', 'left'].map((k) => [k, total(of, k)])) };
  }) };
}

// ---- the Nominal Roll ----

function readRoll(query) {
  const status = pick(ROLL_STATUS, query.status, 'current');
  return {
    sort: pick(SORTS, query.sort, 'name'), status,
    f: { status: status === 'all' ? '' : status, schoolId: toId(query.schoolId), classId: toId(query.classId), parentStatus: pick(rules.PARENT_STATUSES, query.parentStatus, ''), q: searchText(query.q) },
  };
}
async function roll(query) {
  const { sort, f } = readRoll(query);
  const p = paging(await repo.count(f), query.page);
  const day = clock.today();
  return { ...p, rows: (await repo.list(f, { limit: PAGE_SIZE, offset: p.offset, sort })).map((r) => students.shape(r, day)) };
}
/** Every row of a filter, or a refusal when there are more than one printout or workbook takes. */
async function whole(f, sort, most, what) {
  const n = await repo.count(f);
  if (n > most) throw conflict(`This list has ${n} students, too many for one ${what}. Choose a school or a class first.`, 'TOO_MANY');
  const day = clock.today();
  return (await repo.list(f, { limit: most, offset: 0, sort })).map((r) => students.shape(r, day));
}
async function namesOf(f) {
  const [schools, classes] = await Promise.all([setupRepo.allSchools(), setupRepo.classes()]);
  const name = (rows, id) => (rows.find((r) => r.id === id) || { name: 'All' }).name;
  return { school: name(schools, f.schoolId), class: name(classes, f.classId) };
}
const ageText = (s) => (s.age === null ? '' : String(s.age));

async function printRoll(query, generatedBy) {
  const { sort, status, f } = readRoll(query);
  const [rows, names] = await Promise.all([whole(f, sort, MOST_PAPER, 'printout'), namesOf(f)]);
  const buffer = await renderPdf('nominal-roll', {
    title: 'NOMINAL ROLL', generatedBy, subtitle: sub(count(rows.length, 'student')),
    facts: [
      { label: 'School', value: names.school }, { label: 'Class', value: names.class }, { label: 'Status', value: ROLL_STATUS[status] }, { label: 'Parent Status', value: rules.PARENT_STATUSES[f.parentStatus] || 'All' },
      { label: 'Sorted By', value: SORTS[sort] }, { label: 'Students', value: String(rows.length) }, ...(f.q ? [{ label: 'Search', value: f.q }] : []),
    ],
    table: {
      dense: true,
      columns: [
        { label: 'No', kind: 'index', w: '5%' }, { label: 'Reg No', key: 'regNumber', kind: 'code', w: '11%' }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Parent Name', key: 'parent', w: '15%' }, { label: 'Gender', key: 'genderLabel', w: '7%' },
        { label: 'Age', key: 'age', kind: 'num', w: '4%' }, { label: 'School Name', key: 'school', w: '15%' }, { label: 'School Type', key: 'levelLabel', w: '9%' }, { label: 'Class', key: 'class', w: '9%' }, { label: 'Parent Status', key: 'parentStatusLabel', w: '8%' },
      ],
      rows: rows.map((s) => ({ ...s, age: ageText(s), parent: s.parentName || s.oldParentName })), empty: 'No student is in this list.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_nominal-roll_${clock.today()}.pdf` };
}
const column = (key, header, width, more = {}) => ({ key, header, width, ...more });
async function exportRoll(query) {
  const { sort, f } = readRoll(query);
  const rows = await whole(f, sort, MOST_EXCEL, 'workbook');
  const buffer = await excel.buildListWorkbook('Nominal Roll', [
    column('regNumber', 'Reg_Number', 18, { text: true }), column('name', 'Full_Name', 34), column('genderLabel', 'Sex', 10), column('age', 'Age', 8), column('school', 'School', 26), column('class', 'Class', 14),
    column('parent', 'Parent_Name', 34), column('parentStatusLabel', 'Parent_Status', 16), column('boardingLabel', 'School_Type', 14), column('statusLabel', 'Status', 12),
  ], rows.map((s) => ({ ...s, age: ageText(s), parent: s.parentName || s.oldParentName })));
  return { buffer, fileName: `NAVY-LEDGER_nominal-roll_${clock.today()}.xlsx` };
}

/** Print List on Student Records: the list as the screen has it. */
async function printStudents(query, generatedBy) {
  const f = { status: query.tab === 'former' ? 'left' : 'current', schoolId: toId(query.schoolId), q: searchText(query.q) };
  const [rows, names] = await Promise.all([whole(f, 'name', MOST_PAPER, 'printout'), namesOf(f)]);
  const former = f.status === 'left';
  const buffer = await renderPdf('student-list', {
    title: former ? 'FORMER STUDENTS' : 'STUDENTS', generatedBy, subtitle: sub(count(rows.length, 'student')),
    facts: [{ label: 'School', value: names.school }, { label: 'Students', value: String(rows.length) }, ...(f.q ? [{ label: 'Search', value: f.q }] : [])],
    table: {
      dense: true,
      columns: [
        { label: 'Reg No', key: 'regNumber', kind: 'code', w: '11%' }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Parent Name', key: 'parent', w: '17%' }, { label: 'Gender', key: 'genderLabel', w: '7%' }, { label: 'Age', key: 'age', kind: 'num', w: '4%' },
        { label: 'Class', key: 'class', w: '9%' }, { label: 'School', key: 'school', w: '17%' }, former ? { label: 'Left', key: 'left', w: '16%' } : { label: 'Phone', key: 'phone', w: '12%' },
      ],
      rows: rows.map((s) => ({ ...s, age: ageText(s), parent: s.parentName || s.oldParentName, left: former ? `${s.leftReason} ${s.leftOn.split('-').reverse().join('/')}` : '' })), empty: 'No student is in this list.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_students_${clock.today()}.pdf` };
}

// ---- the summary, the schools and the fees ----

const text = (v) => (v === null || v === undefined ? '' : String(v));
async function printSummary(generatedBy) {
  const { groups } = await summary();
  const buffer = await renderPdf('school-summary', {
    title: 'SCHOOL SUMMARY', generatedBy, subtitle: sub(count(total(groups.flatMap((g) => g.rows), 'students'), 'student')),
    facts: [{ label: 'Analysis Of', value: `Nigerian Navy ${rules.SCHEME_NAME}` }, { label: 'Academic Session', value: rules.sessionOf(clock.today()) }],
    groups: groups.map((g) => ({
      heading: g.heading,
      columns: [{ label: 'SN', kind: 'index', w: '7%' }, { label: 'School', key: 'school', kind: 'name' }, { label: 'Strength', key: 'strength', kind: 'num', w: '14%' }, { label: 'Students in the Scheme', key: 'students', kind: 'num', w: '20%' }, { label: 'Day', key: 'day', kind: 'num', w: '11%' }, { label: 'Boarding', key: 'boarding', kind: 'num', w: '13%' }],
      rows: g.rows.map((r) => ({ school: r.school, strength: text(r.strength), students: text(r.students), day: text(r.day), boarding: text(r.boarding) })),
      totals: { school: 'Total', strength: text(g.totals.strength), students: text(g.totals.students), day: text(g.totals.day), boarding: text(g.totals.boarding) },
    })),
  });
  return { buffer, fileName: `NAVY-LEDGER_school-summary_${clock.today()}.pdf` };
}
async function exportSummary() {
  const { groups } = await summary();
  const buffer = await excel.buildListWorkbook('School Summary', [column('school', 'School', 28), column('levelLabel', 'Level', 14), column('strength', 'Strength', 12), column('students', 'Students_In_Scheme', 20), column('day', 'Day', 10), column('boarding', 'Boarding', 12), column('left', 'Left', 10)], groups.flatMap((g) => g.rows));
  return { buffer, fileName: `NAVY-LEDGER_school-summary_${clock.today()}.xlsx` };
}

const SCHOOLS_MOST = 2000;
async function printSchools(query, generatedBy) {
  const { rows } = await setup.schools({ q: query.q }, SCHOOLS_MOST);
  const buffer = await renderPdf('static-table-list', {
    title: 'SCHOOLS', generatedBy, orientation: 'landscape', subtitle: sub(count(rows.length, 'school')), facts: searchText(query.q) ? [{ label: 'Search', value: searchText(query.q) }] : [],
    table: {
      columns: [
        { label: 'No', kind: 'index', w: '5%' }, { label: 'School Code', key: 'code', kind: 'code', w: '9%' }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Address', key: 'address', w: '22%' }, { label: 'City', key: 'city', w: '12%' },
        { label: 'State', key: 'state', w: '12%' }, { label: 'Level', key: 'levelLabel', w: '9%' }, { label: 'Strength', key: 'strength', kind: 'num', w: '8%' }, { label: 'Status', key: 'status', w: '7%' },
      ],
      rows: rows.map((s) => ({ ...s, strength: text(s.strength), status: s.active ? 'Active' : 'Inactive' })),
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_schools_${clock.today()}.pdf` };
}
async function exportSchools(query) {
  const { rows } = await setup.schools({ q: query.q }, SCHOOLS_MOST);
  const buffer = await excel.buildListWorkbook('Schools', [
    column('code', 'School_Code', 14, { text: true }), column('name', 'Name', 30), column('address', 'Address', 40), column('city', 'City', 18), column('state', 'State', 18), column('levelLabel', 'Level', 14), column('localGovernment', 'Local_Government', 22),
    column('strength', 'Strength', 12), column('students', 'Students_In_Scheme', 20), column('status', 'Status', 12),
  ], rows.map((s) => ({ ...s, status: s.active ? 'Active' : 'Inactive' })));
  return { buffer, fileName: `NAVY-LEDGER_schools_${clock.today()}.xlsx` };
}

async function feeRows(query) {
  const f = await setup.fees(query);
  return { ...f, rows: f.rows.filter((r) => r.id) };
}
async function printFees(query, generatedBy) {
  const f = await feeRows(query);
  const buffer = await renderPdf('school-fees', {
    title: 'SCHOOL FEES', generatedBy, subtitle: sub(`${f.termLabel} ${f.session}`), facts: [{ label: 'Session', value: f.session }, { label: 'Entries', value: String(f.rows.length) }],
    table: {
      columns: [{ label: 'Session', key: 'session', w: '14%' }, { label: 'Term', key: 'termLabel', w: '16%' }, { label: 'Parent Status', key: 'parentStatusLabel', w: '16%' }, { label: 'Type', key: 'boardingLabel', w: '13%' }, { label: 'Category', key: 'levelLabel' }, { label: 'Amount', key: 'amount', kind: 'money', w: '18%' }],
      rows: f.rows, empty: 'No fee is set for this term.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_school-fees_${f.session.replace('/', '-')}_term-${f.term}.pdf` };
}
async function exportFees(query) {
  const f = await feeRows(query);
  const buffer = await excel.buildListWorkbook('School Fees', [column('session', 'School_Session', 16), column('termLabel', 'Term', 16), column('boardingLabel', 'School_Type', 14), column('parentStatusLabel', 'Parent_Status', 16), column('levelLabel', 'Category', 16), column('amount', 'Amount', 18, { text: true })], f.rows);
  return { buffer, fileName: `NAVY-LEDGER_school-fees_${f.session.replace('/', '-')}_term-${f.term}.xlsx` };
}

module.exports = { overview, summary, roll, printRoll, exportRoll, printStudents, printSummary, exportSummary, printSchools, exportSchools, printFees, exportFees };
