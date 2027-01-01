'use strict';

/*
 * Members' balances and running loans out of payroll's history, from the files to the books (scripts/import/steps/claims-paid.js and
 * opening.js), over the rows of tests/fixtures/opening-cases.js. Every figure is worked out there or here by hand.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('node:child_process');
const ExcelJS = require('exceljs');
const h = require('./harness').open('openload');
const { start, EVERY } = require('./api');
const cases = require('../fixtures/opening-cases');
const P = require('../fixtures/payroll-history');
const F = require('../fixtures/old-books-folder');
const load = require('../../scripts/import/load');
const settled = require('../../scripts/import/history/settled');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const loansService = require('../../src/modules/loans/loans.service');
const claimsCheck = require('../../src/modules/claims/claims.check');

const { db } = h;
const TT = cases.number;
let w; let app; let ada; let ben; let folder; let before;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const MINE = ['Old Claims', 'Opening Balances'];
const ALL = { begins: '01/12/2026', unnamed: 'ALP=3010-0009' };

async function run(more = ALL, keep = true) {
  const lines = [];
  const r = await load.run({ folder, username: 'enter', keep, say: (l) => lines.push(l), ...more });
  const name = `${keep ? 'load' : 'try'}-${clock.today()}.xlsx`;
  const { rows, text } = await F.list(folder, name);
  return { ...r, name, screen: lines.join('\n'), text, rows: rows.filter((x) => MINE.includes(x.step)) };
}
const told = (rows, result) => rows.filter((r) => r.result === result).map((r) => `${r.what} ${r.number}`.trim()).sort();
const why = (rows, result, what, number) => rows.filter((r) => r.result === result && r.what === what && r.number === number).map((r) => r.why).join(' / ');
const sheet = (name, title) => F.sheet(folder, name, title);

test.before(async () => {
  await h.create();
  w = await h.world();
  await F.seed(db);
  await cases.setUp(db, w);
  await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 9, '3010-0009', 'Contributions With No Member')", [w.mains.surplus]);
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  folder = F.empty();
  await F.put(folder, cases.books(), {});
  const made = cases.history();
  await P.workbook(path.join(folder.dir, 'payroll-history.xlsx'), made.sheets);
  P.csv(path.join(folder.dir, 'payroll-history-2.csv'), made.csv);
  before = await F.sizes(db);
});
test.after(async () => { if (folder) F.remove(folder); if (app) await app.stop(); await h.drop(); });

test('the first day is asked for, and the month before it has to be in the files', async () => {
  const r = await run({}, false);
  assert.deepEqual(told(r.rows, 'Waits'), ['Payroll’s History']);
  assert.match(r.screen, /was not read\. Say the first day of the new books: --begins/);
  for (const begins of ['15/12/2026', 'soon', '31/02/2026']) await assert.rejects(run({ begins }, false), /first day of a month/);
  await assert.rejects(run({ begins: '01/02/2027' }, false), /begin in 02\/2027, and 01\/2027 is not in payroll’s history, which ends in 12\/2026/);
  await assert.rejects(run({ ...ALL, unnamed: '3010-0009' }, false), /Write --unnamed as/);
  await assert.rejects(run({ ...ALL, lost: '2024-10' }, false), /Write --lost as months/);
  // the Navy's last month is in the second file: without it the load stops and says so
  const second = folder.read('payroll-history-2.csv');
  folder.write('payroll-history-2.csv', `${P.HEADINGS.join(',')}\r\n`);
  await assert.rejects(run(ALL, false), /Months are missing in payroll’s history before the books begin: 11\/2026 of the Navy’s payroll\. Add them/);
  folder.write('payroll-history-2.csv', second);
  folder.write('other.csv', 'a,b\r\n1,2\r\n');
  await assert.rejects(run(ALL, false), /other\.csv: the first row must have the headings/);
  folder.drop('other.csv');
  assert.deepEqual(await F.sizes(db), before);
});

test('what is not set up yet makes it wait, and nothing is guessed', async () => {
  await cases.matches(db, w, ['PL318']);
  let r = await run(ALL, false);
  assert.deepEqual(told(r.rows, 'Waits'), ['Opening Balances', 'Pay Code PL318']);
  assert.match(why(r.rows, 'Waits', 'Opening Balances', ''), /before some of its pay codes can be told/);
  await cases.matches(db, w, ['PR308', 'PR317', 'PR305', 'PR315', 'PL306', 'PL311', 'PY001']);
  r = await run({ begins: ALL.begins }, false);
  assert.deepEqual(told(r.rows, 'Waits'), ['Opening Balances ALP']);
  assert.match(why(r.rows, 'Waits', 'Opening Balances', 'ALP'), /2 numbers in it are no member’s.*Add --unnamed ALP=the account/);
  r = await run({ begins: ALL.begins, unnamed: 'ALP=3010-0001' }, false);
  assert.match(why(r.rows, 'Waits', 'Opening Balances', 'ALP'), /is the fund’s own balance/);
  r = await run({ begins: ALL.begins, unnamed: 'ALP=1010-0002' }, false);
  assert.match(why(r.rows, 'Waits', 'Opening Balances', 'ALP'), /is not an active account of this fund/);
  // the month the fund is open for is another one
  await db.query("UPDATE fund_periods SET period = '202701' WHERE open_fund_id = ?", [w.funds.b]);
  r = await run(ALL, false);
  assert.match(why(r.rows, 'Waits', 'Opening Balances', 'BET'), /begin in December 2026, and the fund’s open month is January 2027/);
  await db.query("UPDATE fund_periods SET period = '202612' WHERE open_fund_id = ?", [w.funds.b]);
});

test('a try says what would come, shows counts alone and keeps nothing', async () => {
  const sizes = await F.sizes(db);
  const r = await run(ALL, false);
  assert.deepEqual([r.failed, r.stops, r.kept], [false, 0, false]);
  assert.deepEqual(await F.sizes(db), sizes);
  assert.match(r.screen, /payroll-history\.xlsx: \d+ rows read/);
  assert.match(r.screen, /From payroll’s history: 7 balances of contributions, 6 loans, 4 loans to look at, 2 contributions of numbers that are no member’s\./);
  assert.ok(!/TT|MEMBER|XX|Payee|\d,\d{3}|\d\.\d\d\b/.test(r.screen), r.screen);

  assert.deepEqual(told(r.rows, 'Added'), [`Old Claim ${TT(4)}`, `Old Claim ${TT(5)}`, 'Old Claim tt 1006', 'Opening Balances ALP', 'Opening Balances BET'].sort());
  assert.deepEqual(told(r.rows, 'Refused'), [`Old Claim ${TT(8)}`, `Old Claim ${TT(9)}`, 'Old Loan MU30W2601', `Row of Payroll’s History ${TT(0)}`].sort());
  assert.deepEqual(told(r.rows, 'Not Brought In'), ['Deductions With No Loan', `Old Claim ${TT(7)}`, 'Old Claim XX/2', 'Pay Code PY001'].sort());
  assert.deepEqual(told(r.rows, 'Differs'), [`Contributions ${TT(5)}`, `Deduction in Two Classes ${TT(1)}`].sort());
  assert.match(why(r.rows, 'Differs', 'Deduction in Two Classes', TT(1)), /PR308 of 05\/2019 is ₦?12,000\.00 in hicaddata1 and ₦?11,000\.00 in hicaddata\b/);
  assert.match(why(r.rows, 'Differs', 'Contributions', TT(5)), /paid ₦?50,000\.00, which is ₦?40,000\.00 more than payroll deducted/);
  assert.match(why(r.rows, 'Not Brought In', 'Deductions With No Loan', ''), /^1 person, ₦?581,000\.00 in all/);
  assert.match(why(r.rows, 'Refused', 'Old Claim', TT(8)), /is not the amount due/);
  assert.match(why(r.rows, 'Refused', 'Row of Payroll’s History', TT(0)), /not one to the kobo, and nothing is rounded/);
  for (const words of [/Months of IPPIS that are missing for everybody: .*10\/2024/, /Deductions of later months, left out: 1/, /Deductions that differ between IPPIS and the Navy’s payroll, IPPIS’s taken: 1/, /Loans repaid in full before the books begin, not brought in: 1/, /Loans of the old register that were never paid out, not brought in: 1/, /Deductions that differ between two classes: 1/]) assert.match(r.text, words);
});

test('the command takes the first day and the accounts, and shows nothing of a person', async () => {
  const command = (...args) => new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'import', 'index.js'), 'try', '--folder', folder.dir, '--as', 'enter', ...args], { env: process.env });
    let screen = '';
    p.stdout.on('data', (d) => { screen += d; }); p.stderr.on('data', (d) => { screen += d; });
    p.on('close', (code) => resolve({ code, screen }));
  });
  const had = await F.sizes(db);
  const wrong = await command('--begins', '15/12/2026');
  assert.deepEqual([wrong.code, /first day of a month/.test(wrong.screen)], [1, true], wrong.screen);
  const r = await command('--begins', ALL.begins, '--unnamed', ALL.unnamed);
  assert.equal(r.code, 0, r.screen);
  assert.match(r.screen, /From payroll’s history: \d+ balances of contributions, \d+ loans/);
  assert.ok(!/TT|XX\/|Payee|\d\.\d\d/.test(r.screen), r.screen); // no number, no name, no amount
  assert.deepEqual(await F.sizes(db), had);
});

test('the list has a sheet each for contributions, loans, loans to look at, and numbers that are no member’s', async () => {
  const { name } = await run(ALL, false);
  const contributions = await sheet(name, 'Contributions');
  assert.deepEqual(contributions.map((c) => [c.Fund, c['Service Number'], c.Deductions, c.Deducted, c['Paid by Old Claims'], c.Balance]), [
    ['Alpha Fund', TT(0), '3', '30000', '0', '30000'], ['Alpha Fund', TT(1), '3', '34000', '0', '34000'], ['Alpha Fund', TT(3), '2', '20000', '0', '20000'], ['Alpha Fund', TT(4), '4', '40000', '15000', '25000'], ['Alpha Fund', TT(5), '1', '10000', '50000', '0'],
    ['Beta Fund', TT(2), '2', '7500', '0', '7500'], ['Beta Fund', TT(6), '3', '9000', '4000', '5000'], ['Beta Fund', TT(7), '0', '0', '0', '0'],
    ['Total', '', '', '150500', '69000', '121500'],
  ].filter((r) => r[1] !== TT(7)));
  const loans = await sheet(name, 'Loans');
  assert.deepEqual(loans.map((l) => [l['Service Number'], l['Known From'], l['Lent On'], l.Amount, l.Rate, l['Monthly Amount'], l['Months Deducted'], l.Owed]), [
    [TT(7), 'Old register', '15/01/2026', '250000', '12%', '11666.67', '10', '163333.3'], // 280,000.00 less ten times 11,666.67
    [TT(8), 'Payroll alone', '01/03/2026', '300000', '12%', '14000', '9', '210000'],
    [TT(9), 'Payroll alone', '01/06/2026', '214285.71', '12%', '10000', '6', '180000'],
    [TT(10), 'Old register', '10/01/2025', '120000', '12%', '5600', '5', '106400'],
    [TT(16), 'Payroll alone', '01/09/2024', '250000', '12%', '11666.67', '22', '23333.26'],
    [TT(15), 'Old register', '20/12/2024', '500000', '6%', '22083.33', '23', '22083.41'],
    ['', '', '', '1634285.71', '', '', '', '705149.97'],
  ]);
  const look = await sheet(name, 'Loans to Look At');
  assert.deepEqual(look.filter((l) => l['Service Number']).map((l) => [l['Service Number'], l['Brought In'], l.Why.replace(/^(.{34}).*/, '$1')]), [
    [TT(9), 'Yes', 'The amount lent, worked back, is 2'], [TT(10), 'Yes', 'The old register says the member h'], [TT(11), 'No', 'The old register says it is stoppe'], [TT(12), 'No', 'It began before the history does, '],
  ]);
  const nobody = await sheet(name, 'No Member');
  assert.deepEqual(nobody.map((n) => [n['Service Number'], n.What, n.Amount]), [['XX/1', 'Contributions', '3000.5'], ['XX/2', 'Contributions', '600'], ['XX/3', 'Loan, Welfare Loan', '70000']]);
});

