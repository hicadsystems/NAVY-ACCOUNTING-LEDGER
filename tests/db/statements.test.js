'use strict';

/*
 * The balance sheet and the surplus and deficit, against figures worked out by hand: every expected figure has its
 * arithmetic beside it. Alpha's books run from October 2025 to January 2027, Beta's only from November 2026.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('statements');
const { heading } = require('./pdf');
const { start, EVERY } = require('./api');
const ledger = require('../../src/modules/ledger/ledger.api');
const service = require('../../src/modules/reports/reports.service');
const print = require('../../src/modules/reports/reports.print');
const rules = require('../../src/modules/reports/reports.rules');
const authService = require('../../src/modules/auth/auth.service');
const money = require('../../src/shared/money');

const { db } = h;
let w;
let app;
let alpha;
let beta;
let line;
let n = 0;

const post = (fundId, date, lines) => ledger.transaction((tx) => {
  n += 1;
  return ledger.post(tx, w.people.approve, {
    fundId, date, kind: 'journal', number: `J${String(n).padStart(4, '0')}`, reference: 'R', narration: `Entry ${n}`, sourceKey: `s:${n}`,
    enteredBy: w.people.enter.userId, lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit, credit })),
  });
});
async function openMonth(fundId, period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [fundId]);
  await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE fund_id = ? AND period = ?", [fundId, period]);
}

/*
 * Alpha
 *   Oct 2025   1  opening: bank 100,000.00 Dr, surplus 90,000.00 Cr, contributions of members 1 and 2: 6,000.00 and 4,000.00 Cr
 *   Nov 2025  10  bank 5,000.00 Dr, income 5,000.00 Cr
 *   Dec 2025   5  charges 1,250.50 Dr, bank 1,250.50 Cr
 *   Jan 2026  10  stationery 700.00 Dr, bank 700.00 Cr                       a deficit in the first month of a year
 *   Nov 2026  15  bank 2,000.00 Dr, income 2,000.00 Cr                       turned round in December
 *   Dec 2026   1  loan of member 3: 120,000.00 Dr, bank 120,000.00 Cr        the bank is overdrawn
 *             10  bank 300.00 Dr, trustee 300.00 Cr                          the trustee account too
 *             15  the income of 15 November reversed
 *             20  other income 80.00 Dr, bank 80.00 Cr                       an income account the other way round
 *             31  member 2 is paid out: contributions 4,000.00 Dr, bank 4,000.00 Cr     at nil from here
 *   Jan 2027   3  bank 50,000.00 Dr, income 50,000.00 Cr
 * Beta
 *   Nov 2026   2  opening: bank 40,000.00 Dr, surplus 40,000.00 Cr
 *   Dec 2026  12  stationery 999.00 Dr, bank 999.00 Cr;   contributions of member 5: bank 1,500.00 Dr
 */
