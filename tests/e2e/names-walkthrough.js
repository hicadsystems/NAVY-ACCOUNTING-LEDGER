#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the names, the menu, the tabs and the sign-in page. Uses the Playwright installed on the machine
 * (not a project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/names-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_names), fills it with the demo books, starts
 * its own server on NAMES_PORT (3050), and drops the database and stops the server at the end. Nothing else is touched.
 * ONLY=menu,search runs some of the parts; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a
 * run over 5 minutes.
 *
 *   menu      the menu's names and order, the module tabs, the page titles, the phone's bar and More, the names in
 *             Manage Roles and the file names of the printouts
 *   search    every old name in Search Screens, each opening its page on the right tab or dialog; who is offered what
 *   tabs      at 390 px, a page's own tab that is off the edge is brought to the middle
 *   scroll    the side menu keeps its scroll place from page to page and shows the open line
 *   signin    the sea chart at 1440 and 390 px, light and dark: it stands still but for the ships, stays still for
 *             reduced motion, and the words keep a contrast of 4.5:1 or better on every view that shares the canvas
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_names`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.NAMES_PORT || '3050';
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS || '';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PASSWORD = 'Ledger@123';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const HEADERS = { 'X-Requested-With': 'navy-ledger' };
const NEW_FUND = 'Car Refurbishing Loan Fund'; // the demo fund whose open balance is not loaded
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

async function person(username, { viewport = DESKTOP, theme = 'light', fund = 'NAVIP' } = {}) {
  const phone = viewport.width < 700;
  const context = await browser.newContext({ viewport, colorScheme: theme, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const answer = await twoStep.apiSignIn(context.request, BASE, { username, password: PASSWORD });
  if (answer.status !== 200) throw new Error(`${username} could not sign in: ${JSON.stringify(answer.body)}`);
  const api = async (url) => (await context.request.get(`${BASE}${url}`)).json();
  const { data: funds } = await api('/api/auth/funds');
  await context.request.put(`${BASE}/api/auth/fund`, { data: { fundId: funds.find((f) => f.name === fund).id }, headers: HEADERS });
  const who = { username, page, context, phone, theme, api };
  who.done = async (label) => { check(!errors.length, `${label}: no browser errors`, errors.join(' | ')); await context.close(); };
  return who;
}

const drawn = (page) => page.waitForFunction(() => { const m = document.querySelector('#app-main'); return m && m.querySelector('h1') && !m.textContent.includes('Loading'); });
async function go(who, address) {
  if (who.page.url().endsWith(`#${address}`)) await who.page.goto('about:blank');
  await who.page.goto(`${BASE}/app.html#${address}`);
  await drawn(who.page);
}
const shot = async (who, name) => {
  if (!SHOTS) return;
  await who.page.waitForTimeout(300);
  await who.page.screenshot({ path: path.join(SHOTS, `${name}-${who.phone ? 'phone' : 'desktop'}-${who.theme}.png`) });
};
const texts = async (locator) => (await locator.allTextContents()).map((t) => t.trim()).filter(Boolean);

// ---- the menu -----------------------------------------------------------------------------------------------

