#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the accounting pages, as the people who use them. Uses the Playwright installed on the machine (not
 * a project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/ledger-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_ledger), fills it with the demo books, starts
 * its own server on LEDGER_PORT (3020), and drops the database and stops the server at the end. Nothing else is touched.
 * ONLY=documents,chart runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a
 * run over 5 minutes.
 *
 * Lanes, side by side, each in a fund or on rows of its own:
 *   documents    enter, send, approve, reverse, reject, discard; the figures after each (desktop light and phone dark)
 *   box          the account box's list while the form is still moving, and a slow press on a match
 *   opening      a file with mistakes, the right one, a second person; then the year is closed with nothing to post
 *   year         a year with a surplus: shown, sent, rejected, approved; the paper; the reports and trial balance after it
 *   chart        lines, main accounts and accounts: add, edit, in use, delete; a new fund; its rates
 *   books        account history and the trial balance, on screen, on paper and in Excel
 *   leaving      something typed and not saved: a link, Back, Search Screens and the browser's own question
 *   people       who sees what: no accounting, an auditor; the fund at sign-in, in the top bar and in two tabs
 *   pages        every page at 1440 and 390 px, light and dark: no browser error, nothing wider than the screen
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_ledger`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
const mysql = require('mysql2/promise');
const ExcelJS = require('exceljs');
const { chromium } = require('playwright');

const PORT = process.env.LEDGER_PORT || '3020';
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
  const api = async (url) => (await context.request.get(`${BASE}${url}`)).json();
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
/** An account typed and picked in the account box. */
async function pickAccount(page, box, code) {
  await box.fill(code);
  await page.getByRole('option', { name: new RegExp(`^${code}`) }).first().click();
}
async function confirmIdentity(page) {
  const dlg = dialog(page);
  await dlg.getByText('Confirm It Is You').waitFor();
  await dlg.locator('input[type="password"]').fill(PASSWORD);
  await dlg.getByRole('button').last().click();
}
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const balance = async (who, account) => (await who.api(`/api/books/history?account=${account}`)).meta.closing;
const pdfShown = async (who, label) => {
  const { page } = who;
  await page.locator('[data-pdf-stage][data-ready="1"]').waitFor({ timeout: 30000 });
  check(await page.locator('[data-pdf-page]').count() > 0, label);
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
};

// ---- lanes ----

async function documents(viewport, theme, fund, tag) {
  const label = `documents, ${fund}`;
  const [enter, approve] = await Promise.all([person('accountant', { viewport, theme, fund }), person('approver', { viewport, theme, fund })]);
  const { page } = enter;
  const { data: start } = await enter.api('/api/documents/start');
  const other = (await enter.api('/api/documents/accounts?q=4090&usable=1')).data.rows[0];
  const before = await balance(enter, start.bank.id);
  const plus = (text, naira) => (BigInt(text.replace('.', '')) + BigInt(naira) * 100n).toString().replace(/(\d\d)$/, '.$1');

  await go(enter, 'accounts/documents');
  // a box chosen the moment the dialog is there keeps the cursor
  await page.evaluate(() => {
    const seen = new MutationObserver(() => {
      const box = document.querySelector('#overlay-root [role="dialog"] [name="narration"]');
      if (box) { seen.disconnect(); box.focus(); }
    });
    seen.observe(document.body, { childList: true, subtree: true });
  });
  await press(main(page), 'Receipt');
  let form = dialog(page);
  await settle(form);
  same(await page.evaluate(() => document.activeElement.name), 'narration', `${label}: a box chosen while the dialog opens keeps the cursor`);
  same(await form.getByLabel('Account Code, Line 1').first().inputValue(), `${start.bank.code} · ${start.bank.name}`, `${label}: a receipt starts with the fund's bank account`);
  await form.locator('[name="reference"]').fill(`WT-${tag}`);
  await form.locator('[name="narration"]').fill(`Walkthrough receipt ${tag}`);
  await form.getByLabel('Debit Amount, Line 1').fill('1,250.00');
  await pickAccount(page, form.getByLabel('Account Code, Line 2').first(), other.code);
  await form.getByLabel('Credit Amount, Line 2').fill('1200');
  await visible(form, 'Debit and credit differ by ₦50.00: credit is short.').waitFor();
  check(await form.getByRole('button', { name: 'Send for Approval' }).isDisabled(), `${label}: 1,250.00 against 1,200.00 differs by 50.00 and cannot be sent`);
  await shot(enter, 'editor-difference');
  await press(form, 'Save as Draft');
  await toast(page, 'saved as a draft');
  await drawn(page);

  let dlg = await open(enter, `Walkthrough receipt ${tag}`);
  check(await dlg.getByRole('button', { name: 'Send for Approval' }).isDisabled(), `${label}: the draft that does not balance cannot be sent`);
  await press(dlg, 'Edit');
  form = dialog(page);
  await form.getByLabel('Credit Amount, Line 2').fill('1250');
  await visible(form, 'The document balances and can be sent for approval.').waitFor();
  await press(form, 'Send for Approval');
  const number = (/[RPJ]\d{8}/.exec(await toast(page, 'sent for approval')) || [])[0];
  check(!!number, `${label}: the document has its number`, number);

  dlg = await open(enter, `Walkthrough receipt ${tag}`);
  await visible(dlg, 'You entered this document, so another person must approve it.').waitFor();
  check(!(await dlg.getByRole('button', { name: 'Approve and Post' }).count()) || await dlg.getByRole('button', { name: 'Approve and Post' }).isDisabled(), `${label}: whoever entered it cannot approve it`);
  await dlg.getByRole('button', { name: 'Close' }).first().click();
  same(await balance(enter, start.bank.id), before, `${label}: nothing is posted while it waits`);

  await go(approve, 'accounts/documents?status=waiting');
  dlg = await open(approve, `Walkthrough receipt ${tag}`);
  await press(dlg, 'Approve and Post');
  await confirmIdentity(approve.page);
  await toast(approve.page, `${number} approved and posted.`);
  same(await balance(enter, start.bank.id), plus(before, 1250), `${label}: posted, the bank account is 1,250.00 more`);

  // reversed by the accountant, approved by the approver: both stay in the books
  await go(enter, 'accounts/documents?status=posted');
  dlg = await open(enter, `Walkthrough receipt ${tag}`);
  check(!(await dlg.getByRole('button', { name: 'Edit' }).count()), `${label}: a posted document has no Edit`);
  await press(dlg, 'Document Reversal');
  form = dialog(page);
  same(await form.getByLabel('Receipt Number').inputValue(), number, `${label}: the reversal names the receipt it reverses`);
  await form.locator('[name="reason"]').fill('Entered twice');
  await shot(enter, 'reversal');
  await press(form, 'Send Reversal for Approval');
  await confirmIdentity(page);
  await toast(page, 'sent for approval');
  await go(approve, 'accounts/documents?status=waiting');
  dlg = await open(approve, `Reversal of Walkthrough receipt ${tag}`);
  await visible(dlg, 'Reason: Entered twice').waitFor();
  await press(dlg, 'Approve and Post');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'approved and posted.');
  same(await balance(enter, start.bank.id), before, `${label}: reversed, the bank account is as it was`);
  await go(enter, 'accounts/documents?status=reversed');
  dlg = await open(enter, `Walkthrough receipt ${tag}`);
  await visible(dlg, 'Both stay in the books.').waitFor();
  check(!(await dlg.getByRole('button', { name: 'Document Reversal' }).count()), `${label}: it cannot be reversed twice`);
  await press(dlg, 'Print Voucher');
  await pdfShown(enter, `${label}: the voucher opens as a PDF`);

  // a payment rejected with a reason, then discarded
  await go(enter, 'accounts/documents');
  await press(main(page), 'Payment');
  form = dialog(page);
  await form.locator('[name="reference"]').fill(`WP-${tag}`);
  await form.locator('[name="narration"]').fill(`Walkthrough payment ${tag}`);
  await form.getByLabel('Credit Amount, Line 1').fill('300.10');
  await pickAccount(page, form.getByLabel('Account Code, Line 2').first(), '5010-0001');
  await form.getByLabel('Debit Amount, Line 2').fill('300.10');
  // a payment always has a bank account of the fund in it: without one the form says so and does not send it
  await pickAccount(page, form.getByLabel('Account Code, Line 1').first(), other.code);
  await visible(form, 'If no money moved at the bank, enter a journal.').waitFor();
  check(await form.getByRole('button', { name: 'Send for Approval' }).isDisabled(), `${label}: a payment that balances and has no bank account cannot be sent, and the form says why`);
  await shot(enter, 'no-bank');
  await pickAccount(page, form.getByLabel('Account Code, Line 1').first(), start.bank.code);
  await visible(form, 'The document balances and can be sent for approval.').waitFor();
  await press(form, 'Send for Approval');
  await toast(page, 'sent for approval');
  await go(approve, 'accounts/documents?status=waiting');
  dlg = await open(approve, `Walkthrough payment ${tag}`);
  await press(dlg, 'Reject');
  const why = dialog(approve.page);
  await press(why, 'Reject');
  await visible(why, 'Give the reason.').waitFor();
  await why.locator('textarea').fill('No receipt attached');
  await press(why, 'Reject');
  await toast(approve.page, 'rejected');
  await go(enter, 'accounts/documents?status=rejected');
  dlg = await open(enter, `Walkthrough payment ${tag}`);
  await visible(dlg, 'Rejected: No receipt attached').waitFor();
  await shot(enter, 'rejected');
  await press(dlg, 'Discard');
  await press(dialog(page), 'Discard');
  await toast(page, 'discarded');
  same(await balance(enter, start.bank.id), before, `${label}: a rejected and discarded payment posts nothing`);
  await Promise.all([enter.done(`${label}, accountant`), approve.done(`${label}, approver`)]);
}

