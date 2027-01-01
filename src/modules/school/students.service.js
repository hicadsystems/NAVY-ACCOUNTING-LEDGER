'use strict';

/*
 * The students: entered and changed here, their parents linked by a person, and every change kept in their history.
 * Nothing about a member is changed: a child payroll has keeps payroll's date of birth.
 *
 * A student has one parent, a member or a civilian. A guardian is recorded only while no parent is (S9). On Claim is set by
 * an approved claim alone (claims.service.js), and nothing here gives it: one who left and comes back with a claim that
 * still stands is on claim again.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const db = require('../../db');
const { person } = require('../../shared/person');
const { parseIsoDate } = require('../../shared/dates');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readFields, throwIf, readReason } = require('../../shared/request');
const { EMAIL, PHONE } = require('../users/users.service');
const members = require('../members/members.repo');
const rules = require('./school.rules');
const repo = require('./students.repo');
const setup = require('./setup.repo');
const { desk } = require('./accounts.repo');
const peopleRepo = require('./people.repo');
const people = require('./people.service');

const YOUNGEST = 2;
const OLDEST = 30;
const PROPOSALS = 6;
const FOUND = 10;
const TABS = { current: { status: 'current' }, former: { status: 'left' }, claim: { status: 'on_claim' }, link: { toLink: true } };
const LACKS = { any: 'Something Not Given', gender: 'Sex', age: 'Age', enrolledOn: 'Enrolment Date', parentStatus: 'Parental Status' };
const has = (map, key) => Object.prototype.hasOwnProperty.call(map, String(key));
const shown = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

// ---- what a student is, for the screens ----

const personName = (surname, others) => [surname, others].filter(Boolean).join(' ');
function shape(r, today = clock.today()) {
  const status = rules.parentStatus({ memberId: r.member_id, classCode: r.class_code, parentId: r.parent_id, givenStatus: r.given_status });
  return {
    id: r.id, version: r.version, regNumber: r.reg_number, name: r.full_name, surname: r.surname, firstName: r.first_name, middleName: r.middle_name || '',
    gender: r.gender, genderLabel: rules.GENDERS[r.gender] || rules.NOT_GIVEN, birthDate: r.birth_date, age: rules.ageOn({ birthDate: r.birth_date, ageGiven: r.age_given, ageGivenOn: r.age_given_on }, today),
    phone: r.phone || '', email: r.email || '', schoolId: r.school_id, school: r.school_name, level: r.level, levelLabel: rules.LEVELS[r.level],
    classId: r.class_id, class: r.class_name, classCategory: r.class_category || '', boarding: r.boarding, boardingLabel: rules.BOARDING[r.boarding],
    status: r.status, statusLabel: rules.STUDENT_STATUS[r.status], enrolledOn: r.enrolled_on, leftOn: r.left_on, leftReason: rules.EXIT_REASONS[r.left_reason] || '',
    parentStatus: status, parentStatusLabel: rules.PARENT_STATUSES[status] || rules.NOT_GIVEN, oldParentName: r.old_parent_name || '', childKey: r.child_key,
    parentName: r.member_name || (r.parent_id ? personName(r.parent_surname, r.parent_others) : ''),
    parent: r.member_id
      ? { kind: 'member', id: r.member_id, name: r.member_name, serviceNumber: r.service_number, rank: r.member_rank || '', phone: r.member_phone || '', email: r.member_email || '', address: '' }
      : r.parent_id ? { kind: 'civilian', id: r.parent_id, name: personName(r.parent_surname, r.parent_others), relationship: r.parent_relationship, phone: r.parent_phone || '', email: r.parent_email || '', address: r.parent_address || '' } : null,
    guardian: r.guardian_id ? { id: r.guardian_id, name: personName(r.guardian_surname, r.guardian_others), relationship: r.guardian_relationship, phone: r.guardian_phone || '', email: r.guardian_email || '', address: r.guardian_address || '' } : null,
  };
}

// ---- reading ----

function readFilter(query) {
  const tab = has(TABS, query.tab) ? query.tab : 'current';
  const f = { ...TABS[tab], q: searchText(query.q), schoolId: toId(query.schoolId), classId: toId(query.classId), parentStatus: has(rules.PARENT_STATUSES, query.parentStatus) ? query.parentStatus : '', lacks: has(LACKS, query.lacks) ? query.lacks : '' };
  if (tab === 'current' && ['active', 'on_claim'].includes(query.status)) f.status = query.status;
  return { tab, f };
}

/** The box that finds a student for a payment, a claim or a report: { rows, more }. Whoever left is found too, and said to have. */
async function find(query) {
  const q = searchText(query.q);
  const found = q ? await repo.list({ q }, { limit: FOUND + 1, offset: 0 }) : [];
  return { more: found.length > FOUND, rows: found.slice(0, FOUND).map((r) => ({ id: r.id, regNumber: r.reg_number, name: r.full_name, school: r.school_name, class: r.class_name, status: rules.STUDENT_STATUS[r.status] })) };
}