test.before(async () => {
  await h.create();
  w = await h.world({ first: '202510', period: '202701' });
  const { acc, funds, mains } = w;
  await db.query("DELETE FROM fund_periods WHERE fund_id = ? AND period NOT IN ('202611', '202612')", [funds.b]);
  const lineOf = async (code, name) => (await db.query('INSERT INTO balance_sheet_lines (code, name) VALUES (?, ?)', [code, name])).insertId;
  line = { cash: await lineOf('B10', 'Cash'), loans: await lineOf('B20', 'Loans'), owed: await lineOf('L10', 'Owed to Members'), fund: await lineOf('C10', 'Fund'), bare: await lineOf('Z90', 'Nobody') };
  const under = (l, ...ids) => db.query('UPDATE main_accounts SET balance_sheet_line_id = ? WHERE id IN (?)', [l, ids]);
  await under(line.cash, mains.bank, mains.trustee);
  await under(line.loans, mains.loanA, mains.loanB);
  await under(line.owed, mains.contributionA, mains.contributionB);
  await under(line.fund, mains.surplus);
  alpha = { id: funds.a, code: 'ALP', name: 'Alpha Fund', period: '202701' };
  beta = { id: funds.b, code: 'BET', name: 'Beta Fund', period: '202612' };
  const member = async (fundId, memberId, type) => (await ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId, memberId, type }))).accountId;
  const [m1, m2, loan3, b5] = [await member(alpha.id, 1, 'contribution'), await member(alpha.id, 2, 'contribution'), await member(alpha.id, 3, 'loan'), await member(beta.id, 5, 'contribution')];

  await openMonth(alpha.id, '202510');
  await post(alpha.id, '2025-10-01', [[acc.bankA, '100000.00'], [acc.surplus, null, '90000.00'], [m1, null, '6000.00'], [m2, null, '4000.00']]);
  await openMonth(alpha.id, '202511');
  await post(alpha.id, '2025-11-10', [[acc.bankA, '5000.00'], [acc.income, null, '5000.00']]);
  await openMonth(alpha.id, '202512');
  await post(alpha.id, '2025-12-05', [[acc.charges, '1250.50'], [acc.bankA, null, '1250.50']]);
  await openMonth(alpha.id, '202601');
  await post(alpha.id, '2026-01-10', [[acc.stationery, '700.00'], [acc.bankA, null, '700.00']]);
  await openMonth(alpha.id, '202611');
  const wrong = await post(alpha.id, '2026-11-15', [[acc.bankA, '2000.00'], [acc.income, null, '2000.00']]);
  await openMonth(alpha.id, '202612');
  await post(alpha.id, '2026-12-01', [[loan3, '120000.00'], [acc.bankA, null, '120000.00']]);
  await post(alpha.id, '2026-12-10', [[acc.bankA, '300.00'], [acc.trusteeA, null, '300.00']]);
  await ledger.transaction((tx) => ledger.reverse(tx, w.people.approve, { fundId: alpha.id, entryId: wrong.entryId, date: '2026-12-15', number: 'R0001', reason: 'Twice', enteredBy: w.people.enter.userId }));
  await post(alpha.id, '2026-12-20', [[acc.other, '80.00'], [acc.bankA, null, '80.00']]);
  await post(alpha.id, '2026-12-31', [[m2, '4000.00'], [acc.bankA, null, '4000.00']]);
  await openMonth(alpha.id, '202701');
  await post(alpha.id, '2027-01-03', [[acc.bankA, '50000.00'], [acc.income, null, '50000.00']]);

  await openMonth(beta.id, '202611');
  await post(beta.id, '2026-11-02', [[acc.bankB, '40000.00'], [acc.surplus, null, '40000.00']]);
  await openMonth(beta.id, '202612');
  await post(beta.id, '2026-12-12', [[acc.stationery, '999.00'], [acc.bankB, null, '999.00']]);
  await post(beta.id, '2026-12-12', [[acc.bankB, '1500.00'], [b5, null, '1500.00']]);
  app = await start(h);
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

const read = (cells) => cells.map((c) => c.words || c.amount);
/** A statement as { 'Section: line': [this column, that column] }. */
const figures = (s) => Object.fromEntries(s.sections.flatMap((g) => [...g.lines.map((l) => [`${g.title}: ${l.name}`, read(l.cells)]), [`Total ${g.title}`, read(g.total)]]));
const FUND = 'Accumulated Fund and Surplus';

test('balance sheet: an overdrawn asset, earlier years not closed, the same month a year before', async () => {
  const s = await service.balanceSheet(alpha, { upTo: '202612' });
  assert.deepEqual(figures(s), {
    // bank: 100,000 + 5,000 - 1,250.50 - 700 + 2,000 - 120,000 + 300 - 2,000 - 80 - 4,000 = -20,730.50; trustee -300
    'Assets: Cash': ['-21030.50', '103749.50'], // 2025: 100,000 + 5,000 - 1,250.50
    'Assets: Loans': ['120000.00', 'Nothing'],
    'Total Assets': ['98969.50', '103749.50'],
    'Liabilities: Owed to Members': ['6000.00', '10000.00'],
    'Total Liabilities': ['6000.00', '10000.00'],
    [`${FUND}: Fund`]: ['90000.00', '90000.00'],
    [`${FUND}: ${rules.EARLIER_LINE}`]: ['3749.50', 'Nothing'], // 2025: 5,000 - 1,250.50
    [`${FUND}: ${rules.SURPLUS_LINE}`]: ['-780.00', '3749.50'], // 2026: 2,000 - 2,000 - 80 - 700
    [`Total ${FUND}`]: ['92969.50', '93749.50'],
  });
  assert.deepEqual(read(s.funded.cells), ['98969.50', '103749.50']); // 6,000 + 92,969.50; 10,000 + 93,749.50
  assert.equal(s.balances, true);
  assert.deepEqual(read(s.difference), ['0.00', '0.00']);
  assert.deepEqual(s.notes.map((x) => x.text), [
    '2025 is counted from the month the books start, with any income and expenses of the opening balances: Alpha Fund from October 2025.',
    'No main account is under Z90 Nobody, so there is nothing to show for it.',
  ]);
});

