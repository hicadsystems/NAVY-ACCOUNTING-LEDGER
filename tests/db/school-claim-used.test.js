'use strict';

/*
 * A claim used up (the owner, 01/01/2027): the student is Active again in the same transaction and is charged from the next
 * term, over the real routes, with the figures worked by hand.
 *
 *   Ojo, secondary: C1 to C5 and P (JSS 1), C6 and C7 (SS 3, the last class)     a term 1,000.00, a claim 400,000.00, the school fee 150,000.00
 *   C4's claim was brought in with nothing left. Second Term: all 8 are charged, 8,000.00. Then C1 C2 C3 C5 C6 C7 are on claim, 2,400,000.00
 *
 *              file 1       school fees     file 2        left     how it ends
 *     C1      400,000.00         -             -           0.00    exactly at nil
 *     C2      300,000.00    100,000.00         -           0.00    in the middle of a fee of 150,000.00
 *     C3           -        150,000.00    250,000.00       0.00    after the student left
 *     C5      399,999.99          0.01         -           0.00    a kobo was left, so On Claim until the fee took it
 *     C6           -        150,000.00    250,000.00       0.00    then leaves with the last class
 *     C7      100,000.00    150,000.00         -     150,000.00    On Claim all along, then leaves with the last class
 *           1,199,999.99    550,000.01    500,000.00
 *   Third Term: C1 to C6 and P are charged, 7,000.00. First Term: C1 to C5 and P, 6,000.00.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('schclaimused');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const { check } = require('../../src/modules/school/check.service');
const bringIn = require('../../src/modules/school/bring-in');

const today = '2026-12-28';
clock.today = () => today;

const { db } = h;
const S = '/api/school';
const id = {};
const claim = {};
const v = {};
let w; let acc; let app; let ada; let ben; let ojo;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, says) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); if (says) assert.match(r.body.error.message, says); };
const insert = async (sql, params) => (await db.query(sql, params)).insertId;
const bal = (accountId) => ledger.balance({ fundId: w.funds.b, accountId });
const student = async (reg) => ok(await ada.get(`${S}/students/${id[reg]}`));
/** Everybody's standing in one line: A Active, C On Claim, I Inactive. */
const standing = async () => Object.fromEntries((await db.query('SELECT reg_number, status FROM school_students ORDER BY reg_number')).map((s) => [s.reg_number, { active: 'A', on_claim: 'C', left: 'I' }[s.status]]));
const said = async (reg) => { const [e] = (await student(reg)).history; return [e.what, e.reason]; };
const left = async (reg) => ok(await ada.get(`${S}/claims/of/${id[reg]}`)).claim.left;
const deduction = async (of) => ok(await ben.get(`${S}/deductions/${of}`));
async function file(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  [['Reg_Number', 'Class', 'School', 'Amount', 'Remark'], ...rows.map(([reg, amount]) => [reg, '', '', amount, ''])].forEach((r) => ws.addRow(r));
  const f = new FormData();
  f.append('voucher', ok(await ada.get(`${S}/deductions/preview`)).voucher);
  f.append('file', new Blob([Buffer.from(await wb.xlsx.writeBuffer())]), 'file.xlsx');
  const r = ok(await ada.call('POST', `${S}/deductions/upload`, f), 201);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.id;
}
async function fees() {
  const p = ok(await ada.get(`${S}/deductions/preview?schoolId=${ojo}`));
  return { id: ok(await ada.post(`${S}/deductions`, { schoolId: ojo, voucher: p.voucher, total: p.totals.toPay }), 201).id, rows: p.rows.map((r) => [r.regNumber, r.toPay]), total: p.totals.toPay };
}
async function pay(of) { const d = await deduction(of); ok(await ben.post(`${S}/deductions/${of}/approve`, { version: d.version, seen: d.seen })); return of; }
const askBack = async (of) => ada.post(`${S}/deductions/${of}/reversal`, { version: (await deduction(of)).version, reason: 'Paid wrongly' });
async function giveBack(of) { ok(await askBack(of)); const d = await deduction(of); return ok(await ben.post(`${S}/deductions/${of}/reversal/approve`, { version: d.version, seen: d.seen })); }
const terms = async () => ok(await ben.get(`${S}/terms`));
async function begin(starts, more = {}) {
  const t = ok(await ada.post(`${S}/terms`, { starts, ...more }), 201).id;
  const p = (await terms()).waiting;
  ok(await ben.post(`${S}/terms/${t}/approve`, { version: p.version, seen: p.seen }));
  return { id: t, charged: p.charged, total: p.total };
}
async function reverseTerm(of) {
  ok(await ada.post(`${S}/terms/${of}/reversal`, { version: (await terms()).history.find((t) => t.id === of).version, reason: 'Entered wrongly' }));
  const t = await terms();
  ok(await ben.post(`${S}/terms/${of}/reversal/approve`, { version: t.history.find((x) => x.id === of).version, seen: t.open }));
}
const chargedIn = async (term) => (await db.query('SELECT s.reg_number AS r FROM school_charges c JOIN school_students s ON s.id = c.student_id WHERE c.term_id = ? AND c.is_live = 1 ORDER BY 1', [term])).map((x) => x.r).join(' ');
const defaulters = async () => ok(await ada.post(`${S}/payments/defaulters`, { schoolId: ojo, reason: 'Nothing came' }));
const move = async (reg, body) => ada.post(`${S}/students/${id[reg]}/status`, { version: (await student(reg)).version, on: today, ...body });
async function sound() {
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.equal((await ledger.trialAgrees(w.funds.b, '209912')).agrees, true);
  assert.deepEqual((await check()).differences.map((d) => d.says), []);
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
  acc.premium = await account(w.mains.income, 5, '4010-0005', 'School Premiums');
  acc.cost = await account(w.mains.expense, 5, '5010-0005', 'School Claims');
  app = await start(h);
  [ada, ben] = [await app.person({ username: 'ada', fund: w.funds.a, may: EVERY }), await app.person({ username: 'ben', fund: w.funds.a, may: EVERY })];
  ojo = ok(await ada.post(`${S}/schools`, { code: 'S01', name: 'Test Ojo', level: 'secondary', address: '1 Demo Road', city: 'Ojo', stateId: 1, strength: '100' }), 201).id;
  const cls = Object.fromEntries(ok(await ada.get(`${S}/classes`)).map((c) => [c.name, c.id]));
  for (const reg of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'P']) {
    id[reg] = ok(await ada.post(`${S}/students`, { regNumber: reg, surname: `Name${reg}`, firstName: 'Test', middleName: '', gender: 'female', birthDate: '2014-03-09', phone: '', email: '', schoolId: ojo, classId: cls[['C6', 'C7'].includes(reg) ? 'SS 3' : 'JSS 1'], classCategory: '', boarding: 'day', enrolledOn: '2025-09-08', parent: { kind: 'none', givenStatus: 'Ratings' } }), 201).id;
  }
  for (const [session, t] of [['2026/2027', 2], ['2026/2027', 3], ['2027/2028', 1]]) for (const level of ['secondary', 'primary']) for (const p of ['Ratings', 'Officers', 'Civilians']) for (const b of ['day', 'boarding']) await insert('INSERT INTO school_fees (session, term, level, parent_status, boarding, amount) VALUES (?, ?, ?, ?, ?, 150000)', [session, t, level, p, b]);
  const set = ok(await ada.post(`${S}/accounts`, { fund: w.funds.b, bank: w.acc.bankB, held: acc.held, premium: acc.premium, cost: acc.cost, due: acc.due, claim: acc.claim }), 201).id;
  ok(await ben.post(`${S}/accounts/${set}/approve`));
});
test.after(async () => { await app.stop(); await h.drop(); });

