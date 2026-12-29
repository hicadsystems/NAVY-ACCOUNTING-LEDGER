#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the Investment Register, as the people who use it. Uses the Playwright installed on the machine (not a
 * project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/investments-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_investments), fills it (demo:books,
 * demo:investments), starts its own server on INVESTMENTS_PORT (3045), and drops all of it at the end. ONLY=money,shares
 * runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a run over 5 minutes.
 *
 * Lanes, side by side, each on investments of its own:
 *   money      a deposit placed: refused fields, simple interest beside, rejected, placed again, approved; interest; part
 *              taken back; that entry reversed by two people; its documents
 *   rolled     the roll-over that waits: approved on a phone; the new deposit with the interest in it; the old one closed
 *   shares     a company made, its shares bought, a dividend; the Stock List and the Dashboard
 *   accounts   a fund with no accounts: nothing is placed; chosen, rejected, chosen again, approved; then a deposit
 *   lists      what the tabs and filters show is what prints, on paper and in Excel; all funds; the address keeps it
 *   people     who sees what; every address refused to others; Search Screens finds the old names
 *   pages      the pages, the record and every form at 1440 and 390 px, light and dark
 * and last, by itself, wrong: a register that does not agree with the ledger says so, by name and by how much.
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_investments`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
const mysql = require('mysql2/promise');
const ExcelJS = require('exceljs');
const { chromium } = require('playwright');

const PORT = process.env.INVESTMENTS_PORT || '3045';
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

const API = '/api/investments';
const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
const idOf = async (who, voucher) => (await who.api(`${API}?tab=all&q=${voucher}`)).data.find((r) => r.voucher === voucher).id;
const one = async (who, id) => (await who.api(`${API}/${id}`)).data;
const record = (who) => main(who.page).locator('[data-investment]');
/** Opens an investment, and waits until its page is the one asked for. */
async function openIt(who, id, title) {
  await go(who, `investments/${id}`);
  await main(who.page).getByRole('heading', { level: 1, name: title }).waitFor();
}
async function form(who, name) {
  await press(main(who.page), name);
  const dlg = dialog(who.page);
  await dlg.waitFor();
  await settle(dlg);
  return dlg;
}
const fill = async (dlg, values) => { for (const [name, value] of Object.entries(values)) await dlg.locator(`input[name="${name}"]`).fill(value); };
async function send(who, dlg) {
  await press(dlg, 'Send for Approval');
  await toast(who.page, 'Sent for approval.');
}
const posted = async (who, name = 'Approve and Post') => confirmed(who, name, /Approved/);
const eventOf = (who, kind, status) => record(who).locator(`[data-event="${kind}"][data-status="${status}"]`);
async function excel(who, address) {
  const r = await who.context.request.get(`${BASE}${API}${address}`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await r.body());
  return wb.worksheets[0].getSheetValues().filter(Boolean).map((row_) => row_.slice(1).map((c) => c ?? ''));
}

async function money() {
  const [enter, approve] = await Promise.all([person('accountant', { expected: ['422'] }), person('approver', { theme: 'dark' })]);
  const { page } = enter;
  await go(enter, 'investments');
  let dlg = await form(enter, 'Money Market');
  await press(dlg, 'Send for Approval');
  await dlg.locator('[data-field-error]:visible').first().waitFor();
  same(await dlg.locator('[data-field-error]:visible').count(), 5, 'money: an empty form names bank, voucher, amount, due date and rate');
  const typed = { date: '10/12/2026', voucher: 'WT-MM-1', amount: '365,000.00', due: '20/03/2027', rate: '10', remark: 'Walk-through' };
  await fill(dlg, typed);
  await choose(page, dlg, 'bankId', 'Harbour Trust Bank');
  await dlg.locator('[data-compare]', { hasText: 'for 100 days of a 365-day year is ₦10,000.00' }).waitFor();
  check(true, 'money: 365,000.00 at 10% for 100 days is 10,000.00, beside and for comparison');
  await shot(enter, 'form-money');
  await send(enter, dlg);
  await page.waitForURL(/#investments\/\d+/);
  await record(enter).waitFor();
  check(!(await record(enter).getByRole('button', { name: 'Reject' }).count()) && await record(enter).getByRole('button', { name: 'Approve and Post' }).count() === 0, 'money: whoever entered it is offered neither answer');
  const first = await idOf(enter, 'WT-MM-1');

  // rejected with a reason, and entered again under the same voucher
  await openIt(approve, first, /WT-MM-1/);
  await because(approve, 'Reject', 'The paper says 366,000', 'Rejected.');
  await openIt(enter, first, /WT-MM-1/);
  await visible(main(page), 'The paper says 366,000').waitFor();
  await go(enter, 'investments');
  dlg = await form(enter, 'Money Market');
  await fill(dlg, { ...typed, amount: '366000.55' });
  await choose(page, dlg, 'bankId', 'Harbour Trust Bank');
  await send(enter, dlg);
  await page.waitForURL((u) => /#investments\/\d+/.test(u.href) && !u.href.endsWith(`/${first}`));
  await main(page).getByRole('heading', { level: 1, name: /WT-MM-1/ }).waitFor();
  const id = /#investments\/(\d+)/.exec(page.url())[1];

  // the second person sees the lines, then posts
  await openIt(approve, id, /WT-MM-1/);
  const lines = await record(approve).locator('[data-posts] tbody tr').allInnerTexts();
  check(lines.length === 2 && lines.every((l) => l.includes('366,000.55')) && /1210-0001/.test(lines[0]) && /1010-0001/.test(lines[1]), 'money: the approver sees both lines before posting', lines.join(' | '));
  await shot(approve, 'waiting');
  const said = await posted(approve);
  check(/IV2026\d{4}/.test(said), 'money: approved and posted under a number of its own', said);
  await eventOf(approve, 'placing', 'posted').waitFor();

  // interest, then a part taken back, and that part reversed
  await openIt(enter, id, /WT-MM-1/);
  dlg = await form(enter, 'Interest Received');
  await fill(dlg, { date: '20/12/2026', reference: 'WT-ADV-1', interest: '1002.75' });
  await shot(enter, 'form-interest');
  await send(enter, dlg);
  await openIt(approve, id, /WT-MM-1/);
  await posted(approve);
  await openIt(enter, id, /WT-MM-1/);
  dlg = await form(enter, 'Take Back');
  await fill(dlg, { date: '22/12/2026', reference: 'WT-ADV-2', amount: '66,000.55', interest: '100.05' });
  await send(enter, dlg);
  await openIt(approve, id, /WT-MM-1/);
  await posted(approve);
  let now = await one(approve, id);
  same([now.status, now.principal, now.interest].join(), 'running,300000.00,1102.80', 'money: 66,000.55 taken back leaves 300,000.00 running; the interests are 1,102.80');
  await openIt(enter, id, /WT-MM-1/);
  await because(enter, 'Reverse the Last Entry', 'The bank’s advice was for another deposit', 'The reversal was sent for approval.', 'Ask for the Reversal');
  await record(enter).locator('[data-waits="reversal"]').waitFor();
  check(!(await record(enter).getByRole('button', { name: 'Approve the Reversal' }).count()), 'money: whoever asked is not offered the approval of the reversal');
  await openIt(approve, id, /WT-MM-1/);
  await shot(approve, 'reversal');
  await posted(approve, 'Approve the Reversal');
  await eventOf(approve, 'taken-back', 'reversed').waitFor();
  now = await one(approve, id);
  same([now.principal, now.interest].join(), '366000.55,1002.75', 'money: reversed whole: 366,000.55 stands again and 1,002.75 came');

  // its document says where it is from, and cannot be reversed by itself
  await eventOf(approve, 'interest', 'posted').getByRole('button', { name: /^IV/ }).click();
  const doc = dialog(approve.page);
  await visible(doc, 'Posted from the Investment Register').waitFor();
  check(!(await doc.getByRole('button', { name: 'Document Reversal' }).count()), 'money: its document is reversed from the register alone');
  await Promise.all([enter.done('money, accountant'), approve.done('money, approver')]);
}

async function rolled() {
  const [approve, enter] = await Promise.all([person('approver', { viewport: PHONE }), person('accountant', { viewport: PHONE, theme: 'dark' })]);
  await go(enter, 'investments?tab=waiting');
  await row(enter, 'MM-2606').click();
  await visible(main(enter.page), 'You entered this, so another person must approve it.').waitFor();
  await go(approve, 'investments');
  await main(approve.page).locator('[data-waiting] button', { hasText: 'MM-2606' }).click();
  await main(approve.page).getByRole('heading', { level: 1, name: /MM-2606/ }).waitFor();
  await shot(approve, 'roll-over-waiting');
  await posted(approve);
  await eventOf(approve, 'rolled-over', 'posted').waitFor();
  const old = await one(approve, await idOf(approve, 'MM-2606'));
  same([old.status, old.principal, old.matured].join(), 'rolled-over,0.00,3159041.10', 'rolled: the old deposit is closed with 3,159,041.10');
  await record(approve).getByRole('link', { name: 'MM-2606-R' }).click();
  await main(approve.page).getByRole('heading', { level: 1, name: /MM-2606-R/ }).waitFor();
  const next = await one(approve, old.events.find((e) => e.newDeposit).newDeposit.id);
  same([next.principal, next.due, next.rate, next.origin].join(), '3159041.10,2027-06-10,12.00,rolled', 'rolled: the interest is in the new deposit, with the new date and rate');
  await record(approve).getByRole('link', { name: 'MM-2606', exact: true }).waitFor();
  await Promise.all([approve.done('rolled, approver'), enter.done('rolled, accountant')]);
}

async function shares() {
  const [enter, approve] = await Promise.all([person('accountant', { theme: 'dark', expected: ['409', '422'] }), person('approver')]);
  const { page } = enter;
  await go(enter, 'investments/shares');
  let dlg = await form(enter, 'Create Stock');
  await fill(dlg, { code: 'wtsea', name: 'Walk-through Shipping Plc' });
  await press(dlg, 'Save');
  await toast(page, 'Stock saved.');
  await row(enter, 'WTSEA').waitFor();
  await go(enter, 'investments');
  dlg = await form(enter, 'Capital Market');
  await fill(dlg, { date: '15/12/2026', voucher: 'WT-SH-1', amount: '125000.50', units: '1,250' });
  await choose(page, dlg, 'stockId', 'Walk-through Shipping Plc');
  await shot(enter, 'form-shares');
  await send(enter, dlg);
  await page.waitForURL(/#investments\/\d+/);
  const id = await idOf(enter, 'WT-SH-1');
  await openIt(approve, id, /WT-SH-1/);
  await posted(approve);
  await openIt(enter, id, /WT-SH-1/);
  dlg = await form(enter, 'Dividend Received');
  await fill(dlg, { date: '21/12/2026', reference: 'WT-DIV-1', interest: '2,500.25' });
  await send(enter, dlg);
  await go(approve, 'dashboard');
  await main(approve.page).getByText('Dividend WT-SH-1').first().or(main(approve.page).getByText('WT-SH-1').first()).click();
  await main(approve.page).getByRole('heading', { level: 1, name: /WT-SH-1/ }).waitFor();
  await posted(approve);
  const i = await one(approve, id);
  same([i.units, i.principal, i.interest, i.due].join(), '1250,125000.50,2500.25,', 'shares: 1,250 units at a cost of 125,000.50, and a dividend of 2,500.25');
  await go(enter, 'investments/shares');
  const held = await row(enter, 'WTSEA').innerText();
  check(held.includes('1,250') && held.includes('125,000.50'), 'shares: the Stock List has the units and the cost', held.replace(/\s+/g, ' '));
  await press(main(page), 'Print List');
  await pdfShown(enter, 'shares: the Stock List on paper');
  // inactive: it is not offered any more, and what is held stays
  await row(enter, 'WTSEA').click();
  dlg = dialog(page);
  await settle(dlg);
  await choose(page, dlg, 'active', 'Inactive');
  await press(dlg, 'Save');
  await toast(page, 'Stock saved.');
  const start = (await enter.api(`${API}/start`)).data;
  check(!start.stocks.some((s) => s.name.startsWith('Walk-through')) && (await enter.api(`${API}/stocks`)).data.find((s) => s.code === 'WTSEA').units === 1250, 'shares: an inactive company is not offered, and what is held of it stays');
  await Promise.all([enter.done('shares, accountant'), approve.done('shares, approver')]);
}

async function accounts() {
  const fund = 'Welfare Loan Fund';
  const [enter, approve] = await Promise.all([person('accountant', { fund, expected: ['409', '422'] }), person('approver', { fund, viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  await go(enter, 'investments');
  await visible(main(page), 'are not set, so nothing can be placed.').waitFor();
  await press(main(page), 'Money Market');
  await toast(page, 'Set the accounts');
  const set = async () => {
    await press(main(page), 'Accounts');
    await press(dialog(page), 'Set the Accounts');
    const dlg = dialog(page);
    await settle(dlg);
    for (const [name, label] of [['deposit', '1210-0001'], ['share', '1210-0002'], ['interest', '4010-0001'], ['dividend', '4010-0002']]) await choose(page, dlg, name, label);
    await shot(enter, 'accounts-form');
    await send(enter, dlg);
  };
  await set();
  await press(main(page), 'Accounts');
  await visible(dialog(page), 'You entered these accounts, so another person must approve it.').waitFor();
  await press(dialog(page), 'Close');
  await go(approve, 'investments');
  await press(main(approve.page), 'Accounts');
  await press(dialog(approve.page), 'Reject');
  await dialog(approve.page).locator('textarea').fill('Ask the Director first');
  await press(dialog(approve.page), 'Reject');
  await toast(approve.page, 'Rejected.');
  await go(enter, 'investments');
  await press(main(page), 'Accounts');
  await visible(dialog(page), 'Ask the Director first').waitFor();
  await press(dialog(page), 'Close');
  await set();
  await go(approve, 'investments');
  await press(main(approve.page), 'Accounts');
  await press(dialog(approve.page), 'Approve');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Accounts approved.');
  await go(enter, 'investments');
  const dlg = await form(enter, 'Money Market');
  await fill(dlg, { date: '11/12/2026', voucher: 'WT-WLF-1', amount: '9,999,999.00', due: '11/06/2027', rate: '9.5' });
  await choose(page, dlg, 'bankId', 'Anchor Savings Bank');
  await press(dlg, 'Send for Approval');
  await dlg.locator('[data-field-error]:visible', { hasText: 'so this cannot be paid from it' }).waitFor();
  await fill(dlg, { amount: '100000' });
  await send(enter, dlg);
  await page.waitForURL(/#investments\/\d+/);
  const id = await idOf(enter, 'WT-WLF-1');
  await openIt(approve, id, /WT-WLF-1/);
  await posted(approve);
  same((await one(approve, id)).principal, '100000.00', 'accounts: once they are approved, the fund’s first deposit is placed; more than the bank holds is not');
  await Promise.all([enter.done('accounts, accountant'), approve.done('accounts, approver')]);
}

async function lists() {
  // the Dependant Fund: no other lane posts in it
  const who = await person('auditor', { fund: 'Dependant Fund' });
  const { page } = who;
  await go(who, 'investments');
  await row(who, 'MM-2605D').waitFor();
  same(await main(page).locator('tbody tr').count(), 2, 'lists: two deposits run in the Dependant Fund');
  await main(page).locator('[data-agrees]').waitFor();
  const tiles = (await main(page).locator('[data-overview]').innerText()).replace(/\s+/g, ' ');
  check(tiles.includes('₦2,000,000.00 2 deposits') && tiles.includes('1 ₦1,000,000.00') && tiles.includes('₦49,315.07'), 'lists: on deposit 2,000,000.00, one due within 30 days, and 49,315.07 came in 2026', tiles);
  await tab(who, 'Due Soon');
  await row(who, 'MM-2601D').waitFor();
  same(await main(page).locator('tbody tr').count(), 1, 'lists: one falls due within 30 days');
  await tab(who, 'Closed');
  await row(who, 'MM-2604D').waitFor();
  check((await row(who, 'MM-2604D').innerText()).includes('1,049,315.07'), 'lists: the closed one came back as 1,049,315.07');

  // what is filtered on the screen is what prints, and the address keeps it
  await tab(who, 'All');
  await main(page).locator('input[name="from"]').fill('01/04/2026');
  await main(page).locator('input[name="from"]').blur();
  await row(who, 'MM-2601D').waitFor({ state: 'detached' });
  const address = page.url().split('#')[1];
  same(address, 'investments?tab=all&from=2026-04-01', 'lists: the address keeps what is shown');
  const [download] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Excel')]);
  check(/^NAVY-LEDGER_DPF_investment-register_.*\.xlsx$/.test(download.suggestedFilename()), 'lists: Excel comes under its own name', download.suggestedFilename());
  const sheet = await excel(who, `/excel?${address.split('?')[1]}`);
  const shown = (await main(page).locator('tbody tr').allInnerTexts()).map((t) => /MM-\d+D/.exec(t)[0]).sort().join();
  same(sheet.flat().filter((c) => /^MM-\d+D$/.test(c)).sort().join(), shown, 'lists: Excel has the rows of the screen, and no other');
  check(sheet.some((r) => r[0] === 'Total' && r.includes(1000000) && r.includes(49315.07)), 'lists: with what stands and what came added up, as numbers', JSON.stringify(sheet[sheet.length - 1]));
  await press(main(page), 'Register');
  await pdfShown(who, 'lists: the register on paper');
  await row(who, 'MM-2604D').click();
  await main(page).getByRole('heading', { level: 1, name: /MM-2604D/ }).waitFor();
  await visible(main(page), '01/12/2026').waitFor();
  check(true, 'lists: a paper of October, posted on the first day of December, the open month');
  await page.goBack();
  await row(who, 'MM-2604D').waitFor();
  same(page.url().split('#')[1], address, 'lists: Back returns to the same list');

  // all funds together; one of another fund is opened in that fund
  await go(who, 'investments?tab=all&funds=all&q=MM-2512');
  await row(who, 'MM-2512').click();
  await main(page).getByRole('heading', { level: 1, name: /MM-2512/ }).waitFor();
  same((await who.api('/api/auth/me')).data.fund.name, 'NAVIP', 'lists: one of another fund is opened in its own fund');
  await who.done('lists');
}

async function people() {
  const auditor = await person('auditor');
  const { page } = auditor;
  await go(auditor, 'investments');
  await row(auditor, 'MM-1105').waitFor();
  same(await main(page).getByRole('button', { name: /^(Money Market|Capital Market)$/ }).count(), 0, 'people: whoever may only view cannot place');
  await openIt(auditor, await idOf(auditor, 'MM-1105'), /MM-1105/);
  same(await main(page).getByRole('button', { name: /Interest Received|Take Back|Roll Over|Reverse|Approve|Reject/ }).count(), 0, 'people: nor do anything to one');
  await go(auditor, 'dashboard');
  await main(page).locator('[data-due-soon] a', { hasText: 'MM-2512' }).waitFor();
  check(true, 'people: the Dashboard names what falls due');
  // the figure Waiting for Approval opens the one place that has all of it, and no list when there are two
  const DOCS = { name: 'Documents', href: 'accounts/documents?status=waiting', count: 1 };
  const REGISTER = { name: 'Investments', href: 'investments?tab=waiting', count: 2 };
  for (const [places, opens] of [[[DOCS, REGISTER], null], [[DOCS], '#accounts/documents?status=waiting'], [[REGISTER], '#investments?tab=waiting']]) {
    const answer = async (route) => { const r = await route.fetch(); const b = await r.json(); b.data.figures.waitingIn = places; await route.fulfill({ response: r, json: b }); };
    await page.route('**/api/dashboard', answer);
    await go(auditor, 'investments');
    await go(auditor, 'dashboard');
    same(await main(page).locator('a').filter({ hasText: 'Needs a second person' }).evaluateAll((all) => all.map((a) => a.getAttribute('href')).join()), opens || '', `people: with ${places.map((p) => p.name).join(' and ')} waiting, the figure opens ${opens || 'nothing, and the list under it has them'}`);
    await page.unroute('**/api/dashboard', answer);
  }
  await main(page).locator('a').filter({ hasText: 'Needs a second person' }).click();
  await main(page).getByRole('tab', { name: 'Waiting for Approval', selected: true }).waitFor();
  check(true, 'people: and the register opens on Waiting for Approval');
  await go(auditor, 'reports');
  await main(page).getByRole('link', { name: /Stock List/ }).first().waitFor();
  check(await main(page).getByRole('link', { name: /Investment Register/ }).count() > 0, 'people: both are in the list of Reports');
  for (const [typed, route] of [['Outstanding Investment', '#investments'], ['Stock List', '#investments/shares']]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = page.locator('#palette-results [role="option"]').filter({ hasText: typed }).first();
    await offered.waitFor();
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await page.waitForFunction((to) => window.location.hash.split('?')[0] === to && !document.querySelector('#app-main h1[data-before]'), route);
    await drawn(page);
  }
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search screens' }).fill('Create Investment Capital Market');
  await page.waitForTimeout(200);
  same(await page.locator('#palette-results [role="option"]').filter({ hasText: 'Investment Register: Capital Market' }).count(), 0, 'people: a job the auditor may not do is not offered');
  await page.keyboard.press('Escape');
  await auditor.done('people, auditor');

  const enter = await person('accountant');
  await enter.page.goto(`${BASE}/app.html#dashboard`);
  await drawn(enter.page);
  await enter.page.keyboard.press('Control+k');
  await enter.page.getByRole('combobox', { name: 'Search screens' }).fill('Create Investment Capital Market');
  await enter.page.locator('#palette-results [role="option"]').filter({ hasText: 'Investment Register: Capital Market' }).first().click();
  await dialog(enter.page).getByRole('heading', { name: 'Investment Register: Capital Market' }).waitFor();
  check(true, 'people: the old name opens the form for the accountant');
  await enter.done('people, accountant');

  const loans = await person('loans', { fund: null, expected: ['403'] });
  await loans.page.goto(`${BASE}/app.html#investments`);
  await visible(main(loans.page), 'You Do Not Have Access to This Page').waitFor();
  const { call } = H(loans);
  const asked = await Promise.all([['GET', ''], ['GET', '/overview'], ['GET', '/1'], ['GET', '/print'], ['GET', '/excel'], ['GET', '/stocks'], ['GET', '/accounts'], ['POST', ''], ['POST', '/1/events'], ['POST', '/1/approve'], ['POST', '/1/reversal'], ['POST', '/1/reversal/approve'], ['POST', '/accounts'], ['POST', '/stocks']].map(([m, u]) => call(m, `${API}${u}`, m === 'POST' ? {} : undefined)));
  check(asked.every((r) => r.status === 403), 'people: a role without investments is refused by the page and by every address', asked.map((r) => r.status).join());
  await loans.done('people, loans');
}