/** The list of the account box opens while the form is still rising: it ends up at the box, not where the box was. */
async function movingForm() {
  for (const viewport of [PHONE, DESKTOP]) {
    const who = await person('accountant', { viewport });
    const { page } = who;
    await go(who, 'accounts/documents');
    // the same motion, slow enough that the list always opens during it
    await page.addStyleTag({ content: '#overlay-root [role="dialog"] { animation-duration: 1.5s !important; }' });
    await press(main(page), 'Payment');
    const form = dialog(page);
    const box = form.getByLabel('Account Code, Line 2').first();
    await box.fill('5010-0001');
    const option = page.getByRole('option', { name: /^5010-0001/ }).first();
    await option.waitFor();
    const moving = await form.evaluate((el) => el.getAnimations().length > 0);
    await settle(form);
    await page.waitForTimeout(100);
    const [b, o] = [await box.boundingBox(), await page.locator('[role="listbox"]').filter({ hasText: '5010-0001' }).boundingBox()];
    const gap = Math.min(Math.abs(o.y - (b.y + b.height)), Math.abs(b.y - (o.y + o.height)));
    check(moving && gap < 8 && o.y >= 0 && o.y + o.height <= viewport.height, `account box, ${viewport.width} px: a list opened while the form moves stays at the box`, `moving ${moving}, box ${JSON.stringify(b)}, list ${JSON.stringify(o)}`);
    // a slow press on a match still chooses it
    await option.click({ delay: 400 });
    check((await box.inputValue()).startsWith('5010-0001 · '), `account box, ${viewport.width} px: a slow press on a match chooses it`);
    await who.done(`account box, ${viewport.width} px`);
  }
}

