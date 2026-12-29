#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:school: the School's pages with 5,000 students, half of them with only an old parent's name, beside
 * 30,000 members. A page over a second fails the run, and so does a printout or a workbook of the whole roll, or an
 * upload of 5,000 rows, over a minute. A database of its own, dropped at the end.
 */
const excel = require('../../src/shared/excel');
const h = require('../db/harness').open('sspeed');
const { start, EVERY } = require('../db/api');

const { db } = h;
const STUDENTS = 5000;
const MEMBERS = 30000;
const PAGE_MS = 1000;
const LONG_MS = 60000;
const TIMES = 5;
const SURNAMES = Array.from({ length: 400 }, (_, i) => `Family${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`);

async function main() {
  let app;
  let slow = 0;
  const say = (label, ms, limit) => { if (ms > limit) slow += 1; console.log(`${label.padEnd(58)} ${String(Math.round(ms)).padStart(7)} ms${ms > limit ? '   TOO SLOW' : ''}`); };
  try {
    await h.create();
    const w = await h.world({ members: 0 });
    const day = (i, from) => `${from + (i % 9)}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
    for (let at = 0; at < MEMBERS; at += 5000) {
      await db.query('INSERT INTO members (service_number, number_key, surname, other_names, full_name, status, class_code) VALUES ?', [Array.from({ length: 5000 }, (_, n) => {
        const i = at + n;
        const surname = SURNAMES[i % 400];
        return [`SP/${10000 + i}`, `SP${10000 + i}`, surname, `Given${i % 97} B.`, `${surname} Given${i % 97} B.`, 'active', String(1 + (i % 6))];
      })]);
    }
    if (!(await db.query('SELECT COUNT(*) AS n FROM school_schools'))[0].n) {
      const state = (await db.query("INSERT INTO ref_state (name, code) VALUES ('Lagos', 'LA')")).insertId;
      await db.query('INSERT INTO school_schools (code, name, level, city, state_id) VALUES ?', [Array.from({ length: 17 }, (_, i) => [`X${i}`, `School ${i}`, i < 8 ? 'secondary' : 'primary', 'City', state])]);
    }
    const schools = await db.query('SELECT id, name, level FROM school_schools');
    const classes = await db.query('SELECT id, name, level FROM school_classes');
    const members = await db.query('SELECT id, surname FROM members ORDER BY id LIMIT 2500');
    app = await start(h);
    const who = await app.person({ username: 'speed', may: EVERY });

    // the upload brings all of them, then half are linked and the others get an old name
    const HEAD = ['Reg_Number', 'Surname', 'FirstName', 'Sex', 'DateOfBirth', 'ParentalStatus', 'SchoolCode', 'CommencementDate', 'Class'];
    const file = Buffer.from(await excel.buildListWorkbook('Students', HEAD.map((header) => ({ key: header, header, text: true })), Array.from({ length: STUDENTS }, (_, i) => {
      const s = schools[i % schools.length];
      const cls = classes.filter((c) => c.level === s.level);
      return { Reg_Number: `R/${i}`, Surname: SURNAMES[i % 400], FirstName: `Child${i}`, Sex: i % 2 ? 'M' : 'F', DateOfBirth: day(i, 2010).split('-').reverse().join('/'), ParentalStatus: 'RATING', SchoolCode: s.name, CommencementDate: '08/09/2025', Class: cls[i % cls.length].name };
    })));
    for (const [label, url, want] of [[`Checking a file of ${STUDENTS} students`, '/api/school/upload/check', 200], ['Saving it', '/api/school/upload', 201]]) {
      const t = Date.now();
      const r = await who.file(url, file, 'students.xlsx');
      say(label, Date.now() - t, LONG_MS);
      if (r.status !== want || !r.body.data.ok) throw new Error(`${label}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    }
    await db.query(`UPDATE school_students s JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS n FROM members) m ON m.n = s.id SET s.member_id = m.id, s.given_status = NULL WHERE s.id <= ${members.length}`);
    await db.query("UPDATE school_students SET old_parent_name = CONCAT('MR. ', UPPER(surname), ' GIVEN', id % 97) WHERE member_id IS NULL");
    await db.query('ANALYZE TABLE members, school_students, school_people, school_student_events');
    const [{ waits }] = await db.query('SELECT COUNT(*) AS waits FROM school_students WHERE member_id IS NULL');
    if (waits !== STUDENTS - members.length) throw new Error(`${waits} students wait for a parent`);
    const [{ id: unlinked }] = await db.query('SELECT MAX(id) AS id FROM school_students');
    const S = '/api/school';
    const pages = [
      ['Overview', '/overview'], ['What the forms choose from', '/options'], ['Existing Students, first page', '/students?tab=current'], ['Existing Students, last page', '/students?tab=current&page=200'], ['Existing Students, one school', `/students?tab=current&schoolId=${schools[0].id}`],
      ['Existing Students, by number', '/students?tab=current&q=R/4999'], ['Existing Students, by a name', '/students?tab=current&q=familyab'], ['Existing Students, nobody found', '/students?tab=current&q=zzzz'], ['Former Students', '/students?tab=former'],
      ['To Link, first page', '/students?tab=link'], ['To Link, last page', '/students?tab=link&page=100'], ['Who Is the Parent?', `/students/${unlinked}/proposals`], ['One student', `/students/${unlinked}`],
      ['Parents, first page', '/parents'], ['Parents, last page', '/parents?page=100'], ['Parents, a search', '/parents?q=familyab'], ['Guardians', '/guardians'], ['The member picker', '/members?q=family'], ['A member’s children', `/members/${members[0].id}/children`],
      ['Schools', '/schools'], ['Classes', '/classes'], ['School fees', '/fees'], ['Amounts', '/amounts'], ['Nominal Roll', '/reports/roll'], ['Nominal Roll, by age', '/reports/roll?sort=age&page=100'], ['Nominal Roll, a parent’s name', '/reports/roll?q=given5'], ['School Summary', '/reports/summary'],
    ];
    console.log(`\npage, the slowest of ${TIMES}`);
    for (const [label, url] of pages) {
      let worst = 0;
      for (let i = 0; i < TIMES; i += 1) {
        const t = process.hrtime.bigint();
        const r = await who.get(S + url);
        worst = Math.max(worst, Number((process.hrtime.bigint() - t) / 1000000n));
        if (r.status !== 200) throw new Error(`${label}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
      }
      say(label, worst, PAGE_MS);
    }
    console.log('');
    for (const [label, url] of [['The whole roll on paper', '/reports/roll/print'], ['The whole roll in Excel', '/reports/roll/export']]) {
      const t = Date.now();
      const r = await who.get(S + url);
      say(label, Date.now() - t, LONG_MS);
      if (r.status !== 200) throw new Error(`${label}: ${r.status}`);
    }
    console.log(slow ? `\n${slow} too slow` : '\nEvery page is within a second.');
    process.exitCode = slow ? 1 : 0;
  } finally {
    await require('../../src/shared/printouts').close(); // eslint-disable-line global-require
    if (app) await app.stop();
    await h.drop();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
