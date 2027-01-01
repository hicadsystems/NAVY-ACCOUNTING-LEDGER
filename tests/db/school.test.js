'use strict';

/* The school's records: schools, classes, fees, the two amounts, students with their parents, the upload and To Link. */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('school');
const { start, EVERY } = require('./api');

const { db } = h;
const clock = require('../../src/shared/clock');
const excel = require('../../src/shared/excel');
const periods = require('../../src/shared/period');

const today = clock.today();
const month = today.slice(0, 7).replace('-', '');
const daysAgo = (n) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
let w;
let app;
let ada;
let ben;
let ojo; // a secondary school
let kuje; // a primary school
const cls = {};
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, ...fields) => {
  assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
  if (fields.length) assert.deepEqual(Object.keys(r.body.error.fields || {}).sort(), fields.sort(), JSON.stringify(r.body));
};
const S = '/api/school';
const child = (reg, over = {}) => ({
  regNumber: reg, surname: 'Bello', firstName: 'Halima', middleName: '', gender: 'female', birthDate: '2014-03-09', phone: '', email: '', schoolId: ojo, classId: cls['JSS 1'], classCategory: '', boarding: 'day', enrolledOn: '2025-09-08',
  parent: { kind: 'none', givenStatus: 'Ratings' }, ...over,
});
const civilian = { kind: 'civilian', surname: 'Eze', otherNames: 'Ngozi', relationshipId: 1, phone: '08000000001', address: '3 Demo Crescent' };

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_relationship (id, name, is_active) VALUES (1, 'Mother', 1), (2, 'Uncle', 1), (3, 'Cousin', 0)");
  await db.query("INSERT INTO ref_state (id, name, code) VALUES (1, 'Lagos', 'LA')");
  await db.query("UPDATE members SET class_code = '1' WHERE id = 1");
  await db.query("UPDATE members SET class_code = '4' WHERE id IN (2, 3)");
  await db.query("INSERT INTO member_family (member_id, kind, payroll_key, birth_date) VALUES (1, 'child', '71', '2014-05-01'), (1, 'child', '72', '2016-06-02'), (1, 'spouse', '73', NULL)");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  const add = async (code, name, level) => ok(await ada.post(`${S}/schools`, { code, name, level, address: '1 Demo Road', city: 'Ojo', stateId: 1, strength: '1,200' }), 201).id;
  ojo = await add('s01', 'Test Secondary', 'secondary');
  kuje = await add('P01', 'Test Primary', 'primary');
  for (const c of ok(await ada.get(`${S}/classes`))) cls[c.name] = c.id;
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

// ---- the tables ----

