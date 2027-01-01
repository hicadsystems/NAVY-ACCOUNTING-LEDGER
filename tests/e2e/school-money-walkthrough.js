#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the School's money, as the people who use it: the accounts, a term, what the schools pay and the claims.
 * Uses the Playwright installed on the machine (not a project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/school-money-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_smoney) and its own made-up payroll, fills both
 * (demo:books, demo:members, demo:school, demo:school-money --fund-only), starts its own server on SCHOOL_MONEY_PORT
 * (3046), and drops all of it at the end. ONLY=payments,claims runs some of the lanes; SHOTS=<dir> saves pictures. Browser
 * errors fail the run, and so does a run over 5 minutes.
 *
 * First, one after the other: nothing is approved before the accounts are; the accounts, chosen and approved by a second
 * person; the first term, previewed, sent and started. Then lanes side by side, each on schools of its own:
 *   payments   a file with mistakes; the right one, each difference settled, posted, and reversed (desktop light)
 *   late       a school that sent nothing; a defaulter pays later (phone dark)
 *   claims     a claim granted, a school's fees paid from it, the claim's status on paper; both reversed (desktop dark)
 *   files      claims by file, one granted and one rejected; fees by file, to the last of a claim (phone light)
 *   reports    every list on paper and in Excel, as the Auditor; the old names in Search Screens
 * Last: a file with money below and above the charge is posted; the second term, stopped by its checks, put right and started,
 * with that money paying of its charge; the file is not reversed while the term stands; the term reversed; every page and tab at 1440 and 390 px,
 * light and dark; and ledger:check and school:check find no difference.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_smoney`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = `wt_smoney_reader_${process.env.SCHOOL_MONEY_PORT || '3046'}`; // by port, so that several runs may go side by side
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.SCHOOL_MONEY_PORT || '3046';
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS || '';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PASSWORD = 'Ledger@123';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const STARTED = Date.now();

let twoStep;
let browser;
let failures = 0;
let passes = 0;
function check(ok, label, detail = '') {
  if (ok) passes += 1; else failures += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${!ok && detail !== '' ? `: ${detail}` : ''}`);
}
const same = (got, want, label) => check(got === want, label, `got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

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
async function person(username, { viewport = DESKTOP, theme = 'light', fund = 'School Scheme Fund', expected = [] } = {}) {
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

const press = (scope, name) => scope.getByRole('button', { name, exact: true }).locator('visible=true').first().click();
const visible = (scope, text) => scope.getByText(text, { exact: false }).locator('visible=true').first();
const toast = async (page, text) => { const t = page.locator('#toast-root [role]', { hasText: text }).last(); await t.waitFor(); const said = await t.innerText(); await t.getByRole('button', { name: 'Dismiss' }).click().catch(() => {}); return said; };
/** A row of the list: the table's on a desktop, the card on a phone. */
const row = (who, text) => (who.phone ? main(who.page).locator('.desk\\:hidden button') : main(who.page).locator('tbody tr')).filter({ hasText: text }).first();
async function open(who, text) {
  await row(who, text).click();
  const dlg = dialog(who.page);
  await dlg.waitFor();
  await settle(dlg);
  return dlg;
}
async function choose(page, scope, name, label) {
  await scope.locator(`.custom-dropdown-wrapper[name="${name}"] input:not(.custom-dropdown-hidden)`).first().click();
  await page.locator('.custom-dropdown-list:visible .custom-dropdown-item').filter({ hasText: label }).first().click();
}
async function confirmIdentity(page) {
  const dlg = dialog(page);
  await dlg.getByText('Confirm It Is You').waitFor();
  await dlg.locator('input[type="password"]').fill(PASSWORD);
  await dlg.getByRole('button').last().click();
}
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const pdfShown = async (who, label) => {
  const { page } = who;
  await page.locator('[data-pdf-stage][data-ready="1"]').waitFor({ timeout: 30000 });
  check(await page.locator('[data-pdf-page]').count() > 0, label);
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
};

// ---- the school's own steps ----

const S = '/api/school';
const SCHOOL = { files: 'NNSS Ojo', late: 'NNSS Calabar', claim: 'NNPS Ojo', byFile: 'NNPS Onne' };
const TERM = 'First Term 2026/2027';
const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
const fillIn = async (scope, values) => { for (const [name, value] of Object.entries(values)) await scope.locator(`input[name="${name}"]:visible, textarea[name="${name}"]:visible`).first().fill(value); };
const opened = async (page, title) => { const dlg = dialog(page); await dlg.getByRole('heading', { name: title }).first().waitFor(); await settle(dlg); return dlg; };
/** Types in the box that finds a student, and takes the first match. */
async function find(page, scope, text) {
  await scope.getByPlaceholder('Registration number or name').locator('visible=true').first().fill(text);
  await page.locator('[role="listbox"] [role="option"]').filter({ hasText: text }).first().click();
}
const students = async (who, school) => (await who.api(`${S}/reports/roll?q=&sort=reg&schoolId=${await schoolId(who, school)}`)).data;
const schoolId = async (who, name) => (await who.api(`${S}/payments/options`)).data.schools.find((s) => s.name === name).id;
const excel = require('../../src/shared/excel');
const book = async (name, columns, rows) => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await excel.buildListWorkbook('Sheet1', columns.map((header) => ({ key: header, header })), rows)) });
/** Approves what waits on the page in view, or in the dialog of a voucher. */
async function approve(who, { scope = main(who.page), name = 'Approve and Post', said = 'Approved' } = {}) {
  await press(scope, name);
  await confirmIdentity(who.page);
  return toast(who.page, said);
}
async function reasonFor(who, title, label, reason, said) {
  const dlg = await opened(who.page, title);
  await dlg.locator('textarea, input[name="reason"]').first().fill(reason);
  await press(dlg, label);
  await toast(who.page, said);
}
const reverse = async (who, scope, title) => { await press(scope, 'Reverse'); await reasonFor(who, title, 'Send for Approval', 'Entered for the wrong term', 'Reversal sent for approval.'); };

async function begin() {
  const who = await person('school', { expected: ['409', '422'] });
  const { page } = who;
  await go(who, 'school');
  await visible(main(page), 'not set yet, so nothing that posts can be approved').waitFor();
  await go(who, 'school/admin?tab=accounts');
  await press(main(page), 'Set the Accounts');
  let form = await opened(page, 'School Accounts');
  await press(form, 'Send for Approval');
  await visible(form, 'Choose').waitFor();
  await choose(page, form, 'fund', 'School Scheme Fund');
  for (const [part, label] of [['bank', 'School Scheme Account'], ['due', 'School Premiums Due'], ['premium', 'School Premiums'], ['held', 'School Payments Held'], ['cost', 'School Claims Granted'], ['claim', 'Claim Balances']]) await choose(page, form, part, label);
  await shot(who, 'accounts-form');
  await press(form, 'Send for Approval');
  await toast(page, 'Accounts sent for approval.');
  await visible(main(page), 'You entered these accounts').waitFor();
  check(!(await main(page).getByRole('button', { name: 'Approve', exact: true }).count()), 'accounts: whoever chose them cannot approve them');

  // a term may be prepared before, and waits: the page says what is missing
  await tab(who, 'Initiate Term');
  await choose(page, main(page), 'term', 'First Term');
  await fillIn(main(page), { starts: '14/09/2026' });
  await press(main(page), 'Initiate Term');
  await visible(main(page), 'New Charges').waitFor();
  await shot(who, 'term-preview');
  await press(main(page), 'Send for Approval');
  await toast(page, 'Sent for approval.');

  const boss = await person('approver');
  await go(boss, 'school/admin?tab=term');
  await visible(main(boss.page), 'Nothing can be posted before').waitFor();
  check(await main(boss.page).getByRole('button', { name: 'Approve and Start' }).isDisabled(), 'accounts: no term starts before the accounts are approved');
  await tab(boss, 'Accounts');
  await approve(boss, { name: 'Approve', said: 'Accounts approved.' });
  await visible(main(boss.page), 'Now in Use').waitFor();
  await tab(boss, 'Initiate Term');
  await shot(boss, 'term-waits');
  await approve(boss, { name: 'Approve and Start' });
  await visible(main(boss.page), 'Present Term').waitFor();
  const o = (await boss.api(`${S}/overview`)).data;
  const roll = (await boss.api(`${S}/payments/schedule`)).meta;
  const kobo = o.schools.reduce((n, s) => n + BigInt(s.due.replace('.', '')), 0n);
  check(o.money.due === roll.total_amount && kobo === BigInt(o.money.due.replace('.', '')) && o.counts.current === roll.total, 'term: every student is charged, and the schools add up to the schedule', JSON.stringify([o.money, roll, o.counts]));
  same(o.money.owed, o.money.due, 'term: all of it is owed');
  await who.done('begin, the school');
  await boss.done('begin, the approver');
}

async function payments() {
  const who = await person('school', { expected: ['409', '422'] });
  const { page } = who;
  const HEAD = ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'];
  const at = await schoolId(who, SCHOOL.files);
  const list = (await who.api(`${S}/payments/schedule?schoolId=${at}`)).data;
  const line = (reg, AMOUNT, SCHOOLNAME = SCHOOL.files) => ({ REG_NUMBER: reg, SCHOOLNAME, AMOUNT });
  const upload = async (file) => {
    await go(who, 'school/payments?tab=uploads');
    await press(main(page), 'Payment Upload');
    const dlg = await opened(page, 'Payment Upload');
    await choose(page, dlg, 'schoolId', SCHOOL.files);
    await page.locator('#school-file').setInputFiles(file);
  };
  await upload(await book('mistakes.xlsx', HEAD, [line(list[0].regNumber, 'five hundred'), line(list[1].regNumber, 1000), line(list[1].regNumber, 1000), line(list[2].regNumber, 1000, 'NNSS Nowhere')]));
  await page.getByText('Nothing is saved: correct the file').waitFor();
  check(!(await dialog(page).getByRole('button', { name: 'Save Upload' }).count()), 'payments: a file with mistakes cannot be saved, and names them by row');
  await shot(who, 'upload-mistakes');
  await press(dialog(page), 'Cancel').catch(() => page.keyboard.press('Escape'));
  // short, over, unknown and one missing; the rest agree
  const right = await book('ojo-first-term.xlsx', HEAD, [line(list[0].regNumber, 400.5), line(list[1].regNumber, 1500), line('SWS-9999', 1000), ...list.slice(3).map((r) => line(r.regNumber, 1000))]);
  await upload(right);
  await page.getByText('No mistakes.').waitFor();
  await press(dialog(page), 'Save Upload');
  await toast(page, 'Upload saved as SWS-UP-');
  await page.waitForURL(/#school\/payments\/\d+/);
  await visible(main(page), '4 differences are not settled').waitFor();
  check(await main(page).getByRole('button', { name: 'Payment Update' }).isDisabled(), 'payments: nothing is sent while a difference is not settled');
  const act = async (reg, choice, title, reason) => { await row(who, reg).getByText(choice, { exact: true }).click(); await reasonFor(who, title, title, reason, 'Difference settled.'); await row(who, reg).getByText(reason).waitFor(); };
  await act(list[0].regNumber, 'Defaulter', 'Record as Defaulter', 'Only a part was sent');
  await act(list[1].regNumber, 'Hold', 'Hold the Money', 'Paid for two terms');
  await act(list[2].regNumber, 'Defaulter', 'Record as Defaulter', 'Not on the school’s list');
  await act('SWS-9999', 'Hold', 'Hold the Money', 'The school will say who it is');
  await shot(who, 'upload-settled');
  await press(main(page), 'Payment Update');
  await toast(page, 'Sent for approval.');
  await visible(main(page), 'so another person must approve it').waitFor();
  const id = page.url().split('/').pop();

  const boss = await person('approver');
  await go(boss, `school/payments/${id}`);
  await visible(main(boss.page), 'The Posting on Approval').waitFor();
  await approve(boss);
  await main(boss.page).getByText('Posted', { exact: true }).first().waitFor();
  const paid = (await who.api(`${S}/payments/uploads/${id}`)).data;
  const n = list.length - 3;
  same(`${paid.applied} ${paid.held}`, `${n + 1}000.00 1900.50`, 'payments: what pays charges and what is held, by hand');
  const u = (await who.api(`${S}/payments/standing`)).data.rows.find((r) => r.schoolId === at);
  same(`${u.received} ${u.owed}`, `${n + 1}000.00 2000.00`, 'payments: the school’s line says what came and what is owed');
  await upload(right);
  await page.getByText(/already/).first().waitFor();
  check(!(await dialog(page).getByRole('button', { name: 'Save Upload' }).count()), 'payments: the same file is not taken in twice');
  // whole and back: the charges are unpaid again
  await page.keyboard.press('Escape');
  await go(who, `school/payments/${id}`);
  await reverse(who, main(page), /Reverse SWS-UP/);
  await go(boss, `school/payments/${id}`);
  await approve(boss, { name: 'Approve Reversal' });
  await visible(main(boss.page), 'Reversed by').waitFor();
  same((await who.api(`${S}/payments/standing`)).data.rows.find((r) => r.schoolId === at).received, '0.00', 'payments: reversed, nothing is received');
  await who.done('payments, the school');
  await boss.done('payments, the approver');
}

async function late() {
  const who = await person('school', { viewport: PHONE, theme: 'dark', expected: ['422'] });
  const { page } = who;
  await go(who, 'school/payments?tab=uploads');
  await press(main(page), `Record as Defaulters: ${SCHOOL.late}`);
  await reasonFor(who, 'Record as Defaulters', 'Record as Defaulters', 'The school sent nothing', 'recorded.');
  await tab(who, 'Defaulter for the Year');
  const [{ name }] = (await who.api(`${S}/payments/defaulters?schoolId=${await schoolId(who, SCHOOL.late)}`)).data;
  const dlg = await open(who, name);
  await press(dlg, 'Send for Approval');
  await visible(dlg, 'Give').waitFor();
  await fillIn(dlg, { amount: '600.50', date: new Date(Date.now() - 864e5).toISOString().slice(0, 10).split('-').reverse().join('/'), receipt: 'TLR-0001' });
  await shot(who, 'late-payment');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Payment sent for approval');
  const [paper] = (await who.api(`${S}/payments/uploads?open=1&q=${encodeURIComponent(name)}`)).data;
  const boss = await person('approver', { viewport: PHONE, theme: 'light' });
  await go(boss, `school/payments/${paper.id}`);
  await approve(boss);
  const c = (await who.api(`${S}/payments/defaulters?schoolId=${await schoolId(who, SCHOOL.late)}`)).data.find((x) => x.name === name);
  same(c.owed, '399.50', 'late: a part paid later leaves the rest owed');
  await who.done('late, the school');
  await boss.done('late, the approver');
}

async function claims() {
  const who = await person('school', { theme: 'dark', expected: ['404', '409', '422'] });
  const { page } = who;
  const [child] = await students(who, SCHOOL.claim);
  await go(who, 'school/claims');
  await press(main(page), 'Initiate Claim');
  let form = await opened(page, 'Initiate Claim');
  await find(page, form, child.regNumber);
  await visible(form, '₦200,000.00').waitFor();
  await choose(page, form, 'basis', 'died');
  await shot(who, 'claim-form');
  await press(form, 'Send for Approval');
  await toast(page, 'sent for approval.');
  await row(who, child.regNumber).click();
  await page.waitForURL(/#school\/claims\/\d+/);
  const id = page.url().split('/').pop();
  const boss = await person('approver', { theme: 'dark' });
  await go(boss, `school/claims/${id}`);
  await approve(boss);
  await main(boss.page).getByText('Granted', { exact: true }).first().waitFor();
  check(true, 'claims: granted by a second person');

  await go(who, 'school/claims?tab=deductions');
  await press(main(page), 'Claim School Reimbursement');
  form = await opened(page, 'Claim School Reimbursement');
  await choose(page, form, 'schoolId', SCHOOL.claim);
  await visible(form, child.name).waitFor();
  await shot(who, 'reimbursement-form');
  const voucher = await form.locator('input[name="voucher"]').inputValue();
  await press(form, 'Send for Approval');
  await toast(page, 'sent for approval.');
  const paper = (await who.api(`${S}/deductions?q=${voucher}`)).data[0];
  await go(boss, `school/claims?deduction=${paper.id}`);
  await opened(boss.page, `Voucher ${voucher}`);
  await approve(boss, { scope: dialog(boss.page) });
  await opened(boss.page, `Voucher ${voucher}`);
  const c = (await who.api(`${S}/claims/${id}`)).data;
  const kobo = (v) => BigInt(v.replace('.', ''));
  check(c.paidOut === paper.total && kobo(c.left) === kobo(c.amount) - kobo(paper.total), 'claims: the fee is taken from the claim', JSON.stringify([c.amount, c.paidOut, c.left, paper.total]));

  await tab(who, 'Claim Status');
  await find(page, main(page), child.regNumber);
  await visible(main(page), 'Total Claimed to Date').waitFor();
  await press(main(page), 'Export to PDF');
  await pdfShown(who, 'claims: the Claim Summary opens as a PDF');
  await go(who, `school/students/${child.id}?tab=claim`);
  await visible(main(page), voucher).waitFor();
  await tab(who, 'Payments');
  await visible(main(page), TERM).waitFor();
  check(true, 'claims: the student’s page has the claim and the payments');
  same((await who.api(`${S}/students?tab=claim&q=${child.regNumber}`)).data.length, 1, 'claims: and the student is on claim');

  // reversed, the last first
  await go(who, `school/claims/${id}`);
  await visible(main(page), 'the last one first').waitFor();
  check(!(await main(page).getByRole('button', { name: 'Reverse', exact: true }).count()), 'claims: a claim fees were paid from is not reversed');
  await go(who, `school/claims?deduction=${paper.id}`);
  await reverse(who, await opened(page, `Voucher ${voucher}`), /Reverse Voucher/);
  await go(boss, 'dashboard');
  await go(boss, `school/claims?deduction=${paper.id}`);
  await opened(boss.page, `Voucher ${voucher}`);
  await approve(boss, { scope: dialog(boss.page), name: 'Approve Reversal' });
  await go(who, `school/claims/${id}`);
  await reverse(who, main(page), /Reverse SCL/);
  await go(boss, `school/claims/${id}`);
  await approve(boss, { name: 'Approve Reversal' });
  await visible(main(boss.page), 'Reversed by').waitFor();
  same((await who.api(`${S}/students?tab=claim&q=${child.regNumber}`)).data.length, 0, 'claims: reversed, the student is no longer on claim');
  await who.done('claims, the school');
  await boss.done('claims, the approver');
}

async function files() {
  const who = await person('school', { viewport: PHONE, expected: ['409', '422'] });
  const { page } = who;
  const [a, b] = await students(who, SCHOOL.byFile);
  await go(who, 'school/claims');
  await press(main(page), 'Claim Upload');
  let dlg = await opened(page, 'Claim Upload');
  const [template] = await Promise.all([page.waitForEvent('download'), press(dlg, 'Download Template')]);
  same(template.suggestedFilename(), 'NAVY-LEDGER_claim-upload_template.xlsx', 'files: the template is downloaded');
  const claim = (s) => ({ Reg_Number: s.regNumber, Class: s.class, School: SCHOOL.byFile, session: '2026/2027', term: 'First Term' });
  await page.locator('#school-file').setInputFiles(await book('claims.xlsx', ['Reg_Number', 'Class', 'School', 'session', 'term'], [a, b].map(claim)));
  await page.getByText('No mistakes.').waitFor();
  dlg = dialog(page);
  await choose(page, dlg, 'basis', 'died');
  await shot(who, 'claims-file');
  check(!(await dlg.innerText()).includes('[object'), 'files: every row is said in words on a phone');
  await press(dlg, 'Send 2 Claims for Approval');
  await toast(page, '2 claims sent for approval.');
  const of = async (s) => (await who.api(`${S}/claims?q=${s.regNumber}&show=all`)).data[0];
  const boss = await person('approver', { viewport: PHONE, theme: 'dark' });
  await go(boss, `school/claims/${(await of(a)).id}`);
  await approve(boss);
  await go(boss, `school/claims/${(await of(b)).id}`);
  await press(main(boss.page), 'Reject');
  await reasonFor(boss, 'Reject Claim', 'Reject', 'The paper is of another family', 'Rejected.');
  same(`${(await of(a)).status} ${(await of(b)).status}`, 'granted rejected', 'files: one claim is granted and one rejected');

  await tab(who, 'Claim School Reimbursement');
  await press(main(page), 'Reimbursement Upload');
  await opened(page, 'Reimbursement Upload');
  await page.locator('#school-file').setInputFiles(await book('fees.xlsx', ['Reg_Number', 'Amount'], [{ Reg_Number: a.regNumber, Amount: 200000.01 }]));
  await page.getByText('Nothing is saved: correct the file').waitFor();
  check(true, 'files: no more is taken than is left of a claim');
  await press(dialog(page), 'Choose Another File');
  await page.locator('#school-file').setInputFiles(await book('fees.xlsx', ['Reg_Number', 'Amount'], [{ Reg_Number: a.regNumber, Amount: 25000.5 }]));
  await page.getByText('No mistakes.').waitFor();
  const voucher = 'FEES/0001'; // its own: the lane beside it may take the number offered
  await fillIn(dialog(page), { voucher });
  await press(dialog(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  const paper = (await who.api(`${S}/deductions?q=${encodeURIComponent(voucher)}`)).data[0];
  await go(boss, `school/claims?deduction=${paper.id}`);
  await opened(boss.page, `Voucher ${voucher}`);
  await approve(boss, { scope: dialog(boss.page) });
  same((await of(a)).left, '174999.50', 'files: what is left of the claim, to the kobo');

  // the rest of it: the page says who is Active again before the approval, and the claim is then used up
  await go(who, 'school/claims?tab=deductions');
  await press(main(page), 'Reimbursement Upload');
  await opened(page, 'Reimbursement Upload');
  await page.locator('#school-file').setInputFiles(await book('fees.xlsx', ['Reg_Number', 'Amount'], [{ Reg_Number: a.regNumber, Amount: 174999.5 }]));
  await page.getByText('No mistakes.').waitFor();
  await fillIn(dialog(page), { voucher: 'FEES/0002' });
  await press(dialog(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  const last = (await who.api(`${S}/deductions?q=${encodeURIComponent('FEES/0002')}`)).data[0];
  await go(boss, `school/claims?deduction=${last.id}`);
  await opened(boss.page, 'Voucher FEES/0002');
  await visible(dialog(boss.page), 'It takes the last of the claim of').waitFor();
  await shot(boss, 'claim-ends');
  await approve(boss, { scope: dialog(boss.page) });
  await go(who, `school/claims/${(await of(a)).id}`);
  await visible(main(page), 'Used Up').waitFor();
  await go(who, `school/students/${a.id}?tab=claim`);
  await visible(main(page), 'The claim is used up, so the student is Active').waitFor();
  await shot(who, 'claim-used-up');
  same((await who.api(`${S}/students/${a.id}`)).data.status, 'active', 'files: a claim used up makes the student Active again');
  await who.done('files, the school');
  await boss.done('files, the approver');
}

async function reports() {
  const who = await person('auditor');
  const { page } = who;
  const down = async (label, like) => { const [file] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Export to Excel')]); check(like.test(file.suggestedFilename()), `reports: ${label} is downloaded as Excel`, file.suggestedFilename()); };
  await go(who, 'school/payments');
  await row(who, 'SWS-').waitFor();
  check(!(await main(page).getByRole('button', { name: /Upload|Record/ }).count()), 'reports: an auditor enters nothing');
  await press(main(page), 'Export to PDF');
  await pdfShown(who, 'reports: the Payment Schedule opens as a PDF');
  await down('the Payment Schedule', /payment-schedule.*\.xlsx$/);
  for (const [name, what] of [['Print Discrepancy Report', 'the Discrepancy Report'], ['Defaulter for the Year', 'the Defaulters']]) {
    await tab(who, name);
    await press(main(page), 'Export to PDF');
    await pdfShown(who, `reports: ${what} opens as a PDF`);
  }
  await go(who, 'school/claims');
  await press(main(page), 'Export to PDF');
  await pdfShown(who, 'reports: the Claim Payment Report opens as a PDF');
  await go(who, 'school/reports?tab=record');
  await find(page, main(page), 'SWS-1001');
  await visible(main(page), 'Payment History').waitFor();
  await press(main(page), 'Export to PDF');
  await pdfShown(who, 'reports: Students Fin Record opens as a PDF');
  for (const [typed, title, address] of [['Payment Default Report', 'Defaulter for the Year', 'school/payments'], ['Student Financial Record', 'Students Fin Record', 'school/reports']]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = page.locator('#palette-results [role="option"]').first();
    await offered.filter({ hasText: title }).waitFor();
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await page.waitForFunction((hash) => window.location.hash === `#${hash}` && !document.querySelector('#app-main h1[data-before]'), address);
    await drawn(page);
    check(await main(page).getByRole('tab', { name: title, selected: true }).count() === 1, `reports: Search Screens opens ${title} from "${typed}"`);
  }
  await who.done('reports');
}

