#!/usr/bin/env node
'use strict';

/*
 * Walk-through of Claim Processing and Navip, as the people who use them. Uses the Playwright installed on the machine (not a
 * project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/claims-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_claims) and its own made-up payroll, fills both (demo:books,
 * demo:members, demo:loans, demo:claims), starts its own server on CLAIMS_PORT (3048), and drops all of it at the end.
 * ONLY=paid,navip runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a run over 5 minutes.
 *
 * Lanes, side by side, each on claims of its own:
 *   paid       the claim approved and not paid: a payment with its cheque in December, approved by a second person, posted in
 *              documents that balance; then its reversal, asked by one person and approved by another
 *   waiting    a NAVIP claim approved on a phone; whoever entered a claim is not let approve it; the Discharge whose loans are above
 *              the claim cannot be approved, and is rejected with a written reason
 *   new        a NAVIP claim of the member who left with no claim yet, worked out step by step and sent; a second one is refused
 *   upload     the template; a file with mistakes, each named with its row and nothing saved; then a Dependant Fund claim saved
 *   types      the Dependant Fund amounts from January, approved by another; a new claim type and a change, each approved by another
 *   navip      batch NAV-2612 and its totals; a record's dates changed, its history and its working; the report by batch and by date
 *   lists      Claim Report By Date and By Personnel, on the screen, on paper and in Excel; the register's; a claim's papers
 *   people     who sees what; a role without claims is refused; Search Screens finds the old names; a member's Claims; the Dashboard
 *   pages      every page of claims and Navip at 1440 and 390 px, light and dark
 * and last, by itself: claims:check finds no difference, and ledger:check finds every balance agrees.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_claims`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = `wt_claims_reader_${process.env.CLAIMS_PORT || '3048'}`; // by port, so that several runs may go side by side
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const CLASSES = ['2', '3', '4', '5', '6']; // the classes with a database of their own
const mysql = require('mysql2/promise');
const ExcelJS = require('exceljs');
const { chromium } = require('playwright');
const money = require('../../src/shared/money'); // amounts are compared as kobo, never as numbers

const PORT = process.env.CLAIMS_PORT || '3048';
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

async function onServer(sql, values = []) { // on the walk-through's own database server; every statement names its database
  const conn = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '' });
  try { return (await conn.query(sql, values))[0]; } finally { await conn.end(); }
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

/** A person signed in, in one layout and theme, working in `fund`. Claims are of every fund; the NAVIP fund is in view. */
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
    const f = data.find((x) => x.name === fund);
    if (f) await context.request.put(`${BASE}/api/auth/fund`, { data: { fundId: f.id }, headers: HEADERS });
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
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const pdfShown = async (who, label) => {
  const { page } = who;
  await page.locator('[data-pdf-stage][data-ready="1"]').waitFor({ timeout: 30000 });
  check(await page.locator('[data-pdf-page]').count() > 0, label);
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
};
/** A download started by `start`: its name, and the file. */
async function downloaded(who, start) {
  const [d] = await Promise.all([who.page.waitForEvent('download'), start()]);
  return { name: d.suggestedFilename(), file: await d.path() };
}
/** '1234567.80' as the pages say it: '₦1,234,567.80'. */
const naira = (amount) => money.format(money.parse(amount));

// ---- lanes ----