test('loaded, the figures wait for a second person: nothing is posted and no loan is in the register; again, it adds nothing', async () => {
  const r = await run();
  assert.deepEqual([r.failed, r.kept], [false, true]);
  const s = ok(await ada.get('/api/opening'));
  assert.deepEqual([s.status, s.file, s.worked.contributions, s.worked.loans, s.worked.unnamed], ['waiting', 'Payroll’s history to November 2026', { count: 4, amount: '109000.00' }, { count: 5, amount: '683066.56', loans: 5 }, '3600.50']);
  assert.deepEqual(s.worked.own, { amount: '570466.06', side: 'credit' }); // 683,066.56 less 109,000.00 and 3,600.50
  const [{ n }] = await db.query('SELECT (SELECT COUNT(*) FROM loans) + (SELECT COUNT(*) FROM journal_entries) AS n');
  assert.equal(n, 0);
  assert.deepEqual(await db.query('SELECT m.service_number AS who, c.gross, c.addition, c.deducted, c.due, c.status, c.origin, c.account_number, c.dependant FROM claims c JOIN members m ON m.id = c.member_id ORDER BY m.id'), [
    { who: TT(4), gross: '10000.00', addition: '5000.00', deducted: '2000.00', due: '13000.00', status: 'paid', origin: 'brought', account_number: '0123456789', dependant: null },
    { who: TT(5), gross: '50000.00', addition: '0.00', deducted: '0.00', due: '50000.00', status: 'paid', origin: 'brought', account_number: null, dependant: null },
    { who: TT(6), gross: '4000.00', addition: '0.00', deducted: '0.00', due: '4000.00', status: 'paid', origin: 'brought', account_number: null, dependant: 'A Dependant' },
  ]);
  const sizes = await F.sizes(db);
  const again = await run();
  assert.deepEqual(told(again.rows, 'Added'), []);
  assert.deepEqual(told(again.rows, 'There Already'), [`Old Claim ${TT(4)}`, `Old Claim ${TT(5)}`, 'Old Claim tt 1006', 'Opening Balances ALP', 'Opening Balances BET'].sort());
  assert.deepEqual(await F.sizes(db), sizes);
});