const RAIL = ['Overview', 'Dashboard', 'Accounting', 'Document Processing', 'Personnel', 'Contribution', 'Payroll', 'Benefits', 'Loan Processing', 'Claim Processing', 'Navip', 'Investment Register', 'School', 'Overview', 'Student Records', 'Payment Processing', 'Student Claims', 'School Administration', 'School Reports', 'Period and Reports', 'Period Processing', 'Reports', 'Administration', 'Static Table', 'System Administration'];
const DOCUMENT_TABS = ['Document Enquiry', 'Chart of Account', 'Account History', 'Trial Balance', 'Fund Type'];
const PERSONNEL_TABS = ['Personnel', 'Refresh From Payroll'];
const CONTRIBUTION_TABS = ['Contribution Generated', 'Discrepancy', 'Pay Per-Rank'];
const PAYROLL_TABS = ['Months', 'Pay Codes'];
const LOAN_TABS = ['Loan Register', 'Batch Approval', 'Loan Repayment', 'Loan Refund', 'Loan Type', 'Reports'];
const CLAIM_TABS = ['Claim Application', 'Claim Application Approval', 'Claim Type', 'Claim Report'];
const NAVIP_TABS = ['Navip', 'Navip Report', 'Pay Per-Rank'];
const INVESTMENT_TABS = ['Investment Register', 'Stock List'];
const PERIOD_TABS = ['Open Balance', 'Month End Processing', 'Year End Processing'];
const TAB_ROWS = [
  ['accounts/documents', DOCUMENT_TABS],
  ['members', PERSONNEL_TABS],
  ['contributions/monthly', CONTRIBUTION_TABS],
  ['payroll/months', PAYROLL_TABS],
  ['loans', LOAN_TABS],
  ['claims', CLAIM_TABS],
  ['navip', NAVIP_TABS],
  ['investments', INVESTMENT_TABS],
  ['accounts/opening', PERIOD_TABS],
  ['tables/rank', ['Rank', 'States', 'Local Government', 'Relationship', 'Bank']],
  ['admin/users', ['Manage Users', 'Manage Roles', 'Manage Password', 'Audit Trail', 'Settings']],
  // the school's pages are lines of the menu, with no row of tabs above them
  ...['school', 'school/students', 'school/payments', 'school/claims', 'school/admin', 'school/reports'].map((route) => [route, []]),
];
const TITLES = [
  ['accounts/documents', 'Document Enquiry'], ['accounts/chart', 'Chart of Account'], ['accounts/history', 'Account History'], ['accounts/trial-balance', 'Trial Balance'], ['accounts/funds', 'Fund Type'],
  ['members', 'Personnel'], ['members/refresh', 'Refresh From Payroll'], ['contributions/monthly', 'Contribution Generated'], ['contributions/discrepancies', 'Discrepancy'], ['contributions/rates', 'Pay Per-Rank'],
  ['payroll/months', 'Payroll Months'], ['payroll/codes', 'Pay Codes'],
  ['loans', 'Loan Register'], ['loans/payments', 'Batch Approval'], ['loans/repayments', 'Loan Repayment'], ['loans/refunds', 'Loan Refund'], ['loans/types', 'Loan Type'], ['loans/reports', 'Loan Reports'], ['claims', 'Claim Application'], ['claims/payments', 'Claim Application Approval'], ['claims/types', 'Claim Type'], ['claims/reports', 'Claim Report'], ['navip', 'Navip'], ['navip/schedule', 'Navip Report'], ['navip/amounts', 'Navip Pay Per-Rank'], ['investments', 'Investment Register'], ['investments/shares', 'Stock List'],
  ['accounts/opening', 'Open Balance'], ['accounts/month-end', 'Month End Processing'], ['accounts/year-end', 'Year End Processing'],
  ['school', 'School Overview'], ['school/students', 'Student Records'], ['school/payments', 'Payment Processing'], ['school/claims', 'Student Claims'], ['school/admin', 'School Administration'], ['school/reports', 'School Reports'],
  ['reports', 'Reports'], ['reports/balance-sheet', 'Balance Sheet Report'], ['reports/surplus', 'Surplus & Deficit Report'],
];

async function menu() {
  for (const theme of ['light', 'dark']) {
    const who = await person('admin', { theme });
    const { page } = who;
    await go(who, 'dashboard');
    // the menu follows the fund in view: what a fund does not have is not in it
    same(await texts(page.locator('#rail nav > *')), RAIL.filter((t) => t !== 'Loan Processing'), `menu, ${theme}: the names and their order, in a fund with contributions`);
    const lending = await person('admin', { theme, fund: NEW_FUND });
    await go(lending, 'dashboard');
    same(await texts(lending.page.locator('#rail nav > *')), RAIL.filter((t) => !['Contribution', 'Navip'].includes(t)), `menu, ${theme}: the same in a fund that lends`);
    await lending.done(`menu, ${theme}, a fund that lends`);
    for (const [route, tabs] of TAB_ROWS) {
      await go(who, route);
      same(await texts(page.locator('#module-tabs a:visible')), tabs, `menu, ${theme}: the tabs of ${route}`);
      await shot(who, `menu-${route.replace('/', '-')}`);
    }
    for (const [route, title] of TITLES) {
      await go(who, route);
      const h1 = (await page.locator('#app-main h1').first().innerText()).trim();
      check(h1.startsWith(title), `menu, ${theme}: ${route} is headed ${title}`, h1);
    }
    await who.done(`menu, ${theme}`);
  }

  const phone = await person('admin', { viewport: PHONE });
  await go(phone, 'accounts/month-end');
  same(await texts(phone.page.locator('#bottom-bar > *')), ['Home', 'Documents', 'Personnel', 'Payroll', 'More'], 'menu, 390 px: the bottom bar');
  await phone.page.locator('#bottom-bar button').last().click();
  const sheet = phone.page.locator('#overlay-root [role="dialog"]');
  await sheet.waitFor();
  same(await texts(sheet.locator('a')), ['Home', 'Document Processing', 'Personnel', 'Contribution', 'Payroll', 'Claim Processing', 'Navip', 'Investment Register', 'Overview', 'Student Records', 'Payment Processing', 'Student Claims', 'School Administration', 'School Reports', 'Period Processing', 'Reports', 'Static Table', 'System Administration'], 'menu, 390 px: More lists the modules in the menu’s order');
  await shot(phone, 'menu-more');
  await phone.done('menu, 390 px');

  const admin = await person('admin');
  const { data } = await admin.api('/api/access/privileges');
  const screens = (label) => data.modules.filter((m) => m.label === label).flatMap((m) => m.screens.map((s) => s.label)).sort();
  same(screens('Document Processing'), [...DOCUMENT_TABS].sort(), 'Manage Roles: the screens of Document Processing');
  same(screens('Personnel'), ['Personnel', 'Refresh From Payroll', 'Beneficiaries'].sort(), 'Manage Roles: the screens of Personnel');
  // whoever may see Contribution Generated may see Discrepancy: one privilege
  same(screens('Contribution'), ['Contribution Generated', 'Pay Per-Rank'], 'Manage Roles: the screens of Contribution');
  same(screens('Payroll'), [...PAYROLL_TABS].sort(), 'Manage Roles: the screens of Payroll');
  // whoever may see Batch Approval may see Loan Refund: one privilege
  same(screens('Loan Processing'), LOAN_TABS.filter((t) => t !== 'Loan Refund').map((t) => (t === 'Reports' ? 'Loan Reports' : t)).sort(), 'Manage Roles: the screens of Loan Processing');
  same(screens('Period Processing'), [...PERIOD_TABS].sort(), 'Manage Roles: the screens of Period Processing');
  same(screens('Reports'), ['Balance Sheet, Surplus and Deficit'], 'Manage Roles: the statements are under Reports');
  check(screens('Static Table').length === 5, 'Manage Roles: the static tables are under Static Table');

  const file = async (url) => (/filename="?([^";]+)/.exec((await admin.context.request.get(`${BASE}${url}`)).headers()['content-disposition'] || '') || [])[1] || '';
  const names = [
    ['/api/chart/print/accounts', /^NAVY-LEDGER_[A-Z]{3}_chart-of-account\.pdf$/], ['/api/chart/print/mains', /^NAVY-LEDGER_[A-Z]{3}_main-account\.pdf$/],
    ['/api/chart/print/members', /^NAVY-LEDGER_[A-Z]{3}_member-accounts\.pdf$/], ['/api/chart/print/lines', /^NAVY-LEDGER_[A-Z]{3}_balance-sheet-list\.pdf$/],
    ['/api/funds/print', /^NAVY-LEDGER_fund-type\.pdf$/], ['/api/opening/template', /^NAVY-LEDGER_[A-Z]{3}_open-balance_template\.xlsx$/],
  ];
  for (const [url, want] of names) {
    const got = await file(url);
    check(want.test(got), `printouts: ${url} saves as ${got}`, got);
  }
  await admin.done('names in roles and files');
}

