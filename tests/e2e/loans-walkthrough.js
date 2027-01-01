#!/usr/bin/env node
'use strict';

/*
 * Walk-through of Loan Processing, as the people who use it. Uses the Playwright installed on the machine (not a project
 * dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/loans-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_loans) and its own made-up payroll, fills both (demo:books,
 * demo:members, demo:loans), starts its own server on LOANS_PORT (3047), and drops all of it at the end. ONLY=lent,payroll runs some
 * of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a run over 5 minutes.
 *
 * Lanes, side by side, each on loans of its own:
 *   lent       applied for, with the money and the tests beside it; approved on a phone; paid; an instalment at the counter; that
 *              repayment reversed, and then the pay-out, each asked by one person and approved by another; the books as before
 *   failed     one that does not pass: approved with a written reason, and never without
 *   stops      the stop that waits is approved, and the loan started again
 *   payroll    December of class 1: what it brings to two loans, one over and one short, then on Loan Repayment and on the loans
 *   types      a rate and a limit changed by one person and approved by another; a loan type made
 *   refund     money above what was owed: the page says who has it and why one of them gets none back; a part given back, more than there is
 *              refused; approved on a phone, its voucher, and then reversed by two, so that the money is in credit again
 *   uploads    applications and repayments from an Excel file: a mistake is named with its row, then saved
 *   lists      what the tabs and filters show is what prints, on paper and in Excel; the six reports; the address keeps it
 *   people     who sees what; every address refused to others; Search Screens finds the old names; a member's Loans; the Dashboard
 *   pages      the pages, two records and the forms at 1440 and 390 px, light and dark
 * and last, by itself, wrong: a register that does not agree with the ledger says so, by name and by how much.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_loans`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = `wt_loans_reader_${process.env.LOANS_PORT || '3047'}`; // by port, so that several runs may go side by side
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const CLASSES = ['2', '3', '4', '5', '6']; // the classes with a database of their own
const mysql = require('mysql2/promise');
const ExcelJS = require('exceljs');
const { chromium } = require('playwright');

const PORT = process.env.LOANS_PORT || '3047';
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
const refusals = []; // what the server refused, wanted or not: printed when a check fails, so that a lane that stops says why
function check(ok, label, detail = '') {
  if (ok) passes += 1; else failures += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${!ok && detail !== '' ? `: ${detail}` : ''}`);
}
const same = (got, want, label) => check(got === want, label, `got ${got}, expected ${want}`);

async function onServer(sql) { // on the walk-through's own database server; every statement names its database
  const conn = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '' });
  try { return (await conn.query(sql))[0]; } finally { await conn.end(); }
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
async function person(username, { viewport = DESKTOP, theme = 'light', fund = 'Welfare Loan Fund', expected = [] } = {}) {
  const phone = viewport.width < 700;
  const context = await browser.newContext({ viewport, colorScheme: theme, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', acceptDownloads: true });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('response', async (r) => { if (r.status() >= 400) refusals.push(`${username} ${r.status()} ${new URL(r.url()).pathname} ${(await r.text().catch(() => '')).slice(0, 200)}`); });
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

// ---- lanes ----

/** A button that asks who it is first, then what the page says of it. */
async function confirmed(who, name, said) {
  await press(main(who.page), name);
  await confirmIdentity(who.page);
  return toast(who.page, said);
}
/** A button that asks for a reason in a dialog, whose own button is `go`. */
async function because(who, name, reason, said, go = name) {
  await press(main(who.page), name);
  const why = dialog(who.page);
  await why.locator('textarea').fill(reason);
  await press(why, go);
  await toast(who.page, said);
}

const H = (who) => ({ call: async (method, url, data) => { const r = await who.context.request.fetch(`${BASE}${url}`, { method, data, headers: HEADERS }); return { status: r.status(), body: await r.json().catch(() => ({})) }; } });

const API = '/api/loans';
const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
const one = async (who, id) => (await who.api(`${API}/${id}`)).data;
const listed = async (who, query) => (await who.api(`${API}?${query}`)).data;
const byNumber = async (who, number) => (await listed(who, `tab=all&funds=all&q=${number}`)).find((l) => l.number === number);
/** Opens a loan, and waits until its page is the one asked for. */
async function openIt(who, id, status) {
  await go(who, `loans/${id}`);
  await main(who.page).locator(`[data-loan="${status}"]`).waitFor();
}
const is = (who, status) => main(who.page).locator(`[data-loan="${status}"]`).waitFor();
async function form(who, name) {
  await press(main(who.page), name);
  const dlg = dialog(who.page);
  await dlg.waitFor();
  await settle(dlg);
  return dlg;
}
const fill = async (dlg, values) => { for (const [name, value] of Object.entries(values)) await dlg.locator(`input[name="${name}"]`).fill(value); };
async function find(who, dlg, name, typed) {
  await dlg.locator(`input[name="${name}"]`).fill(typed);
  await who.page.locator('[role="listbox"] [role="option"]').filter({ hasText: typed }).first().click();
}
async function excel(who, address) {
  const r = await who.context.request.get(`${BASE}${API}${address}`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await r.body());
  return wb.worksheets[0].getSheetValues().filter(Boolean).map((row_) => row_.slice(1).map((c) => c ?? ''));
}
const tiles = async (who) => (await main(who.page).locator('[data-overview]').innerText()).replace(/\s+/g, ' ');
/** The payment or repayment in view: approved, or asked to be reversed, or that approved. */
async function decide(who, name) {
  await press(dialog(who.page), name);
  await confirmIdentity(who.page);
  return toast(who.page, /Approved and posted as/);
}
async function askReversal(who) {
  await press(dialog(who.page), 'Reverse');
  const why = dialog(who.page);
  await why.locator('textarea').fill('Entered on the wrong person');
  await press(why, 'Ask for the Reversal');
  await toast(who.page, 'The reversal was sent for approval.');
}
let free; // members with no loan, one for each lane: [{ id, service_number, full_name }]