test('a claim brought in with nothing left leaves the student Active and charged; one with something left puts them on claim', async () => {
  await ledger.transaction((tx) => bringIn.claim(tx, w.people.enter, { studentId: id.C4, reason: 'In the old records', amount: '400000.00', usedBefore: '400000.00' }));
  assert.equal((await student('C4')).status, 'active');
  const t = await begin('2026-12-01', { session: '2026/2027', term: 2 });
  v.second = t.id;
  no(await ada.post(`${S}/claims`, { studentId: id.C4, basis: 'died' }), 409, 'NOT_ELIGIBLE', /NameC4 Test has had a claim, SCL-0001, and it is used up\. A student has one claim, ever\./);
  assert.deepEqual([t.charged, t.total, await chargedIn(t.id)], [8, '8000.00', 'C1 C2 C3 C4 C5 C6 C7 P']);
  for (const reg of ['C1', 'C2', 'C3', 'C5', 'C6', 'C7']) {
    claim[reg] = ok(await ada.post(`${S}/claims`, { studentId: id[reg], basis: 'died' }), 201).id;
    const c = ok(await ben.get(`${S}/claims/${claim[reg]}`));
    ok(await ben.post(`${S}/claims/${claim[reg]}/approve`, { version: c.version, seen: c.seen }));
  }
  assert.deepEqual([await standing(), await bal(acc.cost)], [{ C1: 'C', C2: 'C', C3: 'C', C4: 'A', C5: 'C', C6: 'C', C7: 'C', P: 'A' }, '2400000.00']);
  await sound();
});

