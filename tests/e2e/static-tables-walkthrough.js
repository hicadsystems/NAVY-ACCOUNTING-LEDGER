#!/usr/bin/env node
'use strict';

/*
 * Walk-through of the Static Tables. Uses the Playwright installed on the machine (not a
 * project dependency):
 *
 *   npm run migrate:up && npm run seed          # a fresh demo database
 *   npm start                                   # the app on :3000
 *   NODE_PATH=$(npm root -g) node tests/e2e/static-tables-walkthrough.js
 *
 * BASE changes the address; SHOTS=<dir> saves screenshots there. It reads .env for the database
 * (the environment wins over it), to add throw-away roles and accounts (no table grant, View only,
 * every table grant, one table's grants); it removes them again when it ends.
 * Exits non-zero when a check fails or the run takes over 5 minutes. Browser errors fail the run.
 *
 * For every one of the five tables, as the Administrator, at 1440 and 390 px in light and dark:
 * list, search, add, edit, make inactive, delete a row in use (refused, with where it is used)
 * and delete an unused one, all through the dialogs; each dialog marks its optional fields
 * "(Optional)". Then the Local Government rules, a record that holds an inactive value, the
 * privileges (no grant, a viewer, every table grant, one table's grants), the audit trail, Ctrl K
 * and the Print List of every table.
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { chromium } = require('playwright');
const twoStep = require('../../scripts/dev/two-step');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '';
const ADMIN = { username: 'admin', password: 'Ledger@123' };
const NOGRANT = { username: 'wt.none', password: 'Nothing@123' };
const VIEWER = { username: 'wt.view', password: 'Viewer@123' };
const KEEPER = { username: 'wt.tables', password: 'Tables@123' };
const PARTIAL = { username: 'wt.part', password: 'Partial@123' };
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// the five tables: slug, the Add button's item, the table, the /api/lookups key, and a row another
// record refers to (column on `holder`), to try the in-use refusal
const TABLES = [
  { slug: 'rank', item: 'Rank', tab: 'Rank', table: 'ref_rank', lookup: 'ranks' },
  { slug: 'states', item: 'State', tab: 'States', table: 'ref_state', lookup: 'states', holder: ['ref_local_government', 'state_id'] },
  { slug: 'local-government', item: 'Local Government', tab: 'Local Government', table: 'ref_local_government', lookup: 'localGovernments' },
  { slug: 'relationship', item: 'Relationship', tab: 'Relationship', table: 'ref_relationship', lookup: 'relationships' },
  { slug: 'bank', item: 'Bank', tab: 'Bank', table: 'ref_bank', lookup: 'banks' },
];
// the old system says Create Relationship
const addName = (t) => `${t.slug === 'relationship' ? 'Create' : 'Add'} ${t.item}`;
const NOT_ALLOWED = 'You Do Not Have Access to This Page';

let failures = 0;
let passes = 0;
function check(ok, label, detail = '') {
  if (ok) {
    passes += 1;
    console.log(`  ok    ${label}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? `: ${detail}` : ''}`);
  }
}

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(250); // let a dialog finish opening before the picture
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

/** A browser context in one layout and theme, collecting browser errors. */
async function open(browser, { viewport, theme }) {
  const phone = viewport.width < 700;
  // no service worker: the installable walkthrough, run at the same time, moves a file's time and every open page
  // of this checkout would offer the new version over a dialog's buttons
  const context = await browser.newContext({ viewport, colorScheme: theme, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
  const errors = [];
  // responses the walk-through provokes on purpose (403 without a grant, 404 a deleted row, 409 a row in use, 422 a bad value)
  const expected = new Set([403, 404, 409, 422]);
  context.on('page', (p) => {
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const status = Number((/status of (\d{3})/.exec(m.text()) || [])[1]);
      if (expected.has(status)) return;
      errors.push(`console: ${m.text()}`);
    });
  });
  const page = await context.newPage();
  return { context, page, errors, phone, theme };
}

// the password, then the authenticator code (scripts/dev/two-step.js)
const signIn = (page, who) => twoStep.signIn(page, BASE, who);

const api = (page, method, url, data) => page.evaluate(async ({ method, url, data }) => {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'X-Requested-With': 'navy-ledger', ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  let body = null;
  try { body = await res.json(); } catch (_) { body = null; }
  return { status: res.status, body };
}, { method, url, data });

const dialogOf = (page) => page.locator('#overlay-root [role="dialog"]').last();
// waits for the dialog's opening animation to end (no fixed wait)
const settle = (dlg) => dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));

async function goTable(page, slug) {
  await page.goto(`${BASE}/app.html#tables/${slug}`);
  await page.waitForFunction(() => document.querySelector('#app-main h1') && !document.querySelector('#app-main')?.textContent.includes('Loading'), null, { timeout: 15000 });
  // a row of the table (desktop) or a card (phone) that is on screen
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#app-main table tbody tr, #app-main .desk\\:hidden > div > button, #app-main .desk\\:hidden > div > div')).some((e) => e.offsetParent !== null), null, { timeout: 15000 });
}

/** Rows of the list as the person sees them: the desktop table, or the cards on a phone. */
const listRows = (page, phone) => (phone ? page.locator('#app-main .desk\\:hidden > div > button') : page.locator('#app-main table tbody tr'));

async function rowNames(page, phone) {
  const rows = listRows(page, phone);
  const n = await rows.count();
  const names = [];
  for (let i = 0; i < n; i += 1) {
    if (!phone && (await rows.nth(i).locator('td').count()) < 2) continue; // the empty state
    names.push(phone ? await rows.nth(i).locator('b').first().innerText() : await rows.nth(i).locator('td').nth(1).innerText());
  }
  return names;
}

async function openRowByName(page, phone, name) {
  const rows = listRows(page, phone);
  const n = await rows.count();
  for (let i = 0; i < n; i += 1) {
    if (!phone && (await rows.nth(i).locator('td').count()) < 2) continue;
    const text = phone ? await rows.nth(i).locator('b').first().innerText() : await rows.nth(i).locator('td').nth(1).innerText();
    if (text.trim() === name) {
      await rows.nth(i).click();
      await dialogOf(page).waitFor();
      return true;
    }
  }
  return false;
}

async function search(page, text) {
  const box = page.locator('#app-main input[type="search"]').first();
  await box.fill(text);
  // Enter always asks the server again: wait for that answer, then for the list to draw
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'GET' && /\/api\/tables\/[a-z-]+\?/.test(r.url())),
    box.press('Enter'),
  ]);
  await page.waitForFunction(() => !document.querySelector('#app-main')?.textContent.includes('Loading'), null, { timeout: 10000 });
}

