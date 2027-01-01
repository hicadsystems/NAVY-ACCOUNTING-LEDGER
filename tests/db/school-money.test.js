'use strict';

/*
 * The school's terms, payments and claims over the real routes, with the figures worked by hand. They post to Beta Fund,
 * chosen on the Accounts tab, while everybody works in Alpha.
 *
 *   Ojo, secondary: O1 (SS 3, the last class), O2 to O6 (JSS 1)     Kuje, primary: K1 (Primary 6, the last class), K2 to K4 (Primary 1)
 *
 *   Second Term 2026/2027, from 01/12/2026, at 1,000 and 500     Ojo 6 x 1,000 = 6,000.00   Kuje 4 x 500 = 2,000.00   8,000.00
 *   Ojo's file: O1 1,000 agrees; O2 600.25 short, held; O3 1,500 over, 500 held; O5 as O55 1,000 matched; O6 100 corrected to
 *     1,000; X9 1,000 unknown, held; O4 missing     to charges 4,000.00, held 600.25 + 500 + 1,000 = 2,100.25, bank 6,100.25
 *   Kuje sent nothing: four defaulters. Later K1 pays 200.50 and 299.50, and O2 the whole 1,000
 *   Claims: O4 400,000, K2 and K3 200,000 each. O4's fees 150,000.50 + 150,000.50 + 99,999.00 = 400,000.00: exactly nil.
 *     K2's 120,000 + 80,000, all that is left of the next 120,000: K2 is Active again and is charged from the First Term. K3 leaves with 200,000 - 120,000 = 80,000 left
 *   Third Term from 10/01/2027, at 1,200 and 600 (approved from January)     Ojo O1 O2 O3 O5 O6 = 6,000   Kuje K1 K4 = 1,200
 *     O2's 600.25 and O3's 500 held pay of it, 1,100.25 in all; X9's 1,000 is nobody's and stays held (school-held.test.js has the rest of that rule)
 *   First Term 2027/2028 from 10/02/2027: O1 and K1 leave     Ojo O2 O3 O5 O6 = 4,800   Kuje K2 K4 = 1,200
 *   Then everything is reversed, the last first, and nothing stands anywhere.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('schmoney');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const statements = require('../../src/modules/reports/reports.service');
const excel = require('../../src/shared/excel');
const ledger = require('../../src/modules/ledger/ledger.api');
const { check } = require('../../src/modules/school/check.service');
const bringIn = require('../../src/modules/school/bring-in');

let today = '2026-12-28';
clock.today = () => today;

const { db } = h;
const S = '/api/school';
let w; let app; let ada; let ben; let cal; let acc; let ojo; let kuje;
const cls = {};
const id = {}; // the students by registration number
const done = []; // what was posted, to be reversed from the last
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, ...fields) => {
  assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
  if (fields.length) assert.deepEqual(Object.keys(r.body.error.fields || {}).sort(), fields.sort());
};
const insert = async (sql, params) => (await db.query(sql, params)).insertId;
const bal = (accountId) => ledger.balance({ fundId: w.funds.b, accountId });
const own = async (column, of) => { const [a] = await db.query(`SELECT account_id FROM school_accounts WHERE ${column} = ?`, [of]); return a ? bal(a.account_id) : '0.00'; };
const books = async () => ({ bank: await bal(w.acc.bankB), ojo: await own('school_id', ojo), kuje: await own('school_id', kuje), premium: await bal(acc.premium), held: await bal(acc.held), cost: await bal(acc.cost) });
const book = async (columns, rows, name = 'Sheet1') => { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(name); ws.addRow(columns); rows.forEach((r) => ws.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); };
const PAY = ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'];
const send = async (who, url, buffer, fields = {}, name = 'file.xlsx') => { const f = new FormData(); Object.entries(fields).forEach(([k, v]) => f.append(k, String(v))); f.append('file', new Blob([buffer]), name); return who.call('POST', url, f); };
const page = async (path, of, who = ben) => (path === 'terms' ? ok(await who.get(`${S}/terms`)) : ok(await who.get(`${S}/${path}/${of}`)));
async function approve(path, of, who = ben) {
  const p = await page(path, of, who);
  const x = path === 'terms' ? p.waiting : p;
  return who.post(`${S}/${path}/${of}/approve`, { version: x.version, seen: x.seen });
}
async function reverse(path, of) {
  const p = await page(path, of, ada);
  const x = path === 'terms' ? p.history.find((t) => t.id === of) : p;
  ok(await ada.post(`${S}/${path}/${of}/reversal`, { version: x.version, reason: 'Entered wrongly' }));
  const q = await page(path, of);
  const y = path === 'terms' ? q.history.find((t) => t.id === of) : q;
  no(await ada.post(`${S}/${path}/${of}/reversal/approve`, { version: y.version, seen: q.open || y.seen }), 403, 'SAME_PERSON');
  return ok(await ben.post(`${S}/${path}/${of}/reversal/approve`, { version: y.version, seen: q.open || y.seen }));
}
const posted = async (path, of) => { const r = ok(await approve(path, of)); done.push([path, of]); return r; };
const student = async (reg) => ok(await ada.get(`${S}/students/${id[reg]}`));
/** Beta's next month opens. Month-end itself is tested elsewhere. */
async function openMonth(period, day = `${period.slice(0, 4)}-${period.slice(4)}-28`) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [w.funds.b]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open') ON DUPLICATE KEY UPDATE status = 'open', open_fund_id = VALUES(open_fund_id)", [w.funds.b, w.funds.b, period]);
  today = day;
}
/** The books, the balances and the school's records agree, and the trial balance and the balance sheet balance. */
async function sound(extra = []) {
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.equal((await ledger.trialAgrees(w.funds.b, '209912')).agrees, true);
  const [fund] = await db.query('SELECT id, code, name FROM funds WHERE id = ?', [w.funds.b]);
  const sheet = await statements.balanceSheet(fund, { upTo: today.slice(0, 7).replace('-', '') });
  assert.deepEqual([sheet.balances, sheet.difference[0].amount], [true, '0.00']);
  assert.deepEqual((await check()).differences.map((d) => d.says), extra);
}
const term = async (starts, more = {}) => ok(await ada.post(`${S}/terms`, { starts, ...more }), 201).id;
const lineOf = async (upload, reg) => ok(await ada.get(`${S}/payments/uploads/${upload}/lines`)).find((l) => l.regNumber === reg);
const settle = async (upload, reg, body) => { const l = await lineOf(upload, reg); const u = await page('payments/uploads', upload, ada); return ada.post(`${S}/payments/uploads/${upload}/lines/${l.id}`, { version: u.version, reason: 'As the school said', ...body }); };
const sendUp = async (upload) => ada.post(`${S}/payments/uploads/${upload}/send`, { version: (await page('payments/uploads', upload, ada)).version });

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_state (id, name, code) VALUES (1, 'Lagos', 'LA')");
  await db.query("UPDATE members SET class_code = '4'");
  const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
  const main = (code, name) => insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'gl', ?)", [code, name, line]);
  acc = { due: await main('1410', 'Premiums Due'), claim: await main('2310', 'Claim Balances'), other: await main('2390', 'Other Creditors') };
  const account = (mainId, serial, code, name) => insert('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mainId, serial, code, name]);
  acc.held = await account(acc.other, 1, '2390-0001', 'School Money Held');
  acc.premium = await account(w.mains.income, 5, '4010-0005', 'School Premiums');
  acc.cost = await account(w.mains.expense, 5, '5010-0005', 'School Claims');
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY, memberId: 7 });
  const school = async (code, name, level) => ok(await ada.post(`${S}/schools`, { code, name, level, address: '1 Demo Road', city: 'Ojo', stateId: 1, strength: '100' }), 201).id;
  ojo = await school('S01', 'Test Ojo', 'secondary');
  kuje = await school('P01', 'Test Kuje', 'primary');
  for (const c of ok(await ada.get(`${S}/classes`))) cls[c.name] = c.id;
  const child = async (reg, schoolId, cName, name, parent = { kind: 'none', givenStatus: 'Ratings' }) => {
    id[reg] = ok(await ada.post(`${S}/students`, { regNumber: reg, surname: name, firstName: 'Test', middleName: '', gender: 'female', birthDate: '2014-03-09', phone: '', email: '', schoolId, classId: cls[cName], classCategory: '', boarding: 'day', enrolledOn: '2025-09-08', parent }), 201).id;
  };
  await child('O1', ojo, 'SS 3', 'Oak'); await child('O2', ojo, 'JSS 1', 'Olive'); await child('O3', ojo, 'JSS 1', 'Onyx'); await child('O4', ojo, 'JSS 1', 'Opal'); await child('O5', ojo, 'JSS 1', 'Orchid'); await child('O6', ojo, 'JSS 1', 'Osier');
  await child('K1', kuje, 'Primary 6', 'Kale'); await child('K2', kuje, 'Primary 1', 'Kelp', { kind: 'member', memberId: 7 }); await child('K3', kuje, 'Primary 1', 'Kiwi'); await child('K4', kuje, 'Primary 1', 'Kola');
  const FEES = { '2026/2027 2': ['150000.50', '120000.00'], '2026/2027 3': ['150000.50', '120000.00'], '2027/2028 1': ['99999.00', '120000.00'] };
  for (const [when, [secondary, primary]] of Object.entries(FEES)) {
    const [session, t] = when.split(' ');
    for (const [level, amount] of [['secondary', secondary], ['primary', primary]]) for (const p of ['Ratings', 'Officers', 'Civilians']) for (const b of ['day', 'boarding']) await insert('INSERT INTO school_fees (session, term, level, parent_status, boarding, amount) VALUES (?, ?, ?, ?, ?, ?)', [session, t, level, p, b, amount]);
  }
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

