#!/usr/bin/env node
'use strict';

/*
 * Walks through the design demo (demo.html, opened from the disk) with the Playwright installed on the machine:
 *
 *   npm run demo:build
 *   NODE_PATH=$(npm root -g) node docs/design/walkthrough.js            (1, 2 and 4 below)
 *   NODE_PATH=$(npm root -g) node docs/design/walkthrough.js buttons    (3: every button)
 *
 * 1. Every page at 1440 and 390 px, light and dark: a heading, nothing scrolling sideways, nothing half filled in.
 * 2. Every page in its empty, loading, error and not-allowed states.
 * 3. Every button of every page and of the dialogs they open (as the Accountant and the Approving Officer, and
 *    as the Administrator for the screens only they open), so each dialog, confirmation and upload result is
 *    drawn.
 * 4. The flows that carry the rules: the second person, Confirm It Is You, reversal, taking a payroll month in,
 *    the uploads, the printouts.
 * Any browser error fails it. SHOTS=<dir> saves a picture of each page. It is in two runs so that each one
 * finishes within five minutes.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { loadData } = require('./load-data');

const BOOK = loadData().buildBook();
const DEMO = pathToFileURL(path.join(__dirname, 'demo.html')).href;
const SHOTS = process.env.SHOTS || '';
const STARTED = Date.now();
const LIMIT_SECONDS = 300; // the owner's rule
const WIDTHS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const STATES = ['empty', 'loading', 'error', 'denied'];

const batch = (pick) => BOOK.batches.find(pick).id;
const december = (source, cls) => batch((x) => x.period === '202612' && x.source === source && x.cls === cls);
const ROUTES = [
  'dashboard',
  ...['documents', 'chart', 'history', 'trial-balance', 'opening', 'month-end', 'year-end', 'funds'].map((s) => `accounts/${s}`),
  'members', 'members/1', 'members/2', 'members/18', 'members/refresh', 'profile',
  ...['monthly', 'discrepancies', 'rates'].map((s) => `contributions/${s}`),
  'payroll/months', 'payroll/codes',
  `payroll/batch/${december('navy', 1)}`, `payroll/batch/${december('navy', 2)}`, `payroll/batch/${december('navy', 3)}`, `payroll/batch/${december('ippis', 3)}`,
  `payroll/batch/${batch((x) => x.correction)}`, `payroll/batch/${batch((x) => x.withdrawn)}`,
  'loans', 'claims', 'navip', 'investments', 'school', 'reports',
  'tables/rank', 'tables/bank', 'tables/states',
  'admin/users', 'admin/roles', 'admin/password', 'admin/audit', 'admin/settings',
];

let passes = 0;
const failures = [];
function check(ok, label, detail = '') {
  if (ok) { passes += 1; return; }
  failures.push(`${label}${detail ? `: ${detail}` : ''}`);
  console.log(`  FAIL  ${label}${detail ? `: ${detail}` : ''}`);
}
const seconds = () => Math.round((Date.now() - STARTED) / 1000);

async function open(browser, width, theme = 'light') {
  const phone = width === 'phone';
  const context = await browser.newContext({ viewport: WIDTHS[width], colorScheme: theme, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  return { context, page, errors, width, theme };
}

let visit = 0;
// a fresh copy of the demo each time, so what one step changed never reaches the next
async function go(tab, route, user = 'admin', query = '') {
  visit += 1;
  await tab.page.goto(`${DEMO}?user=${user}&v=${visit}${query}#${route}`);
  await tab.page.waitForSelector('#view h1');
}

// nothing wider than its box, nothing half filled in
async function looksRight(tab, label) {
  const found = await tab.page.evaluate(() => {
    const open = !document.getElementById('overlay').classList.contains('hidden');
    const boxes = [document.getElementById('page')].concat(open ? [document.getElementById('dialog-body')] : []);
    const wide = boxes.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.id} by ${e.scrollWidth - e.clientWidth}px`);
    if (document.documentElement.scrollWidth > window.innerWidth + 1) wide.push('the window');
    document.querySelectorAll('#view table, #dialog-body table').forEach((t) => {
      if (t.getClientRects().length && t.scrollWidth > t.parentElement.clientWidth + 1) wide.push('a table');
    });
    const text = `${document.getElementById('view').innerText}\n${open ? document.getElementById('dialog').innerText : ''}`;
    const bad = text.match(/.{0,30}(\bundefined\b|\bNaN\b|\[object |\bnull\b|Invalid Date).{0,20}/);
    return { wide: wide.join(', '), bad: bad ? bad[0] : '' };
  });
  check(!found.wide, `${label}: nothing scrolls sideways`, found.wide);
  check(!found.bad, `${label}: nothing half filled in`, found.bad);
  check(tab.errors.length === 0, `${label}: no browser error`, tab.errors.join(' | '));
  tab.errors.length = 0;
}

// both widths (and themes) walk side by side, to stay inside the time allowed
async function pages(browser) {
  const looks = Object.keys(WIDTHS).flatMap((width) => ['light', 'dark'].map((theme) => [width, theme]));
  await Promise.all(looks.map(async ([width, theme]) => {
    const tab = await open(browser, width, theme);
    for (const route of ROUTES) {
      await go(tab, route);
      await looksRight(tab, `${route} ${width} ${theme}`);
      if (SHOTS) await tab.page.screenshot({ path: path.join(SHOTS, `${route.replace(/\//g, '-')}-${width}-${theme}.png`) });
    }
    await tab.context.close();
  }));
}

async function states(browser) {
  await Promise.all(Object.keys(WIDTHS).map(async (width) => {
    const tab = await open(browser, width, width === 'phone' ? 'dark' : 'light');
    for (const route of ROUTES) {
      for (const state of STATES) {
        await go(tab, route, 'admin', `&state=${state}`);
        await looksRight(tab, `${route} ${width} ${state}`);
      }
    }
    await tab.context.close();
  }));
}

// the buttons showing now, one of each kind: the dialog's if one is open, else the page's
const buttons = (page) => page.evaluate(() => {
  const dialog = !document.getElementById('overlay').classList.contains('hidden');
  const skip = ['close', 'fold', 'theme', 'phone-preview', 'logout', 'sign-out', 'lock', 'account-menu', 'palette', 'search', 'page', 'demo-state'];
  const seen = new Set();
  const list = [];
  document.querySelectorAll(dialog ? '#dialog [data-act]' : '#view [data-act]').forEach((e) => {
    const { act } = e.dataset;
    if (skip.includes(act) || e.disabled || !e.getClientRects().length) return;
    const extra = ['to', 'kind', 'key', 'file', 'tab'].filter((k) => e.dataset[k] !== undefined).map((k) => `[data-${k}="${e.dataset[k]}"]`).join('');
    const selector = `${dialog ? '#dialog ' : '#view '}[data-act="${act}"]${extra}`;
    if (!seen.has(selector)) { seen.add(selector); list.push(selector); }
  });
  return list;
});
const press = async (page, selector) => {
  await page.locator(selector).locator('visible=true').first().click();
  await page.waitForTimeout(30);
};
// pressed from inside the page: hundreds of buttons would otherwise take longer than the whole time allowed
const tap = (page, selector) => page.evaluate((selector) => {
  const el = Array.from(document.querySelectorAll(selector)).find((e) => e.getClientRects().length);
  if (!el) throw new Error(`no button ${selector}`);
  el.click();
}, selector);

// buttons that do the same wherever they are: pressed once in a run
const SAME_EVERYWHERE = /data-act="(confirm-how|pdf-download|pdf-print|download|print-note|retry|fund-menu|fund-sheet)"/;

async function everyButton(browser) {
  const runs = [['accountant', 'desktop'], ['approver', 'desktop'], ['admin', 'desktop'], ['accountant', 'phone']];
  // one static table is enough: they are one screen
  const routes = ROUTES.filter((r) => !['tables/bank', 'tables/states'].includes(r));
  await Promise.all(runs.map(async ([user, width]) => {
    const tab = await open(browser, width);
    const done = new Set();
    let tried = 0;
    // the Administrator may open everything, so only what the others cannot is pressed again as them
    for (const route of routes.filter((r) => user !== 'admin' || r.startsWith('admin/') || r === 'tables/rank')) {
      const queue = [[]];
      while (queue.length) {
        const steps = queue.shift();
        const label = `${route} ${user} ${width} ${steps.join(' then ')}`;
        try {
          await go(tab, route, user);
          for (const s of steps) await tap(tab.page, s);
          if (steps.length) { tried += 1; await looksRight(tab, label); }
          // a third press only finishes a confirmation
          const finishing = steps.length === 2;
          if (steps.length > 2) continue;
          for (const next of await buttons(tab.page)) {
            if (finishing && !/data-act="(confirm-go|ask-go)"/.test(next)) continue;
            // the same button on the same kind of page is pressed once
            const key = SAME_EVERYWHERE.test(next) ? next : `${route.replace(/\d+$/, 'n')} ${steps.join('>')}>${next}`;
            if (!done.has(key) && !steps.includes(next)) { done.add(key); queue.push([...steps, next]); }
          }
        } catch (e) {
          check(false, label, e.message.split('\n')[0]);
          tab.errors.length = 0;
        }
      }
    }
    await tab.context.close();
    check(tried > 10, `${user} ${width}: the buttons were pressed`, String(tried));
    console.log(`  ${user} ${width}: ${tried} button paths pressed, done at ${seconds()}s`);
  }));
}

// ---- the flows ---------------------------------------------------------------------------------------------
const text = (tab, selector) => tab.page.locator(selector).innerText();
const has = async (tab, selector, pattern, label) => {
  const found = await text(tab, selector).catch(() => '');
  check(pattern.test(found), label, `looked for ${pattern} in "${found.slice(0, 160).replace(/\s+/g, ' ')}"`);
};
const view = (tab, pattern, label) => has(tab, '#view', pattern, label);
const dialog = (tab, pattern, label) => has(tab, '#dialog', pattern, label);
const toasted = (tab, pattern, label) => has(tab, '#toasts', pattern, label);
const act = (tab, name, extra = '') => press(tab.page, `[data-act="${name}"]${extra}`);
async function confirmIt(tab) {
  await dialog(tab, /Confirm It Is You/, 'Confirm It Is You is asked');
  await act(tab, 'confirm-go');
  await dialog(tab, /Enter your password/, 'Confirm It Is You wants the password');
  await tab.page.fill('#confirm-value', 'anything');
  await act(tab, 'confirm-go');
}
// sign out and in as someone else, keeping what has been done so far
async function signInAgain(tab, user, route) {
  await act(tab, 'account');
  await act(tab, 'sign-out');
  await tab.page.fill('#username', user);
  await tab.page.fill('#password', 'anything');
  await tab.page.locator('#password').press('Enter');
  await tab.page.evaluate((route) => { location.hash = `#${route}`; }, route);
  await tab.page.waitForSelector('#view h1');
}
// the month is chosen in the app's own drop-down
const chooseMonth = async (tab, key, month) => {
  const box = `#view [data-ui="${key}"]`;
  await press(tab.page, `${box} input[role="combobox"]`);
  await press(tab.page, `.cdd-open .custom-dropdown-item:has-text("${month}")`); // the list is drawn outside the page
  await tab.page.waitForTimeout(100);
};
const docId = (status, by) => BOOK.docs.find((d) => d.status === status && d.fund === 'NVP' && (!by || d.enteredBy === by)).id;

async function flows(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;

  // the person who entered a document sees why they cannot approve it
  await go(tab, 'accounts/documents', 'admin');
  await act(tab, 'doc-open', `[data-id="${docId('waiting', 'admin')}"]`);
  await dialog(tab, /another person must approve/i, 'own document: says why it cannot be approved');
  check(await page.locator('#dialog [data-act="doc-approve"]:not([disabled])').count() === 0, 'own document: cannot be approved');

  // a second person: reject asks a reason, approve asks to confirm and then posts
  await go(tab, 'accounts/documents', 'approver');
  await act(tab, 'doc-open', `[data-id="${docId('waiting', 'accountant')}"]`);
  await act(tab, 'doc-reject');
  await act(tab, 'ask-go');
  await dialog(tab, /Give a reason/, 'rejecting wants a reason');
  await page.fill('#reason', 'Wrong account');
  await act(tab, 'ask-go');
  await toasted(tab, /rejected/i, 'a document is rejected with a reason');
  await go(tab, 'accounts/documents', 'approver');
  await act(tab, 'doc-open', `[data-id="${docId('waiting', 'accountant')}"]`);
  await act(tab, 'doc-approve');
  await confirmIt(tab);
  await toasted(tab, /posted/i, 'an approved document is posted');

  // a new journal: the running difference, then sent for approval
  await go(tab, 'accounts/documents', 'accountant');
  await act(tab, 'doc-new', '[data-kind="journal"]');
  await page.fill('[data-doc-field="ref"]', 'MEMO-1');
  await page.fill('[data-doc-field="narration"]', 'Walkthrough transfer');
  for (const [i, number, side] of [[0, '1010-0001', 'dr'], [1, '1020-0001', 'cr']]) {
    await page.locator('#dialog [data-pick-input]').nth(i).fill(number);
    await press(page, `#dialog [data-act="pick"][data-title^="${number}"]`);
    await page.locator(`#dialog [data-line-field="${side}"][data-i="${i}"]`).fill(i ? '1,500.00' : '2,000.00');
  }
  await dialog(tab, /₦500\.00/, 'the difference between debit and credit is shown');
  check(await page.locator('#dialog [data-act="doc-submit"]').isDisabled(), 'an unbalanced document cannot be sent');
  await page.locator('#dialog [data-line-field="cr"][data-i="1"]').fill('2,000.00');
  await act(tab, 'doc-submit');
  await toasted(tab, /approval/i, 'a balanced document is sent for approval');
  await view(tab, /Walkthrough transfer/, 'it is in the list');

  // an amount with no account is not kept, even as a draft
  await go(tab, 'accounts/documents', 'accountant');
  await act(tab, 'doc-new', '[data-kind="journal"]');
  await page.fill('[data-doc-field="ref"]', 'MEMO-2');
  await page.fill('[data-doc-field="narration"]', 'Walkthrough draft');
  await page.locator('#dialog [data-line-field="dr"][data-i="0"]').fill('10.00');
  await act(tab, 'doc-save');
  await dialog(tab, /Choose the account|at least two lines/, 'a line without an account is not saved');

  // a posted document is reversed, never edited
  const posted = BOOK.docs.find((d) => d.ref === 'VCH-1020' && d.fund === 'NVP').id;
  await go(tab, 'accounts/documents', 'accountant');
  await chooseMonth(tab, 'docMonth', 'October 2026');
  await act(tab, 'doc-open', `[data-id="${posted}"]`);
  check(await page.locator('#dialog [data-act="doc-edit"]').count() === 0, 'a posted document cannot be edited');
  await act(tab, 'doc-reverse');
  await page.fill('#dialog [name="rev-reason"]', 'Paid twice');
  await act(tab, 'doc-reverse-go');
  await confirmIt(tab);
  await toasted(tab, /approval/i, 'a reversal is sent for approval');

  // payroll: take a month in, give IPPIS its total, send, approve and post by a second person
  await go(tab, 'payroll/months', 'accountant');
  await act(tab, 'batch-take', `[data-id="${december('navy', 1)}"]`);
  await act(tab, 'ask-go');
  await dialog(tab, /Reading [\s\S]*from payroll/, 'taking a month in shows that it is working');
  await page.waitForSelector('#view [data-act="batch-send"]');
  await view(tab, /Being Checked/, 'a month taken in is being checked');
  await act(tab, 'intab', '[data-to="posting"]');
  await view(tab, /NHQ Trustee/, 'the posting is shown account by account before it is made');
  await act(tab, 'batch-send');
  if (await page.locator('#dialog [data-act="ask-go"]').isVisible()) await act(tab, 'ask-go');
  await view(tab, /another person must approve/i, 'the one who took it in cannot approve it');
  await go(tab, `payroll/batch/${december('navy', 2)}`, 'approver');
  await act(tab, 'batch-approve');
  await confirmIt(tab);
  await view(tab, /Posted/, 'a second person approves and it posts');

  // a month payroll changed after posting is reversed by two people
  await go(tab, `payroll/batch/${batch((x) => x.correction)}`, 'accountant');
  await act(tab, 'batch-reverse');
  await page.fill('#dialog textarea', 'Payroll corrected the month');
  await act(tab, 'ask-go');
  await confirmIt(tab);
  await view(tab, /Reversal sent|Approve Reversal|another person/i, 'the reversal of a payroll month waits for a second person');

  // the second person approves the reversal, and the month can be taken in again
  const changed = batch((x) => x.correction);
  await go(tab, `payroll/batch/${changed}`, 'accountant');
  await act(tab, 'batch-reverse');
  await page.fill('#dialog textarea', 'Payroll corrected the month');
  await act(tab, 'ask-go');
  await confirmIt(tab);
  await signInAgain(tab, 'approver', `payroll/batch/${changed}`);
  await act(tab, 'batch-rev-approve');
  await confirmIt(tab);
  await signInAgain(tab, 'accountant', 'payroll/months');
  await chooseMonth(tab, 'payMonth', 'November 2026');
  check(await page.locator(`#view [data-act="batch-take"][data-id="${changed}"]`).count() === 1, 'a reversed payroll month can be taken in again');
  await act(tab, 'batch-take', `[data-id="${changed}"]`);
  await act(tab, 'ask-go');
  await page.waitForSelector('#view [data-act="batch-send"]');
  await view(tab, /Being Checked/, 'and it is taken in again');

  // month-end says what blocks closing
  await go(tab, 'accounts/month-end', 'accountant');
  await view(tab, /Blocks Closing/, 'month-end says what blocks closing');
  check(await page.locator('[data-act="month-send"]:not([disabled])').count() === 0, 'a blocked month cannot be sent for closing');

  // opening balances are checked before anything is loaded
  await go(tab, 'accounts/opening', 'accountant', '&fund=CRF');
  await act(tab, 'opening-upload');
  await act(tab, 'opening-file', '[data-file="bad"]');
  await dialog(tab, /nothing was loaded/, 'a file with mistakes loads nothing');
  await press(page, '#dialog [data-act="opening-upload"]');
  await act(tab, 'opening-file', '[data-file="good"]');
  await act(tab, 'opening-send');
  await view(tab, /another person must approve/i, 'opening balances wait for a second person');

  // the fund is in view, and can be changed
  await go(tab, 'dashboard', 'accountant');
  await has(tab, '#fund-box', /NAVIP[\s\S]*December 2026/, 'the fund and its open month are in the top bar');
  await act(tab, 'fund-menu');
  await act(tab, 'fund-set', '[data-id="DPF"]');
  await has(tab, '#fund-box', /Dependant/, 'the fund can be changed');

  // the printouts are drawn from the same figures
  const printouts = [
    ['accounts/documents', ['[data-act="doc-open"]', '[data-act="doc-print"]'], /VOUCHER/i],
    ['accounts/trial-balance', ['[data-act="trial-print"]'], /TRIAL BALANCE/i],
    ['accounts/history', ['[data-act="history-print"]'], /ACCOUNT HISTORY/i],
    ['members/2', ['[data-act="intab"][data-to="statement"]', '[data-act="statement-print"]'], /STATEMENT/i],
    [`payroll/batch/${december('navy', 3)}`, ['[data-act="batch-print"]'], /PAYROLL POSTING SUMMARY/i],
    ['contributions/discrepancies', ['[data-act="disc-print"]'], /DISCREPANCY/i],
    ['accounts/chart', ['[data-act="chart-print"]'], /CHART OF ACCOUNTS/i],
    ['accounts/funds', ['[data-act="funds-print"]'], /FUNDS/i],
    ['contributions/monthly', ['[data-act="month-print"]'], /MONTHLY CONTRIBUTIONS/i],
  ];
  for (const [route, steps, title] of printouts) {
    await go(tab, route, 'accountant');
    try {
      for (const s of steps) await press(page, s);
      const body = page.frameLocator('#pdf-frame').locator('body');
      await body.locator('.title').first().waitFor();
      const drawn = await body.innerText();
      check(title.test(drawn) && !/undefined|NaN|\[object/.test(drawn), `${route}: the printout is drawn`, drawn.slice(0, 80));
    } catch (e) {
      check(false, `${route}: the printout is drawn`, e.message.split('\n')[0]);
    }
  }
  await looksRight(tab, 'flows');
  await tab.context.close();
}

// members are read from payroll, linked to everything that points at them, and to their user account
async function people(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;

  for (const route of ['members', 'members/2']) {
    await go(tab, route, 'admin');
    const names = await page.locator('#view button, #view a').allInnerTexts();
    check(!names.some((t) => /^\s*(Add|Edit|Upload|Record|Change) .*(Member|Leaving|Number)/i.test(t)), `${route}: nobody can add or change a member, the Administrator included`, names.join(', '));
  }
  await view(tab, /From payroll, refreshed 28\/12\/2026 06:00/, 'a record says when it was refreshed from payroll');
  for (const label of ['Accounts', 'Contributions', 'Loans', 'Claims', 'NAVIP', 'Documents', 'Children in School', 'User Account']) await view(tab, new RegExp(label), `the record links to ${label}`);
  await act(tab, 'intab', '[data-to="family"]');
  await view(tab, /Spouse[\s\S]*Next of Kin/, 'the family is shown from payroll');

  await go(tab, 'members/refresh', 'admin');
  await view(tab, /Added[\s\S]*Changed[\s\S]*Left[\s\S]*Renumbered[\s\S]*To Settle/i, 'the last refresh says what it did');
  await act(tab, 'settle-open');
  await act(tab, 'settle-go');
  await dialog(tab, /give the reason/i, 'settling wants a choice and a reason');
  await page.locator('#dialog [name="settle"]').first().check();
  await page.fill('#dialog [name="reason"]', 'Same person, seen in payroll');
  await act(tab, 'settle-go');
  await confirmIt(tab);
  await view(tab, /Nothing to Settle/, 'the number is settled');
  await act(tab, 'refresh-now');
  await act(tab, 'ask-go');
  await page.waitForTimeout(1500);
  await view(tab, /by you|started by|Last run/i, 'payroll can be read again on demand');

  await go(tab, 'members/7', 'admin');
  await act(tab, 'intab', '[data-to="school"]');
  await act(tab, 'parent-picker');
  await dialog(tab, /From payroll[\s\S]*A child payroll does not have/, 'the picker offers the children payroll has, or one it does not');
  await page.locator('#dialog [name="child"]').first().check();
  await act(tab, 'parent-save');
  await view(tab, /From Payroll/, 'the child is in the school');
  await go(tab, 'school', 'admin');
  await act(tab, 'parent-picker');
  await act(tab, 'parent-kind', '[data-to="civilian"]');
  await dialog(tab, /Relationship/, 'a civilian parent or guardian is entered');

  // one member, one account; name and photo come from the member
  await go(tab, 'admin/users', 'admin');
  await act(tab, 'user-open', '[data-id="school"]');
  await act(tab, 'user-edit');
  const pickMember = async (svc) => {
    await page.locator('#dialog [data-pick-input]').first().fill(svc);
    await press(page, `#dialog [data-act="pick"][data-title^="${svc}"]`);
    await page.waitForTimeout(100);
  };
  await pickMember('NN/9006');
  await dialog(tab, /already has the account approver/, 'a member with an account cannot be linked to a second one');
  await pickMember('NN/9001');
  await dialog(tab, /Name and photo come from the member/, 'the name and photo come from the member');
  await act(tab, 'user-save');
  await view(tab, /NN\/9001/, 'the account shows its member');

  // seeing one's own record never lets one approve anything about oneself
  await go(tab, 'members/6', 'approver');
  await view(tab, /cannot approve anything about yourself/, 'own record: says so');
  const own = BOOK.docs.find((d) => d.ref === 'JV-MEM-12');
  await go(tab, 'accounts/documents', 'approver');
  await act(tab, 'doc-open', `[data-id="${own.id}"]`);
  await dialog(tab, /your own member record, so another person must approve/i, 'a document about yourself: says why it cannot be approved');
  check(await page.locator('#dialog [data-act="doc-approve"]:not([disabled])').count() === 0, 'a document about yourself cannot be approved');

  // My Profile
  await go(tab, 'dashboard', 'approver');
  await act(tab, 'account');
  await act(tab, 'profile');
  await view(tab, /Your photo comes from your member record/, 'a linked account shows the payroll photo');
  await go(tab, 'profile', 'admin');
  await act(tab, 'photo-upload');
  await act(tab, 'photo-file', '[data-file="bad"]');
  await dialog(tab, /not a picture/, 'a file that is not a picture is refused');
  await act(tab, 'photo-file', '[data-file="good"]');
  await page.locator('#crop-zoom').fill('2');
  await page.locator('#crop-area').press('ArrowLeft');
  await act(tab, 'photo-use');
  check(await page.locator('#view img[src^="data:image/png"]').count() > 0, 'the cropped photo is shown');
  await act(tab, 'photo-remove');
  await act(tab, 'ask-go');
  check(await page.locator('#view img[src^="data:image/png"]').count() === 0, 'the photo can be removed');
  await page.fill('#view [name="my-email"]', 'new@example.test');
  await act(tab, 'profile-save');
  await confirmIt(tab);
  await toasted(tab, /Saved/, 'changing the e-mail asks Confirm It Is You');
  await act(tab, 'codes-new');
  await confirmIt(tab);
  await dialog(tab, /Save these now/, 'new recovery codes are shown once');
  await looksRight(tab, 'people');
  await tab.context.close();
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const timer = setTimeout(() => { console.log(`FAIL  still running after ${LIMIT_SECONDS} seconds`); process.exit(1); }, LIMIT_SECONDS * 1000);
  try {
    const runs = process.argv[2] === 'buttons' ? [['Every button', everyButton]]
      : [['Every page', pages], ['Empty, loading, error and not allowed', states], ['Flows', flows], ['Members, links and My Profile', people]];
    for (const [name, part] of runs) {
      console.log(name);
      await part(browser);
      console.log(`  done at ${seconds()}s`);
    }
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
  console.log(`\nwalkthrough: ${passes} checks passed, ${failures.length} failed, ${seconds()} seconds`);
  process.exit(failures.length || seconds() > LIMIT_SECONDS ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
