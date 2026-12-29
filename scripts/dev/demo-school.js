#!/usr/bin/env node
'use strict';

/*
 * npm run demo:school: made-up students for a development database, after demo:members. Everything goes the way it does
 * for people:
 *
 *   the school person sets the fees of two terms, enters students of members (payroll's children and others) and of
 *   civilian parents, and some with a guardian only; two have left and one of them came back; one changed school;
 *   a file brings three more; six stand as the old records will arrive, with a parent's name and nobody linked;
 *   a new termly charge waits for the approver.
 *
 * Every child and parent in it is invented. Refused outside development, off this machine, and when there are students.
 */
const db = require('../../src/db');
const config = require('../../src/config');
const clock = require('../../src/shared/clock');
const excel = require('../../src/shared/excel');
const periods = require('../../src/shared/period');
const { nextSession, sessionOf } = require('../../src/modules/school/school.rules');
const setup = require('../../src/modules/school/setup.service');
const students = require('../../src/modules/school/students.service');
const upload = require('../../src/modules/school/upload.service');

const BOYS = 'Chisom Ayo Nnamdi Femi Ikechukwu Tayo Musa Kunle Obinna Sola Emeka Dapo Ibrahim Seyi Chuka Tobi'.split(' ');
const GIRLS = 'Amaka Bisi Chinwe Damilola Efe Funke Gift Hadiza Ifunanya Kunbi Nneka Simi Adanna Ronke Zainab Halima'.split(' ');
const FAMILIES = 'Akande Chukwu Eneh Fagbemi Jolayemi Kehinde Mbah Nnamani Oko Pepple Quadri Rotimi Shehu Tarfa Ugwu Wakili'.split(' ');
const FEES = { primary: { Ratings: ['25000', '62000'], 'Officers': ['30000', '75000'], Civilians: ['42000', '98000'] }, secondary: { Ratings: ['35000', '90000'], 'Officers': ['45000', '110000'], Civilians: ['62000', '140000'] } };
const pad = (n, size = 2) => String(n).padStart(size, '0');

