'use strict';

/*
 * The load of the old books (scripts/import) from files, over the made-up rows of tests/fixtures/old-books.js, with what must
 * come of each row written out by hand: tried, loaded, loaded again, and again after each approval of a second person, until
 * the school's, the loans' and the ledger's checks agree. tests/db/old-books-differs.test.js has what stops it.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('node:child_process');
const h = require('./harness').open('oldbooks');
const { start, EVERY } = require('./api');
const made = require('../fixtures/old-books');
const F = require('../fixtures/old-books-folder');
const load = require('../../scripts/import/load');
const clock = require('../../src/shared/clock');
const { BROUGHT } = require('../../src/shared/old-records');
const bringIn = require('../../src/modules/school/bring-in');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
const ROOT = path.join(__dirname, '..', '..');
const FUNDS = { 1300: 'ALP', 1410: 'GEN', 1420: 'NAV', 1510: 'ALP', 1530: 'BET', 3200: 'SCH', 1470: 'ALP', AB12: 'ALP', 1480: 'ALP', 1490: 'XXXX', 1495: 'ALP' };
let w; let app; let ada; let ben; let folder; let before;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const one = async (sql, params = []) => (await db.query(sql, params))[0];
const studentOf = async (n) => one('SELECT * FROM school_students WHERE reg_key = ?', [`MU/${String(n).padStart(4, '0')}`]);

/** A command as a person runs it: { code, screen }, where the screen is everything it wrote. */
const command = (name, args) => new Promise((resolve) => {
  const p = spawn(process.execPath, [path.join(ROOT, 'scripts', 'import', 'index.js'), name, ...args], { cwd: ROOT, env: process.env });
  let screen = '';
  p.stdout.on('data', (d) => { screen += d; }); p.stderr.on('data', (d) => { screen += d; });
  p.on('close', (code) => resolve({ code, screen }));
});
/** Runs the load here: { screen, rows, added }. */
async function run(keep = true, as = 'ada') {
  const lines = [];
  const r = await load.run({ folder, username: as, keep, say: (l) => lines.push(l) });
  const { rows } = await F.list(folder, `${keep ? 'load' : 'try'}-${clock.today()}.xlsx`);
  return { ...r, screen: lines.join('\n'), rows, added: rows.filter((x) => x.result === 'Added').map((x) => `${x.what} ${x.number}`.trim()) };
}
const told = (rows, result) => rows.filter((r) => r.result === result && r.step !== 'Left Behind').map((r) => `${r.what} ${r.number}`.trim()).sort();
const why = (rows, result, what, number) => rows.filter((r) => r.result === result && r.what === what && r.number === number).map((r) => r.why).join(' / ');
/** No name, number or amount of anybody in the old books. */
function nothingOfAPerson(text) {
  const t = made.books().tables;
  const words = [
    ...t.sr_StudentRecord.flatMap((s) => [s.Reg_Number, s.Surname, s.FirstName, s.ClaimAmount && s.ClaimAmount.slice(0, -5)]), ...t.sr_ParentRecord.flatMap((p) => [p.Reg_Number, p.Surname, p.OtherNames]),
    ...t.sr_GuardianRecord.flatMap((g) => [g.Surname, g.OtherNames, g.PhoneNumber]), ...t.sr_SchoolFeeTB.map((f) => f.Amount.slice(0, -3)), 'HIDDEN',
  ].filter((x) => x && x.length > 2 && x !== 'nil' && x !== '0');
  const said = words.filter((x) => new RegExp(`(^|[^\\w])${x.replace(/[^\w]/g, '\\$&')}([^\\w]|$)`, 'i').test(text));
  assert.deepEqual(said, []);
}

test.before(async () => {
  await h.create();
  w = await h.world();
  await F.seed(db);
  await db.query("INSERT INTO ref_bank (name, code, sort_order) VALUES ('Named Before', '058', 1), ('Other Code Bank', '071', 2), ('Second Made-up Bank', '044', 3)");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.b, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.b, may: EVERY });
  folder = F.empty();
  await F.put(folder, made.books(), FUNDS);
  before = await F.sizes(db);
});
test.after(async () => { F.remove(folder); await app.stop(); await h.drop(); });