test('ending exactly at nil the student is Active in the same transaction, with a line that says why; a kobo left keeps them on claim', async () => {
  v.one = await file([['C1', '400000.00'], ['C2', '300000.00'], ['C5', '399999.99'], ['C7', '100000.00']]);
  const d = await deduction(v.one);
  assert.deepEqual([d.total, d.rows.map((r) => [r.regNumber, r.endsClaim])], ['1199999.99', [['C1', true], ['C2', false], ['C5', false], ['C7', false]]]);
  assert.equal((await student('C1')).status, 'on_claim', 'nothing changes before the approval');
  await pay(v.one);
  assert.deepEqual(await standing(), { C1: 'A', C2: 'C', C3: 'C', C4: 'A', C5: 'C', C6: 'C', C7: 'C', P: 'A' });
  assert.deepEqual(await said('C1'), ['Claim SCL-0002 used up: status changed from On Claim to Active', `School fees paid on ${d.voucher}`]);
  // the claim stays on record with its history, as used up, and there is never another
  const c = ok(await ada.get(`${S}/claims/${claim.C1}`));
  assert.deepEqual([c.status, c.usedUp, c.left, c.paid.map((p) => p.amount), c.studentStatus], ['granted', true, '0.00', ['400000.00'], 'Active']);
  assert.match(ok(await ada.get(`${S}/claims/preview?studentId=${id.C1}`)).refusal, /used up\. A student has one claim, ever\./);
  const shown = async (show) => (await ada.get(`${S}/claims?show=${show}`)).body.data.map((x) => x.regNumber).sort().join(' ');
  assert.deepEqual([await shown('standing'), await shown('over')], ['C2 C3 C5 C6 C7', 'C1 C4']);
  // not charged for the term already running
  assert.equal(await chargedIn(v.second), 'C1 C2 C3 C4 C5 C6 C7 P');
  await sound();
});

test('ending in the middle of a fee it is the same; reversed before a new term, the student is on claim again', async () => {
  const f = await fees();
  assert.deepEqual([f.rows, f.total], [[['C2', '100000.00'], ['C3', '150000.00'], ['C5', '0.01'], ['C6', '150000.00'], ['C7', '150000.00']], '550000.01']);
  await pay(f.id);
  assert.deepEqual(await standing(), { C1: 'A', C2: 'A', C3: 'C', C4: 'A', C5: 'A', C6: 'C', C7: 'C', P: 'A' });
  no(await askBack(v.one), 409, 'NOT_THE_LAST', /came after it/);
  await sound();

  await giveBack(f.id);
  assert.deepEqual([await standing(), await left('C2'), await left('C5')], [{ C1: 'A', C2: 'C', C3: 'C', C4: 'A', C5: 'C', C6: 'C', C7: 'C', P: 'A' }, '100000.00', '0.01']);
  const { voucher } = await deduction(f.id);
  assert.deepEqual(await said('C2'), [`${voucher} reversed, so claim SCL-0003 has money left again: status changed from Active to On Claim`, 'Paid wrongly']);
  assert.ok((await said('C3'))[0].startsWith('Claim SCL-0004 granted'), 'one whose claim had money left all along has no line of it');
  await sound();

  v.fees = (await fees()).id;
  await pay(v.fees);
  assert.deepEqual([(await standing()).C2, (await standing()).C5], ['A', 'A']);
  await sound();
});

