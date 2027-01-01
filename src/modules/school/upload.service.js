'use strict';

/*
 * New Student Upload: many students from an Excel file in the old system's columns. Every row is checked before any is
 * saved, each mistake is named with its row, and all are saved or none. The file holds no parent: a person links each one
 * afterwards under To Link.
 *
 * Working choices (docs/reports/WP9A.md): the old columns have no Day or Boarding, so each student starts as Day; the
 * date of birth is a column of its own that may be left out, and an age alone is kept with the day it was uploaded.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const { parseTypedDate } = require('../../shared/dates');
const { validationError } = require('../../shared/errors');
const { EMAIL, PHONE } = require('../users/users.service');
const rules = require('./school.rules');
const setup = require('./setup.repo');
const repo = require('./students.repo');
const { inTransaction, YOUNGEST, OLDEST } = require('./students.service');

const MAX_ROWS = 10000;
const SHOWN = 100; // rows and mistakes sent back to the screen
// the values to choose from in every row; what the old files say is taken too (RATING, a school's name)
const STATUSES = Object.keys(rules.PARENT_STATUSES).join(', ');
const SEXES = { title: 'Sex', only: false, values: [['M', 'Male'], ['F', 'Female']] };
const PARENTS = { title: 'ParentalStatus', only: false, values: Object.keys(rules.PARENT_STATUSES) };
const COLUMNS = [
  { key: 'reg', header: 'Reg_Number', width: 18, required: true, text: true, aliases: ['RegNumber', 'Registration Number'], accepts: 'The registration number, at most 30 characters. No two students have the same one.', example: 'WS/0001' },
  { key: 'surname', header: 'Surname', width: 20, required: true, text: true, accepts: 'The student’s surname.', example: 'Example' },
  { key: 'first', header: 'FirstName', width: 20, required: true, text: true, aliases: ['First Name'], accepts: 'The first name.', example: 'Ada' },
  { key: 'middle', header: 'MiddleName', width: 20, text: true, aliases: ['Middle Name'], accepts: 'The middle name, when there is one.', example: '' },
  { key: 'sex', header: 'Sex', width: 10, required: true, text: true, aliases: ['Gender'], list: SEXES, accepts: 'M or F. Male and Female are taken too.', example: 'F' },
  { key: 'birth', header: 'DateOfBirth', width: 16, kind: 'date', aliases: ['Date Of Birth', 'DOB'], must: 'DateOfBirth or Age', accepts: 'The date of birth as dd/mm/yyyy. The age is worked out from it.', example: '09/03/2015' },
  { key: 'age', header: 'Age', width: 8, kind: 'number', must: 'DateOfBirth or Age', accepts: 'The age in years, only when the date of birth is not known.', example: '' },
  { key: 'category', header: 'ClassCategory', width: 18, text: true, aliases: ['Class Category'], accepts: 'For example Science or Arts.', example: '' },
  { key: 'status', header: 'ParentalStatus', width: 18, required: true, text: true, aliases: ['Parental Status', 'ParentStatus'], list: PARENTS, accepts: 'What the parent is. RATING and Ratings are the same.', example: 'Ratings' },
  { key: 'school', header: 'SchoolCode', width: 24, required: true, text: true, aliases: ['School', 'School Code', 'SchoolName'], accepts: 'The code of the school. Its name is taken too.' },
  { key: 'started', header: 'CommencementDate', width: 20, required: true, kind: 'date', aliases: ['Commencement Date'], accepts: 'The day the student started, as dd/mm/yyyy, not after today.', example: '08/09/2025' },
  { key: 'cls', header: 'Class', width: 14, required: true, text: true, accepts: 'A class of the school’s level.' },
  { key: 'phone', header: 'PhoneNumber', width: 18, text: true, aliases: ['Phone Number', 'Phone'], accepts: 'The student’s phone number, when there is one.', example: '' },
  { key: 'email', header: 'Email', width: 28, text: true, accepts: 'The student’s e-mail address, when there is one.', example: '' },
];
const NOTES = [
  ['Parents', 'The file holds no parent. After it is saved, link each parent under To Link.'],
  ['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.'],
];

async function template() {
  const [schools, classes] = await Promise.all([setup.allSchools(), setup.classes()]);
  const inUse = (rows) => rows.filter((r) => r.is_active);
  const school = { title: 'SchoolCode', only: false, values: inUse(schools).map((r) => [r.code, r.name]) };
  const cls = { title: 'Class', values: inUse(classes).map((r) => [r.name, rules.LEVELS[r.level]]) };
  // the example is of a school there is and a class of its level
  const [one] = inUse(schools);
  const first = one && inUse(classes).find((r) => r.level === one.level);
  const own = { school: { list: school, example: one ? one.code : '' }, cls: { list: cls, example: first ? first.name : '' } };
  const buffer = await excel.buildTemplateWorkbook('Students', COLUMNS.map((c) => ({ ...c, ...own[c.key] })), NOTES, { title: 'New Student Upload', about: [['Scheme', rules.SCHEME_NAME]] });
  return { buffer, fileName: 'NAVY-LEDGER_student-upload_template.xlsx' };
}

/** A day written 08/09/2026, as the old files also have it 8.9.2026, or 2026-09-08 when Excel had made it a date. */
function readDate(text) {
  const d = parseTypedDate(String(text).replace(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/, '$1/$2/$3'));
  return d.valid ? d.value : null;
}
const SEX = { m: 'male', male: 'male', f: 'female', female: 'female' };
const plain = (text) => String(text || '').trim().replace(/\s+/g, ' ');