test('a folder in the repository, one that others can open, and nobody named: refused before anything is read', async () => {
  const inside = path.join(ROOT, 'storage', 'old');
  for (const name of ['read', 'try', 'load']) {
    const r = await command(name, ['--folder', inside, '--as', 'ada']);
    assert.deepEqual([r.code, /inside the repository/.test(r.screen)], [1, true], r.screen);
  }
  assert.equal(fs.existsSync(inside), false);
  // by a link from outside too
  const link = path.join(folder.dir, 'link');
  fs.symlinkSync(ROOT, link);
  assert.match((await command('read', ['--folder', path.join(link, 'old')])).screen, /inside the repository/);
  fs.unlinkSync(link);
  const open = F.empty();
  fs.chmodSync(open.dir, 0o755);
  assert.match((await command('try', ['--folder', open.dir, '--as', 'ada'])).screen, /Others on this computer can open that folder/);
  F.remove(open);
  assert.match((await command('try', ['--folder', folder.dir])).screen, /Say who runs it/);
  assert.match((await command('try', ['--folder', folder.dir, '--as', 'nobody'])).screen, /Say who runs it/);
  assert.match((await command('try', [])).screen, /Say which folder/);
});

test('a try says what would come of every row, shows counts alone and keeps nothing', async () => {
  const r = await command('try', ['--folder', folder.dir, '--as', 'ada']);
  assert.equal(r.code, 0, r.screen);
  assert.match(r.screen, /Nothing was kept/);
  nothingOfAPerson(r.screen);
  assert.deepEqual(await F.sizes(db), before);

  const { rows } = await F.list(folder, `try-${clock.today()}.xlsx`);
  assert.deepEqual(told(rows, 'Stops the Load'), []);
  const S = (...n) => n.map((x) => `Student MU/${String(x).padStart(4, '0')}`);
  const C = (...n) => n.map((x) => `Claim MU/${String(x).padStart(4, '0')}`);
  assert.deepEqual(told(rows, 'Refused'), [
    'Rank 6', 'Rank 7', 'Bank 099', 'State ZZ', 'Local Government Q01', 'Local Government Q02', 'Local Government L08',
    'Balance Sheet Line D1', 'Balance Sheet Line D1', 'Balance Sheet Line E-1', 'Main Account 1470', 'Main Account 1480', 'Main Account 1480', 'Main Account 1490', 'Main Account 1495', 'Main Account AB12',
    'Account 1300-0003', 'Account 1300-0003', 'Account 1300-0009', 'Account 1410-12', 'Account 1420-0001', 'Account 1470-0001', 'Account 1510-0001',
    'Loan Type 30', 'Interest Rate 20', 'Interest Rate 30', 'Interest Rate 40', 'Interest Rate 40', 'Interest Rate 50', 'Interest Rate 77', 'Limits by Rank 40', 'Limits by Rank 77',
    'School T21', 'School S02', 'Class 13', 'School Fee 4', 'School Fee 5', 'School Fee 7', 'School Fee 8', 'Guardian 2',
    'Student mu/ 0006', ...S(6, 10, 19, 20, 22), ...C(16, 17, 21, 99),
  ].sort());
  assert.deepEqual(told(rows, 'Waits'), ['Loan Type 50', 'Interest Rate 10', 'Interest Rate 10', 'Interest Rate 20', 'Limits by Rank 10', 'Limits by Rank 20', 'Parent', 'Parent TT/1001', 'Parent TT/9999', ...C(11, 12, 13, 14)].sort());
  assert.deepEqual(told(rows, 'Differs'), ['Bank 055', 'Bank 058', 'Bank 070', 'State ABJ', 'State NA', 'Local Government L07', 'Sub Type 4', 'Main Account 1420', 'Interest Rate 10', 'Interest Rate 20', 'School S01', 'School PX9', ...C(15)].sort());
  assert.deepEqual(told(rows, 'Not Brought In'), ['Rank 23', 'Account Type 1', 'Account Type 2', 'Sub Type Z', 'Main Account 1460', 'Account 1460-0001', 'Members’ Accounts 1510', 'Members’ Accounts 1530', 'Fee of a Class 1', 'School Fee 3', 'School Fee 6', 'Session and Term', 'Parent'].sort());
  assert.deepEqual(told(rows, 'Added'), [
    'Rank 5', 'Bank 011', 'Bank 055', 'Bank', 'State XX', 'Local Government L07', 'Local Government L07', 'Balance Sheet Line A1', 'Balance Sheet Line A2', 'Balance Sheet Line A3', 'Balance Sheet Line C1',
    'Main Account 1300', 'Main Account 1410', 'Main Account 1420', 'Main Account 1510', 'Main Account 1530', 'Main Account 3200', 'Account 1300-0001', 'Account 1300-0002', 'Account 1410-0007', 'Account 3200-0001',
    'Loan Type 10', 'Loan Type 20', 'Loan Type 40', 'School T20', 'School Fee 1', 'School Fee 2', 'Guardian 1', 'Guardian 3', ...S(1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 21, 23),
  ].sort());
  assert.deepEqual(told(rows, 'There Already'), [
    'Rank 1', 'Rank 2', 'Rank 3', 'Rank 4', 'Rank 21', 'Rank 22', 'Bank 044', 'Bank 058', 'Bank 070', 'State LA', 'State NA', 'State ABJ', 'State RI', 'Local Government L01', 'Local Government N01', 'Sub Type 1',
    'School S01', 'School PX9', ...Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`), 'Parent tt 1000',
  ].sort());
  // what stays behind is counted and says why
  const behind = rows.filter((r2) => r2.step === 'Left Behind');
  assert.ok(behind.length === 14 && behind.every((r2) => r2.result === 'Not Brought In' && /^\d+ in the old books\. .+\.$/.test(r2.why)));
  // every refused, waiting and differing row has a reason in words
  assert.ok(rows.filter((r2) => ['Refused', 'Waits', 'Differs', 'Not Brought In'].includes(r2.result)).every((r2) => /\S \S+ \S/.test(r2.why)));
  assert.match(why(rows, 'Refused', 'School', 'S02'), /Here the code S02 is NNSS Abeokuta/);
  assert.match(why(rows, 'Differs', 'Bank', '058'), /Here this code is Named Before/);
});

test('loaded: each record by the pages’ rules, saying where it is from and who ran it, and nothing posted', async () => {
  const r = await run();
  assert.deepEqual([r.kept, r.stops, r.failed], [true, 0, false]);
  nothingOfAPerson(r.screen);

  // lists: what was here stays as it was
  assert.deepEqual(await db.query("SELECT name, code, branch FROM ref_bank ORDER BY id"), [
    { name: 'Named Before', code: '058', branch: null }, { name: 'Other Code Bank', code: '071', branch: null }, { name: 'Second Made-up Bank', code: '044', branch: null },
    { name: 'First Made-up Bank', code: '011', branch: null }, { name: 'Third Made-up Bank', code: '055', branch: null }, { name: 'Made-up Microfinance', code: null, branch: null },
  ]);
  assert.deepEqual(await one("SELECT name, code, sort_order FROM ref_rank WHERE code = 'FLAGCADET'"), { name: 'Flag Cadet', code: 'FLAGCADET', sort_order: 23 });

  // the chart keeps its numbers, and each main account its fund: five of them
  assert.deepEqual((await db.query("SELECT old_key, fund_code FROM old_records WHERE kind = 'main' ORDER BY old_key")).map((m) => [m.old_key, m.fund_code]), [['1300', 'ALP'], ['1410', 'GEN'], ['1420', 'NAV'], ['1510', 'ALP'], ['1530', 'BET'], ['3200', 'SCH']]);
  assert.deepEqual(await db.query("SELECT a.code, a.serial, a.name, m.kind, l.code AS line FROM accounts a JOIN main_accounts m ON m.id = a.main_id JOIN balance_sheet_lines l ON l.id = m.balance_sheet_line_id WHERE m.code IN ('1300', '1410', '1510', '3200') ORDER BY a.code"), [
    { code: '1300-0001', serial: 1, name: 'First Made-up Bank, Apapa', kind: 'Bank', line: 'A1' }, { code: '1300-0002', serial: 2, name: 'SECOND MADE-UP BANK', kind: 'Bank', line: 'A1' },
    { code: '1410-0007', serial: 7, name: 'Treasury Bills', kind: 'GL Account', line: 'A2' }, { code: '3200-0001', serial: 1, name: 'General Capital', kind: 'GL Account', line: 'C1' },
  ]);

  // schools and fees
  assert.deepEqual(await one("SELECT h.name, h.level, h.address, h.city, h.local_government, h.strength, s.name AS state FROM school_schools h JOIN ref_state s ON s.id = h.state_id WHERE h.code = 'T20'"), { name: 'NNSS Made-up Town', level: 'secondary', address: '1 Made-up Road', city: 'OJO', local_government: null, strength: 350, state: 'Rivers' });
  assert.deepEqual(await db.query('SELECT session, term, level, parent_status, boarding, amount FROM school_fees ORDER BY id'), [
    { session: '2022/2023', term: 1, level: 'secondary', parent_status: 'Officers', boarding: 'boarding', amount: '110000.50' }, { session: '2022/2023', term: 1, level: 'primary', parent_status: 'Ratings', boarding: 'day', amount: '25000.00' },
  ]);

  // students: the number kept, the upload's rules, and nobody linked by a guess
  const s1 = await studentOf(1);
  assert.deepEqual([s1.reg_number, s1.full_name, s1.gender, s1.age_given, s1.age_given_on, s1.boarding, s1.enrolled_on, s1.member_id, s1.old_parent_name, s1.status], ['MU/0001', 'Surname1 First1 Middle', 'female', 12, clock.today(), 'day', '2021-09-13', 1, null, 'active']);
  const [s2, s3, s4, s5, s9, s12, s18] = await Promise.all([2, 3, 4, 5, 9, 12, 18].map(studentOf));
  assert.deepEqual([s2.member_id, s2.old_parent_name], [null, 'Faraway Ada']);
  assert.deepEqual([s3.member_id, s3.old_parent_name], [null, 'Different Person']); // the number is another member's
  const keeper = await one("SELECT * FROM school_people WHERE surname = 'Keeper'");
  assert.deepEqual([s4.guardian_id, s4.given_status, keeper.is_guardian, keeper.is_parent, keeper.phone, keeper.email], [keeper.id, 'Civilians', 1, 0, '08030000001', null]);
  assert.deepEqual([s5.guardian_id, s5.old_parent_name], [null, null]);
  assert.deepEqual([s9.status, s9.left_on, s9.left_reason], ['left', '2023-07-21', 'graduated']);
  assert.ok(s12.guardian_id && s12.old_parent_name === 'Trader Bisi');
  assert.deepEqual([s18.phone, s18.email, s18.given_status], [null, null, 'Officers']);
  assert.equal((await one("SELECT COUNT(*) AS n FROM school_students WHERE status = 'on_claim'")).n, 0); // no claim is in yet
  const link = ok(await ada.get('/api/school/students?tab=link'));
  assert.deepEqual(link.map((s) => s.regNumber).sort(), [2, 3, 5, 7, 8, 11, 12, 13, 15, 16, 17, 18, 21, 23].map((n) => `MU/${String(n).padStart(4, '0')}`)); // 1 is linked, 4 has a guardian, 9 and 14 have left

  // a member whose payroll class is not known here gives no parental status, and the list says so
  assert.match(why(r.rows, 'Added', 'Student', 'MU/0001'), /^Linked to the member, whose payroll class is not known here yet: the parental status is Not Given until it is\.$/);

  // where it is from
  const history = await db.query('SELECT what, reason, happened_on FROM school_student_events WHERE student_id = ? ORDER BY id', [s9.id]);
  assert.deepEqual(history.map((e) => [e.what, e.reason, e.happened_on]), [[BROUGHT, null, '2021-09-13'], ['Status changed from Active to Inactive', `Graduated. ${BROUGHT}`, '2023-07-21']]);
  assert.ok((await db.query('SELECT what FROM school_student_events WHERE student_id = ?', [s1.id])).some((e) => e.what === 'Parent linked to MEMBER1 Test'));
  const trail = await db.query("SELECT username, table_name, record_id, changes FROM audit_trail WHERE id > ? AND username = 'ada' AND action = 'INSERT'", [0]);
  const text = (t) => JSON.stringify(t.changes);
  for (const [table, record] of [['main_accounts', '1410'], ['accounts', '1410-0007'], ['balance_sheet_lines', 'A1'], ['loan_types', '10'], ['school_schools', 'T20'], ['school_students', 'Old books']]) {
    const t = trail.find((x) => x.table_name === table && x.record_id === record);
    assert.ok(t && text(t).includes(BROUGHT), `${table} ${record}`);
  }
  assert.deepEqual(trail.filter((t) => t.table_name === 'old_records').map((t) => t.record_id), ['Lists', 'Chart', 'Loan Types', 'Schools and Fees', 'Students']);
  const waiting = ok(await ben.get('/api/loans/types')).changes.find((c) => c.code === '10');
  assert.deepEqual([waiting.origin, waiting.own, waiting.enteredBy.name.length > 0], [BROUGHT, false, true]);
  assert.equal((await F.sizes(db)).ledger_entries, before.ledger_entries);
  assert.equal((await F.sizes(db)).documents, before.documents);
});

test('loaded again it adds nothing, even after a person has put records right', async () => {
  const s2 = await studentOf(2);
  const next = await one("SELECT id FROM school_classes WHERE name = 'Primary 3'");
  await db.query("UPDATE school_students SET member_id = 3, old_parent_name = NULL, class_id = ?, full_name = 'Surname2 Put Right', first_name = 'Put Right' WHERE id = ?", [next.id, s2.id]);
  await db.query("UPDATE accounts SET name = 'Treasury Bills, All' WHERE code = '1410-0007'");
  await db.query("DELETE FROM ref_bank WHERE name = 'Made-up Microfinance'");
  const then = await F.sizes(db);
  const r = await run();
  assert.deepEqual([r.kept, r.stops, r.added], [true, 0, []]);
  assert.deepEqual(await F.sizes(db), then);
  assert.match(why(r.rows, 'Not Brought In', 'Bank', ''), /taken away here since/);
  const now = await studentOf(2);
  assert.deepEqual([now.member_id, now.class_id, now.first_name], [3, next.id, 'Put Right']);
});

const approve = async (kind, id) => ok(await ben.post(`/api/loans/types/${kind}/${id}/approve`));
test('a second person approves the loan types, and each run brings what could not come before', async () => {
  const types = async () => ok(await ben.get('/api/loans/types'));
  let t = await types();
  assert.deepEqual(t.changes.map((c) => c.code).sort(), ['10', '20', '40']);
  assert.equal((await ada.post(`/api/loans/types/types/${t.changes[0].id}/approve`)).body.error.code, 'SAME_PERSON');
  for (const c of t.changes.filter((x) => x.code !== '40')) await approve('types', c.id);
  ok(await ben.post(`/api/loans/types/types/${t.changes.find((x) => x.code === '40').id}/reject`, { reason: 'Never used' }));

  let r = await run();
  assert.deepEqual(r.added.sort(), ['Interest Rate 10', 'Interest Rate 20', 'Limits by Rank 10', 'Limits by Rank 20']);
  assert.match(why(r.rows, 'Waits', 'Interest Rate', '10'), /one waits at a time/);
  assert.match(why(r.rows, 'There Already', 'Loan Type', '40'), /rejected/);
  t = await types();
  const welfare = t.types.find((x) => x.code === '10');
  assert.deepEqual(t.rates.filter((x) => x.typeId === welfare.id).map((x) => [x.rate, x.from, x.standing, x.origin]), [['6', '2010-01-01', 'waiting', BROUGHT]]); // the oldest first
  // by rank: the old numbers are a position, 2 for Ordinary Seaman and 22 for Retired; a rank the old books have no number for is 0
  const limit = async (code) => (await one("SELECT l.amount FROM loan_limits l JOIN loan_limit_sets s ON s.id = l.set_id JOIN ref_rank r ON r.id = l.rank_id WHERE s.type_id = ? AND r.code = ?", [welfare.id, code])).amount;
  assert.deepEqual([await limit('OS'), await limit('LTCDR'), await limit('FLAGCADET'), await limit('RETIRED'), await limit('ADM')], ['2000.00', '3000.00', '5000.00', '22000.00', '0.00']);
  assert.match(why(r.rows, 'Differs', 'Limits by Rank', '10'), /amount of rank 6 is left out.*no limit for .*Admiral/);

  for (const x of t.rates.filter((y) => y.standing === 'waiting')) await approve('rates', x.id);
  for (const s of t.waitingLimits) await approve('limits', s.id);
  r = await run();
  assert.deepEqual(r.added, ['Interest Rate 10']);
  t = await types();
  await approve('rates', t.rates.find((x) => x.standing === 'waiting').id);
  r = await run();
  assert.deepEqual(r.added, []);
  t = await types();
  assert.deepEqual([t.types.find((x) => x.code === '10').rate, t.types.find((x) => x.code === '20').rate], ['12', '6']); // the review's, not the type's 6 and 4
});

test('claims come in once the school’s accounts are approved: something left, used up, and of one who left', async () => {
  const line = (await one('SELECT id FROM balance_sheet_lines LIMIT 1')).id;
  const main = async (code, name) => (await db.query("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, 'GL Account', ?)", [code, name, line])).insertId;
  const account = async (mainId, serial, code) => (await db.query('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mainId, serial, code, `Made-up ${code}`])).insertId;
  const body = {
    fund: w.funds.b, bank: w.acc.bankB, due: await main('1440', 'Premiums Due'), claim: await main('2310', 'Claim Balances'), held: await account(await main('2390', 'Held'), 1, '2390-0001'),
    premium: await account(w.mains.income, 5, '4010-0005'), cost: await account(w.mains.expense, 5, '5010-0005'),
  };
  ok(await ben.post(`/api/school/accounts/${ok(await ada.post('/api/school/accounts', body), 201).id}/approve`));

  // a term charged this one before the claim came in: a person settles that first
  const s11 = await studentOf(11);
  const term = (await db.query("INSERT INTO school_terms (session, term, starts_on, kind, status, live_session) VALUES ('2026/2027', 1, '2026-09-08', 'first', 'past', '2026/2027')")).insertId;
  await db.query("INSERT INTO school_charges (term_id, student_id, school_id, account_id, amount) VALUES (?, ?, ?, ?, '1000.00')", [term, s11.id, s11.school_id, body.held]);
  let r = await run();
  assert.deepEqual(r.added.sort(), ['Claim MU/0012', 'Claim MU/0013', 'Claim MU/0014']);
  assert.match(why(r.rows, 'Refused', 'Claim', 'MU/0011'), /A term has charged the student since/);
  await db.query('DELETE FROM school_charges');
  await db.query('DELETE FROM school_terms');

  r = await run();
  assert.deepEqual(r.added, ['Claim MU/0011']);
  nothingOfAPerson(r.screen);
  const claimOf = async (n) => one('SELECT p.amount, p.used_before, p.status, p.origin, p.reason, s.status AS student FROM school_claims p JOIN school_students s ON s.id = p.student_id WHERE s.reg_key = ?', [`MU/00${n}`]);
  const dated = `${BROUGHT}, where it is of 04/10/2022`;
  assert.deepEqual(await claimOf(11), { amount: '200000.00', used_before: '0.00', status: 'granted', origin: 'brought', reason: dated, student: 'on_claim' }); // a row taken out again is not counted
  assert.deepEqual(await claimOf(12), { amount: '200000.00', used_before: '50000.00', status: 'granted', origin: 'brought', reason: dated, student: 'on_claim' });
  assert.deepEqual(await claimOf(13), { amount: '200000.00', used_before: '200000.00', status: 'granted', origin: 'brought', reason: BROUGHT, student: 'active' });
  assert.deepEqual(await claimOf(14), { amount: '400000.00', used_before: '0.00', status: 'granted', origin: 'brought', reason: dated, student: 'left' });
  assert.equal((await studentOf(15)).status, 'active'); // the old status is not believed
  const then = await F.sizes(db);
  assert.equal(then.ledger_entries, before.ledger_entries);
  assert.deepEqual((await run()).added, []);
  assert.deepEqual(await F.sizes(db), then);
});

test('with the opening balances the claims ask for, the three checks agree', async () => {
  const check = (name) => new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'scripts', name)], { cwd: ROOT, env: process.env });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ code, out }));
  });
  assert.equal((await check('school-check.js')).code, 1); // until then it names what is missing
  const open = await bringIn.toOpen();
  // 200,000 + (200,000 - 50,000) + nothing + 400,000 (one who left keeps what the old books show until a person ends it)
  const due = open.reduce((n, a) => n + BigInt(a.credit.replace('.', '')), 0n);
  const against = `${due / 100n}.00`;
  await ledger.transaction((tx) => require('../../src/modules/documents/documents.service').createPosted(tx, w.people.approve, { // eslint-disable-line global-require
    fundId: w.funds.b, kind: 'opening', date: '2026-12-28', reference: 'OPEN', narration: 'Opening balances', sourceKey: 'test:opening', enteredBy: w.people.enter.userId, enteredAt: new Date(),
    lines: [...open.map((a) => ({ accountId: a.accountId, debit: a.debit, credit: a.credit, memo: '' })), { accountId: w.acc.surplus, debit: against, credit: '0.00', memo: '' }],
  }));
  for (const name of ['school-check.js', 'ledger-check.js', 'loans-check.js']) {
    const r = await check(name);
    assert.equal(r.code, 0, `${name}: ${r.out}`);
  }
});