// ---- Search Screens -----------------------------------------------------------------------------------------

const D = 'Document Processing';
const P = 'Period Processing';
// what is typed (old names and old spellings), the line that must be offered, the address, and what the page then shows
const SEARCHES = [
  [['Document Enquiry', 'Receipt Number', 'Reciept Number'], `${D} · Document Enquiry`, 'accounts/documents', {}],
  [['Document Capture'], `${D} · Document Capture`, 'accounts/documents', { dialog: 'Document Capture', type: 'Receipt' }],
  [['Payment Capture'], `${D} · Payment Capture`, 'accounts/documents', { dialog: 'Document Capture', type: 'Payment' }],
  [['Document Reversal', 'Batch Number'], `${D} · Document Reversal`, 'accounts/documents', { tab: 'Posted' }],
  [['Chart of Account', 'Chart of Account List'], `${D} · Chart of Account`, 'accounts/chart', { tab: 'Chart of Account' }],
  [['Create Chart of Account'], `${D} · Create Chart of Account`, 'accounts/chart', { tab: 'Chart of Account', dialog: 'Create Chart of Account' }],
  [['Main Account', 'Main Account List'], `${D} · Main Account`, 'accounts/chart', { tab: 'Main Account' }],
  [['Create Main Account'], `${D} · Create Main Account`, 'accounts/chart', { tab: 'Main Account', dialog: 'Create Main Account' }],
  [['Balance Sheet', 'Balance Sheet List', 'Balsheet List'], `${D} · Balance Sheet`, 'accounts/chart', { tab: 'Balance Sheet' }],
  [['Create Balance Sheet'], `${D} · Create Balance Sheet`, 'accounts/chart', { tab: 'Balance Sheet', dialog: 'Create Balance Sheet' }],
  [['Fund Type', 'Fund Type List'], `${D} · Fund Type`, 'accounts/funds', {}],
  [['Create Fund Type'], `${D} · Create Fund Type`, 'accounts/funds', { dialog: 'Create Fund Type' }],
  [['Active Personnel', 'Personnels', 'Person'], 'Personnel · Active Personnel', 'members', { tab: 'Active Personnel' }],
  [['In-Active Personnel', 'Inactive Personels'], 'Personnel · In-Active Personnel', 'members', { tab: 'In-Active Personnel' }],
  [['Beneficiary'], 'Personnel · Beneficiary', 'members', {}],
  [['Contribution Generated'], 'Contribution · Contribution Generated', 'contributions/monthly', {}],
  [['Contribution Discrepancy', 'Discrepancy Report', 'Variance'], 'Contribution · Contribution Discrepancy', 'contributions/discrepancies', {}],
  [['Pay Per-Rank', 'Payperrank List', 'PFFundRate'], 'Contribution · Pay Per-Rank', 'contributions/rates', {}],
  [['Create Payperrank'], 'Contribution · Create Payperrank', 'contributions/rates', {}],
  [['Contribution Update'], 'Payroll · Contribution Update', 'payroll/months', {}],
  [['Loan Update'], 'Payroll · Loan Update', 'payroll/months', {}],
  // this fund has no loan type yet, so the application form stays shut here: loans-walkthrough.js opens it
  [['Loan Register'], 'Loan Processing · Loan Register', 'loans', { tab: 'Approve Loan' }],
  [['Loan Application', 'Loan Application Register List'], 'Loan Processing · Loan Application', 'loans', {}],
  [['Loan Application Upload', 'Loan Upload'], 'Loan Processing · Loan Application Upload', 'loans', { dialog: 'Loan Application Upload' }],
  [['Approve Loan', 'Loan Approval'], 'Loan Processing · Approve Loan', 'loans', { tab: 'Approve Loan' }],
  [['Loan Register Progressing'], 'Loan Processing · Loan Register Progressing', 'loans', { tab: 'Loan Register Progressing' }],
  [['Loan Enquiry'], 'Loan Processing · Loan Enquiry', 'loans', { tab: 'Loan Enquiry' }],
  [['Batch Approval'], 'Loan Processing · Batch Approval', 'loans/payments', {}],
  [['Loan Repayment', 'Generate Repayment'], 'Loan Processing · Loan Repayment', 'loans/repayments', { tab: 'All' }],
  [['Loan Repayment Upload', 'Loan Disc Upload'], 'Loan Processing · Loan Repayment Upload', 'loans/repayments', { dialog: 'Loan Repayment Upload' }],
  [['Loan Discrepancy'], 'Loan Processing · Loan Discrepancy', 'loans/repayments', { tab: 'Loan Discrepancy' }],
  [['Loan Reversal'], 'Loan Processing · Loan Reversal', 'loans/repayments', { tab: 'Outside Payroll' }],
  [['Loan Type', 'Loan Type List'], 'Loan Processing · Loan Type', 'loans/types', { tab: 'Loan Type' }],
  [['Create Loan Type'], 'Loan Processing · Create Loan Type', 'loans/types', { dialog: 'Create Loan Type' }],
  [['Review Loan Type'], 'Loan Processing · Review Loan Type', 'loans/types', { tab: 'Review Loan Type' }],
  [['Loan Per Rank', 'LoanPerRank List'], 'Loan Processing · Loan Per Rank', 'loans/types', { tab: 'Loan Per Rank' }],
  [['Batch List'], 'Loan Processing · Batch List', 'loans/reports', { tab: 'Batch List' }],
  [['Receivable List', 'Loan Receivable'], 'Loan Processing · Receivable List', 'loans/reports', { tab: 'Receivable List' }],
  [['Loan Summary'], 'Loan Processing · Loan Summary', 'loans/reports', { tab: 'Loan Summary' }],
  [['Loan Position', 'Loan Account'], 'Loan Processing · Loan Position', 'loans/reports', { tab: 'Loan Position' }],
  [['Loan Register Report'], 'Loan Processing · Loan Register Report', 'loans/reports', { tab: 'Loan Register' }],
  // no claim type is approved in this database: claims-walkthrough.js opens the forms
  [['Claim Application', 'Claim Register'], 'Claim Processing · Claim Application', 'claims', {}],
  [['Claim Application Upload', 'Claim Upload'], 'Claim Processing · Claim Application Upload', 'claims', {}],
  [['Claim Approval', 'Pending Claim'], 'Claim Processing · Claim Approval', 'claims', { tab: 'Claim Approval' }],
  [['Claim Reversal'], 'Claim Processing · Claim Reversal', 'claims', { tab: 'Paid' }],
  [['Claim Application Approval'], 'Claim Processing · Claim Application Approval', 'claims/payments', {}],
  [['Claim Type', 'Cliam Type'], 'Claim Processing · Claim Type', 'claims/types', { tab: 'Claim Type' }],
  [['Claim Report By Date'], 'Claim Processing · Claim Report By Date', 'claims/reports', { tab: 'Claim Report By Date' }],
  [['Claim Report By Personnel', 'Personel Claim'], 'Claim Processing · Claim Report By Personnel', 'claims/reports', { tab: 'Claim Report By Personnel' }],
  [['Navips'], 'Navip · Navip', 'navip', {}],
  [['Navip Report'], 'Navip · Navip Report', 'navip/schedule', { tab: 'By Batch' }],
  [['Navip Claim Report By Date'], 'Navip · Navip Claim Report By Date', 'navip/schedule', { tab: 'Claim Report By Date' }],
  [['Payperrank Navip'], 'Navip · Payperrank Navip', 'navip/amounts', {}],
  // this fund has no investment accounts yet, so the two forms stay shut here: investments-walkthrough.js opens them
  [['Investment Register: Money Market', 'Create Investment Register Money Market'], 'Investment Register · Investment Register: Money Market', 'investments', {}],
  [['Investment Register: Capital Market', 'Create Investment Capital Market', 'Registra'], 'Investment Register · Investment Register: Capital Market', 'investments', {}],
  [['Outstanding Investment'], 'Investment Register · Outstanding Investment', 'investments', { tab: 'Outstanding Investment' }],
  [['Stock List'], 'Investment Register · Stock List', 'investments/shares', {}],
  [['Create Stock'], 'Investment Register · Create Stock', 'investments/shares', { dialog: 'Create Stock' }],
  [['Open Balance'], `${P} · Open Balance`, 'accounts/opening', {}],
  [['Open Balance Upload', 'Open Balance Application Upload'], `${P} · Open Balance Upload`, 'accounts/opening', { dialog: 'Open Balance Application Upload' }],
  [['Month End Processing', 'Month End'], `${P} · Month End Processing`, 'accounts/month-end', {}],
  [['Year End Processing', 'Year End', 'Update Year'], `${P} · Year End Processing`, 'accounts/year-end', {}],
  [['Relationship'], 'Static Table · Relationship', 'tables/relationship', {}],
  [['Create Relationship'], 'Static Table · Create Relationship', 'tables/relationship', { dialog: 'Create Relationship' }],
  [['Balance Sheet Report', 'Balsheet Report', 'BalanceSheet Report'], 'Reports · Balance Sheet Report', 'reports/balance-sheet', {}],
  [['Surplus & Deficit Report', 'Suplus/Deficit Report', 'Surplus and Deficit'], 'Reports · Surplus & Deficit Report', 'reports/surplus', {}],
  [['Trial Balance Report'], 'Reports · Trial Balance Report', 'accounts/trial-balance', { indicator: 'Subsidiary Ledger' }],
  [['Main Trial Balance Report'], 'Reports · Main Trial Balance Report', 'accounts/trial-balance', { indicator: 'Main Ledger' }],
  [['Audit Trail', 'Account History'], 'Reports · Audit Trail', 'accounts/history', {}],
  [['Add User'], 'System Administration · Add User', 'admin/users', { dialog: 'Add User' }],
  [['Add Roles', 'Add Role'], 'System Administration · Add Roles', 'admin/roles', { dialog: 'Add Role' }],
];