async function list(query, pageSize = PAGE_SIZE) {
  const { tab, f } = readFilter(query);
  const [total, all, onClaim] = await Promise.all([repo.count(f), repo.counts(), repo.count({ status: 'on_claim' })]);
  const counts = { ...all, claim: onClaim }; // here only: the Overview tells nothing of claims
  const p = paging(total, query.page, pageSize);
  const found = await repo.list(f, { limit: pageSize, offset: p.offset });
  const today = clock.today();
  const rows = found.map((r) => shape(r, today));
  if (tab === 'link') {
    const might = await proposalsFor(rows);
    rows.forEach((r, i) => { r.might = { count: might[i].length, first: might[i][0] || null }; });
  }
  if (tab !== 'claim') return { ...p, rows, meta: { counts } };
  const [held, left] = [await repo.claimsOf(rows.map((r) => r.id)), await repo.leftOnClaims(f)];
  return { ...p, rows: rows.map((r) => ({ ...r, claim: (held.get(r.id) || {}).amount || null, claimLeft: (held.get(r.id) || {}).claim_left || null })), meta: { counts, claimLeft: left } };
}

async function get(rawId) {
  const r = await repo.find(toId(rawId) || 0);
  if (!r) throw notFound('This student is not in the records.');
  const events = await repo.events(r.id);
  return { ...shape(r), history: events.map((e) => ({ id: e.id, on: e.happened_on, what: e.what, reason: e.reason || '', by: person(e, 'entered') })) };
}

/** A member's children in the school, and those payroll has who are not. */
async function ofMember(rawId) {
  const m = await members.find(toId(rawId) || 0);
  if (!m) throw notFound('This member is not in the register.');
  const [students, children] = await Promise.all([repo.ofMember(m.id), repo.payrollChildren(m.id)]);
  return {
    member: { id: m.id, name: m.full_name, serviceNumber: m.service_number, parentStatus: rules.parentStatus({ memberId: m.id, classCode: m.class_code }), parentStatusLabel: rules.PARENT_STATUSES[rules.parentStatus({ memberId: m.id, classCode: m.class_code })] || '', surname: m.surname },
    students: students.map((s) => shape(s)),
    children: children.map((c) => ({ key: c.payroll_key, firstName: c.first_name || '', lastName: c.last_name || '', birthDate: c.birth_date, studentId: c.student_id, student: c.student_name, regNumber: c.reg_number })),
  };
}

async function memberOptions(query) {
  const q = searchText(query.q);
  if (!q) return { rows: [], more: false };
  const rows = await members.options(q, { limit: PAGE_SIZE + 1, offset: 0 });
  return { more: rows.length > PAGE_SIZE, rows: rows.slice(0, PAGE_SIZE).map((m) => ({ id: m.id, name: m.full_name, serviceNumber: m.service_number, rank: m.rank_name || '', left: m.status === 'left' })) };
}

