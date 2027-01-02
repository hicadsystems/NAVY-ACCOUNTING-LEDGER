#!/usr/bin/env node
'use strict';

/*
 * Walk-through of Reports: the list, the Balance Sheet Report and the Surplus & Deficit Report, as the people who use
 * them. Uses the Playwright installed on the machine (not a project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/statements-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_statements), fills it (demo:books, and a fund
 * whose books go back to October 2025, so that there is a year before), starts its own server on STATEMENTS_PORT (3044)
 * and drops all of it at the end. ONLY=sheet,search runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors
 * fail the run, and so does a run over 5 minutes.
 *
 * Lanes, side by side:
 *   sheet     figures worked out by hand, the accounts and the members behind them, a history and back, a time before the
 *             books start, on paper and in Excel (desktop light and phone dark)
 *   surplus   a month and the year so far, named in words; all funds together, and a history in another fund
 *   list      every report opens its page on the right tab; the search; what each role sees; a page a role may not open
 *   search    the old system's names in Search Screens
 *   pages     each page and dialog at 1440 and 390 px, light and dark: no browser error, nothing wider than the screen
 * and last, by itself, wrong: a sheet that does not balance says by how much, in red, and still shows.
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_statements`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
const ExcelJS = require('exceljs');
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.STATEMENTS_PORT || '3044';
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS || '';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PASSWORD = 'Ledger@123';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const LONG = 'Two Year Fund';
const STARTED = Date.now();

let twoStep;
let browser;
let failures = 0;
let passes = 0;
function check(ok, label, detail = '') {
  if (ok) passes += 1; else failures += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${!ok && detail !== '' ? `: ${detail}` : ''}`);
}
const same = (got, want, label) => check(JSON.stringify(got) === JSON.stringify(want), label, `got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

async function onServer(sql) {
  const conn = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '' });
  try { await conn.query(sql); } finally { await conn.end(); }
}
function run(args) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env: process.env, encoding: 'utf8', timeout: 90000 });
  if (r.status !== 0) throw new Error(`${args.join(' ')}: ${r.stdout}${r.stderr}`);
  return r.stdout;
}
function serve() {
  const child = spawn(process.execPath, ['src/server.js'], { cwd: ROOT, env: { ...process.env, PORT, HOST: '127.0.0.1' } });
  return new Promise((resolve, reject) => {
    let out = '';
    const read = (c) => { out += c; if (/Server listening/.test(out)) resolve(child); };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => reject(new Error(`the server stopped (${code}): ${out}`)));
  });
}

// ---- people and pages ----

const HEADERS = { 'X-Requested-With': 'navy-ledger' };

/** A person signed in, in one layout and theme, working in `fund`. */
async function person(username, { viewport = DESKTOP, theme = 'light', fund = 'NAVIP', expected = [] } = {}) {
  const phone = viewport.width < 700;
  const context = await browser.newContext({ viewport, colorScheme: theme, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', acceptDownloads: true });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const status = (/status of (\d{3})/.exec(m.text()) || [])[1];
    if (!expected.includes(status)) errors.push(m.text());
  });
  const answer = await twoStep.apiSignIn(context.request, BASE, { username, password: PASSWORD });
  if (answer.status !== 200) throw new Error(`${username} could not sign in: ${JSON.stringify(answer.body)}`);
  // read once more when the connection is reset: a server held up past its 5 s of idling closes it under the request.
  // A browser does the same; no other failure is asked again
  const api = async (url) => (await context.request.get(`${BASE}${url}`, { maxRetries: 1 })).json();
  if (fund) {
    const { data } = await api('/api/auth/funds');
    await context.request.put(`${BASE}/api/auth/fund`, { data: { fundId: data.find((f) => f.name === fund).id }, headers: HEADERS });
  }
  const who = { username, page, context, phone, theme, errors, api };
  who.done = async (label) => { check(!errors.length, `${label}: no browser errors`, errors.join(' | ')); await context.close(); };
  return who;
}