test('what the accounts office says was paid, or is owed no more, is left out; taken back, it returns', async () => {
  const mark = async (marks) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(folder.read(settled.FILE));
    let heads = null;
    wb.worksheets[0].eachRow((row) => {
      if (!heads) { if (String(row.getCell(1).value) === 'Fund') heads = row.values; return; }
      const said = marks[`${row.getCell(heads.indexOf('Service Number')).value} ${row.getCell(heads.indexOf('What')).value}`];
      if (said !== undefined) row.getCell(heads.indexOf('Settled')).value = said;
    });
    folder.write(settled.FILE, Buffer.from(await wb.xlsx.writeBuffer()));
  };
  const asked = async () => (await sheet(settled.FILE, 'Settled')).map((r) => [r['Service Number'], r.What, r['Last Deduction'], r.Amount, r.Settled]);
  // nobody from whom payroll deducted anything in the last twelve months is asked of, nor a loan still deducted
  const loan10 = 'Welfare Loan of 10/01/2025';
  const all = [
    [TT(1), 'Contributions', '05/2021', '34000'], [TT(3), 'Contributions', '05/2022', '20000'], [TT(4), 'Contributions', '05/2019', '25000'], ['XX/1', 'Contributions', '05/2022', '3000.5'], ['XX/2', 'Contributions', '05/2022', '600'],
    [TT(10), loan10, '06/2025', '106400'], [TT(2), 'Contributions', '05/2023', '7500'], [TT(6), 'Contributions', '05/2018', '5000'],
  ];
  assert.deepEqual(await asked(), all.map((r) => [...r, '']));

  await mark({ [`${TT(1)} Contributions`]: 'Yes', 'XX/1 Contributions': 'yes ', [`${TT(10)} ${loan10}`]: 'YES', [`${TT(3)} Contributions`]: 'perhaps', [`${TT(4)} Contributions`]: 'No' });
  const r = await run();
  assert.deepEqual(told(r.rows, 'Added'), ['Opening Balances ALP']);
  assert.match(r.screen, /For the accounts office, in settled\.xlsx: 8 to look at, 3 of them settled/);
  assert.match(why(r.rows, 'Refused', 'Settled', TT(3)), /Settled takes Yes, or nothing/);
  let s = ok(await ada.get('/api/opening'));
  // 109,000.00 less 34,000.00; 683,066.56 less 106,400.00; 3,600.50 less 3,000.50
  assert.deepEqual([s.worked.contributions, s.worked.loans, s.worked.unnamed], [{ count: 3, amount: '75000.00' }, { count: 4, amount: '576666.56', loans: 4 }, '600.00']);
  assert.match((await sheet(r.name, 'Contributions')).find((c) => c['Service Number'] === TT(1)).Note, /says it was paid: ₦?34,000\.00 is left out/);
  const look = (await sheet(r.name, 'Loans to Look At')).find((l) => l['Service Number'] === TT(10));
  assert.deepEqual([look['Brought In'], look.Why], ['No', 'The accounts office says it is settled. Not brought in.']);
  // what was said stays in the file, and saying it again changes nothing
  assert.deepEqual((await asked()).map((x) => x[4]), ['Yes', 'perhaps', 'No', 'yes', '', 'YES', '', '']);
  assert.deepEqual(told((await run()).rows, 'Added'), []);

  // payroll deducted from one of them again: what was said of an older month holds no more, and is not lost
  P.csv(path.join(folder.dir, 'payroll-history-9.csv'), [P.row({ number: TT(1), period: '202205', code: 'PR308', amount: '1' })]);
  const later = await run({ ...ALL }, false);
  assert.match(why(later.rows, 'Refused', 'Settled', TT(1)), /No such row comes out of payroll’s history now/);
  assert.deepEqual((await asked()).filter((x) => x[0] === TT(1)).map((x) => [x[2], x[4]]).sort(), [['05/2021', 'Yes'], ['05/2022', '']]);
  folder.drop('payroll-history-9.csv');

  // October 2024, lost: member 16 was deducted in September and not in November, so nothing is counted
  assert.match((await run({ ...ALL, lost: '10/2024' }, false)).text, /Lost months, counted as deducted for a loan deducted before and after: 10\/2024: 0 deductions/);

  folder.drop(settled.FILE);
  assert.deepEqual(told((await run()).rows, 'Added'), ['Opening Balances ALP']);
  s = ok(await ada.get('/api/opening'));
  assert.deepEqual([s.worked.contributions.amount, s.worked.loans.amount, s.worked.unnamed], ['109000.00', '683066.56', '3600.50']);
});