/**
 * One row of the file: { row, wrong }. `at` holds the schools and classes by name and the day. With `at.blanks`, which the load of the
 * old books alone sets, what is missing or cannot be read among the sex, the age, the commencement date, the parental status and the
 * phone and e-mail is left empty, and `blank` names it: sex, age, started, status, phone, email. Without it each is a mistake.
 */
function readRow(data, at) {
  const d = Object.fromEntries(COLUMNS.map((c) => [c.key, plain(data[c.key])]));
  const wrong = [];
  const blank = [];
  const lacks = (key, text) => { if (at.blanks) blank.push(key); else wrong.push(text); };
  const long = (key, max, label) => { if (d[key].length > max) wrong.push(`${label} can be at most ${max} characters.`); };
  if (!d.reg || !d.surname || !d.first) wrong.push('Registration number, surname and first name are needed.');
  long('reg', 30, 'Registration number'); long('surname', 100, 'Surname'); long('first', 100, 'First name'); long('middle', 100, 'Middle name'); long('category', 50, 'Class category');
  if (!at.blanks) { long('email', 150, 'E-mail'); long('phone', 30, 'Phone number'); }
  const gender = SEX[d.sex.toLowerCase()];
  if (!gender) lacks('sex', 'Sex must be M or F.');

  let started = readDate(d.started);
  if (!d.started) lacks('started', 'The commencement date is needed.');
  else if (!started) lacks('started', 'The commencement date is not a date.');
  else if (started > at.today) lacks('started', 'The commencement date is after today.');
  if (blank.includes('started')) started = null;
  let birth = null;
  let age = null;
  if (d.birth) {
    birth = readDate(d.birth);
    if (!birth) wrong.push('The date of birth is not a date.');
    else if (birth > (started || at.today)) wrong.push('The date of birth is after the commencement date.');
    else age = rules.ageOn({ birthDate: birth }, started || at.today);
  } else if (!/^\d{1,3}$/.test(d.age)) lacks('age', d.age ? 'Age is not a number.' : 'The date of birth or the age is needed.');
  else age = Number.parseInt(d.age, 10);
  if (age !== null && (age < YOUNGEST || age > OLDEST)) lacks('age', `A student is between ${YOUNGEST} and ${OLDEST} years old.`);
  if (blank.includes('age')) [birth, age] = [null, null];

  const status = rules.readParentStatus(d.status);
  if (!status) lacks('status', `Parental status must be one of ${STATUSES}.`);
  const school = at.schools.get(d.school.toLowerCase());
  if (!school) wrong.push(d.school ? `No school is called ${d.school}.` : 'The school is needed.');
  else if (!school.is_active) wrong.push(`${school.name} is no longer used.`);
  const named = at.classes.filter((c) => c.name.toLowerCase() === d.cls.toLowerCase());
  const cls = named.find((c) => school && c.level === school.level);
  if (!named.length) wrong.push(d.cls ? `No class is called ${d.cls}.` : 'The class is needed.');
  else if (school && !cls) wrong.push(`${named[0].name} is not a class of a ${school.level} school.`);
  else if (cls && !cls.is_active) wrong.push(`${cls.name} is no longer used.`);
  if (d.phone && (!PHONE.test(d.phone) || (at.blanks && d.phone.length > 30))) lacks('phone', 'The phone number is not valid.');
  if (d.email && (!EMAIL.test(d.email) || (at.blanks && d.email.length > 150))) lacks('email', 'The e-mail address is not valid.');
  for (const key of ['phone', 'email']) if (blank.includes(key)) d[key] = '';

  return {
    wrong, blank, shown: { regNumber: d.reg, name: [d.surname, d.first, d.middle].filter(Boolean).join(' '), school: school ? school.name : d.school, class: cls ? cls.name : d.cls, parentStatus: status ? rules.PARENT_STATUSES[status] : d.status },
    row: wrong.length ? null : {
      reg_number: d.reg, reg_key: rules.regKey(d.reg), surname: d.surname, first_name: d.first, middle_name: d.middle || null, full_name: [d.surname, d.first, d.middle].filter(Boolean).join(' '), gender: gender || null,
      birth_date: birth, age_given: birth ? null : age, age_given_on: birth || age === null ? null : at.today, phone: d.phone || null, email: d.email || null, school_id: school.id, class_id: cls.id, class_category: d.category || null,
      boarding: 'day', given_status: status, enrolled_on: started,
    },
  };
}