async function type(page, text) {
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name: 'Search screens' });
  await box.waitFor();
  await box.fill(text);
  return page.locator('#palette-results [role="option"]');
}

// the jobs of contributions and Navip are offered in a fund that has them; all the others in the fund that lends
const SAVED = /^(Contribution|Navip) · /;
async function search() {
  await searchIn(NEW_FUND, SEARCHES.filter(([, line]) => !SAVED.test(line)), 'Contribution Generated');
  await searchIn('NAVIP', SEARCHES.filter(([, line]) => SAVED.test(line)), 'Loan Register');
}

async function searchIn(fund, list, absent) {
  const who = await person('admin', { fund });
  const { page } = who;
  await go(who, 'dashboard');
  await (await type(page, absent)).first().waitFor({ timeout: 1500 }).catch(() => null);
  check(!(await texts(page.locator('#palette-results [role="option"] b'))).some((t) => t.endsWith(`· ${absent}`)), `search: ${absent} is not offered in ${fund}`);
  await page.keyboard.press('Escape');
  for (const [names, line, route, want] of list) {
    for (const [i, name] of names.entries()) {
      const options = await type(page, name);
      const offered = await texts(options.locator('b'));
      const at = offered.indexOf(line);
      // the old name itself comes first; another of its names is at least offered
      const ok = i === 0 ? at === 0 : at >= 0;
      check(ok, `search "${name}": ${line} is ${i === 0 ? 'first' : 'offered'}`, offered.join(' | '));
      if (at < 0) { await page.keyboard.press('Escape'); continue; }
      // the page in view is marked, so that what is read next is the page drawn after the choice
      await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
      await options.nth(at).click();
      // a page may write the tab it opened on into its address (loans/reports?report=position)
      await page.waitForFunction((hash) => (location.hash === `#${hash}` || location.hash.startsWith(`#${hash}?`)) && !document.querySelector('#app-main h1[data-before]'), route);
      await drawn(page);
      const said = [];
      if (want.tab) {
        const tab = page.locator('#app-main [role="tab"][aria-selected="true"]');
        await tab.waitFor();
        const label = (await tab.innerText()).replace(/\s*\d+$/, '').trim();
        if (label !== want.tab) said.push(`tab ${label}`);
      }
      if (want.dialog) {
        const dialog = page.locator('#overlay-root [role="dialog"]').last();
        await dialog.waitFor({ timeout: 5000 }).catch(() => said.push('no dialog'));
        if (!said.includes('no dialog')) {
          const title = (await dialog.locator('h2').first().innerText()).trim();
          if (title !== want.dialog) said.push(`dialog ${title}`);
          if (want.type) {
            const kind = await dialog.getByLabel('Document Type').inputValue();
            if (kind !== want.type) said.push(`type ${kind}`);
          }
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'detached' }).catch(() => {});
        }
      }
      if (want.indicator) {
        const shown = await page.locator('#app-main .custom-dropdown-wrapper[name="mode"] input:not(.custom-dropdown-hidden)').first().inputValue();
        if (shown !== want.indicator) said.push(`indicator ${shown}`);
      }
      if (want.tab || want.dialog || want.indicator) check(!said.length, `search "${name}": opens ${[want.tab && `the ${want.tab} tab`, want.dialog, want.type, want.indicator].filter(Boolean).join(', ')}`, said.join(', '));
    }
  }
  await who.done('search, admin');

  const auditor = await person('auditor');
  await go(auditor, 'dashboard');
  for (const name of ['Document Capture', 'Create Chart of Account', 'Open Balance Upload', 'Add User']) {
    const offered = await texts((await type(auditor.page, name)).locator('b'));
    check(!offered.some((t) => t.endsWith(`· ${name}`)), `search, auditor: "${name}" is not offered to a role that may not add`, offered.join(' | '));
    await auditor.page.keyboard.press('Escape');
  }
  await auditor.done('search, auditor');
}