const main = (page) => page.locator('#app-main');
const dialog = (page) => page.locator('#overlay-root [role="dialog"]').last();
const settle = (dlg) => dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
const shot = async (who, name) => {
  if (!SHOTS) return;
  await who.page.waitForTimeout(300);
  await who.page.screenshot({ path: path.join(SHOTS, `${name}-${who.phone ? 'phone' : 'desktop'}-${who.theme}.png`) });
};

/** Opens a page and waits until it and its list are drawn. */
async function go(who, address) {
  const { page } = who;
  if (page.url().endsWith(`#${address}`)) await page.goto('about:blank');
  await page.goto(`${BASE}/app.html#${address}`);
  await drawn(page);
}
const drawn = (page) => page.waitForFunction(() => { const m = document.querySelector('#app-main'); return m && m.querySelector('h1') && !m.textContent.includes('Loading'); });

/** Does what opens another page, and waits until that page, not the one before, is drawn. */
async function onto(page, act) {
  await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
  await act();
  await page.waitForFunction(() => document.querySelector('#app-main h1') && !document.querySelector('#app-main h1[data-before]'));
  await drawn(page);
}

const press = (scope, name) => scope.getByRole('button', { name, exact: true }).locator('visible=true').first().click();
const visible = (scope, text) => scope.getByText(text, { exact: false }).locator('visible=true').first();
async function choose(page, scope, name, label) {
  await scope.locator(`.custom-dropdown-wrapper[name="${name}"] input:not(.custom-dropdown-hidden)`).first().click();
  await page.locator('.custom-dropdown-list:visible .custom-dropdown-item').filter({ hasText: label }).first().click();
}
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const pdfShown = async (who, label) => {
  const { page } = who;
  await page.locator('[data-pdf-stage][data-ready="1"]').waitFor({ timeout: 30000 });
  check(await page.locator('[data-pdf-page]').count() > 0, label);
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
};

// ---- a fund with a year before ----

/*
 *   Oct 2025   1  opening: bank 100,000.00 Dr; 30 members 1,000.00 Cr each; accumulated fund 70,000.00 Cr
 *   Dec 2025   5  bank 5,000.00 Dr, interest 5,000.00 Cr
 *   Nov 2026  10  bank charges 1,250.50 Dr, bank 1,250.50 Cr
 *   Dec 2026   1  sundry debtors 120,000.00 Dr, bank 120,000.00 Cr        the bank is overdrawn
 */
async function twoYears() {
  const db = require('../../src/db');
  const ledger = require('../../src/modules/ledger/ledger.api');
  const periods = require('../../src/shared/period');
  try {
    const insert = async (sql, params = []) => (await db.query(sql, params)).insertId;
    const id = async (sql, param) => (await db.query(sql, [param]))[0].id;
    const account = (code) => id('SELECT id FROM accounts WHERE code = ?', code);
    const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver')")).map((u) => [u.username, { userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'walk-through' }]));
    const line = await id('SELECT id FROM balance_sheet_lines WHERE code = ?', 'L10');
    const main = await insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES ('2190', 'Two Year Fund Contributions', 'GL Account', ?)", [line]);
    const bankMain = await id('SELECT id FROM main_accounts WHERE code = ?', '1010');
    const bank = await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 90, '1010-0090', 'Two Year Fund Current Account')", [bankMain]);
    const trustee = await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 91, '1010-0091', 'Two Year Fund Trustee Account')", [bankMain]);
    const [interest, charges, debtors, own] = [await account('4010-0001'), await account('5010-0001'), await account('1410-0001'), await account('3010-0001')];
    const fund = await insert(
      `INSERT INTO funds (code, name, started_on, contribution_main_id, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id)
       VALUES ('TWO', ?, '2025-10-01', ?, ?, ?, ?, ?, ?)`,
      [LONG, main, bank, trustee, interest, interest, own]
    );
    const numbers = Array.from({ length: 30 }, (_, i) => i + 1);
    await db.query('INSERT INTO members (id, service_number, number_key, full_name, surname, other_names) VALUES ?', [numbers.map((i) => [i, `WT/${1000 + i}`, `WT${1000 + i}`, `EXAMPLE${i} Person`, `EXAMPLE${i}`, 'Person'])]);
    const members = [...(await ledger.transaction((tx) => ledger.openMemberAccounts(tx, who.accountant, { fundId: fund, memberIds: numbers, type: 'contribution' }))).values()];
    const entries = {
      202510: ['2025-10-01', 'Opening balances', [[bank, '100000.00'], ...members.map((m) => [m, null, '1000.00']), [own, null, '70000.00']]],
      202512: ['2025-12-05', 'Interest received', [[bank, '5000.00'], [interest, null, '5000.00']]],
      202611: ['2026-11-10', 'Bank charges', [[charges, '1250.50'], [bank, null, '1250.50']]],
      202612: ['2026-12-01', 'Advance to a debtor', [[debtors, '120000.00'], [bank, null, '120000.00']]],
    };
    for (let p = '202510'; p <= '202612'; p = periods.next(p)) {
      await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [fund]);
      await insert("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open')", [fund, fund, p]);
      if (!entries[p]) continue;
      const [date, narration, lines] = entries[p];
      await ledger.transaction(async (tx) => ledger.post(tx, who.approver, {
        fundId: fund, date, kind: 'journal', number: await ledger.nextNumber(tx, { fundId: fund, kind: 'journal', date }), reference: 'WT', narration, sourceKey: `walk:${p}`, enteredBy: who.accountant.userId,
        lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit, credit })),
      }));
    }
  } finally {
    await db.close();
  }
}

