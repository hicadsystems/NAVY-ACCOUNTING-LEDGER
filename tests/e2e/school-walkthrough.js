#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the School's records, as the people who use them. Uses the Playwright installed on the machine (not a
 * project dependency):
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/school-walkthrough.js
 *
 * It needs only MySQL and .env: it makes its own database (<DB_NAME>_wt_school) and its own made-up payroll, fills both
 * (demo:books, demo:members, demo:school), starts its own server on SCHOOL_PORT (3042), and drops all of it at the end.
 * ONLY=students,setup runs some of the lanes; SHOTS=<dir> saves pictures. Browser errors fail the run, and so does a run
 * over 5 minutes.
 *
 * Lanes, side by side, each on students of its own:
 *   students   a child of a member that payroll has, and one of a new civilian parent; an edit, leaving and coming back;
 *              the member's own page (desktop light and phone dark)
 *   linking    an old parent name, chosen among the proposals; another found in the register
 *   file       the template; a file with mistakes; the right one; the same one again
 *   setup      a school used at once; a class; a fee; an amount approved by a second person, and one rejected
 *   reports    the overview, the roll and the summary agree; on paper and in Excel
 *   people     who sees what; parents and guardians; Search Screens finds the old names
 *   pages      every page and tab at 1440 and 390 px, light and dark: no browser error, nothing wider than the screen
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });
const DATABASE = `${(process.env.DB_NAME || 'navy_ledger').slice(0, 30)}_wt_school`;
if (!/^[a-z0-9_]+$/i.test(DATABASE)) throw new Error('The database name has a character it may not have.');
process.env.DB_NAME = DATABASE; // before anything of src/ is read
// a payroll of its own, made up, with a login of its own that can only read it
const PAYROLL = `${DATABASE}_payroll_made_up`;
const READER = 'wt_school_reader';
Object.assign(process.env, { PAYROLL_DB_HOST: '127.0.0.1', PAYROLL_DB_PORT: process.env.DB_PORT || '3306', PAYROLL_DB_NAME: PAYROLL, PAYROLL_DB_USER: READER, PAYROLL_DB_PASSWORD: crypto.randomBytes(18).toString('base64url') });
const mysql = require('mysql2/promise');
const { chromium } = require('playwright');

const PORT = process.env.SCHOOL_PORT || '3042';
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

const S = '/api/school';
const studentOf = async (who, reg) => (await who.api(`${S}/students?q=${encodeURIComponent(reg)}&tab=current`)).data[0];
const fillIn = async (scope, values) => { for (const [name, value] of Object.entries(values)) await scope.locator(`input[name="${name}"]:visible`).first().fill(value); };
const opened = async (page, title) => { const dlg = dialog(page); await dlg.getByRole('heading', { name: title }).first().waitFor(); await settle(dlg); return dlg; };
/** Types in a box that finds one of many, and takes the first match. */
async function find(page, scope, name, text) {
  await scope.locator(`input[name="${name}"]`).fill(text);
  await page.locator('[role="listbox"] [role="option"]').filter({ hasText: text }).first().click();
}

