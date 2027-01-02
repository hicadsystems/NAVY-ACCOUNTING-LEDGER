#!/usr/bin/env node
'use strict';

/*
 * Walk-through of sign-in, users, roles and privileges, the audit trail, the session lock and sign-out.
 * Uses the Playwright installed on the machine (not a project dependency):
 *
 *   npm run migrate:up && npm run seed          # a fresh demo database
 *   npm start                                   # the app on :3000
 *   PORT=3001 SESSION_IDLE_MINUTES=0.1 SESSION_SERVER_GRACE_SECONDS=20 node src/server.js
 *                                               # a second server that locks after 6 s idle
 *   NODE_PATH=$(npm root -g) node tests/e2e/access-walkthrough.js
 *
 * BASE and IDLE_BASE change the two addresses; SHOTS=<dir> saves screenshots there. Every account signs in with a
 * two-step code: it reads .env for the database and the encryption key (scripts/dev/two-step.js).
 * Exits non-zero when a check fails or the run takes over 5 minutes. Browser errors fail the run.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const twoStep = require('../../scripts/dev/two-step');

const BASE = process.env.BASE || 'http://localhost:3000';
const IDLE_BASE = process.env.IDLE_BASE || 'http://localhost:3001';
const SHOTS = process.env.SHOTS || '';
const ADMIN = { username: 'admin', password: 'Ledger@123' };
// a role that may look at the dashboard and the static tables and nothing else
// what this person's menu holds after the dashboard
const SCHOOL_LINES = 'Personnel,Overview,Student Records,Payment Processing,Student Claims,School Administration,School Reports,Reports,Static Table';
const LIMITED = { username: 'school', password: 'Ledger@123' };
const TABLES = ['rank', 'states', 'local-government', 'relationship'];
// the accounting screens and every action each has
const ACCOUNTING = { 'accounts.funds': ['view', 'add', 'edit'], 'accounts.chart': ['view', 'add', 'edit', 'delete'], 'accounts.documents': ['view', 'add', 'edit', 'delete', 'approve'], 'accounts.history': ['view'], 'accounts.trial': ['view'], 'accounts.monthend': ['view', 'add', 'approve'], 'accounts.yearend': ['view', 'add', 'approve'], 'accounts.opening': ['view', 'add', 'approve'] };
// the personnel and contribution screens, the same way
const PERSONNEL = { 'members.register': ['view'], 'members.refresh': ['view', 'add', 'approve'], 'members.beneficiaries': ['view', 'add', 'edit', 'approve'], 'contributions.monthly': ['view'], 'contributions.rates': ['view', 'add', 'approve'],
  'payroll.months': ['view', 'add', 'edit', 'approve'], 'payroll.codes': ['view', 'edit', 'approve'], 'investments.register': ['view', 'add', 'edit', 'approve'] };
// loans
const LOANS = { 'loans.register': ['view', 'add', 'approve'], 'loans.payments': ['view', 'add', 'approve'], 'loans.repayments': ['view', 'add', 'approve'], 'loans.types': ['view', 'add', 'edit', 'approve'], 'loans.reports': ['view'] };
// claims and NAVIP
const CLAIMS = { 'claims.register': ['view', 'add', 'approve'], 'claims.payments': ['view', 'add', 'approve'], 'claims.types': ['view', 'add', 'edit', 'approve'], 'claims.reports': ['view'], 'navip.records': ['view', 'add', 'edit'], 'navip.reports': ['view'] };
// and the school's
const SCHOOL = { 'school.home': ['view'], 'school.students': ['view', 'add', 'edit'], 'school.payments': ['view', 'add', 'approve'], 'school.claims': ['view', 'add', 'approve'], 'school.parents': ['view', 'add', 'edit'], 'school.setup': ['view', 'add', 'edit', 'approve'], 'school.terms': ['view', 'add', 'approve'], 'school.reports': ['view'] };
const ADMIN_TABS = ['users', 'roles', 'password', 'audit', 'settings'];
const NOT_ALLOWED = 'You Do Not Have Access to This Page';
const LIMIT_SECONDS = 300;
const STARTED = Date.now();
const TAG = String(STARTED % 1000000);
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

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
  await page.waitForTimeout(350); // let a dialog or the lock finish opening before the picture
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

/** A browser context in one layout and theme, collecting browser errors. */
async function open(browser, { viewport, theme, base = BASE }) {
  // no service worker: the installable walkthrough, run at the same time, moves a file's time and every open page
  // of this checkout would offer the new version over a dialog's buttons
  const context = await browser.newContext({ viewport, colorScheme: theme, deviceScaleFactor: 1, isMobile: viewport.width < 700, hasTouch: viewport.width < 700, serviceWorkers: 'block' });
  const errors = [];
  // responses the walk-through provokes on purpose (403, 423, a wrong password)
  const expected = new Set([403, 422, 423]);
  // the User Guide's pictures are built apart from the app and are not this walk-through's concern
  const isGuidePicture = (url) => /\/api\/guide\/pictures\//.test(url || '');
  context.on('page', (p) => watch(p));
  function watch(p) {
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const status = Number((/status of (\d{3})/.exec(m.text()) || [])[1]);
      if (expected.has(status)) return;
      if (status === 404 && isGuidePicture(m.location().url)) return;
      errors.push(`console: ${m.text()}`);
    });
  }
  const page = await context.newPage();
  return { context, page, errors, base };
}