// ---- To Link ----

/** For each student, who the old name might be: members and civilian parents by surname, the likeliest first. */
async function proposalsFor(students) {
  const surnames = [...new Set(students.flatMap((s) => rules.nameWords(s.oldParentName)))];
  const [found, civilians] = await Promise.all([repo.membersBySurname(surnames), peopleRepo.bySurname(surnames)]);
  const all = [
    ...found.map((m) => ({ kind: 'member', id: m.id, name: m.full_name, surname: m.surname, otherNames: m.other_names, detail: [m.service_number, m.rank_name, m.status === 'left' ? 'Left' : ''].filter(Boolean).join(' · ') })),
    ...civilians.map((p) => ({ kind: 'civilian', id: p.id, name: personName(p.surname, p.other_names), surname: p.surname, otherNames: p.other_names, detail: [p.relationship, p.phone].filter(Boolean).join(' · ') })),
  ];
  return students.map((s) => rules.likelyParents(s.oldParentName, all).map(({ kind, id, name, detail, both }) => ({ kind, id, name, detail, both })));
}
async function proposals(rawId) {
  const r = await repo.find(toId(rawId) || 0);
  if (!r) throw notFound('This student is not in the records.');
  const [found] = await proposalsFor([shape(r)]);
  return { rows: found.slice(0, PROPOSALS), total: found.length };
}

// ---- entering and changing ----

const FIELDS = {
  regNumber: ['Registration number', 30, true], surname: ['Surname', 100, true], firstName: ['First name', 100, true], middleName: ['Middle name', 100, false],
  phone: ['Phone number', 30, false], email: ['E-mail', 150, false], classCategory: ['Class category', 50, false],
};
const fullName = (r) => [r.surname, r.first_name, r.middle_name].filter(Boolean).join(' ');

/** A date that must be given, not after today; the mistake goes under `field`. */
function readDay(raw, field, label, errors, { today, required = true }) {
  const d = parseIsoDate(raw);
  if (!d.valid || (required && !d.value)) errors[field] = d.value === null && d.valid ? `${label} is required.` : `${label} is not a date.`;
  else if (d.value && d.value > today) errors[field] = `${label} cannot be after today.`;
  return d.valid ? d.value : null;
}
function checkAge(birthDate, on, field, errors) {
  if (!birthDate || errors[field]) return;
  const age = rules.ageOn({ birthDate }, on);
  if (birthDate > on || age < YOUNGEST || age > OLDEST) errors[field] = `A student is between ${YOUNGEST} and ${OLDEST} years old.`;
}

/** The parent as chosen on the form, checked: { member_id, child_key, parent_id, guardian_id, given_status } and the payroll child. */
async function readParent(tx, body, errors, { old = null, user, actor }) {
  const conn = tx.connection;
  const row = { member_id: null, child_key: null, parent_id: null, guardian_id: null, given_status: null };
  const sent = (body && body.parent) || {};
  let child = null;
  if (sent.kind === 'member') {
    const m = await members.find(toId(sent.memberId) || 0);
    if (!m) { errors.memberId = 'Choose the member from the list.'; return { row, child }; }
    row.member_id = m.id;
    if (sent.childKey) {
      child = (await repo.payrollChildren(m.id, conn)).find((c) => c.payroll_key === String(sent.childKey)) || null;
      // a child payroll no longer has stays as it was linked
      if (!child && !(old && old.member_id === m.id && old.child_key === sent.childKey)) errors.childKey = 'Payroll does not have this child. Choose again.';
      else if (child && child.student_id && (!old || child.student_id !== old.id)) errors.childKey = `This child is already ${child.student_name}, ${child.reg_number}.`;
      row.child_key = String(sent.childKey).slice(0, 190);
    }
  } else if (sent.kind === 'civilian') {
    row.parent_id = await people.chosen(tx, sent, 'parent', errors, { user, actor });
  } else {
    row.given_status = has(rules.PARENT_STATUSES, sent.givenStatus) ? sent.givenStatus : null;
    // one the old books left blank may stay so while another thing is changed
    const blank = old && !old.given_status && !old.member_id && !old.parent_id && !sent.givenStatus;
    if (!row.given_status && !blank) errors.givenStatus = 'Choose the parental status.';
    if (sent.guardian && (sent.guardian.id || sent.guardian.surname || sent.guardian.otherNames)) row.guardian_id = await people.chosen(tx, sent.guardian, 'guardian', errors, { user, actor });
  }
  return { row, child };
}