async function students(viewport, theme, n) {
  const label = `students, ${viewport.width} px`;
  const who = await person('school', { viewport, theme, fund: null, expected: ['400', '409', '422'] });
  const { page } = who;
  // a member with a child of payroll's who is not in the school yet
  const admin = await person('admin', { fund: null });
  let member = null;
  const skip = [n];
  for (const m of (await admin.api('/api/members?tab=active&page=2')).data) {
    const f = (await admin.api(`${S}/members/${m.id}/children`)).data;
    const free = f.children.filter((c) => !c.studentId && c.birthDate > '2009-01-01' && c.birthDate < '2022-01-01');
    if (free.length && !skip.shift()) { member = { ...m, child: free[0] }; break; }
  }
  await admin.context.close();

  await go(who, 'school/students');
  await press(main(page), 'New Student');
  let form = await opened(page, 'New Student');
  await press(form, 'Save Student');
  await visible(form, 'Registration number is required.').waitFor();
  check(true, `${label}: a mistake is told beside its box`);
  await find(page, form, 'memberId', member.serviceNumber);
  const day = member.child.birthDate.split('-').reverse().join('/');
  await form.locator(`[data-children] label:has(input[value="${member.child.key}"])`).click();
  same(await form.locator('input[name="birthDate"]').inputValue(), day, `${label}: payroll’s date of birth is filled in`);
  check(await form.locator('input[name="birthDate"]').isDisabled(), `${label}: and is not typed here`);
  await shot(who, 'student-form');
  const reg = `WT/${n}`;
  await fillIn(form, { regNumber: reg, firstName: `Example${['A', 'B'][n]}` });
  await choose(page, form, 'gender', 'Female');
  await choose(page, form, 'schoolId', 'NNSS Ojo');
  await choose(page, form, 'classId', 'JSS 1');
  await press(form, 'Save Student');
  await toast(page, 'saved.');
  await page.waitForURL(/#school\/students\/\d+/);
  await visible(main(page), reg).waitFor();
  await visible(main(page), member.serviceNumber).waitFor();
  await shot(who, 'student');
  const id = (/students\/(\d+)/.exec(page.url()) || [])[1];

  // an edit, with nothing changed and then something
  await press(main(page), 'Edit');
  form = await opened(page, /^Edit/);
  await visible(form, 'Which child?').waitFor();
  check(await form.locator('input[name="regNumber"]').isDisabled(), `${label}: a registration number is never changed`);
  await press(form, 'Save Changes');
  await toast(page, 'Nothing was changed.');
  await choose(page, form, 'classId', 'JSS 2');
  await press(form, 'Save Changes');
  await toast(page, 'Changes saved');
  await tab(who, 'History');
  await visible(main(page), 'Class: JSS 1 to JSS 2').waitFor();
  check(true, `${label}: the history says what changed`);

  // leaving, and coming back
  await press(main(page), 'Change Status');
  form = await opened(page, 'Student Has Left');
  await choose(page, form, 'reason', 'Suspended');
  await press(form, 'Change Status');
  await toast(page, 'Status changed');
  await visible(main(page), 'Inactive').waitFor();
  await press(main(page), 'Change Status');
  form = await opened(page, 'Take the Student Back');
  await fillIn(form, { reason: 'Example reason' });
  await press(form, 'Change Status');
  await toast(page, 'Status changed');
  await visible(main(page), 'Status changed from Inactive to Active').waitFor();
  same((await who.api(`${S}/students/${id}`)).data.history.length, 4, `${label}: every step is in the history`);
  await shot(who, 'history');

  // the member's own page has the child, and leads back
  await go(who, `members/${member.id}`);
  await tab(who, 'School');
  await visible(main(page), 'Children in the School').waitFor();
  await shot(who, 'member-school');
  await main(page).locator(`a[href="#school/students/${id}"]`).locator('visible=true').first().click();
  await visible(main(page), reg).waitFor();
  check(true, `${label}: the member’s page and the student’s lead to each other`);

  // a new civilian parent, entered with the child
  await go(who, 'school/students');
  await press(main(page), 'New Student');
  form = await opened(page, 'New Student');
  await form.locator('input[name="parentKind"][value="civilian"]').check();
  await form.locator('input[name="newParent"]').check();
  await fillIn(form, { 'parent.surname': `Sample${['A', 'B'][n]}`, 'parent.otherNames': 'Ngozi', 'parent.phone': '08000009000', regNumber: `WT/C${n}`, surname: `Sample${['A', 'B'][n]}`, firstName: 'Kola', birthDate: '9/3/2017' });
  await choose(page, form, 'parent.relationshipId', 'Mother');
  await choose(page, form, 'gender', 'Male');
  await choose(page, form, 'schoolId', 'NNPS Onne');
  await choose(page, form, 'classId', 'Primary 3');
  await press(form, 'Save Student');
  await toast(page, 'saved.');
  await page.waitForURL(/#school\/students\/\d+/);
  const s = await studentOf(who, `WT/C${n}`);
  same([s.parentStatus, s.parentName, s.birthDate].join(), `Civilians,Sample${['A', 'B'][n]} Ngozi,2017-03-09`, `${label}: a civilian parent is entered once, with the child`);
  await who.done(label);
}

async function linking() {
  const who = await person('school', { fund: null, expected: ['422'] });
  const { page } = who;
  await go(who, 'school/students');
  await tab(who, 'To Link');
  await visible(main(page), 'Surname and another name').waitFor();
  await shot(who, 'to-link');
  const { data } = await who.api(`${S}/students/${(await studentOf(who, 'SWS-900')).id}/proposals`);
  let dlg = await open(who, 'SWS-900');
  await visible(dlg, 'Old Record Says').waitFor();
  await press(dlg, 'Link Parent');
  await toast(page, 'Choose who the parent is.');
  await shot(who, 'who-is-the-parent');
  await dlg.locator('input[name="link"]').first().check();
  await press(dlg, 'Link Parent');
  await toast(page, 'Parent linked.');
  same((await studentOf(who, 'SWS-900')).parentName, data.rows[0].name, 'linking: the one chosen is the parent');
  // nobody by that name: another member
  dlg = await open(who, 'SWS-903');
  await visible(dlg, 'No member and no civilian parent has that name.').waitFor();
  await dlg.locator('input[value="member"]').check();
  await find(page, dlg, 'memberId', 'NN/90003');
  await press(dlg, 'Link Parent');
  await toast(page, 'Parent linked.');
  same((await Promise.all(['SWS-900', 'SWS-903'].map(async (reg) => (await who.api(`${S}/students?tab=link&q=${reg}`)).meta.total))).join(), '0,0', 'linking: neither waits any more');
  await who.done('linking');
}

async function fileLane() {
  const who = await person('school', { fund: null, expected: ['422'] });
  const { page } = who;
  const excel = require('../../src/shared/excel');
  const HEAD = ['Reg_Number', 'Surname', 'FirstName', 'MiddleName', 'Sex', 'Age', 'ClassCategory', 'ParentalStatus', 'SchoolCode', 'CommencementDate', 'Class', 'PhoneNumber', 'Email'];
  const book = async (name, rows) => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await excel.buildListWorkbook('Students', HEAD.map((header) => ({ key: header, header })), rows)) });
  const line = (reg, over = {}) => ({ Reg_Number: reg, Surname: 'Example', FirstName: 'Efe', Sex: 'F', Age: 12, ParentalStatus: 'RATING', SchoolCode: 'NNSS Okura', CommencementDate: '08/09/2025', Class: 'JSS 1', ...over });
  await go(who, 'school/students');
  await press(main(page), 'New Student Upload');
  let dlg = await opened(page, 'New Student Upload');
  const [template] = await Promise.all([page.waitForEvent('download'), press(dlg, 'Download Template')]);
  same(template.suggestedFilename(), 'NAVY-LEDGER_student-upload_template.xlsx', 'file: the template is downloaded');
  await dlg.locator('#students-file').setInputFiles(await book('mistakes.xlsx', [line('FL/1'), line('FL/1', { Sex: '' }), line('SWS-1001'), line('FL/3', { SchoolCode: 'NNPS Onitsha', Age: 'ten' })]));
  await page.getByText('3 rows with mistakes.').waitFor();
  dlg = dialog(page);
  await visible(dlg, 'No school is called NNPS Onitsha.').waitFor();
  await shot(who, 'upload-mistakes');
  check(!(await dlg.getByRole('button', { name: /^Save/ }).count()), 'file: with a mistake nothing can be saved');
  await press(dlg, 'Choose Another File');
  const good = [line('FL/1'), line('FL/2', { FirstName: 'Ayo', Sex: 'M', ParentalStatus: 'Ratings' })];
  await page.locator('#students-file').setInputFiles(await book('right.xlsx', good));
  await page.getByText('No mistakes.').waitFor();
  await press(dialog(page), 'Save 2 Students');
  await toast(page, '2 students saved.');
  await visible(main(page), 'FL/1').waitFor();
  check(true, 'file: they wait under To Link');
  await press(main(page), 'New Student Upload');
  await opened(page, 'New Student Upload');
  await page.locator('#students-file').setInputFiles(await book('right.xlsx', good));
  await page.getByText('2 rows with mistakes.').waitFor();
  check(true, 'file: the same file again adds nothing');
  await who.done('file');
}