// ---- nothing before the accounts are approved ----

test('nothing is approved before the fund and the accounts are; the page says why', async () => {
  const no_ = ok(await ada.get(`${S}/terms`));
  assert.deepEqual([no_.now, no_.next], [null, null]);
  const look = ok(await ada.get(`${S}/terms/preview?starts=2026-12-01&session=2026/2027&term=2`));
  assert.match(look.notPosted, /not set yet/);
  assert.deepEqual([look.charged, look.total, look.schools.map((s) => [s.name, s.students, s.each, s.total])], [10, '8000.00', [['Test Ojo', 6, '1000.00', '6000.00'], ['Test Kuje', 4, '500.00', '2000.00']]]);
  no(await ada.get(`${S}/payments/schedule`), 409, 'NO_TERM');
  no(await ada.post(`${S}/claims`, { studentId: id.O4, basis: 'died' }), 409, 'NO_TERM');
  const t = await term('2026-12-01', { session: '2026/2027', term: 2 });
  no(await approve('terms', t), 409, 'ACCOUNTS_NOT_SET');
  ok(await ben.post(`${S}/terms/${t}/reject`, { version: 1, reason: 'The accounts first' }));
  assert.equal((await check()).set, false);
  await sound();
});

test('the fund and every account are chosen, never assumed, and a second person approves them', async () => {
  no(await ada.post(`${S}/accounts`, {}), 422, 'VALIDATION_ERROR', 'fund', 'bank', 'held', 'premium', 'cost', 'due', 'claim');
  const c = ok(await ada.get(`${S}/accounts/choices?fund=${w.funds.b}`)).choices;
  assert.deepEqual(c.bank.map((a) => a.code), ['1010-0002']);
  assert.ok(!c.due.some((m) => m.id === w.mains.loanA) && !c.claim.some((m) => m.id === w.mains.contributionB || m.id === acc.other), 'a main account that holds others is not offered');
  const body = { fund: w.funds.b, bank: w.acc.bankB, held: acc.held, premium: acc.premium, cost: acc.cost, due: acc.due, claim: acc.claim };
  no(await ada.post(`${S}/accounts`, { ...body, bank: w.acc.bankA, held: acc.premium, due: acc.other }), 422, 'VALIDATION_ERROR', 'bank', 'held', 'due');
  const set = ok(await ada.post(`${S}/accounts`, body), 201).id;
  no(await ben.post(`${S}/accounts`, body), 409, 'ALREADY_WAITING');
  no(await ada.post(`${S}/accounts/${set}/approve`), 403, 'SAME_PERSON');
  ok(await ben.post(`${S}/accounts/${set}/approve`));
  assert.equal(ok(await ada.get(`${S}/accounts`)).now.fund, 'Beta Fund');
  // its two main accounts take no account by hand, and the accounts it posts to stay in use
  assert.equal((await ada.post('/api/chart/accounts', { mainId: acc.due, name: 'By hand' })).status, 422);
  assert.ok(!JSON.stringify(ok(await ada.get('/api/chart/choices'))).includes('1410'));
});