// ---- a page's own tabs --------------------------------------------------------------------------------------

const place = (page) => page.evaluate(() => {
  const row = document.querySelector('#app-main [role="tablist"]');
  const tab = row.querySelector('[aria-selected="true"]');
  const [r, t] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
  return { off: (t.left + t.width / 2) - (r.left + r.width / 2), left: row.scrollLeft, max: row.scrollWidth - row.clientWidth, inside: t.left >= r.left - 1 && t.right <= r.right + 1 };
});
// in the middle, or as near as the row's end allows
const middled = (p) => Math.abs(p.off) <= 2 || (p.left <= 1 && p.off < 0) || (p.left >= p.max - 1 && p.off > 0);

async function tabs() {
  for (const theme of ['light', 'dark']) {
    const who = await person('admin', { viewport: PHONE, theme });
    const { page } = who;
    for (const route of ['accounts/documents', 'accounts/chart']) {
      await go(who, route);
      const keys = await page.locator('#app-main [role="tab"]').evaluateAll((els) => els.map((e) => e.dataset.tab));
      let centred = 0;
      let wasOff = 0;
      for (const key of [...keys].reverse().concat(keys)) {
        const off = await page.evaluate((k) => {
          const row = document.querySelector('#app-main [role="tablist"]');
          const tab = row.querySelector(`[data-tab="${k}"]`);
          const [r, t] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
          tab.click(); // from the page, so that nothing scrolls the row for us
          return t.right > r.right + 1 || t.left < r.left - 1;
        }, key);
        await page.waitForTimeout(150);
        const p = await place(page);
        if (off) wasOff += 1;
        if (Math.abs(p.off) <= 2 && p.left > 1) centred += 1;
        if (!middled(p) || !p.inside) check(false, `tabs, 390 px ${theme}: ${route} ${key} is brought to the middle`, JSON.stringify(p));
      }
      const { max } = await place(page);
      check(max > 0 && wasOff > 0 && centred > 0, `tabs, 390 px ${theme}: ${route}, ${wasOff} tabs off the edge were brought in, ${centred} to the very middle`, `overflow ${max}, off ${wasOff}, centred ${centred}`);
    }
    await go(who, 'dashboard');
    const offered = await type(page, 'Document Reversal');
    await offered.first().click();
    await page.waitForSelector('#app-main [role="tab"][aria-selected="true"][data-tab="posted"]');
    await page.waitForTimeout(400); // the counts arrive and move the tabs
    const p = await place(page);
    check(middled(p) && p.inside, `tabs, 390 px ${theme}: the Posted tab opened from Search Screens is in the middle`, JSON.stringify(p));
    await shot(who, 'tabs-posted');
    await who.done(`tabs, 390 px ${theme}`);
  }
}