async function main() {
  if (!config.isDevelopment || !['127.0.0.1', 'localhost'].includes(config.db.host)) throw new Error('This is for a development database on this machine.');
  if ((await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n) throw new Error('There are students already. npm run migrate:fresh empties a development database.');
  const users = await db.query("SELECT id, username FROM users WHERE username IN ('school', 'approver')");
  const actorOf = (name) => { const u = users.find((x) => x.username === name); return u && { userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'demo:school' }; };
  const actor = actorOf('school');
  const user = { id: actor && actor.userId, privileges: new Set(['school.parents:add']) };
  const members = await db.query("SELECT id, surname, class_code FROM members WHERE status = 'active' ORDER BY number_key");
  if (!actor || members.length < 20) throw new Error('The demo accounts and members are missing: run npm run seed, demo:books and demo:members first.');

  const o = await setup.options();
  const year = Number.parseInt(o.session.slice(0, 4), 10);
  const by = { user, actor };
  const relation = Object.fromEntries(o.relationships.map((r) => [r.name, r.id]));
  const school = (code) => o.schools.find((s) => s.code === code);
  const classAt = (level, age) => { const list = o.classes.filter((c) => c.level === level); return list[Math.min(list.length - 1, Math.max(0, age - (level === 'primary' ? 6 : 11)))]; };

  for (const [session, term] of [[o.session, 1], [o.session, 2]]) {
    for (const [level, statuses] of Object.entries(FEES)) {
      for (const [parentStatus, amounts] of Object.entries(statuses)) {
        // the second term's boarding fee of civilians is left for a person to set
        for (const [i, boarding] of ['day', 'boarding'].entries()) if (!(term === 2 && i && parentStatus === 'Civilians')) await setup.createFee({ session, term, level, parentStatus, boarding, amount: amounts[i] }, actor);
      }
    }
  }

  let n = 0;
  const made = [];
  async function add(schoolCode, more) {
    n += 1;
    const s = school(schoolCode);
    const girl = n % 2 === 0;
    const age = (s.level === 'primary' ? 6 : 11) + ((n * 5) % 6);
    const birthDate = more.birthDate || `${year - age}-${pad(1 + (n % 8))}-${pad(2 + (n % 26))}`;
    const at = classAt(s.level, year - Number.parseInt(birthDate.slice(0, 4), 10));
    const body = {
      regNumber: `SWS-${1000 + n}`, surname: more.surname || FAMILIES[n % FAMILIES.length], firstName: more.firstName || (girl ? GIRLS : BOYS)[(n * 5 + 3) % 16], middleName: '', gender: girl ? 'female' : 'male', birthDate,
      phone: n % 7 === 0 ? `0800000${7000 + n}` : '', email: '', schoolId: s.id, classId: at.id, classCategory: s.level === 'secondary' && at.name.startsWith('SS') ? ['Science', 'Arts'][n % 2] : '',
      boarding: s.level === 'secondary' && n % 5 === 2 ? 'boarding' : 'day', enrolledOn: `${year - 1}-09-${pad(6 + (n % 9))}`, parent: more.parent,
    };
    made.push({ ...(await students.create(body, by)), sent: body });
    return made[made.length - 1];
  }

  const codes = o.schools.map((s) => s.code);
  // children of members: those payroll has, of an age to be in school, and some it does not have
  let used = 0;
  for (const m of members) {
    if (used >= 14) break;
    const { children } = await students.ofMember(m.id);
    const child = children.find((c) => c.birthDate && c.birthDate >= `${year - 17}` && c.birthDate <= `${year - 5}`);
    if (!child) continue;
    const secondary = year - Number.parseInt(child.birthDate.slice(0, 4), 10) >= 11;
    const fit = codes.filter((c) => c.startsWith(secondary ? 'S' : 'P'));
    await add(fit[used % fit.length], { surname: child.lastName || m.surname, firstName: child.firstName || undefined, birthDate: child.birthDate, parent: { kind: 'member', memberId: m.id, childKey: child.key } });
    used += 1;
  }
  for (let i = 0; i < 12; i += 1) { const m = members[(i * 7 + 3) % members.length]; await add(codes[(i * 4 + 1) % codes.length], { surname: m.surname, parent: { kind: 'member', memberId: m.id } }); }
  // civilian parents, one with two children, and three with a guardian only
  const person = (i, relationship) => ({ surname: FAMILIES[i % FAMILIES.length], otherNames: (relationship === 'Father' || relationship === 'Uncle' ? BOYS : GIRLS)[(i * 3) % 16], relationshipId: relation[relationship], phone: `0800000${6000 + i}`, email: '', address: `${3 + i} Demo Crescent, Lagos` });
  let mother = null;
  for (let i = 0; i < 10; i += 1) {
    const p = person(i, i % 3 ? 'Mother' : 'Father');
    const s = await add(codes[(i * 5) % codes.length], { surname: p.surname, parent: { kind: 'civilian', ...p } });
    if (i === 1) mother = s;
  }
  await add('P01', { surname: mother.surname, parent: { kind: 'civilian', id: mother.parent.id } });
  for (let i = 0; i < 3; i += 1) await add(codes[i * 6 + 2], { parent: { kind: 'none', givenStatus: 'Ratings', guardian: person(20 + i, i % 2 ? 'Uncle' : 'Aunt') } });

  // left, come back, and moved to another school
  const [gone, back, moved] = [made[3], made[15], made[20]];
  await students.setStatus(gone.id, { version: gone.version, to: 'left', on: `${year}-07-24`, reason: 'graduated' }, by);
  const away = await students.setStatus(back.id, { version: back.version, to: 'left', on: `${year}-03-02`, reason: 'suspended' }, by);
  await students.setStatus(back.id, { version: away.version, to: 'back', on: `${year}-04-27`, reason: 'The suspension ended' }, by);
  const other = o.schools.find((s) => s.level === moved.level && s.id !== moved.schoolId);
  await students.update(moved.id, { ...moved.sent, schoolId: other.id, version: moved.version }, by);

  // a file, then those that stand as the old records will arrive
  const file = async (rows) => ({ originalname: 'new-students.xlsx', buffer: Buffer.from(await excel.buildListWorkbook('Students', ['Reg_Number', 'Surname', 'FirstName', 'Sex', 'Age', 'ParentalStatus', 'SchoolCode', 'CommencementDate', 'Class'].map((header) => ({ key: header, header })), rows)) });
  const row = (reg, Surname, FirstName, Sex, Age, ParentalStatus, SchoolCode, Class) => ({ Reg_Number: reg, Surname, FirstName, Sex, Age, ParentalStatus, SchoolCode, CommencementDate: `01/09/${year}`, Class });
  const { saved } = await upload.save(await file([
    row('SWS-2001', 'Bello', 'Amaka', 'F', 7, 'CIVILIAN', 'P05', 'Primary 2'), row('SWS-2002', 'Coker', 'Femi', 'M', 12, 'RATING', 'S07', 'JSS 2'), row('SWS-2003', 'Essien', 'Nneka', 'F', 9, 'Ratings', 'P06', 'Primary 4'),
    ...[0, 1, 2, 3, 4, 5].map((i) => row(`SWS-${900 + i}`, [2, 9].includes(i) ? 'Eneh' : members[i + 30].surname, (i % 2 ? BOYS : GIRLS)[i * 2], i % 2 ? 'M' : 'F', 8 + i, 'RATING', i < 3 ? 'P02' : 'S01', i < 3 ? 'Primary 3' : 'JSS 1')),
  ]), by);
  const full = await db.query('SELECT surname, other_names FROM members WHERE id IN (?) ORDER BY number_key', [members.slice(30, 36).map((m) => m.id)]);
  const old = [`${full[0].surname} ${full[0].other_names}`.toUpperCase(), `Mr. ${full[1].surname}`, 'MRS. ENEH B.', 'Alhaji Bature Danbaba', `${full[4].other_names} ${full[4].surname}`, null];
  for (const [i, name] of old.entries()) await db.query('UPDATE school_students SET old_parent_name = ? WHERE reg_key = ?', [name, `SWS-${900 + i}`]);

  await setup.enterAmounts({ kind: 'charge', from: periods.next(clock.today().slice(0, 7).replace('-', '')), primary: '750', secondary: '1500' }, actor);
  console.log(`demo:school: ${made.length + saved} invented students in ${codes.length} schools, fees of two terms of ${o.session}, a termly charge waiting. The next session is ${nextSession(sessionOf(clock.today()))}.`);
}

main()
  .catch((err) => { console.error(`demo:school: ${err.message}${err.fields ? ` ${JSON.stringify(err.fields)}` : ''}`); process.exitCode = 1; })
  .finally(() => db.close());