async function readFile(file, conn = null) {
  let sheet;
  try { sheet = await excel.readUpload(file.buffer, COLUMNS); } catch (_) { throw validationError('The file could not be read. Save it as .xlsx and upload it again.'); }
  if (sheet.headerErrors.length) throw validationError(sheet.headerErrors.join(' '));
  if (!sheet.rows.length) throw validationError('The file has no students.');
  if (sheet.rows.length > MAX_ROWS) throw validationError(`The file has more than ${MAX_ROWS} students. Split it.`);
  const [schools, classes] = await Promise.all([setup.allSchools(), setup.classes()]);
  const byName = new Map(schools.flatMap((s) => [[s.name.toLowerCase(), s], [s.code.toLowerCase(), s]]));
  const at = { today: clock.today(), schools: byName, classes };
  const rows = sheet.rows.map((r) => ({ number: r.rowNumber, ...readRow(r.data, at) }));

  const keys = rows.map((r) => rules.regKey(r.shown.regNumber));
  const used = new Set();
  for (let i = 0; i < keys.length; i += 1000) (await repo.byRegKeys(keys.slice(i, i + 1000).filter(Boolean), conn)).forEach((s) => used.add(s.reg_key));
  const first = new Map();
  rows.forEach((r, i) => {
    const key = keys[i];
    if (!key) return;
    if (first.has(key)) r.wrong.push(`The registration number is twice in the file, first on row ${first.get(key)}.`);
    else first.set(key, r.number);
    if (used.has(key)) r.wrong.push('This registration number is already used.');
  });
  return rows;
}

const answer = (file, rows) => {
  const bad = rows.filter((r) => r.wrong.length);
  const list = (bad.length ? bad : rows).slice(0, SHOWN);
  return { ok: !bad.length, file: file.originalname, count: rows.length, errorCount: bad.length, rows: list.map((r) => ({ row: r.number, ...r.shown, wrong: r.wrong })) };
};
const check = async (file) => answer(file, await readFile(file));

/** The same file again, checked again and saved: all of it or nothing. */
async function save(file, { actor }) {
  return inTransaction(async (tx) => {
    const rows = await readFile(file, tx.connection);
    if (rows.some((r) => r.wrong.length)) return { saved: 0, ...answer(file, rows) };
    const name = String(file.originalname || 'a file').slice(0, 200);
    await repo.insertMany(rows.map((r) => r.row), { by: actor.userId, what: 'Enrolled', reason: `From ${name}` }, tx.connection);
    await audit.record(tx, actor, { action: 'INSERT', table: 'school_students', recordId: name.slice(0, 100), changes: [{ field: 'students', from: null, to: `${rows.length} from ${name}` }] });
    return { ok: true, saved: rows.length };
  });
}

module.exports = { template, check, save, readRow, readDate };
