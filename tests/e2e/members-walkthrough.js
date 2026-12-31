#!/usr/bin/env node
'use strict';

/*
 * Walk-through of Personnel and Contribution, as the people who use them. Uses the Playwright installed on the machine
 * (not a project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/members-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_members), its own made-up payroll with a login
 * that can only read it, fills both (demo:books, demo:members), starts its own server on MEMBERS_PORT (3040), and
 * drops all of it at the end. ONLY=refresh,rates runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors
 * fail the run, and so does a run over 5 minutes.
 *
 * Lanes, side by side, each on people or a fund of its own (persons 1 to 60 of the made-up payroll):
 *   register       the list, its tabs, the search; a record and its money, agreeing with the ledger; the statement on paper
 *   beneficiaries  too large a share, one picked from payroll, a second person; a change, a rejection, a removal, the
 *                  earlier lists (desktop light and phone dark)
 *   refresh        a number settled by two people; payroll away; a reading that stops to ask, and goes on
 *   contributions  the month, what is short, over and missing; the lists on paper
 *   rates          amounts with a mistake, the right ones, a second person; what is approved never changes
 *   link           a member on a user account, the name following; one's own record; My Profile
 *   people         who sees what; the Bank table; Search Screens finds the old names
 *   pages          every page and every tab of a record at 1440 and 390 px, light and dark: no browser error, nothing
 *                  wider than the screen
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_members`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = 'wt_members_reader';
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.MEMBERS_PORT || '3040';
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

const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
const memberId = async (who, number) => (await who.api(`/api/members?tab=all&q=${encodeURIComponent(number)}`)).data[0].id;
async function approveAs(who, scope, said) {
  await press(scope, 'Approve');
  await confirmIdentity(who.page);
  await toast(who.page, said);
}
async function reject(who, scope, name, reason, said) {
  await press(scope, name);
  const why = dialog(who.page);
  await why.locator('textarea').fill(reason);
  await press(why, name);
  await toast(who.page, said);
}

async function register() {
  const who = await person('auditor');
  const { page } = who;
  await go(who, 'members');
  const { meta } = await who.api('/api/members?tab=all');
  await visible(main(page), 'NN/90001').waitFor();
  same(await main(page).locator('tbody tr').count(), 25, 'register: 25 a page');
  const search = main(page).locator('input[type="search"]').first();
  await search.fill('nn 98012');
  await row(who, 'NN/98012').waitFor();
  check(await main(page).locator('tbody tr').count() === 1, 'register: a service number is found however it is written');
  await search.fill('NN/90012');
  await row(who, 'NN/98012').waitFor();
  check(true, 'register: and by the number the member had before');
  await search.fill('');
  await tab(who, 'In-Active Personnel');
  await row(who, 'NN/90014').waitFor();
  check(await main(page).locator('tbody tr').count() === 1 && meta.total === 62, 'register: who left is under In-Active Personnel', `${meta.total}`);
  await tab(who, 'Active Personnel');

  // person 3 is a seaman whose December came: 1,500.00
  await search.fill('NN/90003');
  await row(who, 'NN/90003').click();
  await page.waitForURL(/#members\/\d+/);
  await visible(main(page), 'Personal Details').waitFor();
  const id = (/#members\/(\d+)/.exec(page.url()) || [])[1];
  await visible(main(page), 'Not sent by payroll').waitFor(); // the tabs are drawn before what is under them
  check(await main(page).getByText('Not sent by payroll').count() >= 1, 'record: what payroll does not send says so');
  check(!(await main(page).getByText('Paid Through').count()), 'record: nobody is paid through one or the other');
  await tab(who, 'Family');
  await visible(main(page), 'Next of Kin').waitFor();
  await tab(who, 'Accounts');
  await visible(main(page), '2110-NN/90003').waitFor();
  const account = (await who.api(`/api/members/${id}/accounts`)).data[0];
  const history = (await who.api(`/api/books/history?account=${account.id || account.accountId}`)).meta.closing;
  same([account.balance, history].join(), '-1500.00,-1500.00', 'record: the balance is the ledger’s own');
  await tab(who, 'Contributions');
  await visible(main(page), 'Matched').waitFor();
  await tab(who, 'Documents');
  await visible(main(page), 'Deductions of December 2026').waitFor();
  await tab(who, 'Statement');
  await visible(main(page), '1,500.00 Cr').waitFor();
  await shot(who, 'statement');
  await press(main(page), 'Print Statement');
  await pdfShown(who, 'record: the statement opens as a PDF');
  await tab(who, 'Beneficiaries');
  await visible(main(page), 'A change is waiting for approval').waitFor();
  check(!(await main(page).getByRole('button', { name: /^(Add Beneficiary|Edit|Approve|Reject|Use)/ }).count()), 'record: an auditor changes nothing');
  await who.done('register');
}

async function beneficiaries(viewport, theme, number) {
  const label = `beneficiaries, ${viewport.width} px`;
  const [enter, approve] = await Promise.all([person('accountant', { viewport, theme, expected: ['400', '422'] }), person('approver', { viewport, theme })]);
  const { page } = enter;
  const id = await memberId(enter, number);
  const inForce = async () => { const b = (await enter.api(`/api/members/${id}/beneficiaries`)).data.inForce; return b ? b.rows.map((r) => `${r.name} ${r.share}`).join(', ') : 'nobody'; };
  const openTab = async (who) => { await go(who, `members/${id}`); await tab(who, 'Beneficiaries'); await visible(main(who.page), 'In Force').waitFor(); };
  await openTab(enter);
  await press(main(page), 'Add Beneficiary');
  let form = dialog(page);
  await settle(form);
  await form.locator('[name="name"]').fill('EXAMPLE Ada');
  await choose(page, form, 'relationshipId', 'Spouse');
  await form.locator('[name="share"]').fill('100.01');
  await press(form, 'Send for Approval');
  await form.locator('[data-field-error]:visible').first().waitFor();
  same(await inForce(), 'nobody', `${label}: 100.01 per cent is refused, and nothing is saved`);
  await form.locator('[name="share"]').fill('66.67');
  await press(form, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  const waiting = (who) => main(who.page).locator('[data-waiting]');
  await visible(waiting(enter), 'You entered this change, so another person must approve it.').waitFor();
  check(!(await waiting(enter).getByRole('button', { name: 'Approve', exact: true }).count()), `${label}: whoever entered it cannot approve it`);

  // the next of kin, picked from payroll into the same change: above 100 with what is there, then exactly 100
  await main(page).getByRole('button', { name: /^Use / }).first().click();
  form = dialog(page);
  await settle(form);
  const kin = await form.locator('[name="name"]').inputValue();
  check(kin.length > 3, `${label}: payroll’s next of kin fills the form`, kin);
  await visible(form, '33.33% is not given to anyone yet.').waitFor();
  const relation = form.locator('[name="relationshipId"]');
  if (!(await relation.first().evaluate((el) => el.value))) await choose(page, form, 'relationshipId', 'Brother');
  await form.locator('[name="share"]').fill('33.34');
  await press(form, 'Send for Approval');
  await form.locator('[data-field-error]:visible').first().waitFor();
  await form.locator('[name="share"]').fill('33.33');
  await press(form, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await visible(waiting(enter), '100.00').waitFor();
  await shot(enter, 'beneficiaries-waiting');
  same(await inForce(), 'nobody', `${label}: nobody is in force while it waits`);

  await openTab(approve);
  await approveAs(approve, waiting(approve), 'Beneficiaries approved.');
  await waiting(approve).waitFor({ state: 'detached' });
  const first = `EXAMPLE Ada 66.67, ${kin} 33.33`;
  same(await inForce(), first, `${label}: approved by a second person, both are in force`);

  // a change that is rejected leaves the list as it was
  await openTab(enter);
  await main(page).getByRole('button', { name: /^Edit / }).locator('visible=true').first().click();
  form = dialog(page);
  await settle(form);
  await form.locator('[name="share"]').fill('50');
  await press(form, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await openTab(approve);
  await reject(approve, waiting(approve), 'Reject', 'The form is not signed', 'Change rejected.');
  same(await inForce(), first, `${label}: a rejected change changes nothing`);

  // one taken off, approved: the list before it is kept
  await openTab(enter);
  await main(page).getByRole('button', { name: /^Edit / }).locator('visible=true').last().click();
  form = dialog(page);
  await settle(form);
  await press(form, 'Remove');
  await press(dialog(page), 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await openTab(approve);
  await approveAs(approve, waiting(approve), 'Beneficiaries approved.');
  await waiting(approve).waitFor({ state: 'detached' });
  same(await inForce(), 'EXAMPLE Ada 66.67', `${label}: one is taken off once it is approved`);
  await visible(main(approve.page), '33.33% is not given to anyone. No claim is paid until they make 100%.').waitFor();
  check((await main(approve.page).innerText()).includes('Shares that make less than 100% may be saved, but no claim is paid until they make 100%.'), 'beneficiaries: the page says what shares under 100% mean');
  await press(main(approve.page), 'Earlier Lists');
  const past = dialog(approve.page);
  await visible(past, 'The form is not signed').waitFor();
  check((await past.innerText()).includes(kin), `${label}: the earlier lists keep who was in force`);
  await shot(approve, 'beneficiaries-earlier');
  await Promise.all([enter.done(`${label}, accountant`), approve.done(`${label}, approver`)]);
}

async function refresh() {
  const [ask, approve] = await Promise.all([person('accountant', { expected: ['422'] }), person('approver', { viewport: PHONE, theme: 'dark' })]);
  const { page } = ask;
  const state = async () => (await ask.api('/api/members/refresh')).data;
  const readNow = async (said) => {
    await press(main(page), 'Refresh Now');
    await press(dialog(page), 'Refresh Now');
    await toast(page, said);
    await drawn(page);
  };
  await go(ask, 'members/refresh');
  await visible(main(page), 'NN/90013 is no longer in payroll').waitFor();
  const [was, now] = [await memberId(ask, 'NN/90013'), (await ask.api('/api/members/settle')).data[0].other.id];

  // the number settled: the accountant answers, the approver approves on a phone
  await main(page).getByRole('button', { name: 'Settle NN/90013' }).click();
  let form = dialog(page);
  await settle(form);
  await form.locator('input[value="same"]').check();
  check((await form.getByRole('combobox').inputValue()).startsWith('NN/98013'), 'refresh: the person payroll may mean is offered');
  await press(form, 'Send for Approval');
  await form.locator('[data-field-error]:visible').first().waitFor();
  await form.locator('textarea').fill('The same person: the number was changed in November');
  await shot(ask, 'settle');
  await press(form, 'Send for Approval');
  await toast(page, 'Nothing has changed yet.');
  check(!(await main(page).getByRole('button', { name: 'Approve', exact: true }).count()), 'refresh: whoever answered cannot approve it');
  await go(approve, 'members/refresh');
  await visible(main(approve.page), 'Proposed: the same person').waitFor();
  await approveAs(approve, main(approve.page), 'Settled.');
  await visible(main(approve.page), 'Nothing to Settle').waitFor();
  same([await memberId(ask, 'NN/90013'), await memberId(ask, 'NN/98013'), was === now].join(), `${was},${was},false`, 'refresh: one member, found by both numbers');

  // payroll away: nothing changes, and the page says why
  const before = (await ask.api('/api/members?tab=all')).meta.total;
  await onServer(`ALTER USER '${READER}'@'%' ACCOUNT LOCK`);
  await go(ask, 'members/refresh');
  await readNow('Payroll could not be read.');
  await visible(main(page), 'did not finish.').waitFor();
  await shot(ask, 'refresh-failed');
  await onServer(`ALTER USER '${READER}'@'%' ACCOUNT UNLOCK`);
  same((await ask.api('/api/members?tab=all')).meta.total, before, 'refresh: with payroll away the members stay as they were');

  // eleven people vanish from payroll: the reading stops and asks
  await onServer(`DELETE FROM \`${PAYROLL}\`.hr_employees WHERE Empl_ID BETWEEN 'NN/90050' AND 'NN/90060'`);
  await readNow('The reading stopped to ask.');
  await visible(main(page), 'The last reading stopped to ask').waitFor();
  check(!(await main(page).getByRole('button', { name: 'Go On With It' }).count()), 'refresh: whoever may not approve cannot go on');
  same((await ask.api('/api/members')).meta.total, 61 - 1, 'refresh: nobody was marked as gone');
  await go(approve, 'members/refresh');
  await shot(approve, 'refresh-asks');
  // and by now payroll no longer lets one column be read: the page names what was not sent
  await onServer(`REVOKE SELECT (gsm_number) ON \`${PAYROLL}\`.hr_employees FROM '${READER}'@'%'`);
  await press(main(approve.page).locator('[data-asks]'), 'Go On With It');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Members refreshed.');
  same([(await state()).last.status, (await state()).last.gone].join(), 'done,11', 'refresh: gone on by a second person, 11 are not found');
  await visible(main(approve.page), 'Not sent by payroll').waitFor();
  await tab(approve, 'Not Found');
  await row(approve, 'NN/90050').waitFor().catch(() => visible(main(approve.page), 'NN/90050').waitFor());
  await tab(approve, 'Earlier Runs');
  await visible(main(approve.page), 'Stopped to Ask').waitFor();
  await Promise.all([ask.done('refresh, accountant'), approve.done('refresh, approver')]);
}

async function contributions() {
  const who = await person('accountant');
  const { page } = who;
  await go(who, 'contributions/monthly');
  // the fund is collected once a year: whoever is of a class December has not brought yet is not due, and not listed
  await visible(main(page), 'NAVIP was collected in December 2026').waitFor();
  await visible(main(page), 'Not collected yet in 2026:').waitFor();
  const data = [];
  for (let p = 1, all = 1; data.length < all; p += 1) { const r = await who.api(`/api/contributions?month=202612&page=${p}`); all = r.meta.total; data.push(...r.data); }
  const kobo = (t) => BigInt((t || '0.00').replace('.', ''));
  const taken = data.filter((r) => r.status !== 'not-taken');
  const sum = (list, key) => list.reduce((t, r) => t + kobo(r[key]), 0n);
  const naira = (k) => `₦${(k / 100n).toString().replace(/\B(?=(\d{3})+$)/g, ',')}.${String(k % 100n).padStart(2, '0')}`;
  const text = await main(page).innerText();
  check(text.includes(naira(sum(taken, 'expected'))) && text.includes(naira(sum(taken, 'received'))), 'contributions: the totals are the rows added up', `${naira(sum(taken, 'expected'))}, ${naira(sum(taken, 'received'))}`);
  // what came is what the ledger holds on the members' accounts
  const accounts = await Promise.all(taken.filter((r) => kobo(r.received) > 0n).slice(0, 6).map(async (r) => (await who.api(`/api/members/${r.memberId}/accounts`)).data.find((a) => a.fund === 'NAVIP').balance === `-${r.received}`));
  check(accounts.length === 6 && accounts.every(Boolean), 'contributions: what was received stands on each member’s account');
  await tab(who, 'Missing');
  await visible(main(page), '0.00').waitFor();
  const missing = data.filter((r) => r.status === 'missing');
  same(await main(page).locator('tbody tr').count(), missing.length, 'contributions: the missing alone');
  await press(main(page), 'Print List');
  await pdfShown(who, 'contributions: the month opens as a PDF');
  await go(who, 'contributions/discrepancies');
  const short = data.find((r) => r.status === 'short');
  await visible(main(page), short.serviceNumber).waitFor();
  check((await main(page).innerText()).includes('Less than the amount for the rank'), 'discrepancy: each says what is different');
  await shot(who, 'discrepancy');
  await press(main(page), 'Print List');
  await pdfShown(who, 'discrepancy: the report opens as a PDF');
  await row(who, short.serviceNumber).click();
  await page.waitForURL(/#members\/\d+/);
  check(true, 'discrepancy: a row opens the member');
  await who.done('contributions');
}

async function rates() {
  const fund = 'Dependant Fund';
  const [enter, approve] = await Promise.all([person('accountant', { fund, expected: ['400', '422'] }), person('approver', { fund, viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  // the demo's Dependant Fund is collected once a year from those payroll sends, and it has sent nothing: nobody is due, and the pages say why
  for (const [who, address] of [[enter, 'contributions/monthly'], [approve, 'contributions/monthly'], [approve, 'contributions/discrepancies']]) {
    await go(who, address);
    await visible(main(who.page), 'Dependant Fund has not been collected in 2026. It usually comes from June.').waitFor();
    check(await visible(main(who.page), 'Collected once a year. Due in this fund: those payroll sends').isVisible(), `rates: ${address} says who is due in the fund`);
  }
  await shot(approve, 'contributions-nobody');
  await go(enter, 'contributions/rates');
  await visible(main(page), 'In Force from December 2026').waitFor();
  await press(main(page), 'Create Pay Per-Rank');
  const form = dialog(page);
  await settle(form);
  await choose(page, form, 'from', 'February 2027');
  const first = form.locator('[name^="amounts."]').first();
  same(await first.inputValue(), '750.00', 'rates: the form starts from the amounts in force');
  await first.fill('12.345');
  await press(form, 'Send for Approval');
  await form.locator('[data-field-error]:visible').first().waitFor();
  check(true, 'rates: an amount with half a kobo is refused at its box');
  await first.fill('1,250.50');
  await shot(enter, 'rates-form');
  await press(form, 'Send for Approval');
  await toast(page, 'New amounts sent for approval.');
  const waiting = (who) => main(who.page).locator('[data-waiting]');
  await visible(waiting(enter), 'New amounts from February 2027 are waiting for approval').waitFor();
  check(!(await waiting(enter).getByRole('button', { name: 'Approve', exact: true }).count()), 'rates: whoever entered them cannot approve them');
  await go(approve, 'contributions/rates');
  await press(waiting(approve), 'See Them');
  const seen = dialog(approve.page);
  await visible(seen, '1,250.50').waitFor();
  check((await seen.innerText()).includes('750.00'), 'rates: the new amount stands beside the one before');
  await press(seen, 'Close');
  await approveAs(approve, waiting(approve), 'New amounts approved.');
  await visible(main(approve.page), 'To Come').waitFor();
  const { data } = await approve.api('/api/contributions/rates');
  same([data.inForce.from, data.sets.find((s) => s.from === '202702').amounts[0].amount].join(), '202612,1250.50', 'rates: February’s wait their month, December’s stay in force');
  await press(main(approve.page), 'Print');
  await pdfShown(approve, 'rates: the amounts open as a PDF');
  await Promise.all([enter.done('rates, accountant'), approve.done('rates, approver')]);
}

/** Person 20 is the School Officer's own record; a second account cannot have it. */
async function link() {
  const admin = await person('admin', { expected: ['409', '422'] });
  const { page } = admin;
  const id = await memberId(admin, 'NN/90020');
  const { data: member } = await admin.api(`/api/members/${id}`);
  const edit = async (username) => {
    await go(admin, 'admin/users');
    await row(admin, username).click();
    await press(dialog(page), 'Edit');
    const form = dialog(page);
    await settle(form);
    await form.getByRole('combobox', { name: 'Personnel' }).fill('NN/90020');
    await page.getByRole('option', { name: /ABARIGO/ }).first().click();
    return form;
  };
  let form = await edit('school');
  same(await form.locator('[name="fullName"]').inputValue(), member.name, 'link: the account takes the member’s name');
  check(await form.locator('[name="fullName"]').isDisabled(), 'link: and the name cannot be typed any more');
  await shot(admin, 'user-linked');
  await press(form, 'Save');
  await toast(page, 'Account updated.');
  form = await edit('loans');
  await press(form, 'Save');
  await form.locator('[data-field-error]:visible').first().waitFor();
  check(true, 'link: a member has one account');
  // the refused form still holds what was not saved, so going on is asked about first
  await page.evaluate((to) => { window.location.hash = to; }, `members/${id}`);
  await dialog(page).getByRole('button', { name: 'Leave This Page' }).click();
  await page.waitForURL(new RegExp(`#members/${id}$`));
  await main(page).getByText('User Account').first().click();
  await page.waitForURL(/#admin\/users/);
  await visible(dialog(page), 'NN/90020').waitFor();
  check((await dialog(page).innerText()).includes('school'), 'link: the member’s record opens the account');
  await admin.done('link, administrator');

  const own = await person('school', { viewport: PHONE, theme: 'dark', fund: null });
  await go(own, 'profile');
  await visible(main(own.page), 'My Member Record').waitFor();
  await visible(main(own.page), 'NN/90020').waitFor();
  await shot(own, 'my-profile');
  await own.page.getByRole('link', { name: 'Open My Record' }).or(own.page.getByRole('button', { name: 'Open My Record' })).first().click();
  await own.page.waitForURL(new RegExp(`#members/${id}`));
  check(true, 'link: My Profile shows the member and opens the record');
  await own.done('link, the member');
}

async function people() {
  const loans = await person('loans', { fund: null, expected: ['403'] });
  await go(loans, 'members');
  await visible(main(loans.page), 'NN/90001').waitFor();
  check(!(await loans.page.locator('#module-tabs a', { hasText: 'Refresh From Payroll' }).count()), 'people: a role that may only see the members has no Refresh From Payroll');
  await loans.page.goto(`${BASE}/app.html#contributions/rates`);
  await visible(main(loans.page), 'You Do Not Have Access to This Page').waitFor();
  check((await loans.context.request.get(`${BASE}/api/contributions/rates`)).status() === 403 && (await loans.context.request.get(`${BASE}/api/members/refresh`)).status() === 403, 'people: and the server refuses both too');
  await loans.done('people, loans');

  const admin = await person('admin');
  const { page } = admin;
  // Fund Type says who is due in a fund. The Welfare Loan Fund takes no contributions, so changing it changes nobody's month
  await go(admin, 'accounts/funds');
  await row(admin, 'Dependant Fund').click();
  await visible(dialog(page), 'Those payroll sends').waitFor();
  await press(dialog(page), 'Close');
  await row(admin, 'Welfare Loan Fund').click();
  await press(dialog(page), 'Edit');
  await settle(dialog(page));
  await choose(page, dialog(page), 'who', 'Those payroll sends');
  await shot(admin, 'fund-who');
  await press(dialog(page), 'Save');
  await toast(page, 'Welfare Loan Fund saved.');
  const { data: funds } = await admin.api('/api/funds');
  same((await admin.api(`/api/funds/${funds.find((f) => f.code === 'WLF').id}`)).data.who, 'sent', 'people: who is due is chosen on Fund Type');
  const put = await Promise.all(['POST', 'PUT', 'PATCH', 'DELETE'].map((method) => admin.context.request.fetch(`${BASE}/api/members/1`, { method, data: { surname: 'X' }, headers: HEADERS })));
  check(put.every((r) => r.status() === 404 || r.status() === 405), 'people: no address changes a member, not even for the Administrator', put.map((r) => r.status()).join());
  await go(admin, 'tables/bank');
  await visible(main(page), 'Harbour Trust Bank').waitFor();
  check(true, 'people: Bank is among the static tables');
  for (const [typed, line, address] of [['Active Personnel', 'Personnel · Active Personnel', 'members'], ['Payperrank List', 'Contribution · Pay Per-Rank', 'contributions/rates'], ['Discrepancy Report', 'Contribution · Contribution Discrepancy', 'contributions/discrepancies']]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = page.locator('#palette-results [role="option"]').first();
    await offered.filter({ hasText: line }).waitFor();
    // the page in view is marked: the next search waits until the page chosen has taken its place
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await page.waitForFunction((hash) => window.location.hash === `#${hash}` && !document.querySelector('#app-main h1[data-before]'), address);
    await drawn(page);
  }
  check(true, 'people: Search Screens finds the old names');
  await admin.context.close();
}

const PAGES = [
  ['members', 'Personnel'], ['members/refresh', 'Refresh From Payroll'], ['contributions/monthly', 'Contribution Generated'], ['contributions/discrepancies', 'Discrepancy'], ['contributions/rates', 'Pay Per-Rank'], ['tables/bank', 'Bank'],
];
const TABS = ['Personal Details', 'Family', 'Accounts', 'Contributions', 'Documents', 'Statement', 'Beneficiaries'];
async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, name.replace(/\W+/g, '-').toLowerCase()); };
  for (const [address, title] of PAGES) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (!h1.startsWith(title)) wide.push(`${address} is headed ${h1}`);
    await fits(address);
  }
  await go(who, `members/${await memberId(who, 'NN/90003')}`);
  for (const name of TABS) {
    await tab(who, name);
    await fits(`record ${name}`);
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: ${PAGES.length} pages and ${TABS.length} tabs open and fit`, wide.join('; '));
  if (viewport === PHONE) check((await page.locator('#bottom-bar').innerText()).includes('Personnel'), `${label}: Personnel is on the bar`);
  await who.done(label);
}

const LANES = {
  register, refresh, contributions, rates, link, people,
  beneficiaries: () => Promise.all([beneficiaries(DESKTOP, 'light', 'NN/90021'), beneficiaries(PHONE, 'dark', 'NN/90022')]),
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
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'school', 'auditor');
    browser = await chromium.launch();
    const lanes = Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name));
    await Promise.all(lanes.map(([name, lane]) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/members-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    })));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    const books1 = run(['scripts/ledger-check.js']);
    check(/no differences/.test(books1), 'ledger:check finds every balance agrees with the journal', books1);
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