/** Picks an option of a searchable dropdown in the open dialog, by its label or the first one. */
async function choose(page, name, label) {
  const dlg = dialogOf(page);
  await dlg.locator(`.custom-dropdown-wrapper[name="${name}"] input:not(.custom-dropdown-hidden)`).first().click();
  // a named choice may be the empty one ("Any Branch"); the first choice is a real row
  const options = page.locator(label ? '.custom-dropdown-list:visible .custom-dropdown-item' : '.custom-dropdown-list:visible .custom-dropdown-item:not(.cdd-placeholder)');
  await options.first().waitFor();
  if (label) await options.filter({ hasText: label }).first().click();
  else await options.first().click();
}

const dropdownValue = (page, name) => dialogOf(page).locator(`input.custom-dropdown-hidden[name="${name}"]`).inputValue();

// the text of the toast that matches `re` (earlier toasts may still be fading)
async function toastText(page, re) {
  const t = page.locator('#toast-root [role]', { hasText: re }).last();
  await t.waitFor({ timeout: 8000 });
  const text = (await t.innerText()).trim();
  await t.getByRole('button', { name: 'Dismiss' }).click().catch(() => {});
  return text;
}

async function noSideScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

// ---------------------------------------------------------------------------
// Fills the add / edit dialog for a table from its columns (GET .../meta): a name, and a value
// for every other field, as a person would.
// ---------------------------------------------------------------------------
// a code typed in lower case (kept upper case)
const codeFor = (tag, max) => `z${tag}`.slice(0, max || 5);

/** The dialog's labels: a required field has none, every other field (Yes/No aside) says "(Optional)"; no stars. */
async function checkLabels(page, meta, label) {
  const dlg = dialogOf(page);
  const texts = await dlg.locator('[data-field] > label').allInnerTexts();
  const bad = [];
  for (const c of meta.columns) {
    const text = texts.find((t) => t.replace(/ \(Optional\)$/, '').trim() === c.label);
    if (text === undefined) { bad.push(`${c.label}: no label`); continue; }
    const optional = / \(Optional\)$/.test(text);
    if (optional !== (!c.required && c.type !== 'bool')) bad.push(`${c.label}: ${optional ? 'optional' : 'not optional'}`);
  }
  if (texts.some((t) => t.includes('*'))) bad.push('a star');
  check(bad.length === 0, `${label}: the dialog marks its optional fields "(Optional)" and nothing else`, bad.join(', '));
}
async function fillDialog(page, meta, tag) {
  const dlg = dialogOf(page);
  const name = `WT ${meta.item} ${tag}`;
  for (const c of meta.columns) {
    if (c.key === 'name') { await dlg.locator('input[name="name"]').fill(name); continue; }
    // codes are typed in lower case: they are kept upper case
    if (c.type === 'text') await dlg.locator(`input[name="${c.key}"]`).fill(c.key === 'code' ? codeFor(tag, c.max) : 'Test');
    else if (c.type === 'number') await dlg.locator(`input[name="${c.key}"]`).fill('12');
    // Abia by name: another lane's throw-away state must not be picked, it could not be deleted then
    else if (c.type === 'ref' && c.required) await choose(page, c.key, 'Abia');
  }
  return name;
}