async function setupLane() {
  const [enter, approve] = await Promise.all([person('school', { fund: null, expected: ['409', '422'] }), person('approver', { fund: null })]);
  const { page } = enter;
  await go(enter, 'school/admin?tab=schools');
  await press(main(page), 'Add New School');
  let form = await opened(page, 'Add New School');
  await fillIn(form, { code: 'S01', name: 'NNSS Example', address: '1 Demo Road', city: 'Ojo' });
  await choose(page, form, 'stateId', 'Lagos');
  await choose(page, form, 'level', 'Secondary');
  await press(form, 'Save');
  await visible(form, 'Another school has this code.').waitFor();
  await fillIn(form, { code: 'S90' });
  await press(form, 'Save');
  await toast(page, 'School added.');
  await row(enter, 'NNSS Example').waitFor();
  await shot(enter, 'schools');
  await go(enter, 'school/students');
  await press(main(page), 'New Student');
  form = await opened(page, 'New Student');
  await choose(page, form, 'schoolId', 'NNSS Example');
  check(true, 'setup: a school added is used at once');
  await press(form, 'Cancel');

  await go(enter, 'school/admin?tab=schools');
  await tab(enter, 'Class');
  await press(main(page), 'New Class');
  form = await opened(page, 'New Class');
  await fillIn(form, { name: 'Nursery 3', position: '7' });
  await choose(page, form, 'level', 'Primary');
  await press(form, 'Save');
  await toast(page, 'Class saved.');
  await visible(main(page), 'Nursery 3').waitFor();
  await tab(enter, 'School Fee');
  await choose(page, main(page), 'term', 'Second Term');
  await visible(main(page), '2 groups have no fee').waitFor();
  await main(page).getByRole('button', { name: 'Add Primary Civilians Boarding' }).locator('visible=true').first().click();
  form = await opened(page, 'Add New School Fee');
  await fillIn(form, { amount: '98,000.50' });
  await press(form, 'Save');
  await toast(page, 'School fee saved.');
  await visible(main(page), '98,000.50').waitFor();
  await visible(main(page), '1 group has no fee').waitFor();
  check(true, 'setup: a missing fee is told until it is set');
  await shot(enter, 'fees');

  // one amount waits already, from the demo; the claim sum joins it
  await tab(enter, 'Amounts');
  await press(main(page), 'New Amounts');
  form = await opened(page, 'New Amounts');
  await choose(page, form, 'from', /\d{4}/);
  await fillIn(form, { primary: '250000', secondary: '500000' });
  await press(form, 'Send for Approval');
  await toast(page, 'New amounts sent for approval.');
  check(!(await main(page).getByRole('button', { name: 'Approve' }).count()), 'setup: who entered them has no button to approve');
  await go(approve, 'school/admin?tab=schools');
  await tab(approve, 'Amounts');
  const waiting = (kind) => main(approve.page).locator(`[data-waiting="${kind}"]`);
  await waiting('claim').waitFor();
  await shot(approve, 'amounts');
  await approveAs(approve, waiting('claim'), 'New amounts approved.');
  await waiting('claim').waitFor({ state: 'detached' });
  await reject(approve, waiting('charge'), 'Reject', 'Not agreed yet', 'Amounts rejected.');
  await visible(main(approve.page), 'Not agreed yet').waitFor();
  const { sets } = (await approve.api(`${S}/amounts`)).data;
  same(sets.map((a) => `${a.kind} ${a.primary} ${a.state}`).sort().join('; '), 'charge 500.00 in-force; charge 750.00 rejected; claim 200000.00 in-force; claim 250000.00 to-come', 'setup: the amounts in force stay until the month comes');
  await approve.done('setup, the approver');
  await enter.done('setup');
}