/** The second term: what stops it, what puts it right, its start and its reversal. */
async function terms() {
  const who = await person('school', { expected: ['409', '422'] });
  const { page } = who;
  const boss = await person('approver');
  const postTo = async (url, sent) => { const r = await who.context.request.post(`${BASE}${url}`, { ...sent, headers: HEADERS }); if (!r.ok()) throw new Error(`${url}: ${await r.text()}`); return (await r.json()).data; };
  const post = (url, data) => postTo(url, { data });
  // money held of two students and of one nobody knows: 400.50 below a charge, 500 above one, and 1,000
  const at = await schoolId(who, SCHOOL.files);
  const list = (await who.api(`${S}/payments/schedule?schoolId=${at}`)).data;
  const [short, over] = list;
  const file = await book('ojo-held.xlsx', ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'], [[short.regNumber, 400.5], [over.regNumber, 1500], ['SWS-9999', 1000], ...list.slice(2).map((r) => [r.regNumber, 1000])].map(([reg, AMOUNT]) => ({ REG_NUMBER: reg, SCHOOLNAME: SCHOOL.files, AMOUNT })));
  const up = (await postTo(`${S}/payments/uploads`, { multipart: { schoolId: String(at), file } })).id;
  const paper = async () => (await who.api(`${S}/payments/uploads/${up}`)).data;
  for (const l of (await who.api(`${S}/payments/uploads/${up}/lines`)).data) await post(`${S}/payments/uploads/${up}/lines/${l.id}`, { version: (await paper()).version, action: l.state === 'short' ? 'defaulter' : 'hold', reason: 'As the school said' });
  await post(`${S}/payments/uploads/${up}/send`, { version: (await paper()).version });
  await go(boss, `school/payments/${up}`);
  await approve(boss);
  await visible(main(boss.page), 'Still Held').waitFor();
  same((await paper()).left, '1900.50', 'held: what came below, above and of nobody is held');

  await go(who, 'school/admin?tab=term');
  await fillIn(main(page), { starts: '11/01/2027' });
  await press(main(page), 'Initiate Term');
  await visible(main(page), 'Checks Before Second Term 2026/2027').waitFor();
  check(await main(page).getByRole('button', { name: 'Send for Approval' }).isDisabled(), 'terms: a school nobody has settled stops the next term');
  await shot(who, 'term-stopped');
  const s = (await who.api(`${S}/payments/standing`)).data;
  for (const r of s.rows.filter((x) => x.missed)) await post(`${S}/payments/defaulters`, { term: s.term.id, schoolId: r.schoolId, reason: 'The school sent nothing' });
  for (const level of ['primary', 'secondary']) await post(`${S}/fees`, { session: '2026/2027', term: 2, level, parentStatus: 'Civilians', boarding: 'boarding', amount: '98000' });
  await press(main(page), 'Initiate Term');
  await main(page).locator('button:not([disabled])', { hasText: 'Send for Approval' }).waitFor();
  await visible(main(page), 'Money held pays ₦900.50 of it, for 2 students.').waitFor();
  await shot(who, 'term-held');
  await press(main(page), 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await go(boss, 'school/admin?tab=term');
  await visible(main(boss.page), 'Money held pays ₦900.50 of it, for 2 students.').waitFor();
  check(await main(boss.page).getByText('School Payments Held').count() > 0, 'held: the posting shown before the approval takes it off the money held');
  await approve(boss, { name: 'Approve and Start' });
  await visible(main(boss.page), 'Now: ').waitFor();
  same((await who.api(`${S}/terms`)).data.now.label, 'Second Term 2026/2027', 'terms: the second term is started');
  const asked = Object.fromEntries((await who.api(`${S}/payments/schedule?schoolId=${at}`)).data.map((c) => [c.regNumber, c.toPay]));
  same(`${asked[short.regNumber]} ${asked[over.regNumber]}`, '599.50 500.00', 'held: the schedule asks each for the charge less the money held');
  await go(who, `school/payments?tab=schedule`);
  await visible(main(page), '₦900.50 from money held').waitFor();
  await shot(who, 'schedule-held');
  await go(who, `school/students/${over.studentId}?tab=payments`);
  await visible(main(page), 'Money Held').waitFor();
  await visible(main(page), 'Second Term 2026/2027: 500.00').waitFor();
  check(true, 'held: the student’s page says what was held and what it paid');
  await shot(who, 'student-held');
  await go(who, `school/payments/${up}`);
  await visible(main(page), 'Reverse that term first').waitFor();
  check(/₦900\.50 of the charge of Second Term 2026\/2027/.test(await main(page).innerText()) && !(await main(page).getByRole('button', { name: 'Reverse', exact: true }).count()), 'held: the file is not reversed while the term that used its money stands, and the page names the term');
  same((await paper()).left, '1000.00', 'held: what is of nobody stays held');
  await shot(who, 'upload-held');
  await go(who, 'school/admin?tab=term');
  await reverse(who, main(page), /Reverse Second Term/);
  await go(boss, 'school/admin?tab=term');
  await approve(boss, { name: 'Approve Reversal' });
  same((await who.api(`${S}/terms`)).data.now.label, TERM, 'terms: reversed, the first term is the present one again');
  same((await paper()).left, '1900.50', 'held: and the money is held again, to the kobo');
  await go(who, `school/payments/${up}`);
  await main(page).getByRole('button', { name: 'Reverse', exact: true }).first().waitFor();
  await go(who, 'school');
  await visible(main(page), 'The school agrees with the ledger').waitFor();
  await who.done('terms, the school');
  await boss.done('terms, the approver');
}

const TABS = {
  school: [], 'school/payments': ['Payment Upload', 'Print Discrepancy Report', 'Payment Update', 'Defaulter for the Year'], 'school/claims': ['Claim School Reimbursement', 'Claim Status'],
  'school/admin': ['New Session Processing', 'Accounts'], 'school/students?tab=claim': [], 'school/reports?tab=record': ['School Summary Reports'],
};
async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  let n = 0;
  const fits = async (name) => { n += 1; await page.waitForFunction(() => !document.querySelector('#app-main').textContent.includes('Loading')); if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); if (/\b(null|undefined|NaN)\b|\[object/.test(await main(page).innerText())) wide.push(`${name} shows an empty value`); await shot(who, `page-${name.replace(/\W+/g, '-').toLowerCase()}`); };
  for (const [address, names] of Object.entries(TABS)) {
    await go(who, address);
    await fits(address);
    for (const name of names) { await tab(who, name); await fits(`${address} ${name}`); }
  }
  for (const [what, list] of [['payments', 'payments/uploads'], ['claims', 'claims?show=all']]) { await go(who, `school/${what}/${(await who.api(`${S}/${list}`)).data[0].id}`); await fits(`one of ${what}`); }
  const [paid] = (await who.api(`${S}/payments/uploads?q=ojo-held`)).data;
  if (paid) { await go(who, `school/students/${(await who.api(`${S}/payments/uploads/${paid.id}/lines`)).data.find((l) => l.studentId).studentId}?tab=payments`); await fits('a student with money held'); }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: ${n} pages and tabs open and fit`, wide.join('; '));
  await who.done(label);
}

const LANES = { payments, late, claims, files, reports };
const AFTER = [['terms', terms], ['pages', () => Promise.all([pages(DESKTOP, 'light'), pages(DESKTOP, 'dark'), pages(PHONE, 'light'), pages(PHONE, 'dark')])]];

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
    run(['scripts/dev/demo-members.js']);
    run(['scripts/dev/demo-school.js']);
    run(['scripts/dev/demo-school-money.js', '--fund-only']);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'school', 'auditor');
    browser = await chromium.launch();
    const lane = (name, work) => work().catch(async (err) => {
      for (const p of browser.contexts().flatMap((c) => c.pages())) { const said = await p.locator('[data-field-error]:visible, .field-error-msg:visible, #toast-root [role]:visible').allInnerTexts().catch(() => []); if (said.length) console.log(`        ${p.url().split('#')[1]} says: ${said.join(' | ')}`); }
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/school-money-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    });
    const asked = (name) => !ONLY || ONLY.includes(name);
    await lane('begin', begin);
    await Promise.all(Object.entries(LANES).filter(([name]) => asked(name)).map(([name, work]) => lane(name, work)));
    for (const [name, work] of AFTER) if (asked(name)) await lane(name, work);
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    const books1 = run(['scripts/ledger-check.js']);
    check(/no differences/.test(books1), 'ledger:check finds every balance agrees with the journal', books1);
    const books2 = run(['scripts/school-check.js']);
    check(/no differences/.test(books2), 'school:check finds the school agrees with the ledger', books2);
  } finally {
    if (browser) await browser.close();
    if (twoStep) await twoStep.close();
    if (server) { server.removeAllListeners('exit'); server.kill(); }
    for (const sql of [DATABASE, PAYROLL, ...['2', '3', '4', '5', '6'].map((c) => `${PAYROLL}_${c}`)].map((name) => `DROP DATABASE IF EXISTS \`${name}\``).concat(`DROP USER IF EXISTS '${READER}'@'%'`)) await onServer(sql);
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= 300, 'the walk-through runs within 5 minutes', `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed\nTotal time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

walk().catch((err) => { console.error(err); process.exit(1); });