// ---- the first term, by two levels ----

test('a term charges every active student by the level, once, though two people approve it at once', async () => {
  const t = await term('2026-12-01', { session: '2026/2027', term: 2 });
  no(await ben.post(`${S}/terms`, { starts: '2026-12-01', session: '2026/2027', term: 2 }), 409, 'ALREADY_WAITING');
  no(await approve('terms', t, ada), 403, 'SAME_PERSON');
  no(await ben.post(`${S}/terms/${t}/approve`, { version: 1, seen: 'x' }), 409, 'WHAT_IS_POSTED_CHANGED');
  const p = (await page('terms', t)).waiting;
  assert.deepEqual(p.lines.map((l) => [l.name, l.debit, l.credit]), [['Premiums Due: Test Ojo', '6000.00', '0.00'], ['Premiums Due: Test Kuje', '2000.00', '0.00'], ['School Premiums', '0.00', '8000.00']]);
  const both = await Promise.all([ben, cal, ben].map((x) => x.post(`${S}/terms/${t}/approve`, { version: p.version, seen: p.seen })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409]);
  done.push(['terms', t]);
  assert.deepEqual(await books(), { bank: '0.00', ojo: '6000.00', kuje: '2000.00', premium: '-8000.00', held: '0.00', cost: '0.00' });
  const [d] = await db.query("SELECT number, kind, fund_id, document_date, total_debit FROM documents WHERE kind = 'school'");
  assert.deepEqual([d.number, d.fund_id, d.document_date, d.total_debit], ['SW20260001', w.funds.b, '2026-12-28', '8000.00']);
  const s = await ada.get(`${S}/payments/schedule?schoolId=${kuje}`);
  assert.deepEqual([s.body.meta.total, s.body.meta.total_amount, s.body.data[0].termLabel], [4, '2000.00', 'Second Term 2026/2027']);
  // the fund and the two main accounts stay from now on
  no(await ada.post(`${S}/accounts`, { fund: w.funds.a, bank: w.acc.bankA, held: acc.held, premium: acc.premium, cost: acc.cost, due: acc.due, claim: acc.claim }), 422, 'VALIDATION_ERROR', 'fund');
  await sound();
});

// ---- what the schools say was paid ----

const OJO = [['O1', 'Test Ojo', '1,000.00'], ['O2', 'Test Ojo', '600.25'], ['O3', 'Test Ojo', '1500'], ['O55', 'Test Ojo', '1000.00'], ['O6', 'S01', '100.00'], ['X9', 'Test Ojo', '1000.00']];
let up;
test('a file is read whole first: each mistake with its row, and nothing saved', async () => {
  const bad = await book(PAY, [['O1', 'Test Ojo', ''], ['O2', 'Test Ojo', 'five'], ['O3', 'Nowhere', '1000'], ['K1', 'Test Kuje', '500'], ['O5', 'Test Ojo', '-5'], ['O6', 'Test Ojo', '1.005'], [' o6 ', 'Test Ojo', '1000'], ['', 'Test Ojo', '1000']]);
  const r = ok(await send(ada, `${S}/payments/check`, bad, { schoolId: ojo }));
  assert.deepEqual([r.ok, r.errorCount, r.rows.map((x) => [x.row, x.wrong[0]])], [false, 8, [
    [2, 'The amount is blank.'], [3, '“five” is not an amount above zero.'], [4, 'No school is called Nowhere.'], [5, 'The row is for another school.'], [6, '“-5” is not an amount above zero.'], [7, '“1.005” is not an amount above zero.'],
    [8, 'The registration number is twice in the file, first on row 7.'], [9, 'No registration number.'],
  ]]);
  assert.equal(ok(await send(ada, `${S}/payments/uploads`, bad, { schoolId: ojo }), 201).saved, 0);
  const good = await book(PAY, OJO);
  assert.deepEqual(ok(await send(ada, `${S}/payments/check`, good, { schoolId: ojo, total: '5,200.24' })).fileErrors, ['The rows add up to ₦5,200.25, not the total you gave.']);
  no(await send(ada, `${S}/payments/check`, good, { total: 'x' }), 422, 'VALIDATION_ERROR', 'schoolId', 'total');
  no(await send(ada, `${S}/payments/check`, Buffer.from('not a workbook'), { schoolId: ojo }), 400, 'INVALID_FILE_SIGNATURE');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM school_uploads'))[0].n, 0);
});