// ---- lanes ----

const D26 = 'December 2026';
const D25 = 'December 2025';
/** What a line or a total of the statement shows: [name, this column, the one before]. */
const lineOf = async (page, key, by = 'line') => (await main(page).locator(`[data-${by}="${key}"] > span`).allInnerTexts()).map((t) => t.trim().replace(/\s*\n\s*/g, ' '));
const lineNamed = (page, name) => main(page).locator('[data-line]').filter({ hasText: name }).first();
/** Every line and total of the sheet by name. */
const sheetOf = async (page) => Object.fromEntries(await main(page).locator('[data-line], [data-total]').evaluateAll((all) => all.map((el) => { const [name, ...rest] = [...el.children].map((c) => c.innerText.trim().replace(/\s*\n\s*/g, ' ')); return [name, rest]; })));
/** Waits until a choice above the statement has been drawn. */
const showing = (page, text) => page.waitForFunction((t) => { const b = document.querySelector('#app-main [data-statement]'); return b && !b.parentElement.classList.contains('opacity-60') && b.innerText.toLowerCase().includes(t.toLowerCase()); }, text);
async function behind(who, name) {
  await lineNamed(who.page, name).click();
  const dlg = dialog(who.page);
  await visible(dlg, 'make the figure').waitFor();
  await settle(dlg);
  return dlg;
}
const items = (who, dlg) => (who.phone ? dlg.locator('.desk\\:hidden > .rounded-card.border') : dlg.locator('tbody tr'));