// ---- the side menu keeps its place --------------------------------------------------------------------------

async function scroll() {
  const who = await person('admin', { viewport: { width: 1440, height: 330 } });
  const { page } = who;
  await go(who, 'accounts/documents');
  const read = () => page.evaluate(() => {
    const nav = document.querySelector('#rail [data-rail-scroll]');
    const cur = nav.querySelector('[aria-current="page"]');
    const [n, c] = [nav.getBoundingClientRect(), cur.getBoundingClientRect()];
    return { top: Math.round(nav.scrollTop), max: nav.scrollHeight - nav.clientHeight, open: cur.textContent.trim(), seen: c.top >= n.top - 1 && c.bottom <= n.bottom + 1 };
  });
  const press = async (name, hash) => {
    await page.evaluate((n) => Array.from(document.querySelectorAll('#rail nav a')).find((a) => a.textContent.trim() === n).click(), name);
    await page.waitForFunction((h) => location.hash === `#${h}`, hash);
    await drawn(page);
  };
  await page.evaluate(() => { const nav = document.querySelector('#rail [data-rail-scroll]'); nav.scrollTop = nav.scrollHeight; });
  const before = await read();
  check(before.max > 20 && before.top > 20, 'menu scroll: on a short window the menu scrolls', JSON.stringify(before));
  await press('System Administration', 'admin/users');
  let now = await read();
  check(now.top === before.top && now.open === 'System Administration' && now.seen, 'menu scroll: the place is kept and the open line shows', JSON.stringify({ before, now }));
  await press('Static Table', 'tables/rank');
  now = await read();
  check(now.top === before.top && now.open === 'Static Table' && now.seen, 'menu scroll: and on the next page', JSON.stringify({ before, now }));
  await go(who, 'admin/audit');
  now = await read();
  check(now.seen && now.open === 'System Administration', 'menu scroll: a page loaded at its address shows its line', JSON.stringify(now));
  await shot(who, 'menu-scrolled');
  await who.done('menu scroll');
}