async function lent() {
  const [enter, pay, approve] = await Promise.all([person('loans', { expected: ['422'] }), person('accountant', { theme: 'dark', expected: ['422'] }), person('approver', { viewport: PHONE })]);
  const { page } = enter;
  const m = free[0];
  await go(enter, 'loans');
  const dlg = await form(enter, 'Loan Application');
  await press(dlg, 'Check the Application');
  await dlg.locator('[data-field-error]:visible').first().waitFor();
  same(await dlg.locator('[data-field-error]:visible').count(), 4, 'lent: an empty form names the member, the type, the months and the amount');
  await find(enter, dlg, 'memberId', m.service_number);
  await choose(page, dlg, 'typeId', 'Welfare Loan');
  same(await dlg.locator('input[name="months"]').inputValue(), '24', 'lent: the type brings its months');
  // 12% of 100,001.00 is 12,000.12; 112,001.12 over 24 is 4,666.71, and the last month takes 4,666.79
  await fill(dlg, { amount: '100,001.00', effectiveOn: '20/12/2026', remarks: 'Walk-through' });
  await press(dlg, 'Check the Application');
  await dlg.locator('[data-tests]').waitFor();
  const worked = (await dlg.innerText()).replace(/\s+/g, ' ');
  check(['₦12,000.12', '₦112,001.12', '₦4,666.71'].every((t) => worked.includes(t)), 'lent: interest once on the whole amount, the total and each month are shown before it is sent', worked.slice(-600));
  await shot(enter, 'application');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval. No balance changed.');
  await is(enter, 'waiting');
  const id = /#loans\/(\d+)/.exec(page.url())[1];
  same((await H(enter).call('POST', `${API}/${id}/approve`, {})).status, 403, 'lent: whoever entered it cannot approve it');

  await openIt(approve, id, 'waiting');
  await shot(approve, 'waiting');
  await confirmed(approve, 'Approve Loan', 'Loan approved. It can now be paid.');
  await is(approve, 'approved');
  same((await one(approve, id)).owed, null, 'lent: approving posts nothing and nothing is owed yet');

  await go(pay, 'loans/payments');
  const batch = await form(pay, 'Batch Approval');
  await press(batch, 'Send for Approval');
  await batch.locator('[data-field-error]:visible').first().waitFor();
  await batch.getByRole('checkbox', { name: `Pay ${m.full_name}` }).check();
  await visible(batch, '1 loan ticked, ₦100,001.00').waitFor();
  await fill(batch, { chequeNumber: '000901', chequeDate: '21/12/2026' });
  await press(batch, 'Send for Approval');
  await toast(pay.page, 'Payment sent for approval.');
  const mine = dialog(pay.page);
  await mine.locator('[data-posts]').waitFor();
  const posts = (await mine.innerText()).replace(/\s+/g, ' ');
  check(['112,001.12', '100,001.00', '12,000.12'].every((t) => posts.includes(t)), 'lent: it shows what approval posts: the member 112,001.12, the bank 100,001.00, interest 12,000.12', posts.slice(-500));
  check(!(await mine.getByRole('button', { name: 'Approve and Post' }).isEnabled().catch(() => false)), 'lent: whoever prepared the payment is not let approve it');
  await shot(pay, 'payment');
  await press(mine, 'Close');

  await go(approve, 'loans/payments?status=waiting');
  await open(approve, '000901');
  check(/P2026/.test(await decide(approve, 'Approve and Post')), 'lent: the payment is approved on a phone and posted');
  await openIt(enter, id, 'paid');
  const owes = await one(enter, id);
  same([owes.owed, owes.firstMonth, owes.schedule.length, owes.schedule[23].deducted, owes.schedule[23].after].join(' '), '112001.12 January 2027 24 4666.79 0.00', 'lent: the member owes 112,001.12 from January, and the 24th month ends at exactly nothing');

  // an instalment at the counter
  const counter = await form(enter, 'Record a Repayment');
  await fill(counter, { amount: '112,001.13', reference: 'WT-TELLER-1' });
  await press(counter, 'Send for Approval');
  await counter.locator('[data-field-error]:visible').first().waitFor();
  check(true, 'lent: a kobo more than is owed is not taken at the counter');
  await fill(counter, { amount: '4,666.71' });
  await press(counter, 'Send for Approval');
  await toast(page, 'Repayment sent for approval.');
  await go(approve, 'loans/repayments?view=waiting');
  await open(approve, 'WT-TELLER-1');
  await decide(approve, 'Approve and Post');
  same((await one(enter, id)).owed, '107334.41', 'lent: 4,666.71 comes off what is owed when a second person approves');

  // the pay-out is not reversed while something is repaid; the repayment is, and then the pay-out
  const paymentId = (await one(enter, id)).payment.id;
  const status = async () => (await pay.api(`${API}/payments/${paymentId}`)).data;
  const refused = await H(pay).call('POST', `${API}/payments/${paymentId}/reversal`, { version: (await status()).version, reason: 'Not wanted' });
  check(refused.status === 409 || refused.status === 422, 'lent: the pay-out is not reversed while something is repaid', `${refused.status}`);
  await openIt(enter, id, 'paid');
  await tab(enter, 'Loan Repayment');
  await press(main(page), 'Loan Reversal');
  await dialog(page).locator('[data-posted="posted"]').waitFor();
  await askReversal(enter);
  await press(dialog(page), 'Close');
  await go(approve, 'loans/repayments?view=waiting');
  await open(approve, 'WT-TELLER-1');
  await decide(approve, 'Approve the Reversal');
  same((await one(enter, id)).owed, '112001.12', 'lent: the repayment is reversed whole, and the loan owes it again');
  await go(pay, 'loans/payments?status=posted');
  await open(pay, '000901');
  await askReversal(pay);
  await press(dialog(pay.page), 'Close');
  await go(approve, 'loans/payments?status=waiting');
  await open(approve, '000901');
  await decide(approve, 'Approve the Reversal');
  await openIt(enter, id, 'reversed');
  await tab(enter, 'History');
  const story = await main(page).locator('[data-story]').first().innerText();
  check(/reversed/i.test(story) && /Application entered/.test(story), 'lent: its history has all of it, and nothing is deleted', story.replace(/\s+/g, ' ').slice(0, 400));
  await Promise.all([enter.done('lent, loans'), pay.done('lent, accountant'), approve.done('lent, approver')]);
}