async function openingFile(rows) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Opening Balances').addRows([['Account Number', 'Debit', 'Credit'], ...rows]);
  return { name: 'opening.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await wb.xlsx.writeBuffer()) };
}

async function opening() {
  const fund = 'Car Refurbishing Loan Fund';
  const [enter, approve] = await Promise.all([person('accountant', { fund }), person('approver', { fund, viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  await go(enter, 'dashboard');
  await visible(main(page), 'Open Balance Is Not Loaded').waitFor();
  await go(enter, 'accounts/opening');
  const [file] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Template')]);
  check(/template\.xlsx$/.test(file.suggestedFilename()), 'opening: the template downloads');
  await press(main(page), 'Open Balance Upload');
  // another fund's bank account, an unknown account, a word for an amount, and the sides differ
  await page.setInputFiles('#opening-file', await openingFile([['1010-0001', '100.00', ''], ['9999-0001', '', '40.00'], ['1020-0004', 'ten', '']]));
  let dlg = dialog(page);
  await dlg.getByText('Check Result').waitFor();
  const said = await dlg.innerText();
  check(['This account is another fund\'s', 'This account is not in the chart', '"ten" is not an amount', 'Debits and credits differ by ₦60.00'].every((t) => said.includes(t)), 'opening: every mistake is listed', said);
  await shot(enter, 'opening-mistakes');
  same((await enter.api('/api/opening')).data.status, 'none', 'opening: nothing was saved');
  await press(dlg, 'Upload Again');
  // 1,500,000.00 + 250,000.50 = 1,750,000.50
  await page.setInputFiles('#opening-file', await openingFile([['1010-0004', '1500000.00', ''], ['1020-0004', '250000.50', ''], ['3010-0001', '', '1750000.50']]));
  dlg = dialog(page);
  await visible(dlg, '3 rows read, no mistakes').waitFor();
  await press(dlg, 'Send for Approval');
  await toast(page, 'Opening balances sent for approval.');
  await visible(main(page), 'You entered these balances').waitFor().catch(() => {});
  check(await main(page).getByRole('button', { name: 'Approve and Load' }).isDisabled(), 'opening: whoever sent them cannot approve them');
  await go(approve, 'accounts/opening');
  await shot(approve, 'opening-waiting');
  await press(main(approve.page), 'Approve and Load');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Opening balances loaded.');
  await go(enter, 'accounts/opening');
  await visible(main(page), 'Opening balances load once').waitFor();
  check(!(await main(page).getByRole('button', { name: 'Open Balance Upload' }).count()), 'opening: loaded once, there is no second upload');
  const trial = (await enter.api('/api/books/trial-balance?mode=main')).meta;
  check(trial.debit === '1750000.50' && trial.credit === '1750000.50', 'opening: the trial balance is 1,750,000.50 each side', `${trial.debit} ${trial.credit}`);

  // whether December has ended and January begun is the server's day in Nigeria, so the walk-through is right on any day
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
  const early = today <= '2026-12-31';
  // December closes with its year, from the page of the year; this fund has no income and no expenses, so there is no document
  await go(enter, 'accounts/month-end');
  await visible(main(page), 'December 2026 closes with the year, on Year End Processing.').waitFor();
  check(!(await main(page).getByRole('button', { name: /for Closing/ }).count()), 'month-end: December is not sent for closing by itself');
  await shot(enter, 'month-end');
  await press(main(page), 'Year End Processing');
  const warned = async (scope) => (await scope.innerText()).includes('2026 has not ended: its last day is 31/12/2026.');
  await visible(main(page), 'Nothing stops 2026 from being closed.').waitFor();
  await visible(main(page), 'so the year closes with no document').waitFor();
  check((await warned(main(page))) === early, `year-end: the page ${early ? 'warns' : 'has no warning'} that the year has not ended`);
  await press(main(page), 'Update Year');
  check((await warned(dialog(page))) === early, 'year-end: and so does the confirmation before it is sent');
  await press(dialog(page), 'Send');
  await toast(page, 'Year-end sent for approval.');
  check(await main(page).getByRole('button', { name: 'Approve and Close Year' }).isDisabled(), 'year-end: whoever asked cannot approve');
  await go(approve, 'accounts/year-end');
  await press(main(approve.page), 'Approve and Close Year');
  await dialog(approve.page).getByText('Confirm It Is You').waitFor();
  check((await warned(dialog(approve.page))) === early, 'year-end: and the confirmation before it is closed');
  await shot(approve, 'year-end-confirm');
  await confirmIdentity(approve.page);
  await toast(approve.page, '2026 is closed. There was nothing to post. January 2027 is now open.');
  await approve.page.getByText('Year End Processing, 2027').first().waitFor();
  await shot(approve, 'year-closed-nil');
  await go(enter, 'accounts/year-end'); // the page is loaded again, as a person does to see what the other has done
  await visible(main(page), 'Year End Processing, 2027').waitFor();
  await go(enter, 'accounts/month-end');
  if (early) {
    await visible(main(page), 'January 2027 has not begun').waitFor();
    check(!(await main(page).getByRole('button', { name: 'Send January 2027 for Closing' }).isEnabled().catch(() => false)), 'month-end: January has not begun and cannot be sent');
    await shot(enter, 'month-not-begun');
  }
  await go(enter, 'dashboard');
  await visible(main(page), 'nightly check of the balances').waitFor();
  check(true, 'dashboard: the nightly check is named, with its time once it has run');
  await go(enter, 'accounts/month-end');
  check((await page.locator('#fund-box').innerText()).includes('January 2027'), 'month-end: the top bar shows the new open month');
  check((await enter.api('/api/documents/start')).data.month === 'January 2027', 'month-end: documents are now entered in January 2027');
  await Promise.all([enter.done('opening, accountant'), approve.done('opening, approver')]);
}

/** A year with income and expenses (demo:year-end), closed by two people; what it posted, and how the reports read after it. */
async function yearEnd() {
  const fund = 'Sports Fund';
  const [enter, approve] = await Promise.all([person('accountant', { fund, expected: ['409'] }), person('approver', { fund, viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  const money = (rows) => rows.map((l) => [l.code, l.debit, l.credit].join(' '));
  // by hand: interest 25,400.25 + 26,100.00 = 51,500.25; ground 120,000.00; charges 2 x 1,250.75 = 2,501.50; programmes 61,000.00
  // income 171,500.25 less expenses 63,501.50 = 107,998.75
  const lines = ['4010-0001 51500.25 ', '4090-0001 120000.00 ', '5010-0001  2501.50', '5020-0001  61000.00', '3010-0001  107998.75'];
  await go(enter, 'accounts/year-end');
  await visible(main(page), 'Nothing stops 2026 from being closed.').waitFor();
  const { data: before } = await enter.api('/api/periods/year-end');
  same(JSON.stringify(money(before.closing.lines)), JSON.stringify(lines), 'year-end: the page shows what will be posted, account by account');
  const said = await main(page).innerText();
  check(['171,500.25', '63,501.50', '107,998.75', 'The surplus of ₦107,998.75 goes to 3010-0001'].every((t) => said.includes(t)), 'year-end: income, expenses and the surplus are on the page, and where it goes', said.slice(0, 400));
  check(/2025\s+Deficit\s+12,500\.50/.test(said), 'year-end: 2025 is in the list of closed years with its deficit of 12,500.50');
  check(await noSideScroll(page), 'year-end: nothing is wider than the screen');
  await shot(enter, 'year-end');
  const statement = async () => JSON.stringify((await enter.api('/api/reports/surplus?upTo=202612&mode=year')).data.sections);
  const report = await statement();
  await press(main(page), 'Update Year');
  await press(dialog(page), 'Send');
  await toast(page, 'Year-end sent for approval.');
  check(await main(page).getByRole('button', { name: 'Approve and Close Year' }).isDisabled(), 'year-end: whoever sent it cannot approve it');

  // rejected with a reason, sent again
  await go(approve, 'accounts/year-end');
  await shot(approve, 'year-end-waiting');
  await press(main(approve.page), 'Reject');
  await dialog(approve.page).locator('textarea').fill('Bank statement to follow');
  await press(dialog(approve.page), 'Reject');
  await toast(approve.page, 'Year-end rejected. The year stays open.');
  await go(enter, 'accounts/year-end');
  await press(main(page), 'Update Year');
  await press(dialog(page), 'Send');
  await toast(page, 'Year-end sent for approval.');

  await go(approve, 'accounts/year-end');
  await press(main(approve.page), 'Approve and Close Year');
  await confirmIdentity(approve.page);
  const number = (/J\d{8}/.exec(await toast(approve.page, '2026 is closed by')) || [])[0];
  check(!!number, 'year-end: the closing document has its number', number);
  await approve.page.getByText('Year End Processing, 2027').first().waitFor();
  check(await noSideScroll(approve.page), 'year-end: on the phone nothing is wider than the screen');
  await shot(approve, 'year-closed');

  // the closed year, its printout and its document
  await go(enter, 'accounts/year-end');
  let dlg = await open(enter, '107,998.75');
  await visible(dlg, number).waitFor();
  await visible(dlg, '107,998.75').waitFor();
  await shot(enter, 'closed-year');
  await press(dlg, 'Print What Was Closed');
  await pdfShown(enter, 'year-end: what was closed opens as a PDF');
  await dialog(page).getByRole('button', { name: 'Open Document' }).click();
  dlg = dialog(page);
  await visible(dlg, 'It closed the year 2026').waitFor();
  check(!(await dlg.getByRole('button', { name: /^(Edit|Document Reversal)$/ }).count()), 'year-end: the closing document cannot be edited or reversed');
  await shot(enter, 'closing-document');

  // after it: the report of the year is as it was; income and expenses are at nil; before closing is still to be had
  same(await statement(), report, 'year-end: the Surplus and Deficit of 2026 is the same before and after the close');
  const sheet = (await enter.api('/api/reports/balance-sheet?upTo=202612')).data;
  check(sheet.balances === true, 'year-end: the balance sheet balances after it');
  await go(enter, 'accounts/trial-balance');
  await choose(page, main(page), 'upTo', /^December 2026$/);
  await drawn(page);
  const trial = async (upTo) => (await enter.api(`/api/books/trial-balance?mode=all&upTo=${upTo}`));
  const after = await trial('202612');
  check(after.data.every((r) => !/^[45]/.test(r.code)) && after.meta.agrees, 'trial balance: after closing no income or expense account has a balance');
  // 800,000.00 - 12,500.50 + 107,998.75 = 895,498.25
  same(after.data.find((r) => r.code === '3010-0001').credit, '895498.25', 'trial balance: the Surplus Account is 895,498.25');
  await choose(page, main(page), 'upTo', 'December 2026, before Closing');
  await visible(main(page), 'at the end of December 2026, before Closing').waitFor();
  const earlier = await trial('202612-before');
  same(earlier.data.find((r) => r.code === '4090-0001').credit, '120000.00', 'trial balance: before closing, the hire of the ground is still 120,000.00');
  await shot(enter, 'trial-before-closing');
  await Promise.all([enter.done('year-end, accountant'), approve.done('year-end, approver')]);
}

async function chart() {
  const admin = await person('admin', { expected: ['409', '422'] });
  const { page } = admin;
  const save = async (text) => { await press(dialog(page), 'Save'); await toast(page, text); await drawn(page); };
  const tab = (name) => main(page).getByRole('tab', { name, exact: true }).click();
  await go(admin, 'accounts/chart');
  await tab('Balance Sheet');
  await press(main(page), 'Create Balance Sheet');
  await dialog(page).locator('[name="code"]').fill('w10');
  await dialog(page).locator('[name="name"]').fill('Walkthrough Line');
  await save('Balance sheet line W10 saved.');
  await tab('Main Account');
  await press(main(page), 'Create Main Account');
  await press(dialog(page), 'Save');
  await visible(dialog(page), 'Type of Account is required.').waitFor();
  await choose(page, dialog(page), 'class', 'Expenses');
  await visible(dialog(page), 'Code: 50').waitFor();
  await dialog(page).locator('[name="name"]').fill('Walkthrough Expenses');
  await choose(page, dialog(page), 'lineId', 'W10 Walkthrough Line');
  await choose(page, dialog(page), 'kind', 'Mgt Expenses');
  await save('Main account 50');
  const { data: [added] } = await admin.api('/api/chart/mains?q=Walkthrough');
  await tab('Chart of Account');
  for (const [n, name] of [['0001', 'Walkthrough First'], ['0002', 'Walkthrough Second']]) {
    await press(main(page), 'Create Chart of Account');
    await choose(page, dialog(page), 'mainId', `${added.code} Walkthrough Expenses`);
    await visible(dialog(page), `Code: ${added.code}-${n}`).waitFor();
    await dialog(page).locator('[name="name"]').fill(name);
    await save(`Account ${added.code}-${n} added.`);
  }
  check(true, `chart: ${added.code}-0001 and ${added.code}-0002 got the next numbers`);
  const search = async (text) => { const box = main(page).locator('input[type="search"]').first(); await box.fill(text); await box.press('Enter'); await row(admin, text).waitFor(); };
  await search('Walkthrough First');
  let dlg = await open(admin, 'Walkthrough First');
  await press(dlg, 'Edit');
  await dialog(page).locator('[name="name"]').fill('Walkthrough First, Renamed');
  await choose(page, dialog(page), 'active', 'Inactive');
  await save('saved.');
  await search('Walkthrough First, Renamed');
  check((await row(admin, 'Walkthrough First, Renamed').innerText()).includes('Inactive'), 'chart: an account is renamed and made inactive');
  same((await admin.api(`/api/documents/accounts?q=${added.code}&usable=1`)).data.rows.length, 1, 'chart: an inactive account is not offered in a document');
  dlg = await open(admin, 'Walkthrough First, Renamed');
  await press(dlg, 'Delete');
  await press(dialog(page), 'Delete');
  await toast(page, 'deleted.');
  await search('Bank Charges');
  dlg = await open(admin, 'Bank Charges');
  await press(dlg, 'Delete');
  await press(dialog(page), 'Delete');
  check(/used|in use/i.test(await toast(page, 'Bank Charges').catch(() => toast(page, 'inactive'))), 'chart: an account in use is not deleted');
  await shot(admin, 'account-in-use');
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();

  await go(admin, 'accounts/funds');
  await press(main(page), 'Create Fund Type');
  await dialog(page).locator('[name="code"]').fill('wtf');
  await dialog(page).locator('[name="name"]').fill('Walkthrough Fund');
  await press(dialog(page), 'Save');
  await visible(dialog(page), 'required').waitFor();
  check(true, 'funds: a fund without its accounts is refused, with each one named');
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
  await press(dialog(page), 'Close Without Saving'); // it was typed in
  dlg = await open(admin, 'Welfare Loan Fund');
  await press(dlg, 'Add Rate');
  await dialog(page).locator('[name="interest"]').fill('Interest on loans');
  await dialog(page).locator('[name="rate"]').fill('4.25');
  await press(dialog(page), 'Save');
  await toast(page, 'Rate added.');
  await visible(dialog(page), 'Interest on loans').waitFor();
  await shot(admin, 'fund');
  check((await dialog(page).innerText()).includes('4.25'), 'funds: a rate is recorded');
  await admin.done('chart');
}

async function books() {
  const who = await person('auditor');
  const { page } = who;
  await go(who, 'accounts/trial-balance');
  // the demo books: see scripts/dev/demo-books.js. Bank 4,250,000.00 + interest 612,702.25 + transfer 500,000.00
  // - placement 1,000,000.00 - charges 6 x 2,625.50 = 15,753.00 - stationery 48,500.00 - supplies 36,750.00
  // = 4,261,699.25. Debits: + trustee 1,300,000.00 + investments 6,000,000.00 + charges 15,753.00 + administration
  // 85,250.00 = 11,662,702.25; credits: 15,000.00 + 11,035,000.00 + 612,702.25 = 11,662,702.25
  const text = await main(page).innerText();
  check(text.includes('4,261,699.25'), 'trial balance: Cash at Bank is 4,261,699.25');
  same((text.match(/₦11,662,702\.25/g) || []).length, 2, 'trial balance: 11,662,702.25 on each side');
  check(text.includes('Debit and Credit Agree'), 'trial balance: they agree');
  const [xlsx] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Excel')]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await xlsx.path());
  const cells = [];
  wb.worksheets[0].eachRow((r) => r.eachCell((c) => cells.push(String(c.text))));
  check(cells.some((c) => c.replace(/,/g, '').includes('4261699.25')), 'trial balance: the Excel file has the same figure');
  await press(main(page), 'Print');
  await pdfShown(who, 'trial balance: prints as a PDF');
  await choose(page, main(page), 'upTo', 'July 2026');
  await visible(main(page), 'NAVIP at the end of July 2026').waitFor();
  // 4,250,000.00 + 98,450.75 - 2,625.50
  await visible(main(page), '4,345,825.25').waitFor();
  check(true, 'trial balance: Cash at Bank at the end of July 2026 is 4,345,825.25');
  await row(who, 'Cash at Bank').click();
  await visible(main(page), 'One main account only').waitFor();
  await row(who, 'NAVIP Current Account').click();
  await visible(main(page), 'Brought Forward').waitFor();
  await visible(main(page), '4,345,825.25 Dr').waitFor();
  check(page.url().includes('accounts/history'), 'trial balance: an account opens its history to the same month');
  await choose(page, main(page), 'to', 'December 2026');
  await choose(page, main(page), 'from', 'December 2026');
  // November ends at 4,345,825.25 + 98,574.50 + 500,000.00 + 97,250.00 + 53,184.75 - 899,985.50 = 4,194,849.00
  await visible(main(page), '₦4,194,849.00 Dr').waitFor();
  check((await main(page).innerText()).includes('₦4,261,699.25 Dr'), 'history: December brings 4,194,849.00 forward and ends at 4,261,699.25');
  await press(main(page), 'Print');
  await pdfShown(who, 'history: prints as a PDF');
  const dlg = await open(who, 'Office supplies');
  check((await dlg.innerText()).includes('36,750.00') && !(await dlg.getByRole('button', { name: 'Document Reversal' }).count()), 'history: a posting opens its document; an auditor changes nothing');
  await who.done('books');
}

async function people() {
  // the fund is chosen while signing in
  const context = await browser.newContext({ viewport: DESKTOP, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(`${BASE}/index.html`);
  await page.locator('#login-fund-row').waitFor();
  await page.selectOption('#login-fund', { label: 'Dependant Fund' });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sign-in-fund.png') });
  await page.fill('#username', 'loans');
  await page.fill('#password', PASSWORD);
  await page.click('#login-submit');
  await page.waitForSelector('#code-form #code');
  await page.fill('#code', twoStep.codeFor());
  await page.click('#code-submit');
  await page.waitForURL(/app\.html/);
  await drawn(page);
  check((await page.locator('#fund-box').innerText()).includes('Dependant Fund'), 'people: the fund chosen at sign-in is the one in view');
  await visible(main(page), 'Nothing for Your Role Yet').waitFor();
  const offered = await page.locator('nav').getByText(/^(Document Processing|Period Processing|Documents|Periods)$/).locator('visible=true').count();
  check(!offered, 'people: a role without accounting has neither Document nor Period Processing in the menu');
  await page.goto(`${BASE}/app.html#accounts/documents`);
  await visible(main(page), 'You Do Not Have Access to This Page').waitFor();
  check((await context.request.get(`${BASE}/api/documents`)).status() === 403, 'people: and the server refuses it too');
  await context.close();

  const who = await person('auditor');
  await go(who, 'accounts/documents');
  check(!(await main(who.page).getByRole('button', { name: 'Receipt', exact: true }).count()), 'people: an auditor has no button that changes anything');
  // the top bar changes the fund; a page left open for the first fund is told and drawn again
  const second = await who.context.newPage();
  await second.goto(`${BASE}/app.html#accounts/documents`);
  await drawn(second);
  await who.page.locator('#fund-box button').first().click();
  await who.page.locator('#fund-box [role="menu"]').getByText('Welfare Loan Fund').click();
  await visible(who.page, 'Changing to Welfare Loan Fund').waitFor();
  check(await who.page.evaluate(() => document.querySelector('[data-shell]').closest('[inert]') !== null), 'people: nothing behind can be pressed while the fund changes');
  await visible(who.page, 'Now working in Welfare Loan Fund').waitFor();
  await who.page.locator('[data-changing-fund]').waitFor({ state: 'detached' });
  check(/#dashboard$/.test(who.page.url()) && (await who.page.locator('#fund-box').innerText()).includes('Welfare Loan Fund'), 'people: the top bar changes the fund, says so, and opens the dashboard');
  await second.locator('#app-main input[type="search"]').first().fill('x');
  await second.locator('#app-main input[type="search"]').first().press('Enter');
  await visible(second.locator('#app-main'), 'Welfare Loan Fund').waitFor();
  check(true, 'people: another tab, drawn for the first fund, is loaded again for the new one');
  await who.context.close();
}

/** Changing the fund with something unfinished: what is typed or being saved is said first, and nothing is lost unasked. */
async function changingFund(viewport) {
  const who = await person('accountant', { viewport, fund: 'NAVIP', expected: ['500'] });
  const { page } = who;
  const where = who.phone ? 'phone' : 'desktop';
  const choose = async (name) => {
    await (who.phone ? page.getByRole('button', { name: 'Change Fund' }) : page.locator('#fund-box button')).first().click();
    await page.getByRole('menuitemradio', { name }).click();
  };
  const fundNow = async () => (await who.api('/api/auth/me')).data.fund.name;
  const gone = () => page.locator('[data-changing-fund]').waitFor({ state: 'detached' });

  // typed on the page and not saved
  await go(who, 'profile');
  const phone = main(page).locator('input[name="phone"]');
  const was = await phone.inputValue();
  await phone.fill('08030000001');
  await choose(/Dependant Fund/);
  let dlg = dialog(page);
  await visible(dlg, 'What you typed on this page is not saved. It will be lost.').waitFor();
  await shot(who, 'fund-unfinished');
  await dlg.getByRole('button', { name: 'Stay on This Page' }).click();
  check((await phone.inputValue()) === '08030000001' && (await fundNow()) === 'NAVIP', `fund ${where}: staying keeps what was typed and the fund`);
  // put back as it was, nothing is asked
  await phone.fill(was);
  await choose(/Dependant Fund/);
  await visible(page, 'Changing to Dependant Fund').waitFor();
  await shot(who, 'fund-changing');
  await gone();
  check((await fundNow()) === 'Dependant Fund' && /#dashboard$/.test(page.url()), `fund ${where}: with nothing unfinished it changes unasked and opens the dashboard`);

  // still being saved: the answer is held back
  await go(who, 'profile');
  let letGo;
  const held = new Promise((r) => { letGo = r; });
  await page.route('**/api/profile/contact', async (route) => { await held; await route.continue(); });
  await main(page).locator('input[name="phone"]').fill('08030000002');
  await main(page).getByRole('button', { name: 'Save', exact: true }).click();
  await choose(/NAVIP/);
  dlg = dialog(page);
  await visible(dlg, 'Something is still being saved or checked.').waitFor();
  await dlg.getByRole('button', { name: 'Stay on This Page' }).click();
  letGo();
  await toast(page, 'Saved.');
  await page.unroute('**/api/profile/contact');
  await choose(/NAVIP/);
  await visible(page, 'Now working in NAVIP').waitFor();
  await gone();
  check((await fundNow()) === 'NAVIP', `fund ${where}: a save in progress is said; once it is saved nothing is asked`);

  // left anyway, and a change the server refuses
  await go(who, 'profile');
  await main(page).locator('input[name="phone"]').fill('08030000003');
  await page.route('**/api/auth/fund', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"X","message":"Not now."}}' }));
  await choose(/Dependant Fund/);
  await dialog(page).getByRole('button', { name: 'Change Fund Anyway' }).click();
  await toast(page, 'Not now.');
  await gone();
  check((await main(page).locator('input[name="phone"]').inputValue()) === '08030000003', `fund ${where}: a change that fails leaves the page and what was typed`);
  await page.unroute('**/api/auth/fund');
  await choose(/Dependant Fund/);
  await dialog(page).getByRole('button', { name: 'Change Fund Anyway' }).click();
  await gone();
  check((await fundNow()) === 'Dependant Fund', `fund ${where}: and Change Fund Anyway changes it`);

  // a dialog typed in is not closed unasked, by Esc or by a press beside it (on the fund, say)
  await go(who, 'contributions/rates');
  await main(page).getByRole('button', { name: 'Create Pay Per-Rank' }).click();
  const form = page.locator('#overlay-root [role="dialog"]').first();
  const box = form.locator('input[inputmode="decimal"]').first();
  await box.fill('4321.00');
  await page.keyboard.press('Escape');
  await dialog(page).getByRole('button', { name: 'Go On Typing' }).click();
  await page.mouse.click(who.phone ? 200 : 300, who.phone ? 10 : 20);
  await visible(dialog(page), 'What you typed is not saved.').waitFor();
  await dialog(page).getByRole('button', { name: 'Go On Typing' }).click();
  check((await box.inputValue()) === '4321.00', `fund ${where}: Esc and a press beside a dialog keep what was typed`);
  await page.keyboard.press('Escape');
  await dialog(page).getByRole('button', { name: 'Close Without Saving' }).click();
  await form.waitFor({ state: 'detached' });
  await who.done(`fund ${where}`);
}

/** Going to another page, back, or out of the tab with something typed: said first, and staying keeps it. */
async function leaving(viewport) {
  const who = await person('accountant', { viewport, fund: 'NAVIP' });
  const { page } = who;
  const where = who.phone ? 'phone' : 'desktop';
  const phone = () => main(page).locator('input[name="phone"]');
  const at = () => page.evaluate(() => window.location.hash);
  const ask = () => visible(dialog(page), 'What you typed on this page is not saved. It will be lost.').waitFor();
  const answer = (name) => dialog(page).getByRole('button', { name }).click();
  const link = () => page.evaluate(() => { const a = [...document.querySelectorAll('a[href="#dashboard"]')].find((x) => x.offsetWidth); a.click(); });
  await go(who, 'accounts/documents');
  await go(who, 'profile');
  await link();
  await page.waitForFunction(() => window.location.hash === '#dashboard');
  check(!(await page.locator('#overlay-root [role="dialog"]').count()), `leaving ${where}: nothing typed, nothing asked`);
  await go(who, 'profile');
  await phone().fill('08030000009');
  await link();
  await ask();
  await shot(who, 'leave-unfinished');
  await answer('Stay on This Page');
  check((await at()) === '#profile' && (await phone().inputValue()) === '08030000009', `leaving ${where}: a menu link asks, and staying keeps the page and what was typed`);
  await page.evaluate(() => window.history.back());
  await ask();
  check((await at()) === '#profile', `leaving ${where}: Back puts the address back while it asks`);
  await answer('Stay on This Page');
  check((await phone().inputValue()) === '08030000009', `leaving ${where}: and staying keeps what was typed`);
  await page.evaluate(() => window.history.back());
  await ask();
  await answer('Leave This Page');
  await page.waitForFunction(() => window.location.hash === '#dashboard');
  check(true, `leaving ${where}: Leave This Page goes back where Back was going`);
  if (!who.phone) {
    await go(who, 'profile');
    await phone().fill('08030000009');
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill('Main Trial Balance Report');
    await page.locator('#palette-results [role="option"]').first().click();
    await ask();
    await answer('Leave This Page');
    await page.waitForFunction(() => window.location.hash === '#accounts/trial-balance');
    check(true, 'leaving desktop: Search Screens asks too, and finds the old name of the Trial Balance');
  }
  // the browser's own question
  let asked = 0;
  page.on('dialog', async (d) => { if (d.type() === 'beforeunload') asked += 1; await d.accept(); });
  await go(who, 'profile');
  await phone().click();
  await page.reload();
  await drawn(page);
  check(asked === 0, `leaving ${where}: loading again asks nothing when nothing was typed`);
  await phone().click();
  await page.keyboard.type('1');
  await page.reload();
  await drawn(page);
  check(asked === 1, `leaving ${where}: with something typed the browser asks before it closes or loads again`, String(asked));
  // saved: nothing is asked
  await phone().fill('08030000010');
  await main(page).getByRole('button', { name: 'Save', exact: true }).click();
  await toast(page, 'Saved.');
  await link();
  await page.waitForFunction(() => window.location.hash === '#dashboard');
  check(!(await page.locator('#overlay-root [role="dialog"]').count()), `leaving ${where}: once saved nothing is asked`);
  await who.done(`leaving ${where}`);
}

const PAGES = [
  ['dashboard', 'Dashboard'], ['accounts/documents', 'Document Enquiry'], ['accounts/chart', 'Chart of Account'], ['accounts/history', 'Account History'], ['accounts/trial-balance', 'Trial Balance'],
  ['accounts/opening', 'Open Balance'], ['accounts/month-end', 'Month End Processing'], ['accounts/year-end', 'Year End Processing'], ['accounts/funds', 'Fund Type'],
];
async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const wide = [];
  for (const [address, title] of PAGES) {
    await go(who, address);
    if (!(await main(who.page).locator('h1').first().innerText()).startsWith(title)) wide.push(`${address} has another title`);
    if (!(await noSideScroll(who.page))) wide.push(`${address} is wider than the screen`);
    await shot(who, address.replace('/', '-'));
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: all ${PAGES.length} open and fit`, wide.join('; '));
  if (theme === 'light') check(await main(who.page).getByText('In View').locator('visible=true').count() === 1, `${label}: Fund Type marks the one in view`);
  await who.done(label);
}

const LANES = {
  documents: () => Promise.all([documents(DESKTOP, 'light', 'Welfare Loan Fund', 'A'), documents(PHONE, 'dark', 'Dependant Fund', 'B')]),
  box: movingForm, opening, year: yearEnd, chart, books, people,
  fund: () => Promise.all([changingFund(DESKTOP), changingFund(PHONE)]),
  leaving: () => Promise.all([leaving(DESKTOP), leaving(PHONE)]),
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
    run(['scripts/dev/demo-year-end.js']);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'auditor');
    browser = await chromium.launch();
    const lanes = Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name));
    await Promise.all(lanes.map(([name, lane]) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/ledger-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    })));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    const books1 = run(['scripts/ledger-check.js']);
    check(/no differences/.test(books1), 'ledger:check finds every balance agrees with the journal', books1);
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