async function read(tx, body, { old = null, user, actor }) {
  const conn = tx.connection;
  const today = clock.today();
  const { values: v, errors } = readFields(body, FIELDS);
  if (old) { delete errors.regNumber; v.regNumber = old.reg_number; } // a number is never changed
  if (v.phone && !PHONE.test(v.phone)) errors.phone = 'Enter a valid phone number.';
  if (v.email && !EMAIL.test(v.email)) errors.email = 'Enter a valid e-mail address.';
  // what the old books left blank may stay so while another thing is changed; what is given is never emptied
  if (!has(rules.GENDERS, body.gender) && !(old && !old.gender && !body.gender)) errors.gender = 'Choose the sex.';
  if (!has(rules.BOARDING, body.boarding)) errors.boarding = 'Choose Day or Boarding.';
  const enrolled = readDay(body.enrolledOn, 'enrolledOn', 'Enrolment date', errors, { today, required: !(old && !old.enrolled_on) });

  const school = await setup.findSchool(toId(body.schoolId) || 0, conn, 'SHARE');
  const cls = await setup.findClass(toId(body.classId) || 0, conn, 'SHARE');
  if (!school) errors.schoolId = 'Choose the school.';
  else if (!school.is_active && !(old && old.school_id === school.id)) errors.schoolId = 'This school is no longer used.';
  if (!cls) errors.classId = 'Choose the class.';
  else if (!cls.is_active && !(old && old.class_id === cls.id)) errors.classId = 'This class is no longer used.';
  if (school && cls && school.level !== cls.level) errors.classId = `${cls.name} is not a class of a ${school.level} school.`;

  const { row: parent, child } = await readParent(tx, body, errors, { old, user, actor });
  // payroll's child keeps payroll's date of birth; a student whose old record holds an age only, or nothing, keeps that until the date is known
  const ageOnly = old && !old.birth_date;
  const birth = child && child.birth_date ? child.birth_date : readDay(body.birthDate, 'birthDate', 'Date of birth', errors, { today, required: !ageOnly });
  checkAge(birth, enrolled || today, 'birthDate', errors);
  throwIf(errors);
  const row = {
    reg_number: v.regNumber, reg_key: rules.regKey(v.regNumber), surname: v.surname, first_name: v.firstName, middle_name: v.middleName || null, gender: body.gender || null,
    birth_date: birth, age_given: birth ? null : old.age_given, age_given_on: birth ? null : old.age_given_on, phone: v.phone || null, email: v.email || null,
    school_id: school.id, class_id: cls.id, class_category: v.classCategory || null, boarding: body.boarding, enrolled_on: enrolled, old_parent_name: old ? old.old_parent_name : null, ...parent,
  };
  row.full_name = fullName(row);
  return row;
}