async function reports() {
  const who = await person('auditor', { fund: null });
  const { page } = who;
  await go(who, 'school/reports');
  await row(who, 'SWS-').waitFor();
  await choose(page, main(page), 'parentStatus', 'Civilians');
  await main(page).getByText(/^\d+ students?$/).locator('visible=true').first().waitFor();
  await press(main(page), 'Print');
  await pdfShown(who, 'reports: the Nominal Roll opens as a PDF');
  const [file] = await Promise.all([page.waitForEvent('download'), press(main(page), 'Export to Excel')]);
  check(/nominal-roll.*\.xlsx$/.test(file.suggestedFilename()), 'reports: and is downloaded as Excel', file.suggestedFilename());
  await tab(who, 'School Summary Reports');
  await visible(main(page), 'NNSS (Secondary)').waitFor();
  await press(main(page), 'Print');
  await pdfShown(who, 'reports: the School Summary opens as a PDF');
  await go(who, 'school/students');
  await press(main(page), 'Print List');
  await pdfShown(who, 'reports: the list of students opens as a PDF');
  check(!(await main(page).getByRole('button', { name: /^New/ }).count()), 'reports: an auditor adds nothing');
  await go(who, 'school/admin?tab=schools');
  await press(main(page), 'Export to PDF');
  await pdfShown(who, 'reports: the schools open as a PDF');
  await tab(who, 'School Fee');
  await press(main(page), 'Print');
  await pdfShown(who, 'reports: the school fees open as a PDF');
  await go(who, 'school');
  await visible(main(page), 'By Parental Status').waitFor();
  const o = (await who.api(`${S}/overview`)).data;
  const sum = (rows) => rows.reduce((n, r) => n + r.students, 0);
  check(sum(o.schools) === sum(o.levels) && sum(o.schools) === sum(o.parents), 'reports: the counts by school, level and parent agree', JSON.stringify([sum(o.schools), sum(o.levels), sum(o.parents)]));
  await who.done('reports');
}