test('a year before with nothing says so, and shows no noughts', async () => {
  const s = await service.balanceSheet(alpha, { upTo: '202601' });
  assert.deepEqual(figures(s)[`${FUND}: ${rules.SURPLUS_LINE}`], ['-700.00', 'Not started']);
  assert.ok(s.sections.every((g) => g.total[1].amount === null && g.lines.every((l) => l.cells[1].amount === null)));
  assert.equal(s.columns[1].started, false);
  assert.ok(s.notes.some((x) => x.text === 'The books of Alpha Fund start in October 2025: there is nothing to show for January 2025.'));
  assert.equal(s.balances, true);
});

test('all funds together: the sum of the funds, who had not started and who is behind', async () => {
  const s = await service.balanceSheet(alpha, { upTo: '202612', funds: 'all' });
  const f = figures(s);
  assert.deepEqual(f['Assets: Cash'], ['19470.50', '103749.50']); // -21,030.50 + 40,000 - 999 + 1,500
  assert.deepEqual(f['Liabilities: Owed to Members'], ['7500.00', '10000.00']); // 6,000 + 1,500
  assert.deepEqual(f[`${FUND}: ${rules.SURPLUS_LINE}`], ['-1779.00', '3749.50']); // -780 - 999
  assert.equal(s.balances, true);
  assert.ok(s.notes.some((x) => x.text === 'Not started by December 2025, so not in that column: Beta Fund.'));
  const later = await service.balanceSheet(alpha, { funds: 'all' });
  assert.equal(later.upTo, '202701');
  assert.ok(later.notes.some((x) => x.text === 'Still in an earlier month, so shown as far as they go: Beta Fund (December 2026).'));
});

test('surplus and deficit: a month, the year so far, the first month of a year', async () => {
  const at = async (upTo, mode, fund = alpha, more = {}) => {
    const s = await service.surplusDeficit(fund, { upTo, mode, ...more });
    return { ...figures(s), surplus: read(s.surplus.cells), words: s.surplus.words };
  };
  assert.deepEqual(await at('202612', 'month'), {
    // November's 2,000 is taken back in December, and 80 of other income is on the debit side
    'Income: Income': ['-2080.00', 'Nothing'], 'Total Income': ['-2080.00', '0.00'],
    'Expenses: Expenses': ['Nothing', '1250.50'], 'Total Expenses': ['0.00', '1250.50'],
    surplus: ['-2080.00', '-1250.50'], words: ['Deficit', 'Deficit'],
  });
  assert.deepEqual(await at('202612', 'year'), {
    'Income: Income': ['-80.00', '5000.00'], 'Total Income': ['-80.00', '5000.00'], // 2,000 - 2,000 - 80
    'Expenses: Expenses': ['700.00', '1250.50'], 'Total Expenses': ['700.00', '1250.50'],
    surplus: ['-780.00', '3749.50'], words: ['Deficit', 'Surplus'],
  });
  const january = await at('202701', 'year');
  assert.deepEqual(january, await at('202701', 'month')); // the year so far is that month
  assert.deepEqual([january.surplus, january.words], [['50000.00', '-700.00'], ['Surplus', 'Deficit']]);
  const quiet = await at('202602', 'month');
  assert.deepEqual([quiet.surplus, quiet.words], [['0.00', 'Not started'], ['Neither surplus nor deficit', 'Not started']]);
  assert.deepEqual((await at('202612', 'year', beta)).surplus, ['-999.00', 'Not started']);
  assert.deepEqual((await at('202612', 'year', alpha, { funds: 'all' })).surplus, ['-1779.00', '3749.50']);
});