async function sheet(viewport, theme) {
  const who = await person('accountant', { viewport, theme, fund: LONG });
  const label = `sheet, ${viewport.width} px`;
  const { page } = who;
  await go(who, 'reports/balance-sheet');
  await showing(page, D25);
  same(await sheetOf(page), {
    'Cash and Bank Balances': ['(16,250.50)', '105,000.00'], // 100,000 + 5,000 - 1,250.50 - 120,000
    Investments: ['Nothing', 'Nothing'], 'Loans to Members': ['Nothing', 'Nothing'], Debtors: ['120,000.00', 'Nothing'], 'Total Assets': ['103,749.50', '105,000.00'],
    'Members\' Contributions': ['30,000.00', '30,000.00'], Creditors: ['Nothing', 'Nothing'], 'Total Liabilities': ['30,000.00', '30,000.00'],
    'Accumulated Fund': ['70,000.00', '70,000.00'], 'Surplus / (Deficit) of Earlier Years, Not Yet Closed': ['5,000.00', 'Nothing'], 'Surplus / (Deficit) for the Year': ['(1,250.50)', '5,000.00'],
    'Total Accumulated Fund and Surplus': ['73,749.50', '75,000.00'], 'Total Liabilities, Fund and Surplus': ['103,749.50', '105,000.00'],
  }, `${label}: every line, by hand, with the year before`);
  check(await visible(main(page), 'The balance sheet balances').isVisible(), `${label}: it says that it balances`);
  await shot(who, 'balance-sheet');

  let dlg = await behind(who, 'Members\' Contributions');
  same(await items(who, dlg).count(), 1, `${label}: the members’ accounts are one row`);
  check(/30 members/.test(await items(who, dlg).first().innerText()), `${label}: which says how many there are`);
  await press(dlg, 'Members');
  await visible(dlg, 'the members who make the figure').waitFor();
  same(await items(who, dlg).count(), 25, `${label}: 25 members a page`);
  await dlg.getByRole('button', { name: 'Next Page' }).click();
  await visible(dlg, 'WT/1030').waitFor();
  same(await items(who, dlg).count(), 5, `${label}: and the other five on the next`);
  check((await dlg.innerText()).includes('30,000.00'), `${label}: with the total of all pages`);
  await shot(who, 'members-behind');
  await press(dlg, 'Members\' Contributions');
  await visible(dlg, 'the accounts that make the figure').waitFor();
  await press(dlg, 'Close');

  dlg = await behind(who, 'Cash and Bank Balances');
  await shot(who, 'accounts-behind');
  await press(dlg, 'History');
  await page.waitForURL(/accounts\/history\?account=\d+&from=202510&to=202612/);
  await visible(main(page), '₦16,250.50 Cr').waitFor();
  check(true, `${label}: an account opens its history, and its balance is the figure`);
  await page.goBack();
  await showing(page, D25);

  await choose(page, main(page), 'upTo', 'September 2026');
  await showing(page, 'September 2025');
  same((await lineOf(page, 'assets', 'total')).slice(1), ['105,000.00', 'Not started'], `${label}: a time before the books says so, not noughts`);
  check(await visible(main(page), `The books of ${LONG} start in October 2025`).isVisible(), `${label}: and why`);
  check(page.url().includes('upTo=202609'), `${label}: the month is kept in the address`);
  await choose(page, main(page), 'upTo', D26);
  await showing(page, D25);

  if (!who.phone) {
    const [file] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Excel')]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await file.path());
    const cash = wb.worksheets[0].getSheetValues().find((r) => r && r[1] === 'Cash and Bank Balances');
    same(cash.slice(1), ['Cash and Bank Balances', -16250.5, 105000], `${label}: Excel has the amounts as numbers to add up`);
    same(file.suggestedFilename(), 'NAVY-LEDGER_TWO_balance-sheet_202612.xlsx', `${label}: and names the fund and month`);
  }
  await press(main(page), 'Print');
  await pdfShown(who, `${label}: it opens as a PDF`);
  await who.done(label);
}

async function surplus() {
  const who = await person('auditor', { fund: LONG });
  const { page } = who;
  await go(who, 'reports/surplus');
  await showing(page, `To ${D25}`);
  same(await lineOf(page, 'foot', 'total'), ['Surplus / (Deficit)', '(1,250.50) Deficit', '5,000.00 Surplus'], 'surplus: the year so far, named in words');
  await choose(page, main(page), 'mode', 'One Month');
  await page.waitForFunction(() => !document.querySelector('#app-main [data-statement]').innerText.toLowerCase().includes('to december'));
  same(await lineOf(page, 'foot', 'total'), ['Surplus / (Deficit)', '0.00 Neither surplus nor deficit', '5,000.00 Surplus'], 'surplus: December alone');
  await choose(page, main(page), 'mode', 'Year to Date');
  await showing(page, `To ${D25}`);

  await choose(page, main(page), 'fund', 'All Funds Together');
  await page.waitForFunction(() => /^All Funds/.test(document.querySelector('#app-main h1').nextElementSibling.innerText));
  const all = (await who.api('/api/reports/surplus?funds=all')).data;
  const each = [];
  const { data: funds } = await who.api('/api/auth/funds');
  const kobo = (t) => BigInt(t.replace('.', ''));
  const dlg = await behind(who, 'Bank Charges');
  const rows = await items(who, dlg).allInnerTexts();
  check(rows.length >= 3 && rows.every((t) => funds.some((f) => t.includes(f.name))), 'surplus: all funds: each account behind a figure names its fund', rows.join(' | '));
  await shot(who, 'all-funds-behind');
  await items(who, dlg).filter({ hasText: 'NAVIP' }).getByRole('button', { name: 'History' }).click();
  await page.waitForURL(/accounts\/history/);
  await visible(main(page), 'NAVIP: every posting on one account').waitFor();
  check(true, 'surplus: a history of another fund opens in that fund');
  for (const f of funds) {
    await who.context.request.put(`${BASE}/api/auth/fund`, { data: { fundId: f.id }, headers: HEADERS });
    each.push((await who.api('/api/reports/surplus')).data.surplus.cells[0].amount);
  }
  same(String(kobo(all.surplus.cells[0].amount)), String(each.reduce((t, a) => t + kobo(a), 0n)), `surplus: all funds is the sum of the ${funds.length}`);

  await page.goto('about:blank'); // the fund was changed from outside: the app is loaded again
  await go(who, 'reports/surplus');
  await choose(page, main(page), 'fund', 'Welfare Loan Fund');
  await page.waitForFunction(() => /^Welfare Loan Fund/.test(document.querySelector('#app-main h1')?.nextElementSibling?.innerText || ''));
  same((await who.api('/api/auth/me')).data.fund.name, 'Welfare Loan Fund', 'surplus: another fund chosen here is the fund worked in');
  await press(main(page), 'Print');
  await pdfShown(who, 'surplus: it opens as a PDF');
  await who.done('surplus');
}

