#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the payroll link, as the people who use it. Uses the Playwright installed on the machine (not a project
 * dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/payroll-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_payroll), its own made-up payroll with a login
 * that can only read it, fills both (demo:books, demo:members), starts its own server on PAYROLL_PORT (3041), and drops
 * all of it at the end. ONLY=month,changed runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the
 * run, and so does a run over 5 minutes.
 *
 * Lanes, side by side, each on a class of its own (what demo:members leaves in December):
 *   month      class 1: one box, one list with the Navy's lines and the IPPIS lines, agreeing with payroll line by line; what is held
 *              out because payroll says its code comes from elsewhere; on paper and in Excel, sent, rejected, sent again and approved by
 *              a second person; three funds posted, the loan deductions among them, with what is above what is owed said first; a pay code matched after that, and the supplement
 *   ippis      class 2, whose contributions come from IPPIS: the total on the schedule, the gap, sent back, and approved with the gap in view
 *   changed    class 4: payroll changes it after it was posted; the difference; a reversal refused, asked again, approved;
 *              taken in again. Then payroll withdraws class 5
 *   year       class 3, whose fund is collected once a year: June comes after December was posted, so everybody in it is collected from a second
 *              time. Whoever approves is told before anything is posted, and it is posted all the same; the year on Contribution Generated,
 *              Discrepancy and a member's record; a month without a collection says so; how often on Fund Type
 *   away       class 6: payroll not finished, a table of it out of reach: nothing taken and why; no IPPIS lines yet, said before it is
 *              taken in; waited for, then taken in without them and posted; the IPPIS lines come, and are posted as a supplement
 *   people     who sees what; every address refused to others; Search Screens finds the old names
 *   pages      the pages and every tab of a month at 1440 and 390 px, light and dark: no browser error, nothing wider than
 *              the screen
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_payroll`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = `wt_payroll_reader_${process.env.PAYROLL_PORT || '3041'}`; // by port, so that several runs may go side by side
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const CLASSES = ['2', '3', '4', '5', '6']; // the classes with a database of their own
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.PAYROLL_PORT || '3041';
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

async function onServer(sql) {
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

const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
/**
 * The lanes post to the same funds, and the server refuses a posting when contributions of the fund came in while it began ("came in just
 * now"). So they take turns: one posts, from its button to what the page says of it, and then the next.
 */
let turn = Promise.resolve();
const posting = (work) => { const mine = turn.then(work); turn = mine.catch(() => {}); return mine; };
/** A button that posts: it asks who it is first, then what the page says of it. */
const confirmed = (who, name, said) => posting(async () => {
  await press(main(who.page), name);
  await confirmIdentity(who.page);
  return toast(who.page, said);
});
/** A button that asks for a reason in a dialog, whose own button is `go`. */
async function because(who, name, reason, said, go = name) {
  await press(main(who.page), name);
  const why = dialog(who.page);
  await why.locator('textarea').fill(reason);
  await press(why, go);
  await toast(who.page, said);
}

const H = (who) => ({ call: async (method, url, data) => { const r = await who.context.request.fetch(`${BASE}${url}`, { method, data, headers: HEADERS }); return { status: r.status(), body: await r.json().catch(() => ({})) }; } });
const kobo = (t) => { const [n, d = ''] = String(t || '0').split('.'); return BigInt(n) * 100n + (n.startsWith('-') ? -1n : 1n) * BigInt(d.slice(0, 2).padEnd(2, '0')); };
const naira = (k) => `₦${(k / 100n).toString().replace(/\B(?=(\d{3})+$)/g, ',')}.${String(k % 100n).padStart(2, '0')}`;
const plus = (rows, of = (r) => r.amount) => rows.reduce((t, r) => t + kobo(of(r)), 0n);
const boxOf = (who, classCode) => main(who.page).locator(`[data-grid] [data-class="${classCode}"]`);
const idOf = (page) => (/#payroll\/months\/(\d+)/.exec(page.url()) || [])[1];
const dbOf = (classCode) => (classCode === '1' ? PAYROLL : `${PAYROLL}_${classCode}`);

/** Takes a class in from the grid and waits for its page. */
async function takeIn(who, classCode, go_ = 'Take In') {
  await go(who, 'payroll/months');
  await boxOf(who, classCode).click();
  await press(dialog(who.page), go_);
  await who.page.waitForURL(/#payroll\/months\/\d+/);
  await main(who.page).locator('[data-payroll-month="checking"]').waitFor();
  return idOf(who.page);
}
/** The month as another person opens it. */
async function openMonth(who, id, status) {
  await go(who, `payroll/months/${id}`);
  await main(who.page).locator(`[data-payroll-month="${status}"]`).waitFor();
}
/** Waits until the list has so many rows. */
const rows = (page, n) => page.waitForFunction((want) => document.querySelectorAll('#app-main tbody tr').length === want, n);
const is = (who, status) => main(who.page).locator(`[data-payroll-month="${status}"]`).waitFor();

async function month() {
  const [enter, approve] = await Promise.all([person('accountant', { expected: ['422'] }), person('approver', { viewport: PHONE, theme: 'dark' })]);
  const { page } = enter;
  // what payroll holds, asked of it directly: the figures on the screen must be these
  const navy = await onServer(`SELECT his_empno AS number, his_type AS code, CAST(amtthismth AS CHAR) AS amount FROM \`${dbOf('1')}\`.py_masterpayded WHERE amtthismth <> 0`);
  const ippisLines = await onServer(`SELECT numb AS number, Type AS code, CAST(bpm AS CHAR) AS amount FROM \`${dbOf('1')}\`.py_ipis_payhistory WHERE period = '202612' AND bpm <> 0`);
  const lines = [...navy, ...ippisLines];
  // class 1 says No to IPPIS for PR401 and Yes for PR402: one comes from the Navy and the other from IPPIS
  const fromNavy = navy.filter((l) => l.code === 'PR401' && l.number !== 'NN/00417');
  const fromIppis = ippisLines.filter((l) => l.code === 'PR402' && !l.amount.startsWith('-'));
  // PL501 and PL502 are repayments of loans; payroll has neither Yes nor No for PL502: it is the Navy's, like PL501
  const repaid = navy.filter((l) => ['PL501', 'PL502'].includes(l.code));
  // and PR402 of somebody IPPIS has nothing for is the Navy's own figure
  const used = navy.filter((l) => l.code === 'PR402');
  const ours = [...fromNavy, ...used, ...repaid, ...fromIppis];
  await go(enter, 'payroll/months');
  same(await main(page).locator('[data-grid] [data-class]').count(), 6, 'months: one box for each class');
  const id = await takeIn(enter, '1');
  const url = `/api/payroll/months/${id}`;
  const text = await main(page).innerText();
  check(text.includes(naira(plus(lines))) && text.includes(`${lines.length}`), 'month: every line of payroll is in, and the total is payroll’s own', `${lines.length} lines, ${naira(plus(lines))}`);
  check(text.includes(naira(plus(ours))), 'month: what will be posted is each contribution from where payroll says it comes, and the loan deductions', naira(plus(ours)));
  check(text.includes(`Navy ${naira(plus([...fromNavy, ...used, ...repaid]))} · IPPIS ${naira(plus(fromIppis))}`), 'month: and how much of it comes from each', `${naira(plus([...fromNavy, ...used, ...repaid]))}, ${naira(plus(fromIppis))}`);
  check(used.length === 1 && text.includes(`IPPIS has no line for 1 deduction of its pay codes, so the Navy’s own figure is used: ${naira(plus(used))}.`), 'month: where IPPIS has nothing for somebody, the Navy’s own figure is used and it says so');
  // nobody has a loan in this demo, so all of it is above what is owed: said before anything is posted, with the names
  await press(main(page).locator('[data-over="16000.00"]'), 'See Them');
  check(/NN\/90002 · Deducted 12,000\.00, owes 0\.00/.test(await dialog(page).innerText()), 'month: money above what is owed on loans is named, person by person');
  await press(dialog(page), 'Close');
  await shot(enter, 'month-checking');

  // jumping down a long page moves the page alone: the app itself never leaves the window
  const moved = await page.evaluate(() => {
    document.querySelector('#app-main [role=tablist]').scrollIntoView({ block: 'start' });
    for (const el of [document.documentElement, document.body, document.getElementById('shell')]) el.scrollTop = 500;
    return [document.documentElement.scrollTop, document.body.scrollTop, document.getElementById('shell').scrollTop, document.getElementById('shell').getBoundingClientRect().top];
  });
  same(moved.join(), '0,0,0,0', 'month: jumping down the page does not push the app out of the window');
  // the lists
  await tab(enter, 'Matched');
  await choose(page, main(page), 'from', /^\s*IPPIS\s*$/);
  await rows(page, fromIppis.length);
  same(await main(page).locator('tbody tr').filter({ hasText: 'IPPIS' }).count(), fromIppis.length, 'month: the list shows the IPPIS lines alone when it is asked to');
  await tab(enter, 'Unmatched');
  await row(enter, 'NN/00417').waitFor();
  same(await main(page).locator('tbody tr').count(), 1, 'month: the number no member has is under Unmatched');
  await row(enter, 'NN/00417').click();
  check((await dialog(page).innerText()).includes('No member has this number'), 'month: the line says why it is not posted');
  await press(dialog(page), 'Close');
  await press(main(page), 'Print');
  await pdfShown(enter, 'month: the unmatched lines open as a PDF');
  await tab(enter, 'Short');
  const { data: short } = await enter.api(`${url}/against?state=short`);
  check(short.length > 0, 'month: someone gave less than is due');
  await row(enter, short[0].serviceNumber).waitFor();
  await tab(enter, 'Unknown Codes');
  await visible(main(page), 'NAVIP ARREARS').waitFor();
  await tab(enter, 'Left Out');
  await visible(main(page), 'Not for the Ledger').waitFor();
  same(/Missing Where|Held out|Line That Counts/.test(await main(page).innerText()), false, 'month: nothing is said of another version of a code');
  await choose(page, main(page), 'state', 'Not Above Zero');
  await main(page).locator('tbody tr').filter({ hasText: '-500.00' }).waitFor();
  same(await main(page).locator('tbody tr').count(), 1, 'month: a line below zero is held out and named');
  await tab(enter, 'By Pay Code');
  await main(page).locator('tfoot').getByText(naira(plus(lines)).slice(1)).first().waitFor();
  check(true, 'month: the sums of the pay codes come to the total');
  const shownCodes = await main(page).locator('tbody tr').evaluateAll((l) => l.map((x) => x.cells[0].innerText.trim()));
  same(shownCodes.length, new Set(shownCodes).size, 'month: each pay code is there once');
  await tab(enter, 'Posting');
  same(await main(page).locator('[data-posting][data-posted="0"]').count(), 3, 'month: it will post in three funds');
  await shot(enter, 'month-posting');
  await press(main(page), 'Print Summary');
  await pdfShown(enter, 'month: the Payroll Posting Summary opens as a PDF');
  const [file] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Download Excel')]);
  check(/payroll.*\.xlsx$/.test(file.suggestedFilename()), 'month: every line downloads in Excel', file.suggestedFilename());

  // sent, rejected, sent again, approved
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await is(enter, 'waiting');
  check(!(await main(page).getByRole('button', { name: 'Approve and Post' }).count()), 'month: whoever sent it is not offered the approval');
  same((await H(enter).call('POST', `${url}/approve`, {})).status, 403, 'month: and the server refuses it');
  await openMonth(approve, id, 'waiting');
  await shot(approve, 'month-waiting');
  await because(approve, 'Reject', 'Ask about the unknown number first', 'rejected.');
  await openMonth(enter, id, 'checking');
  await visible(main(page), 'Ask about the unknown number first').waitFor();
  same((await enter.api(url)).data.postings.length, 0, 'month: a rejected month posts nothing');
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await openMonth(approve, id, 'waiting');
  await confirmed(approve, 'Approve and Post', 'approved and posted.');
  await is(approve, 'posted');
  await shot(approve, 'month-posted');
  const done = (await enter.api(url)).data;
  same([done.postings.length, plus(done.postings)].join(), `3,${plus(ours)}`, 'month: posted in three funds, to the kobo');

  // the document says where it came from, and the member's fund that is of those payroll sends has people due now
  await openMonth(enter, id, 'posted');
  await press(main(page), 'Open');
  const doc = dialog(page);
  await visible(doc, 'Posted from payroll').waitFor();
  check(!(await doc.getByRole('button', { name: 'Document Reversal' }).count()), 'month: its document is not reversed by itself');
  await press(doc, 'Close').catch(() => page.keyboard.press('Escape'));
  const dependant = await person('auditor', { fund: 'Dependant Fund' });
  await go(dependant, 'contributions/monthly');
  await main(dependant.page).locator('tbody tr').first().waitFor();
  const sent = [...new Set([...fromIppis, ...used].map((l) => l.number))];
  same((await dependant.api('/api/contributions?month=202612')).meta.members, sent.length, 'month: the Dependant Fund expects those payroll sent, and nobody else');
  await dependant.done('month, the Dependant Fund');

  // a pay code matched afterwards: entered, approved by the second person, matched again, and posted as a supplement
  await go(enter, 'payroll/codes');
  await visible(main(page), 'not matched. Their lines are not posted').waitFor();
  let code = await open(enter, 'NAVIP ARREARS');
  same(await code.locator('[data-belongs]').count(), 1, 'codes: a code belongs to one fund, whichever way its amounts come');
  check(/With Yes in payroll the amount is taken from IPPIS/.test(await code.innerText()) && !(await code.locator('input, select').count()), 'codes: whether it comes from IPPIS is shown, and nothing here changes it');
  await press(code, 'Close');
  // codes that are not in use in payroll now: one that is matched is there and says so, the others come when they are asked for and can be matched
  await visible(main(page), 'Inactive in payroll now').first().waitFor();
  check(!(await visible(main(page), 'DEPENDANT FUND, JUNE').count()), 'codes: one that is not in use, with no match and no money, is not listed');
  await press(main(page), 'Show Inactive Codes');
  await visible(main(page), 'DEPENDANT FUND, JUNE').first().waitFor();
  await shot(enter, 'codes-inactive');
  code = await open(enter, 'DEPENDANT FUND, JUNE');
  check(/In Payroll Now\s*Inactive/.test(await code.innerText()) && await code.getByRole('button', { name: 'Match', exact: true }).count() === 1, 'codes: it says it is inactive, and can be matched before its month');
  await press(code, 'Close');
  await press(main(page), 'Hide Inactive Codes');
  await visible(main(page), 'DEPENDANT FUND, JUNE').first().waitFor({ state: 'detached' });
  code = await open(enter, 'NAVIP ARREARS');
  await press(code, 'Match');
  code = dialog(page);
  await settle(code);
  check((await code.locator('input[name="goesTo"]').inputValue()) === 'contribution' && /Proposed because the code begins with PR/.test(await code.innerText()) && (await code.locator('input[name="arrears"]').inputValue()) === '1' && /Proposed because of its name/.test(await code.innerText()), 'codes: a PR code nobody has matched is proposed as a contribution, as arrears because of its name, and the fund is left to choose');
  await press(code, 'Send for Approval');
  await code.locator('[data-field-error]:visible').first().waitFor();
  await choose(page, code, 'goesTo', 'A Contribution');
  await choose(page, code, 'fundId', 'NAVIP');
  await shot(enter, 'code-form');
  await press(code, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  code = await open(enter, 'NAVIP ARREARS');
  check(!(await code.getByRole('button', { name: 'Approve', exact: true }).count()), 'codes: whoever entered it is not offered the approval');
  await press(code, 'Close');
  await go(approve, 'payroll/codes');
  code = await open(approve, 'NAVIP ARREARS');
  await visible(code, 'A Contribution (arrears), NAVIP').waitFor();
  await shot(approve, 'code-waiting');
  await press(code, 'Approve');
  await confirmIdentity(approve.page);
  await toast(approve.page, 'Pay code approved.');
  await openMonth(enter, id, 'posted');
  await press(main(page), 'Match Again');
  await toast(page, '1 line can be posted; it was 0.');
  await main(page).locator('[data-supplement="open"]').waitFor();
  await press(main(page), 'Send Supplement for Approval');
  await toast(page, 'Supplement sent for approval.');
  await openMonth(approve, id, 'posted');
  await confirmed(approve, 'Approve Supplement', 'Supplement 1 approved and posted.');
  await approve.page.locator('[data-supplement]').waitFor({ state: 'detached' });
  const after = (await enter.api(url)).data;
  same([after.postings.length, plus(after.postings) - plus(ours)].join(), '4,250000', 'month: the supplement posts the arrears alone: 2,500.00');
  await visible(main(page), 'NAVIP: ₦2,500.00 of arrears, 1 member.').waitFor();
  same((await enter.api('/api/contributions?month=202612')).meta.arrears, '2500.00', 'month: they are shown on Contribution Generated and not set against anybody’s amount');
  await Promise.all([enter.done('month, accountant'), approve.done('month, approver')]);
}

