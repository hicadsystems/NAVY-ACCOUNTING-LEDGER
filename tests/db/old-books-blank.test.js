'use strict';

/*
 * What the old books leave blank. The first try on the real ones showed that almost no student has the day they started, and many no
 * sex, age or readable parental status. They come in with a blank, which every page, list, printout and workbook shows as Not Given,
 * and a person fills it in when it is known. The page for a new student and the upload ask for everything, as before.
 *
 *   MU/0040 to 0061 of tests/fixtures/old-books.js, 20 of them coming in; the classes Creche, KG, NUR 1 and NUR 2
 *   Without a commencement date: all 20     sex: 40, 44, 60, 61     age: 40, 44, 45, 60, 61
 *   parental status: 40, 46 to 55, 60, 61 (59 is a member's child: the member's class gives it)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('oldbooksc');
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const made = require('../fixtures/old-books');
const F = require('../fixtures/old-books-folder');
const load = require('../../scripts/import/load');
const migrator = require('../../src/db/migrator');
const upload = require('../../src/modules/school/upload.service');
const clock = require('../../src/shared/clock');

const { db } = h;
const S = '/api/school';
const MIGRATION = '20270101_2501';
const NEXT = '20270101_2502'; // what comes after ours is a batch of its own, so that ours is taken back without it
const all = (...n) => n.map((x) => `MU/00${x}`);
const from = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
let w; let app; let ada; let ben; let folder; let first;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const wrong = (r) => { assert.equal(r.status, 422, JSON.stringify(r.body)); return Object.keys(r.body.error.fields || {}).sort(); };
const rowOf = async (n) => (await db.query('SELECT * FROM school_students WHERE reg_key = ?', [`MU/00${n}`]))[0];
const pageOf = async (n) => ok(await ada.get(`${S}/students/${(await rowOf(n)).id}`));
const why = (number, what = 'Student') => first.rows.filter((r) => r.what === what && r.number === number).map((r) => `${r.result}: ${r.why}`).join(' / ');
async function run(keep = true) {
  const lines = [];
  const r = await load.run({ folder, username: 'ada', keep, say: (l) => lines.push(l) });
  return { ...r, screen: lines.join('\n'), ...(await F.list(folder, `${keep ? 'load' : 'try'}-${clock.today()}.xlsx`)) };
}
/** Everything a workbook says, a row a line. */
async function book(url) {
  const r = await ada.get(url);
  assert.equal(r.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(r.body);
  const lines = [];
  wb.worksheets[0].eachRow((row) => lines.push(Array.from({ length: row.cellCount }, (_, i) => String(row.getCell(i + 1).text ?? '')).join(' | ')));
  return lines;
}

test.before(async () => {
  await h.create({ until: MIGRATION });
  await migrator.migrateUp({ until: NEXT });
  await migrator.migrateUp(); // a batch of its own, to go back alone
  w = await h.world();
  await F.seed(db);
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.b, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.b, may: EVERY });
  await db.query("UPDATE members SET class_code = '4'");
  const books = made.books();
  books.tables.sr_StudentRecord = [];
  made.blanks(books.tables);
  // the guardians and the claims of the other rows are not wanted here
  books.tables.sr_ClaimRecord = [];
  folder = F.empty();
  await F.put(folder, books, { 1300: 'ALP' });
});
test.after(async () => { F.remove(folder); await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

test('12,712 students with the blanks of the real ones are tried in well under five minutes, and only those without a name are refused', async () => {
  const large = F.empty();
  try {
    const books = made.books();
    made.shaped(books.tables);
    await F.put(large, books, { 1300: 'ALP' });
    const before = await F.sizes(db);
    const from_ = Date.now();
    const screen = [];
    const r = await load.run({ folder: large, username: 'ada', keep: false, say: (l) => screen.push(l) });
    assert.ok(Date.now() - from_ < 60000);
    assert.deepEqual([r.stops, r.failed], [0, false]);
    assert.deepEqual(await F.sizes(db), before);
    const { rows, text } = await F.list(large, `try-${clock.today()}.xlsx`);
    const n = (result) => rows.filter((x) => x.what === 'Student' && x.result === result).length;
    assert.deepEqual([n('Added'), n('Refused')], [12696, 16]);
    assert.match(text, /Students added without: commencement date: 12693, sex: 470, parental status: 200, age: 69, phone number: 4/);
    assert.match(text, /words not known: .*NAVY: 50/);
    assert.ok(!/Family\d|MU\/|NCO/.test(screen.join(' ')));
  } finally { F.remove(large); }
});

test('a student is not refused for what the old books do not say: it is left blank, and the list says what', async () => {
  first = await run();
  assert.deepEqual([first.kept, first.stops, first.failed], [true, 0, false]);
  assert.deepEqual(first.rows.filter((r) => r.what === 'Student' && r.result === 'Added').map((r) => r.number), all(...from(40, 56), 59, 60, 61));
  assert.deepEqual(first.rows.filter((r) => r.what === 'Student' && r.result === 'Refused').map((r) => [r.number, r.why]), all(57, 58).map((n) => [n, 'Registration number, surname and first name are needed.']));

  const kept = Object.fromEntries((await db.query('SELECT reg_key, gender, age_given, age_given_on, enrolled_on, given_status, phone, email FROM school_students ORDER BY reg_key')).map((s) => [Number.parseInt(s.reg_key.slice(3), 10), s]));
  assert.deepEqual(Object.values(kept).map((s) => s.enrolled_on), Array(20).fill(null)); // one of them is a day in 2099
  assert.deepEqual([40, 41, 42, 43, 44, 45].map((n) => [kept[n].gender, kept[n].age_given, kept[n].given_status]), [
    [null, null, null], ['male', 12, 'Civilians'], ['female', 12, 'Civilians'], ['male', 12, 'Civilians'], [null, null, 'Civilians'], ['female', null, 'Officers'],
  ]);
  assert.deepEqual([kept[40].age_given_on, kept[41].age_given_on], [null, clock.today()]);
  assert.deepEqual(from(46, 55).filter((n) => kept[n].given_status === null), [49, 50, 53, 55]); // Navy, D, Army and nothing
  assert.deepEqual([kept[56].phone, kept[56].email], [null, null]);

  assert.equal(why('MU/0040'), 'Added: Not given in the old books: sex, age, commencement date. Left blank: the parental status “Guard” does not say which of ours. The parent’s name goes to To Link.');
  assert.equal(why('MU/0041'), 'Added: Not given in the old books: commencement date. The old books name no parent: To Link.');
  assert.match(why('MU/0044'), /^Added: Not given in the old books: commencement date\. Left blank: the sex “X” is not M or F\. Left blank: the age “45” is not an age from 2 to 30\./);
  assert.match(why('MU/0045'), /^Added: Left blank: the age “ten” is not an age from 2 to 30\. Left blank: the commencement date “01\/01\/2099” is after today\./);
  assert.match(why('MU/0049'), /the parental status “Navy” does not say which of ours/);
  // what the owner said of the schools' own words: 46 MDCO, 47 MBCO, 48 A/SOL, 51 CB, 52 CD, 54 NCO
  assert.deepEqual(await Promise.all([46, 47, 48, 51, 52, 54].map(async (n) => { const s = await rowOf(n); return [s.given_status, s.boarding]; })),
    [['Officers', 'day'], ['Officers', 'boarding'], ['Ratings', 'day'], ['Civilians', 'boarding'], ['Civilians', 'day'], ['Ratings', 'day']]);
  assert.match(why('MU/0055'), /^Added: Not given in the old books: commencement date, parental status\./);
  assert.match(why('MU/0056'), /Left blank: the phone number “call me” is not valid\. Left blank: the e-mail address “not an address” is not valid\./);
  assert.match(why('MU/0059'), /Linked to the member, whose payroll class gives the parental status\./);
  // the head of the list adds them up, for the owner
  assert.match(first.text, /Students added without: commencement date: 20, parental status: 7, age: 5, sex: 4, phone number: 1, e-mail address: 1/);
  assert.match(first.text, /Parental status, words not known: GUARD: 3, NAVY: 1, D: 1, ARMY: 1/);
  assert.ok(!/NCO|Guard|Surname4|MU\//.test(first.screen));

  // the fees of one school or class are left out, not refused
  const fees = first.rows.filter((r) => r.what === 'School Fee' && /one school or class/.test(r.why));
  assert.deepEqual([fees.length, new Set(fees.map((r) => r.result)).size, fees[0].result], [13, 1, 'Not Brought In']);

  // history: from the old system, on the day of the load when the day they started is not given
  assert.deepEqual((await pageOf(40)).history.map((e) => [e.on, e.what]), [[clock.today(), 'Brought in from the old system']]);
  const left = await pageOf(60);
  assert.deepEqual([left.status, left.leftOn, left.enrolledOn, left.history[0].on], ['left', '2023-07-21', null, '2023-07-21']);

  const again = await run();
  assert.deepEqual([again.kept, again.stops, again.rows.filter((r) => r.result === 'Added').length], [true, 0, 0]);
});

test('Creche, KG, NUR 1 and NUR 2 stand before Primary 1, and each child moves up to the next', async () => {
  const classes = ok(await ada.get(`${S}/classes`)).filter((c) => c.level === 'primary');
  assert.deepEqual(classes.map((c) => [c.position, c.name, c.next]), [
    [1, 'Creche', 'KG'], [2, 'KG', 'NUR 1'], [3, 'NUR 1', 'NUR 2'], [4, 'NUR 2', 'Primary 1'], [5, 'Primary 1', 'Primary 2'], [6, 'Primary 2', 'Primary 3'], [7, 'Primary 3', 'Primary 4'], [8, 'Primary 4', 'Primary 5'], [9, 'Primary 5', 'Primary 6'], [10, 'Primary 6', ''],
  ]);
  assert.deepEqual(ok(await ada.get(`${S}/classes`)).filter((c) => c.level === 'secondary').map((c) => c.position), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(await Promise.all([40, 41, 42, 43].map(async (n) => (await pageOf(n)).class)), ['Creche', 'KG', 'NUR 1', 'NUR 2']);
  assert.equal(why('14', 'Class'), 'Added: It comes before Primary 1.');
  assert.match(why('13', 'Class'), /^Refused: There is no class of this name here/); // Nursery 1 is none of the four names
  // on the page as any other
  const nur = classes.find((c) => c.name === 'NUR 2');
  ok(await ada.put(`${S}/classes/${nur.id}`, { name: 'Nursery Two', position: '4' }));
  ok(await ada.put(`${S}/classes/${nur.id}`, { name: 'NUR 2', position: '4' }));
});

test('every list, page, printout and workbook says Not Given', async () => {
  const rows = ok(await ada.get(`${S}/students?q=MU/0040`));
  assert.deepEqual(rows.map((s) => [s.genderLabel, s.age, s.enrolledOn, s.parentStatusLabel]), [['Not Given', null, null, 'Not Given']]);
  const s59 = await pageOf(59);
  assert.deepEqual([s59.parentStatusLabel, s59.parent.kind], ['Ratings', 'member']);
  for (const sort of ['name', 'age', 'class']) assert.equal(ok(await ada.get(`${S}/reports/roll?sort=${sort}&status=all`)).length, 20, sort);
  const o = ok(await ada.get(`${S}/overview`));
  assert.deepEqual(o.parents.map((p) => [p.label, p.students]), [['Ratings', 4], ['Officers', 3], ['Civilians', 6], ['Not Given', 6]]); // 19 there now; 60 has left

  const roll = await book(`${S}/reports/roll/export?status=all`);
  assert.match(roll.find((l) => l.includes('MU/0040')), /Surname40 First40 \| Faraway Ada \| Not Given \| Not Given \| .* \| Creche \| Day \| Not Given \| Active/);
  assert.match(roll.find((l) => l.includes('MU/0041')), / \| Male \| 12 \| .* \| KG \| Day \| Civilians \| Active/);
  for (const url of ['reports/roll/print?status=all', 'students/print?tab=current', 'students/print?tab=former', 'students/print?tab=current&lacks=gender', `reports/students/${s59.id}/print`, `reports/students/${(await rowOf(40)).id}/print`]) {
    const r = await ada.get(`${S}/${url}`);
    assert.equal(r.status, 200, url);
    const text = await pdfText(r.body);
    assert.equal(/Not Given/.test(text), !url.includes(`/${s59.id}/`), url);
    assert.ok(!/undefined|null|NaN/.test(text), url);
  }
});

test('Student Records finds those with something not given, by what it is', async () => {
  const found = async (lacks, tab = 'current') => ok(await ada.get(`${S}/students?tab=${tab}&lacks=${lacks}`)).map((s) => s.regNumber).sort();
  assert.equal((await found('any')).length, 19);
  assert.deepEqual(await found('gender'), all(40, 44, 61));
  assert.deepEqual(await found('age'), all(40, 44, 45, 61));
  assert.equal((await found('enrolledOn')).length, 19);
  assert.deepEqual(await found('parentStatus'), all(40, 49, 50, 53, 55, 61));
  assert.deepEqual(await found('gender', 'former'), all(60));
  assert.equal((await found('nonsense')).length, 19);
});

test('another thing is changed without filling in the blanks; what is given is never emptied; a new student needs everything', async () => {
  const sent = (s, more) => ({ version: s.version, regNumber: s.regNumber, surname: s.surname, firstName: s.firstName, middleName: '', gender: s.gender || '', birthDate: s.birthDate || '', enrolledOn: s.enrolledOn || '', phone: '', email: '', schoolId: s.schoolId, classId: s.classId, classCategory: '', boarding: s.boarding, parent: { kind: 'none', givenStatus: s.parentStatus || '' }, ...more });
  let s = await pageOf(40);
  s = ok(await ada.put(`${S}/students/${s.id}`, sent(s, { phone: '08030000040' })));
  assert.deepEqual([s.phone, s.gender, s.age, s.enrolledOn, s.parentStatus], ['08030000040', null, null, null, null]);

  const given = { gender: 'female', birthDate: '2022-03-09', enrolledOn: '2025-09-08', parent: { kind: 'none', givenStatus: 'Civilians' } };
  s = ok(await ada.put(`${S}/students/${s.id}`, sent(s, { phone: '08030000040', ...given })));
  assert.deepEqual([s.genderLabel, s.birthDate, s.enrolledOn, s.parentStatusLabel], ['Female', '2022-03-09', '2025-09-08', 'Civilians']);
  const told = (await pageOf(40)).history[0].what;
  for (const line of ['Sex: Not Given to Female', 'Date of Birth: Not Given to 09/03/2022', 'Parental Status: Not Given to Civilians', 'Enrolment Date: Not Given to 08/09/2025']) assert.ok(told.includes(line), `${line} in ${told}`);
  assert.deepEqual(wrong(await ada.put(`${S}/students/${s.id}`, sent(s, { phone: '', gender: '', birthDate: '', enrolledOn: '', parent: { kind: 'none', givenStatus: '' } }))), ['birthDate', 'enrolledOn', 'gender', 'givenStatus']);
  // what is filled in is checked as ever
  const t = await pageOf(44);
  assert.deepEqual(wrong(await ada.put(`${S}/students/${t.id}`, sent(t, { gender: 'neither', birthDate: '1950-01-01', enrolledOn: '2099-01-01' }))), ['birthDate', 'enrolledOn', 'gender']);
  // a member's child who is unlinked again needs a parental status: it was given by the member
  const m = await pageOf(59);
  await db.query('UPDATE school_students SET given_status = NULL WHERE id = ?', [m.id]);
  assert.deepEqual(wrong(await ada.put(`${S}/students/${m.id}`, sent(m, { parent: { kind: 'none', givenStatus: '' } }))), ['givenStatus']);

  // leaving and coming back with the blanks as they are
  let x = await pageOf(61);
  x = ok(await ada.post(`${S}/students/${x.id}/status`, { version: x.version, to: 'left', on: '2026-12-01', reason: 'suspended' }));
  x = ok(await ada.post(`${S}/students/${x.id}/status`, { version: x.version, to: 'back', on: '2026-12-02', reason: 'As the school said' }));
  assert.deepEqual([x.status, x.enrolledOn, x.gender], ['active', null, null]);

  assert.deepEqual(wrong(await ada.post(`${S}/students`, sent(s, { version: undefined, regNumber: 'NEW/1', gender: '', birthDate: '', enrolledOn: '', parent: { kind: 'none', givenStatus: '' } }))), ['birthDate', 'enrolledOn', 'gender', 'givenStatus']);
  const line = { reg: 'NEW/2', surname: 'A', first: 'B', school: 'S', cls: 'C' };
  assert.deepEqual(upload.readRow(line, { today: clock.today(), schools: new Map([['s', { id: 1, level: 'primary', is_active: 1 }]]), classes: [{ id: 1, name: 'C', level: 'primary', is_active: 1 }] }).wrong, [
    'Sex must be M or F.', 'The commencement date is needed.', 'The date of birth or the age is needed.', `Parental status must be one of ${['Ratings', 'Officers', 'Civilians'].join(', ')}.`,
  ]);
});

test('a claim of a student with blanks comes in; they are charged as everybody is; the school fee waits for the parental status', async () => {
  const line = (await db.query('SELECT id FROM balance_sheet_lines LIMIT 1'))[0].id;
  const main = async (code, name) => (await db.query("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'GL Account', ?)", [code, name, line])).insertId;
  const account = async (mainId, serial, code) => (await db.query('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mainId, serial, code, `Made-up ${code}`])).insertId;
  const body = {
    fund: w.funds.b, bank: w.acc.bankB, due: await main('1440', 'Premiums Due'), claim: await main('2310', 'Claim Balances'), held: await account(await main('2390', 'Held'), 1, '2390-0001'),
    premium: await account(w.mains.income, 5, '4010-0005'), cost: await account(w.mains.expense, 5, '5010-0005'),
  };
  ok(await ben.post(`${S}/accounts/${ok(await ada.post(`${S}/accounts`, body), 201).id}/approve`));
  const r = await run();
  assert.deepEqual(r.rows.filter((x) => x.result === 'Added').map((x) => `${x.what} ${x.number}`), ['Claim MU/0061']);
  const s = await pageOf(61);
  assert.deepEqual([s.status, s.gender, s.age], ['on_claim', null, null]);

  // 19 there now, one of them on claim
  for (const level of ['primary', 'secondary']) for (const boarding of ['day', 'boarding']) for (const status of ['Ratings', 'Officers', 'Civilians']) ok(await ada.post(`${S}/fees`, { session: '2026/2027', term: 2, level, parentStatus: status, boarding, amount: '30000.00' }), 201);
  const look = ok(await ada.get(`${S}/terms/preview?starts=2026-12-01&session=2026/2027&term=2`));
  assert.equal(look.charged, 18);
  const t = ok(await ada.post(`${S}/terms`, { starts: '2026-12-01', session: '2026/2027', term: 2 }), 201);
  const waiting = ok(await ben.get(`${S}/terms`)).waiting;
  ok(await ben.post(`${S}/terms/${t.id}/approve`, { version: waiting.version, seen: waiting.seen }));

  const ask = async () => ok(await ada.get(`${S}/deductions/preview?schoolId=${s.schoolId}`)).rows.map((x) => [x.regNumber, x.sex, x.age, x.fee, x.toPay, x.why]);
  assert.deepEqual(await ask(), [['MU/0061', 'Not Given', null, null, '0.00', 'The parental status is not given, so the school fee is not known. Enter it on Student Records.']]);
  const claims = await book(`${S}/claims/export`);
  assert.match(claims.find((l) => l.includes('MU/0061')), /MU\/0061 \| Surname61 \| Not Given \| Not Given \|/);
  await db.query("UPDATE school_students SET given_status = 'Ratings' WHERE id = ?", [s.id]);
  assert.deepEqual((await ask())[0].slice(3), ['30000.00', '30000.00', '']);
});

test('the migration goes back only when nothing is blank, and otherwise changes nothing', async () => {
  await migrator.migrateDown((await db.query('SELECT DISTINCT batch FROM migrations WHERE name >= ?', [NEXT])).length); // what came after ours
  const shape = async () => (await db.query('SHOW CREATE TABLE school_students'))[0]['Create Table'].replace(/AUTO_INCREMENT=\d+ /, '');
  const then = [await shape(), await F.sizes(db)];
  await assert.rejects(migrator.migrateDown(1));
  assert.deepEqual([await shape(), await F.sizes(db)], then);
  await assert.rejects(db.query('UPDATE school_students SET age_given = 5 WHERE reg_key = ?', ['MU/0044']), /ck_school_students_age/); // an age has its day
  await db.query("UPDATE school_students SET gender = COALESCE(gender, 'female'), enrolled_on = COALESCE(enrolled_on, '2021-09-13'), age_given_on = IF(birth_date IS NULL, COALESCE(age_given_on, '2026-12-28'), NULL), age_given = IF(birth_date IS NULL, COALESCE(age_given, 9), NULL)");
  await migrator.migrateDown(1);
  await assert.rejects(db.query('UPDATE school_students SET gender = NULL WHERE reg_key = ?', ['MU/0044']));
  await migrator.migrateUp();
  assert.equal(await shape(), then[0]);
});