test('short, over, unknown, missing: each is settled with a reason before the whole is sent', async () => {
  const good = await book(PAY, OJO);
  const both = await Promise.all([1, 2].map(() => send(ada, `${S}/payments/uploads`, good, { schoolId: ojo, total: '5,200.25' })));
  const one = both.find((r) => r.body.data && r.body.data.ok);
  assert.equal(both.filter((r) => r.body.data && r.body.data.ok).length, 1);
  up = one.body.data.id;
  assert.equal(one.body.data.number, 'SWS-UP-2612-01');
  no(await send(ada, `${S}/payments/uploads`, await book(PAY, [['O1', 'Test Ojo', '1000']]), { schoolId: ojo }), 409, 'UPLOAD_OPEN');
  const lines = ok(await ada.get(`${S}/payments/uploads/${up}/lines`));
  assert.deepEqual(lines.map((l) => [l.regNumber, l.state, l.expected]), [['O2', 'short', '1000.00'], ['O3', 'over', '1000.00'], ['O55', 'unknown', '0.00'], ['O6', 'short', '1000.00'], ['X9', 'unknown', '0.00'], ['O4', 'missing', '1000.00'], ['O5', 'missing', '1000.00']]);
  no(await sendUp(up), 409, 'NOT_SETTLED');
  no(await settle(up, 'O2', { action: 'hold' }), 422, 'VALIDATION_ERROR', 'action');
  no(await settle(up, 'O2', { action: 'defaulter', reason: ' ' }), 422, 'VALIDATION_ERROR', 'reason');
  ok(await settle(up, 'O2', { action: 'defaulter' }));
  ok(await settle(up, 'O3', { action: 'hold' }));
  no(await settle(up, 'O55', { action: 'match', studentId: id.O1 }), 422, 'VALIDATION_ERROR', 'studentId');
  no(await settle(up, 'O55', { action: 'match', studentId: id.K1 }), 422, 'VALIDATION_ERROR', 'studentId');
  assert.deepEqual(ok(await ada.get(`${S}/payments/uploads/${up}/matches?q=orc`)).map((s) => s.regNumber), ['O5']);
  ok(await settle(up, 'O55', { action: 'match', studentId: id.O5 }));
  assert.equal(await lineOf(up, 'O5'), undefined, 'the student matched is no longer missing');
  ok(await settle(up, 'O55', { action: 'undo' }));
  assert.equal((await lineOf(up, 'O5')).state, 'missing');
  ok(await settle(up, 'O55', { action: 'match', studentId: id.O5 }));
  no(await settle(up, 'O6', { action: 'correct', amount: '0' }), 422, 'VALIDATION_ERROR', 'amount');
  ok(await settle(up, 'O6', { action: 'correct', amount: '1,000.00' }));
  ok(await settle(up, 'X9', { action: 'hold' }));
  ok(await settle(up, 'O4', { action: 'defaulter' }));
  const u = await page('payments/uploads', up, ada);
  assert.deepEqual([u.unsettled, u.applied, u.held, u.total, u.differences], [0, '4000.00', '2100.25', '5200.25', 6]);
  ok(await sendUp(up));
  assert.deepEqual(await books(), { bank: '0.00', ojo: '6000.00', kuje: '2000.00', premium: '-8000.00', held: '0.00', cost: '0.00' });
});