async function ippis() {
  const [enter, approve] = await Promise.all([person('accountant', { viewport: PHONE, expected: ['422'] }), person('approver', { theme: 'dark' })]);
  const { page } = enter;
  // demo:members left class 2 waiting, with a total on the schedule that is not that of its IPPIS lines
  const { id } = (await enter.api('/api/payroll/months')).data.rows.find((r) => r.classCode === '2');
  const { data } = await enter.api(`/api/payroll/months/${id}`);
  const total = kobo(data.tables.ippis.total);
  await openMonth(approve, id, 'waiting');
  await visible(main(approve.page), 'The schedule is ₦1,250.00 more than the IPPIS lines.').waitFor();
  check(total !== kobo(data.total), 'ippis: the total typed in is compared with the IPPIS lines alone, and not with the month');
  await because(approve, 'Reject', 'Read the schedule again', 'rejected.');
  await openMonth(enter, id, 'checking');
  const card = main(page).locator('[data-ippis-total]');
  const enterTotal = async (button, value) => { await press(main(page), button); const dlg = dialog(page); await settle(dlg); await dlg.locator('[name="total"]').fill(value); await press(dlg, 'Save'); return dlg; };
  await enterTotal('Change', '');
  await toast(page, 'IPPIS total left out.');
  check(await main(page).getByRole('button', { name: 'Send for Approval' }).isEnabled() && /Not entered/.test(await card.innerText()) && (await card.innerText()).includes('people an IPPIS import skipped show only against the schedule'), 'ippis: without the total on the schedule it says so and what that hides, and may still be sent');
  const dlg = await enterTotal('Enter Total', 'about 15,000');
  await dlg.locator('[data-field-error]:visible').first().waitFor();
  await press(dlg, 'Cancel');
  await enterTotal('Enter Total', naira(total + 100050n).slice(1));
  await toast(page, 'IPPIS total saved.');
  await visible(main(page), 'The schedule is ₦1,000.50 more than the IPPIS lines.').waitFor();
  check(true, 'ippis: the gap is told to the kobo');
  await shot(enter, 'ippis');
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await openMonth(approve, id, 'waiting');
  await visible(main(approve.page), 'The schedule is ₦1,000.50 more than the IPPIS lines.').waitFor();
  await shot(approve, 'ippis-waiting');
  await confirmed(approve, 'Approve and Post', 'approved and posted.');
  await is(approve, 'posted');
  same(plus((await approve.api(`/api/payroll/months/${id}`)).data.postings), total, 'ippis: the approver sees the gap, and may post');
  await Promise.all([enter.done('ippis, accountant'), approve.done('ippis, approver')]);
}