test('the accounts behind a figure add up to it, and a member account is behind its main account', async () => {
  const cash = await service.sheetAccounts(alpha, { upTo: '202612', line: `assets-${line.cash}` });
  assert.deepEqual(cash.rows.map((r) => [r.code, r.fund, ...read(r.cells)]), [
    ['1010-0001', 'Alpha Fund', '-20730.50', '103749.50'], ['1020-0001', 'Alpha Fund', '-300.00', 'Nothing'],
  ]);
  assert.deepEqual(read(cash.meta.totals), ['-21030.50', '103749.50']);
  assert.deepEqual(cash.meta.history, { from: '202510', to: '202612' });

  const q = { upTo: '202612', line: `liabilities-${line.owed}` };
  const owed = await service.sheetAccounts(alpha, q);
  assert.deepEqual(owed.rows.map((r) => [r.code, r.accountId, r.members, ...read(r.cells)]), [['2110', undefined, 2, '6000.00', '10000.00']]);
  const members = await service.sheetAccounts(alpha, { ...q, members: String(w.mains.contributionA) });
  assert.deepEqual(members.rows.map((r) => [r.code, ...read(r.cells)]), [['2110-TT/1000', '6000.00', '6000.00'], ['2110-TT/1001', '0.00', '4000.00']]);
  assert.deepEqual(read(members.meta.totals), ['6000.00', '10000.00']);
  assert.deepEqual([members.total, members.pageSize, members.meta.nil], [2, 25, 0]);

  const both = await service.sheetAccounts(alpha, { upTo: '202612', line: 'surplus', funds: 'all' });
  assert.deepEqual(both.rows.map((r) => [r.code, r.fund, r.cells[0].words || r.cells[0].amount]), [
    // Interest Received is at nil in 2026 but not in 2025, so it is listed
    ['4010-0001', 'Alpha Fund', '0.00'], ['4010-0002', 'Alpha Fund', '-80.00'], ['5010-0001', 'Alpha Fund', '-700.00'], ['5010-0001', 'Beta Fund', '-999.00'], ['5010-0002', 'Alpha Fund', 'Nothing'],
  ]);
  assert.deepEqual(read(both.meta.totals), ['-1779.00', '3749.50']);
  const month = await service.surplusAccounts(alpha, { upTo: '202612', mode: 'month', line: String(w.mains.income) });
  assert.deepEqual([month.meta.history, read(month.meta.totals)], [{ from: '202612', to: '202612' }, ['-2080.00', '0.00']]);
  // an account that came back to nil is counted in words, not listed
  const year = await service.surplusAccounts({ ...beta }, { upTo: '202612', line: String(w.mains.expense) });
  assert.equal(year.meta.nil, 0);
  await assert.rejects(service.sheetAccounts(alpha, { upTo: '202612', line: 'assets-999' }), /not on the statement/);
  await assert.rejects(service.sheetAccounts(alpha, { upTo: '202612', line: `assets-${line.cash}`, members: String(w.mains.surplus) }), /not on the statement/);
});

test('every fund and month: balances, and agrees with the trial balance and the ledger’s own surplus', async () => {
  let checked = 0;
  for (const fund of [alpha, beta]) {
    const { months } = await service.balanceSheet(fund, {});
    for (const { code } of months) {
      const s = await service.balanceSheet(fund, { upTo: code });
      const year = await service.surplusDeficit(fund, { upTo: code });
      const month = await service.surplusDeficit(fund, { upTo: code, mode: 'month' });
      assert.ok(s.balances);
      const sheetSurplus = s.sections[2].lines.find((l) => l.key === 'surplus').cells;
      assert.deepEqual(sheetSurplus.map((c) => c.amount), year.surplus.cells.map((c) => c.amount), `${fund.name} ${code}`);
      assert.equal(year.surplus.cells[0].amount, (await ledger.incomeAndExpenses(fund.id, `${code.slice(0, 4)}01`, code)).surplus);
      assert.equal(month.surplus.cells[0].amount, (await ledger.incomeAndExpenses(fund.id, code, code)).surplus);
      const trial = await ledger.trialBalance({ fundId: fund.id, upTo: code, mode: 'main', pageSize: 1000 });
      const net = (first) => trial.rows.filter((r) => r.code[0] === first).reduce((t, r) => t + money.parse(r.debit) - money.parse(r.credit), 0n);
      assert.equal(s.sections[0].total[0].amount, money.toDecimal(net('1')));
      assert.equal(s.sections[1].total[0].amount, money.toDecimal(-net('2')));
      checked += 1;
    }
  }
  assert.equal(checked, 18); // October 2025 to January 2027, and two months of Beta
});