// the password, then the authenticator code (scripts/dev/two-step.js)
const signIn = (page, base, who) => twoStep.signIn(page, base, who);

const api = (page, method, url, data) => page.evaluate(async ({ method, url, data }) => {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'X-Requested-With': 'navy-ledger', ...(data && !(data instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  let body = null;
  try { body = await res.json(); } catch (_) { body = null; }
  return { status: res.status, body };
}, { method, url, data });

async function latestAudit(page, query = '') {
  const res = await api(page, 'GET', `/api/audit?pageSize=100${query ? `&${query}` : ''}`);
  return res.body ? res.body.data : [];
}

const isLockShown = (page) => page.locator('#lock').isVisible();
// the screen locks at once and tells the server alongside (public/js/shell/lock.js); the server's answer says it has the lock
const lockAnswered = (page) => page.waitForResponse((r) => new URL(r.url()).pathname === '/api/auth/lock' && r.request().method() === 'POST');

async function lockFromMenu(page, phone) {
  if (phone) {
    await page.click('#phone-header button[aria-label="Account"]');
  } else {
    await page.click('#rail button[aria-haspopup="menu"]');
  }
  const told = lockAnswered(page);
  await page.getByRole('menuitem', { name: 'Lock Screen' }).click();
  await page.waitForSelector('#lock', { state: 'visible' });
  await told;
}

const headingReady = (page) => page.waitForSelector('#app-main h1, #app-main h2', { timeout: 15000 });
const auditTotal = async (page) => (await api(page, 'GET', '/api/audit?pageSize=1')).body.meta.total;
const dialogOf = (page) => page.locator('#overlay-root [role="dialog"]').last();

// ---------------------------------------------------------------------------
// The administrator: sees and can do everything; every write is audited.
// ---------------------------------------------------------------------------
async function adminDesktop(browser, theme) {
  console.log(`\nAdministrator, desktop, ${theme}`);
  const { context, page, errors } = await open(browser, { viewport: DESKTOP, theme });
  await signIn(page, BASE, ADMIN);
  await page.waitForSelector('text=Open Balance Is Not Loaded');
  check(page.url().endsWith('#dashboard'), 'lands on the dashboard');
  const railItems = await page.locator('#rail nav a').count();
  check(railItems === 17, 'the rail shows the 17 lines of a fund that lends (no Contribution, no Navip)', `${railItems}`);
  check(await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light') === theme, `the page is drawn ${theme}`);
  await shot(page, `admin-dashboard-${theme}`);

  await page.goto(`${BASE}/app.html#tables/rank`);
  await page.waitForSelector('#app-main table tbody tr');
  check(await page.getByRole('button', { name: 'Add Rank' }).first().isVisible(), 'Add Rank shows on the list');
  check(await page.getByRole('button', { name: 'Print List' }).first().isVisible(), 'Print List shows on the list');
  const tabs = await page.locator('#module-tabs a').filter({ visible: true }).count();
  check(tabs === 5, 'all five Static Table tabs show', `${tabs}`);

  await page.goto(`${BASE}/app.html#admin/users`);
  await page.waitForSelector('#app-main table tbody tr');
  check(await page.getByRole('button', { name: 'Add User' }).first().isVisible(), 'Add User shows on Manage Users');
  const adminTabs = await page.locator('#module-tabs a').filter({ visible: true }).count();
  check(adminTabs === 5, 'all five System Administration tabs show', `${adminTabs}`);
  await shot(page, `admin-users-${theme}`);

  // a write through the screen: change a row of a static table in its dialog
  const made = await api(page, 'POST', '/api/tables/relationship', { name: `Walk Kin ${TAG}${theme}`, code: `K${theme === 'dark' ? 'D' : 'L'}${TAG.slice(-3)}` });
  check(made.status === 201, 'a throwaway relationship to edit', JSON.stringify(made.body && made.body.error));
  const kin = made.body.data;
  await page.goto(`${BASE}/app.html#tables/relationship`);
  await page.waitForSelector('#app-main table tbody tr');
  await page.fill('#app-main input[type="search"]', kin.name);
  await page.getByRole('button', { name: `Edit ${kin.name}` }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  check(await dialog.getByRole('button', { name: 'Delete' }).isVisible(), 'Delete shows on the record');
  const renamed = `${kin.name} Renamed`;
  await dialog.locator('input[name="name"]').fill(renamed);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('text=Relationship updated.', { timeout: 10000 });
  let rows = await latestAudit(page, 'action=UPDATE&table=ref_relationship');
  let entry = rows.find((r) => String(r.recordId) === String(kin.id));
  let detail = entry ? (await api(page, 'GET', `/api/audit/${entry.id}`)).body.data : null;
  check(detail && detail.changes.some((c) => c.field === 'name' && c.from === kin.name && c.to === renamed), 'editing a row leaves an UPDATE audit row with the change', JSON.stringify(detail && detail.changes));

  // every other write, through the API the screens call
  const ids = {}; // table name -> record id
  const writes = async (slug, table, body, change, label) => {
    const c = await api(page, 'POST', `/api/tables/${slug}`, body);
    check(c.status === 201, `create a ${label}`, JSON.stringify(c.body && c.body.error));
    const id = c.body.data && c.body.data.id;
    const u = await api(page, 'PUT', `/api/tables/${slug}/${id}`, { ...body, ...change });
    check(u.status === 200, `update a ${label}`, JSON.stringify(u.body && u.body.error));
    ids[table] = id;
    return id;
  };
  const code = `${theme === 'dark' ? 'D' : 'L'}${TAG.slice(-4)}`;
  const rankId = await writes('rank', 'ref_rank', { name: `Walk Rank ${TAG}${theme}`, code, sort_order: 900 }, { sort_order: 901 }, 'rank');
  const stateId = await writes('states', 'ref_state', { name: `Walk State ${TAG}${theme}`, code }, { name: `Walk State ${TAG}${theme} Two` }, 'state');
  const lgaId = await writes('local-government', 'ref_local_government', { name: `Walk Area ${TAG}${theme}`, state_id: stateId, code }, { name: `Walk Area ${TAG}${theme} Two` }, 'local government');
  for (const [slug, id, label] of [['local-government', lgaId, 'local government'], ['states', stateId, 'state'], ['rank', rankId, 'rank'], ['relationship', kin.id, 'relationship']]) {
    const d = await api(page, 'DELETE', `/api/tables/${slug}/${id}`);
    check(d.status === 200, `delete a ${label}`, JSON.stringify(d.body && d.body.error));
  }
  ids.ref_relationship = kin.id;
  rows = await latestAudit(page);
  for (const [table, id] of Object.entries(ids)) {
    const seen = rows.filter((r) => r.table === table && String(r.recordId) === String(id)).map((r) => r.action);
    check(['INSERT', 'UPDATE', 'DELETE'].every((a) => seen.includes(a)), `audit: ${table} INSERT, UPDATE, DELETE`, seen.join(','));
  }

  const allRoles = (await api(page, 'GET', '/api/access/roles')).body.data;
  const school = allRoles.find((r) => r.name === 'School Officer');
  const roleName = `WT Access ${TAG}${theme}`;
  const roleMade = await api(page, 'POST', '/api/access/roles', { name: roleName, description: 'Walk-through', privileges: { 'tables.rank': ['view'] } });
  check(roleMade.status === 201, 'create a role', JSON.stringify(roleMade.body && roleMade.body.error));
  const roleId = roleMade.body.data && roleMade.body.data.id;
  const roleEdit = await api(page, 'PUT', `/api/access/roles/${roleId}`, { name: roleName, description: 'Walk-through, changed', privileges: { 'tables.rank': ['view', 'add'] } });
  check(roleEdit.status === 200, 'update a role', JSON.stringify(roleEdit.body && roleEdit.body.error));
  const roleGone = await api(page, 'DELETE', `/api/access/roles/${roleId}`);
  check(roleGone.status === 200, 'delete a role', JSON.stringify(roleGone.body && roleGone.body.error));

  const username = `wt.access.${TAG}.${theme}`;
  const account = { username, fullName: 'Walk Account', roleId: school.id, email: `${username}@example.test`, phone: '08030000000' };
  const userMade = await api(page, 'POST', '/api/users', account);
  check(userMade.status === 201 && !!userMade.body.data.oneTimePassword, 'create a user, with a one-time password', JSON.stringify(userMade.body && userMade.body.error));
  const userId = userMade.body.data && userMade.body.data.user.id;
  const userEdit = await api(page, 'PUT', `/api/users/${userId}`, { ...account, fullName: 'Walk Account Two' });
  check(userEdit.status === 200, 'update a user', JSON.stringify(userEdit.body && userEdit.body.error));
  const reset = await api(page, 'POST', `/api/users/${userId}/reset-password`);
  check(reset.status === 200, 'reset a user\'s password', JSON.stringify(reset.body && reset.body.error));
  const off = await api(page, 'POST', `/api/users/${userId}/deactivate`);
  check(off.status === 200, 'deactivate a user', JSON.stringify(off.body && off.body.error));
  const on = await api(page, 'POST', `/api/users/${userId}/reactivate`);
  check(on.status === 200, 'reactivate a user', JSON.stringify(on.body && on.body.error));
  check((await api(page, 'POST', `/api/users/${userId}/deactivate`)).status === 200, 'leave the walk-through account deactivated');

  rows = await latestAudit(page);
  const of = (table, recordId) => rows.filter((r) => r.table === table && r.recordId === recordId);
  const roleSeen = of('roles', roleName).map((r) => r.action);
  check(['INSERT', 'UPDATE', 'DELETE'].every((a) => roleSeen.includes(a)), 'audit: role INSERT, UPDATE, DELETE', roleSeen.join(','));
  const userSeen = of('users', username).map((r) => r.action);
  check(userSeen.includes('INSERT') && userSeen.filter((a) => a === 'UPDATE').length >= 4, 'audit: user INSERT and UPDATE (details, reset, deactivate, reactivate)', userSeen.join(','));
  const written = [...of('roles', roleName), ...of('users', username)];
  check(written.length > 0 && written.every((r) => r.username === 'admin' && r.ip), 'audit rows name who and where from');

  // a refused write leaves no audit row
  const before = await auditTotal(page);
  const bad = await api(page, 'POST', '/api/tables/rank', { name: '' });
  const after = await auditTotal(page);
  check(bad.status === 422 && after === before, 'a refused write leaves no audit row', `${bad.status} ${before} ${after}`);

  // audit read endpoints: paging, filters
  const paged = await api(page, 'GET', '/api/audit?page=1');
  check(paged.body.meta.pageSize === 25 && Array.isArray(paged.body.data), 'audit list pages 25 a time on the server');
  const today = new Date().toISOString().slice(0, 10);
  const byDate = await api(page, 'GET', `/api/audit?from=${today}&to=${today}&user=admin&action=INSERT`);
  check(byDate.status === 200 && byDate.body.data.length > 0 && byDate.body.data.every((r) => r.action === 'INSERT' && r.username === 'admin'), 'audit filters by date, user and action');
  const filters = await api(page, 'GET', '/api/audit/filters');
  check(filters.body.data.actions.includes('UNLOCK') && ['ref_state', 'roles', 'users'].every((t) => filters.body.data.tables.includes(t)), 'audit filter choices');

  // the demo roles and what each holds
  const catalogue = (await api(page, 'GET', '/api/access/privileges')).body.data;
  const screens = catalogue.modules.flatMap((m) => m.screens);
  const total = screens.reduce((k, s) => k + s.actions.length, 0);
  const admin = allRoles.find((r) => r.name === 'Administrator');
  const count = (privileges) => Object.values(privileges).reduce((n, a) => n + a.length, 0);
  check(count(admin.privileges) === total, 'the Administrator holds every privilege', `${count(admin.privileges)} of ${total}`);
  const flat = (privileges) => Object.entries(privileges).flatMap(([s, actions]) => actions.map((a) => `${s}:${a}`)).sort().join(' ');
  const everyTable = [...TABLES, 'bank'];
  const lookOnly = Object.fromEntries([['dashboard.home', ['view']], ...everyTable.map((t) => [`tables.${t}`, ['view']])]);
  // of the accounting, personnel, contribution, payroll, loan and school screens, the actions among `actions` that a screen has
  const accounting = (actions, screens = { ...ACCOUNTING, ...PERSONNEL, ...LOANS, ...CLAIMS, ...SCHOOL }) => Object.fromEntries(Object.entries(screens).map(([s, all]) => [s, all.filter((a) => actions.includes(a))]));
  const statements = { 'reports.statements': ['view'] };
  const approving = allRoles.find((r) => r.name === 'Approving Officer');
  check(approving && flat(approving.privileges) === flat({ ...lookOnly, ...accounting(['view', 'approve']), ...statements }), 'the Approving Officer role also views the accounts, personnel and statements and approves, and enters nothing', approving && flat(approving.privileges));
  for (const [name, own, also] of [['Loans Officer', accounting(['view', 'add', 'edit'], { ...LOANS, ...CLAIMS }), ', enters loans and claims and approves none'], ['School Officer', accounting(['view', 'add', 'edit'], SCHOOL), ', enters the school’s records and approves nothing']]) {
    const role = allRoles.find((r) => r.name === name);
    check(role && flat(role.privileges) === flat({ ...lookOnly, 'members.register': ['view'], ...own }), `the ${name} role views the dashboard, the static tables and the members only${also}`, role && flat(role.privileges));
  }
  const keeper = Object.fromEntries([['dashboard.home', ['view']], ...everyTable.map((t) => [`tables.${t}`, ['view', 'add', 'edit', 'delete']])]);
  const accountant = allRoles.find((r) => r.name === 'Accountant');
  check(accountant && flat(accountant.privileges) === flat({ ...keeper, ...accounting(['view', 'add', 'edit', 'delete'], { ...ACCOUNTING, ...PERSONNEL, ...LOANS, ...CLAIMS }), ...statements }), 'the Accountant role also keeps the static tables, the accounts and personnel, views the statements, and approves nothing', accountant && flat(accountant.privileges));
  const auditor = allRoles.find((r) => r.name === 'Auditor');
  check(auditor && flat(auditor.privileges) === flat(Object.fromEntries(screens.map((s) => [s.screen, ['view']]))), 'the Auditor role views every screen and changes nothing', auditor && flat(auditor.privileges));

  // every page opens for the administrator
  const pages = ['dashboard', ...TABLES.map((t) => `tables/${t}`), ...ADMIN_TABS.map((t) => `admin/${t}`), 'guide'];
  const blocked = [];
  for (const route of pages) {
    await page.goto(`${BASE}/app.html#${route}`);
    await headingReady(page);
    await page.waitForTimeout(300);
    if (await page.getByText(NOT_ALLOWED).count()) blocked.push(route);
  }
  check(blocked.length === 0, `every page opens for the administrator (${pages.length})`, blocked.join(', '));
  await page.keyboard.press('Escape');

  // ---- session lock from the menu, wrong and right password, other tabs
  await page.goto(`${BASE}/app.html#tables/rank`);
  await page.waitForSelector('#app-main table tbody tr');
  const second = await context.newPage();
  await second.goto(`${BASE}/app.html#tables/states`);
  await second.waitForSelector('#app-main table tbody tr');
  await lockFromMenu(page, false);
  check(await isLockShown(page), 'Lock Screen locks the session');
  check(await page.locator('#lock-reason').innerText() === 'You locked this session', 'the lock says why');
  check(await page.locator('#shell').evaluate((n) => getComputedStyle(n).visibility === 'hidden' && n.inert), 'the page underneath is hidden and inert');
  await second.waitForSelector('#lock', { state: 'visible', timeout: 5000 });
  check(await isLockShown(second), 'the other tab locks too');
  check(await second.locator('#shell').evaluate((n) => getComputedStyle(n).visibility === 'hidden'), 'the other tab hides its data');
  const refused = await api(page, 'GET', '/api/tables/states');
  check(refused.status === 423, 'the server refuses data while locked (423)', `${refused.status}`);
  await shot(page, `lock-desktop-${theme}`);
  await page.fill('#lock-pass', 'not-the-password');
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock-err:not(.hidden)');
  check((await page.locator('#lock-err').innerText()) === 'Wrong password', 'a wrong password is refused');
  check(await isLockShown(page), 'still locked after a wrong password');
  await shot(page, `lock-wrong-desktop-${theme}`);
  await page.fill('#lock-pass', ADMIN.password);
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock', { state: 'hidden' });
  check(!(await isLockShown(page)), 'the right password unlocks');
  await second.waitForSelector('#lock', { state: 'hidden', timeout: 5000 });
  check(!(await isLockShown(second)), 'the other tab unlocks too');
  check((await api(page, 'GET', '/api/tables/states')).status === 200, 'data flows again after unlock');
  rows = await latestAudit(page, 'user=admin');
  check(rows.some((r) => r.action === 'LOCK') && rows.some((r) => r.action === 'UNLOCK'), 'lock and unlock are in the audit trail');

  // ---- Sign Out from the lock screen; the other tab signs out too
  await lockFromMenu(page, false);
  await Promise.all([page.waitForURL(/index\.html/), page.click('#lock button:has-text("Sign Out")')]);
  check(page.url().includes('index.html'), 'Sign Out on the lock screen signs out');
  await second.waitForURL(/index\.html/, { timeout: 5000 }).catch(() => {});
  check(second.url().includes('index.html'), 'the other tab signs out too');
  const gone = await api(page, 'GET', '/api/auth/status');
  check(gone.status === 200 && gone.body.data.signedIn === false, 'the session has ended on the server');

  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

async function adminPhone(browser, theme) {
  console.log(`\nAdministrator, phone, ${theme}`);
  const { context, page, errors } = await open(browser, { viewport: PHONE, theme });
  await signIn(page, BASE, ADMIN);
  await page.waitForSelector('text=Open Balance Is Not Loaded');
  const bar = (await page.locator('#bottom-bar > *').allInnerTexts()).map((t) => t.trim()).join(',');
  check(bar === 'Home,Documents,Personnel,Payroll,More', 'the bottom bar shows Home, the modules it holds and More', bar);
  await shot(page, `admin-dashboard-phone-${theme}`);
  await page.goto(`${BASE}/app.html#tables/states`);
  await page.locator('#app-main').getByText('Abia', { exact: true }).filter({ visible: true }).first().waitFor();
  check(await page.getByRole('button', { name: 'Add State' }).filter({ visible: true }).count() === 1, 'the Add State button shows on the list');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll on the list');
  await shot(page, `admin-states-phone-${theme}`);
  await lockFromMenu(page, true);
  check(await isLockShown(page), 'Lock Screen from the phone account menu');
  await shot(page, `lock-phone-${theme}`);
  await page.fill('#lock-pass', ADMIN.password);
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock', { state: 'hidden' });
  check(true, 'unlocks on a phone');
  await page.click('#bottom-bar button');
  await page.waitForSelector('#overlay-root [role="dialog"]');
  const tiles = await page.locator('#overlay-root [role="dialog"] a').count();
  check(tiles === 17, 'More lists every line of that menu', `${tiles}`);
  await page.keyboard.press('Escape');
  await page.click('#phone-header button[aria-label="Account"]');
  await Promise.all([page.waitForURL(/index\.html/), page.getByRole('menuitem', { name: 'Sign Out' }).click()]);
  const gone = await api(page, 'GET', '/api/auth/status');
  check(gone.status === 200 && gone.body.data.signedIn === false, 'Sign Out from the account menu ends the session');
  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// The printed lists (Chromium, from the templates): each opens in the app's own preview with its pages.
// ---------------------------------------------------------------------------
async function printouts(browser) {
  console.log('\nPrintouts: the static table lists, desktop, light');
  const { context, page, errors } = await open(browser, { viewport: DESKTOP, theme: 'light' });
  await signIn(page, BASE, ADMIN);
  const dlg = () => dialogOf(page);
  await page.goto(`${BASE}/app.html#tables/states`);
  await page.waitForSelector('#app-main table tbody tr');
  await page.getByRole('button', { name: 'Print List' }).click();
  await dlg().locator('[data-pdf-stage][data-ready="1"]').waitFor({ timeout: 30000 });
  const pages = await dlg().locator('canvas[data-pdf-page]').count();
  check(pages >= 1 && new RegExp(`${pages} pages?`).test(await dlg().locator('[data-pdf-count]').innerText()), 'States list: the preview draws its pages itself and shows the count', `${pages}`);
  check(/States: List/.test(await dlg().innerText()), 'States list: the preview is titled');
  check((await dlg().locator('iframe, embed, object').count()) === 0, 'States list: no browser PDF viewer in the preview');
  await shot(page, 'print-states-preview');
  const download = page.waitForEvent('download');
  await dlg().getByRole('button', { name: 'Download PDF' }).click();
  const file = (await download).suggestedFilename();
  check(file === 'NAVY-LEDGER_states_list.pdf', 'Download PDF: the list downloads as a PDF file', file);
  await page.keyboard.press('Escape');
  await dlg().waitFor({ state: 'detached' });
  for (const slug of TABLES) {
    const r = await page.evaluate(async (table) => {
      const res = await fetch(`/api/tables/${table}/print`, { credentials: 'include' });
      const buf = new Uint8Array(await res.arrayBuffer());
      return { status: res.status, head: String.fromCharCode(...buf.slice(0, 4)), size: buf.length, type: res.headers.get('content-type') };
    }, slug);
    check(r.status === 200 && r.head === '%PDF' && /pdf/.test(r.type) && r.size > 1500, `the ${slug} list prints as a PDF`, JSON.stringify(r));
  }
  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// The School Officer: looks at the dashboard and the static tables; 403 from every other API.
// ---------------------------------------------------------------------------
async function limitedRole(browser, viewport, theme) {
  const phone = viewport.width < 700;
  console.log(`\nSchool Officer, ${phone ? 'phone' : 'desktop'}, ${theme}`);
  const { context, page, errors } = await open(browser, { viewport, theme });
  await signIn(page, BASE, LIMITED);
  await page.waitForSelector('text=Nothing for Your Role Yet');
  check(page.url().endsWith('#dashboard'), 'lands on the dashboard');
  if (phone) {
    const bottom = await page.locator('#bottom-bar > *').allInnerTexts();
    check(bottom.map((t) => t.trim()).join(',') === 'Home,Personnel,School,Students,More', 'the bottom bar shows Home, Personnel, School, Students and More only', bottom.join(','));
    await page.click('#bottom-bar button');
    await page.waitForSelector('#overlay-root [role="dialog"]');
    const tiles = await page.locator('#overlay-root [role="dialog"] a').allInnerTexts();
    check(tiles.map((t) => t.trim()).join(',') === `Home,${SCHOOL_LINES}`, 'More lists no System Administration', tiles.join(','));
    await page.keyboard.press('Escape');
  } else {
    const rail = await page.locator('#rail nav a').allInnerTexts();
    check(rail.map((t) => t.trim()).join(',') === `Dashboard,${SCHOOL_LINES}`, 'the rail shows no System Administration', rail.join(','));
  }

  await page.goto(`${BASE}/app.html#tables/rank`);
  await page.locator('#app-main').getByText('Sub-Lieutenant').filter({ visible: true }).first().waitFor();
  check(await page.locator('#module-tabs a').filter({ visible: true }).count() === 5, 'the five static table tabs show');
  check(!(await page.getByRole('button', { name: 'Add Rank' }).count()), 'no Add Rank without the grant');
  if (!phone) {
    await page.getByRole('button', { name: 'View Sub-Lieutenant' }).click();
  } else {
    await page.locator('#app-main').getByText('Sub-Lieutenant').filter({ visible: true }).first().click();
  }
  const dialog = dialogOf(page);
  await dialog.waitFor();
  check(!(await dialog.getByRole('button', { name: 'Save' }).count()) && !(await dialog.getByRole('button', { name: 'Delete' }).count()), 'a row opens read-only: no Save, no Delete');
  check(await dialog.locator('input[name="name"]').isDisabled(), 'its fields cannot be typed in');
  await shot(page, `limited-rank-${phone ? 'phone' : 'desktop'}-${theme}`);
  await page.keyboard.press('Escape');

  await page.goto(`${BASE}/app.html#admin/users`);
  await page.waitForSelector(`text=${NOT_ALLOWED}`);
  check(true, 'a page without the grant shows the not-allowed state');
  await shot(page, `limited-not-allowed-${phone ? 'phone' : 'desktop'}-${theme}`);
  await page.goto(`${BASE}/app.html#dashboard`);
  await page.waitForSelector('text=Nothing for Your Role Yet');
  await page.goto(`${BASE}/app.html#admin/audit`);
  await page.waitForSelector(`text=${NOT_ALLOWED}`);
  check(true, 'the audit trail is not shown to the School Officer role');

  // the account menu
  if (phone) await page.click('#phone-header button[aria-label="Account"]');
  else await page.click('#rail button[aria-haspopup="menu"]');
  const menu = await page.getByRole('menuitem').allInnerTexts();
  check(['Change Password', 'Lock Screen', 'Sign Out'].every((w) => menu.some((t) => t.includes(w))), 'the account menu has Change Password, Lock Screen and Sign Out', menu.join(','));
  await page.keyboard.press('Escape');

  if (!phone) {
    const forbidden = [
      ['GET', '/api/users'], ['GET', '/api/users/meta'], ['GET', '/api/users/lookup?q=admin'], ['GET', '/api/users/1'],
      ['POST', '/api/users', { username: 'x.walk' }], ['PUT', '/api/users/1', { fullName: 'x' }],
      ['POST', '/api/users/1/deactivate'], ['POST', '/api/users/1/reactivate'], ['POST', '/api/users/1/reset-password'],
      ['POST', '/api/users/1/reset-2fa'], ['POST', '/api/users/1/unlock'],
      ['GET', '/api/access/roles'], ['GET', '/api/access/privileges'], ['POST', '/api/access/roles', { name: 'x' }],
      ['PUT', '/api/access/roles/1', { name: 'x' }], ['DELETE', '/api/access/roles/1'],
      ['GET', '/api/audit'], ['GET', '/api/audit/filters'], ['GET', '/api/audit/1'],
      ['GET', '/api/settings'], ['PUT', '/api/settings/anything', {}],
      ...TABLES.flatMap((t) => [['POST', `/api/tables/${t}`, { name: 'x' }], ['PUT', `/api/tables/${t}/1`, { name: 'x' }], ['DELETE', `/api/tables/${t}/1`]]),
    ];
    const wrong = [];
    for (const [method, url, body] of forbidden) {
      const res = await api(page, method, url, body);
      if (res.status !== 403 || !res.body || !res.body.error || res.body.error.code !== 'FORBIDDEN') wrong.push(`${method} ${url} ${res.status}`);
    }
    check(wrong.length === 0, `403 FORBIDDEN from every other API (${forbidden.length} tried)`, wrong.join(', '));
    const allowed = [...TABLES.map((t) => `/api/tables/${t}`), '/api/tables/states/print', '/api/lookups', '/api/auth/me'];
    const refused = [];
    for (const url of allowed) {
      const status = await page.evaluate(async (u) => (await fetch(u, { credentials: 'include' })).status, url);
      if (status !== 200) refused.push(`${url} ${status}`);
    }
    check(refused.length === 0, 'the role\'s own reads are allowed (the tables, a printed list, lookups, itself)', refused.join(', '));
  }

  // the lock works for this role too
  await page.goto(`${BASE}/app.html#tables/rank`);
  await page.locator('#app-main').getByText('Sub-Lieutenant').filter({ visible: true }).first().waitFor();
  await lockFromMenu(page, phone);
  await page.fill('#lock-pass', LIMITED.password);
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock', { state: 'hidden' });
  check(true, 'the School Officer locks and unlocks');

  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// The lock after idle time (the second server locks after 6 seconds).
// ---------------------------------------------------------------------------
async function idleLock(browser, viewport, theme) {
  const phone = viewport.width < 700;
  console.log(`\nIdle lock, ${phone ? 'phone' : 'desktop'}, ${theme}`);
  const { context, page, errors } = await open(browser, { viewport, theme, base: IDLE_BASE });
  const told = lockAnswered(page);
  await signIn(page, IDLE_BASE, ADMIN);
  await page.waitForSelector('#lock', { state: 'visible', timeout: 15000 });
  await told;
  check(await isLockShown(page), 'the session locks after the idle time');
  check(await page.locator('#lock-reason').innerText() === 'Locked while you were away', 'it says it locked while you were away');
  await shot(page, `lock-idle-${phone ? 'phone' : 'desktop'}-${theme}`);
  const refused = await api(page, 'GET', '/api/tables/states');
  check(refused.status === 423, 'the server refuses data after the idle lock', `${refused.status}`);
  await page.fill('#lock-pass', 'wrong');
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock-err:not(.hidden)');
  check(await isLockShown(page), 'a wrong password keeps it locked');
  await page.fill('#lock-pass', ADMIN.password);
  await page.click('#lock-form button[type="submit"]');
  await page.waitForSelector('#lock', { state: 'hidden' });
  check(true, 'the right password unlocks');
  const rows = await latestAudit(page, 'user=admin');
  const lock = rows.find((r) => r.action === 'LOCK');
  const detail = lock ? (await api(page, 'GET', `/api/audit/${lock.id}`)).body.data : null;
  check(detail && detail.changes.some((c) => String(c.to).includes('idle')), 'the idle lock is in the audit trail as idle');
  // a session left without requests past the idle time and grace is locked by the server
  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

async function serverIdle(browser) {
  console.log('\nServer-side idle lock (tab closed)');
  const { context, page, errors } = await open(browser, { viewport: DESKTOP, theme: 'light', base: IDLE_BASE });
  await signIn(page, IDLE_BASE, ADMIN);
  const cookies = await context.cookies();
  await page.close();
  // 6 s idle + 20 s grace, no requests: the server locks it on the next request
  await new Promise((r) => setTimeout(r, 28000));
  const fresh = await context.newPage();
  await fresh.goto(`${IDLE_BASE}/app.html#tables/states`);
  await fresh.waitForSelector('#lock', { state: 'visible', timeout: 10000 });
  check(await isLockShown(fresh), 'a session idle past the limit opens locked');
  check(!(await fresh.locator('#app-main table').count()), 'and draws no data underneath');
  await fresh.fill('#lock-pass', ADMIN.password);
  await fresh.click('#lock-form button[type="submit"]');
  await fresh.waitForSelector('#app-main table tbody tr', { timeout: 10000 });
  check(true, 'the page draws once unlocked');
  check(cookies.length > 0 && errors.length === 0, 'no browser errors', errors.join(' | '));
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await adminDesktop(browser, 'light');
    await adminDesktop(browser, 'dark');
    await adminPhone(browser, 'light');
    await adminPhone(browser, 'dark');
    await printouts(browser);
    await limitedRole(browser, DESKTOP, 'light');
    await limitedRole(browser, DESKTOP, 'dark');
    await limitedRole(browser, PHONE, 'light');
    await limitedRole(browser, PHONE, 'dark');
    await idleLock(browser, DESKTOP, 'dark');
    await idleLock(browser, PHONE, 'light');
    await serverIdle(browser);
  } catch (err) {
    failures += 1;
    console.log(`  FAIL  walk-through stopped: ${err.message}`);
  } finally {
    await browser.close();
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= LIMIT_SECONDS, `the walk-through runs within ${LIMIT_SECONDS / 60} minutes`, `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed`);
  console.log(`Total time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
})();