const STATEMENT_NAMES = ['Balance Sheet Report', 'Surplus & Deficit Report', 'Trial Balance', 'Audit Trail', 'Chart of Account', 'Document Enquiry'];
const LOAN_NAMES = ['Loan Register', 'Receivable List', 'Loan Summary', 'Loans Behind', 'Loan Position', 'Batch List', 'Loan Repayment', 'Loan Type and Loan Per Rank'];
const CLAIM_NAMES = { 'Claim Report By Date': 'Claim Report', 'Claim Report By Personnel': 'Claim Report', 'Claim Amounts by Rank': 'Claim Type', 'Navip Report': 'Navip Report', 'Navip Pay Per-Rank': 'Navip Pay Per-Rank' };
const NAMES = [...STATEMENT_NAMES, 'Personnel', 'Contribution Generated', 'Discrepancy', 'Pay Per-Rank', 'Payroll Posting Summary', ...LOAN_NAMES, ...Object.keys(CLAIM_NAMES), 'Investment Register', 'Stock List', 'Nominal Roll', 'Students Fin Record', 'School Summary Reports',
  'Print Payment Schedule', 'Print Discrepancy Report', 'Defaulter for the Year', 'Claim Payment Proposal', 'Claim Status', 'School Fee', 'Static Table', 'System Audit Trail'];
const cards = (page) => main(page).locator('section a');
const names = (page) => cards(page).locator('b').allInnerTexts();

/** The list is `all`, in this order, and each of `open` opens its page. */
async function opens(who, all, open, label) {
  const { page } = who;
  await go(who, 'reports');
  same(await names(page), all, `${label}: every report whose page is built, in the demo’s order`);
  for (const [i, name] of all.entries()) {
    if (!open.includes(name)) continue;
    await go(who, 'reports');
    await onto(page, () => cards(page).nth(i).click());
    const heading = await main(page).locator('h1').first().innerText();
    const mode = { 'Trial Balance': 'Main Ledger' }[name];
    const want = { 'Audit Trail': 'Account History', 'Payroll Posting Summary': 'Payroll Months', ...Object.fromEntries(LOAN_NAMES.map((n) => [n, { 'Loan Repayment': n, 'Loan Type and Loan Per Rank': 'Loan Type' }[n] || 'Loan Reports'])), ...CLAIM_NAMES, 'Nominal Roll': 'School Reports', 'School Summary Reports': 'School Reports', 'Students Fin Record': 'School Reports', 'Print Payment Schedule': 'Payment Processing', 'Print Discrepancy Report': 'Payment Processing', 'Defaulter for the Year': 'Payment Processing', 'Claim Payment Proposal': 'Student Claims', 'Claim Status': 'Student Claims', 'School Fee': 'School Administration', 'Static Table': 'Ranks', 'System Audit Trail': 'Audit Trail' }[name] || name;
    const shown = mode ? await main(page).locator('.custom-dropdown-wrapper[name="mode"] input:not(.custom-dropdown-hidden)').first().inputValue() : undefined;
    same([heading, shown], [want, mode], `${label}: ${name} opens its page${mode ? ` on ${mode}` : ''}`);
  }
}