test('one who left stays Inactive when the claim is used up, and is Active, not on claim, when taken back', async () => {
  v.two = await file([['C3', '250000.00'], ['C6', '250000.00']]);
  ok(await move('C3', { to: 'left', reason: 'suspended' }));
  assert.deepEqual((await deduction(v.two)).rows.map((r) => [r.regNumber, r.endsClaim]), [['C3', false], ['C6', true]]);
  await pay(v.two);
  assert.deepEqual([(await standing()).C3, (await standing()).C6, await left('C3')], ['I', 'A', '0.00']);
  assert.match((await said('C3'))[0], /to Inactive$/);
  ok(await move('C3', { to: 'back', reason: 'Taken back' }));
  assert.deepEqual([(await student('C3')).status, (await said('C3'))[0]], ['active', 'Status changed from Inactive to Active']);
  no(await ada.post(`${S}/claims`, { studentId: id.C3, basis: 'died' }), 409, 'NOT_ELIGIBLE', /one claim, ever/);
  await sound();
});

test('they are charged from the next term; then the fee is not reversed, and the answer names the term, until that term is', async () => {
  await defaulters();
  const t = await begin('2027-01-10');
  assert.deepEqual([t.charged, t.total, await chargedIn(t.id), await chargedIn(v.second)], [7, '7000.00', 'C1 C2 C3 C4 C5 C6 P', 'C1 C2 C3 C4 C5 C6 C7 P']);
  await sound();
  const before = await standing();
  no(await askBack(v.two), 409, 'NOT_THE_LAST', /^NameC3 Test, C3, was charged in Third Term 2026\/2027 after the claim was used up\. Reverse that term first\.$/);
  const d = ok(await ada.get(`${S}/deductions/${v.two}`));
  assert.deepEqual([d.can.reverse, /Third Term 2026\/2027/.test(d.can.blocked)], [false, true]);
  // one who was charged and left since is no exception: the charge stands
  ok(await move('C3', { to: 'left', reason: 'suspended' }));
  no(await askBack(v.two), 409, 'NOT_THE_LAST', /C3, was charged in Third Term/);
  ok(await move('C3', { to: 'back', reason: 'Taken back' }));
  assert.deepEqual([await standing(), await left('C6')], [before, '0.00']);

  await reverseTerm(t.id);
  await giveBack(v.two);
  assert.deepEqual([await standing(), await left('C3'), await left('C6')], [{ C1: 'A', C2: 'A', C3: 'C', C4: 'A', C5: 'A', C6: 'C', C7: 'C', P: 'A' }, '250000.00', '250000.00']);
  await sound();
  v.two = await pay(await file([['C3', '250000.00'], ['C6', '250000.00']]));
  v.third = (await begin('2027-01-10')).id;
  assert.equal(await chargedIn(v.third), 'C1 C2 C3 C4 C5 C6 P');
  await sound();
});

test('a new session lets the last class go, and its reversal puts each back: on claim only while something is left', async () => {
  await defaulters();
  const t = await begin('2027-02-10');
  assert.deepEqual([t.charged, t.total, await chargedIn(t.id)], [6, '6000.00', 'C1 C2 C3 C4 C5 P']);
  assert.deepEqual([(await said('C6'))[0], (await said('C7'))[0]], ['Status changed from Active to Inactive', 'Status changed from On Claim to Inactive']);
  await sound();
  await reverseTerm(t.id);
  assert.deepEqual([(await said('C6'))[0], (await said('C7'))[0]], ['Status changed from Inactive to Active', 'Status changed from Inactive to On Claim']);
  assert.deepEqual(await standing(), { C1: 'A', C2: 'A', C3: 'A', C4: 'A', C5: 'A', C6: 'A', C7: 'C', P: 'A' });
  await sound();
});

test('the fee of one who left is reversed and they stay Inactive; taken back with money left again they are on claim', async () => {
  await reverseTerm(v.third);
  ok(await move('C3', { to: 'left', reason: 'suspended' }));
  await giveBack(v.two);
  assert.deepEqual([(await standing()).C3, (await standing()).C6, await left('C3')], ['I', 'C', '250000.00']);
  ok(await move('C3', { to: 'back', reason: 'Taken back' }));
  assert.equal((await student('C3')).status, 'on_claim');
  await sound();
});

test('the check names a student whose standing is not what is left of the claim', async () => {
  await db.query("UPDATE school_students SET status = 'on_claim' WHERE id = ?", [id.C1]);
  assert.match((await check()).differences.map((d) => d.says).join(), /C1/);
  await db.query("UPDATE school_students SET status = 'active' WHERE id = ?", [id.C1]);
  await sound();
});
