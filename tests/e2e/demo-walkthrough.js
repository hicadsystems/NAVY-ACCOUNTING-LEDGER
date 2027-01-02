#!/usr/bin/env node
'use strict';

/*
 * Smoke walk-through of the whole app on the demo data. Uses the Playwright installed on the machine (not a project
 * dependency):
 *
 *   npm run migrate:fresh                       # a fresh demo database
 *   npm start                                   # the app on :3000
 *   NODE_PATH=$(npm root -g) node tests/e2e/demo-walkthrough.js
 *
 * BASE changes the address; SHOTS=<dir> saves screenshots there. Exits non-zero when a check fails. Browser errors
 * fail the run. Every account signs in with a two-step code: it reads .env for the database and the encryption key
 * (scripts/dev/two-step.js).
 *
 * Through the API: the demo accounts and their roles; privileges (no sign-in 401, a role without the grant 403). Ctrl K:
 * every screen of every module is found by its label, Enter opens the screen, a role sees only the screens it may
 * open. Then every page is opened (the Administrator, desktop 1440 px and phone 390 px, light and dark, side by side),
 * each page's main dialog is opened, nothing scrolls sideways, label and value rows never break inside a word, the
 * dashboard of a fund with nothing posted shows no figure but nil; no browser errors anywhere.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const twoStep = require('../../scripts/dev/two-step');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '';
const PASSWORD = 'Ledger@123';
const account = (username) => ({ username, password: PASSWORD });
const ADMIN = account('admin');
const ACCOUNTANT = account('accountant'); // the dashboard and the Static Table only
const AUDITOR = account('auditor'); // views every screen, changes nothing
const APPROVER = account('approver');
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const STARTED = Date.now();
const LIMIT_SECONDS = 300; // the owner's rule: a walk-through runs in five minutes at most
let failures = 0;
let passes = 0;
function check(ok, label, detail = '') {
  if (ok) { passes += 1; console.log(`  ok    ${label}`); } else { failures += 1; console.log(`  FAIL  ${label}${detail ? `: ${detail}` : ''}`); }
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

async function open(browser, { viewport, theme }) {
  const phone = viewport.width < 700;
  // no service worker: the installable walkthrough, run at the same time, moves a file's time and every open page
  // of this checkout would offer the new version over a dialog's buttons
  const context = await browser.newContext({ viewport, colorScheme: theme, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, acceptDownloads: true, serviceWorkers: 'block' });
  const errors = [];
  const expected = new Set(); // no refusal is provoked through the screens: every browser error counts
  context.on('page', (p) => watch(p));
  function watch(p) {
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const status = Number((/status of (\d{3})/.exec(m.text()) || [])[1]);
      if (expected.has(status)) return;
      errors.push(`console: ${m.text()}`);
    });
  }
  const page = await context.newPage();
  return { context, page, errors, phone, theme };
}

// the password, then the authenticator code (scripts/dev/two-step.js)
const signIn = (page, who) => twoStep.signIn(page, BASE, who);

const api = (page, method, url, data) => page.evaluate(async ({ method, url, data }) => {
  const res = await fetch(url, { method, credentials: 'include', headers: { 'X-Requested-With': 'navy-ledger', ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
  let body = null;
  try { body = await res.json(); } catch (_) { body = null; }
  return { status: res.status, body };
}, { method, url, data });

const dialogOf = (page) => page.locator('#overlay-root [role="dialog"]').last();
const dialogs = (page) => page.locator('#overlay-root [role="dialog"]');
async function settle(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => !document.querySelector('#app-main')?.textContent.includes('Loading'), null, { timeout: 15000 });
}
async function go(page, route) {
  await page.goto(`${BASE}/app.html#${route}`);
  await page.waitForFunction(() => document.querySelector('#app-main h1'), null, { timeout: 15000 });
  await settle(page);
}
async function closeAll(page) {
  for (let i = 0; i < 4 && (await dialogs(page).count()); i += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  }
}
async function noOverflow(page, label) {
  const wide = await page.evaluate(() => {
    const over = Array.from(document.querySelectorAll('#app-main *')).filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'auto' && (e.closest('table') || e.querySelector('table'))).length;
    return { page: document.documentElement.scrollWidth - window.innerWidth, main: document.querySelector('#app-main').scrollWidth - document.querySelector('#app-main').clientWidth, tables: over };
  });
  check(wide.page <= 1 && wide.main <= 1 && wide.tables === 0, `${label}: nothing scrolls sideways`, JSON.stringify(wide));
}

// ---- the rules through the API ------------------------------------------------------------------------
const DEMO_ACCOUNTS = { admin: 'Administrator', accountant: 'Accountant', approver: 'Approving Officer', loans: 'Loans Officer', school: 'School Officer', auditor: 'Auditor' };

async function rules(browser) {
  console.log('\nThe rules through the API');
  const { context, page } = await open(browser, { viewport: DESKTOP, theme: 'light' });
  await signIn(page, ADMIN);

  const users = (await api(page, 'GET', '/api/users?pageSize=100')).body.data;
  const found = Object.fromEntries(users.map((u) => [u.username, u.role]));
  const wrong = Object.entries(DEMO_ACCOUNTS).filter(([name, role]) => found[name] !== role).map(([name]) => name);
  check(wrong.length === 0, 'the six demo accounts hold the roles the README names', wrong.join(' '));
  for (const name of Object.keys(DEMO_ACCOUNTS)) {
    const other = await open(browser, { viewport: DESKTOP, theme: 'light' });
    await signIn(other.page, account(name));
    check(other.errors.length === 0, `${name} signs in and lands on a page without a browser error`, other.errors.join(' | '));
    await other.context.close();
  }

  // privileges
  const bare = await browser.newContext();
  const noToken = await bare.request.get(`${BASE}/api/users`);
  check(noToken.status() === 401, 'the accounts need a sign-in (401)');
  await bare.close();
  const as = async (who, method, url, data) => {
    const other = await open(browser, { viewport: DESKTOP, theme: 'light' });
    await signIn(other.page, who);
    const res = await api(other.page, method, url, data);
    await other.context.close();
    return res.status;
  };
  check(await as(ACCOUNTANT, 'GET', '/api/users') === 403, 'the Accountant is refused the accounts (403)');
  check(await as(ACCOUNTANT, 'GET', '/api/audit') === 403, 'the Accountant is refused the audit trail (403)');
  check(await as(APPROVER, 'POST', '/api/tables/states', { name: 'Nowhere', code: 'NW' }) === 403, 'a role without tables.states add may not add a state (403)');
  check(await as(AUDITOR, 'GET', '/api/users') === 200, 'the Auditor reads the accounts');
  check(await as(AUDITOR, 'POST', '/api/users', { username: 'someone' }) === 403, 'the Auditor may not add an account (403)');
  check(await as(AUDITOR, 'POST', '/api/tables/states', { name: 'Nowhere', code: 'NW' }) === 403, 'the Auditor may not add a state (403)');
  await context.close();
}

// ---- Ctrl K -----------------------------------------------------------------------------------------------
async function palette(browser) {
  console.log('\nCtrl K');
  const { context, page, errors } = await open(browser, { viewport: DESKTOP, theme: 'light' });
  await signIn(page, ADMIN);
  const labels = await page.evaluate(async () => {
    const { MODULES } = await import('/js/core/nav.js');
    const out = [];
    MODULES.forEach((m) => { if (m.tabs.length) m.tabs.forEach((t) => out.push({ label: `${m.label} · ${t.label}`, route: t.route })); else out.push({ label: m.label, route: m.href }); });
    return out;
  });
  const optionsFor = async (p, text) => {
    await p.keyboard.press('Control+k');
    const box = p.getByRole('combobox', { name: /Search/ });
    await box.waitFor();
    await box.fill(text);
    return box;
  };
  const notOffered = async (list) => {
    const missing = [];
    for (const item of list) {
      await optionsFor(page, item.label);
      const found = await page.waitForFunction((label) => Array.from(document.querySelectorAll('#palette-results [role="option"] b')).some((b) => b.textContent === label), item.label, { timeout: 1500 }).then(() => true, () => false);
      if (!found) missing.push(item);
      await page.keyboard.press('Escape');
    }
    return missing;
  };
  const inFund = async (name) => {
    await page.evaluate(async (wanted) => {
      const { api } = await import('/js/core/api.js');
      const { data } = await api.get('/api/auth/funds');
      await api.put('/api/auth/fund', { fundId: data.find((f) => f.name === wanted).id });
    }, name);
    await page.reload();
    await page.waitForSelector('#app-main h1');
  };
  // the menu follows the fund in view: what a fund that lends does not have, a fund with contributions has
  await inFund('Car Refurbishing Loan Fund');
  const others = await notOffered(labels);
  check(others.length > 0 && others.every((m) => /^(Contribution|Navip) · /.test(m.label)), 'Ctrl K, in a fund that lends: all but Contribution and Navip', others.map((m) => m.label).join(' | '));
  await inFund('NAVIP');
  const missing = (await notOffered(others)).map((m) => m.label);
  check(labels.length >= 10 && missing.length === 0, `Ctrl K reaches all ${labels.length} screens of every module`, missing.join(' | '));

  // a screen opens on Enter
  await optionsFor(page, 'System Administration · Audit Trail');
  await page.waitForFunction(() => document.querySelector('#palette-results [role="option"]'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash === '#admin/audit');
  check(true, 'Enter opens the chosen screen');
  await page.waitForFunction(() => document.querySelector('#app-main h1')?.textContent === 'Audit Trail');

  // a role sees only its own screens
  const other = await open(browser, { viewport: DESKTOP, theme: 'light' });
  await signIn(other.page, ACCOUNTANT);
  const box = await optionsFor(other.page, 'Audit');
  await other.page.waitForTimeout(300);
  const offered = await other.page.locator('#palette-results [role="option"]').allInnerTexts();
  // the old Reports menu had an Audit Trail of its own (an account's history), which this role may read
  check(offered.every((t) => !/System Administration|Manage Users/.test(t) && (!/Audit Trail/.test(t) || /Reports · Audit Trail/.test(t))), 'a role without the grant is not offered System Administration’s screens', offered.join(' | '));
  await box.fill('Rank');
  await other.page.waitForFunction(() => /Rank/.test(document.querySelector('#palette-results [role="option"]')?.textContent || ''));
  check(true, 'but is offered the Static Table');
  await other.context.close();
  check(errors.length === 0, 'Ctrl K: no browser errors', errors.join(' | '));
  await context.close();
}

// ---- every page, in one layout ---------------------------------------------------------------------------
// (Upload Photo is My Profile's)
const DIALOG_BUTTON = /^(New |Add |Create |Upload |Open Balance Upload|Receipt)/;
// pages with no list and no add button, so no dialog is expected
const NO_DIALOG = new Set(['admin/password', 'admin/settings', 'guide', 'guide/getting-started-signing-in',
  // the demo funds have nothing posted until npm run demo:books, so these have no row to open
  'accounts/history', 'accounts/trial-balance', 'accounts/month-end', 'accounts/year-end',
  // and no member until payroll is read, in a fund that takes no contributions; members-walkthrough.js opens these
  // the statements' lines open the accounts behind them: statements-walkthrough.js opens those dialogs
  'reports', 'reports/balance-sheet', 'reports/surplus',
  'members', 'members/refresh', 'contributions/monthly', 'contributions/discrepancies', 'contributions/rates',
  // nothing is taken in and no pay code is known until payroll is read; payroll-walkthrough.js opens these
  'payroll/months', 'payroll/codes',
  // no loan type and no loan until npm run demo:loans; loans-walkthrough.js opens these. Loan Type has its Create
  'loans', 'loans/payments', 'loans/repayments', 'loans/refunds', 'loans/reports', 'school', 'school/reports',
  // no claim type and no NAVIP record until npm run demo:claims; claims-walkthrough.js opens these
  'claims', 'claims/payments', 'claims/types', 'claims/reports', 'navip', 'navip/schedule', 'navip/amounts',
  // nothing can be placed until the fund's accounts are set and approved; investments-walkthrough.js opens every dialog of it
  'investments',
  // no term is charged and nobody is on claim until the school's accounts are set, and School Administration opens on Initiate Term, a form in the
  // page; school-walkthrough.js opens the dialogs of its other tabs and school-money-walkthrough.js those of the money
  'school/payments', 'school/claims', 'school/admin']);

async function pagesIn(browser, viewport, theme, routes) {
  const label = `${viewport.width}px ${theme}`;
  const { context, page, errors, phone } = await open(browser, { viewport, theme });
  await signIn(page, ADMIN);
  const bad = { sideways: [], noHeading: [], noDialog: [], dialogWide: [], breaks: [], half: [] };
  let dialogs_ = 0;
  for (const route of routes) {
    await go(page, route);
    const heading = await page.locator('#app-main h1').first().textContent();
    if (!heading) bad.noHeading.push(route);
    const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - window.innerWidth, main: document.querySelector('#app-main').scrollWidth - document.querySelector('#app-main').clientWidth }));
    if (wide.page > 1 || wide.main > 1) bad.sideways.push(`${route} ${JSON.stringify(wide)}`);
    if (route === 'dashboard') continue;
    // the page's main dialog: its add button, else its first row
    let opened = false;
    const add = page.locator('#app-main button:visible').filter({ hasText: DIALOG_BUTTON }).first();
    if (await add.count() && await add.isEnabled()) {
      await add.click();
      opened = await dialogOf(page).waitFor({ timeout: 4000 }).then(() => true, () => false);
    }
    if (!opened) {
      const row = phone ? page.locator('#app-main .desk\\:hidden > div > button:visible').first() : page.locator('#app-main table tbody tr[tabindex]:visible').first();
      if (await row.count()) {
        await row.click();
        opened = await dialogOf(page).waitFor({ timeout: 4000 }).then(() => true, () => false);
      }
    }
    if (opened) {
      dialogs_ += 1;
      const d = await dialogOf(page).evaluate((el) => {
        const labels = Array.from(el.querySelectorAll('dl dt')).map((dt) => { const cs = getComputedStyle(dt); return { broken: cs.overflowWrap !== 'normal' || cs.wordBreak !== 'normal' || dt.scrollWidth > dt.clientWidth + 1 }; });
        // a lone panel (factPanels) takes the whole width, not the left half
        const half = Array.from(el.querySelectorAll('section')).filter((sec) => sec.querySelector(':scope > dl') && sec.parentElement.children.length === 1 && sec.parentElement.className.includes('gap-x-8') && sec.getBoundingClientRect().width < sec.parentElement.getBoundingClientRect().width * 0.9).length;
        return { fits: el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= window.innerWidth + 1, breaks: labels.filter((l) => l.broken).length, half };
      });
      if (!d.fits) bad.dialogWide.push(route);
      if (d.breaks) bad.breaks.push(route);
      if (d.half) bad.half.push(route);
      await closeAll(page);
    } else if (!NO_DIALOG.has(route)) {
      bad.noDialog.push(route);
    }
  }
  check(bad.noHeading.length === 0, `${label}: all ${routes.length} pages draw a heading`, bad.noHeading.join(' '));
  check(bad.sideways.length === 0, `${label}: nothing scrolls sideways`, bad.sideways.join(' | '));
  check(bad.noDialog.length === 0, `${label}: every page with a list or an add button opens its dialog (${dialogs_} opened)`, bad.noDialog.join(' '));
  check(bad.dialogWide.length === 0, `${label}: every dialog fits the screen`, bad.dialogWide.join(' '));
  check(bad.breaks.length === 0, `${label}: no label breaks inside a word`, bad.breaks.join(' '));
  check(bad.half.length === 0, `${label}: no dialog lays a lone panel out in half its width`, bad.half.join(' '));

  // the dashboard: nothing is posted yet, so it says so and every figure is nil
  await go(page, 'dashboard');
  const text = await page.locator('#app-main').innerText();
  check(await /Open Balance Is Not Loaded/.test(text) && (text.match(/₦[\d,.]+/g) || []).length === 3 && !/₦(?!0\.00)/.test(text), `${label}: the dashboard says the open balance is not loaded and every figure is nil`, text.replace(/\s+/g, ' '));
  await noOverflow(page, `${label} dashboard`);
  await shot(page, `dashboard-${viewport.width}-${theme}`);
  check(errors.length === 0, `${label}: no browser errors`, errors.join(' | '));
  await context.close();
}

async function main_() {
  const browser = await chromium.launch();
  try {
    await rules(browser);
    await palette(browser);
    // every page the router knows without a parameter, then one of each with a parameter
    const probe = await open(browser, { viewport: DESKTOP, theme: 'light' });
    await signIn(probe.page, ADMIN);
    const { routes, menu } = await probe.page.evaluate(async () => {
      const { PAGES, MODULES } = await import('/js/core/nav.js');
      const menuRoutes = [];
      MODULES.forEach((mod) => { if (mod.tabs.length) mod.tabs.forEach((t) => menuRoutes.push(t.route)); else menuRoutes.push(mod.href); });
      return { routes: PAGES.filter((p) => !p.pattern.includes(':')).map((p) => p.pattern), menu: menuRoutes };
    });
    // every menu item (each module and each of its tabs) is among the pages walked
    const notWalked = menu.filter((r) => r && !routes.includes(r));
    check(menu.length >= 10 && notWalked.length === 0, `every one of the ${menu.length} menu items is walked`, notWalked.join(' '));
    await probe.context.close();
    const withIds = [...routes, 'guide/getting-started-signing-in'];
    console.log(`\nEvery page (${withIds.length}), desktop and phone, light and dark, side by side`);
    await Promise.all([pagesIn(browser, DESKTOP, 'light', withIds), pagesIn(browser, DESKTOP, 'dark', withIds), pagesIn(browser, PHONE, 'light', withIds), pagesIn(browser, PHONE, 'dark', withIds)]);
  } finally {
    await browser.close();
  }
  const seconds = Math.round((Date.now() - STARTED) / 1000);
  console.log(`\nTotal time ${seconds} s (limit ${LIMIT_SECONDS} s).`);
  if (seconds > LIMIT_SECONDS) { failures += 1; console.log('  FAIL  the walk-through took longer than five minutes'); }
  console.log(`${passes} checks passed, ${failures} failed.`);
  process.exit(failures ? 1 : 0);
}

main_().catch((e) => { console.error(e); process.exit(1); });