test('a main account without a line, and a sheet that does not balance, are said in words', async () => {
  // what the database itself does not allow, so with its checks off for these statements
  const lineOfTrustee = (id) => db.transaction(async (tx) => {
    await tx.query('SET FOREIGN_KEY_CHECKS = 0');
    await tx.query('UPDATE main_accounts SET balance_sheet_line_id = ? WHERE id = ?', [id, w.mains.trustee]);
    await tx.query('SET FOREIGN_KEY_CHECKS = 1');
  });
  try {
    await lineOfTrustee(999999);
    await db.query("UPDATE account_balances SET debit = debit + 0.01 WHERE fund_id = ? AND account_id = ? AND period = '202612'", [alpha.id, w.acc.bankA]);
    const s = await service.balanceSheet(alpha, { upTo: '202612' });
    assert.deepEqual(figures(s)['Assets: No Balance Sheet Line'], ['-300.00', 'Nothing']);
    assert.ok(s.notes.some((x) => x.kind === 'warning' && x.text.includes('1020 Trustee')));
    assert.deepEqual([s.balances, read(s.difference)], [false, ['0.01', '0.00']]);
    const behind = await service.sheetAccounts(alpha, { upTo: '202612', line: 'assets-none' });
    assert.deepEqual(behind.rows.map((r) => r.code), ['1020-0001']);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await print.sheetExcel(alpha, { upTo: '202612' }, 'Ada Printer')).buffer);
    const rows = Array.from(wb.worksheets[0].getSheetValues(), (r) => (r ? r.slice(1) : [])).slice(1);
    assert.ok(rows.some((r) => r[0] === 'Does not balance, by' && r[1] === 0.01));
  } finally {
    await db.query("UPDATE account_balances SET debit = debit - 0.01 WHERE fund_id = ? AND account_id = ? AND period = '202612'", [alpha.id, w.acc.bankA]);
    await lineOfTrustee(line.cash);
  }
});

test('paper and Excel: brackets, the heading, the signatures, amounts as numbers to add up', async () => {
  assert.deepEqual(['-1234567.80', '0.00', '12.05'].map(rules.bracketed), ['(₦1,234,567.80)', '₦0.00', '₦12.05']);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await print.sheetExcel(alpha, { upTo: '202612' }, 'Ada Printer')).buffer);
  const rows = Array.from(wb.worksheets[0].getSheetValues(), (r) => (r ? r.slice(1) : [])).slice(1);
  assert.deepEqual(rows.slice(1, 5).map((r) => r[0]), ['Balance Sheet', 'Fund: Alpha Fund', 'As at the end of: December 2026', 'Against: December 2025']);
  assert.match(rows[5][0], /^Made by Ada Printer on /);
  assert.deepEqual(rows[wb.worksheets[0].views[0].ySplit - 1], ['Line', 'December 2026 (NGN)', 'December 2025 (NGN)']);
  assert.deepEqual(rows.find((r) => r[0] === 'Cash'), ['Cash', -21030.5, 103749.5]);
  await wb.xlsx.load((await print.surplusExcel(alpha, { upTo: '202612', mode: 'month' }, 'Ada Printer')).buffer);
  assert.ok(wb.worksheets[0].getSheetValues().some((r) => r && r[1] === 'Surplus / (Deficit)' && r[2] === -2080));

  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const text = async ({ buffer }) => {
    const pdf = await getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;
    const page = await pdf.getPage(1);
    assert.deepEqual(page.view.map(Math.round), [0, 0, 595, 842]); // A4
    let all = '';
    for (let i = 1; i <= pdf.numPages; i += 1) all += (await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ');
    return all.replace(/\s+/g, ' ');
  };
  const sheet = await text(await print.printSheet(alpha, { upTo: '202612' }, 'Ada Printer'));
  for (const part of [heading('Alpha Fund', 'BALANCE SHEET'), 'As at the End of', 'December 2026', '(₦21,030.50)', 'The balance sheet balances', 'Prepared By', 'Checked By', 'Approved By', 'Ada Printer']) assert.ok(sheet.includes(part), `${part}: ${sheet}`);
  const surplus = await text(await print.printSurplus(alpha, { upTo: '202612', funds: 'all' }, 'Ada Printer'));
  for (const part of [heading('All Funds', 'SURPLUS AND DEFICIT'), '(₦1,779.00)', 'Checked By']) assert.ok(surplus.includes(part), `${part}: ${surplus}`);
});

