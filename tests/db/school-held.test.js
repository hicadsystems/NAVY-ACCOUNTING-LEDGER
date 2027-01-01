'use strict';

/*
 * Money held pays the student's next charge (the owner, 01/01/2027), over the real routes, with the figures worked by hand.
 *
 *   Ojo, secondary: A1 to A7 (JSS 1), A8 (SS 3, the last class)     Kuje, primary: K1 (Primary 1)
 *
 *   Second Term 2026/2027 at 1,000 and 500     Ojo 8 x 1,000 = 8,000   Kuje 500
 *   Ojo's file          paid       to charge  held         Ojo's second file, once another account holds the money
 *     A1 over           1,300.00   1,000.00     300.00       A4 short again   100.00   held 100.00, on the second account
 *     A2 short            400.50       0.00     400.50     Kuje's file
 *     A3 over           3,000.00   1,000.00   2,000.00       K1 over          500.01   held 0.01, on the second account
 *     A4 short            250.25       0.00     250.25
 *     A55 matched to A5 1,500.00   1,000.00     500.00
 *     A6 over           1,200.00   1,000.00     200.00
 *     A7 short            150.00       0.00     150.00
 *     A8 over           2,300.00   1,000.00   1,300.00
 *     X9 of nobody        700.00       0.00     700.00
 *                      10,800.75   5,000.00   5,800.75     held in all 5,800.75 + 100.00 + 0.01 = 5,900.76
 *   A6 leaves and A7 is on claim before the next term.
 *
 *   Third Term at 1,200 and 600: Ojo A1 to A5 and A8 = 7,200, Kuje 600                7,800.00
 *     uses 300 + 400.50 + 1,200 + (250.25 + 100) + 500 + 1,200 = 3,950.75, and 0.01   3,950.76 of 7 students
 *     to pay A1 900, A2 799.50, A3 nothing, A4 849.75, A5 700, A8 nothing = 3,249.25, and K1 599.99   3,849.24
 *     still held A3 800, A6 200, A7 150, A8 100, X9 700                               1,950.00
 *   First Term 2027/2028: A8 leaves with the last class. A1 to A5 = 6,000, K1 600     6,600.00
 *     uses A3's other 800     still held A6 200, A7 150, A8 100, X9 700 = 1,150.00
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('schheld');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const excel = require('../../src/shared/excel');
const ledger = require('../../src/modules/ledger/ledger.api');
const { check } = require('../../src/modules/school/check.service');
const bringIn = require('../../src/modules/school/bring-in');

let today = '2026-12-28';
clock.today = () => today;

const { db } = h;
const S = '/api/school';
const PAY = ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'];
const id = {};
const up = {};
const term = {};
let w; let acc; let app; let ada; let ben; let cal; let ojo; let kuje;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, says) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); if (says) assert.match(r.body.error.message, says); };
const insert = async (sql, params) => (await db.query(sql, params)).insertId;
const bal = (accountId) => ledger.balance({ fundId: w.funds.b, accountId });
const due = async (schoolId) => bal((await db.query('SELECT account_id AS id FROM school_accounts WHERE school_id = ?', [schoolId]))[0].id);
const book = async (rows) => { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Sheet1'); [PAY, ...rows].forEach((r) => ws.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); };
async function take(schoolId, rows) {
  const f = new FormData();
  f.append('schoolId', String(schoolId));
  f.append('file', new Blob([await book(rows.map(([reg, amount]) => [reg, schoolId === ojo ? 'Test Ojo' : 'Test Kuje', amount]))]), 'file.xlsx');
  const r = ok(await ada.call('POST', `${S}/payments/uploads`, f), 201);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.id;
}
const upload = async (of, who = ben) => ok(await who.get(`${S}/payments/uploads/${of}`));
const linesOf = async (of) => ok(await ada.get(`${S}/payments/uploads/${of}/lines`));
const settle = async (of, reg, body) => ok(await ada.post(`${S}/payments/uploads/${of}/lines/${(await linesOf(of)).find((l) => l.regNumber === reg).id}`, { version: (await upload(of)).version, reason: 'As the school said', ...body }));
async function post(of) {
  ok(await ada.post(`${S}/payments/uploads/${of}/send`, { version: (await upload(of)).version }));
  const u = await upload(of);
  return ok(await ben.post(`${S}/payments/uploads/${of}/approve`, { version: u.version, seen: u.seen }));
}
const terms = async () => ok(await ben.get(`${S}/terms`));
const enter = async (starts, more = {}) => ok(await ada.post(`${S}/terms`, { starts, ...more }), 201).id;
const waiting = async () => (await terms()).waiting;
async function begin(starts, more) { const t = await enter(starts, more); const p = await waiting(); ok(await ben.post(`${S}/terms/${t}/approve`, { version: p.version, seen: p.seen })); return t; }
const ask = async (path, of, version) => ada.post(`${S}/${path}/${of}/reversal`, { version, reason: 'Entered wrongly' });
async function reverseTerm(of) {
  ok(await ask('terms', of, (await terms()).history.find((t) => t.id === of).version));
  const t = await terms();
  return ok(await ben.post(`${S}/terms/${of}/reversal/approve`, { version: t.history.find((x) => x.id === of).version, seen: t.open }));
}
async function reverseUpload(of) {
  ok(await ask('payments/uploads', of, (await upload(of)).version));
  const u = await upload(of);
  return ok(await ben.post(`${S}/payments/uploads/${of}/reversal/approve`, { version: u.version, seen: u.seen }));
}
const money = async (reg) => ok(await ada.get(`${S}/reports/students/${id[reg]}`));
const heldNow = async () => Object.fromEntries((await Promise.all(Object.keys(id).map(async (reg) => [reg, (await money(reg)).totals.heldLeft]))).filter(([, left]) => left !== '0.00'));
async function openMonth(period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [w.funds.b]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open')", [w.funds.b, w.funds.b, period]);
  today = `${period.slice(0, 4)}-${period.slice(4)}-28`;
}
/** Everything agrees, and what is held is `held`: { total, students, nobody } and the two accounts. */
async function sound(held) {
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.equal((await ledger.trialAgrees(w.funds.b, '209912')).agrees, true);
  const c = await check();
  assert.deepEqual([c.differences.map((d) => d.says), c.totals.held], [[], held]);
}
async function accountsAre(held) {
  const set = ok(await ada.post(`${S}/accounts`, { fund: w.funds.b, bank: w.acc.bankB, held, premium: acc.premium, cost: acc.cost, due: acc.due, claim: acc.claim }), 201).id;
  ok(await ben.post(`${S}/accounts/${set}/approve`));
}

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_state (id, name, code) VALUES (1, 'Lagos', 'LA')");
  const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
  const main = (code, name) => insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'gl', ?)", [code, name, line]);
  acc = { due: await main('1410', 'Premiums Due'), claim: await main('2310', 'Claim Balances'), other: await main('2390', 'Other Creditors') };
  const account = (mainId, serial, code, name) => insert('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mainId, serial, code, name]);
  acc.held = await account(acc.other, 1, '2390-0001', 'School Money Held');
  acc.second = await account(acc.other, 2, '2390-0002', 'School Money Held, Second');
  acc.premium = await account(w.mains.income, 5, '4010-0005', 'School Premiums');
  acc.cost = await account(w.mains.expense, 5, '5010-0005', 'School Claims');
  app = await start(h);
  [ada, ben, cal] = [await app.person({ username: 'ada', fund: w.funds.a, may: EVERY }), await app.person({ username: 'ben', fund: w.funds.a, may: EVERY }), await app.person({ username: 'cal', fund: w.funds.a, may: EVERY })];
  const school = async (code, name, level) => ok(await ada.post(`${S}/schools`, { code, name, level, address: '1 Demo Road', city: 'Ojo', stateId: 1, strength: '100' }), 201).id;
  [ojo, kuje] = [await school('S01', 'Test Ojo', 'secondary'), await school('P01', 'Test Kuje', 'primary')];
  const cls = Object.fromEntries(ok(await ada.get(`${S}/classes`)).map((c) => [c.name, c.id]));
  for (const [reg, schoolId, at] of [...['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'].map((r) => [r, ojo, 'JSS 1']), ['A8', ojo, 'SS 3'], ['K1', kuje, 'Primary 1']]) {
    id[reg] = ok(await ada.post(`${S}/students`, { regNumber: reg, surname: `Name${reg}`, firstName: 'Test', middleName: '', gender: 'female', birthDate: '2014-03-09', phone: '', email: '', schoolId, classId: cls[at], classCategory: '', boarding: 'day', enrolledOn: '2025-09-08', parent: { kind: 'none', givenStatus: 'Ratings' } }), 201).id;
  }
  for (const [session, t] of [['2026/2027', 2], ['2026/2027', 3], ['2027/2028', 1]]) for (const level of ['secondary', 'primary']) for (const p of ['Ratings', 'Officers', 'Civilians']) for (const b of ['day', 'boarding']) await insert('INSERT INTO school_fees (session, term, level, parent_status, boarding, amount) VALUES (?, ?, ?, ?, ?, 1000)', [session, t, level, p, b]);
  await accountsAre(acc.held);
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

const FIRST = [['A1', '1300'], ['A2', '400.50'], ['A3', '3000'], ['A4', '250.25'], ['A55', '1500'], ['A6', '1200'], ['A7', '150'], ['A8', '2300'], ['X9', '700']];
test('held in one term: over, short, a matched row and one of nobody, from two files and on two accounts', async () => {
  term.first = await enter('2026-12-01', { session: '2026/2027', term: 2 });
  const p = await waiting();
  assert.deepEqual([p.charged, p.total, p.held, p.toPay], [9, '8500.00', { students: 0, total: '0.00' }, '8500.00']);
  ok(await ben.post(`${S}/terms/${term.first}/approve`, { version: p.version, seen: p.seen }));
  up.first = await take(ojo, FIRST);
  for (const reg of ['A2', 'A4', 'A7']) await settle(up.first, reg, { action: 'defaulter' });
  await settle(up.first, 'A55', { action: 'match', studentId: id.A5 });
  for (const reg of ['A1', 'A3', 'A55', 'A6', 'A8', 'X9']) await settle(up.first, reg, { action: 'hold' });
  await post(up.first);
  assert.deepEqual([await bal(acc.held), await due(ojo)], ['-5800.75', '3000.00']);
  // another account holds the money from now on: what is held already stays where it was posted, and that account stays in use
  await accountsAre(acc.second);
  assert.equal((await ada.del(`/api/chart/accounts/${acc.held}`)).status, 409);
  up.second = await take(ojo, [['A4', '100']]);
  await settle(up.second, 'A4', { action: 'defaulter' });
  await post(up.second);
  up.kuje = await take(kuje, [['K1', '500.01']]);
  await settle(up.kuje, 'K1', { action: 'hold' });
  await post(up.kuje);
  assert.deepEqual([await bal(acc.held), await bal(acc.second), await bal(w.acc.bankB), await due(ojo), await due(kuje)], ['-5800.75', '-100.01', '11400.76', '3000.00', '0.00']);
  assert.deepEqual(await heldNow(), { A1: '300.00', A2: '400.50', A3: '2000.00', A4: '350.25', A5: '500.00', A6: '200.00', A7: '150.00', A8: '1300.00', K1: '0.01' });
  await sound({ total: '5900.76', students: '5200.76', nobody: '700.00' });
});

test('the page before the approval says how many and how much; a change meanwhile refuses it', async () => {
  const s = ok(await ada.get(`${S}/students/${id.A6}`));
  ok(await ada.post(`${S}/students/${id.A6}/status`, { version: s.version, to: 'left', on: today, reason: 'suspended' }));
  const c = ok(await ada.post(`${S}/claims`, { studentId: id.A7, basis: 'died' }), 201).id;
  const claim = ok(await ben.get(`${S}/claims/${c}`));
  ok(await ben.post(`${S}/claims/${c}/approve`, { version: claim.version, seen: claim.seen }));
  const { id: amounts } = ok(await ada.post(`${S}/amounts`, { kind: 'charge', from: '202701', primary: '600', secondary: '1200' }), 201);
  ok(await ben.post(`${S}/amounts/${amounts}/approve`));
  await openMonth('202701');

  const look = ok(await ada.get(`${S}/terms/preview?starts=2027-01-10`));
  term.second = await enter('2027-01-10');
  const p = await waiting();
  for (const x of [look, p]) assert.deepEqual([x.charged, x.total, x.held, x.toPay], [7, '7800.00', { students: 7, total: '3950.76' }, '3849.24']);
  assert.deepEqual(p.schools.map((x) => [x.name, x.total, x.fromHeld, x.toPay]).sort(), [['Test Kuje', '600.00', '0.01', '599.99'], ['Test Ojo', '7200.00', '3950.75', '3249.25']]);
  const lines = p.lines.map((l) => [l.name, l.debit, l.credit]).sort();
  assert.deepEqual(lines, [
    ['Premiums Due: Test Kuje', '600.00', '0.00'], ['Premiums Due: Test Kuje', '0.00', '0.01'], ['Premiums Due: Test Ojo', '7200.00', '0.00'], ['Premiums Due: Test Ojo', '0.00', '3950.75'],
    ['School Money Held', '3850.75', '0.00'], ['School Money Held, Second', '100.01', '0.00'], ['School Premiums', '0.00', '7800.00'],
  ].sort());

  // the second file is reversed after the page was shown: A4 has 250.25 then, not 350.25
  await reverseUpload(up.second);
  const now = await waiting();
  assert.deepEqual([now.held, now.toPay], [{ students: 7, total: '3850.76' }, '3949.24']);
  no(await ben.post(`${S}/terms/${term.second}/approve`, { version: p.version, seen: p.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  assert.equal(await bal(acc.held), '-5800.75');
  await sound({ total: '5800.76', students: '5100.76', nobody: '700.00' });
  // and taken in again: what is used is what is there when it is approved
  ok(await ben.post(`${S}/terms/${term.second}/reject`, { version: now.version, reason: 'The file first' }));
  up.second = await take(ojo, [['A4', '100']]);
  await settle(up.second, 'A4', { action: 'defaulter' });
  await post(up.second);
});

/** The Third Term as it must stand, whenever it does. */
async function third() {
  assert.deepEqual([await bal(acc.held), await bal(acc.second), await bal(w.acc.bankB), await due(ojo), await due(kuje), await bal(acc.premium)], ['-1950.00', '0.00', '11400.76', '6249.25', '599.99', '-16300.00']);
  assert.deepEqual(await heldNow(), { A3: '800.00', A6: '200.00', A7: '150.00', A8: '100.00' });
  await sound({ total: '1950.00', students: '1250.00', nobody: '700.00' });
}
test('it pays the new charge in the term’s own document, once, though two people approve it at once', async () => {
  term.second = await enter('2027-01-10');
  const p = await waiting();
  const both = await Promise.all([ben, cal, ben].map((x) => x.post(`${S}/terms/${term.second}/approve`, { version: p.version, seen: p.seen })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409]);
  await third();
  const [d] = await db.query('SELECT d.total_debit, t.held_students, t.held_total, t.charged_total FROM school_terms t JOIN documents d ON d.id = t.document_id WHERE t.id = ?', [term.second]);
  assert.deepEqual([d.total_debit, d.held_students, d.held_total, d.charged_total], ['11750.76', 7, '3950.76', '7800.00']);
  const uses = await db.query('SELECT s.reg_number AS reg, l.upload_id AS up, x.account_id AS acc, x.amount FROM school_held_uses x JOIN school_charges c ON c.id = x.charge_id JOIN school_students s ON s.id = c.student_id JOIN school_upload_lines l ON l.id = x.line_id WHERE x.is_live = 1 ORDER BY s.reg_number, x.id');
  assert.deepEqual(uses.map((u) => [u.reg, u.up, u.acc, u.amount]), [
    ['A1', up.first, acc.held, '300.00'], ['A2', up.first, acc.held, '400.50'], ['A3', up.first, acc.held, '1200.00'], ['A4', up.first, acc.held, '250.25'], ['A4', up.second, acc.second, '100.00'],
    ['A5', up.first, acc.held, '500.00'], ['A8', up.first, acc.held, '1200.00'], ['K1', up.kuje, acc.second, '0.01'],
  ]);
});

test('the term reversed puts it back to the kobo, for the same students, and approved again uses it again', async () => {
  assert.equal((await terms()).can.reverse, true, 'this use is not something done in the term');
  const u = await upload(up.first);
  no(await ask('payments/uploads', up.first, u.version), 409, 'NOT_THE_LAST', /Money it held paid ₦3,850\.75 of the charge of Third Term 2026\/2027\. Reverse that term first\./);
  await reverseTerm(term.second);
  assert.deepEqual([await bal(acc.held), await bal(acc.second), await due(ojo), await due(kuje)], ['-5800.75', '-100.01', '3000.00', '0.00']);
  assert.deepEqual(await heldNow(), { A1: '300.00', A2: '400.50', A3: '2000.00', A4: '350.25', A5: '500.00', A6: '200.00', A7: '150.00', A8: '1300.00', K1: '0.01' });
  await sound({ total: '5900.76', students: '5200.76', nobody: '700.00' });
  // no longer used, the file may be reversed
  await reverseUpload(up.second);
  await sound({ total: '5800.76', students: '5100.76', nobody: '700.00' });
  up.second = await take(ojo, [['A4', '100']]);
  await settle(up.second, 'A4', { action: 'defaulter' });
  await post(up.second);
  term.second = await begin('2027-01-10');
  await third();
});

test('a reversal that waits stops the term, so the same money is never both given back and used', async () => {
  await reverseTerm(term.second);
  ok(await ask('payments/uploads', up.second, (await upload(up.second)).version));
  no(await ada.post(`${S}/terms`, { starts: '2027-01-10' }), 409, 'CHECKS_FAIL', /1 upload is still being settled or waiting for approval/);
  ok(await ben.post(`${S}/payments/uploads/${up.second}/reversal/reject`, { version: (await upload(up.second)).version, reason: 'It is right' }));
  term.second = await begin('2027-01-10');
  await third();
});

test('the schedule asks for what is left, on the page, on paper and in Excel; who has nothing to pay is not on it', async () => {
  const s = (await ada.get(`${S}/payments/schedule?schoolId=${ojo}`)).body;
  assert.deepEqual(s.data.map((c) => [c.regNumber, c.amount, c.fromHeld, c.toPay]), [['A1', '1200.00', '300.00', '900.00'], ['A2', '1200.00', '400.50', '799.50'], ['A4', '1200.00', '350.25', '849.75'], ['A5', '1200.00', '500.00', '700.00']]);
  assert.deepEqual([s.meta.charged, s.meta.from_held, s.meta.total_amount, s.meta.whole], ['4800.00', '1550.75', '3249.25', { n: 2, amount: '2400.00' }]);
  const file = (await ada.get(`${S}/payments/schedule/export?schoolId=${ojo}`)).body;
  const read = await excel.readUpload(file, PAY.map((header) => ({ key: header, header, required: true })));
  assert.deepEqual(read.rows.filter((r) => /^A\d/.test(r.data.REG_NUMBER)).map((r) => [r.data.REG_NUMBER, Number.parseInt(String(r.data.AMOUNT).replace('.', '').padEnd(3, '0'), 10) > 0]), [['A1', true], ['A2', true], ['A4', true], ['A5', true]]);
  const row = (await sheetOf(file)).find((r) => r.includes('A2'));
  assert.ok(row.includes(799.5) && row.includes(1200) && row.includes(400.5), JSON.stringify(row));
  assert.ok((await sheetOf(file)).some((r) => r.join(' ').includes('2 students whose whole charge, ₦2,400.00, money held paid')));
  for (const url of [`payments/schedule/print?schoolId=${ojo}`, `payments/differences/print?upload=${up.first}`, `reports/students/${id.A3}/print`]) assert.equal((await ada.get(`${S}/${url}`)).type, 'application/pdf', url);
});
async function sheetOf(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const rows = [];
  wb.worksheets[0].eachRow((r) => rows.push((r.values || []).filter((v) => v !== undefined && v !== null)));
  return rows;
}

test('what was held shows what was used and what is left: the file, its rows, the report and the student', async () => {
  const u = await upload(up.first);
  assert.deepEqual([u.held, u.used, u.left], ['5800.75', '3850.75', '1950.00']);
  const all = Object.fromEntries((await linesOf(up.first)).map((l) => [l.regNumber, [l.held, l.used, l.left]]));
  assert.deepEqual([all.A3, all.A55, all.A6, all.X9], [['2000.00', '1200.00', '800.00'], ['500.00', '500.00', '0.00'], ['200.00', '0.00', '200.00'], ['700.00', '0.00', '700.00']]);
  const sheet = await sheetOf((await ada.get(`${S}/payments/differences/export?upload=${up.first}`)).body);
  assert.ok(sheet.some((r) => r.includes('HELD') && r.includes('USED') && r.includes('LEFT')));
  assert.ok(sheet.some((r) => r.includes('Total') && r.includes(5800.75) && r.includes(3850.75) && r.includes(1950)), JSON.stringify(sheet));
  const four = await money('A4');
  assert.deepEqual(four.held.map((k) => [k.from, k.why, k.amount, k.used, k.left, k.uses]), [
    [(await upload(up.first)).number, 'Less than the charge came', '250.25', '250.25', '0.00', [{ termLabel: 'Third Term 2026/2027', amount: '250.25' }]],
    [(await upload(up.second)).number, 'Less than the charge came', '100.00', '100.00', '0.00', [{ termLabel: 'Third Term 2026/2027', amount: '100.00' }]],
  ]);
  // the old charge is owed in full still: what came short went to the new one
  assert.deepEqual(four.charges.map((c) => [c.termLabel, c.amount, c.fromHeld, c.paid, c.owed]), [['Second Term 2026/2027', '1000.00', '0.00', '0.00', '1000.00'], ['Third Term 2026/2027', '1200.00', '350.25', '350.25', '849.75']]);
});

test('a file is set against what is left, whoever has nothing to pay is not missing from it, and a later payment is no more', async () => {
  up.third = await take(ojo, [['A1', '900'], ['A2', '1200'], ['A4', '849.75']]);
  assert.deepEqual((await linesOf(up.third)).map((l) => [l.regNumber, l.state, l.expected]), [['A2', 'over', '799.50'], ['A5', 'missing', '700.00']]);
  await settle(up.third, 'A2', { action: 'correct', amount: '799.50' });
  await settle(up.third, 'A5', { action: 'defaulter' });
  await post(up.third);
  assert.equal(await due(ojo), '3700.00'); // 3,000 of the second term and A5's 700
  const d = (await ada.get(`${S}/payments/defaulters`)).body.data.find((x) => x.regNumber === 'A5');
  assert.equal(d.owed, '700.00');
  const pay = (amount) => ada.post(`${S}/payments/defaulters/${d.id}/pay`, { amount, date: today, receipt: 'T-1' });
  no(await pay('700.01'), 422, 'VALIDATION_ERROR');
  const late = ok(await pay('700.00'), 201).id;
  const u = await upload(late);
  ok(await ben.post(`${S}/payments/uploads/${late}/approve`, { version: u.version, seen: u.seen }));
  up.late = late;
  up.kuje2 = await take(kuje, [['K1', '599.99']]);
  await post(up.kuje2);
  assert.deepEqual([await due(ojo), await due(kuje)], ['3000.00', '0.00']);
  // now something was done in the term, and that does stop its reversal
  assert.match((await terms()).can.blocked, /3 payment uploads of this term still stand/);
  await sound({ total: '1950.00', students: '1250.00', nobody: '700.00' });
});

test('a new session: more than one charge is used over two terms, and who leaves with the last class keeps it', async () => {
  await openMonth('202702');
  const was = [await bal(acc.held), await bal(acc.second), await due(ojo), await due(kuje)];
  term.third = await enter('2027-02-10');
  const p = await waiting();
  assert.deepEqual([p.job, p.graduated, p.charged, p.total, p.held, p.toPay], ['New Session Processing', 1, 6, '6600.00', { students: 1, total: '800.00' }, '5800.00']);
  ok(await ben.post(`${S}/terms/${term.third}/approve`, { version: p.version, seen: p.seen }));
  const stands = async () => {
    assert.deepEqual([await bal(acc.held), await due(ojo), await due(kuje)], ['-1150.00', '8200.00', '600.00']);
    assert.deepEqual(await heldNow(), { A6: '200.00', A7: '150.00', A8: '100.00' });
    await sound({ total: '1150.00', students: '450.00', nobody: '700.00' });
  };
  await stands();
  assert.deepEqual((await money('A3')).held.map((k) => [k.amount, k.left, k.uses]), [['2000.00', '0.00', [{ termLabel: 'Third Term 2026/2027', amount: '1200.00' }, { termLabel: 'First Term 2027/2028', amount: '800.00' }]]]);
  // the last term that used it is the one to reverse first
  no(await ask('payments/uploads', up.first, (await upload(up.first)).version), 409, 'NOT_THE_LAST', /₦800\.00 of the charge of First Term 2027\/2028/);
  await reverseTerm(term.third);
  assert.deepEqual([await bal(acc.held), await bal(acc.second), await due(ojo), await due(kuje)], was);
  assert.equal(ok(await ada.get(`${S}/students/${id.A8}`)).status, 'active');
  await sound({ total: '1950.00', students: '1250.00', nobody: '700.00' });
  term.third = await begin('2027-02-10');
  await stands();
});

test('the check names a use that does not agree with its charge, and money held that is not in the books', async () => {
  const says = async () => (await check()).differences.map((d) => d.says);
  const [x] = await db.query('SELECT x.id, x.charge_id, x.line_id FROM school_held_uses x WHERE x.is_live = 1 AND x.term_id = ?', [term.third]);
  await db.query('UPDATE school_held_uses SET amount = 799.99 WHERE id = ?', [x.id]);
  const less = await says();
  assert.ok(less.some((s) => /School Money Held: the ledger has 1150\.00 and the school’s records 1150\.01 \(450\.01 of students, 700\.00 of nobody known\), a difference of -0\.01/.test(s)), JSON.stringify(less));
  assert.ok(less.length >= 2, JSON.stringify(less));
  await db.query('UPDATE school_held_uses SET amount = 800.00 WHERE id = ?', [x.id]);
  const [other] = await db.query('SELECT l.id FROM school_upload_lines l WHERE l.upload_id = ? AND l.student_id = ?', [up.first, id.A6]);
  await db.query('UPDATE school_held_uses SET line_id = ? WHERE id = ?', [other.id, x.id]);
  assert.ok((await says()).length >= 1, 'another student’s money');
  await db.query('UPDATE school_held_uses SET line_id = ? WHERE id = ?', [x.line_id, x.id]);
  await sound({ total: '1150.00', students: '450.00', nobody: '700.00' });
});

test('all of it undone, the last first, and nothing stands', async () => {
  await reverseTerm(term.third);
  for (const k of ['kuje2', 'late', 'third']) await reverseUpload(up[k]);
  await reverseTerm(term.second);
  const c = (await ada.get(`${S}/claims`)).body.data.find((x) => x.regNumber === 'A7');
  ok(await ask('claims', c.id, ok(await ada.get(`${S}/claims/${c.id}`)).version));
  const claim = ok(await ben.get(`${S}/claims/${c.id}`));
  ok(await ben.post(`${S}/claims/${c.id}/reversal/approve`, { version: claim.version, seen: claim.seen }));
  for (const k of ['kuje', 'second', 'first']) await reverseUpload(up[k]);
  await reverseTerm(term.first);
  assert.deepEqual([await bal(acc.held), await bal(acc.second), await bal(w.acc.bankB), await due(ojo), await due(kuje), await bal(acc.premium)], ['0.00', '0.00', '0.00', '0.00', '0.00', '0.00']);
  await sound({ total: '0.00', students: '0.00', nobody: '0.00' });
});

test('money held before the program comes in of a student with no posting, and the first term uses it', async () => {
  const actor = w.people.enter;
  await ledger.transaction((tx) => bringIn.held(tx, actor, { rows: [{ studentId: id.A1, amount: '1500.25', reason: 'In the old records' }, { studentId: id.A2, amount: '0.75', reason: 'In the old records', accountId: acc.held }] }));
  await assert.rejects(ledger.transaction((tx) => bringIn.held(tx, actor, { rows: [{ studentId: 999999, amount: '1.00', reason: 'x' }] })), /who is here/);
  const open = (await bringIn.toOpen()).filter((a) => [acc.held, acc.second].includes(a.accountId));
  assert.deepEqual(open.map((a) => [a.accountId, a.debit, a.credit]), [[acc.held, '0.00', '0.75'], [acc.second, '0.00', '1500.25']]);
  assert.equal((await check()).differences.length, 2, 'until the opening balances hold it');
  await ledger.transaction((tx) => require('../../src/modules/documents/documents.service').createPosted(tx, w.people.approve, { fundId: w.funds.b, kind: 'opening', date: today, reference: 'OPEN', narration: 'Opening balances', sourceKey: 'test:opening', enteredBy: actor.userId, enteredAt: `${today} 10:00:00`, lines: [
    ...open.map((a) => ({ accountId: a.accountId, debit: a.debit, credit: a.credit, memo: '' })), { accountId: w.acc.surplus, debit: '1501.00', credit: '0.00', memo: '' }] }));
  await sound({ total: '1501.00', students: '1501.00', nobody: '0.00' });
  // it starts in February, at 1,200 and 600: 1,200 of A1's and the whole 0.75 of A2's, from an account each
  const t = await begin('2027-02-10', { session: '2026/2027', term: 2 });
  assert.deepEqual([await bal(acc.held), await bal(acc.second)], ['0.00', '-300.25']);
  assert.deepEqual((await money('A1')).held.map((k) => [k.from, k.why, k.amount, k.left, k.uses]), [['Brought in', 'In the old records', '1500.25', '300.25', [{ termLabel: 'Second Term 2026/2027', amount: '1200.00' }]]]);
  await sound({ total: '300.25', students: '300.25', nobody: '0.00' });
  await reverseTerm(t);
  await sound({ total: '1501.00', students: '1501.00', nobody: '0.00' });
});

test('the tables keep a use to one source, above nothing, and a charge from paying less than money held paid', async () => {
  const [c] = await db.query('SELECT id, term_id FROM school_charges LIMIT 1');
  const put = (line, brought, amount) => db.query('INSERT INTO school_held_uses (term_id, charge_id, line_id, brought_id, account_id, amount) VALUES (?, ?, ?, ?, ?, ?)', [c.term_id, c.id, line, brought, acc.held, amount]);
  await assert.rejects(put(null, null, '1.00'), /ck_school_held_uses_from/);
  const [b] = await db.query('SELECT id FROM school_held_brought LIMIT 1');
  await assert.rejects(put(null, b.id, '0.00'), /ck_school_held_uses_amount/);
  await assert.rejects(db.query('UPDATE school_charges SET held_paid = paid + 0.01 WHERE id = ?', [c.id]), /ck_school_charges_held/);
});
