#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:school-money: 5,000 students charged in one move, two more moves in which money held of every one of them
 * pays of the charge (the second of them a session's move), and what follows:
 * a school's payment file, claims for 500 and their fees. A move or a posting over 10 seconds fails the run, and so
 * does a page over a second. A database of its own, dropped at the end.
 */
const excel = require('../../src/shared/excel');
const clock = require('../../src/shared/clock');
const h = require('../db/harness').open('smspeed');
const { start, EVERY } = require('../db/api');
const bringIn = require('../../src/modules/school/bring-in');
const documents = require('../../src/modules/documents/documents.service');
const ledger = require('../../src/modules/ledger/ledger.api');

clock.today = () => '2026-12-28';
const { db } = h;
const STUDENTS = 5000;
const CLAIMS = 500;
const MOVE_MS = 10000;
const PAGE_MS = 1000;
const S = '/api/school';

async function main() {
  let app;
  let slow = 0;
  const say = (label, ms, limit) => { if (ms > limit) slow += 1; console.log(`${label.padEnd(58)} ${String(Math.round(ms)).padStart(7)} ms${ms > limit ? '   TOO SLOW' : ''}`); };
  const did = (label, r) => { if (r.status > 299 || (r.body.data && r.body.data.ok === false)) throw new Error(`${label}: ${r.status} ${JSON.stringify(r.body).slice(0, 400)}`); return r.body && r.body.data; };
  const timed = async (label, work, limit = MOVE_MS) => { const t = Date.now(); const r = await work(); say(label, Date.now() - t, limit); return did(label, r); };
  try {
    await h.create();
    const w = await h.world({ members: 3000 });
    const insert = async (sql, params) => (await db.query(sql, params)).insertId;
    const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
    const main = (code, name) => insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'gl', ?)", [code, name, line]);
    const [due, claim, other] = [await main('1410', 'Premiums Due'), await main('2310', 'Claim Balances'), await main('2390', 'Other Creditors')];
    const held = await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 1, '2390-0001', 'Held')", [other]);
    await db.query("INSERT IGNORE INTO ref_state (id, name, code) VALUES (1, 'Lagos', 'LA')");
    await db.query('INSERT INTO school_schools (code, name, level, city, state_id) VALUES ?', [Array.from({ length: 17 }, (_, i) => [`X${i}`, `Speed School ${i}`, i < 8 ? 'secondary' : 'primary', 'City', 1])]);
    const schools = await db.query("SELECT id, name, level FROM school_schools WHERE code LIKE 'X%'");
    const classes = await db.query('SELECT id, name, level FROM school_classes ORDER BY id');
    await db.query('INSERT INTO school_students (reg_number, reg_key, surname, first_name, full_name, gender, birth_date, school_id, class_id, boarding, enrolled_on, status, given_status) VALUES ?', [Array.from({ length: STUDENTS }, (_, i) => {
      const s = schools[i % 17];
      const of = classes.filter((c) => c.level === s.level);
      return [`R/${i}`, `R/${i}`, `Family${i % 400}`, `Child${i}`, `Family${i % 400} Child${i}`, i % 2 ? 'male' : 'female', '2014-03-09', s.id, of[Math.floor(i / 17) % of.length].id, 'day', '2025-09-08', 'active', 'Ratings'];
    })]);
    await db.query('INSERT INTO school_fees (session, term, level, parent_status, boarding, amount) VALUES ?', [[['2026/2027', 2], ['2026/2027', 3], ['2027/2028', 1]].flatMap((when) => ['secondary', 'primary'].flatMap((level) => ['Ratings', 'Officers', 'Civilians'].flatMap((p) => ['day', 'boarding'].map((b) => [...when, level, p, b, '50000.00']))))]);
    await db.query('ANALYZE TABLE school_students');
    app = await start(h);
    const [ada, ben] = [await app.person({ username: 'ada', fund: w.funds.a, may: EVERY }), await app.person({ username: 'ben', fund: w.funds.a, may: EVERY })];
    const set = did('accounts', await ada.post(`${S}/accounts`, { fund: w.funds.a, bank: w.acc.bankA, held, premium: w.acc.other, cost: w.acc.stationery, due, claim }));
    did('accounts', await ben.post(`${S}/accounts/${set.id}/approve`));
    const send = (url, buffer, fields) => { const f = new FormData(); Object.entries(fields).forEach(([k, v]) => f.append(k, String(v))); f.append('file', new Blob([buffer]), 'file.xlsx'); return ada.call('POST', url, f); };
    const book = (columns, rows) => excel.buildListWorkbook('Sheet1', columns.map((header) => ({ key: header, header, text: true })), rows).then(Buffer.from);
    const move = async (label, body) => {
      const { id } = await timed(`${label}: entered`, () => ada.post(`${S}/terms`, body));
      const p = (await timed(`${label}: what it will do`, () => ben.get(`${S}/terms`))).waiting;
      await timed(`${label}: approved and posted, ${p.charged} charged`, () => ben.post(`${S}/terms/${id}/approve`, { version: p.version, seen: p.seen }));
      if (p.charged < 3500) throw new Error(`only ${p.charged} were charged`);
      return p;
    };
    const approve = async (label, path, id) => { const p = did(label, await ben.get(`${S}/${path}/${id}`)); await timed(label, () => ben.post(`${S}/${path}/${id}/approve`, { version: p.version, seen: p.seen })); };

    await move('Initiate Term', { starts: '2026-12-01', session: '2026/2027', term: 2 });
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM school_charges');
    if (n !== STUDENTS) throw new Error(`${n} charges`);

    const first = schools[0];
    const mine = await db.query('SELECT reg_number AS reg FROM school_students WHERE school_id = ?', [first.id]);
    const file = await book(['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'], mine.map((s) => ({ REG_NUMBER: s.reg, SCHOOLNAME: first.name, AMOUNT: '1000.00' })));
    const up = await timed(`A payment file of ${mine.length}: checked and saved`, () => send(`${S}/payments/uploads`, file, { schoolId: first.id }));
    const u = did('upload', await ada.get(`${S}/payments/uploads/${up.id}`));
    did('sent', await ada.post(`${S}/payments/uploads/${up.id}/send`, { version: u.version }));
    await approve('Payment Update, posted', 'payments/uploads', up.id);
    await timed('A school of defaulters recorded', () => ada.post(`${S}/payments/defaulters`, { schoolId: schools[1].id, reason: 'Nothing came' }));

    const onClaim = await db.query('SELECT s.reg_number AS reg, c.name AS cls, h.name AS school FROM school_students s JOIN school_classes c ON c.id = s.class_id JOIN school_schools h ON h.id = s.school_id ORDER BY s.id DESC LIMIT ?', [CLAIMS]);
    const claims = await book(['Reg_Number', 'Class', 'School', 'session', 'term'], onClaim.map((s) => ({ Reg_Number: s.reg, Class: s.cls, School: s.school, session: '2026/2027', term: '2' })));
    await timed(`Claim Upload of ${CLAIMS}`, () => send(`${S}/claims/upload`, claims, { basis: 'died' }));
    // each is approved on its own: ten are timed, the rest approved behind
    const waits = await db.query("SELECT id FROM school_claims WHERE status = 'waiting' ORDER BY id");
    const t = Date.now();
    for (const c of waits.slice(0, 10)) { const p = did('claim', await ben.get(`${S}/claims/${c.id}`)); did('claim', await ben.post(`${S}/claims/${c.id}/approve`, { version: p.version, seen: p.seen })); }
    say('One claim opened and granted', (Date.now() - t) / 10, PAGE_MS);
    for (const c of waits.slice(10, 300)) { const p = did('claim', await ben.get(`${S}/claims/${c.id}`)); did('claim', await ben.post(`${S}/claims/${c.id}/approve`, { version: p.version, seen: p.seen })); }
    const [busy] = await db.query("SELECT school_id AS id, COUNT(*) AS n FROM school_claims WHERE status = 'granted' GROUP BY school_id ORDER BY n DESC LIMIT 1");
    const p = did('preview', await ada.get(`${S}/deductions/preview?schoolId=${busy.id}`));
    const d = await timed(`Claim School Reimbursement, ${busy.n} students`, () => ada.post(`${S}/deductions`, { schoolId: busy.id, voucher: p.voucher, total: p.totals.toPay }));
    await approve('It is posted', 'deductions', d.id);

    console.log('');
    for (const [label, url] of [
      ['Overview', '/overview'], ['Terms', '/terms'], ['Payment Schedule', '/payments/schedule'], ['Payment Schedule, last page', '/payments/schedule?page=200'], ['Payment Schedule, a search', '/payments/schedule?q=family7'], ['Each School', '/payments/standing'], ['Uploads', '/payments/uploads'],
      ['One upload', `/payments/uploads/${up.id}`], ['Its rows', `/payments/uploads/${up.id}/lines?tab=agree`], ['Discrepancies', '/payments/differences'], ['Defaulters', '/payments/defaulters'], ['Claims', '/claims'], ['Claims, a search', '/claims?q=family7'], ['Fees Paid', '/deductions'], ['The check beside the ledger', '/check'],
      ['The dashboard', null],
    ]) {
      let worst = 0;
      for (let i = 0; i < 5; i += 1) { const at = Date.now(); did(label, await ada.get(url ? S + url : '/api/dashboard')); worst = Math.max(worst, Date.now() - at); }
      say(label, worst, PAGE_MS);
    }
    for (const [label, url] of [['The whole schedule on paper', '/payments/schedule/print'], ['The whole schedule in Excel', '/payments/schedule/export']]) await timed(label, () => ada.get(S + url), 60000);

    // the last term of the session and then the move of every class, whose last ones leave
    console.log('');
    for (const c of waits.slice(300)) did('reject', await ben.post(`${S}/claims/${c.id}/reject`, { version: 1, reason: 'Speed' }));
    // a move waits until each charge is paid or recorded: a school with nothing left to record answers so, and is passed
    const everySchool = async () => { for (const s of schools) await ada.post(`${S}/payments/defaulters`, { schoolId: s.id, reason: 'Nothing came' }); };
    await everySchool();
    // money held of every student: half of them less than a charge, half more than one, so that it is used over both moves
    const all = await db.query('SELECT id FROM school_students ORDER BY id');
    await ledger.transaction((tx) => bringIn.held(tx, w.people.enter, { rows: all.map((s, i) => ({ studentId: s.id, amount: i % 2 ? '250.25' : '1600.75', reason: 'In the old records' })) }));
    const total = ((BigInt(STUDENTS) / 2n) * 185100n).toString().replace(/(\d\d)$/, '.$1');
    await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'opening', date: '2026-12-01', reference: 'OPEN', narration: 'Opening balances', sourceKey: 'speed:opening', enteredBy: w.people.enter.userId, lines: [{ accountId: w.acc.surplus, debit: total, credit: '0.00' }, { accountId: held, debit: '0.00', credit: total }] }));
    const again = await move('Initiate Term again, with money held of all', { starts: '2026-12-10' });
    if (again.held.students !== again.charged) throw new Error(`money held of ${again.held.students} was used`);
    for (const [label, url] of [['Terms', '/terms'], ['Payment Schedule', '/payments/schedule'], ['The check beside the ledger', '/check']]) await timed(label, () => ada.get(S + url), PAGE_MS);
    await everySchool();
    const last = await move('New Session Processing, with what is left', { starts: '2026-12-20' });
    if (last.held.students < 1000) throw new Error(`money held of ${last.held.students} was used`);
    const c = did('check', await ada.get(`${S}/check`));
    if (!c.agrees) throw new Error(JSON.stringify(c.differences.slice(0, 3)));
    console.log(slow ? `\n${slow} too slow` : '\nEvery move is within 10 seconds, every page within one, and the school agrees with the ledger.');
    process.exitCode = slow ? 1 : 0;
  } finally {
    await require('../../src/shared/printouts').close(); // eslint-disable-line global-require
    if (app) await app.stop();
    await h.drop();
  }
}

main().catch((err) => { console.error(String(err.stack).slice(0, 1500)); process.exitCode = 1; });