async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, name.replace(/\W+/g, '-').toLowerCase()); };
  for (const [address, title] of [['investments?tab=all&funds=all', 'Investment Register'], ['investments/shares', 'Stock List']]) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (h1 !== title) wide.push(`${address} is headed ${h1}`);
    await fits(address);
  }
  await go(who, 'investments');
  for (const name of ['Money Market', 'Capital Market', 'Accounts']) {
    const dlg = await form(who, name);
    await fits(`dialog ${name}`);
    await dlg.getByRole('button', { name: 'Close' }).first().click();
    await dlg.waitFor({ state: 'detached' });
  }
  for (const [voucher, buttons] of [['MM-1105', ['Interest Received', 'Take Back', 'Roll Over']], ['SH-1203', ['Dividend Received']], ['MM-1223', []]]) {
    await openIt(who, await idOf(who, voucher), new RegExp(voucher));
    await fits(`record ${voucher}`);
    for (const name of buttons) {
      const dlg = await form(who, name);
      await fits(`dialog ${name}`);
      await dlg.getByRole('button', { name: 'Close' }).first().click();
      await dlg.waitFor({ state: 'detached' });
    }
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: the pages, three records and seven dialogs open and fit`, wide.join('; '));
  await who.done(label);
}

/** Last, by itself: what the page says when the two do not agree. The register is changed behind the application's back. */
async function wrong() {
  await onServer(`UPDATE \`${DATABASE}\`.investments SET amount = amount + 0.01, principal = principal + 0.01 WHERE voucher = 'MM-1105'`);
  const who = await person('auditor');
  await go(who, 'investments');
  const said = await main(who.page).locator('[data-overview] [role="alert"]').first().innerText();
  check(/does not agree with the ledger/.test(said) && /1210-0001/.test(said), 'wrong: a kobo of difference is named, with its account', said);
  await shot(who, 'wrong');
  const r = spawnSync(process.execPath, ['scripts/investments-check.js'], { cwd: ROOT, env: process.env, encoding: 'utf8', timeout: 60000 });
  check(r.status === 1, 'wrong: investments:check fails and names it', `${r.status} ${r.stdout}`);
  await who.done('wrong');
}

const LANES = {
  money, rolled, shares, accounts, lists, people,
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
    run(['scripts/dev/demo-investments.js']);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'auditor');
    browser = await chromium.launch();
    const ended = (name, lane) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/investments-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    });
    await Promise.all(Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name)).map(([name, lane]) => ended(name, lane)));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    for (const [script, name] of [['scripts/ledger-check.js', 'ledger:check finds every balance agrees with the journal'], ['scripts/investments-check.js', 'investments:check finds the register agrees with the ledger']]) {
      const found = run([script]);
      check(/no differences/.test(found), name, found);
    }
    if (!ONLY || ONLY.includes('wrong')) await ended('wrong', wrong);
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