test('a second person posts it once: the bank, the charges and what is held', async () => {
  no(await approve('payments/uploads', up, ada), 403, 'SAME_PERSON');
  const p = await page('payments/uploads', up);
  assert.deepEqual(p.posting.map((l) => [l.name, l.debit, l.credit]), [['Beta Bank', '6100.25', '0.00'], ['Premiums Due: Test Ojo', '0.00', '4000.00'], ['School Money Held', '0.00', '2100.25']]);
  const both = await Promise.all([ben, cal].map((x) => x.post(`${S}/payments/uploads/${up}/approve`, { version: p.version, seen: p.seen })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  done.push(['payments/uploads', up]);
  assert.deepEqual(await books(), { bank: '6100.25', ojo: '2000.00', kuje: '2000.00', premium: '-8000.00', held: '-2100.25', cost: '0.00' });
  // the same rows in another order, under another name, are the same file
  const again = await send(ada, `${S}/payments/check`, await book(PAY, [...OJO].reverse()), { schoolId: ojo }, 'another.xlsx');
  assert.deepEqual(ok(again).fileErrors, ['This file has already been taken in for this term.']);
  assert.deepEqual((await ada.get(`${S}/payments/defaulters`)).body.data.map((d) => [d.regNumber, d.owed]), [['O2', '1000.00'], ['O4', '1000.00']]);
  await sound();
});

test('a school that sent nothing is recorded with a reason, and each may pay later, in parts, never more than is owed', async () => {
  const s = ok(await ada.get(`${S}/payments/standing`)).rows;
  assert.deepEqual(s.map((r) => [r.school, r.due, r.received, r.label, r.missed]), [['Test Kuje', '2000.00', '0.00', 'Not Received', true], ['Test Ojo', '6000.00', '4000.00', 'Posted', false]]);
  no(await ada.post(`${S}/payments/defaulters`, { schoolId: kuje }), 422, 'VALIDATION_ERROR', 'reason');
  assert.equal(ok(await ada.post(`${S}/payments/defaulters`, { schoolId: kuje, reason: 'Nothing came' })).count, 4);
  no(await ada.post(`${S}/payments/defaulters`, { schoolId: kuje, reason: 'Nothing came' }), 409, 'STATUS_CHANGED');
  const all = (await ada.get(`${S}/payments/defaulters`)).body;
  assert.deepEqual([all.meta.total, all.meta.owed], [6, '4000.00']);
  const of = (reg) => all.data.find((d) => d.regNumber === reg).id;
  const pay = (reg, amount, more = {}) => ada.post(`${S}/payments/defaulters/${of(reg)}/pay`, { amount, date: '2026-12-20', receipt: 'T-1', ...more });
  no(await pay('K1', '500.01'), 422, 'VALIDATION_ERROR', 'amount');
  no(await pay('K1', '0', { date: '2026-12-29', receipt: '' }), 422, 'VALIDATION_ERROR', 'amount', 'date', 'receipt');
  const a = ok(await pay('K1', '200.50'), 201).id;
  no(await pay('K1', '100'), 409, 'ALREADY_WAITING');
  await posted('payments/uploads', a);
  assert.equal(await own('school_id', kuje), '1799.50');
  await posted('payments/uploads', ok(await pay('K1', '299.50'), 201).id);
  no(await pay('K1', '1'), 409, 'STATUS_CHANGED');
  await posted('payments/uploads', ok(await pay('O2', '1000'), 201).id);
  assert.deepEqual(await books(), { bank: '7600.25', ojo: '1000.00', kuje: '1500.00', premium: '-8000.00', held: '-2100.25', cost: '0.00' });
  // about the person's own child: another person approves
  const mine = ok(await pay('K2', '500'), 201).id;
  no(await approve('payments/uploads', mine, cal), 403, 'OWN_RECORD');
  ok(await ben.post(`${S}/payments/uploads/${mine}/reject`, { version: 1, reason: 'Not received' }));
  await sound();
});

// ---- claims, and the fees paid from them ----

const claimOf = {};
test('a claim sets the whole sum aside as a cost, once a student, and the student is on claim', async () => {
  no(await ada.post(`${S}/claims`, { studentId: id.O4 }), 422, 'VALIDATION_ERROR', 'basis');
  no(await ada.post(`${S}/claims`, { studentId: id.O4, basis: 'other', reason: '' }), 422, 'VALIDATION_ERROR', 'reason');
  assert.equal(ok(await ada.get(`${S}/claims/preview?studentId=${id.O4}`)).amount, '400000.00');
  claimOf.O4 = ok(await ada.post(`${S}/claims`, { studentId: id.O4, basis: 'died' }), 201);
  assert.equal(claimOf.O4.number, 'SCL-0001');
  no(await ben.post(`${S}/claims`, { studentId: id.O4, basis: 'died' }), 409, 'NOT_ELIGIBLE', 'studentId');
  no(await approve('claims', claimOf.O4.id, ada), 403, 'SAME_PERSON');
  const p = await page('claims', claimOf.O4.id);
  const both = await Promise.all([ben, cal].map((x) => x.post(`${S}/claims/${claimOf.O4.id}/approve`, { version: p.version, seen: p.seen })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  done.push(['claims', claimOf.O4.id]);
  assert.deepEqual([await own('student_id', id.O4), await bal(acc.cost), (await student('O4')).status], ['-400000.00', '400000.00', 'on_claim']);
  await sound();
});

test('Claim Upload: every row checked, all or none, each approved on its own', async () => {
  const COLS = ['Reg_Number', 'Class', 'School', 'session', 'term'];
  const bad = ok(await send(ada, `${S}/claims/upload/check`, await book(COLS, [['Z1', 'JSS 1', 'Test Ojo', '2026/2027', 'Second Term'], ['O4', 'JSS 1', 'Test Ojo', '2026/2027', 'Second Term'], ['K2', 'Primary 1', 'Test Ojo', '2026/2027', '2'], ['K3', 'Primary 2', 'Test Kuje', '2026/2027', '2'], ['K4', 'Primary 1', 'Test Kuje', '', ''], ['K4', 'Primary 1', 'Test Kuje', '2026/2027', 'Third Term']])));
  assert.deepEqual(bad.rows.map((r) => r.wrong), [
    ['No student has this registration number.'], ['Opal Test already has a claim, SCL-0001. A student has one claim.'], ['The student is not at Test Ojo.'], ['The student is not in Primary 2.'], ['The session and term are needed.'],
    ['The registration number is twice in the file, first on row 6.', 'Third Term 2026/2027 was not started.'],
  ]);
  const good = await book(COLS, [['K2', 'Primary 1', 'Test Kuje', '2026/2027', 'Second Term'], ['K3', 'Primary 1', 'P01', '2026/2027', '2']]);
  no(await send(ada, `${S}/claims/upload`, good), 422, 'VALIDATION_ERROR', 'basis');
  assert.equal(ok(await send(ada, `${S}/claims/upload`, good, { basis: 'other', reason: 'The sponsor cannot pay' }), 201).saved, 2);
  assert.equal(ok(await send(ada, `${S}/claims/upload`, good, { basis: 'other', reason: 'The sponsor cannot pay' }), 201).saved, 0, 'the same file twice adds nothing');
  const list = (await ada.get(`${S}/claims`)).body.data;
  for (const reg of ['K2', 'K3']) { claimOf[reg] = list.find((c) => c.regNumber === reg); }
  no(await approve('claims', claimOf.K2.id, cal), 403, 'OWN_RECORD');
  await posted('claims', claimOf.K2.id);
  await posted('claims', claimOf.K3.id);
  assert.equal(await bal(acc.cost), '800000.00');
  await sound();
});

const pay = async (schoolId, more = {}) => { const p = ok(await ada.get(`${S}/deductions/preview?schoolId=${schoolId}`)); return ada.post(`${S}/deductions`, { schoolId, voucher: p.voucher, total: p.totals.toPay, ...more }); };
test('a school’s fees are paid from its claims, each student’s once a term', async () => {
  const p = ok(await ada.get(`${S}/deductions/preview?schoolId=${kuje}`));
  assert.deepEqual([p.voucher, p.rows.map((r) => [r.regNumber, r.left, r.fee, r.toPay, r.why])], ['SWS-PV-0001', [['K2', '200000.00', '120000.00', '120000.00', ''], ['K3', '200000.00', '120000.00', '120000.00', '']]]);
  no(await pay(kuje, { voucher: '' }), 422, 'VALIDATION_ERROR', 'voucher');
  no(await pay(kuje, { total: '1.00' }), 409, 'WHAT_IS_POSTED_CHANGED');
  const both = await Promise.all([1, 2].map(() => ada.post(`${S}/deductions`, { schoolId: kuje, voucher: 'SWS-PV-0001' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 422]);
  const d = both.find((r) => r.status === 201).body.data.id;
  no(await pay(kuje), 409, 'NOTHING_TO_PAY');
  no(await approve('deductions', d, ada), 403, 'SAME_PERSON');
  no(await approve('deductions', d, cal), 403, 'OWN_RECORD');
  await posted('deductions', d);
  await posted('deductions', ok(await pay(ojo), 201).id);
  assert.deepEqual([await own('student_id', id.K2), await own('student_id', id.K3), await own('student_id', id.O4), await bal(w.acc.bankB)], ['-80000.00', '-80000.00', '-249999.50', '-382400.25']);
  no(await ada.post(`${S}/deductions`, { schoolId: ojo, voucher: 'sws-pv-0001' }), 422, 'VALIDATION_ERROR', 'voucher');
  await sound();
});

test('Reimbursement Upload never takes more than is left, what waits counted', async () => {
  const COLS = ['Reg_Number', 'Class', 'School', 'Amount', 'Remark'];
  const bad = ok(await send(ada, `${S}/deductions/upload/check`, await book(COLS, [['K2', '', '', '80000.01', ''], ['K4', '', '', '10', ''], ['K3', '', '', '0', ''], ['Z1', '', '', '5', '']])));
  assert.deepEqual(bad.rows.map((r) => r.wrong), [['Only ₦80,000.00 is left of the claim.'], ['The student has no claim.'], ['Give an amount above zero.'], ['No student has this registration number.']]);
  const good = await book(COLS, [['K3', 'Primary 1', 'Test Kuje', '79,999.99', 'Books']]);
  const first = ok(await send(ada, `${S}/deductions/upload`, good, { voucher: 'RE/1' }), 201);
  assert.deepEqual(ok(await send(ada, `${S}/deductions/upload/check`, good)).rows[0].wrong, ['Only ₦0.01 is left of the claim.']);
  await posted('deductions', first.id);
  assert.equal(await own('student_id', id.K3), '-0.01');
  await reverse('deductions', first.id);
  done.pop();
  assert.equal(await own('student_id', id.K3), '-80000.00');
  await sound();
});

// ---- the next term, at another amount, in the next month ----

test('a month that is closed takes nothing, and the new month does; the amount of the term’s own month is charged', async () => {
  const { id: amounts } = ok(await ada.post(`${S}/amounts`, { kind: 'charge', from: '202701', primary: '600', secondary: '1200' }), 201);
  ok(await ben.post(`${S}/amounts/${amounts}/approve`));
  no(await ada.post(`${S}/terms`, { starts: '2026-12-01' }), 422, 'VALIDATION_ERROR', 'starts');
  const t = await term('2027-01-10');
  const before = (await page('terms', t)).waiting;
  assert.deepEqual([before.label, before.charged, before.total, before.held, before.toPay], ['Third Term 2026/2027', 7, '7200.00', { students: 2, total: '1100.25' }, '6099.75']);
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [w.funds.b]);
  no(await ben.post(`${S}/terms/${t}/approve`, { version: before.version, seen: before.seen }), 409, 'PERIOD_NOT_OPEN');
  await openMonth('202701');
  no(await ben.post(`${S}/terms/${t}/approve`, { version: before.version, seen: before.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  await posted('terms', t);
  assert.deepEqual([await own('school_id', ojo), await own('school_id', kuje), await bal(acc.premium), await bal(acc.held)], ['5899.75', '2700.00', '-15200.00', '-1000.00']);
  // one move from a term, ever
  await assert.rejects(db.query("INSERT INTO school_terms (session, term, starts_on, kind, from_term_id, status, live_session, live_from_id, waiting_one) VALUES ('2027/2028', 2, '2027-02-01', 'term', ?, 'waiting', '2027/2028', ?, 1)", [done[0][1], done[0][1]]), /uq_school_terms_from/);
  await sound();
});

test('nothing waits and every charge is paid or recorded before a new session, which moves the classes and lets the last ones go', async () => {
  no(await ada.post(`${S}/terms`, { starts: '2027-02-10' }), 409, 'CHECKS_FAIL');
  for (const s of [ojo, kuje]) ok(await ada.post(`${S}/payments/defaulters`, { schoolId: s, reason: 'Nothing came' }));
  await posted('deductions', ok(await pay(ojo), 201).id); // O4: 150,000.50 more
  const k = ok(await ada.get(`${S}/deductions/preview?schoolId=${kuje}`));
  assert.deepEqual(k.rows.map((r) => [r.regNumber, r.toPay, r.why]), [['K2', '80000.00', 'Only what is left of the claim is taken.'], ['K3', '80000.00', 'Only what is left of the claim is taken.']]);
  // K3 leaves with 80,000 left: it stands, and no fee is taken for one who left
  ok(await ada.post(`${S}/students/${id.K3}/status`, { version: (await student('K3')).version, to: 'left', on: today, reason: 'suspended' }));
  await posted('deductions', ok(await pay(kuje), 201).id);
  assert.deepEqual([await own('student_id', id.K2), await own('student_id', id.K3), await own('student_id', id.O4)], ['0.00', '-80000.00', '-99999.00']);
  assert.equal(ok(await ada.get(`${S}/claims/${claimOf.K2.id}`)).usedUp, true);

  const t = await term('2027-02-10');
  const p = (await page('terms', t)).waiting;
  assert.deepEqual([p.job, p.label, p.moved, p.graduated, p.charged, p.total], ['New Session Processing', 'First Term 2027/2028', 7, 2, 6, '6000.00']);
  assert.deepEqual(p.classes, [{ from: 'Primary 1', to: 'Primary 2', students: 2 }, { from: 'Primary 6', to: 'Leaves: Graduated', students: 1 }, { from: 'JSS 1', to: 'JSS 2', students: 5 }, { from: 'SS 3', to: 'Leaves: Graduated', students: 1 }]);
  await openMonth('202702');
  await posted('terms', t);
  const [o1, o4, k2] = [await student('O1'), await student('O4'), await student('K2')];
  assert.deepEqual([o1.status, o1.leftReason, o1.class, o4.status, o4.class, k2.status, k2.class], ['left', 'Graduated', 'SS 3', 'on_claim', 'JSS 2', 'active', 'Primary 2']);
  assert.deepEqual(o1.history[0].what, 'Status changed from Active to Inactive');
  // the third fee brings the claim to exactly nil; nothing is left to take after it
  await posted('deductions', ok(await pay(ojo), 201).id);
  assert.equal(await own('student_id', id.O4), '0.00');
  assert.deepEqual(ok(await ada.get(`${S}/claims/of/${id.O4}`)).paid.map((r) => [r.termLabel, r.amount]), [['Second Term 2026/2027', '150000.50'], ['Third Term 2026/2027', '150000.50'], ['First Term 2027/2028', '99999.00']]);
  no(await pay(kuje), 409, 'NOTHING_TO_PAY');
  // bank: 7,600.25 - 120,000 x 2 - 150,000.50 x 2 - 80,000 - 99,999
  assert.deepEqual(await books(), { bank: '-712399.75', ojo: '10699.75', kuje: '3900.00', premium: '-21200.00', held: '-1000.00', cost: '800000.00' });
  await sound();
});

test('what the pages, the paper and Excel say', async () => {
  // assets: -712,399.75 + 10,699.75 + 3,900.00; owed: K3's 80,000.00 and 1,000.00 held; 21,200.00 of premiums less 800,000.00 of claims
  const position = await statements.balanceSheet((await db.query('SELECT id, code, name FROM funds WHERE id = ?', [w.funds.b]))[0], { upTo: '202702' });
  assert.deepEqual(position.sections.map((g) => g.total[0].amount), ['-697800.00', '81000.00', '-778800.00']);
  const found = ok(await ada.get(`${S}/find?q=O4`));
  assert.deepEqual(found.rows.map((x) => [x.regNumber, x.school, x.status]), [['O4', 'Test Ojo', 'Active']]);
  const onClaim = (await ada.get(`${S}/students?tab=claim&sort=reg`)).body;
  assert.deepEqual([onClaim.data.map((x) => [x.regNumber, x.claimLeft]), onClaim.meta.claimLeft], [[], '0.00']);
  const o = ok(await ada.get(`${S}/overview`));
  assert.deepEqual([o.money.due, o.money.received, o.money.leftOfClaims, o.counts.onClaim, o.money.term.label], ['6000.00', '0.00', '80000.00', 0, 'First Term 2027/2028']);
  const r = ok(await ada.get(`${S}/reports/students/${id.O2}`));
  assert.deepEqual([r.charges.map((c) => [c.termLabel, c.amount, c.paid]), r.totals.owed], [[['Second Term 2026/2027', '1000.00', '1000.00'], ['Third Term 2026/2027', '1200.00', '600.25'], ['First Term 2027/2028', '1200.00', '0.00']], '1799.75']);
  for (const url of [`payments/schedule/print?schoolId=${ojo}`, `payments/differences/print?upload=${up}`, 'payments/defaulters/print', 'claims/print', `claims/of/${id.O4}/print`, `reports/students/${id.O2}/print`]) {
    const p = await ada.get(`${S}/${url}`);
    assert.deepEqual([p.status, p.type, p.body.subarray(0, 4).toString()], [200, 'application/pdf', '%PDF'], url);
  }
  const wb = await ada.get(`${S}/payments/schedule/export?schoolId=${ojo}`);
  const sheet = await excel.readUpload(wb.body, [{ key: 'reg', header: 'REG_NUMBER', required: true }, { key: 'amount', header: 'AMOUNT', required: true }]);
  assert.ok(sheet.rows.some((x) => x.data.reg === 'O2' && x.data.amount === '1200.00' || x.data.reg === 'O2' && x.data.amount === '1200'), JSON.stringify(sheet.rows));
  for (const url of ['payments/differences/export', 'payments/defaulters/export', 'claims/export', 'payments/template', 'claims/template', 'deductions/template']) assert.equal((await ada.get(`${S}/${url}`)).status, 200, url);
  const [d] = await db.query('SELECT document_id AS id FROM school_uploads WHERE id = ?', [up]);
  assert.deepEqual(ok(await ada.get(`${S}/documents/${d.id}`)), { label: 'Payment Update: SWS-UP-2612-01', href: `school/payments/${up}` });
});

test('the check names a difference, whichever side it is on', async () => {
  const [c] = await db.query("SELECT id, account_id FROM school_charges WHERE student_id = ? AND paid = 0 AND is_live = 1 ORDER BY id DESC LIMIT 1", [id.K4]);
  await db.query('UPDATE school_charges SET paid = 0.01 WHERE id = ?', [c.id]);
  const says = (await check()).differences.map((d) => d.says);
  assert.equal(says.length, 2, JSON.stringify(says));
  assert.match(says[0], /Premiums Due: Test Kuje: the ledger has 3900\.00 and the school’s records 3899\.99, a difference of 0\.01\./);
  await db.query('UPDATE school_charges SET paid = 0 WHERE id = ?', [c.id]);
  await sound();
});

// ---- all of it undone, the last first ----

test('what is not the last is not reversed, and a reversal may be refused', async () => {
  const claim = await page('claims', claimOf.O4.id, ada);
  no(await ada.post(`${S}/claims/${claim.id}/reversal`, { version: claim.version, reason: 'x' }), 409, 'NOT_THE_LAST');
  const first = done.find(([p]) => p === 'deductions')[1];
  no(await ada.post(`${S}/deductions/${first}/reversal`, { version: (await page('deductions', first)).version, reason: 'x' }), 409, 'NOT_THE_LAST');
  const now = ok(await ada.get(`${S}/terms`));
  assert.match(now.can.blocked, /1 fee deduction of this term still stands/);
  const last = done[done.length - 1][1];
  ok(await ada.post(`${S}/deductions/${last}/reversal`, { version: (await page('deductions', last)).version, reason: 'Wrong voucher' }));
  no(await ada.post(`${S}/deductions/${last}/reversal/reject`, { version: (await page('deductions', last)).version, reason: 'x' }), 403, 'SAME_PERSON');
  ok(await ben.post(`${S}/deductions/${last}/reversal/reject`, { version: (await page('deductions', last)).version, reason: 'It is right' }));
  assert.equal((await page('deductions', last)).refused.reason, 'It is right');
  await sound();
});

test('each is reversed by the opposite entry, from the last to the first, and nothing stands after it', async () => {
  // K3 comes back, on claim still
  ok(await ada.post(`${S}/students/${id.K3}/status`, { version: (await student('K3')).version, to: 'back', on: today, reason: 'Taken back' }));
  assert.equal((await student('K3')).status, 'on_claim');
  while (done.length) {
    const [path, of] = done.pop();
    if (path === 'terms' && done.length) {
      // a class changed after the move would be lost: it is named, and put back by hand first
      const s = await student('O2');
      if (s.class === 'JSS 2') {
        await db.query('UPDATE school_students SET class_id = ? WHERE id = ?', [cls['JSS 3'], id.O2]);
        const t = ok(await ada.get(`${S}/terms`)).history.find((x) => x.id === of);
        no(await ada.post(`${S}/terms/${of}/reversal`, { version: t.version, reason: 'x' }), 409, 'NOT_THE_LAST');
        await db.query('UPDATE school_students SET class_id = ? WHERE id = ?', [cls['JSS 2'], id.O2]);
      }
    }
    await reverse(path, of);
    await sound();
  }
  assert.deepEqual(await books(), { bank: '0.00', ojo: '0.00', kuje: '0.00', premium: '0.00', held: '0.00', cost: '0.00' });
  const all = await Promise.all(Object.keys(id).map(student));
  assert.deepEqual(all.map((s) => [s.regNumber, s.status, s.class]), [
    ['O1', 'active', 'SS 3'], ...['O2', 'O3', 'O4', 'O5', 'O6'].map((r) => [r, 'active', 'JSS 1']), ['K1', 'active', 'Primary 6'], ...['K2', 'K3', 'K4'].map((r) => [r, 'active', 'Primary 1']),
  ]);
  const o = ok(await ada.get(`${S}/terms`));
  assert.deepEqual([o.now, o.history.every((t) => t.status === 'reversed')], [null, true]);
  const [n] = await db.query("SELECT COUNT(*) AS n, SUM(status = 'reversed') AS reversed FROM documents WHERE kind = 'school'");
  assert.equal(String(n.n), String(n.reversed));
});

test('a term reversed can be started again, and the file it had taken in once more', async () => {
  await posted('terms', await term('2026-12-01', { session: '2026/2027', term: 2 }));
  const r = ok(await send(ada, `${S}/payments/uploads`, await book(PAY, OJO), { schoolId: ojo }), 201);
  assert.equal(r.ok, true);
  const u = await page('payments/uploads', r.id, ada);
  ok(await ada.post(`${S}/payments/uploads/${r.id}/aside`, { version: u.version, reason: 'The wrong file' }));
  assert.equal(ok(await send(ada, `${S}/payments/uploads`, await book(PAY, OJO), { schoolId: ojo }), 201).ok, true);
  await sound();
});

test('what stood before the program comes in with no posting, and the opening balances must hold it', async () => {
  const actor = w.people.enter;
  await ledger.transaction(async (tx) => {
    await bringIn.claim(tx, actor, { studentId: id.K3, reason: 'In the old records', amount: '200000.00', usedBefore: '150000.25' });
    const old = await bringIn.term(tx, actor, { session: '2026/2027', term: 1, startsOn: '2026-09-08', current: false });
    await bringIn.charges(tx, actor, { termId: old.id, rows: [{ studentId: id.K4, amount: '500.00', paid: '100.00', defaulter: { on: '2026-10-01', reason: 'In the old records' } }] });
  });
  const open = await bringIn.toOpen();
  assert.deepEqual(open.find((a) => a.name.includes('K3')).credit, '49999.75');
  const says = (await check()).differences.map((d) => d.says);
  assert.equal(says.length, 2, JSON.stringify(says));
  assert.ok(says.some((s) => s.includes('0.00 and the school’s records 49999.75')));
  // the opening balances themselves are another package's; here a document stands for them
  const accountOf = (name) => open.find((a) => a.name.includes(name));
  const kujeOwes = accountOf('Test Kuje');
  await ledger.transaction(async (tx) => {
    await require('../../src/modules/documents/documents.service').createPosted(tx, w.people.approve, { fundId: w.funds.b, kind: 'opening', date: today, reference: 'OPEN', narration: 'Opening balances', sourceKey: 'test:opening', enteredBy: actor.userId, enteredAt: '2027-02-28 10:00:00', lines: [
      { accountId: kujeOwes.accountId, debit: '400.00', credit: '0.00', memo: '' }, { accountId: accountOf('K3').accountId, debit: '0.00', credit: '49999.75', memo: '' }, { accountId: w.acc.surplus, debit: '49599.75', credit: '0.00', memo: '' }] });
  });
  await sound();
  const c = (await ada.get(`${S}/claims?q=K3`)).body.data.find((x) => x.origin === 'brought');
  no(await ada.post(`${S}/claims/${c.id}/reversal`, { version: c.version || 1, reason: 'x' }), 409, 'NOT_THE_LAST');
});

test('the tables themselves keep one person from doing both, one claim a student and one term at a time', async () => {
  await assert.rejects(db.query("UPDATE school_terms SET decided_by = entered_by WHERE status = 'current'"), /ck_school_terms_two/);
  await assert.rejects(db.query("UPDATE school_claims SET amount = 1 WHERE status = 'granted'"), /ck_school_claims_sums/);
  await assert.rejects(db.query('UPDATE school_charges SET paid = amount + 0.01 WHERE is_live = 1'), /ck_school_charges_sums/);
  await assert.rejects(db.query("INSERT INTO school_claims (number, student_id, school_id, class_id, basis, reason, amount, live_student_id) SELECT 'SCL-9999', student_id, school_id, class_id, 'other', 'x', 1, student_id FROM school_claims WHERE status = 'granted' LIMIT 1"), /uq_school_claims_live/);
});