// the list follows the fund in view: NAVIP has contributions, the Welfare Loan Fund lends
const SAVED_NAMES = ['Contribution Generated', 'Discrepancy', 'Pay Per-Rank', 'Navip Report', 'Navip Pay Per-Rank'];
async function list() {
  const lending = await person('admin', { fund: 'Welfare Loan Fund' });
  await opens(lending, NAMES.filter((n) => !SAVED_NAMES.includes(n)), LOAN_NAMES, 'list, a fund that lends');
  await lending.done('list, a fund that lends');

  const who = await person('admin');
  const { page } = who;
  const mine = NAMES.filter((n) => !LOAN_NAMES.includes(n));
  await opens(who, mine, mine, 'list');
  await go(who, 'reports');
  const box = main(page).locator('input[type="search"]');
  await box.fill('surplus');
  await page.waitForFunction(() => document.querySelectorAll('#app-main section a').length === 1);
  same(await names(page), ['Surplus & Deficit Report'], 'list: the search finds by name');
  await box.fill('voucher');
  await page.waitForFunction(() => document.querySelector('#app-main section a b')?.innerText === 'Document Enquiry');
  check(true, 'list: and by what it shows');
  await box.fill('zzzz');
  await visible(main(page), 'No Report Matches').waitFor();
  await who.done('list, administrator');

  const loans = await person('loans');
  await go(loans, 'reports');
  const seen = await names(loans.page);
  check(!seen.some((n) => STATEMENT_NAMES.slice(0, 2).includes(n)) && !seen.includes('System Audit Trail') && seen.includes('Personnel'), 'list: a Loans Officer sees only what the role opens', seen.join(', '));
  await go(loans, 'reports/balance-sheet');
  check(!(await main(loans.page).locator('[data-statement]').count()), 'list: and a statement’s address opens nothing for that role');
  same((await loans.context.request.get(`${BASE}/api/reports/balance-sheet`)).status(), 403, 'list: nor does the server answer');
  await loans.done('list, Loans Officer');
}

async function search() {
  const who = await person('auditor', { fund: LONG });
  const { page } = who;
  await go(who, 'dashboard');
  for (const [typed, line, route] of [
    ['Balance Sheet Report', 'Reports · Balance Sheet Report', 'reports/balance-sheet'], ['Balsheet Report', 'Reports · Balance Sheet Report', 'reports/balance-sheet'],
    ['Surplus & Deficit Report', 'Reports · Surplus & Deficit Report', 'reports/surplus'], ['Suplus/Deficit Report', 'Reports · Surplus & Deficit Report', 'reports/surplus'],
    ['Surplus and Deficit', 'Reports · Surplus & Deficit Report', 'reports/surplus'], ['Reports', 'Reports', 'reports'],
  ]) {
    await page.keyboard.press('Control+k');
    const field = page.getByRole('combobox', { name: 'Search screens' });
    await field.fill(typed);
    const first = page.locator('#palette-results [role="option"]').first();
    const said = (await first.locator('b').innerText()).trim();
    await onto(page, () => first.click());
    same([said, page.url().split('#')[1]], [line, route], `search: "${typed}" finds ${line}`);
  }
  await who.done('search');
}