/** A button that asks who it is first, then what the page says of it. */
async function confirmed(who, name, said, scope = main(who.page)) {
  await press(scope, name);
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

const API = '/api/claims';
const tab = async (who, name) => { await main(who.page).getByRole('tab', { name, exact: false }).first().click(); await drawn(who.page); };
const one = async (who, id) => (await who.api(`${API}/${id}`)).data;
/** Opens a claim, and waits until its page is the one asked for. */
async function openIt(who, id, status) {
  await go(who, `claims/${id}`);
  await is(who, status);
}
const is = (who, status) => main(who.page).locator(`[data-claim="${status}"]`).waitFor();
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
const xlsx = (columns, rows) => async () => { const wb = new ExcelJS.Workbook(); wb.addWorksheet('Sheet1').addRows([columns, ...rows]); return { name: 'walk.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await wb.xlsx.writeBuffer()) }; };
const ofDb = (table) => `\`${DATABASE}\`.${table}`;

let demo; // what demo:claims made, read once: { approved, waiting, death, dependant, discharge, paid, leaver, parent, types }

async function paid() {
  const [pay, approve] = await Promise.all([person('accountant'), person('approver', { theme: 'dark' })]);
  const { page } = pay;
  const c = demo.approved;
  await openIt(pay, c.id, 'approved');
  await press(main(page), 'Claim Application Approval');
  await page.waitForURL(/#claims\/payments/);
  const batch = dialog(page);
  await batch.locator('input[name="chequeNumber"]').waitFor();
  await settle(batch);
  check(await batch.getByRole('checkbox', { name: `Pay ${c.full_name}` }).isChecked(), 'paid: the claim opened is the one ticked');
  await visible(batch, `1 claim ticked, ${naira(c.due)}`).waitFor();
  await fill(batch, { chequeNumber: 'WT-0991', chequeDate: '28/12/2026' });
  await press(batch, 'Send for Approval');
  await toast(page, 'Payment sent for approval. Nothing is posted yet.');
  const mine = dialog(page);
  await mine.locator('[data-payment="waiting"]').waitFor();
  await mine.locator('[data-posts]').first().waitFor();
  const posts = (await mine.innerText()).replace(/\s+/g, ' ');
  check(posts.includes(naira(c.due).slice(1)) && /Paid in All/.test(posts), 'paid: it shows what approval posts before anyone approves it', posts.slice(-400));
  check(!(await mine.getByRole('button', { name: 'Approve and Post' }).isEnabled().catch(() => false)), 'paid: whoever prepared the payment is not let approve it');
  await shot(pay, 'claim-payment');
  await press(mine, 'Close');

  await go(approve, 'claims/payments?status=waiting');
  await open(approve, 'WT-0991');
  await press(dialog(approve.page), 'Approve and Post');
  await confirmIdentity(approve.page);
  const said = await toast(approve.page, /Approved and posted as/);
  await openIt(approve, c.id, 'paid');
  const docs = main(approve.page).locator('[data-documents]');
  await docs.waitFor();
  const shown = await docs.innerText();
  const numbers = (/posted as (.+)\./.exec(said) || [])[1] || '';
  check(numbers && numbers.split(', ').every((n) => shown.includes(n)), 'paid: approved by a second person, the claim is Paid with its documents', `${said} | ${shown.replace(/\s+/g, ' ')}`);
  await visible(main(approve.page), 'Paid').waitFor();
  const lines = await onServer(`SELECT cd.document_id AS id, CAST(SUM(l.debit) AS CHAR) AS debit, CAST(SUM(l.credit) AS CHAR) AS credit FROM ${ofDb('claim_documents')} cd JOIN ${ofDb('document_lines')} l ON l.document_id = cd.document_id WHERE cd.claim_id = ? GROUP BY cd.document_id`, [c.id]);
  check(lines.length > 0 && lines.every((d) => money.parse(d.debit) === money.parse(d.credit) && money.parse(d.debit) > 0n), 'paid: each document of it balances, debits and credits', JSON.stringify(lines));
  const dated = await onServer(`SELECT DATE_FORMAT(d.document_date, '%Y-%m') AS month FROM ${ofDb('claim_documents')} cd JOIN ${ofDb('documents')} d ON d.id = cd.document_id WHERE cd.claim_id = ?`, [c.id]);
  check(dated.every((d) => d.month === '2026-12'), 'paid: posted in December 2026, the open month', JSON.stringify(dated));
  await shot(approve, 'claim-paid');

  // the reversal: asked for by one, approved by another
  await openIt(pay, c.id, 'paid');
  await because(pay, 'Claim Reversal', 'The cheque was written to the wrong account.', 'The reversal was sent for approval.', 'Ask for the Reversal');
  await main(page).locator('[data-waits="reversal"]').waitFor();
  same(await main(page).locator('[data-waits="reversal"]').getByRole('button', { name: 'Approve the Reversal' }).count(), 0, 'paid: whoever asked for the reversal is not offered its approval');
  await openIt(approve, c.id, 'paid');
  await confirmed(approve, 'Approve the Reversal', /Reversed/, main(approve.page).locator('[data-waits="reversal"]'));
  await is(approve, 'reversed');
  await visible(main(approve.page), 'Payment Reversed').waitFor();
  const back = await onServer(`SELECT COUNT(*) AS n FROM ${ofDb('claim_documents')} WHERE claim_id = ? AND reversal_document_id IS NULL`, [c.id]);
  check(String(back[0].n) === '0' && (await one(approve, c.id)).status === 'reversed', 'paid: approved by another, the claim reads Reversed and each document has its opposite');
  await Promise.all([pay.done('paid, accountant'), approve.done('paid, approver')]);
}

async function waiting() {
  const [approve, enter] = await Promise.all([person('approver', { viewport: PHONE }), person('accountant', { theme: 'dark' })]);
  // whoever entered a claim does not approve it
  await openIt(enter, demo.death.id, 'waiting');
  await visible(main(enter.page), 'You entered this claim, so another person must approve it.').waitFor();
  const enabled = await main(enter.page).getByRole('button', { name: 'Claim Approval', exact: true }).evaluateAll((list) => list.filter((b) => !b.disabled).length);
  same(enabled, 0, 'waiting: whoever entered a claim sees no Approve they may press');
  const c = await one(enter, demo.death.id);
  same((await H(enter).call('POST', `${API}/${c.id}/approve`, { version: c.version, seen: c.working && c.working.seen })).status, 403, 'waiting: and the server does not approve it for them');

  // a NAVIP claim approved on a phone
  await openIt(approve, demo.waiting.id, 'waiting');
  await shot(approve, 'claim-waiting');
  await confirmed(approve, 'Claim Approval', 'Claim approved. It can now be paid.');
  await is(approve, 'approved');
  same((await one(approve, demo.waiting.id)).status, 'approved', 'waiting: a NAVIP claim is approved on a phone, and nothing is posted yet');

  // the Discharge whose loans are above the claim
  const d = demo.discharge;
  await openIt(approve, d.id, 'waiting');
  await visible(main(approve.page), 'It does not pass every test, so it cannot be approved').waitFor();
  const words = (await main(approve.page).innerText()).replace(/\s+/g, ' ');
  check(/The loans are .+ more than the claim/.test(words), 'waiting: the Discharge says its loans are above the claim', words.slice(0, 600));
  check(await main(approve.page).getByRole('button', { name: 'Claim Approval', exact: true }).isDisabled(), 'waiting: and it cannot be approved');
  const full = await one(approve, d.id);
  const refused = await H(approve).call('POST', `${API}/${d.id}/approve`, { version: full.version, seen: full.working.seen });
  check(refused.status >= 400 && refused.status !== 403, 'waiting: the server does not approve it either', `${refused.status} ${JSON.stringify(refused.body)}`);
  await because(approve, 'Reject', 'The loans are above what the member is owed.', 'Claim rejected.');
  await is(approve, 'rejected');
  await visible(main(approve.page), 'The loans are above what the member is owed.').waitFor();
  check(true, 'waiting: it is rejected with a written reason, and the reason stays on it');
  await Promise.all([approve.done('waiting, approver'), enter.done('waiting, accountant')]);
}

async function fresh() {
  const enter = await person('accountant');
  const { page } = enter;
  const m = demo.leaver;
  const record = (await enter.api(`${API}/navip/${m.id}`)).data;
  check(!record.claim && !!record.record, 'new: the member who left has a Navip record and no claim yet', JSON.stringify(record.claim));
  await go(enter, 'claims');
  const apply = async () => {
    const dlg = await form(enter, 'Claim Application');
    await find(enter, dlg, 'memberId', m.service_number);
    // the member is read: whom it pays and the bank come from their record
    await page.waitForFunction(() => { const b = document.querySelector('#overlay-root [data-part="pay"] input[name="accountNumber"]'); return b && b.value !== ''; });
    await choose(page, dlg, 'typeId', 'NAVIP Claim');
    await choose(page, dlg, 'reason', 'Retirement');
    await fill(dlg, { date: '31/12/2026' });
    await press(dlg, 'Work It Out');
    await dlg.locator('[data-worked] [data-working]').waitFor();
    return dlg;
  };
  let dlg = await apply();
  const steps = await dlg.locator('[data-step]').count();
  const due = await dlg.locator('[data-worked] [data-due]').getAttribute('data-due');
  const worked = (await dlg.locator('[data-worked]').innerText()).replace(/\s+/g, ' ');
  check(steps >= 2 && due === record.working.total && worked.includes(naira(due)), 'new: the schedule, the addition and the amount are shown step by step', `${steps} steps, ${due} against ${record.working.total}`);
  check(worked.includes('It passes every test.'), 'new: it passes every test', worked.slice(-300));
  await shot(enter, 'claim-application');
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval. Nothing is posted until it is paid.');
  await page.waitForURL(/#claims\/\d+$/);
  await is(enter, 'waiting');
  const id = /#claims\/(\d+)/.exec(page.url())[1];
  same((await one(enter, id)).due, due, 'new: the claim is kept for the amount worked out');
  await go(enter, 'claims');
  await main(page).getByRole('tab', { name: /Claim Approval/, selected: true }).waitFor();
  await row(enter, m.service_number).waitFor();
  check(/Waiting for Approval/.test(await row(enter, m.service_number).innerText()), 'new: it is in the register, under Claim Approval');

  // a second NAVIP claim of the same member
  dlg = await apply();
  await visible(dlg, 'It cannot be sent: A claim already exists for this member').waitFor();
  check(await dlg.getByRole('button', { name: 'Send for Approval' }).isDisabled(), 'new: a second NAVIP claim of the member cannot be sent, and the page says why');
  await press(dlg, 'Cancel');
  const again = await H(enter).call('POST', API, { typeId: demo.types.NVP, memberId: m.id, reason: 'Retirement', date: '2026-12-31', beneficiary: m.full_name, bankId: '', accountNumber: '' });
  check(again.status === 409 && /A claim already exists for this member/.test(again.body.error && again.body.error.message), 'new: and the server refuses it, with its message', `${again.status} ${JSON.stringify(again.body)}`);
  await enter.done('new');
}

async function upload() {
  const enter = await person('loans');
  const { page } = enter;
  const p = demo.parent;
  const head = ['Rank', 'Service Number', 'Account Name', 'Bank', 'Account Number', 'Amount', 'Remark', 'Batch', 'Type'];
  await go(enter, 'claims');
  let dlg = await form(enter, 'Claim Application Upload');
  const template = await downloaded(enter, () => press(dlg, 'Download Template'));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(template.file);
  const cells = wb.worksheets[0].getSheetValues().flat().map((v) => String(v ?? ''));
  check(/claim-application-upload_template\.xlsx$/.test(template.name) && ['Service Number', 'Account Name', 'Batch', 'Type'].every((h) => cells.some((c) => c.startsWith(h))), 'upload: the template comes under its own name, with the columns', `${template.name} ${cells.slice(0, 20).join('|')}`);
  // two mistakes, each named with its row
  await dlg.locator('input[type="file"]').setInputFiles(await xlsx(head, [
    ['', p.service_number, p.child, '01', '0123456789', '60000.00', 'Walk-through', 'WT-UP-0', 'Dependant Fund Claim'],
    ['', 'NN/00000', 'Nobody Here', '01', '0123456789', '60000.00', '', 'WT-UP-0', 'Dependant Fund Claim'],
    ['', p.service_number, 'Second CHILD', 'ZZ', '0123456789', '60000.00', '', 'WT-UP-0', 'DPF'],
  ])());
  dlg = dialog(page);
  await dlg.locator('[data-upload="bad"]').waitFor();
  const rows = (await dlg.locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  check(rows.some((r) => /^3 /.test(r) && r.includes('No member has this service number')) && rows.some((r) => /^4 /.test(r) && r.includes('"ZZ" is not the code of a bank')), 'upload: each mistake is named with its row', rows.join(' | '));
  check(await dlg.getByRole('button', { name: /^Save / }).count() === 0 && /2 rows with mistakes. Nothing is saved/.test(await dlg.innerText()), 'upload: and nothing can be saved');
  await shot(enter, 'claim-upload-mistake');
  await press(dlg, 'Choose Another File');
  dlg = dialog(page);
  await dlg.locator('input[type="file"]').waitFor({ state: 'attached' });
  await dlg.locator('input[type="file"]').setInputFiles(await xlsx(head, [['', p.service_number, p.child, '01', '0123456789', '60000.00', 'Walk-through', 'WT-UP-1', 'Dependant Fund Claim']])());
  dlg = dialog(page);
  await dlg.locator('[data-upload="ok"]').waitFor();
  await press(dlg, 'Save 1 Claim');
  await toast(page, '1 claim saved, waiting for approval.');
  const saved = (await enter.api(`${API}?tab=all&q=WT-UP-1`)).data;
  same(saved.map((c) => [c.serviceNumber, c.dependant, c.status, c.origin].join(' ')).join(), `${p.service_number} ${p.child} waiting upload`, 'upload: a Dependant Fund claim for the child is saved, waiting for approval');
  await enter.done('upload');
}

async function types() {
  const [enter, approve] = await Promise.all([person('accountant', { theme: 'dark' }), person('approver')]);
  const { page } = enter;
  const waits = (who, kind) => main(who.page).locator(`[data-waits="${kind}"]`);
  const yes = async (kind, said) => { await press(waits(approve, kind), 'Approve'); await confirmIdentity(approve.page); await toast(approve.page, said); };
  // the Dependant Fund amounts from January wait
  await go(enter, 'claims/types');
  await waits(enter, 'sets').filter({ hasText: 'January 2027' }).waitFor();
  same(await waits(enter, 'sets').getByRole('button', { name: 'Approve' }).count(), 0, 'types: the amounts from January wait, and whoever entered them is not offered their approval');
  const set = (await enter.api(`${API}/types`)).data.sets.find((s) => s.status === 'waiting');
  same((await H(enter).call('POST', `${API}/types/sets/${set.id}/approve`, {})).status, 403, 'types: nor does the server approve them for them');
  await go(approve, 'claims/types');
  await yes('sets', 'Figures approved.');
  await main(approve.page).locator('[data-set]').filter({ hasText: 'From January 2027' }).waitFor();
  check(true, 'types: approved by another, the amounts from January 2027 stand');

  // a new claim type, and a change to one
  await go(enter, 'claims/types?tab=types');
  let dlg = await form(enter, 'New Claim Type');
  await fill(dlg, { code: 'BRV', name: 'Bereavement Claim' });
  await choose(page, dlg, 'calculation', 'Dependant Fund');
  await choose(page, dlg, 'fundId', 'NAVIP'); // the NAVIP fund has no Dependant Fund type yet: one of each a fund
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await main(page).getByRole('button', { name: 'Discharge Claim', exact: true }).click();
  dlg = dialog(page);
  await settle(dlg);
  await press(dlg, 'Change');
  dlg = dialog(page);
  await dlg.locator('input[name="name"]').waitFor();
  await settle(dlg);
  await fill(dlg, { name: 'Discharge on Leaving' });
  await press(dlg, 'Send for Approval');
  await toast(page, 'Sent for approval.');
  await waits(enter, 'changes').waitFor();
  same(await main(page).locator('[data-waits="types"], [data-waits="changes"]').getByRole('button', { name: 'Approve' }).count(), 0, 'types: whoever entered a type or a change is not offered its approval');
  await go(approve, 'claims/types?tab=types');
  await yes('types', 'Claim type approved.');
  await yes('changes', 'Claim type changed.');
  const now = (await approve.api(`${API}/types`)).data.types;
  const [brv, dis] = [now.find((t) => t.code === 'BRV'), now.find((t) => t.code === 'DIS')];
  same([brv && brv.status, dis && dis.name].join(), 'approved,Discharge on Leaving', 'types: a new claim type and a change, each approved by another');
  await shot(approve, 'claim-types');
  await Promise.all([enter.done('types, accountant'), approve.done('types, approver')]);
}

async function navip() {
  const who = await person('accountant');
  const { page } = who;
  const totalsOf = async () => (await who.api('/api/claims/navip/report?batch=NAV-2612&page=1')).meta.totals;
  await go(who, 'navip?batch=NAV-2612');
  await page.waitForFunction(() => document.querySelectorAll('#app-main tbody tr').length === 6);
  check(true, 'navip: batch NAV-2612 lists its six records');
  const before = await totalsOf();
  await go(who, 'navip/schedule');
  let totals = main(page).locator('[data-navip-report] [data-totals]');
  await totals.waitFor();
  const said = (await totals.innerText()).replace(/\s+/g, ' ');
  check(await totals.getAttribute('data-totals') === before.total && [before.sum, before.addition, before.total].every((t) => said.includes(naira(t))), 'navip: the report of the batch shows its premiums, addition and total', `${said} against ${JSON.stringify(before)}`);
  await press(main(page), 'Print');
  await pdfShown(who, 'navip: the schedule of the batch prints');

  // a record's dates: the lower rank given a year earlier. The record of the member who died: the earlier dates of the others
  // are before the first Pay Per-Rank, where a month counts at nothing, and their claims are other lanes'
  const m = demo.death;
  const n = (await who.api(`${API}/navip/${m.member_id}`)).data;
  await go(who, `navip/${m.member_id}`);
  await main(page).locator('[data-navip="record"]').waitFor();
  const was = await main(page).locator('[data-due]').first().getAttribute('data-due');
  const lower = n.record.ranks[0];
  const dlg = await form(who, 'Change Dates');
  const box = dlg.locator(`input[name="rank-${lower.rankId}"]`);
  const [d, mo, y] = (await box.inputValue()).split('/');
  await box.fill(`${d}/${mo}/${Number.parseInt(y, 10) - 1}`);
  await press(dlg, 'Save');
  await toast(page, 'Navip record changed. What it was is kept in its history.');
  await main(page).locator('[data-history="1"]').waitFor();
  await page.waitForFunction((old) => { const d = document.querySelector('#app-main [data-due]'); return d && d.dataset.due !== old; }, was);
  const now = await main(page).locator('[data-due]').first().getAttribute('data-due');
  check(money.parse(now) > money.parse(was), 'navip: saved, its history has what it was, and the schedule works out more', `${was} to ${now}`);
  await shot(who, 'navip-record');
  const after = await totalsOf();
  same(money.parse(after.total) - money.parse(before.total), money.parse(now) - money.parse(was), 'navip: the batch comes to more by as much');
  await go(who, 'navip/schedule');
  totals = main(page).locator('[data-navip-report] [data-totals]');
  await totals.waitFor();
  same(await totals.getAttribute('data-totals'), after.total, 'navip: and the report says so');

  // by date: the records entered between two dates
  await tab(who, 'Claim Report By Date');
  await main(page).locator('[data-navip-report] h2').filter({ hasText: 'Schedule of Payment for NAVIP Beneficiaries' }).waitFor();
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const byDate = await who.api(`/api/claims/navip/report?from=${iso.slice(0, 4)}-01-01&to=${iso}&page=1`);
  await main(page).locator('[data-navip-report] [data-totals]').waitFor();
  same(await main(page).locator('[data-navip-report] [data-totals]').getAttribute('data-totals'), byDate.meta.totals.total, 'navip: by date, the records entered this year and their total');
  await press(main(page), 'Print');
  await pdfShown(who, 'navip: the schedule by date prints');
  await who.done('navip');
}

async function lists() {
  const who = await person('auditor');
  const { page } = who;
  const dependant = demo.dependant;
  // Claim Report By Date: the Dependant Fund claims of the first twenty days of December
  await go(who, `claims/reports?type=${demo.types.DPF}&from=2026-12-01&to=2026-12-20`);
  await main(page).locator('[data-claim-report] [data-totals]').waitFor();
  same(await main(page).locator('[data-claim-report] tbody tr').count(), 1, 'lists: By Date, one Dependant Fund claim in those days');
  check((await main(page).locator('[data-claim-report] [data-totals]').innerText()).includes(naira(dependant.due)), 'lists: and its total', await main(page).locator('[data-claim-report] [data-totals]').innerText());
  await press(main(page), 'Print');
  await pdfShown(who, 'lists: By Date prints');
  let got = await downloaded(who, () => press(main(page), 'Excel'));
  check(/schedule-of-payment-for-dependant-fund-claim-beneficiaries.*\.xlsx$/.test(got.name), 'lists: and comes in Excel', got.name);
  // Claim Report By Personnel
  await go(who, `claims/reports?report=member&member=${demo.paid.member_id}`);
  await main(page).locator('[data-claim-report] [data-totals]').waitFor();
  check((await main(page).locator('[data-claim-report] tbody tr').count()) >= 1 && (await main(page).locator('[data-claim-report] [data-totals]').innerText()).includes(naira(demo.paid.due)), 'lists: By Personnel, the member’s claim and its total');
  await press(main(page), 'Print');
  await pdfShown(who, 'lists: By Personnel prints');
  got = await downloaded(who, () => press(main(page), 'Excel'));
  const personnel = new ExcelJS.Workbook();
  await personnel.xlsx.readFile(got.file);
  check(/claim-report-by-personnel.*\.xlsx$/.test(got.name) && personnel.worksheets[0].getSheetValues().flat().map((v) => String(v ?? '')).includes(demo.paid.number), 'lists: and comes in Excel, with the claim', got.name);
  // the register
  await go(who, 'claims?tab=closed');
  await row(who, demo.rejected.service_number).waitFor();
  await press(main(page), 'Print List');
  await pdfShown(who, 'lists: the register prints');
  got = await downloaded(who, () => press(main(page), 'Download Excel'));
  const sheet = new ExcelJS.Workbook();
  await sheet.xlsx.readFile(got.file);
  const text = sheet.worksheets[0].getSheetValues().flat().map((v) => String(v ?? '')).join('|');
  check(/claim-application.*\.xlsx$/.test(got.name) && text.includes(demo.rejected.service_number), 'lists: and comes in Excel with the rows shown', got.name);
  // a claim's papers
  await openIt(who, dependant.id, 'waiting');
  await press(main(page), 'Calculation');
  await pdfShown(who, 'lists: a claim’s Calculation opens as a PDF');
  await press(main(page), 'Voucher');
  await pdfShown(who, 'lists: and its Voucher');
  await who.done('lists');
}

async function people() {
  const auditor = await person('auditor');
  const { page } = auditor;
  const NOT_FOR_VIEWERS = /^(Claim Application|Claim Application Upload|Claim Application Approval|Claim Approval|Approve|Reject|Approve and Post|Approve the Reversal|Claim Reversal|New Amounts|New Claim Type|Choose Accounts|Change|Create Navip Record|Change Dates|Make the Claim|Enter the Dates|Send for Approval)$/;
  const offered = [];
  const look = async (address, name) => { const list = await main(page).getByRole('button').allInnerTexts(); list.map((t) => t.trim()).filter((t) => NOT_FOR_VIEWERS.test(t)).forEach((t) => offered.push(`${name}: ${t}`)); };
  for (const address of ['claims', 'claims/payments', 'claims/types', 'claims/types?tab=types', 'claims/types?tab=accounts', 'claims/reports', `claims/${demo.death.id}`, 'navip', 'navip/schedule', 'navip/amounts', `navip/${demo.death.member_id}`]) {
    await go(auditor, address);
    await look(address, address);
  }
  check(!offered.length, 'people: the auditor sees every claims page, and nothing to add or approve', offered.join('; '));
  await go(auditor, `members/${demo.paid.member_id}`);
  await tab(auditor, 'Claims');
  await main(page).locator('[data-member-claims]').getByText(demo.paid.number).first().waitFor();
  check(true, 'people: a member’s Claims tab has the claim');
  for (const [typed, route, selected] of [['Claim Application', '#claims', 'Claim Approval'], ['Navip Claim Report By Date', '#navip/schedule', 'Claim Report By Date'], ['Personel Claim', '#claims/reports', 'Claim Report By Personnel'], ['Payperrank Navip', '#navip/amounts', null]]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offer = page.locator('#palette-results [role="option"]').first();
    await offer.waitFor();
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offer.click();
    await page.waitForFunction((to) => window.location.hash.split('?')[0] === to && !document.querySelector('#app-main h1[data-before]'), route);
    await drawn(page);
    if (selected) await main(page).getByRole('tab', { name: new RegExp(`^${selected}`), selected: true }).waitFor();
  }
  check(true, 'people: Search Screens finds Claim Application and Navip Claim Report By Date by their old names, and opens them');
  await auditor.done('people, auditor');

  const approve = await person('approver', { viewport: PHONE });
  await go(approve, 'dashboard');
  await main(approve.page).locator('a[href^="#claims"]').first().waitFor({ state: 'attached' });
  check(true, 'people: what waits in Claims is on the approver’s Dashboard');
  await approve.done('people, approver');

  const school = await person('school', { fund: null, expected: ['403'] });
  await school.page.goto(`${BASE}/app.html#claims`);
  await visible(main(school.page), 'You Do Not Have Access to This Page').waitFor();
  const { call } = H(school);
  const asked = await Promise.all([['GET', ''], ['GET', '/overview'], ['GET', `/${demo.paid.id}`], ['GET', '/payments'], ['GET', '/types'], ['GET', '/reports?report=member'], ['GET', '/navip'], ['GET', '/navip/report?batch=NAV-2612'], ['POST', ''], ['POST', '/payments'], ['POST', `/${demo.paid.id}/approve`]].map(([m, u]) => call(m, `${API}${u}`, m === 'POST' ? {} : undefined)));
  check(asked.every((r) => r.status === 403), 'people: a role without claims is refused by the page and by the server', asked.map((r) => r.status).join());
  await school.done('people, school');
}

async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme });
  const { page } = who;
  const wide = [];
  const fits = async (name) => { if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, name.replace(/\W+/g, '-').toLowerCase()); };
  const record = demo.inPayment;
  for (const [address, title, buttons] of [
    ['claims', 'Claim Application', ['Claim Application', 'Claim Application Upload']], ['claims?tab=all', 'Claim Application', []], ['claims/payments', 'Claim Application Approval', []],
    ['claims/types', 'Claim Type', []], ['claims/types?tab=types', 'Claim Type', []], ['claims/types?tab=accounts', 'Claim Type', []],
    ['claims/reports', 'Claim Report', []], ['claims/reports?report=member', 'Claim Report', []], [`claims/${demo.dependant.id}`, null, []],
    ['navip', 'Navip', []], ['navip/schedule', 'Navip Report', []], ['navip/schedule?by=date', 'Navip Report', []], ['navip/amounts', 'Navip Pay Per-Rank', []], [`navip/${record.member_id}`, `Navip · ${record.full_name}`, ['Change Dates']],
  ]) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (title && h1 !== title) wide.push(`${address} is headed ${h1}`);
    await fits(address);
    for (const name of buttons) {
      const dlg = await form(who, name);
      await fits(`${address} dialog ${name}`);
      await dlg.getByRole('button', { name: 'Close' }).first().click();
      await dlg.waitFor({ state: 'detached' });
    }
  }
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: every claims and Navip page, a claim, a record and three forms open and fit`, wide.join('; '));
  await who.done(label);
}

const LANES = {
  paid, waiting, new: fresh, upload, types, navip, lists, people,
  pages: () => Promise.all([pages(DESKTOP, 'light'), pages(DESKTOP, 'dark'), pages(PHONE, 'light'), pages(PHONE, 'dark')]),
};

/** What demo:claims made, as the lanes need it. */
async function readDemo() {
  const claims = await onServer(`SELECT c.id, c.number, c.status, c.reason, c.due, c.member_id, t.code, m.service_number, m.full_name FROM ${ofDb('claims')} c JOIN ${ofDb('claim_types')} t ON t.id = c.type_id JOIN ${ofDb('members')} m ON m.id = c.member_id ORDER BY c.id`);
  const pick = (fn, what) => { const c = claims.find(fn); if (!c) throw new Error(`demo:claims made no ${what}.`); return c; };
  const types = Object.fromEntries((await onServer(`SELECT id, code FROM ${ofDb('claim_types')}`)).map((t) => [t.code, t.id]));
  const [leaver] = await onServer(`SELECT m.id, m.service_number, m.full_name FROM ${ofDb('navip_records')} r JOIN ${ofDb('members')} m ON m.id = r.member_id WHERE NOT EXISTS (SELECT 1 FROM ${ofDb('claims')} c WHERE c.member_id = m.id) ORDER BY m.id LIMIT 1`);
  // a member with a child named on payroll, with no claim, of a rank the Dependant Fund pays
  const [parent] = await onServer(`SELECT m.id, m.service_number, f.first_name AS child FROM ${ofDb('members')} m JOIN ${ofDb('member_family')} f ON f.member_id = m.id AND f.kind = 'child' AND f.first_name IS NOT NULL JOIN ${ofDb('ref_rank')} r ON r.id = m.rank_id AND r.name <> 'Retired' WHERE m.status = 'active' AND NOT EXISTS (SELECT 1 FROM ${ofDb('claims')} c WHERE c.member_id = m.id) ORDER BY m.id LIMIT 1`);
  if (!leaver || !parent) throw new Error('demo:claims left no member with a record and no claim, or no parent without a claim.');
  return {
    types, leaver, parent,
    paid: pick((c) => c.status === 'paid', 'paid claim'),
    inPayment: pick((c) => c.status === 'paying', 'claim in a payment'),
    approved: pick((c) => c.status === 'approved' && c.code === 'NVP', 'approved NAVIP claim'),
    waiting: pick((c) => c.status === 'waiting' && c.code === 'NVP' && c.reason === 'Retirement', 'waiting NAVIP claim'),
    death: pick((c) => c.status === 'waiting' && c.reason === 'Death of the member', 'claim on a death'),
    dependant: pick((c) => c.status === 'waiting' && c.code === 'DPF', 'waiting Dependant Fund claim'),
    rejected: pick((c) => c.status === 'rejected', 'rejected claim'),
    discharge: pick((c) => c.status === 'waiting' && c.code === 'DIS', 'waiting Discharge'),
  };
}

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
    run(['scripts/dev/demo-claims.js']);
    demo = await readDemo();
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'auditor', 'school');
    browser = await chromium.launch();
    const ended = (name, lane) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/claims-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
    });
    await Promise.all(Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name)).map(([name, lane]) => ended(name, lane)));
    if (SHOTS && failures) await Promise.all(browser.contexts().flatMap((c, i) => c.pages().map((p, n) => p.screenshot({ path: path.join(SHOTS, `failed-${i}-${n}.png`) }).catch(() => {}))));
    for (const [script, name] of [['scripts/claims-check.js', 'claims:check finds no differences between the claims and the ledger'], ['scripts/ledger-check.js', 'ledger:check finds every balance agrees with the journal']]) {
      const found = run([script]);
      check(/no differences/.test(found), name, found);
    }
  } finally {
    if (browser) await browser.close();
    if (twoStep) await twoStep.close();
    if (server) { server.removeAllListeners('exit'); server.kill(); }
    for (const sql of [DATABASE, PAYROLL, ...CLASSES.map((c) => `${PAYROLL}_${c}`)].map((name) => `DROP DATABASE IF EXISTS \`${name}\``).concat(`DROP USER IF EXISTS '${READER}'@'%'`)) await onServer(sql);
  }
  const seconds = Math.round((Date.now() - STARTED) / 100) / 10;
  check(seconds <= 300, 'the walk-through runs within 5 minutes', `${seconds} s`);
  if (failures) console.log(`\nThe server refused:\n  ${refusals.join('\n  ')}`);
  console.log(`\n${passes} passed, ${failures} failed\nTotal time: ${seconds} s`);
  process.exit(failures ? 1 : 0);
}

walk().catch((err) => { console.error(err); process.exit(1); });