// ---- the sign-in page ---------------------------------------------------------------------------------------

/** The lowest contrast of each line of text against the pixels behind it, over a ship's whole voyage. */
async function contrast(page) {
  const boxes = await page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      // the button's words lie on its own fill, not on the sea
      if (!n.textContent.trim() || !el.checkVisibility() || el.closest('select, option, button[type="submit"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const color = getComputedStyle(el).color;
      for (const r of range.getClientRects()) if (r.top >= 0 && r.bottom <= window.innerHeight) out.push({ text: n.textContent.trim().slice(0, 40), color, x: r.x, y: r.y, w: r.width, h: r.height });
    }
    return out;
  });
  const hide = await page.addStyleTag({ content: '*, *::placeholder { color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important; } img, svg, button[type="submit"] { visibility: hidden !important; }' });
  let worst = { ratio: 99, text: '' };
  for (let k = 0; k < 16; k += 1) {
    await page.evaluate((t) => window.ships(t), (k / 16) / 0.000012);
    const png = (await page.screenshot({ scale: 'css' })).toString('base64');
    const least = await page.evaluate(async ({ png: data, lines }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const lum = (p) => p.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      let low = { ratio: 99, text: '' };
      lines.forEach((b) => {
        const m = b.color.match(/[\d.]+/g).map(Number);
        const a = m.length > 3 ? m[3] : 1;
        const d = g.getImageData(Math.max(0, b.x | 0), Math.max(0, b.y | 0), Math.max(1, b.w | 0), Math.max(1, b.h | 0)).data;
        for (let i = 0; i < d.length; i += 4) {
          const bg = [d[i], d[i + 1], d[i + 2]];
          const [x, y] = [lum(bg.map((v, j) => a * m[j] + (1 - a) * v)), lum(bg)].sort((p, q) => q - p);
          const ratio = (x + 0.05) / (y + 0.05);
          if (ratio < low.ratio) low = { ratio, text: b.text };
        }
      });
      return low;
    }, { png, lines: boxes });
    if (least.ratio < worst.ratio) worst = least;
  }
  await hide.evaluate((el) => el.remove());
  return worst;
}

/** How many pixels of the canvas differ between two moments, as a share. */
const moved = (page, wait) => page.evaluate(async (ms) => {
  const canvas = document.getElementById('login-canvas');
  const take = () => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const a = take();
  await new Promise((resolve) => { setTimeout(resolve, ms); });
  const b = take();
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n += 1;
  return n / (a.length / 4);
}, wait);