/** What a unique key refused, in the words of the form. */
function refused(err) {
  if (!err || err.code !== 'ER_DUP_ENTRY') return err;
  const text = String(err.sqlMessage || '');
  if (text.includes('uq_school_students_reg')) return conflict('This registration number is already used.', 'DUPLICATE', { regNumber: 'This registration number is already used.' });
  if (text.includes('uq_school_students_child')) return conflict('This child of the member is already a student.', 'DUPLICATE', { childKey: 'This child is already a student.' });
  if (text.includes('uq_school_students')) return conflict('This parent already has a student with the same first name and date of birth.', 'DUPLICATE', { firstName: 'Already a student of this parent.' });
  if (text.includes('uq_school_people')) return conflict('This person is already in the list. Choose them there.', 'DUPLICATE');
  return err;
}
async function inTransaction(work) {
  try {
    return await db.transaction(work, { attempts: 3 });
  } catch (err) {
    throw refused(err);
  }
}

async function create(body, { user, actor }) {
  return inTransaction(async (tx) => {
    const row = await read(tx, body || {}, { user, actor });
    const id = await repo.insert(row, actor.userId, tx.connection);
    await repo.addEvent(id, { kind: 'enrolled', on: row.enrolled_on, what: 'Enrolled', by: actor.userId }, tx.connection);
    await audit.record(tx, actor, { action: 'INSERT', table: 'school_students', recordId: row.reg_number, after: row });
    return shape(await repo.find(id, tx.connection));
  });
}

// what the history says of a change: [label, the value of a student as shown]
const TOLD = [
  ['Surname', (s) => s.surname], ['First Name', (s) => s.firstName], ['Middle Name', (s) => s.middleName], ['Sex', (s) => s.genderLabel], ['Date of Birth', (s) => shown(s.birthDate) || (s.age === null ? rules.NOT_GIVEN : '')], ['Phone Number', (s) => s.phone],
  ['Email', (s) => s.email], ['School', (s) => s.school], ['Class', (s) => s.class], ['Class Category', (s) => s.classCategory], ['Day or Boarding', (s) => s.boardingLabel],
  ['Parent', (s) => s.parentName], ['Parental Status', (s) => s.parentStatusLabel], ['Guardian', (s) => (s.guardian ? s.guardian.name : '')], ['Enrolment Date', (s) => shown(s.enrolledOn) || rules.NOT_GIVEN],
];
const changesOf = (before, after) => TOLD.filter(([, of]) => of(before) !== of(after)).map(([label, of]) => `${label}: ${of(before) || 'nothing'} to ${of(after) || 'nothing'}`);

async function held(tx, rawId, version) {
  const old = await repo.find(toId(rawId) || 0, tx.connection, true);
  if (!old) throw notFound('This student is not in the records.');
  if (old.version !== toId(version)) throw conflict('Somebody else changed this student while you had it open. Open it again to see the change.', 'CHANGED');
  return old;
}
/** Writes a change with its line of history and of the audit trail. */
async function change(tx, actor, old, fields, event) {
  await repo.update(old.id, fields, tx.connection);
  const now = await repo.find(old.id, tx.connection);
  const what = event.what || changesOf(shape(old), shape(now)).join('; ');
  await repo.addEvent(old.id, { on: clock.today(), ...event, what, by: actor.userId }, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'school_students', recordId: old.reg_number, changes: Object.keys(fields).filter((k) => String(old[k] ?? '') !== String(now[k] ?? '')).map((k) => ({ field: k, from: old[k], to: now[k] })) });
  return shape(now);
}

async function update(rawId, body, { user, actor }) {
  return inTransaction(async (tx) => {
    const old = await held(tx, rawId, body && body.version);
    if (old.status === 'left') throw conflict('This student has left. Take the student back first.', 'STATUS_CHANGED');
    const row = await read(tx, body, { old, user, actor });
    if (!Object.keys(row).some((k) => String(row[k] ?? '') !== String(old[k] ?? ''))) throw validationError('Nothing was changed.');
    return change(tx, actor, old, row, { kind: 'changed' });
  });
}