async function changed() {
  const [enter, approve] = await Promise.all([person('accountant', { theme: 'dark' }), person('approver')]);
  const { page } = enter;
  const cells = async () => (await enter.api('/api/payroll/months')).data.rows;
  const was = async (classCode) => (await cells()).find((r) => r.classCode === classCode).id;
  const [id, other] = [await was('4'), await was('5')];
  const before = (await enter.api(`/api/payroll/months/${id}`)).data;
  const [line] = await onServer(`SELECT his_empno AS number, CAST(amtthismth AS CHAR) AS amount FROM \`${dbOf('4')}\`.py_masterpayded WHERE his_type = 'PR401' ORDER BY his_empno LIMIT 1`);

  // the same again: nothing changed. Then one member's amount changes, and it is published again
  await openMonth(enter, id, 'posted');
  await press(main(page), 'Compare With Payroll');
  await toast(page, 'Nothing changed in payroll.');
  await onServer(`UPDATE \`${dbOf('4')}\`.py_masterpayded SET amtthismth = amtthismth + 750.25 WHERE his_type = 'PR401' AND his_empno = '${line.number}'`);
  await onServer(`UPDATE \`${PAYROLL}\`.sync_publications SET package_id = 20261242, run_id = 2, published_at = '2026-12-28 10:00:00' WHERE database_name = 'ratingsA' AND period = '202612'`);
  await press(main(page), 'Compare With Payroll');
  await toast(page, '1 changed and 0 withdrawn');
  const diff = main(page).locator('[data-differences]');
  await visible(diff, line.number).waitFor();
  const shown = await diff.innerText();
  check(shown.includes(naira(kobo(line.amount)).slice(1)) && shown.includes(naira(kobo(line.amount) + 75025n).slice(1)) && await diff.locator('tbody tr').count() === 1, 'changed: the one line that differs, as it was and as it is', shown.replace(/\s+/g, ' '));
  same(plus((await enter.api(`/api/payroll/months/${id}`)).data.postings), plus(before.postings), 'changed: the books still show what was posted');
  await shot(enter, 'changed');

  // reversed by a second person, after one refusal
  await because(enter, 'Reverse This Month', 'Payroll changed one amount', 'Reversal sent for approval.', 'Send Reversal for Approval');
  check(!(await main(page).getByRole('button', { name: 'Approve Reversal' }).count()), 'changed: whoever asked is not offered the approval');
  await openMonth(approve, id, 'posted');
  await because(approve, 'Reject', 'Say which member', 'Reversal rejected.');
  await openMonth(enter, id, 'posted');
  await visible(main(page), 'Say which member').waitFor();
  await because(enter, 'Reverse This Month', `Payroll changed ${line.number}`, 'Reversal sent for approval.', 'Send Reversal for Approval');
  await openMonth(approve, id, 'posted');
  await shot(approve, 'reversal-asked');
  await confirmed(approve, 'Approve Reversal', 'reversed.');
  await is(approve, 'reversed');
  check((await approve.api(`/api/payroll/months/${id}`)).data.postings.every((p) => p.reversal), 'changed: every fund of the month is reversed');

  // taken in again, as payroll has it now
  const again = await takeIn(enter, '4');
  const now = (await enter.api(`/api/payroll/months/${again}`)).data;
  check(again !== String(id) && kobo(now.sums.toPost.amount) - plus(before.postings) === 75025n, 'changed: taken in again, with the 750.25 more', now.sums.toPost.amount);
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await openMonth(approve, again, 'waiting');
  await confirmed(approve, 'Approve and Post', 'approved and posted.');
  await is(approve, 'posted');
  same(plus((await approve.api(`/api/payroll/months/${again}`)).data.postings), kobo(now.sums.toPost.amount), 'changed: and posted');

  // another month withdrawn: said on its page and on the grid, and nothing else happens
  await onServer(`UPDATE \`${PAYROLL}\`.sync_publications SET status = 'withdrawn' WHERE database_name = 'ratingsB' AND period = '202612'`);
  await openMonth(enter, other, 'posted');
  await press(main(page), 'Compare With Payroll');
  await toast(page, '0 changed and 1 withdrawn');
  await visible(main(page), 'Payroll withdrew this month').waitFor();
  await go(enter, 'payroll/months');
  await visible(boxOf(enter, '5'), 'Withdrawn by Payroll').waitFor();
  check(true, 'changed: a month payroll withdrew says so on the list too');
  await shot(enter, 'withdrawn');
  await Promise.all([enter.done('changed, accountant'), approve.done('changed, approver')]);
}