async function people() {
  const who = await person('school', { fund: null, expected: ['409'] });
  const { page } = who;
  await go(who, 'school/students');
  await tab(who, 'Parent');
  await main(page).locator('tbody tr').filter({ hasText: 'Civilian' }).first().click();
  let form = dialog(page);
  await settle(form);
  await visible(form, 'Students: ').waitFor();
  await fillIn(form, { address: '9 Changed Street' });
  await press(form, 'Save Changes');
  await toast(page, 'saved.');
  await visible(main(page), '9 Changed Street').waitFor();
  check(true, 'people: a civilian parent’s details change');
  await main(page).locator('tbody tr').filter({ hasText: 'Military' }).first().click();
  await page.waitForURL(/#members\/\d+/);
  await visible(main(page), 'Children in the School').waitFor();
  check(true, 'people: a military parent opens on the member’s page');
  await go(who, 'school/students');
  await tab(who, 'Guardian');
  await row(who, 'Aunt').waitFor();
  await press(main(page), 'Add New Guardian');
  form = await opened(page, 'Add New Guardian');
  await fillIn(form, { surname: 'Example', otherNames: 'Bisi', phone: '08000009100' });
  await choose(page, form, 'relationshipId', 'Aunt');
  await press(form, 'Save');
  await toast(page, 'Example Bisi saved.');
  // the old names
  for (const [typed, title, address] of [['Student Batch Upload', 'New Student Upload', 'school/students'], ['Nominal Role', 'Nominal Roll', 'school/reports'], ['School Fees Static Table', 'School Fee', 'school/admin']]) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search screens' }).fill(typed);
    const offered = page.locator('#palette-results [role="option"]').first();
    await offered.filter({ hasText: title }).waitFor();
    // the page in view is marked: the next search waits until the page chosen has taken its place
    await page.evaluate(() => { document.querySelector('#app-main h1').dataset.before = '1'; });
    await offered.click();
    await page.waitForFunction((hash) => window.location.hash === `#${hash}` && !document.querySelector('#app-main h1[data-before]'), address);
    await drawn(page);
    if (typed === 'Student Batch Upload') { await opened(page, 'New Student Upload'); await press(dialog(page), 'Cancel'); }
  }
  check(true, 'people: Search Screens finds the old names');
  await who.done('people, the school');
  const other = await person('loans', { fund: null, expected: ['403'] });
  await other.page.goto(`${BASE}/app.html#dashboard`);
  await drawn(other.page);
  check(!(await other.page.locator('a[href^="#school"]').count()), 'people: who has nothing to do with the school does not see it');
  same((await other.api(`${S}/students`)).error.code, 'FORBIDDEN', 'people: nor reads it');
  await other.context.close();
}