// ---------------------------------------------------------------------------
// One table, one layout and theme: the whole cycle through the screens.
// ---------------------------------------------------------------------------
async function tableCycle(ctx, t, tag, inUse, label) {
  const { page, phone } = ctx;
  const meta = (await api(page, 'GET', `/api/tables/${t.slug}/meta`)).body.data;
  await goTable(page, t.slug);

  // list: 25 a page from the server, with a count and no sideways scroll
  const names = await rowNames(page, phone);
  check(names.length > 0 && names.length <= 25, `${label}: list shows rows (${names.length})`);
  await shot(page, `${label.replace(/[ ,()]+/g, '-')}-list`);
  check(await noSideScroll(page), `${label}: the page does not scroll sideways`);
  const wrap = page.locator('#app-main .overflow-x-auto').first();
  if (!phone) check(await wrap.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${label}: the table does not scroll sideways`);
  check(await page.getByRole('button', { name: addName(t) }).first().isVisible(), `${label}: ${addName(t)} shows`);

  // a seeded row, not another lane's throw-away one
  const first = names.find((n) => !n.startsWith('WT '));
  await glance(ctx, t, meta, first, label);

  // search: finds a row by part of its name; a nonsense word finds nothing
  const word = first.split(/\s+/).sort((a, b) => b.length - a.length)[0].slice(0, 6);
  await search(page, word);
  const found = await rowNames(page, phone);
  check(found.length >= 1 && found.some((n) => n.toLowerCase().includes(word.toLowerCase())), `${label}: search "${word}" finds it`, found.join('|'));
  await search(page, 'zzqqxx-none');
  check(await page.locator('#app-main').getByText('Nothing Matches').locator('visible=true').count() > 0, `${label}: a search with no match says so`);
  await search(page, '');

  // add through the dialog
  await page.getByRole('button', { name: addName(t) }).first().click();
  let dlg = dialogOf(page);
  await dlg.waitFor();
  await settle(dlg); // the sheet rises, the dialog settles
  check((await dlg.locator('h2').innerText()).trim() === addName(t), `${label}: the dialog is named as its button`);
  if (phone) {
    const box = await dlg.boundingBox();
    check(Math.abs(box.y + box.height - PHONE.height) < 3 && box.width >= PHONE.width - 1, `${label}: the dialog is a bottom sheet`, JSON.stringify(box));
  } else {
    const box = await dlg.boundingBox();
    check(box.x > 100 && box.y > 20 && box.x + box.width < DESKTOP.width - 100, `${label}: the dialog is centred`, JSON.stringify(box));
  }
  await shot(page, `${label.replace(/[ ,()]+/g, '-')}-add`);
  await checkLabels(page, meta, label);
  // a missing required field shows an error under it
  await dlg.getByRole('button', { name: 'Save' }).click();
  await dlg.locator('[data-field-error]:not(.hidden)').first().waitFor({ timeout: 5000 });
  check(true, `${label}: Save with nothing filled shows the required errors`);
  const name = await fillDialog(page, meta, tag);
  await dlg.getByRole('button', { name: 'Save' }).click();
  check(/added/.test(await toastText(page, /added/)), `${label}: added`);
  await dlg.waitFor({ state: 'detached' });
  await search(page, name);
  check((await rowNames(page, phone)).includes(name), `${label}: the new row shows in the list`);
  const created = (await api(page, 'GET', `/api/tables/${t.slug}?q=${encodeURIComponent(name)}`)).body.data[0];
  check(!!created && created.is_active === 1, `${label}: the row is stored and Active`);

  // a duplicate is refused
  const dup = await api(page, 'POST', `/api/tables/${t.slug}`, { ...fullBody(meta, created), name });
  check(dup.status === 422 && dup.body.error.fields && dup.body.error.fields.name, `${label}: a duplicate name is refused (422)`, JSON.stringify(dup.body));

  // edit through the dialog
  check(await openRowByName(page, phone, name), `${label}: the row opens its dialog`);
  dlg = dialogOf(page);
  check((await dlg.locator('input[name="name"]').inputValue()) === name, `${label}: the dialog holds the row`);
  const renamed = `${name} B`;
  await dlg.locator('input[name="name"]').fill(renamed);
  await dlg.getByRole('button', { name: 'Save' }).click();
  check(/updated/.test(await toastText(page, /updated/)), `${label}: edited`);
  await dlg.waitFor({ state: 'detached' });
  await search(page, renamed);
  check((await rowNames(page, phone)).includes(renamed), `${label}: the edited name shows`);

  // make it inactive: the pill says so, and the dropdown lists leave it out
  await openRowByName(page, phone, renamed);
  dlg = dialogOf(page);
  await choose(page, 'is_active', 'Inactive');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await dlg.waitFor({ state: 'detached' });
  await search(page, renamed);
  const rowText = await listRows(page, phone).first().innerText();
  check(/Inactive/.test(rowText), `${label}: made Inactive`, rowText);
  if (t.lookup) {
    const lookups = (await api(page, 'GET', '/api/lookups')).body.data;
    check(!(lookups[t.lookup] || []).some((x) => x.name === renamed) && (lookups.inactive[t.lookup] || []).some((x) => x.name === renamed), `${label}: an Inactive row leaves the dropdown list (kept for records that hold it)`);
  }

  // delete the unused row: confirmation, then gone
  await openRowByName(page, phone, renamed);
  dlg = dialogOf(page);
  await dlg.getByRole('button', { name: 'Delete' }).click();
  const confirm = page.locator('#overlay-root [role="dialog"]').last();
  check(/cannot be undone/.test(await confirm.innerText()), `${label}: delete asks first`);
  await confirm.getByRole('button', { name: 'Delete' }).click();
  check(/deleted/.test(await toastText(page, /deleted/)), `${label}: deleted`);
  await search(page, renamed);
  check(!(await rowNames(page, phone)).includes(renamed) || (await page.getByText('Nothing Matches').count()) > 0, `${label}: the deleted row is gone`);
  await search(page, '');

  // a row in use cannot be deleted: the dialog says where, the server refuses
  if (inUse) {
    await goTable(page, t.slug);
    await search(page, inUse.name);
    check(await openRowByName(page, phone, inUse.name), `${label}: the row "${inUse.name}" (in use) opens`);
    dlg = dialogOf(page);
    check(await dlg.getByText(/In use:/).isVisible(), `${label}: its dialog says where it is used`);
    await dlg.getByRole('button', { name: 'Delete' }).click();
    await page.locator('#overlay-root [role="dialog"]').last().getByRole('button', { name: 'Delete' }).click();
    const msg = await toastText(page, /cannot be deleted/);
    check(/is in use \(.+\), so it cannot be deleted/.test(msg), `${label}: delete refused, with where it is used`, msg);
    await page.keyboard.press('Escape');
    const still = (await api(page, 'GET', `/api/tables/${t.slug}/${inUse.id}`)).status === 200;
    check(still, `${label}: the row in use is still there`);
    await page.keyboard.press('Escape');
    await search(page, '');
  } else {
    const row = (await api(page, 'GET', `/api/tables/${t.slug}?q=`)).body.data[0];
    const detail = (await api(page, 'GET', `/api/tables/${t.slug}/${row.id}`)).body.data;
    check(detail.in_use === false, `${label}: no record refers to this table yet (nothing to refuse)`);
  }
  check(await noSideScroll(page), `${label}: still no sideways scroll`);
}

/** A body for POST from a row the API sent back (the fields a person would fill). */
function fullBody(meta, row) {
  const body = {};
  meta.columns.forEach((c) => { body[c.key] = row[c.key] === undefined ? '' : row[c.key]; });
  return body;
}

// ---------------------------------------------------------------------------
// Setup: throw-away roles and accounts, a row in use for each table
// ---------------------------------------------------------------------------
async function connect() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    allowPublicKeyRetrieval: true, // a development database on this machine
  });
}

async function setup(db) {
  await cleanup(db);
  const hash = (pw) => bcrypt.hashSync(pw, 8);
  const role = async (name, description) => {
    const [r] = await db.query('INSERT INTO roles (name, description, full_access) VALUES (?, ?, 0)', [name, description]);
    return r.insertId;
  };
  const grant = (roleId, where, params = []) => db.query(`INSERT IGNORE INTO role_privileges (role_id, privilege_id) SELECT ?, id FROM privileges WHERE ${where}`, [roleId, ...params]);
  const user = async (who, roleId) => {
    await db.query('INSERT INTO users (username, password_hash, full_name, role_id, is_active) VALUES (?, ?, ?, ?, 1)', [who.username, hash(who.password), `WT ${who.username}`, roleId]);
  };

  const none = await role('WT No Tables', 'walk-through: the dashboard and no table');
  await grant(none, "screen = 'dashboard.home' AND action = 'view'");
  await user(NOGRANT, none);
  const viewer = await role('WT Viewer', 'walk-through: View on every table');
  await grant(viewer, "screen LIKE 'tables.%' AND action = 'view'");
  await user(VIEWER, viewer);
  const keeper = await role('WT Tables', 'walk-through: every grant on every table');
  await grant(keeper, "screen LIKE 'tables.%'");
  await user(KEEPER, keeper);
  const partial = await role('WT Partial', 'walk-through: Rank view and add only');
  await grant(partial, "screen = 'tables.rank' AND action IN ('view', 'add')");
  await user(PARTIAL, partial);
}

async function cleanup(db) {
  await db.query('DELETE FROM users WHERE username IN (?)', [[NOGRANT, VIEWER, KEEPER, PARTIAL].map((u) => u.username)]);
  await db.query("DELETE FROM roles WHERE name IN ('WT No Tables', 'WT Viewer', 'WT Tables', 'WT Partial')");
  // anything a failed run left behind (local governments before their states)
  for (const t of ['ref_local_government', 'ref_state', 'ref_rank', 'ref_relationship']) await db.query(`DELETE FROM ${t} WHERE name LIKE 'WT %'`);
}

async function inUseRow(db, t) {
  if (!t.holder) return null;
  const [table, column] = t.holder;
  const [rows] = await db.query(`SELECT x.id, x.name FROM ${t.table} x WHERE x.name NOT LIKE 'WT %' AND x.id IN (SELECT ${column} FROM ${table} WHERE ${column} IS NOT NULL) ORDER BY x.id LIMIT 1`);
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// The rules, through the API (fast): required, lengths, codes, duplicates, inactive out of the
// lists, the in-use refusal and where it is used, the audit rows
// ---------------------------------------------------------------------------
async function apiRules(page, db) {
  console.log('\nThe rules through the API, every table');
  for (const t of TABLES) {
    const meta = (await api(page, 'GET', `/api/tables/${t.slug}/meta`)).body.data;
    const real = meta.columns;
    const label = `${t.slug} (API)`;
    const empty = await api(page, 'POST', `/api/tables/${t.slug}`, {});
    const missing = real.filter((c) => c.required && c.type !== 'bool').map((c) => c.key);
    check(empty.status === 422 && missing.every((k) => empty.body.error.fields[k]), `${label}: empty body refused, each required field named (${missing.join(', ')})`, JSON.stringify(empty.body && empty.body.error));
    const long = real.find((c) => c.type === 'text' && c.max);
    if (long) {
      const tooLong = await api(page, 'POST', `/api/tables/${t.slug}`, { [long.key]: 'x'.repeat(long.max + 1) });
      check(tooLong.status === 422 && tooLong.body.error.fields[long.key], `${label}: ${long.key} over ${long.max} characters refused`);
    }
    const body = { name: `WT API ${t.item}` };
    for (const c of real) {
      if (c.key === 'name') continue;
      if (c.type === 'text') body[c.key] = c.key === 'code' ? 'wy' : 'Test';
      else if (c.type === 'number') body[c.key] = 12;
      else if (c.type === 'ref' && c.required) body[c.key] = meta.options[c.key].find((o) => o.active && o.name === 'Abia').id;
    }
    const made = await api(page, 'POST', `/api/tables/${t.slug}`, body);
    check(made.status === 201, `${label}: a valid row is added`, JSON.stringify(made.body && made.body.error));
    if (made.status !== 201) continue;
    const id = made.body.data.id;
    const dup = await api(page, 'POST', `/api/tables/${t.slug}`, body);
    check(dup.status === 422 && dup.body.error.fields.name, `${label}: the same name is refused`);
    if (real.some((c) => c.key === 'code')) {
      check(made.body.data.code === body.code.toUpperCase(), `${label}: the code "${body.code}" is kept as ${body.code.toUpperCase()}`);
      const dupCode = await api(page, 'POST', `/api/tables/${t.slug}`, { ...body, name: `${body.name} 2` });
      check(dupCode.status === 422 && dupCode.body.error.fields.code, `${label}: the same code is refused`);
    }
    const off = await api(page, 'PUT', `/api/tables/${t.slug}/${id}`, { ...body, is_active: false });
    check(off.status === 200 && off.body.data.is_active === 0, `${label}: made Inactive`);
    if (t.lookup) {
      const lookups = (await api(page, 'GET', '/api/lookups')).body.data;
      check(!(lookups[t.lookup] || []).some((x) => x.name === body.name) && (lookups.inactive[t.lookup] || []).some((x) => x.name === body.name), `${label}: an Inactive row is out of the dropdown list`);
    }
    const inUse = await inUseRow(db, t);
    if (inUse) {
      const refused = await api(page, 'DELETE', `/api/tables/${t.slug}/${inUse.id}`);
      check(refused.status === 409 && refused.body.error.code === 'IN_USE' && /is in use \(.+\), so it cannot be deleted/.test(refused.body.error.message), `${label}: a row in use is refused, with where it is used`, refused.body && refused.body.error && refused.body.error.message);
      const detail = (await api(page, 'GET', `/api/tables/${t.slug}/${inUse.id}`)).body.data;
      check(detail.in_use === true && detail.usage.length > 0, `${label}: the row says where it is used (${detail.usage.map((u) => u.text).join(', ')})`);
    } else {
      const detail = (await api(page, 'GET', `/api/tables/${t.slug}/${id}`)).body.data;
      check(detail.in_use === false, `${label}: no record refers to this table yet`);
    }
    const gone = await api(page, 'DELETE', `/api/tables/${t.slug}/${id}`);
    check(gone.status === 200 && (await api(page, 'GET', `/api/tables/${t.slug}/${id}`)).status === 404, `${label}: an unused row is deleted`);
  }
}

// ---------------------------------------------------------------------------
// A row's dialog as it opens: every field, the labels, where it sits, no sideways scroll
// ---------------------------------------------------------------------------
async function glance(ctx, t, meta, name, label) {
  const { page, phone } = ctx;
  if (!phone) check(await page.locator('#app-main .overflow-x-auto').first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${label}: the table does not scroll sideways`);
  check(await openRowByName(page, phone, name), `${label}: the row "${name}" opens`);
  const dlg = dialogOf(page);
  await settle(dlg);
  await checkLabels(page, meta, label);
  const want = meta.columns.length + 1; // and the Status
  const fields = await dlg.locator('[data-field]').count();
  check(fields >= want, `${label}: the dialog shows its ${want} fields`, `${fields}`);
  const box = await dlg.boundingBox();
  check(phone ? Math.abs(box.y + box.height - PHONE.height) < 3 && box.width >= PHONE.width - 1 : box.x > 100 && box.x + box.width < DESKTOP.width - 100, `${label}: the dialog is ${phone ? 'a bottom sheet' : 'centred'}`, JSON.stringify(box));
  check(await dlg.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${label}: the dialog does not scroll sideways`);
  await shot(page, `${label.replace(/[ ,()]+/g, '-')}-dialog`);
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
}

// ---------------------------------------------------------------------------
// The administrator, one lane per layout and theme: every table, the whole cycle through the
// dialogs. Each lane has its own tag so names and codes never collide.
// ---------------------------------------------------------------------------
async function cycleLane(browser, db, viewport, theme, tag) {
  const phone = viewport.width < 700;
  const label0 = `${phone ? 'phone' : 'desktop'}, ${theme}`;
  const ctx = await open(browser, { viewport, theme });
  await signIn(ctx.page, ADMIN);
  await goTable(ctx.page, 'rank');
  const tabs = await ctx.page.locator('#module-tabs a').filter({ visible: true }).count();
  check(tabs === 5, `${label0}: the Static Tables module shows its 5 tabs`, `${tabs}`);
  check(await ctx.page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light') === theme, `${label0}: the page is drawn ${theme}`);
  for (const t of TABLES) await tableCycle(ctx, t, tag, await inUseRow(db, t), `${t.slug} (${label0})`);
  check(ctx.errors.length === 0, `${label0}: no browser errors`, ctx.errors.join(' | '));
  await ctx.context.close();
}

// ---------------------------------------------------------------------------
// A record that holds a value made Inactive still shows it, and can keep it
// ---------------------------------------------------------------------------
async function heldInactive(browser) {
  console.log('\nA local government whose state is Inactive');
  const ctx = await open(browser, { viewport: DESKTOP, theme: 'light' });
  const { page } = ctx;
  await signIn(page, ADMIN);
  const state = (await api(page, 'POST', '/api/tables/states', { name: 'WT Held State', code: 'wth' })).body.data;
  const lga = (await api(page, 'POST', '/api/tables/local-government', { name: 'WT Held Area', state_id: state.id })).body.data;
  const off = await api(page, 'PUT', `/api/tables/states/${state.id}`, { name: state.name, code: state.code, is_active: false });
  check(off.status === 200, 'a state is made Inactive while a local government holds it');
  const lookups = (await api(page, 'GET', '/api/lookups')).body.data;
  check(!lookups.states.some((x) => x.id === state.id) && lookups.inactive.states.some((x) => x.id === state.id), 'the Inactive state is out of the dropdown list');
  check(lookups.states.length > 5 && lookups.ranks.length > 5 && lookups.localGovernments.length > 5, 'GET /api/lookups still lists states, ranks and local governments');
  await goTable(page, 'local-government');
  await search(page, 'WT Held Area');
  check((await listRows(page, false).first().innerText()).includes('WT Held State'), 'the list still shows the Inactive state');
  await openRowByName(page, false, 'WT Held Area');
  const dlg = dialogOf(page);
  check(Number(await dropdownValue(page, 'state_id')) === state.id, 'the edit dialog keeps the Inactive state selected');
  const options = await dlg.locator('[name="state_id"]').first().evaluate((w) => (w.options ? Array.from(w.options).map((o) => o.text) : []));
  check(options.some((o) => o.includes('WT Held State (Inactive)')) && options.length > 30, 'the dialog marks it (Inactive) and still offers the other states', `${options.length}`);
  await shot(page, 'held-inactive-state');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await dlg.waitFor({ state: 'detached' });
  const kept = (await api(page, 'GET', `/api/tables/local-government/${lga.id}`)).body.data;
  check(kept.state_id === state.id, 'saving keeps the state');
  check((await api(page, 'DELETE', `/api/tables/local-government/${lga.id}`)).status === 200 && (await api(page, 'DELETE', `/api/tables/states/${state.id}`)).status === 200, 'the throw-away rows are deleted');
  check(ctx.errors.length === 0, 'inactive value: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

// ---------------------------------------------------------------------------
// Local Government sits under State
// ---------------------------------------------------------------------------
async function lgaRules(browser) {
  console.log('\nLocal Government under State');
  const ctx = await open(browser, { viewport: DESKTOP, theme: 'light' });
  const { page } = ctx;
  await signIn(page, ADMIN);
  await goTable(page, 'local-government');
  const heads = (await page.locator('#app-main table thead th').allInnerTexts()).map((s) => s.trim().toLowerCase());
  check(heads.includes('local government') && heads.includes('state'), 'the list shows Local Government and State', heads.join(','));
  const states = (await api(page, 'GET', '/api/tables/local-government/meta')).body.data.options.state_id;
  const [a, b] = states.filter((s) => s.active);
  const same = { name: 'WT Same Name', state_id: a.id };
  const one = await api(page, 'POST', '/api/tables/local-government', same);
  const twice = await api(page, 'POST', '/api/tables/local-government', same);
  const other = await api(page, 'POST', '/api/tables/local-government', { ...same, state_id: b.id });
  check(one.status === 201 && twice.status === 422 && other.status === 201, 'the same name twice in one state is refused, in another state it is allowed', `${one.status}/${twice.status}/${other.status}`);
  const noState = await api(page, 'POST', '/api/tables/local-government', { name: 'WT No State' });
  check(noState.status === 422 && noState.body.error.fields.state_id, 'a local government needs a state (422)');
  await search(page, 'WT Same Name');
  check((await rowNames(page, false)).length === 2, 'both rows show, each under its state');
  for (const r of [one, other]) await api(page, 'DELETE', `/api/tables/local-government/${r.body.data.id}`);
  // a state with local governments cannot be deleted
  const abia = states.find((s) => s.name === 'Abia');
  const del = await api(page, 'DELETE', `/api/tables/states/${abia.id}`);
  check(del.status === 409 && /local government/.test(del.body.error.message), 'a state with local governments is refused', JSON.stringify(del.body));
  check(ctx.errors.length === 0, 'Local Government: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

// ---------------------------------------------------------------------------
// Privileges: no table grant, a viewer, every table grant, one table's grants
// ---------------------------------------------------------------------------
async function withoutGrants(browser, theme, viewport) {
  const phone = viewport.width < 700;
  console.log(`\nNo Static Tables grants, ${phone ? 'phone' : 'desktop'}, ${theme}`);
  const ctx = await open(browser, { viewport, theme });
  const { page } = ctx;
  await signIn(page, NOGRANT);
  for (const t of TABLES) {
    await page.goto(`${BASE}/app.html#tables/${t.slug}`);
    await page.waitForSelector('#app-main h1');
    await page.getByText(NOT_ALLOWED).waitFor({ timeout: 5000 }).catch(() => {});
    const blocked = await page.getByText(NOT_ALLOWED).isVisible();
    const buttons = await page.getByRole('button', { name: new RegExp(`${addName(t)}|Edit|Delete`) }).count();
    check(blocked && buttons === 0, `${t.slug}: the page shows not allowed, no buttons`);
  }
  const rail = await page.locator('#rail nav a:has-text("Static Table")').count();
  check(rail === 0, 'the rail does not offer Static Table');
  for (const t of TABLES) {
    const r = await api(page, 'GET', `/api/tables/${t.slug}`);
    const m = await api(page, 'GET', `/api/tables/${t.slug}/meta`);
    const g1 = await api(page, 'GET', `/api/tables/${t.slug}/1`);
    const p = await api(page, 'POST', `/api/tables/${t.slug}`, { name: 'WT No' });
    const u = await api(page, 'PUT', `/api/tables/${t.slug}/1`, { name: 'WT No' });
    const d = await api(page, 'DELETE', `/api/tables/${t.slug}/1`);
    const all = [r, m, g1, p, u, d].every((x) => x.status === 403 && x.body.error.code === 'FORBIDDEN');
    check(all, `${t.slug}: the API answers 403 to list, meta, row, add, edit and delete`, [r, m, g1, p, u, d].map((x) => x.status).join(','));
  }
  const lookups = await api(page, 'GET', '/api/lookups');
  check(lookups.status === 403 && lookups.body.error.code === 'FORBIDDEN', 'the dropdown lists need a table grant too (403)', `${lookups.status}`);
  // Ctrl K does not find a table
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[role="dialog"][aria-label="Search"]');
  await page.keyboard.type('rank');
  check(!(await page.locator('#palette-results').innerText()).includes('Static Table'), 'Ctrl K does not offer the tables');
  await page.keyboard.press('Escape');
  check(ctx.errors.length === 0, 'no grant: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

async function viewerRun(browser, theme, viewport) {
  const phone = viewport.width < 700;
  console.log(`\nA viewer (View on every table), ${phone ? 'phone' : 'desktop'}, ${theme}`);
  const ctx = await open(browser, { viewport, theme });
  const { page } = ctx;
  await signIn(page, VIEWER);
  check(page.url().includes('#tables/'), 'a viewer lands on Static Tables (their first page)', page.url());
  for (const t of TABLES) {
    await goTable(page, t.slug);
    const add = await page.getByRole('button', { name: addName(t) }).count();
    const edit = await page.getByRole('button', { name: /^Edit / }).count();
    check(add === 0 && edit === 0, `${t.slug}: no Add or Edit buttons`);
    check(await listRows(page, phone).count() > 0, `${t.slug}: the list shows`);
  }
  await goTable(page, 'relationship');
  const row = (await rowNames(page, phone))[0];
  await openRowByName(page, phone, row);
  const dlg = dialogOf(page);
  const noSave = (await dlg.getByRole('button', { name: 'Save' }).count()) === 0 && (await dlg.getByRole('button', { name: 'Delete' }).count()) === 0;
  check(noSave, 'a row opens read-only: no Save, no Delete');
  check(await dlg.getByRole('button', { name: 'Close' }).filter({ hasText: 'Close' }).isVisible(), 'it closes with Close');
  check(await dlg.locator('input[name="name"]').isDisabled(), 'its fields are read-only');
  await shot(page, `viewer-${phone ? 'phone' : 'desktop'}-${theme}-relationship`);
  await page.keyboard.press('Escape');
  const p = await api(page, 'POST', '/api/tables/relationship', { name: 'WT No' });
  const u = await api(page, 'PUT', '/api/tables/relationship/1', { name: 'WT No' });
  const d = await api(page, 'DELETE', '/api/tables/relationship/1');
  check(p.status === 403 && u.status === 403 && d.status === 403, 'the API refuses add, edit and delete (403)', `${p.status},${u.status},${d.status}`);
  check((await api(page, 'GET', '/api/tables/relationship')).status === 200, 'but lists (200)');
  // Ctrl K finds the tables
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[role="dialog"][aria-label="Search"]');
  await page.keyboard.type('relationship');
  check((await page.locator('#palette-results').innerText()).includes('Relationship'), 'Ctrl K finds a table by name');
  await page.keyboard.press('Escape');
  for (const { tab } of TABLES) {
    await page.keyboard.press('Control+k');
    await page.waitForSelector('[role="dialog"][aria-label="Search"]');
    await page.keyboard.type(`static table ${tab.toLowerCase()}`);
    check(new RegExp(`Static Table · ${tab}`).test(await page.locator('#palette-results').innerText()), `Ctrl K finds the ${tab} page`);
    await page.keyboard.press('Escape');
  }
  check(ctx.errors.length === 0, 'viewer: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

async function keeperRun(browser) {
  console.log('\nA role that is not the Administrator but holds every table grant');
  const ctx = await open(browser, { viewport: DESKTOP, theme: 'light' });
  const { page } = ctx;
  await signIn(page, KEEPER);
  await goTable(page, 'rank');
  check(await page.locator('#module-tabs a').filter({ visible: true }).count() === 5, 'all 5 tabs show');
  check(await page.getByRole('button', { name: 'Add Rank' }).first().isVisible(), 'Add shows');
  check(await page.getByRole('button', { name: /^Edit / }).count() > 0, 'Edit shows');
  const rail = await page.locator('#rail nav a').allInnerTexts();
  check(rail.map((t) => t.trim()).join() === 'Reports,Static Table', 'the rail offers Reports (the list of what they may open) and Static Table, nothing else', rail.join(','));
  const made = await api(page, 'POST', '/api/tables/rank', { name: 'WT Keeper Rank', code: 'wk', sort_order: 50 });
  check(made.status === 201, 'add works');
  const gone = await api(page, 'DELETE', `/api/tables/rank/${made.body.data.id}`);
  check(gone.status === 200, 'delete works');
  const denied = await api(page, 'GET', '/api/audit');
  check(denied.status === 403, 'but the audit trail is still the Administrator\'s (403)');
  check(ctx.errors.length === 0, 'keeper: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();

  console.log('\nA role with one table\'s grants (Rank: view and add)');
  const part = await open(browser, { viewport: DESKTOP, theme: 'light' });
  await signIn(part.page, PARTIAL);
  await goTable(part.page, 'rank');
  check(await part.page.locator('#module-tabs a').filter({ visible: true }).count() <= 1, 'only the Rank tab is offered (no strip for a lone tab)');
  check(await part.page.getByRole('button', { name: 'Add Rank' }).first().isVisible(), 'Add shows');
  check(await part.page.getByRole('button', { name: /^Edit / }).count() === 0, 'Edit does not');
  const a = await api(part.page, 'POST', '/api/tables/rank', { name: 'WT Partial Rank', code: 'wp', sort_order: 51 });
  const u = await api(part.page, 'PUT', `/api/tables/rank/${a.body.data.id}`, { name: 'WT Partial Rank 2', code: 'wp', sort_order: 51 });
  const d = await api(part.page, 'DELETE', `/api/tables/rank/${a.body.data.id}`);
  const other = await api(part.page, 'GET', '/api/tables/states');
  check(a.status === 201 && u.status === 403 && d.status === 403 && other.status === 403, 'add 201; edit, delete and another table 403', `${a.status},${u.status},${d.status},${other.status}`);
  await part.page.goto(`${BASE}/app.html#tables/states`);
  await part.page.waitForSelector('#app-main h1');
  await part.page.getByText(NOT_ALLOWED).waitFor({ timeout: 5000 }).catch(() => {});
  check(await part.page.getByText(NOT_ALLOWED).isVisible(), 'another table shows not allowed');
  check(part.errors.length === 0, 'partial: no browser errors', part.errors.join(' | '));
  await part.context.close();
}

// ---------------------------------------------------------------------------
// The audit trail holds every write
// ---------------------------------------------------------------------------
async function auditRun(browser, db) {
  console.log('\nThe audit trail');
  const ctx = await open(browser, { viewport: DESKTOP, theme: 'light' });
  const { page } = ctx;
  await signIn(page, ADMIN);
  for (const t of TABLES) {
    const count = async (a) => (await api(page, 'GET', `/api/audit?pageSize=1&table=${t.table}&action=${a}`)).body.meta.total;
    const [ins, upd, del] = [await count('INSERT'), await count('UPDATE'), await count('DELETE')];
    check(ins >= 1 && upd >= 2 && del >= 1, `${t.table}: INSERT, UPDATE and DELETE rows kept (${ins}/${upd}/${del})`);
    const rows = (await api(page, 'GET', `/api/audit?pageSize=100&table=${t.table}`)).body.data;
    check(rows.length > 0 && rows.every((r) => r.username && r.ip), `${t.table}: the rows name who and where from`);
  }
  const inserts = (await api(page, 'GET', '/api/audit?pageSize=100&table=ref_relationship&action=INSERT')).body.data;
  let filled = false;
  for (const r of inserts.slice(0, 12)) {
    const detail = (await api(page, 'GET', `/api/audit/${r.id}`)).body.data;
    if (detail.changes.some((c) => c.field === 'name') && detail.changes.some((c) => c.field === 'code')) { filled = true; break; }
  }
  check(filled, 'an INSERT lists the fields filled (a relationship: its name and code)');
  const deletes = async () => (await api(page, 'GET', '/api/audit?pageSize=1&table=ref_state&action=DELETE')).body.meta.total;
  const before = await deletes();
  const [[abia]] = await db.query("SELECT id FROM ref_state WHERE name = 'Abia'");
  const refused = await api(page, 'DELETE', `/api/tables/states/${abia.id}`);
  check(refused.status === 409 && (await deletes()) === before, 'a refused delete leaves no audit row', `${refused.status}`);
  check(ctx.errors.length === 0, 'audit: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

// ---------------------------------------------------------------------------
// The specification (PLAN 9c): each table's fields, lengths and rules, field by field
// ---------------------------------------------------------------------------
const SPEC = {
  rank: { fields: { name: [150, true], code: [10, true], sort_order: [1, true], amount_optional: [null, false] } },
  states: { fields: { name: [150, true], code: [5, true] } },
  'local-government': { fields: { name: [150, true], state_id: [null, true], code: [10, false] } },
  relationship: { fields: { name: [150, true], code: [5, false] } },
  bank: { fields: { name: [150, true], code: [20, false], branch: [100, false] } },
};

async function specification(browser) {
  console.log('\nThe specification, table by table');
  const ctx = await open(browser, { viewport: DESKTOP, theme: 'light' });
  const { page } = ctx;
  await signIn(page, ADMIN);
  for (const t of TABLES) {
    const meta = (await api(page, 'GET', `/api/tables/${t.slug}/meta`)).body.data;
    const real = meta.columns;
    const want = SPEC[t.slug].fields;
    check(JSON.stringify(real.map((c) => c.key).sort()) === JSON.stringify(Object.keys(want).sort()), `${t.slug}: the fields are ${Object.keys(want).join(', ')}`, real.map((c) => c.key).join(','));
    for (const [key, [limit, required]] of Object.entries(want)) {
      const c = real.find((x) => x.key === key);
      if (!c) continue;
      const okRequired = !!c.required === required;
      const okLimit = limit === null || c.max === limit || c.min === limit;
      check(okRequired && okLimit, `${t.slug}.${key}: ${required ? 'required' : 'optional'}${limit === null ? '' : `, ${limit}`}`, JSON.stringify({ required: c.required, max: c.max, min: c.min }));
      if (key === 'code') check(c.upper === true, `${t.slug}.${key}: kept upper case`);
    }
  }
  // lists: the demo's columns and the code, four at most
  for (const t of TABLES) {
    const meta = (await api(page, 'GET', `/api/tables/${t.slug}/meta`)).body.data;
    const listed = meta.columns.filter((c) => c.list);
    check(listed.length >= 1 && listed.length <= 4, `${t.slug}: the list shows ${listed.length} columns (${listed.map((c) => c.label).join(', ')})`);
  }

  // codes: trimmed, upper case, unique, required where marked
  const made = [];
  const post = async (slug, body) => { const r = await api(page, 'POST', `/api/tables/${slug}`, body); if (r.status === 201) made.push([slug, r.body.data.id]); return r; };
  const state = await post('states', { name: 'WT Code State', code: ' qz ' });
  check(state.status === 201 && state.body.data.code === 'QZ', 'a code is trimmed and kept upper case ("qz" becomes QZ)', JSON.stringify(state.body));
  const dupCode = await post('states', { name: 'WT Code State 2', code: 'qz' });
  check(dupCode.status === 422 && dupCode.body.error.fields.code, 'a duplicate code is refused, whatever its case');
  const longCode = await post('states', { name: 'WT Code State 3', code: 'ABCDEF' });
  check(longCode.status === 422 && longCode.body.error.fields.code, 'a code over its length is refused (State: 5)');
  const noCode = await post('states', { name: 'WT Code State 4' });
  check(noCode.status === 422 && noCode.body.error.fields.code, 'a required code left empty is refused (State)');
  const noCodeOk = await post('relationship', { name: 'WT No Code Rel' });
  check(noCodeOk.status === 201 && noCodeOk.body.data.code === null, 'an optional code may be left empty (Relationship)');

  // the seeded rows, as the dropdown lists serve them
  const lookups = (await api(page, 'GET', '/api/lookups')).body.data;
  const seeded = (list) => list.filter((x) => !x.name.startsWith('WT '));
  const lagos = lookups.states.find((x) => x.name === 'Lagos');
  check(lagos && lagos.code === 'LA', 'lookups: a state carries its code (Lagos, LA)');
  check(seeded(lookups.states).length === 37 && lookups.states.every((x) => x.code), 'seed: 37 states, every one with a code', `${seeded(lookups.states).length}`);
  check(lookups.ranks.find((x) => x.name === 'Lieutenant Commander').code === 'LTCDR', 'lookups: a rank carries its code');
  check(seeded(lookups.ranks).map((r) => r.code).join(',') === 'TRAINEE,OS,SM,AB,LS,PO,WO,MWO,CADET,NWO,MID,SLT,LT,LTCDR,CDR,CAPT,CDRE,RADM,VADM,ADM,CONTRACT,RETIRED', 'ranks have codes, in rank order, lowest first', lookups.ranks.map((r) => r.code).join(','));
  check(lookups.localGovernments.length >= 80 && lookups.localGovernments.every((x) => lookups.states.some((z) => z.id === x.stateId)), 'seed: every local government sits under a state', `${lookups.localGovernments.length}`);
  check(seeded(lookups.relationships).length > 5, 'seed: the relationships', `${lookups.relationships.length}`);
  const catalogue = JSON.stringify((await api(page, 'GET', '/api/access/privileges')).body || {});
  check(TABLES.every((t) => catalogue.includes(`"tables.${t.slug}"`)), 'privileges: the five tables are in Manage Roles');
  const accountant = ((await api(page, 'GET', '/api/access/roles?q=Accountant')).body.data || []).find((r) => r.name === 'Accountant');
  check(accountant && TABLES.every((t) => (accountant.privileges[`tables.${t.slug}`] || []).length === 4), 'privileges: the Accountant role holds every action on the five tables', JSON.stringify(accountant && accountant.privileges));

  for (const [slug, id] of made.reverse()) await api(page, 'DELETE', `/api/tables/${slug}/${id}`);
  check(ctx.errors.length === 0, 'specification: no browser errors', ctx.errors.join(' | '));
  await ctx.context.close();
}

// ---------------------------------------------------------------------------
// Print List: the list as a PDF in the app's own preview (pages drawn, page count, Download gives a PDF)
// ---------------------------------------------------------------------------
async function printListPreview(browser, viewport, theme) {
  const phone = viewport.width < 700;
  const where = `${phone ? 'phone' : 'desktop'}, ${theme}`;
  console.log(`\nPrint List preview, ${where}`);
  const ctx = await open(browser, { viewport, theme });
  const { page } = ctx;
  await signIn(page, ADMIN);
  const pdf = await page.evaluate(async () => {
    const r = await fetch('/api/tables/states/print?q=a', { credentials: 'include' });
    const b = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, type: r.headers.get('content-type'), head: String.fromCharCode(...b.slice(0, 4)), size: b.length };
  });
  check(pdf.status === 200 && pdf.head === '%PDF' && /pdf/.test(pdf.type) && pdf.size > 1500, 'Print List: the API sends a PDF following the search', JSON.stringify(pdf));
  if (!phone) {
    for (const { slug } of TABLES) {
      const one = await page.evaluate(async (s) => {
        const r = await fetch(`/api/tables/${s}/print`, { credentials: 'include' });
        const b = new Uint8Array(await r.arrayBuffer());
        return { status: r.status, head: String.fromCharCode(...b.slice(0, 4)), size: b.length };
      }, slug);
      check(one.status === 200 && one.head === '%PDF' && one.size > 1500, `Print List: ${slug} prints its Static Table List`, JSON.stringify(one));
    }
  }
  await page.goto(`${BASE}/app.html#tables/states`);
  await page.getByRole('button', { name: 'Print List' }).click();
  const stage = dialogOf(page).locator('[data-pdf-stage][data-ready="1"]');
  await stage.waitFor({ timeout: 20000 });
  const pages = await dialogOf(page).locator('canvas[data-pdf-page]').count();
  check(pages >= 1, 'Print List: the pages are drawn by the app (canvases)', `${pages}`);
  check(new RegExp(`${pages} pages?`).test(await dialogOf(page).locator('[data-pdf-count]').innerText()), 'Print List: the head shows the page count');
  check(/States/.test(await dialogOf(page).locator('h2').innerText()), 'Print List: the title is in the head');
  check((await dialogOf(page).locator('iframe, embed, object').count()) === 0, 'Print List: no browser PDF viewer in the preview');
  const buttons = await dialogOf(page).locator('button').allInnerTexts();
  check(buttons.some((t) => /Download PDF/.test(t)) && buttons.some((t) => /^\s*Print\s*$/.test(t)), 'Print List: our own Download PDF and Print buttons', buttons.join('|'));
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Print List: no sideways scroll');
  const painted = await dialogOf(page).locator('canvas[data-pdf-page="1"]').evaluate((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 120) ink += 1;
    return ink;
  });
  check(painted > 500, 'Print List: the page has text on it', `${painted}`);
  const download = page.waitForEvent('download');
  await dialogOf(page).getByRole('button', { name: 'Download PDF' }).click();
  check(/^NAVY-LEDGER_states_list\.pdf$/.test((await download).suggestedFilename()), 'Print List: Download PDF saves the file under its name');
  await dialogOf(page).getByRole('button', { name: 'Print', exact: true }).click();
  await page.locator('[data-pdf-print-frame]').waitFor({ state: 'attached' });
  const printed = await page.evaluate(() => document.querySelector('[data-pdf-print-frame]').contentDocument.images.length);
  check(printed === pages, 'Print List: Print sends the pages to the print dialog from a hidden frame', `${printed} of ${pages}`);
  check(ctx.errors.length === 0, `Print List ${where}: no browser errors`, ctx.errors.join(' | '));
  await ctx.context.close();
}

async function main() {
  const started = Date.now();
  const db = await connect();
  await setup(db);
  const browser = await chromium.launch();
  try {
    // the specification and the rules first, through the API (they read the seeded rows)
    const admin = await open(browser, { viewport: DESKTOP, theme: 'light' });
    await signIn(admin.page, ADMIN);
    await specification(browser);
    await apiRules(admin.page, db);
    check(admin.errors.length === 0, 'API rules: no browser errors', admin.errors.join(' | '));
    await admin.context.close();

    // then the screens, lanes side by side (their data cannot collide: own tags, own contexts)
    await Promise.all([
      cycleLane(browser, db, DESKTOP, 'light', '0'),
      cycleLane(browser, db, DESKTOP, 'dark', '1'),
      cycleLane(browser, db, PHONE, 'light', '2'),
      cycleLane(browser, db, PHONE, 'dark', '3'),
      (async () => { await printListPreview(browser, DESKTOP, 'light'); await printListPreview(browser, PHONE, 'dark'); })(),
      (async () => { await lgaRules(browser); await heldInactive(browser); })(),
      (async () => {
        await withoutGrants(browser, 'light', DESKTOP);
        await withoutGrants(browser, 'dark', PHONE);
        await viewerRun(browser, 'light', DESKTOP);
        await viewerRun(browser, 'dark', PHONE);
        await keeperRun(browser);
      })(),
    ]);
    await auditRun(browser, db);
  } finally {
    await browser.close();
    await cleanup(db).catch((err) => check(false, 'the throw-away rows are removed again', err.message));
    await db.end();
  }
  const seconds = (Date.now() - started) / 1000;
  check(seconds <= 300, 'the walk-through runs within 5 minutes', `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed`);
  console.log(`Total time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