async function year() {
  const [enter, approve] = await Promise.all([person('accountant'), person('approver', { viewport: PHONE })]);
  const { page } = enter;
  // the fund says how often, and since when
  await go(enter, 'accounts/funds');
  let dlg = await open(enter, 'NAVIP');
  await visible(dlg, 'Once a Year, usually from June').waitFor();
  await shot(enter, 'fund-type');
  await press(dlg, 'Close').catch(() => page.keyboard.press('Escape'));
  // November: nothing came, and the page says when it was collected in place of an empty table
  await go(enter, 'contributions/monthly?month=202611');
  await visible(main(page), 'NAVIP was collected in December 2026. Nothing came in November 2026.').waitFor();
  same(await main(page).locator('tbody tr').count(), 1, 'year: a month without a collection has nobody due and nobody missing');
  await shot(enter, 'year-none');

  // June comes now, for the people December was collected from already
  const lines = await onServer(`SELECT his_empno AS number, CAST(amtthismth AS CHAR) AS amount FROM \`${dbOf('3')}\`.py_masterpayded WHERE his_type = 'PR401' AND amtthismth > 0`);
  const { conn, database, months } = { conn: await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '' }), database: PAYROLL, months: require('../../scripts/dev/made-up-payroll-months') }; // eslint-disable-line global-require
  await months.history(conn, database, '3', '202606', lines.map((l) => ({ number: l.number, code: 'PR401', amount: l.amount })));
  await months.ippis(conn, database, '3', '202606', [{ number: lines[0].number, code: 'PR301', amount: '100.00' }]); // IPPIS has the month too
  await months.publish(conn, database, { classCode: '3', period: '202606' });
  await conn.end();
  await go(enter, 'payroll/months?month=202606');
  await press(main(page), 'Look at Payroll');
  await toast(page, 'ready in payroll for June 2026.');
  await visible(boxOf(enter, '3'), 'Ready to Take In').waitFor();
  await boxOf(enter, '3').click();
  await press(dialog(page), 'Take In');
  await page.waitForURL(/#payroll\/months\/\d+/);
  await is(enter, 'checking');
  const id = idOf(page);
  const { data } = await enter.api(`/api/payroll/months/${id}`);
  const n = data.collections[0].twice.members;
  check(n > 1 && data.posting[0].amount === data.sums.toPost.amount, 'year: whoever is collected from again is counted, and nothing of theirs is held out', JSON.stringify(data.collections));
  const told = `${n} members have been collected from already in December 2026.`;
  await visible(main(page), told).waitFor();
  same(await main(page).getByRole('tab', { selected: true }).first().innerText().then((t) => t.replace(/\s+/g, ' ').trim()), `Collected Twice ${n}`, 'year: the page opens on them, with how many');
  await main(page).locator('tbody tr').first().waitFor();
  check(/Collected from in December 2026 too/.test(await main(page).locator('tbody').innerText()), 'year: each with the month they were collected in');
  await shot(enter, 'twice-checking');
  await press(main(page), 'Print Summary');
  await pdfShown(enter, 'year: the summary the approver may take on paper opens');
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await openMonth(approve, id, 'waiting');
  await visible(main(approve.page), told).waitFor();
  await approve.page.locator('[data-list="twice"] .desk\\:hidden b').first().waitFor();
  await shot(approve, 'twice-waiting');
  same((await H(approve).call('POST', `/api/payroll/months/${id}/approve`, { version: (await approve.api(`/api/payroll/months/${id}`)).data.version, opens: data.opens })).status !== 200, true, 'year: approved without being shown it, it is refused');
  await posting(async () => {
    await press(main(approve.page), 'Approve and Post');
    await visible(dialog(approve.page), told).waitFor();
    await shot(approve, 'twice-confirm');
    await confirmIdentity(approve.page);
    await toast(approve.page, 'approved and posted.');
  });
  await is(approve, 'posted');

  // June is the collection now, and December the second one
  await go(enter, 'contributions/monthly?month=202612');
  await visible(main(page), `${n} members have been collected from already in June 2026.`).waitFor();
  await tab(enter, 'Collected Twice');
  await main(page).locator('tbody tr').first().waitFor();
  await shot(enter, 'year-december');
  await choose(page, main(page), 'month', 'June 2026');
  await visible(main(page), 'NAVIP was collected in June 2026').waitFor();
  await visible(main(page), `${n} members were collected from in December 2026 too.`).waitFor();
  await shot(enter, 'year-june');
  await go(enter, 'contributions/discrepancies?month=202606');
  check(/Collected from in December 2026 too/.test(await main(page).locator('tbody tr').first().innerText()), 'year: the discrepancies begin with whoever is collected from twice');
  await shot(enter, 'year-discrepancies');
  await press(main(page), 'Print List');
  await pdfShown(enter, 'year: and print');
  await main(page).locator('tbody tr').first().click();
  await page.waitForURL(/#members\/\d+/);
  await visible(main(page), 'Once a year. Collected in June 2026').waitFor();
  await shot(enter, 'year-member');
  await go(enter, 'contributions/rates');
  await visible(main(page), 'Each Year').waitFor();

  // Fund Type: what is chosen decides what is asked
  const admin = await person('admin', { viewport: PHONE, theme: 'dark' });
  await go(admin, 'accounts/funds');
  dlg = await open(admin, 'NAVIP');
  await press(dlg, 'Edit');
  dlg = dialog(admin.page);
  await dlg.locator('input[name="usual"]').waitFor({ state: 'attached' });
  await settle(dlg);
  const asked = async () => Promise.all(['Usually Expected From', 'From the Year'].map((t) => dlg.getByText(t).first().isVisible()));
  same((await asked()).join(), 'true,true', 'year: Fund Type asks for the usual month and from which year');
  await dlg.getByText('From the Year').first().scrollIntoViewIfNeeded();
  await shot(admin, 'fund-form');
  await choose(admin.page, dlg, 'how', 'Every Month');
  same((await asked()).join(), 'false,true', 'year: and for the year alone when it goes back to every month');
  await press(dlg, 'Cancel');
  await admin.done('year, Fund Type');
  await Promise.all([enter.done('year, accountant'), approve.done('year, approver')]);
}

async function away(before) {
  const [who, approve] = await Promise.all([person('accountant', { expected: ['409', '503'] }), person('approver')]);
  const { page } = who;
  const state = async () => (await who.api('/api/payroll/months')).data.rows.find((r) => r.classCode === '6');
  const tryIt = async (said) => {
    await go(who, 'payroll/months');
    await boxOf(who, '6').click();
    await press(dialog(page), 'Take In Without IPPIS');
    const text = await toast(page, said);
    same((await state()).id, null, `away: nothing is taken: ${text.split('\n')[0]}`);
  };
  await onServer(`UPDATE \`${dbOf('6')}\`.py_stdrate SET sun = 3 WHERE type = 'BT05'`);
  await tryIt('has not finished calculating');
  await onServer(`UPDATE \`${dbOf('6')}\`.py_stdrate SET sun = 999 WHERE type = 'BT05'`);
  // a table of the class out of reach: the read stops, and nothing of the class is kept
  await onServer(`RENAME TABLE \`${dbOf('6')}\`.py_masterpayded TO \`${dbOf('6')}\`.py_masterpayded_away`);
  await tryIt(/is not there, or this system may not read/);
  await onServer(`RENAME TABLE \`${dbOf('6')}\`.py_masterpayded_away TO \`${dbOf('6')}\`.py_masterpayded`);
  await go(who, 'payroll/months');
  await press(main(page), 'Look at Payroll');
  await toast(page, 'ready in payroll for December 2026.');

  // no IPPIS lines yet: said before anything is taken in, and the person may wait
  await visible(boxOf(who, '6'), 'No IPPIS lines yet').waitFor();
  await boxOf(who, '6').click();
  await visible(dialog(page), 'No IPPIS lines for December 2026 yet.').waitFor();
  await shot(who, 'no-ippis');
  await press(dialog(page), 'Wait');
  same((await state()).id, null, 'away: waiting for IPPIS takes nothing in');
  const gone = await takeIn(who, '6', 'Take In Without IPPIS');
  await press(main(page), 'Discard');
  await press(dialog(page), 'Discard');
  await toast(page, 'discarded.');
  await visible(boxOf(who, '6'), 'Ready to Take In').waitFor();
  same([(await H(who).call('GET', `/api/payroll/months/${gone}`)).status, (await state()).state].join(), '404,ready', 'away: a discarded month is gone, and may be taken in again');

  // taken in without them, and posted; the lane of class 1 counts the people of the same fund first
  await before;
  const id = await takeIn(who, '6', 'Take In Without IPPIS');
  await visible(main(page), 'taken in before payroll had any IPPIS lines').waitFor();
  same(await main(page).locator('[data-ippis-total]').count(), 0, 'late: without IPPIS lines no total of theirs is asked for');
  await press(main(page), 'Send for Approval');
  await toast(page, 'sent for approval.');
  await openMonth(approve, id, 'waiting');
  await confirmed(approve, 'Approve and Post', 'approved and posted.');
  const first = plus((await who.api(`/api/payroll/months/${id}`)).data.postings);

  // the IPPIS lines come: a member who gave nothing in the class they are in, and one of the two under a code that is the Navy's in this class, which is no line
  const [{ number }] = await onServer(`SELECT his_empno AS number FROM \`${dbOf('6')}\`.py_masterpayded LIMIT 1`);
  const somebody = (await onServer(`SELECT m.service_number AS number FROM \`${DATABASE}\`.members m WHERE m.class_code IN ('3', '4', '5') AND m.status = 'active' AND NOT EXISTS (SELECT 1 FROM \`${DATABASE}\`.payroll_lines l WHERE l.member_id = m.id AND l.state = 'matched') LIMIT 1`))[0].number;
  await onServer(`INSERT INTO \`${dbOf('6')}\`.py_ipis_payhistory (numb, period, bpc, Type, bpm) VALUES ('${somebody}', '202612', 'PR401', 'PR401', 4321.50), ('${number}', '202612', 'PR402', 'PR402', 1.00)`);
  await openMonth(who, id, 'posted');
  await press(main(page), 'Compare With Payroll');
  await toast(page, '1 changed and 0 withdrawn');
  const diff = main(page).locator('[data-differences]');
  await visible(diff, somebody).waitFor();
  check(/4,321\.50 IPPIS/.test(await diff.innerText()) && await diff.locator('tbody tr').count() === 1, 'late: the one line the books need is shown, with where it is', await diff.innerText());
  await shot(who, 'late');
  await press(main(page), 'Take In the New Lines');
  await press(dialog(page), 'Take In');
  await toast(page, 'New lines taken in. 1 line can be posted.');
  await press(main(page), 'Send Supplement for Approval');
  await toast(page, 'Supplement sent for approval.');
  await openMonth(approve, id, 'posted');
  await confirmed(approve, 'Approve Supplement', 'Supplement 1 approved and posted.');
  await approve.page.locator('[data-supplement]').waitFor({ state: 'detached' });
  same(plus((await who.api(`/api/payroll/months/${id}`)).data.postings) - first, 432150n, 'late: the supplement posts it alone, and nothing that was posted changes');
  await Promise.all([who.context.close(), approve.done('away, approver')]);
}

async function people() {
  const auditor = await person('auditor');
  await go(auditor, 'payroll/months');
  await boxOf(auditor, '3').waitFor();
  check(!(await main(auditor.page).getByRole('button', { name: /Look at Payroll|Compare With Payroll/ }).count()), 'people: whoever may only view is offered nothing else');
  await boxOf(auditor, '3').click();
  await is(auditor, 'posted');
  await main(auditor.page).locator('[data-posting] tbody tr').first().waitFor();
  same(await auditor.page.locator('#page').evaluate((el) => el.scrollTop), 0, 'people: a month opens at its top');
  same(await main(auditor.page).getByRole('button', { name: /Reverse|Match Again|Compare/ }).count(), 0, 'people: nor on a month');
  await visible(main(auditor.page), 'Print Summary').waitFor();
  for (const typed of ['Contribution Update', 'Loan Update']) {
    await auditor.page.keyboard.press('Control+k');
    await auditor.page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = auditor.page.locator('#palette-results [role="option"]').first();
    await offered.filter({ hasText: `Payroll · ${typed}` }).waitFor();
    // the page in view is marked: the next search waits until the page chosen has taken its place
    await auditor.page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await auditor.page.waitForFunction(() => window.location.hash.startsWith('#payroll/months') && !document.querySelector('#app-main h1[data-before]'));
    await drawn(auditor.page);
  }
  check(true, 'people: Search Screens finds Contribution Update and Loan Update');
  await auditor.done('people, auditor');

  const loans = await person('loans', { fund: null, expected: ['403'] });
  await loans.page.goto(`${BASE}/app.html#payroll/months`);
  await visible(main(loans.page), 'You Do Not Have Access to This Page').waitFor();
  const { call } = H(loans);
  const asked = await Promise.all([['GET', '/months'], ['GET', '/months/1'], ['GET', '/codes'], ['POST', '/months'], ['POST', '/look'], ['POST', '/months/1/approve'], ['POST', '/months/1/reversal'], ['POST', '/codes']].map(([m, u]) => call(m, `/api/payroll${u}`, m === 'POST' ? {} : undefined)));
  check(asked.every((r) => r.status === 403), 'people: a role without Payroll is refused by the page and by every address', asked.map((r) => r.status).join());
  await loans.done('people, loans');
}

const TABS = ['Matched', 'Unmatched', 'Short', 'Over', 'Missing', 'Unknown Codes', 'Left Out', 'By Pay Code', 'Posting'];
async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, name.replace(/\W+/g, '-').toLowerCase()); };
  for (const [address, title] of [['payroll/months', 'Payroll Months'], ['payroll/codes', 'Pay Codes']]) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (h1 !== title) wide.push(`${address} is headed ${h1}`);
    await fits(address);
  }
  const { data } = await who.api('/api/payroll/months');
  await openMonth(who, data.rows.find((r) => r.classCode === '3').id, 'posted');
  for (const name of TABS) {
    await tab(who, name);
    await fits(`tab ${name}`);
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: the pages and ${TABS.length} tabs open and fit`, wide.join('; '));
  if (viewport === PHONE) check((await page.locator('#bottom-bar').innerText()).includes('Payroll'), `${label}: Payroll is on the bar`);
  await who.done(label);
}

let monthDone = Promise.resolve();
const LANES = {
  month: () => { monthDone = month(); return monthDone; }, ippis, changed, year, away: () => away(monthDone.catch(() => {})), people,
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
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'auditor');
    browser = await chromium.launch();
    const lanes = Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name));
    await Promise.all(lanes.map(([name, lane]) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/payroll-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    })));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    const books1 = run(['scripts/ledger-check.js']);
    check(/no differences/.test(books1), 'ledger:check finds every balance agrees with the journal', books1);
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