async function guest(viewport, theme, options = {}) {
  const phone = viewport.width < 700;
  const context = await browser.newContext({ viewport, colorScheme: theme, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { context, page, phone, theme, errors };
}

/** Accounts made now, to see the page that asks for a first password. Resolves [{ username, password }]. */
async function newcomers(count) {
  const admin = await person('admin');
  const { data: meta } = await admin.api('/api/users/meta');
  const out = [];
  for (let i = 1; i <= count; i += 1) {
    const username = `newcomer${i}`;
    const res = await admin.context.request.post(`${BASE}/api/users`, { data: { username, fullName: `Demo Newcomer ${i}`, roleId: meta.roles.find((r) => r.name === 'Auditor').id }, headers: HEADERS });
    const body = await res.json();
    if (!res.ok()) throw new Error(`${username} could not be added: ${JSON.stringify(body)}`);
    out.push({ username, password: body.data.oneTimePassword });
  }
  await admin.done('the new accounts');
  return out;
}

/** The later steps of signing in, on the same canvas: the two-step code, the first password and the authenticator. */
async function steps(who, label, newcomer) {
  const { page } = who;
  const measure = async (name) => {
    let low = await contrast(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const foot = await contrast(page);
    if (foot.ratio < low.ratio) low = foot;
    check(low.ratio >= 4.5, `${label}, ${name}: every line of text is ${low.ratio.toFixed(2)}:1 or better`, `"${low.text}"`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(who, `signin-${name.replace(/ /g, '-')}`);
  };
  const signInAs = async (username, password, form) => {
    await who.context.clearCookies();
    await page.goto(`${BASE}/index.html`);
    await page.locator('#login-fund-row').waitFor();
    await page.fill('#username', username);
    await page.fill('#password', password);
    await page.click('#login-submit');
    await page.locator(form).waitFor();
  };
  await signInAs('auditor', PASSWORD, '#code-form');
  await measure('two-step code');
  await signInAs(newcomer.username, newcomer.password, '#password-form');
  await measure('first password');
  await page.fill('#setup-current', newcomer.password);
  await page.fill('#setup-new', 'Harbour-Ledger-2026!');
  await page.fill('#setup-confirm', 'Harbour-Ledger-2026!');
  await page.click('#password-submit');
  await page.locator('#enrol-qr').waitFor();
  await measure('authenticator');
}

async function signin() {
  const waiting = await newcomers(4);
  for (const viewport of [DESKTOP, PHONE]) {
    for (const theme of ['light', 'dark']) {
      const label = `sign-in, ${viewport.width} px ${theme}`;
      const who = await guest(viewport, theme);
      const { page } = who;
      await page.goto(`${BASE}/index.html`);
      await page.locator('#login-fund-row').waitFor();
      await shot(who, 'signin');
      const share = await moved(page, 1500);
      check(share > 0 && share < 0.02, `${label}: the chart stands still and only small things move`, `${(share * 100).toFixed(2)}% of the pixels changed`);
      same(await page.evaluate(() => ['1', '2', '3', '4'].map((i) => getComputedStyle(document.documentElement).getPropertyValue(`--login-wave-${i}`)).join('')), '', `${label}: no wave colour is left`);
      await who.context.close();

      // the same page with the ships' clock in our hands (stars left out: a dot of one pixel is not a background)
      const measured = await guest(viewport, theme);
      await measured.page.addInitScript(() => {
        let next = null;
        window.requestAnimationFrame = (f) => { next = f; return 1; };
        window.cancelAnimationFrame = () => {};
        window.ships = (t) => { if (next) next(t); };
        const arc = CanvasRenderingContext2D.prototype.arc;
        CanvasRenderingContext2D.prototype.arc = function star(x, y, r, ...rest) { if (r >= 2) arc.call(this, x, y, r, ...rest); };
      });
      await measured.page.goto(`${BASE}/index.html`);
      await measured.page.locator('#login-fund-row').waitFor();
      let low = await contrast(measured.page);
      check(low.ratio >= 4.5, `${label}: every line of text is ${low.ratio.toFixed(2)}:1 or better`, `"${low.text}"`);
      await measured.page.getByRole('button', { name: 'Forgot password?' }).click();
      await measured.page.locator('#forgot-form').waitFor();
      low = await contrast(measured.page);
      check(low.ratio >= 4.5, `${label}, forgotten password: every line of text is ${low.ratio.toFixed(2)}:1 or better`, `"${low.text}"`);
      await steps(measured, label, waiting.shift());
      check(!who.errors.length && !measured.errors.length, `${label}: no browser errors`, [...who.errors, ...measured.errors].join(' | '));
      await measured.context.close();

      const calm = await guest(viewport, theme, { reducedMotion: 'reduce' });
      await calm.page.goto(`${BASE}/index.html`);
      await calm.page.locator('#login-fund-row').waitFor();
      await calm.page.waitForTimeout(500);
      same(await moved(calm.page, 1000), 0, `${label}: nothing moves for reduced motion`);
      await calm.context.close();
    }
  }
}

const PARTS = { menu, search, tabs, scroll, signin };

async function walk() {
  if (!['development', 'test'].includes(process.env.NODE_ENV)) throw new Error('This is for a development database only: set NODE_ENV=development in .env.');
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await onServer(`DROP DATABASE IF EXISTS \`${DATABASE}\``);
  await onServer(`CREATE DATABASE \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  let server;
  try {
    run(['migrate.js', 'up']);
    run(['migrate.js', 'seed']);
    run(['scripts/dev/demo-books.js']);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'auditor');
    browser = await chromium.launch();
    for (const [name, part] of Object.entries(PARTS)) {
      if (ONLY && !ONLY.includes(name)) continue;
      const from = Date.now();
      console.log(`\n${name}`);
      await part().catch((err) => check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/names-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`));
      console.log(`  (${((Date.now() - from) / 1000).toFixed(1)} s)`);
    }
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