const PAGES = [['school', 'School Overview'], ['school/students', 'Student Records'], ['school/admin', 'School Administration'], ['school/reports', 'School Reports']];
const TABS = { 'school/students': ['Former Students', 'Parent', 'Guardian', 'To Link'], 'school/admin': ['Class', 'School Fee', 'Amounts', 'Accounts'], 'school/reports': ['School Summary Reports'] };
async function pages(viewport, theme) {
  const who = await person('admin', { viewport, theme, fund: null });
  const { page } = who;
  const wide = [];
  let n = 0;
  const fits = async (name) => { n += 1; await page.waitForFunction(() => !document.querySelector('#app-main').textContent.includes('Loading')); if (!(await noSideScroll(page))) wide.push(`${name} is wider than the screen`); await shot(who, `page-${name.replace(/\W+/g, '-').toLowerCase()}`); };
  for (const [address, title] of PAGES) {
    await go(who, address);
    const h1 = await main(page).locator('h1').first().innerText();
    if (!h1.startsWith(title)) wide.push(`${address} is headed ${h1}`);
    await fits(address);
    for (const name of TABS[address] || []) { await tab(who, name); await fits(`${address} ${name}`); }
  }
  await go(who, `school/students/${(await studentOf(who, 'SWS-1021')).id}`);
  await fits('student');
  await tab(who, 'History');
  await fits('student History');
  const label = `pages, ${viewport.width} px ${theme}`;
  check(!wide.length, `${label}: ${n} pages and tabs open and fit`, wide.join('; '));
  await who.done(label);
}
async function phoneBar() {
  const who = await person('school', { viewport: PHONE, theme: 'light', fund: null });
  await go(who, 'school');
  const bar = (await who.page.locator('#bottom-bar').innerText()).replace(/\s+/g, ' ');
  check(/School/.test(bar), 'pages: School is on the phone’s bar', bar);
  await shot(who, 'phone-bar');
  await who.done('pages, the phone’s bar');
}

const LANES = {
  linking, file: fileLane, setup: setupLane, reports, people,
  students: () => Promise.all([students(DESKTOP, 'light', 0), students(PHONE, 'dark', 1)]),
  pages: () => Promise.all([pages(DESKTOP, 'light'), pages(DESKTOP, 'dark'), pages(PHONE, 'light'), pages(PHONE, 'dark'), phoneBar()]),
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
    run(['scripts/dev/demo-school.js']);
    server = await serve();
    twoStep = require('../../scripts/dev/two-step');
    await twoStep.enrol('admin', 'accountant', 'approver', 'loans', 'school', 'auditor');
    browser = await chromium.launch();
    const lanes = Object.entries(LANES).filter(([name]) => !ONLY || ONLY.includes(name));
    await Promise.all(lanes.map(([name, lane]) => lane().catch(async (err) => {
      check(false, `${name} ran to its end`, `${err.message.split('\n').slice(0, 4).join(' ')} ${(err.stack.match(/school-walkthrough\.js:\d+/g) || []).slice(0, 3).join(' ')}`);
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