test('a newer file takes the place of what waits, and the office’s own lines stay', async () => {
  const { version } = ok(await ada.get('/api/opening'));
  ok(await ada.post('/api/opening/lines', { accountId: w.acc.bankA, side: 'debit', amount: '1000000', version }), 201);
  P.csv(path.join(folder.dir, 'payroll-history-3.csv'), [P.row({ number: TT(0), period: cases.LAST, code: 'PR308', amount: '12500.25' })]);
  const r = await run();
  assert.deepEqual(told(r.rows, 'Added'), ['Opening Balances ALP']);
  assert.match(why(r.rows, 'Added', 'Opening Balances', 'ALP'), /took the place of those that waited/);
  const s = ok(await ada.get('/api/opening'));
  assert.deepEqual([s.worked.contributions.amount, s.worked.office.debit, s.worked.own], ['121500.25', { count: 1, amount: '1000000.00' }, { amount: '1557965.81', side: 'credit' }]);
});

test('approved by others, everything agrees: the ledger, the loans, the claims, and a member’s own page', async () => {
  for (const [fund, who] of [[w.funds.a, ben], [w.funds.b, await ben.as(w.funds.b)]]) {
    const { version } = ok(await who.get('/api/opening'));
    ok(await who.post('/api/opening/approve', { version }));
    assert.deepEqual((await ledger.check({ fundId: fund })).problems, []);
  }
  assert.deepEqual((await loansService.check()).differences, []);
  assert.deepEqual((await claimsCheck.check()).differences, []);
  const balance = async (fundId, memberId, type) => ledger.balance({ fundId, accountId: await ledger.findMemberAccount({ fundId, memberId, type }) });
  assert.deepEqual([await balance(w.funds.a, 1, 'contribution'), await balance(w.funds.a, 8, 'loan'), await balance(w.funds.b, 16, 'loan'), await balance(w.funds.b, 3, 'contribution')], ['-42500.25', '163333.30', '22083.41', '-7500.00']);
  const register = await db.query("SELECT l.application_number AS number, l.owed, l.status, l.origin FROM loans l ORDER BY l.member_id");
  assert.deepEqual(register.map((l) => [l.number, l.owed]), [['MU7W2601', '163333.30'], ['TT100810202603', '210000.00'], ['TT100910202606', '180000.00'], ['MU10W2601', '106400.00'], ['MU15W2601', '22083.41'], ['TT101610202409', '23333.26']]);

  const again = await run();
  assert.deepEqual([told(again.rows, 'Added'), told(again.rows, 'There Already').filter((x) => /Opening/.test(x))], [[], ['Opening Balances ALP', 'Opening Balances BET']]);
  P.csv(path.join(folder.dir, 'payroll-history-4.csv'), [P.row({ number: TT(0), period: '202610', code: 'PR308', amount: '1' })]);
  const late = await run();
  assert.match(why(late.rows, 'Refused', 'Opening Balances', 'ALP'), /approved and in the books\. They are not replaced/);
});