const PATHS = ['/balance-sheet', '/balance-sheet/accounts?line=surplus', '/balance-sheet/print', '/balance-sheet/excel', '/surplus', '/surplus/accounts', '/surplus/print', '/surplus/excel'].map((p) => `/api/reports${p}`);

test('all funds together is refused to a person who may not work in one of them; the fund is never named by the browser', async () => {
  const ada = await app.person({ username: 'ada', fund: beta.id, may: ['reports.statements:view'] });
  const open = authService.listFunds;
  authService.listFunds = async () => (await open()).filter((f) => f.id !== alpha.id);
  try {
    for (const p of PATHS) {
      const res = await ada.get(`${p}${p.includes('?') ? '&' : '?'}funds=all`);
      assert.deepEqual([res.status, res.body.error.code], [403, 'NOT_EVERY_FUND'], p);
    }
  } finally { authService.listFunds = open; }
  assert.equal((await ada.get('/api/reports/balance-sheet?funds=all')).body.data.fund, 'All Funds');
  const own = await ada.get(`/api/reports/balance-sheet?fund=${alpha.id}&fundId=${alpha.id}`);
  assert.equal(own.body.data.fund, 'Beta Fund');
  assert.equal((await ada.get(`/api/reports/balance-sheet?funds=${alpha.id}`)).status, 422);
  for (const upTo of ['202510', '202701', '2026', 'x']) assert.equal((await ada.get(`/api/reports/balance-sheet?upTo=${upTo}`)).status, 422, upTo);
  assert.equal((await ada.get('/api/reports/surplus?mode=toString')).status, 422);
});

test('without the privilege, and for a fund that is not the session’s, every route is refused', async () => {
  const none = await app.person({ username: 'none', fund: alpha.id, may: EVERY.filter((p) => p !== 'reports.statements:view') });
  const full = await app.person({ username: 'full', fund: alpha.id, may: ['reports.statements:view'] });
  for (const p of PATHS) {
    assert.equal((await none.get(p)).status, 403, p);
    assert.deepEqual([(await full.get(p, { 'x-fund': String(beta.id) })).body.error.code], ['FUND_CHANGED'], p);
  }
  const answer = await full.get('/api/reports/balance-sheet/accounts?line=surplus&upTo=202612');
  assert.deepEqual([answer.status, answer.body.meta.total], [200, 4]);
});

test('the dashboard: the surplus and what members owe only for whoever may see the statements; a surplus is a plus, a deficit a minus', async () => {
  const sees = async (username, fund, may) => { const { body } = await (await app.person({ username, fund: fund.id, may })).get('/api/dashboard'); return [body.data.figures.surplus, body.data.figures.loans, body.data.figures.cash]; };
  const both = ['dashboard.home:view', 'accounts.documents:view', 'reports.statements:view'];
  const alone = both.slice(0, 2);
  const [surplus, loans, cash] = await sees('seer', alpha, both);
  assert.deepEqual([surplus, loans], ['50000.00', '120000.00']); // January 2027 alone; the loan of member 3
  assert.equal((await sees('seer2', beta, both))[0], '-999.00');
  assert.deepEqual(await sees('clerk', alpha, alone), [null, null, cash]);
});

test('only what the ledger holds is read: nothing is written by any of it', async () => {
  const count = async () => JSON.stringify(await db.query('SELECT (SELECT COUNT(*) FROM journal_entries) e, (SELECT COUNT(*) FROM journal_lines) l, (SELECT COUNT(*) FROM audit_trail) a, (SELECT SUM(debit) FROM account_balances) d'));
  const before = await count();
  await service.balanceSheet(alpha, { funds: 'all' });
  await service.surplusDeficit(alpha, {});
  await service.sheetAccounts(alpha, { line: 'surplus' });
  assert.equal(await count(), before);
});