test('a school added is usable at once; its code and name are its own, and used it keeps its level', async () => {
  const o = ok(await ada.get(`${S}/options`));
  assert.deepEqual(o.schools.map((s) => [s.code, s.name, s.active]), [['S01', 'Test Secondary', true], ['P01', 'Test Primary', true]]);
  const body = { code: 'S01', name: 'Another', level: 'primary', address: 'x', city: 'y', stateId: 1 };
  no(await ada.post(`${S}/schools`, body), 409, 'DUPLICATE', 'code');
  no(await ada.post(`${S}/schools`, { ...body, code: 'S02', name: 'TEST SECONDARY' }), 409, 'DUPLICATE', 'name');
  no(await ada.post(`${S}/schools`, { code: 'TOO-LONG-9', level: 'x', strength: '1.5' }), 422, 'VALIDATION_ERROR', 'code', 'name', 'level', 'address', 'city', 'stateId', 'strength');
  const both = await Promise.all([1, 2].map(() => ada.post(`${S}/schools`, { ...body, code: 'P09', name: 'Twice' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
});

test('the classes keep their order in a level, and carry no fee', async () => {
  const rows = ok(await ada.get(`${S}/classes`));
  assert.deepEqual(rows.filter((c) => c.level === 'primary').map((c) => [c.position, c.name, c.next]).slice(-2), [[5, 'Primary 5', 'Primary 6'], [6, 'Primary 6', '']]);
  assert.ok(rows.every((c) => !('fee' in c) && !('amount' in c)));
  no(await ada.post(`${S}/classes`, { name: 'JSS 1', level: 'secondary', position: '9' }), 409, 'DUPLICATE', 'name');
  no(await ada.post(`${S}/classes`, { name: 'JSS 9', level: 'secondary', position: '1' }), 409, 'DUPLICATE', 'position');
  no(await ada.post(`${S}/classes`, { name: '', position: 'x' }), 422, 'VALIDATION_ERROR', 'level', 'name', 'position');
  const { id } = ok(await ada.post(`${S}/classes`, { name: 'SS 4', level: 'secondary', position: '7' }), 201);
  ok(await ada.put(`${S}/classes/${id}`, { name: 'SS 4 Extra', position: '8' }));
  ok(await ada.post(`${S}/classes/${id}/use`, { active: false }));
  assert.equal(ok(await ada.get(`${S}/classes`)).find((c) => c.id === id).active, false);
  cls.off = id;
});

test('one fee a session, term, level, parent status and type; only its amount changes', async () => {
  const fee = { session: '2026/2027', term: 1, level: 'secondary', parentStatus: 'Ratings', boarding: 'day', amount: '35,000.50' };
  const made = ok(await ada.post(`${S}/fees`, fee), 201);
  assert.equal(made.amount, '35000.50');
  no(await ada.post(`${S}/fees`, fee), 409, 'DUPLICATE', 'amount');
  no(await ada.post(`${S}/fees`, { session: '2026/2028', term: 4, level: 'x', parentStatus: 'x', boarding: 'x', amount: '1.005' }), 422, 'VALIDATION_ERROR', 'amount', 'boarding', 'level', 'parentStatus', 'session', 'term');
  assert.equal(ok(await ada.put(`${S}/fees/${made.id}`, { amount: '36000', session: '2030/2031' })).amount, '36000.00');
  const f = ok(await ada.get(`${S}/fees?session=2026/2027&term=1`));
  assert.deepEqual([f.rows.length, f.missing, f.rows.find((r) => r.id).session], [12, 11, '2026/2027']);
});

test('the charge and the claim sum: 500 and 1,000, 200,000 and 400,000, until others are approved by a second person', async () => {
  const a = ok(await ada.get(`${S}/amounts`));
  assert.deepEqual(a.sets.map((s) => [s.kind, s.primary, s.secondary, s.state]), [['charge', '500.00', '1000.00', 'in-force'], ['claim', '200000.00', '400000.00', 'in-force']]);
  const next = periods.next(month);
  const body = { kind: 'charge', from: next, primary: '600', secondary: '1,200.00' };
  no(await ada.post(`${S}/amounts`, { ...body, from: month }), 422, 'VALIDATION_ERROR', 'from');
  no(await ada.post(`${S}/amounts`, { kind: 'x', from: '', primary: '0', secondary: '-1' }), 422, 'VALIDATION_ERROR', 'from', 'kind', 'primary', 'secondary');
  const { id } = ok(await ada.post(`${S}/amounts`, body), 201);
  no(await ben.post(`${S}/amounts`, body), 409, 'DUPLICATE', 'kind');
  no(await ada.post(`${S}/amounts/${id}/approve`), 403, 'SAME_PERSON');
  const both = await Promise.all([1, 2].map(() => ben.post(`${S}/amounts/${id}/approve`)));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  no(await ada.post(`${S}/amounts`, body), 409, 'MONTH_HAS_AMOUNTS', 'from');
  const repo = require('../../src/modules/school/setup.repo');
  assert.deepEqual([(await repo.amountFor('charge', month)).primary_amount, (await repo.amountFor('charge', next)).primary_amount, await repo.amountFor('charge', '202512')], ['500.00', '600.00', null]);
  const other = ok(await ada.post(`${S}/amounts`, { ...body, from: periods.next(next) }), 201);
  no(await ben.post(`${S}/amounts/${other.id}/reject`, {}), 422, 'VALIDATION_ERROR', 'reason');
  ok(await ben.post(`${S}/amounts/${other.id}/reject`, { reason: 'Wrong month' }));
  // approved late, it would change a month that has started
  const late = ok(await ada.post(`${S}/amounts`, { ...body, from: periods.next(next) }), 201);
  await db.query('UPDATE school_amounts SET from_period = ? WHERE id = ?', [month, late.id]);
  no(await ben.post(`${S}/amounts/${late.id}/approve`), 409, 'MONTH_STARTED');
  await assert.rejects(db.query("UPDATE school_amounts SET status = 'approved', waiting_kind = NULL, approved_period = from_period, decided_by = entered_by WHERE id = ?", [late.id]), /ck_school_amounts_two/);
});

// ---- students ----

test('every mistake of the form is told beside its box', async () => {
  no(await ada.post(`${S}/students`, {}), 422, 'VALIDATION_ERROR', 'birthDate', 'boarding', 'classId', 'enrolledOn', 'firstName', 'gender', 'givenStatus', 'regNumber', 'schoolId', 'surname');
  no(await ada.post(`${S}/students`, child('X1', { classId: cls['Primary 1'], birthDate: '2025-08-01', phone: 'x', email: 'x', enrolledOn: '2025-09-08' })), 422, 'VALIDATION_ERROR', 'birthDate', 'classId', 'email', 'phone');
  no(await ada.post(`${S}/students`, child('X1', { classId: cls.off, enrolledOn: '2999-01-01' })), 422, 'VALIDATION_ERROR', 'classId', 'enrolledOn');
  no(await ada.post(`${S}/students`, child('X1', { parent: { ...civilian, relationshipId: 3, phone: '' } })), 422, 'VALIDATION_ERROR', 'parent.phone', 'parent.relationshipId');
  no(await ada.post(`${S}/students`, child('X1', { parent: { kind: 'member', memberId: 999 } })), 422, 'VALIDATION_ERROR', 'memberId');
  assert.equal((await db.query('SELECT (SELECT COUNT(*) FROM school_students) + (SELECT COUNT(*) FROM school_people) AS n'))[0].n, 0);
});

test('two people at once on one registration number: one student', async () => {
  const both = await Promise.all([ada.post(`${S}/students`, child('SWS/1')), ben.post(`${S}/students`, child(' sws / 1 ', { firstName: 'Musa' }))]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  no(both.find((r) => r.status === 409), 409, 'DUPLICATE', 'regNumber');
});

test('a member’s child: payroll’s date of birth, the status of the member’s class, and never twice', async () => {
  const from = ok(await ada.get(`${S}/members/1/children`));
  assert.deepEqual([from.member.parentStatus, from.children.map((c) => [c.key, c.birthDate, c.studentId])], ['Officers', [['71', '2014-05-01', null], ['72', '2016-06-02', null]]]);
  const parent = { kind: 'member', memberId: 1, childKey: '71' };
  const both = await Promise.all([ada, ben].map((p, i) => p.post(`${S}/students`, child(`M/${i}`, { parent, birthDate: '2001-01-01', firstName: `Ada${i}` }))));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409], JSON.stringify(both.map((r) => r.body)));
  const s = ok(both.find((r) => r.status === 201), 201);
  assert.deepEqual([s.birthDate, s.parentStatus, s.parent.serviceNumber, s.guardian], ['2014-05-01', 'Officers', 'TT/1000', null]);
  no(await ada.post(`${S}/students`, child('M/9', { parent })), 422, 'VALIDATION_ERROR', 'childKey');
  no(await ada.post(`${S}/students`, child('M/9', { parent: { ...parent, childKey: '73' } })), 422, 'VALIDATION_ERROR', 'childKey'); // the spouse's row
  // the same child typed by hand, not picked
  const typed = child('M/10', { firstName: 'Tobi', birthDate: '2015-01-02', parent: { kind: 'member', memberId: 2 } });
  assert.equal(ok(await ada.post(`${S}/students`, typed), 201).parentStatus, 'Ratings');
  no(await ada.post(`${S}/students`, { ...typed, regNumber: 'M/11' }), 409, 'DUPLICATE', 'firstName');
  // payroll corrects the date: the student shows it
  await db.query("UPDATE member_family SET birth_date = '2014-05-10' WHERE payroll_key = '71'");
  assert.equal(ok(await ada.get(`${S}/students/${s.id}`)).birthDate, '2014-05-10');
  // the member's own page, both ways
  const page = ok(await ada.get(`${S}/members/1/children`));
  assert.deepEqual([page.students.map((x) => x.id), page.children.map((c) => c.studentId)], [[s.id], [s.id, null]]);
});

test('a civilian parent entered on the form is one person; a guardian only while there is no parent', async () => {
  const s = ok(await ada.post(`${S}/students`, child('C/1', { parent: civilian })), 201);
  assert.deepEqual([s.parentStatus, s.parentName], ['Civilians', 'Eze Ngozi']);
  no(await ada.post(`${S}/students`, child('C/2', { firstName: 'Uche', parent: civilian })), 409, 'DUPLICATE');
  ok(await ada.post(`${S}/students`, child('C/2', { firstName: 'Uche', parent: { kind: 'civilian', id: s.parent.id } })), 201);
  const g = ok(await ada.post(`${S}/students`, child('G/1', { firstName: 'Kunle', parent: { kind: 'none', givenStatus: 'Ratings', guardian: { surname: 'Oko', otherNames: 'Femi', relationshipId: 2, phone: '08000000002' } } })), 201);
  assert.deepEqual([g.guardian.name, g.parentStatus], ['Oko Femi', 'Ratings']);
  await assert.rejects(db.query('UPDATE school_students SET member_id = 3 WHERE id = ?', [g.id]), /ck_school_students_parent/);
  assert.deepEqual(ok(await ada.get(`${S}/parents`)).map((p) => [p.kind, p.name, p.children]), [['civilian', 'Eze Ngozi', 'Halima, Uche'], ['member', 'MEMBER1 Test', 'Ada0'].slice(0, 2).concat(ok(await ada.get(`${S}/members/1/children`)).students[0].firstName), ['member', 'MEMBER2 Test', 'Tobi']]);
  assert.deepEqual(ok(await ada.get(`${S}/guardians`)).map((p) => [p.name, p.relationship]), [['Oko Femi', 'Uncle']]);
  // someone who may not add a person can only choose one
  const cy = await app.person({ username: 'cy', fund: w.funds.a, may: ['school.students:view', 'school.students:add'] });
  no(await cy.post(`${S}/students`, child('C/3', { firstName: 'Zed', parent: { ...civilian, phone: '08000000009' } })), 422, 'VALIDATION_ERROR', 'parentId');
});

test('a change is kept in the history with what it was; the number and what somebody else changed are safe', async () => {
  const s = ok(await ada.post(`${S}/students`, child('H/1', { firstName: 'Sola' })), 201);
  const body = { ...child('OTHER', { firstName: 'Sola' }), version: s.version };
  no(await ada.put(`${S}/students/${s.id}`, body), 422, 'VALIDATION_ERROR');
  const changed = ok(await ada.put(`${S}/students/${s.id}`, { ...body, schoolId: kuje, classId: cls['Primary 6'], phone: '08000000003' }));
  assert.equal(changed.regNumber, 'H/1');
  no(await ben.put(`${S}/students/${s.id}`, { ...body, phone: '08000000004' }), 409, 'CHANGED');
  const { history } = ok(await ada.get(`${S}/students/${s.id}`));
  assert.deepEqual(history.map((e) => e.what), ['Phone Number: nothing to 08000000003; School: Test Secondary to Test Primary; Class: JSS 1 to Primary 6', 'Enrolled']);
  assert.equal(history[0].by.name, 'ada person');
  no(await ada.put(`${S}/schools/${kuje}`, { code: 'P01', name: 'Test Primary', level: 'secondary', address: 'x', city: 'y', stateId: 1 }), 422, 'VALIDATION_ERROR', 'level');
});

test('leaving and coming back keep the history, and the days follow each other', async () => {
  const s = ok(await ada.post(`${S}/students`, child('L/1', { firstName: 'Dapo', enrolledOn: daysAgo(100) })), 201);
  const go = (body) => ada.post(`${S}/students/${s.id}/status`, body);
  no(await go({ version: s.version, to: 'left', on: daysAgo(101), reason: 'graduated' }), 422, 'VALIDATION_ERROR', 'on');
  no(await go({ version: s.version, to: 'left', on: '', reason: 'bored' }), 422, 'VALIDATION_ERROR', 'on', 'reason');
  no(await go({ version: s.version, to: 'on_claim' }), 422, 'VALIDATION_ERROR');
  const left = ok(await go({ version: s.version, to: 'left', on: daysAgo(50), reason: 'suspended' }));
  assert.deepEqual([left.statusLabel, left.leftReason], ['Inactive', 'Suspended']);
  no(await ada.put(`${S}/students/${s.id}`, { ...child('L/1'), version: left.version }), 409, 'STATUS_CHANGED');
  no(await go({ version: left.version, to: 'back', on: daysAgo(51), reason: 'x' }), 422, 'VALIDATION_ERROR', 'on');
  const back = ok(await go({ version: left.version, to: 'back', on: daysAgo(20), reason: 'The suspension ended' }));
  assert.deepEqual([back.status, back.leftOn], ['active', null]);
  no(await go({ version: back.version, to: 'left', on: daysAgo(30), reason: 'graduated' }), 422, 'VALIDATION_ERROR', 'on');
  assert.deepEqual(ok(await ada.get(`${S}/students/${s.id}`)).history.map((e) => [e.on, e.what, e.reason]), [
    [daysAgo(20), 'Status changed from Inactive to Active', 'The suspension ended'], [daysAgo(50), 'Status changed from Active to Inactive', 'Suspended'], [daysAgo(100), 'Enrolled', ''],
  ]);
});

test('an old parent name waits for a person, who chooses among those it might be', async () => {
  const s = ok(await ada.post(`${S}/students`, child('O/1', { firstName: 'Gift' })), 201);
  await db.query("UPDATE school_students SET old_parent_name = 'Mr. MEMBER3 T. Test' WHERE id = ?", [s.id]);
  const row = (await ada.get(`${S}/students?tab=link&q=O/1`)).body.data[0];
  assert.deepEqual([row.might.count, row.might.first.name, row.might.first.both], [1, 'MEMBER3 Test', true]);
  assert.deepEqual(ok(await ada.get(`${S}/students/${s.id}/proposals`)).rows.map((p) => [p.kind, p.id]), [['member', 3]]);
  no(await ada.post(`${S}/students/${s.id}/parent`, { version: s.version }), 422, 'VALIDATION_ERROR');
  const linked = ok(await ada.post(`${S}/students/${s.id}/parent`, { version: s.version, parent: { kind: 'member', memberId: 3 } }));
  assert.deepEqual([linked.parentStatus, linked.parentName], ['Ratings', 'MEMBER3 Test']);
  assert.deepEqual(ok(await ada.get(`${S}/students/${s.id}`)).history[0].reason, 'The old record said “Mr. MEMBER3 T. Test”');
  no(await ada.post(`${S}/students/${s.id}/parent`, { version: linked.version, parent: { kind: 'member', memberId: 2 } }), 409, 'STATUS_CHANGED');
});

// ---- the upload ----

const HEAD = ['Reg_Number', 'Surname', 'FirstName', 'MiddleName', 'Sex', 'Age', 'ClassCategory', 'ParentalStatus', 'SchoolCode', 'CommencementDate', 'Class', 'PhoneNumber', 'Email'];
async function book(rows, head = HEAD) {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Students');
  [head, ...rows].forEach((r) => sheet.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const line = (over = {}) => HEAD.map((k) => ({ Reg_Number: 'U/1', Surname: 'Oko', FirstName: 'Efe', MiddleName: '', Sex: 'F', Age: 12, ClassCategory: '', ParentalStatus: 'RATING', SchoolCode: 'Test Secondary', CommencementDate: '08/09/2025', Class: 'JSS 1', PhoneNumber: '', Email: '', ...over })[k]);

test('every kind of mistake in a file is named with its row, and nothing is saved', async () => {
  const before = (await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n;
  const bad = await book([
    line(), line({ Reg_Number: 'u / 1' }), line({ Reg_Number: 'SWS/1' }), line({ Reg_Number: '', Surname: '' }), line({ Reg_Number: 'U/5', Sex: 'X', Age: 'ten' }), line({ Reg_Number: 'U/6', Age: 45, ParentalStatus: 'Navy' }),
    line({ Reg_Number: 'U/7', SchoolCode: 'Nowhere', CommencementDate: '31/02/2025' }), line({ Reg_Number: 'U/8', Class: 'Primary 1' }), line({ Reg_Number: 'U/9', Class: 'JSS 7', CommencementDate: '' }), line({ Reg_Number: 'U/10', Class: 'SS 4 Extra', PhoneNumber: 'x', Email: 'x', Age: '' }),
    line({ Reg_Number: 'U/11', CommencementDate: '01/01/2099' }),
  ]);
  const r = ok(await ada.file(`${S}/upload/check`, bad, 'students.xlsx'));
  assert.deepEqual([r.ok, r.count, r.errorCount], [false, 11, 10]);
  assert.deepEqual(r.rows.map((x) => [x.row, x.wrong]), [
    [3, ['The registration number is twice in the file, first on row 2.']],
    [4, ['This registration number is already used.']],
    [5, ['Registration number, surname and first name are needed.']],
    [6, ['Sex must be M or F.', 'Age is not a number.']],
    [7, ['A student is between 2 and 30 years old.', `Parental status must be one of ${['Ratings', 'Officers', 'Civilians'].join(', ')}.`]],
    [8, ['The commencement date is not a date.', 'No school is called Nowhere.']],
    [9, ['Primary 1 is not a class of a secondary school.']],
    [10, ['The commencement date is needed.', 'No class is called JSS 7.']],
    [11, ['The date of birth or the age is needed.', 'SS 4 Extra is no longer used.', 'The phone number is not valid.', 'The e-mail address is not valid.']],
    [12, ['The commencement date is after today.']],
  ]);
  assert.equal(ok(await ada.file(`${S}/upload`, bad, 'students.xlsx'), 201).saved, 0);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n, before);
  no(await ada.file(`${S}/upload/check`, await book([line()], HEAD.filter((x) => x !== 'Class'))), 422, 'VALIDATION_ERROR');
  no(await ada.file(`${S}/upload/check`, await book([])), 422, 'VALIDATION_ERROR');
});

test('a right file is saved whole, and the same file again adds nothing', async () => {
  const good = await book([line({ Reg_Number: 'V/1' }), line({ Reg_Number: 'V/2', FirstName: 'Ayo', Sex: 'Male', ParentalStatus: 'Civilians', SchoolCode: 'p01', Class: 'primary 2', Age: 7 })]);
  assert.equal(ok(await ada.file(`${S}/upload/check`, good, 'good.xlsx')).ok, true);
  const both = await Promise.all([ada, ben].map((p) => p.file(`${S}/upload`, good, 'good.xlsx')));
  assert.equal(both.reduce((n, r) => n + ((r.body.data && r.body.data.saved) || 0), 0), 2, JSON.stringify(both.map((r) => r.body)));
  const again = ok(await ada.file(`${S}/upload`, good, 'good.xlsx'), 201);
  assert.deepEqual([again.saved, again.errorCount], [0, 2]);
  const s = (await ada.get(`${S}/students?q=V/2`)).body.data;
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].age, s[0].birthDate, s[0].parentStatus, s[0].boarding, s[0].school], [7, null, 'Civilians', 'day', 'Test Primary']);
  assert.deepEqual(ok(await ada.get(`${S}/students/${s[0].id}`)).history.map((e) => [e.what, e.reason]), [['Enrolled', 'From good.xlsx']]);
  // an age only: other details change without a date of birth
  ok(await ada.put(`${S}/students/${s[0].id}`, { ...child('V/2', { surname: 'Oko', firstName: 'Ayo', gender: 'male', birthDate: '', schoolId: kuje, classId: cls['Primary 3'], parent: { kind: 'none', givenStatus: 'Civilians' } }), version: s[0].version }));
});

test('the template takes back what is written in it, and names the schools and classes', async () => {
  const t = await ada.get(`${S}/upload/template`);
  assert.equal(t.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(t.body);
  const text = [];
  wb.eachSheet((s) => s.eachRow((r) => text.push(r.values.join(' '))));
  assert.match(text.join('\n'), /Test Secondary/);
  const sheet = wb.worksheets[0];
  const headers = sheet.getRow(4).values.slice(1);
  assert.deepEqual(headers.map((x) => x.replace(' *', '')).filter((x) => x !== 'DateOfBirth'), HEAD);
  sheet.getRow(5).values = headers.map((x) => ({ ...Object.fromEntries(HEAD.map((k, i) => [k, line({ Reg_Number: 'W/1', Age: '' })[i]])), DateOfBirth: '09/03/2014' })[x.replace(' *', '')]);
  const filled = Buffer.from(await wb.xlsx.writeBuffer());
  assert.equal(ok(await ada.file(`${S}/upload/check`, filled)).ok, true);
});

// ---- the reports ----

test('the counts agree with the records, by school, level and parent’s status', async () => {
  const o = ok(await ada.get(`${S}/overview`));
  const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM school_students WHERE status <> 'left'");
  const sum = (rows) => rows.reduce((t, r) => t + r.students, 0);
  assert.deepEqual([o.counts.current, sum(o.schools), sum(o.levels), sum(o.parents)], [n, n, n, n]);
  assert.ok(!JSON.stringify(o).includes('claim'));
  const [[by], listed] = [await db.query("SELECT CAST(SUM(status = 'left') AS UNSIGNED) AS former, CAST(SUM(status = 'on_claim') AS UNSIGNED) AS claim, CAST(SUM(status = 'active') AS UNSIGNED) AS active FROM school_students"), (await ada.get(`${S}/students`)).body.meta];
  assert.deepEqual([listed.counts.current, listed.counts.former, listed.counts.claim], [n, by.former, by.claim]);
  assert.equal((await ada.get(`${S}/students?status=active`)).body.meta.total, by.active);
  const { groups } = ok(await ada.get(`${S}/reports/summary`));
  assert.equal(groups.reduce((t, g) => t + g.totals.day + g.totals.boarding, 0), n);
  for (const status of ['Ratings', 'Officers', 'Civilians']) {
    const roll = await ada.get(`${S}/reports/roll?parentStatus=${status}`);
    assert.equal(roll.body.meta.total, o.parents.find((p) => p.status === status).students, status);
    assert.ok(roll.body.data.every((s) => s.parentStatus === status));
  }
});

test('the roll, the lists, the schools and the fees on paper and in Excel', async () => {
  for (const url of ['students/print', 'students/print?tab=former', 'reports/roll/print?sort=age', 'reports/summary/print', 'schools/print', 'fees/print?session=2026/2027&term=1']) {
    const r = await ada.get(`${S}/${url}`);
    assert.deepEqual([r.status, r.body.subarray(0, 5).toString()], [200, '%PDF-'], url);
  }
  // a workbook opens with what it is, who made it and when; its table's header is the first row with these names
  const read = async (url, title, columns) => {
    const r = await ada.get(`${S}/${url}`);
    assert.equal(r.status, 200, url);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body);
    const rows = [];
    wb.worksheets[0].eachRow((x) => rows.push(x.values.slice(1).map((v) => String(v ?? ''))));
    assert.equal(rows[1][0], title);
    assert.ok(rows.some((x) => x[0].startsWith('Scheme: ')) && rows.some((x) => /^Made by .+ on \d\d\/\d\d\/\d{4}/.test(x[0])), url);
    const at = rows.findIndex((x) => columns.every((c) => x.includes(c)));
    assert.ok(at > 0, `${url}: ${JSON.stringify(rows)}`);
    return rows.slice(at + 1);
  };
  const roll = await read('reports/roll/export?status=all', 'Nominal Roll', ['Registration Number', 'Full Name', 'Gender', 'Age', 'School Name', 'Class', 'Parent Name', 'Parent Status']);
  assert.equal(roll.length, (await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n);
  // an amount is a number in Excel, so that it can be added up
  assert.deepEqual((await read('fees/export?session=2026/2027&term=1', 'School Fees', ['Category', 'Parent Status', 'School Type', 'Amount (NGN)'])).map((r) => r[3]), ['36000']);
  assert.equal((await read('schools/export', 'Schools', ['School Code', 'Name'])).length, 3);
  assert.equal((await read('reports/summary/export', 'School Summary', ['School', 'Strength'])).filter((r) => ['NNSS (Secondary)', 'NNPS (Primary)', 'Total'].includes(r[0])).length, 4);
});

test('two records of one member joined: the students go to the older, unless one child is on both', async () => {
  const { giveStudents } = require('../../src/modules/school/students.service');
  ok(await ada.post(`${S}/students`, child('J/1', { firstName: 'Tobi', birthDate: '2015-01-02', parent: { kind: 'member', memberId: 4 } })), 201);
  await assert.rejects(db.transaction((tx) => giveStudents(4, 2, tx.connection)), (e) => e.code === 'STUDENT_OF_BOTH' && /M\/10 and J\/1/.test(e.message));
  await db.transaction((tx) => giveStudents(4, 5, tx.connection));
  assert.equal(ok(await ada.get(`${S}/members/5/children`)).students[0].regNumber, 'J/1');
});

test('every change of the school is in the audit trail', async () => {
  const rows = await db.query("SELECT table_name, action, COUNT(*) AS n FROM audit_trail WHERE table_name LIKE 'school%' GROUP BY 1, 2");
  const keys = rows.map((r) => `${r.table_name} ${r.action}`);
  for (const t of ['school_schools INSERT', 'school_classes UPDATE', 'school_fees UPDATE', 'school_amounts UPDATE', 'school_people INSERT', 'school_students INSERT', 'school_students UPDATE']) assert.ok(keys.includes(t), t);
});