/** Leaving, and coming back. A student on claim leaves too: what is left of the claim stands, and coming back they are on claim again while something is left of it. */
async function setStatus(rawId, body, { actor }) {
  return inTransaction(async (tx) => {
    await desk(tx.connection); // a term, a claim and this change a student's standing one after the other
    const old = await held(tx, rawId, body && body.version);
    const today = clock.today();
    const errors = {};
    if (body.to === 'left') {
      if (old.status === 'left') throw conflict('This student has already left.', 'STATUS_CHANGED');
      const on = readDay(body.on, 'on', 'Exit date', errors, { today });
      const back = await repo.lastReturn(old.id, tx.connection);
      if (on && on < old.enrolled_on) errors.on = 'Exit date cannot be before the enrolment date.';
      else if (on && back && on < back) errors.on = `Exit date cannot be before ${shown(back)}, when the student came back.`;
      if (!has(rules.EXIT_REASONS, body.reason)) errors.reason = 'Choose the reason.';
      throwIf(errors);
      const reason = rules.EXIT_REASONS[body.reason];
      return change(tx, actor, old, { status: 'left', left_on: on, left_reason: body.reason }, { kind: 'left', on, what: `Status changed from ${rules.STUDENT_STATUS[old.status]} to Inactive`, reason });
    }
    if (body.to !== 'back') throw validationError('Choose what happened.');
    if (old.status !== 'left') throw conflict('This student has not left.', 'STATUS_CHANGED');
    const on = readDay(body.on, 'on', 'Date taken back', errors, { today });
    if (on && on < old.left_on) errors.on = `The date cannot be before ${shown(old.left_on)}, when the student left.`;
    throwIf(errors);
    const status = await repo.hasClaim(old.id, tx.connection) ? 'on_claim' : 'active';
    return change(tx, actor, old, { status, left_on: null, left_reason: null }, { kind: 'returned', on, what: `Status changed from Inactive to ${rules.STUDENT_STATUS[status]}`, reason: readReason(body.reason) });
  });
}

/** To Link: a person says who the parent is. The guardian of a student with no parent gives way to the parent. */
async function linkParent(rawId, body, { user, actor }) {
  return inTransaction(async (tx) => {
    const old = await held(tx, rawId, body && body.version);
    if (old.member_id || old.parent_id) throw conflict('This student already has a parent.', 'STATUS_CHANGED');
    const errors = {};
    const parent = body.parent || {};
    if (!['member', 'civilian'].includes(parent.kind)) throw validationError('Choose who the parent is.');
    const { row, child } = await readParent(tx, body, errors, { old, user, actor });
    throwIf(errors, Object.values(errors)[0]);
    const fields = { ...row };
    if (child && child.birth_date) Object.assign(fields, { birth_date: child.birth_date, age_given: null, age_given_on: null });
    await repo.update(old.id, fields, tx.connection);
    const now = shape(await repo.find(old.id, tx.connection));
    await repo.addEvent(old.id, { kind: 'linked', on: clock.today(), what: `Parent linked to ${now.parentName}`, reason: old.old_parent_name ? `The old record said “${old.old_parent_name}”`.slice(0, 255) : 'No parent was held', by: actor.userId }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'school_students', recordId: old.reg_number, changes: [{ field: 'parent', from: old.old_parent_name, to: now.parentName }, { field: 'guardian', from: old.guardian_id, to: null }] });
    return now;
  });
}

/** For the settling of members (members.settle.js): the students of the newer record go to the older. */
async function giveStudents(fromId, toId_, conn) {
  const both = await repo.sharedChildren(toId_, fromId, conn);
  if (both.length) throw conflict(`${both[0].full_name} is a student of both, under ${both[0].reg_number} and ${both[0].other_reg}. Correct the parent of one of the two first.`, 'STUDENT_OF_BOTH');
  await repo.giveStudents(fromId, toId_, conn);
}

module.exports = { shape, find, list, get, ofMember, memberOptions, proposals, create, update, setStatus, linkParent, giveStudents, refused, inTransaction, readDay, YOUNGEST, OLDEST, FIELDS, LACKS };