async function failed() {
  const approve = await person('approver', { theme: 'dark' });
  const { page } = approve;
  const l = (await listed(approve, 'tab=approve')).find((x) => x.remarks === 'Land');
  await openIt(approve, l.id, 'failed');
  await visible(main(page), 'It can be approved with a written reason').waitFor();
  const full = await one(approve, l.id);
  const bare = await H(approve).call('POST', `${API}/${l.id}/approve`, { version: full.version, seen: full.seen, reason: '' });
  check(bare.status >= 400, 'failed: the server does not approve it without a reason', `${bare.status}`);
  await press(main(page), 'Approve Loan');
  await dialog(page).locator('textarea').fill('The Board allowed it on 14/12/2026.');
  await press(dialog(page), 'Go On');
  await confirmIdentity(page);
  await toast(page, 'Loan approved. It can now be paid.');
  same((await one(approve, l.id)).status, 'approved', 'failed: with a written reason it is approved, and the reason stays on it');
  await visible(main(page), 'The Board allowed it on 14/12/2026.').waitFor();
  await press(main(page), 'Loan Approval');
  await pdfShown(approve, 'failed: the Loan Approval opens as a PDF');
  await approve.done('failed');
}

async function stops() {
  const [enter, approve] = await Promise.all([person('loans'), person('approver')]);
  const l = (await listed(enter, 'tab=progressing')).find((x) => x.waitingStop);
  await openIt(approve, l.id, 'paid');
  await confirmed(approve, 'Approve: Stop', 'Approved.');
  await go(enter, 'loans?tab=progressing');
  await row(enter, l.name).filter({ hasText: 'Stopped' }).waitFor();
  check((await one(enter, l.id)).owed === l.owed, 'stops: a stopped loan owes what it owed');
  await go(enter, `loans/${l.id}`);
  const dlg = await form(enter, 'Reactivate or Retire');
  await fill(dlg, { why: 'Back on the payroll' });
  await press(dlg, 'Send for Approval');
  await toast(enter.page, 'Sent for approval.');
  await go(approve, `loans/${l.id}`);
  await confirmed(approve, 'Approve: Reactivate', 'Approved.');
  await openIt(enter, l.id, 'paid');
  check(!(await one(enter, l.id)).pause, 'stops: and started again it is being repaid');
  await Promise.all([enter.done('stops, loans'), approve.done('stops, approver')]);
}