async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme, fund: LONG });
  const label = `pages, ${viewport.width} px ${theme}`;
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, `page-${name.replace(/\W+/g, '-').toLowerCase()}`); };
  for (const [address, title] of [['reports', 'Reports'], ['reports/balance-sheet', 'Balance Sheet Report'], ['reports/balance-sheet?funds=all', 'Balance Sheet Report'], ['reports/surplus', 'Surplus & Deficit Report'], ['reports/surplus?mode=month&funds=all', 'Surplus & Deficit Report'], ['reports/balance-sheet?upTo=202601', 'Balance Sheet Report']]) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (h1 !== title) wide.push(`${address} is headed ${h1}`);
    await fits(address);
  }
  await go(who, 'reports/balance-sheet?funds=all');
  await behind(who, 'Surplus / (Deficit) for the Year');
  await fits('dialog all funds');
  await page.keyboard.press('Escape');
  if (who.phone) {
    check((await page.locator('#phone-header').innerText()).includes('Balance Sheet'), `${label}: the header names the page`);
    await page.getByRole('link', { name: 'Back' }).first().click();
    await page.waitForFunction(() => window.location.hash === '#reports');
  } else {
    same((await page.locator('#rail [aria-current="page"]').first().innerText()).trim(), 'Reports', `${label}: Reports is marked in the menu`);
  }
  same(wide, [], `${label}: every page and dialog opens and fits`);
  await who.done(label);
}

/** By itself, after the others: one kobo is put into a fund's balances from outside, and taken out again. */
async function wrong() {
  const where = `FROM \`${DATABASE}\`.funds f JOIN \`${DATABASE}\`.accounts a ON a.id = f.trustee_account_id WHERE f.name = '${LONG}'`;
  await onServer(`INSERT INTO \`${DATABASE}\`.account_balances (fund_id, account_id, period, debit, credit) SELECT f.id, a.id, '202612', 0.01, 0 ${where}`);
  try {
    const who = await person('auditor', { fund: LONG });
    const { page } = who;
    await go(who, 'reports/balance-sheet');
    const alert = main(page).locator('[role="alert"]').filter({ hasText: 'balance' });
    await alert.waitFor();
    const said = await alert.innerText();
    check(said.includes('does not balance') && said.includes('December 2026 0.01; December 2025 0.00'), 'wrong: it says that it does not balance, and by how much', said);
    const [red, plain] = await alert.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(document.body).color]);
    const [r, g, b] = red.match(/\d+/g).map(BigInt);
    check(red !== plain && r > g && r > b, 'wrong: in red', red);
    same((await lineOf(page, 'assets', 'total')).slice(1), ['103,749.51', '105,000.00'], 'wrong: and the figures still show');
    await shot(who, 'does-not-balance');
    await who.done('wrong');
  } finally {
    await onServer(`DELETE FROM \`${DATABASE}\`.account_balances WHERE account_id = (SELECT trustee_account_id FROM \`${DATABASE}\`.funds WHERE name = '${LONG}')`);
  }
}

const LANES = {
  sheet: () => Promise.all([sheet(DESKTOP, 'light'), sheet(PHONE, 'dark')]), surplus, list, search,
  pages: () => Promise.all([pages(DESKTOP, 'light'), pages(DESKTOP, 'dark'), pages(PHONE, 'light'), pages(PHONE, 'dark')]),
};

async function walk() {
  if (!['development', 'test'].includes(process.env.NODE_ENV)) throw new Error('This is for a development database only: set NODE_ENV=development in .env.');
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await onServer(`DROP DATABASE IF EXISTS \`${DATABASE}\``);
  await onServer(`CREATE DATABASE \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  let server;
  const attempt = (name, lane) => lane().catch((err) => {
    check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/statements-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
  });
  try {
    run(['migrate.js', 'up']);
    run(['migrate.js', 'seed']);
    run(['scripts/dev/demo-books.js']);
    await twoYears();
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'loans', 'auditor');
    browser = await chromium.launch();
    await Promise.all(Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name)).map(([name, lane]) => attempt(name, lane)));
    if (!ONLY || ONLY.includes('wrong')) await attempt('wrong', wrong);
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    const books = run(['scripts/ledger-check.js']);
    check(/no differences/.test(books), 'ledger:check finds every balance agrees with the journal', books);
  } finally {
    if (browser) await browser.close();
    if (twoStep) await twoStep.close();
    if (server) { server.removeAllListeners('exit'); server.kill(); }
    await onServer(`DROP DATABASE IF EXISTS \`${DATABASE}\``);
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= 300, 'the walk-through runs within 5 minutes', `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed\nTotal time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

walk().catch((err) => { console.error(err); process.exit(1); });