async function payroll() {
  const [enter, approve] = await Promise.all([person('accountant'), person('approver', { viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  const [a, b] = await Promise.all(['NN90002WL202606', 'NN90005WL202603'].map((n) => byNumber(enter, n)));
  await go(enter, 'loans/repayments?view=not-taken');
  await row(enter, a.name).waitFor();
  check(true, 'payroll: before the month is taken in, a loan is Not Taken Yet and not missed');
  await go(enter, 'payroll/months');
  await main(page).locator('[data-grid] [data-class="1"]').click();
  await press(dialog(page), 'Take In');
  await page.waitForURL(/#payroll\/months\/\d+/);
  await main(page).locator('[data-payroll-month="checking"]').waitFor();
  const id = /#payroll\/months\/(\d+)/.exec(page.url())[1];
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await go(approve, `payroll/months/${id}`);
  await confirmed(approve, 'Approve and Post', 'approved and posted.');
  // 221,666.65 less 12,000.00; 67,200.00 less 4,000.00
  same([(await one(enter, a.id)).owed, (await one(enter, b.id)).owed].join(), '209666.65,63200.00', 'payroll: what was really deducted comes off, whatever was due');
  await go(enter, 'loans/repayments?view=over');
  check(/11,666\.67.*12,000\.00/s.test(await row(enter, a.name).innerText()), 'payroll: 12,000.00 against 11,666.67 due is under Over');
  await go(enter, 'loans/repayments?view=short');
  check(/4,200\.00.*4,000\.00/s.test(await row(enter, b.name).innerText()), 'payroll: 4,000.00 against 4,200.00 due is under Short');
  await press(main(page), 'Print List');
  await pdfShown(enter, 'payroll: the discrepancy list opens as a PDF');
  await openIt(enter, b.id, 'paid');
  await tab(enter, 'Loan Repayment');
  await visible(main(page), 'PL502').waitFor();
  await shot(enter, 'payroll-loan');
  await press(main(page), 'Repayment Card');
  await pdfShown(enter, 'payroll: the Repayment Card opens as a PDF');
  await Promise.all([enter.done('payroll, accountant'), approve.done('payroll, approver')]);
}

async function types() {
  const [enter, approve] = await Promise.all([person('accountant', { expected: ['422'], theme: 'dark' }), person('approver')]);
  const { page } = enter;
  const waits = (kind) => main(approve.page).locator(`[data-waits="${kind}"]`);
  const yes = async (kind, said) => { await press(waits(kind), 'Approve'); await confirmIdentity(approve.page); await toast(approve.page, said); };
  await go(approve, 'loans/types');
  await tab(approve, 'Review Loan Type');
  await yes('rates', 'Rate approved.');
  await main(approve.page).locator('[data-rate="to-come"]').filter({ hasText: /10% from 01\/01\/\d{4}/ }).waitFor();
  check(true, 'types: the new rate is approved, and stands to come from its date');
  await go(enter, 'loans/types');
  let dlg = await form(enter, 'Create Loan Type');
  await press(dlg, 'Send for Approval');
  await dlg.locator('[data-field-error]:visible').first().waitFor();
  await fill(dlg, { code: 'BL', name: 'Burial Loan', months: '10' });
  await choose(page, dlg, 'fundId', 'Welfare Loan Fund');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  same(await main(page).locator('[data-waits="types"]').getByRole('button', { name: 'Approve' }).count(), 0, 'types: whoever entered a type is not offered its approval');
  await tab(enter, 'Loan Per Rank');
  dlg = await form(enter, 'Change Loan Per Rank');
  await choose(page, dlg, 'typeId', 'Emergency Loan');
  await dlg.getByLabel('Seaman (₦) *', { exact: true }).fill('80,000.00');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await go(approve, 'loans/types');
  await yes('types', 'approved');
  await tab(approve, 'Loan Per Rank');
  await visible(waits('limits'), '1 rank changed').waitFor();
  await shot(approve, 'limits-waiting');
  await yes('limits', 'Limits approved.');
  const now = (await approve.api(`${API}/types`)).data;
  const [el, rank] = [now.types.find((t) => t.code === 'EL'), now.ranks.find((r) => r.name === 'Seaman')];
  same([now.types.length, now.limits[el.id][rank.id]].join(), '4,80000.00', 'types: a fourth type is there, and the limit of one rank is changed');
  await Promise.all([enter.done('types, accountant'), approve.done('types, approver')]);
}

async function uploads() {
  const enter = await person('loans');
  const { page } = enter;
  const file = async (columns, rows) => { const wb = new ExcelJS.Workbook(); wb.addWorksheet('Sheet1').addRows([columns, ...rows]); return { name: 'walk.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await wb.xlsx.writeBuffer()) }; };
  const head = ['Service Number', 'Rank', 'Surname', 'Other Names', 'Loan Type', 'Amount', 'Months', 'Status', 'Months Paid', 'Batch', 'Effective Date'];
  const line = (number) => [number, '', '', '', 'EL', '50000.00', '12', '', '', 'WT-UP', '20/12/2026'];
  await go(enter, 'loans');
  let dlg = await form(enter, 'Loan Application Upload');
  await dlg.locator('input[type="file"]').setInputFiles(await file(head, [line(free[1].service_number), line('NN/00000')]));
  await visible(dlg, 'NN/00000').waitFor();
  check(!(await dlg.getByRole('button', { name: /^Save / }).isEnabled().catch(() => false)), 'uploads: a person who is not in the register is named, and nothing is saved');
  await shot(enter, 'upload-mistake');
  await press(dlg, 'Cancel').catch(() => press(dlg, 'Close'));
  dlg = await form(enter, 'Loan Application Upload');
  await dlg.locator('input[type="file"]').setInputFiles(await file(head, [line(free[1].service_number), line(free[2].service_number)]));
  await press(dlg, 'Save 2 Applications');
  await toast(page, '2 applications saved, waiting for approval.');
  same((await listed(enter, 'tab=approve&q=WT-UP')).length, 2, 'uploads: two applications wait, in their batch');
  const [download] = await Promise.all([page.waitForEvent('download'), (async () => { const d = await form(enter, 'Loan Application Upload'); await press(d, 'Download Template'); })()]);
  check(/loan-application-upload_template\.xlsx$/.test(download.suggestedFilename()), 'uploads: the template comes under its own name', download.suggestedFilename());
  await enter.done('uploads');
}

async function refund() {
  const [pay, approve] = await Promise.all([person('accountant', { expected: ['422'] }), person('approver', { viewport: PHONE, theme: 'dark' })]);
  const { page } = pay;
  const credit = async (number) => (await pay.api(`${API}/refunds/credit?q=${number}`)).data[0];
  await go(pay, 'loans/refunds');
  // owed 4,416.63, deducted 13,250.01; owed 3,533.37, deducted 9,500.00, 4,000.00 of it waiting; owed 2,650.00, deducted 6,000.00
  same([await credit('NN90015'), await credit('NN90021'), await credit('NN90019')].map((r) => `${r.credit} ${r.waiting} ${r.free}`).join(), '8833.38 0.00 8833.38,5966.63 4000.00 1966.63,3350.00 0.00 0.00', 'refund: what each was deducted above what they owed, what waits, and what may be refunded');
  const stopped = (await row(pay, 'NN/90019').innerText()).replace(/\s+/g, ' ');
  check(/Emergency Loan NN90019EL\d{6}\S* is approved and its payment waits/.test(stopped), 'refund: one with a loan on its way gets none back, and the page says which loan', stopped);
  await press(main(page), 'Print List');
  await pdfShown(pay, 'refund: the list opens as a PDF');
  const dlg = await open(pay, 'NN/90015');
  await fill(dlg, { amount: '8,833.39', chequeNumber: '000951', chequeDate: '22/12/2026' });
  await press(dlg, 'Send for Approval');
  check(/8,833\.38 stands in credit/.test(await dlg.locator('[data-field-error]:visible').first().innerText()), 'refund: a kobo more than is in credit is refused');
  await fill(dlg, { amount: '8,000.38' });
  await shot(pay, 'refund-form');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Refund sent for approval.');
  const mine = dialog(page);
  await mine.locator('[data-posts]').waitFor();
  const posts = (await mine.innerText()).replace(/\s+/g, ' ');
  check(/Loan account, /.test(posts) && /833\.00 left in credit/.test(posts) && posts.includes('8,000.38'), 'refund: what is posted, and what is left in credit, are shown before it is approved', posts.slice(-500));
  check(!(await mine.getByRole('button', { name: 'Approve and Post' }).isEnabled().catch(() => false)), 'refund: whoever entered it is not let approve it');
  await shot(pay, 'refund-waiting');
  await press(mine, 'Close');

  await go(approve, 'loans/refunds?tab=waiting');
  await open(approve, 'Cheque 000951');
  await shot(approve, 'refund-approve');
  check(/P2026/.test(await decide(approve, 'Approve and Post')), 'refund: it is approved on a phone and posted');
  await press(dialog(approve.page), 'Payment Voucher');
  await pdfShown(approve, 'refund: its payment voucher opens as a PDF');
  same((await credit('NN90015')).credit, '833.00', 'refund: 8,833.38 less 8,000.38 is left in credit');
  const { memberId } = await credit('NN90015');
  await go(pay, `members/${memberId}`);
  await tab(pay, 'Loans');
  await visible(main(page), 'Loan Refunds').waitFor();
  await press(main(page), '000951');
  await dialog(page).locator('[data-posted="posted"]').waitFor();
  check(true, 'refund: it is on the member’s record, and opens from there');
  await askReversal(pay);
  await press(dialog(page), 'Close');
  await go(approve, 'loans/refunds?tab=waiting');
  await open(approve, 'Cheque 000951');
  await decide(approve, 'Approve the Reversal');
  same((await credit('NN90015')).credit, '8833.38', 'refund: reversed by two, and the money is in credit again');
  await go(pay, 'loans/refunds?tab=reversed');
  await row(pay, '000951').waitFor();
  await Promise.all([pay.done('refund, accountant'), approve.done('refund, approver')]);
}

async function lists() {
  // the Car Refurbishing Loan Fund: no other lane posts in it
  const who = await person('auditor', { fund: 'Car Refurbishing Loan Fund' });
  const { page } = who;
  await go(who, 'loans?tab=progressing');
  await main(page).locator('[data-agrees]').waitFor();
  same(await main(page).locator('tbody tr').count(), 2, 'lists: two loans are being repaid in the Car Refurbishing Loan Fund');
  check((await tiles(who)).includes('₦439,999.98'), 'lists: 439,999.98 is still owed there', await tiles(who));
  const search = main(page).getByPlaceholder('Search name, number or batch');
  await search.fill('NN/90042');
  await page.waitForFunction(() => document.querySelectorAll('#app-main tbody tr').length === 1);
  const address = page.url().split('#')[1];
  check(/tab=progressing/.test(address) && /q=NN/.test(address), 'lists: the address keeps what is shown', address);
  const [download] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Excel')]);
  check(/loan-register.*\.xlsx$/.test(download.suggestedFilename()), 'lists: Excel comes under its own name', download.suggestedFilename());
  const sheet = await excel(who, `/excel?${address.split('?')[1]}`);
  same(sheet.flat().filter((c) => /^NN\/\d+$/.test(c)).join(), 'NN/90042', 'lists: Excel has the rows of the screen, and no other');
  await press(main(page), 'Print List');
  await pdfShown(who, 'lists: the register on paper');
  await row(who, 'NN/90042').click();
  await is(who, 'paid');
  await page.goBack();
  await row(who, 'NN/90042').waitFor();
  same(page.url().split('#')[1], address, 'lists: Back returns to the same list');

  for (const [report, name] of [['receivables', 'Receivable List'], ['summary', 'Loan Summary'], ['behind', 'Behind'], ['position', 'Loan Position'], ['register', 'Loan Register'], ['batch', 'Batch List']]) {
    await go(who, `loans/reports?report=${report}`);
    await main(page).getByRole('tab', { name, exact: true, selected: true }).waitFor();
    await main(page).locator('[data-loan-report]').waitFor();
    await press(main(page), 'Print');
    await pdfShown(who, `lists: ${name} opens as a PDF`);
  }
  const total = (await who.api(`${API}/reports?report=position`)).meta.totals.balance;
  same(total, '439999.98', 'lists: Loan Position comes to what the register says is owed');

  // all funds together; one of another fund is opened in that fund
  await go(who, 'loans?tab=all&funds=all&q=NN90028');
  await go(who, 'loans?tab=repaid&funds=all');
  await row(who, 'NN/90028').click();
  await is(who, 'repaid');
  same((await who.api('/api/auth/me')).data.fund.name, 'Welfare Loan Fund', 'lists: one of another fund is opened in its own fund');
  await who.done('lists');
}

async function people() {
  const auditor = await person('auditor');
  const { page } = auditor;
  await go(auditor, 'loans');
  await main(page).locator('[data-overview]').waitFor();
  same(await main(page).getByRole('button', { name: /^Loan Application/ }).count(), 0, 'people: whoever may only view cannot apply');
  const a = await byNumber(auditor, 'NN90040WL202601');
  await openIt(auditor, a.id, 'paid');
  same(await main(page).getByRole('button', { name: /Record a Repayment|Stop or Retire|Approve|Reject|Reverse/ }).count(), 0, 'people: nor do anything to a loan');
  await go(auditor, `members/${a.memberId}`);
  await tab(auditor, 'Loans');
  await main(page).locator('[data-member-loans]').getByText('NN90040WL202601').first().waitFor();
  check(true, 'people: a member’s Loans tab has the loan');
  await go(auditor, 'reports');
  await main(page).getByRole('link', { name: /Receivable List/ }).first().waitFor();
  check(true, 'people: the loan reports are in the list of Reports');
  for (const [typed, route] of [['Loan Enquiry', '#loans'], ['Loan Discrepancy', '#loans/repayments'], ['Loan Per Rank', '#loans/types'], ['Receivable List', '#loans/reports']]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = page.locator('#palette-results [role="option"]').filter({ hasText: typed }).first();
    await offered.waitFor();
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await page.waitForFunction((to) => window.location.hash.split('?')[0] === to && !document.querySelector('#app-main h1[data-before]'), route);
    await drawn(page);
  }
  check(true, 'people: Search Screens finds the old names');
  await auditor.done('people, auditor');

  const clerk = await person('loans', { viewport: PHONE });
  await go(clerk, 'dashboard');
  await main(clerk.page).locator('[data-lending]').waitFor();
  check(/Loans to Members/i.test(await main(clerk.page).innerText()), 'people: whoever works in loans alone has their figures on the Dashboard');
  await clerk.done('people, loans');
  const approve = await person('approver');
  await go(approve, 'dashboard');
  await visible(main(approve.page), 'Loan Application').waitFor();
  check(true, 'people: and what waits in loans is on the approver’s');
  await approve.done('people, approver');

  const school = await person('school', { fund: null, expected: ['403'] });
  await school.page.goto(`${BASE}/app.html#loans`);
  await visible(main(school.page), 'You Do Not Have Access to This Page').waitFor();
  const { call } = H(school);
  const asked = await Promise.all([['GET', ''], ['GET', '/overview'], ['GET', '/1'], ['GET', '/print'], ['GET', '/excel'], ['GET', '/types'], ['GET', '/reports'], ['GET', '/payments'], ['GET', '/repayments'], ['GET', '/receipts'], ['GET', '/members/1'], ['POST', ''], ['POST', '/1/approve'], ['POST', '/1/stops'], ['POST', '/payments'], ['POST', '/payments/1/approve'], ['GET', '/refunds'], ['GET', '/refunds/credit'], ['GET', '/refunds/credit/1'], ['GET', '/refunds/1/print'], ['POST', '/refunds'], ['POST', '/refunds/1/approve'], ['POST', '/refunds/1/reversal/approve'], ['POST', '/receipts'], ['POST', '/receipts/1/reversal/approve'], ['POST', '/types'], ['POST', '/types/rates']].map(([m, u]) => call(m, `${API}${u}`, m === 'POST' ? {} : undefined)));
  check(asked.every((r) => r.status === 403), 'people: a role without loans is refused by the page and by every address', asked.map((r) => r.status).join());
  await school.done('people, school');
}

async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, name.replace(/\W+/g, '-').toLowerCase()); };
  for (const [address, title, buttons] of [
    ['loans?tab=all&funds=all', 'Loan Register', []], ['loans', 'Loan Register', ['Loan Application', 'Loan Application Upload']], ['loans/payments', 'Batch Approval', ['Batch Approval']], ['loans/repayments', 'Loan Repayment', ['Record a Repayment', 'Loan Repayment Upload']],
    ['loans/refunds?funds=all', 'Loan Refund', []], ['loans/refunds?tab=waiting', 'Loan Refund', []], ['loans/types', 'Loan Type', ['Create Loan Type']], ...['receivables', 'summary', 'behind', 'position', 'register', 'batch'].map((r) => [`loans/reports?report=${r}`, 'Loan Reports', []]),
  ]) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (h1 !== title) wide.push(`${address} is headed ${h1}`);
    await fits(address);
    for (const name of buttons) {
      const dlg = await form(who, name);
      await fits(`dialog ${name}`);
      await dlg.getByRole('button', { name: 'Close' }).first().click();
      await dlg.waitFor({ state: 'detached' });
    }
  }
  for (const number of ['NN90054EL202602', 'NN90028EL202512']) {
    const l = await byNumber(who, number);
    await openIt(who, l.id, l.standing.key);
    for (const name of ['Loan Application', 'Loan Schedule', 'Loan Repayment', 'History']) {
      await main(page).getByRole('tab', { name, exact: true }).click();
      await fits(`record ${number} ${name}`);
    }
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: thirteen pages, two records and six dialogs open and fit`, wide.join('; '));
  await who.done(label);
}

/**
 * After the other lanes, because it adds a fund and a loan type: opening balances worked out from payroll's history (demo:opening). The
 * office adds the fund's bank, another person approves, and the members' pages and the register have the balances and the loans.
 */
async function brought() {
  run(['scripts/dev/demo-opening.js']);
  const fund = 'Comfort Fund';
  const [enter, approve] = await Promise.all([person('accountant', { fund, expected: ['422'] }), person('approver', { fund, viewport: PHONE, theme: 'dark', expected: ['409'] })]); // an empty form, and a page gone old
  const { page } = enter;
  await go(enter, 'accounts/opening');
  await visible(main(page), 'Nothing yet: banks, investments and what else is owed').waitFor();
  const first = (await enter.api('/api/opening')).data;
  check(first.worked.contributions.amount === '913200.00' && first.worked.loans.loans === 5 && first.worked.own.side === 'debit', 'brought: the page says what the balances are made of', JSON.stringify(first.worked));
  await shot(enter, 'opening-payroll');
  await go(approve, 'accounts/opening'); // open before the office adds anything

  const [{ code: bank }] = await onServer(`SELECT code FROM \`${DATABASE}\`.accounts WHERE name LIKE 'Comfort Fund Current%'`);
  const add = async (amount) => {
    await press(main(page), 'Add Account');
    const dlg = dialog(page);
    await settle(dlg);
    await press(dlg, 'Add Account');
    await dlg.getByRole('alert').first().waitFor();
    await toast(page, 'The account was not added.');
    await dlg.locator('input[name="account"]').fill(bank);
    await page.getByRole('option', { name: new RegExp(`^${bank}`) }).first().click();
    await choose(page, dlg, 'side', 'Debit');
    await dlg.locator('input[name="amount"]').fill(amount);
    if (amount === '90,000.00') await shot(enter, 'opening-add');
    await press(dlg, 'Add Account');
    await toast(page, 'Account added.');
  };
  await add('90,000.00');
  await visible(main(page), 'You added to these balances, so another person must approve them.').waitFor();
  await main(page).getByRole('button', { name: `Take Out ${bank}` }).locator('visible=true').click();
  await toast(page, `${bank} taken out.`);
  await visible(main(page), 'Nothing yet: banks').waitFor();
  await add('900,000.00');
  await visible(main(page), '1 account, ₦900,000.00 Debit').waitFor();
  // 913,200.00 + 18,250.00 owed to people against 478,333.32 owed by them and 900,000.00 in the bank
  await visible(main(page), '₦446,883.32 Credit').waitFor();
  check(true, 'brought: the office adds its bank, takes it out and adds it again, and the fund’s own balance follows');
  check(await main(page).getByRole('button', { name: 'Approve and Load' }).count() === 0 || await main(page).getByRole('button', { name: 'Approve and Load' }).isDisabled(), 'brought: whoever added to them cannot approve them');
  check(await noSideScroll(page), 'brought: the page fits');
  await shot(enter, 'opening-filled');

  await press(main(approve.page), 'Approve and Load');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Someone else changed these balances');
  check((await enter.api('/api/opening')).data.status === 'waiting', 'brought: a page opened before the change cannot approve it');
  await visible(main(approve.page), '1 account, ₦900,000.00 Debit').waitFor();
  check(await noSideScroll(approve.page), 'brought: the page fits a phone');
  await shot(approve, 'opening-filled');
  await press(main(approve.page), 'Approve and Load');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Opening balances loaded.');
  await visible(main(approve.page), 'Opening balances load once').waitFor();
  await shot(approve, 'opening-loaded');

  const [who] = await onServer(`SELECT l.member_id AS id, COUNT(*) AS loans, DATE_FORMAT(MIN(l.effective_on), '%Y') AS y FROM \`${DATABASE}\`.loans l JOIN \`${DATABASE}\`.loan_types t ON t.id = l.type_id WHERE t.code = 'CF' GROUP BY l.member_id HAVING COUNT(*) = 2`);
  check(!!who, 'brought: the loans are in the register, a member with two has both');
  await go(enter, `members/${who.id}`);
  await shot(enter, 'brought-member');
  const tabs = main(page).getByRole('tab');
  const names = (await tabs.allInnerTexts()).map((n) => n.trim());
  await tabs.filter({ hasText: 'Contributions' }).first().click();
  await visible(main(page), '43,000.00').waitFor();
  await shot(enter, 'brought-member-contributions');
  await tabs.filter({ hasText: 'Loans' }).first().click();
  await main(page).locator('[data-member-loans]').getByText('CF2025').first().waitFor().catch(() => {});
  const said = await main(page).locator('[data-member-loans]').innerText();
  check((said.match(/Comfort Loan/g) || []).length >= 2, 'brought: the member’s page has the balance and both loans', `${names.join()} ${said}`);
  await shot(enter, 'brought-member-loans');
  await go(enter, 'loans');
  await main(page).locator('[data-overview]').waitFor();
  check(!/does not agree/.test(await main(page).innerText()), 'brought: the register agrees with the ledger');
  await shot(enter, 'brought-register');
  await go(enter, 'contributions/monthly');
  same(await main(page).locator('h1').first().innerText(), 'Contribution Generated', 'brought: the contributions page opens');
  await visible(main(page), 'Nobody Is Due Yet').waitFor(); // what was brought in is nobody's contribution of December
  await shot(enter, 'brought-contributions');
  await Promise.all([enter.done('brought, accountant'), approve.done('brought, approver')]);
}

/** Last, by itself: what the page says when the two do not agree. The register is changed behind the application's back. */
async function wrong() {
  await onServer(`UPDATE \`${DATABASE}\`.loans SET owed = owed + 0.01 WHERE application_number = 'NN90054EL202602'`);
  const who = await person('auditor');
  await go(who, 'loans');
  const said = await main(who.page).locator('[data-overview] [role="alert"]').first().innerText();
  check(/does not agree with the ledger/.test(said) && /NN\/90054/.test(said), 'wrong: a kobo of difference is named, with its member', said);
  await shot(who, 'wrong');
  const r = spawnSync(process.execPath, ['scripts/loans-check.js'], { cwd: ROOT, env: process.env, encoding: 'utf8', timeout: 60000 });
  check(r.status === 1 && /NN\/90054/.test(r.stderr), 'wrong: loans:check fails and names it', `${r.status} ${r.stdout}`);
  await who.done('wrong');
}

const LANES = {
  lent, failed, stops, payroll, types, refund, uploads, lists, people,
  pages: () => Promise.all([pages(DESKTOP, 'light'), pages(DESKTOP, 'dark'), pages(PHONE, 'light'), pages(PHONE, 'dark')]),
};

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
    run(['scripts/dev/demo-loans.js']);
    free = await onServer(`SELECT m.id, m.service_number, m.full_name FROM \`${DATABASE}\`.members m WHERE m.class_code IN ('4', '5') AND m.status = 'active' AND m.rank_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM \`${DATABASE}\`.loans l WHERE l.member_id = m.id) ORDER BY m.id`);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'auditor', 'school');
    browser = await chromium.launch();
    const ended = (name, lane) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/loans-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    });
    await Promise.all(Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name)).map(([name, lane]) => ended(name, lane)));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    if (!ONLY || ONLY.includes('brought')) await ended('brought', brought);
    for (const [script, name] of [['scripts/ledger-check.js', 'ledger:check finds every balance agrees with the journal'], ['scripts/loans-check.js', 'loans:check finds the register agrees with the ledger']]) {
      const found = run([script]);
      check(/no differences/.test(found), name, found);
    }
    if (!ONLY || ONLY.includes('wrong')) await ended('wrong', wrong);
  } finally {
    if (browser) await browser.close();
    if (twoStep) await twoStep.close();
    if (server) { server.removeAllListeners('exit'); server.kill(); }
    for (const sql of [DATABASE, PAYROLL, ...CLASSES.map((c) => `${PAYROLL}_${c}`)].map((name) => `DROP DATABASE IF EXISTS \`${name}\``).concat(`DROP USER IF EXISTS '${READER}'@'%'`)) await onServer(sql);
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= 300, 'the walk-through runs within 5 minutes', `${seconds.toFixed(1)} s`);
  if (failures) console.log(`\nThe server refused:\n  ${refusals.join('\n  ')}`);
  console.log(`\n${passes} passed, ${failures} failed\nTotal time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

walk().catch((err) => { console.error(err); process.exit(1); });
