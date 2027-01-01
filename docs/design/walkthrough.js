#!/usr/bin/env node
'use strict';

/*
 * Walks through the design demo (demo.html, opened from the disk) with the Playwright installed on the machine:
 *
 *   npm run demo:build
 *   NODE_PATH=$(npm root -g) node docs/design/walkthrough.js <run>
 *
 * The runs are listed by running it with no name. Each drives one browser tab and takes under two minutes
 * alone; "all" runs every one of them, as many at a time as the machine has cores.
 *
 * 1. Every page at 1440 and 390 px, light and dark: a heading, nothing scrolling sideways, nothing half filled in.
 * 2. Every page in its empty, loading, error and not-allowed states.
 * 3. Every button of every page and of the dialogs they open (as the Accountant and the Approving Officer, and
 *    as the Administrator for the screens only they open), so each dialog, confirmation and upload result is
 *    drawn.
 * 4. The flows that carry the rules: the second person, Confirm It Is You, reversal, taking a payroll month in,
 *    the uploads, the printouts.
 * Any browser error fails it. SHOTS=<dir> saves a picture of each page. Every run prints its time and fails
 * over five minutes.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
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
const december = (cls) => batch((x) => x.period === '202612' && x.cls === cls);
const BOOKS_ROUTES = [
  'dashboard',
  ...['documents', 'chart', 'history', 'trial-balance', 'opening', 'month-end', 'year-end', 'funds'].map((s) => `accounts/${s}`),
  'members', 'members/1', 'members/2', 'members/5', 'members/18', 'members/refresh', 'profile',
  ...['monthly', 'discrepancies', 'rates'].map((s) => `contributions/${s}`),
  'payroll/months', 'payroll/codes',
  `payroll/batch/${december(1)}`, `payroll/batch/${december(2)}`, `payroll/batch/${december(3)}`, `payroll/batch/${december(5)}`,
  `payroll/batch/${batch((x) => x.correction)}`, `payroll/batch/${batch((x) => x.withdrawn)}`,
  'tables/rank', 'tables/bank', 'tables/states',
  'admin/users', 'admin/roles', 'admin/password', 'admin/audit', 'admin/settings',
];
// one loan of each kind of status, one claim of each kind, one NAVIP record
const loanAt = (status) => `loans/${BOOK.loans.find((l) => l.status === status).id}`;
const LOAN_ROUTES = ['loans', 'loans/payments', 'loans/repayments', 'loans/types', 'loans/reports', ...['paid', 'waiting', 'failed', 'approved', 'paying', 'rejected', 'repaid'].map(loanAt)];
const CLAIM_ROUTES = ['claims', 'claims/payments', 'claims/types', 'claims/reports', ...BOOK.claims.map((c) => `claims/${c.id}`), 'navip', 'navip/schedule', 'navip/amounts', `navip/${BOOK.navip[0].member}`];
const INVEST_ROUTES = ['investments', 'investments/shares', 'reports', 'reports/balance-sheet', 'reports/surplus'];
const ROUTES = [...BOOKS_ROUTES, ...LOAN_ROUTES, ...CLAIM_ROUTES, ...INVEST_ROUTES];
// the school: a student of a member, one on claim and one whose parent is a name only; an upload of each state
const school = BOOK.school;
const studentAt = (pick) => `school/students/${school.students.find(pick).id}`;
const uploadAt = (status) => school.batches.find((x) => x.status === status).id;
const claimAt = (status) => school.claims.find((x) => x.status === status).id;
const SCHOOL_ROUTES = [
  'school', 'school/students', studentAt((x) => x.member && x.status === 'active'), studentAt((x) => x.status === 'onclaim'), studentAt((x) => x.oldParent),
  'school/payments', `school/payments/${uploadAt('posted')}`, `school/payments/${uploadAt('waiting')}`, `school/payments/${uploadAt('draft')}`,
  'school/claims', `school/claims/${claimAt('approved')}`, `school/claims/${claimAt('waiting')}`, 'school/admin', 'school/reports',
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
const pages = (routes) => async (browser) => {
  const looks = Object.keys(WIDTHS).flatMap((width) => ['light', 'dark'].map((theme) => [width, theme]));
  for (const [width, theme] of looks) {
    const tab = await open(browser, width, theme);
    for (const route of routes) {
      await go(tab, route);
      await looksRight(tab, `${route} ${width} ${theme}`);
      if (SHOTS) await tab.page.screenshot({ path: path.join(SHOTS, `${route.replace(/\//g, '-')}-${width}-${theme}.png`) });
    }
    await tab.context.close();
  }
};

const states = (width, routes) => async (browser) => {
  const tab = await open(browser, width, width === 'phone' ? 'dark' : 'light');
  for (const route of routes) {
    for (const state of STATES) {
      await go(tab, route, 'admin', `&state=${state}`);
      await looksRight(tab, `${route} ${width} ${state}`);
    }
  }
  await tab.context.close();
};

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

const everyButton = (all, user, width) => async (browser) => {
  // one static table is enough: they are one screen
  const routes = all.filter((r) => !['tables/bank', 'tables/states'].includes(r));
    const tab = await open(browser, width);
    const done = new Set();
    let tried = 0;
    // the Administrator may open everything, so only what the others cannot is pressed again as them
    // (in the modules of this package the Administrator also types and approves nothing of their own, so all are pressed)
    for (const route of routes.filter((r) => user !== 'admin' || r.startsWith('admin/') || r === 'tables/rank' || !BOOKS_ROUTES.includes(r))) {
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
};

// ---- the flows ---------------------------------------------------------------------------------------------
const text = (tab, selector) => tab.page.locator(selector).innerText();
const has = async (tab, selector, pattern, label) => {
  let found = await text(tab, selector).catch(() => '');
  for (let i = 0; i < 40 && !pattern.test(found); i += 1) {
    await tab.page.waitForTimeout(100);
    found = await text(tab, selector).catch(() => '');
  }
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
// another page, keeping what has been done so far (go() starts afresh)
async function move(tab, route) {
  await tab.page.evaluate((route) => { location.hash = `#${route}`; }, route);
  await tab.page.waitForTimeout(150);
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
  await act(tab, 'batch-take', `[data-id="${december(1)}"]`);
  await act(tab, 'ask-go');
  await dialog(tab, /Reading [\s\S]*from payroll/, 'taking a month in shows that it is working');
  await page.waitForSelector('#view [data-act="batch-send"]');
  await view(tab, /Being Checked/, 'a month taken in is being checked');
  await act(tab, 'intab', '[data-to="posting"]');
  await view(tab, /NHQ Trustee/, 'the posting is shown account by account before it is made');
  await act(tab, 'batch-send');
  if (await page.locator('#dialog [data-act="ask-go"]').isVisible()) await act(tab, 'ask-go');
  await view(tab, /another person must approve/i, 'the one who took it in cannot approve it');
  // a fund collected once a year: whoever is collected from a second time comes first, and the person who approves is told before anything is posted
  await go(tab, `payroll/batch/${december(4)}`, 'approver');
  await view(tab, /NAVIP: 3 members have been collected from already in November 2026/, 'a month that collects from the same people again says so at its top');
  await view(tab, /Collected Twice[\s\S]*NN\/9031[\s\S]*November 2026/, 'and opens on who they are, and when');
  await act(tab, 'batch-approve');
  await dialog(tab, /NAVIP: 3 members have been collected from already in November 2026/, 'the person who approves is told before it is posted');
  await confirmIt(tab);
  await view(tab, /Posted/, 'and it is not held out: payroll deducted it');
  await go(tab, 'contributions/monthly', 'accountant', '&fund=NVP');
  await view(tab, /NAVIP was collected in November 2026 \([\s\S]*and December 2026 \(/, 'the page says in which month each class was collected');
  await chooseMonth(tab, 'conMonth', 'October 2026');
  await view(tab, /NAVIP was collected in[\s\S]*Nothing came in October 2026/, 'a month without a collection says so in place of an empty table');
  check(!/Missing\s*\d/.test(await page.locator('#view').innerText()), 'and nobody is missing in it');
  await go(tab, `payroll/batch/${december(2)}`, 'approver');
  await act(tab, 'batch-approve');
  await confirmIt(tab);
  await view(tab, /Posted/, 'a second person approves and it posts');

  // a pay code that is not in use in payroll is shown when it is asked for, and can be matched; one that has a match is there as it is
  await go(tab, 'payroll/codes', 'accountant');
  await view(tab, /HOUSING FUND LOAN\s*Inactive in payroll now/, 'a matched code that is not in use now is on the page, and says so');
  check(!/DEPENDANT FUND, JUNE/.test(await page.locator('#view').innerText()), 'a code that is not in use, with no match and no money, is not on the page');
  await act(tab, 'code-open', '[data-id="PR409"]');
  check(await page.locator('#dialog input[name="arrears"]').inputValue() === '1', 'NAVIP ARREARS is proposed as arrears because of its name');
  await page.keyboard.press('Escape');
  await act(tab, 'codes-inactive');
  await view(tab, /DEPENDANT FUND, JUNE/, 'Show Inactive Codes brings it');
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

  // December closes with its year: what will be posted is shown first, one person sends it, another approves
  await view(tab, /closes with the year, on Year End Processing/, 'December is closed with its year');
  await go(tab, 'accounts/year-end', 'accountant');
  await view(tab, /2026 cannot be closed yet/, 'the year says what stops it');
  await go(tab, 'accounts/year-end', 'accountant', '&fund=SCH');
  await view(tab, /What Will Be Posted[\s\S]*(Surplus|Deficit) of 2026/, 'what closing the year posts is shown before it is sent');
  await act(tab, 'year-send');
  await act(tab, 'ask-go');
  await view(tab, /another person must approve/i, 'whoever sent the year cannot approve it');
  await signInAgain(tab, 'approver', 'accounts/year-end');
  await act(tab, 'year-approve');
  await confirmIt(tab);
  await view(tab, /Year End Processing, 2027[\s\S]*Closed Years[\s\S]*2026/, 'the year is closed and the next one open');
  await act(tab, 'year-open');
  await dialog(tab, /Document No[\s\S]*J2026/, 'a closed year opens with the document that closed it');
  await looksRight(tab, 'a closed year');

  // opening balances are checked before anything is loaded
  await go(tab, 'accounts/opening', 'accountant', '&fund=CRF');
  await act(tab, 'opening-upload');
  await act(tab, 'opening-file', '[data-file="bad"]');
  await dialog(tab, /nothing was loaded/, 'a file with mistakes loads nothing');
  await press(page, '#dialog [data-act="opening-upload"]');
  await act(tab, 'opening-file', '[data-file="good"]');
  await act(tab, 'opening-send');
  await view(tab, /another person must approve/i, 'opening balances wait for a second person');
  // those worked out from payroll's history: the office adds its bank, the fund's own balance follows, and then another person approves
  await signInAgain(tab, 'approver', 'accounts/opening');
  await act(tab, 'opening-reject');
  await page.fill('#dialog textarea', 'The old records are loaded instead');
  await press(page, '#dialog-foot button:last-child');
  await signInAgain(tab, 'accountant', 'accounts/opening');
  await act(tab, 'opening-upload');
  await act(tab, 'opening-file', '[data-file="payroll"]');
  await view(tab, /What They Are Made Of[\s\S]*Nothing yet: banks/, 'balances worked out from payroll’s history wait, and say what is missing');
  await act(tab, 'opening-add');
  await page.evaluate(() => { const el = document.querySelector('#dialog-body select[name="side"]'); el.value = 'dr'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.fill('#dialog-body [name="amount"]', '850,000.00');
  await act(tab, 'opening-add-save');
  await view(tab, /You added to these balances[\s\S]*1 account, ₦850,000.00 Debit/, 'the office adds its bank, and cannot approve');
  await looksRight(tab, 'opening balances from payroll’s history');
  await act(tab, 'opening-take-out');
  await view(tab, /Nothing yet: banks/, 'an account the office added is taken out');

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
    [`payroll/batch/${december(3)}`, ['[data-act="batch-print"]'], /PAYROLL POSTING SUMMARY/i],
    ['contributions/discrepancies', ['[data-act="disc-print"]'], /DISCREPANCY/i],
    ['accounts/chart', ['[data-act="chart-print"]'], /CHART OF ACCOUNT/i],
    ['accounts/funds', ['[data-act="funds-print"]'], /FUND TYPE/i],
    ['contributions/monthly', ['[data-act="month-print"]'], /CONTRIBUTION GENERATED/i],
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
  await view(tab, /Proposed: the same person[\s\S]*Another person must approve it/, 'a settlement is proposed, and its proposer cannot approve it');
  check(await page.locator('#view [data-act="settle-approve"]:not([disabled])').count() === 0, 'the proposer has no approve button');
  await signInAgain(tab, 'approver', 'members/refresh');
  await act(tab, 'settle-approve');
  await confirmIt(tab);
  await view(tab, /Settled as the same person[\s\S]*approved by Funmilayo/, 'a second person settles the number');
  await signInAgain(tab, 'admin', 'members/refresh');
  await act(tab, 'refresh-now');
  await act(tab, 'ask-go');
  await page.waitForTimeout(1500);
  await view(tab, /by you|started by|Last run/i, 'payroll can be read again on demand');

  await go(tab, 'members/7', 'admin');
  await act(tab, 'intab', '[data-to="school"]');
  await view(tab, /Children in the School[\s\S]*Payroll’s Children Not in School/i, 'the member’s children in school stand beside payroll’s list');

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

// ---- the flows of loans, claims, beneficiaries, NAVIP, investments and reports -----------------------------
const count_ = (tab, selector) => tab.page.locator(selector).count();
const pickMemberIn = async (tab, svc) => {
  await tab.page.locator('#dialog [data-pick-input]').first().fill(svc);
  await press(tab.page, `#dialog [data-act="pick"][data-title^="${svc}"]`);
  await tab.page.waitForTimeout(150);
};
const svcOf = (id) => BOOK.member(id).svc;
// a drop-down of the app's own kind, inside a dialog
const choose = async (tab, name, label) => {
  await press(tab.page, `#dialog .custom-dropdown-wrapper[name="${name}"] input[role="combobox"]`);
  await press(tab.page, `.cdd-open .custom-dropdown-item:has-text("${label}")`);
  await tab.page.waitForTimeout(150);
};

async function benefitFlows(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  const books = () => page.evaluate(() => { const { BOOK: b } = window.ledgerDemo; return [b.docs.length, b.loans.length, b.claims.length]; });

  // a new application changes no balance, and its tests are shown one by one
  await go(tab, 'loans', 'loans');
  const before = await books();
  await act(tab, 'loan-new');
  await pickMemberIn(tab, svcOf(3));
  await choose(tab, 'la-type', 'Emergency Loan');
  await page.fill('#dialog [name="la-amount"]', '50,000.00');
  await press(page, '#dialog button[data-act="loan-check"]');
  await dialog(tab, /To Be Repaid[\s\S]*Each Month/i, 'the terms are worked out before it is sent');
  await dialog(tab, /Passes|Fails|Note/, 'each test says what it found');
  await act(tab, 'loan-save');
  await toasted(tab, /No balance changed/, 'an application changes no balance');
  const after = await books();
  check(after[0] === before[0] && after[1] === before[1] + 1, 'one loan is added and nothing is posted', `${before} then ${after}`);

  // a file with mistakes lists them and saves nothing
  await act(tab, 'loan-upload');
  await act(tab, 'loan-file', '[data-file="bad"]');
  await dialog(tab, /with mistakes\. Nothing is saved/, 'a bad file of applications saves nothing');
  check(await count_(tab, '#dialog [data-act="loan-load"]') === 0, 'and offers no way to save it');
  check((await books())[1] === after[1], 'no loan was added by the bad file');
  await press(page, '#dialog [data-act="loan-upload"]');
  await act(tab, 'loan-file', '[data-file="good"]');
  await act(tab, 'loan-load');
  check((await books())[1] === after[1] + 3, 'a good file saves every row');

  // two people; and never one's own
  await go(tab, 'loans/16', 'approver');
  await view(tab, /your own member record/i, 'own loan: says why it cannot be approved');
  check(await count_(tab, '#view [data-act="loan-approve"]:not([disabled])') === 0, 'own loan cannot be approved');
  await go(tab, 'loans/10', 'approver');
  await act(tab, 'loan-approve');
  await confirmIt(tab);
  await view(tab, /Approved, Not Paid/, 'a second person approves the application');
  check((await books())[0] === before[0], 'approving an application posts nothing');

  // approving a payment posts it at once; then it is reversed by two people
  await go(tab, 'loans/payments', 'approver');
  await act(tab, 'pay-open', '[data-id="4"]');
  await dialog(tab, /What Approval Posts/, 'the posting is shown before it is made');
  const docsBefore = (await books())[0];
  await act(tab, 'pay-approve');
  await confirmIt(tab);
  await toasted(tab, /Approved and posted/, 'approval of a payment posts it');
  check((await books())[0] > docsBefore, 'documents were posted');
  await move(tab, 'loans/13');
  await view(tab, /Being Repaid/, 'the loan is now being repaid');

  // the payment is reversed: proposed by one, approved by another
  await signInAgain(tab, 'loans', 'loans/13');
  await act(tab, 'pay-reverse');
  await page.fill('#dialog textarea', 'Cheque was not issued');
  await act(tab, 'ask-go');
  await signInAgain(tab, 'approver', 'loans/payments');
  await act(tab, 'pay-open', '[data-id="4"]');
  await act(tab, 'pay-reverse-approve');
  await confirmIt(tab);
  await toasted(tab, /Reversal approved and posted/, 'a payment is reversed by two people');
  check(await page.evaluate(() => { const { BOOK: b, trialBalance: tb } = window.ledgerDemo; return b.docs.some((d) => d.reversalOf) && b.funds.every((f) => { const t = tb(b, f.id, '202612', 'all', ''); return t.debit === t.credit; }); }), 'the books still agree after the reversal');

  // repayments: short, missed and matched by the month; a counter payment waits for a second person
  await go(tab, 'loans/repayments', 'loans');
  await view(tab, /Due[\s\S]*Received[\s\S]*Short or Missed/i, 'repayments are totalled for the month');
  await act(tab, 'receipt-upload');
  await act(tab, 'receipt-file', '[data-file="bad"]');
  await dialog(tab, /Nothing is saved until the whole file is right/, 'a bad file of repayments saves nothing');
  await press(page, '#dialog [data-act="receipt-upload"]');
  await act(tab, 'receipt-file', '[data-file="good"]');
  await act(tab, 'receipt-load');
  await view(tab, /Waiting for Approval/i, 'repayments wait for a second person');
  await go(tab, 'loans/repayments', 'approver');
  const owed = () => page.evaluate(() => { const { BOOK: b, loanBalance: owes } = window.ledgerDemo; return owes(b, b.loans.find((l) => l.id === b.receipts[0].loan)).toString(); });
  const was = await owed();
  await act(tab, 'receipt-approve');
  await confirmIt(tab);
  check(BigInt(await owed()) < BigInt(was), 'an approved repayment lowers what is owed');

  // limits and rates: a second person
  await go(tab, 'loans/types', 'admin');
  await act(tab, 'intab', '[data-to="rates"]');
  await view(tab, /waiting for approval[\s\S]*Waiting for Approval/i, 'a new rate waits for approval');

  // claims: the working step by step, only the member's own loans, two people
  await go(tab, 'claims/5', 'approver');
  await view(tab, /How the Amount Is Worked Out[\s\S]*Amount for[\s\S]*Add 10%[\s\S]*Own Loans[\s\S]*Amount Due/i, 'the claim is worked out step by step');
  check(await page.evaluate(() => window.ledgerDemo.BOOK.claims.every((c) => c.calc.deductions.every((d) => d.loan.member === c.member))), 'no claim deducts another member’s loan');
  await go(tab, 'claims/4', 'approver');
  await act(tab, 'claim-approve');
  await confirmIt(tab);
  await view(tab, /Approved/, 'a second person approves a claim');
  await signInAgain(tab, 'accountant', 'claims/4');
  await act(tab, 'claim-pay');
  await page.fill('#dialog [name="cp-cheque"]', '000555');
  await act(tab, 'claim-pay-save');
  await view(tab, /A payment is waiting for approval/, 'the payment is prepared');
  check(await count_(tab, '#view [data-act="claim-approve"]') === 0, 'a claim being paid is not approved again');
  await signInAgain(tab, 'admin', 'claims/payments');
  await act(tab, 'pay-open', '[data-id="5"]');
  await act(tab, 'pay-approve');
  await confirmIt(tab);
  await toasted(tab, /Approved and posted/, 'a claim payment is posted by a second person');
  await go(tab, 'claims', 'accountant');
  await act(tab, 'claim-new');
  await pickMemberIn(tab, svcOf(11));
  await choose(tab, 'cf-type', 'NAVIP Claim');
  await choose(tab, 'cf-reason', 'Retirement');
  await dialog(tab, /Amount Due/, 'a new claim is worked out before it is sent');
  await go(tab, 'claims', 'accountant');
  await act(tab, 'claim-upload');
  await act(tab, 'claim-file', '[data-file="bad"]');
  await dialog(tab, /with mistakes\. Nothing is saved/, 'a bad file of claims saves nothing');
  await press(page, '#dialog [data-act="claim-upload"]');
  await act(tab, 'claim-file', '[data-file="good"]');
  await act(tab, 'claim-load');
  await toasted(tab, /2 claims saved/, 'a good file of claims is saved');

  // beneficiaries: entered by one, approved by another; payroll's next of kin beside
  await go(tab, 'members/5', 'accountant');
  await act(tab, 'intab', '[data-to="beneficiaries"]');
  await view(tab, /waiting for approval[\s\S]*From Payroll/i, 'a change waits, with payroll beside it');
  check(await count_(tab, '#view [data-act="ben-approve"]:not([disabled])') === 0, 'whoever entered the beneficiaries cannot approve them');
  await signInAgain(tab, 'approver', 'members/5');
  await act(tab, 'intab', '[data-to="beneficiaries"]');
  await act(tab, 'ben-approve');
  await confirmIt(tab);
  await toasted(tab, /Beneficiaries approved/, 'a second person approves the beneficiaries');
  await go(tab, 'members/2', 'accountant');
  await act(tab, 'intab', '[data-to="beneficiaries"]');
  await act(tab, 'ben-add');
  await page.fill('#dialog [name="name"]', 'Walkthrough Person');
  await choose(tab, 'relationship', 'Cousin');
  await page.fill('#dialog [name="share"]', '101');
  await act(tab, 'ben-save');
  await dialog(tab, /cannot be over 100%/, 'shares over 100% are refused');

  // investments: approval posts; a roll-over is approved by a second person
  await go(tab, 'investments', 'approver');
  await view(tab, /Due Within 30 Days[\s\S]*Waiting for Approval/i, 'what is due soon and what waits are shown');
  const n = (await books())[0];
  await act(tab, 'ive-approve');
  await confirmIt(tab);
  await toasted(tab, /Approved and posted/, 'a roll-over is posted by a second person');
  check((await books())[0] > n, 'and writes to the books');
  await go(tab, 'investments', 'accountant');
  await act(tab, 'iv-new', '[data-kind="money"]');
  await page.fill('#dialog [name="iv-amount"]', '999,999,999.00');
  await act(tab, 'iv-save');
  await dialog(tab, /bank|Choose/, 'a placement needs its bank');
  await press(page, '#dialog .custom-dropdown-wrapper[name="iv-bank"] input[role="combobox"]');
  await press(page, '.cdd-open .custom-dropdown-item >> nth=1');
  await page.waitForTimeout(150);
  await act(tab, 'iv-save');
  await dialog(tab, /bank account holds/, 'more than the bank holds is refused');

  // NAVIP: a date for each rank, and the schedule's working
  await go(tab, `navip/${BOOK.navip[0].member}`, 'accountant');
  await view(tab, /The Schedule and Its Working[\s\S]*12% added[\s\S]*Schedule amount/i, 'the NAVIP schedule shows its working');
  await act(tab, 'nv-edit');
  await page.locator('#dialog input[placeholder="dd/mm/yyyy"]').first().fill('31/12/2030');
  await act(tab, 'nv-save');
  await dialog(tab, /not after today|cannot be dated before|present rank/, 'a date that cannot be is refused');

  // reports: the sheet balances, and each figure opens its accounts
  await go(tab, 'reports/balance-sheet', 'auditor');
  await view(tab, /Assets equal liabilities, accumulated fund and surplus in both columns/, 'the balance sheet balances');
  await press(page, '#view [data-act="fig-open"]');
  await dialog(tab, /the accounts that make the figure/, 'a figure opens its accounts');
  await go(tab, 'reports/surplus', 'auditor');
  await view(tab, /Surplus \/ \(Deficit\)/, 'the surplus is shown');
  await go(tab, 'reports', 'auditor');
  await press(page, '#view a[data-tab="receivables"]');
  await view(tab, /Loan Reports[\s\S]*Receivable List/, 'the list of reports opens the report');
  await looksRight(tab, 'benefit flows');
  await tab.context.close();
}

async function benefitPrintouts(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  const printouts = [
    [loanAt('paid'), ['[data-act="loan-print"][data-what="application"]'], /LOAN APPLICATION/],
    [loanAt('paid'), ['[data-act="loan-print"][data-what="approval"]'], /LOAN APPROVAL/],
    [loanAt('paid'), ['[data-act="loan-print"][data-what="schedule"]'], /REPAYMENT SCHEDULE/],
    [loanAt('paid'), ['[data-act="intab"][data-to="received"]', '[data-act="card-print"]'], /REPAYMENT CARD/],
    ['loans', ['[data-act="loan-list-print"]'], /LOAN REGISTER/],
    ['loans/repayments', ['[data-act="repay-print"]'], /LOAN REPAYMENT/],
    ['loans/payments', ['[data-act="pay-open"][data-id="4"]', '#dialog [data-act="pay-print"]'], /BATCH APPROVAL/i],
    ['loans/reports', ['[data-act="lr-print"]'], /RECEIVABLE LIST/],
    ['loans/reports', ['[data-act="intab"][data-to="batch"]', '[data-act="lr-print"]'], /LOAN BATCH LIST/],
    ['loans/reports', ['[data-act="intab"][data-to="summary"]', '[data-act="lr-print"]'], /LOAN SUMMARY/],
    ['loans/reports', ['[data-act="intab"][data-to="position"]', '[data-act="lr-print"]'], /LOAN POSITION/],
    ['loans/types', ['[data-act="types-print"]'], /LOAN TYPE/],
    ['claims/1', ['[data-act="claim-print"][data-what="voucher"]'], /CLAIM VOUCHER/],
    ['claims/5', ['[data-act="claim-print"][data-what="calculation"]'], /CLAIM CALCULATION/],
    ['claims', ['[data-act="claim-list-print"]'], /CLAIM APPLICATION/],
    ['claims/reports', ['[data-act="cr-print"]'], /CLAIM PAYMENT SCHEDULE/],
    ['claims/types', ['[data-act="ca-print"]'], /CLAIM AMOUNTS/],
    [`navip/${BOOK.navip[0].member}`, ['[data-act="nv-print-one"]'], /NAVIP SCHEDULE/],
    ['navip/schedule', ['[data-act="nv-print"]'], /NAVIP REPORT/],
    ['investments', ['[data-act="iv-print"]'], /INVESTMENT REGISTER/],
    ['investments/shares', ['[data-act="stock-print"]'], /STOCK LIST/],
    ['reports/balance-sheet', ['[data-act="bs-print"]'], /BALANCE SHEET/],
    ['reports/surplus', ['[data-act="sp-print"]'], /SURPLUS AND DEFICIT/],
  ];
  for (const [route, steps, title] of printouts) {
    await go(tab, route, 'admin');
    try {
      for (const s of steps) await press(page, s);
      const body = page.frameLocator('#pdf-frame').locator('body');
      await body.locator('.title').first().waitFor();
      const drawn = await body.innerText();
      check(title.test(drawn) && !/undefined|NaN|\[object/.test(drawn), `${route}: the printout ${title} is drawn`, drawn.slice(0, 80));
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `print-${route.replace(/\//g, '-')}-${steps.length}-${title.source.replace(/\W+/g, '-')}.png`) });
      check(tab.errors.length === 0, `${route}: no browser error printing`, tab.errors.join(' | '));
    } catch (e) {
      check(false, `${route}: the printout ${title} is drawn`, e.message.split('\n')[0]);
    }
    tab.errors.length = 0;
  }
  await tab.context.close();
}

// ---- the school's tabs, and the old menu's names ----------------------------------------------------------
const SCHOOL_TABS = [
  ['school/students', 'schStTab', ['current', 'former', 'claim', 'parent', 'guardian', 'link']],
  ['school/payments', 'schPayTab', ['schedule', 'uploads', 'diffs', 'update', 'defaulters']],
  ['school/claims', 'schClaimTab', ['claims', 'deductions', 'status']],
  ['school/admin', 'schAdmTab', ['term', 'session', 'schools', 'fees', 'classes', 'amounts', 'accounts']],
  ['school/reports', 'schRepTab', ['roll', 'record', 'summary']],
];
async function schoolTabPages(browser) {
  for (const [width, theme] of Object.keys(WIDTHS).flatMap((w) => ['light', 'dark'].map((t) => [w, t]))) {
    const tab = await open(browser, width, theme);
    for (const [route, key, to] of SCHOOL_TABS) {
      await go(tab, route, 'school');
      for (const one of to) {
        await inTab(tab, key, one);
        const seen = await tab.page.evaluate(() => {
          const strip = document.querySelector('#view [role="tablist"]');
          const [row, on] = [strip, strip.querySelector('[aria-selected="true"]')].map((el) => el.getBoundingClientRect());
          const end = strip.scrollLeft < 1 || strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 1.5;
          return on.left >= row.left - 1 && on.right <= row.right + 1 && (end || Math.abs((on.left + on.right) - (row.left + row.right)) < 4);
        });
        check(seen, `${route} ${one} ${width} ${theme}: the open tab is brought to the middle of its row`);
        await looksRight(tab, `${route} ${one} ${width} ${theme}`);
        if (SHOTS) await tab.page.screenshot({ path: path.join(SHOTS, `${route.replace(/\//g, '-')}-${one}-${width}-${theme}.png`) });
      }
    }
    await tab.context.close();
  }
}

// each job of the old menu, with the page, tab and dialog it opens; the misspellings are the old system's own
const OLD_JOBS = [
  ['New Student', 'students', 'Existing Students', 'New Student'], ['New Student Upload', 'students', 'Existing Students', 'New Student Upload'],
  ['Existing Students', 'students', 'Existing Students'], ['Former Students', 'students', 'Former Students'], ['Student on Claim', 'students', 'Student on Claim'],
  ['Print Payment Schedule', 'payments', 'Print Payment Schedule'], ['Payment Upload', 'payments', 'Payment Upload', 'Payment Upload'], ['Print Discrepancy Report', 'payments', 'Print Discrepancy Report'], ['Payment Update', 'payments', 'Payment Update'],
  ['Initiate Claim', 'claims', 'Claim Payment Proposal', 'Initiate Claim'], ['Claim Upload', 'claims', 'Claim Payment Proposal', 'Claim Upload'], ['Claim Payment Proposal', 'claims', 'Claim Payment Proposal'],
  ['Reimbursement Upload', 'claims', 'Claim School Reimbursement', 'Reimbursement Upload'], ['Claim School Reimbursement', 'claims', 'Claim School Reimbursement', 'Claim School Reimbursement'], ['Claim Status', 'claims', 'Claim Status'],
  ['Initiate Term', 'admin', 'Initiate Term'], ['New Session Processing', 'admin', 'New Session Processing'], ['Defaulter for the Year', 'payments', 'Defaulter for the Year'],
  ['School', 'admin', 'School'], ['School Fee', 'admin', 'School Fee'], ['Parent', 'students', 'Parent'], ['Guardian', 'students', 'Guardian'],
  ['Nominal Roll', 'reports', 'Nominal Roll'], ['Students Fin Record', 'reports', 'Students Fin Record'], ['School Summary Reports', 'reports', 'School Summary Reports'],
];
const OLD_SPELLINGS = [['Cliam Upload', 'Claim Upload'], ['Cliam Reimbursment', 'Reimbursement Upload'], ['Nominal Role', 'Nominal Roll'], ['Old Student List', 'Former Students'], ['Migreate', 'Initiate Term']];
const SCHOOL_LINES = [['Overview', 'school'], ['Student Records', 'school/students'], ['Payment Processing', 'school/payments'], ['Student Claims', 'school/claims'], ['School Administration', 'school/admin'], ['School Reports', 'school/reports']];
const SCHOOL_MENU = SCHOOL_LINES.map(([name]) => name);
async function schoolMenu(browser) {
  for (const width of Object.keys(WIDTHS)) {
    const tab = await open(browser, width);
    const { page } = tab;
    await go(tab, 'dashboard', 'school');
    await press(page, width === 'phone' ? '#bottom-bar a[href="#school"]' : '#rail a[href="#school"]');
    await view(tab, /Waiting for Approval/i, `${width}: the menu’s Overview opens the school’s home`);
    check(await page.locator('#tabs a').count() === 0, `${width}: the school has no line of tabs, its pages are in the menu`);
    if (width === 'phone') await act(tab, 'more');
    const lines = (await page.locator(width === 'phone' ? '#dialog a[href^="#school"]' : '#rail a[href^="#school"]').allInnerTexts()).map((t) => t.trim());
    check(lines.join('|') === SCHOOL_MENU.join('|'), `${width}: the school’s lines of the menu, in order`, lines.join('|'));
    if (width === 'phone') await act(tab, 'close', '#dialog [data-act="close"]:not(a)').catch(() => page.keyboard.press('Escape'));
    for (const [line, route] of SCHOOL_LINES) {
      if (width === 'phone') break;
      await press(page, `#rail a:has-text("${line}")`);
      await page.waitForTimeout(100);
      const now = await page.evaluate(() => { const a = document.querySelector('#rail nav [aria-current="page"]'); return { hash: location.hash, on: a.textContent.trim(), wraps: a.offsetHeight > 44 }; });
      check(now.hash === `#${route}` && now.on === line && !now.wraps, `${width}: ${line} opens its page, is marked, and is on one line`, JSON.stringify(now));
    }
    for (const [asked, name] of [...OLD_JOBS.map((j) => [j[0], j[0]]), ...OLD_SPELLINGS]) {
      const [, route, onTab, dlg = ''] = OLD_JOBS.find((j) => j[0] === name);
      await go(tab, 'dashboard', 'school');
      await press(page, width === 'phone' ? '#phone-header [data-act="palette"]' : '[data-act="palette"]:visible');
      await page.fill('#palette-input', asked);
      await page.press('#palette-input', 'Enter');
      // the page is drawn after the address changes
      await page.locator('#view [role="tab"][aria-selected="true"]').waitFor().catch(() => {});
      const at = await page.evaluate(() => ({
        hash: location.hash,
        tab: [...document.querySelectorAll('#view [role="tab"][aria-selected="true"]')].map((t) => t.firstChild.textContent)[0] || '',
        dialog: document.getElementById('overlay').classList.contains('hidden') ? '' : document.getElementById('dialog').innerText.split('\n')[0],
      }));
      check(at.hash === `#school/${route}` && at.tab === onTab && at.dialog === dlg, `${width}: searching “${asked}” opens ${name}`, `${at.hash} ${at.tab} ${at.dialog}`);
    }
    check(tab.errors.length === 0, `${width}: no browser error in Search Screens`, tab.errors.join(' | '));
    await tab.context.close();
  }
}

// ---- the flows of the school ----------------------------------------------------------------------------
const read = (tab, expression) => tab.page.evaluate(expression);
const fill = (tab, name, value) => tab.page.fill(`#dialog [name="${name}"]`, value);
const none = async (tab, selector, label) => check(await count_(tab, selector) === 0, label);
const reason = async (tab, text_) => { await tab.page.fill('#reason', text_); await act(tab, 'ask-go'); };
const inTab = (tab, key, to) => act(tab, 'intab', `[data-key="${key}"][data-to="${to}"]`);
const docCount = (tab) => read(tab, () => window.ledgerDemo.BOOK.docs.length);
const settled = (tab, label) => read(tab, () => {
  const { BOOK: b, trialBalance, claimLeft } = window.ledgerDemo;
  const tb = trialBalance(b, 'SCH', '202612');
  return tb.debit === tb.credit && b.school.claims.every((c) => c.status !== 'approved' || claimLeft(b, c) >= 0n);
}).then((ok) => check(ok, `${label}: the school’s books still balance and no claim is overdrawn`));

async function schoolStudents(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;

  // a child picked from payroll, entered by the School Officer
  await go(tab, 'members/7', 'school');
  await act(tab, 'intab', '[data-to="school"]');
  await act(tab, 'sch-student-new', '[data-child]');
  check((await page.locator('#dialog [name="sf-first"]').inputValue()) !== '', 'a child picked from payroll brings its name');
  check(await page.locator('#dialog [name="sf-first"]').isDisabled(), 'and the name cannot be changed');
  await act(tab, 'sch-form-save');
  await dialog(tab, /Give the registration number/, 'a new student needs a registration number');
  await fill(tab, 'sf-reg', 'SWS-1001');
  await choose(tab, 'sf-school', 'NNSS Ojo');
  await choose(tab, 'sf-cls', 'JSS 1');
  await choose(tab, 'sf-guardian', 'A new guardian');
  await fill(tab, 'sf-g-surname', 'Demo');
  await fill(tab, 'sf-g-others', 'Guardian');
  await choose(tab, 'sf-g-relationship', 'Uncle');
  await fill(tab, 'sf-g-phone', '08000000099');
  await act(tab, 'sch-form-save');
  await dialog(tab, /already used/, 'a registration number is used once');
  await fill(tab, 'sf-reg', 'SWS-3001');
  await act(tab, 'sch-form-save');
  await view(tab, /SWS-3001 · NNSS Ojo[\s\S]*A member/i, 'the student is saved with the member as parent');

  await act(tab, 'sch-student-edit');
  await fill(tab, 'sf-phone', '08000000123');
  await act(tab, 'sch-form-save');
  await inTab(tab, 'schOneTab', 'history');
  await view(tab, /Phone Number: blank to 08000000123/, 'every change is kept in the history');
  await act(tab, 'sch-status');
  await act(tab, 'sch-status-save');
  await dialog(tab, /and a reason/, 'a status changes only with its reason');
  await choose(tab, 'st-reason', 'Suspended');
  await act(tab, 'sch-status-save');
  await view(tab, /Status changed from Active to Inactive[\s\S]*Suspended/, 'and the change is kept with it');

  // the upload: every mistake listed, and nothing saved
  await go(tab, 'school/students', 'school');
  const students = () => read(tab, () => window.ledgerDemo.BOOK.school.students.length);
  const before = await students();
  await act(tab, 'sch-students-upload');
  await act(tab, 'sch-students-file', '[data-file="bad"]');
  await dialog(tab, /Nothing is saved[\s\S]*already used[\s\S]*twice in the file/i, 'every mistake in the file is listed');
  await none(tab, '#dialog [data-act="sch-students-load"]', 'a file with mistakes cannot be saved');
  await press(page, '#dialog [data-act="sch-students-upload"]');
  await act(tab, 'sch-students-file', '[data-file="good"]');
  await act(tab, 'sch-students-load');
  check(await students() === before + 3, 'a good file saves every row');

  // old parent names are linked by a person, never by themselves
  await go(tab, 'school/students', 'school');
  await inTab(tab, 'schStTab', 'link');
  const nameOnly = () => read(tab, () => window.ledgerDemo.BOOK.school.students.filter((s) => s.oldParent).length);
  const old = await nameOnly();
  await act(tab, 'sch-match');
  check(await count_(tab, '#dialog [name="link"]:checked') === 0, 'no match is chosen for you');
  await act(tab, 'sch-match-save');
  await dialog(tab, /Choose who the parent is/, 'a link needs a person’s choice');
  await press(page, '#dialog [name="link"]');
  await act(tab, 'sch-match-save');
  await toasted(tab, /Parent linked/, 'the parent is linked');
  check(await nameOnly() === old - 1, 'and only that one');

  await go(tab, 'school/admin', 'school');
  await inTab(tab, 'schAdmTab', 'schools');
  await act(tab, 'sch-school-edit');
  await fill(tab, 'sl-code', 'S01');
  await fill(tab, 'sl-name', 'NNSS Demo');
  await act(tab, 'sch-school-save');
  await dialog(tab, /level/, 'a school needs its level');
  await choose(tab, 'sl-type', 'Secondary');
  await choose(tab, 'sl-state', 'Lagos');
  await fill(tab, 'sl-address', '1 Demo Road');
  await fill(tab, 'sl-city', 'Ojo');
  await act(tab, 'sch-school-save');
  await dialog(tab, /already has that code/, 'a school code is used once');
  await fill(tab, 'sl-code', 'S99');
  await act(tab, 'sch-school-save');
  await view(tab, /NNSS Demo/, 'a school is added to the table');

  await inTab(tab, 'schAdmTab', 'amounts');
  await act(tab, 'sch-amounts-new');
  await choose(tab, 'am-kind', 'Termly Charge');
  await fill(tab, 'am-primary', '600');
  await fill(tab, 'am-secondary', '1,200');
  await act(tab, 'sch-amounts-save');
  await view(tab, /Waiting for Approval/, 'new amounts wait for a second person');
  await none(tab, '#view [data-act="sch-amounts-approve"]', 'and their entry cannot approve them');
  await signInAgain(tab, 'approver', 'school/admin');
  await inTab(tab, 'schAdmTab', 'amounts');
  await act(tab, 'sch-amounts-approve');
  await confirmIt(tab);
  await toasted(tab, /Approved/, 'a second person approves them');

  // the Auditor looks only; the School Officer does not open the accounts
  await go(tab, 'school/students', 'auditor');
  await none(tab, '#view [data-act="sch-student-new"], #view [data-act="sch-students-upload"]', 'the Auditor adds nothing');
  await go(tab, 'school/payments/4', 'auditor');
  await none(tab, '#view [data-act="sch-diff"], #view [data-act="sch-batch-send"]', 'and settles nothing');
  await go(tab, 'accounts/documents', 'school');
  await view(tab, /not have|not allowed|permission/i, 'the School Officer does not open the accounts');
  await looksRight(tab, 'school students');
  await tab.context.close();
}

async function schoolPayments(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  const draft = uploadAt('draft');

  // nothing posts while a difference is not settled
  await go(tab, `school/payments/${draft}`, 'school');
  check(await page.locator('#view [data-act="sch-batch-send"]').isDisabled(), 'nothing posts while a difference is open');
  const before = await docCount(tab);
  const diff = async (kind) => { await act(tab, 'sch-diff', `[data-kind="${kind}"]`); await reason(tab, 'Seen on the school’s list'); };
  await diff('hold');
  await diff('hold');
  await diff('defaulter');
  await diff('defaulter');
  await act(tab, 'sch-batch-send');
  await view(tab, /is waiting to be posted/, 'the upload goes to a second person');
  await none(tab, '#view [data-act="sch-batch-approve"]', 'the School Officer approves nothing');
  check(await docCount(tab) === before, 'and nothing is posted yet');
  await signInAgain(tab, 'approver', `school/payments/${draft}`);
  await act(tab, 'sch-batch-approve');
  await confirmIt(tab);
  await toasted(tab, /Payment Update done/, 'a second person posts it');
  check(await docCount(tab) > before, 'the posting is in the books');
  await settled(tab, 'payments posted');
  await view(tab, /Held, Not Applied/, 'money no charge takes is held apart');

  await signInAgain(tab, 'school', `school/payments/${draft}`);
  await act(tab, 'sch-batch-reverse');
  await reason(tab, 'Posted against the wrong term');
  await signInAgain(tab, 'approver', `school/payments/${draft}`);
  await act(tab, 'sch-batch-undo');
  await confirmIt(tab);
  await view(tab, /Reversed/, 'a posting is reversed once, by a second person');
  await none(tab, '#view [data-act="sch-batch-reverse"]', 'and not again');
  await settled(tab, 'upload reversed');

  // a school's file: mistakes first, then the differences
  await go(tab, 'school/payments', 'school');
  await inTab(tab, 'schPayTab', 'uploads');
  const open_ = await read(tab, () => window.ledgerDemo.BOOK.school.batches.length);
  await act(tab, 'sch-pay-upload');
  await choose(tab, 'pu-school', 'NNSS Okura');
  await act(tab, 'sch-pay-file', '[data-file="bad"]');
  await dialog(tab, /Nothing is saved[\s\S]*blank[\s\S]*not an amount/i, 'every mistake in a payment file is listed');
  await none(tab, '#dialog [data-act="sch-pay-load"]', 'a file with mistakes is not taken in');
  await press(page, '#dialog [data-act="sch-pay-upload"]');
  await act(tab, 'sch-pay-file', '[data-file="good"]');
  await act(tab, 'sch-pay-load');
  await view(tab, /differences are not settled|difference is not settled/, 'a good file lists its differences');
  check(await read(tab, () => window.ledgerDemo.BOOK.school.batches.length) === open_ + 1, 'and is kept');

  // a school that sent nothing, and a defaulter who pays later
  await move(tab, 'school/payments');
  await inTab(tab, 'schPayTab', 'uploads');
  await act(tab, 'sch-school-default');
  await reason(tab, 'No payment sent');
  await inTab(tab, 'schPayTab', 'defaulters');
  await press(page, '#view [data-act="sch-late"]');
  await act(tab, 'sch-late-save');
  await dialog(tab, /receipt or teller/, 'a late payment needs its receipt');
  await fill(tab, 'lp-ref', 'TLR-0099');
  await act(tab, 'sch-late-save');
  await toasted(tab, /sent for approval/, 'a late payment waits for a second person');
  await looksRight(tab, 'school payments');
  await tab.context.close();
}

async function schoolClaims(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;

  // put on claim, approved by a second person, posted at once
  const s = school.students.find((x) => x.status === 'active' && !x.member && !school.claims.some((c) => c.student === x.id));
  await go(tab, `school/students/${s.id}`, 'school');
  await act(tab, 'sch-claim-new');
  await act(tab, 'sch-claim-save');
  await dialog(tab, /Say why/, 'a claim needs its reason');
  await page.fill('#dialog [name="cf-reason"]', 'Parent died in service');
  const before = await docCount(tab);
  await act(tab, 'sch-claim-save');
  await view(tab, /is to be put on claim/, 'the claim waits');
  check(await docCount(tab) === before, 'and posts nothing yet');
  const made = await read(tab, () => window.ledgerDemo.BOOK.school.claims.length);
  await signInAgain(tab, 'approver', `school/claims/${made}`);
  await act(tab, 'sch-claim-approve');
  await confirmIt(tab);
  await toasted(tab, /Claim approved and posted/, 'approval posts at once');
  check(await docCount(tab) === before + 1, 'one posting');
  await move(tab, `school/students/${s.id}`);
  await view(tab, /On Claim/, 'the student is on claim');

  // whoever entered cannot approve, the Administrator included
  const other = school.students.filter((x) => x.status === 'active' && !x.member && !school.claims.some((c) => c.student === x.id))[1];
  await go(tab, `school/students/${other.id}`, 'admin');
  await act(tab, 'sch-claim-new');
  await page.fill('#dialog [name="cf-reason"]', 'Parent died in service');
  await act(tab, 'sch-claim-save');
  await view(tab, /You entered this, so another person must approve it/, 'whoever entered is told why they cannot approve');
  check(await page.locator('#view button[disabled]:has-text("Approve")').count() === 1, 'and cannot');

  // one's own child
  await go(tab, `school/claims/${school.claims.filter((c) => c.status === 'waiting')[1].id}`, 'approver');
  await view(tab, /your own child/, 'own child: says why it cannot be approved');
  check(await page.locator('#view button[disabled]:has-text("Approve")').count() === 1, 'nobody approves what concerns their own child');

  // fees from claims: never more than is left
  await go(tab, 'school/claims', 'school');
  await inTab(tab, 'schClaimTab', 'deductions');
  await act(tab, 'sch-ded-new');
  await choose(tab, 'dd-school', 'NNSS Calabar');
  await dialog(tab, /12,000\.00[\s\S]*What was left|12,000\.00/, 'no more than what is left of a claim is taken');
  await act(tab, 'sch-ded-save');
  await toasted(tab, /Sent for approval/, 'the deduction waits for a second person');
  const over = () => read(tab, () => { const { BOOK: b, claimLeft } = window.ledgerDemo; return b.school.deductions.some((d) => d.status === 'waiting' && d.rows.some((r) => r.amount > claimLeft(b, b.school.claims.find((c) => c.id === r.claim)))); });
  check(!(await over()), 'no row is more than what is left');
  const ded = await read(tab, () => window.ledgerDemo.BOOK.school.deductions.length);
  await signInAgain(tab, 'approver', 'school/claims');
  await inTab(tab, 'schClaimTab', 'deductions');
  await act(tab, 'sch-ded-open', `[data-id="${ded}"]`);
  await act(tab, 'sch-ded-approve');
  await confirmIt(tab);
  await toasted(tab, /Paid from the claims/, 'approval pays and posts');
  await settled(tab, 'fees paid');
  await act(tab, 'sch-ded-open', `[data-id="${ded}"]`);
  await dialog(tab, /Paid/, 'the voucher shows as paid');
  await none(tab, '#dialog [data-act="sch-ded-reverse"]', 'the Approving Officer enters no reversal');

  // the two uploads
  await go(tab, 'school/claims', 'school');
  await act(tab, 'sch-claims-upload');
  await act(tab, 'sch-claims-file', '[data-file="bad"]');
  await dialog(tab, /Nothing is saved[\s\S]*already has a claim/i, 'every mistake in a claim file is listed');
  await press(page, '#dialog [data-act="sch-claims-upload"]');
  await act(tab, 'sch-claims-file', '[data-file="good"]');
  await act(tab, 'sch-claims-load');
  await toasted(tab, /2 claims sent for approval/, 'a good claim file goes for approval');
  await inTab(tab, 'schClaimTab', 'deductions');
  await act(tab, 'sch-reimb-upload');
  await act(tab, 'sch-reimb-file', '[data-file="bad"]');
  await dialog(tab, /is left of the claim/, 'a reimbursement of more than is left is refused');
  await press(page, '#dialog [data-act="sch-reimb-upload"]');
  await act(tab, 'sch-reimb-file', '[data-file="good"]');
  await act(tab, 'sch-reimb-load');
  await toasted(tab, /Sent for approval/, 'a good reimbursement file goes for approval');
  await looksRight(tab, 'school claims');
  await tab.context.close();
}

async function schoolTerms(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  await go(tab, 'school/admin', 'school');
  await act(tab, 'sch-move-prepare');
  await view(tab, /Checks Before Second Term[\s\S]*Fails[\s\S]*New Charges/i, 'the preview shows the checks and what would move');
  check(await page.locator('#view [data-act="sch-move-send"]').isDisabled(), 'a term cannot move while a check fails');
  await inTab(tab, 'schAdmTab', 'session');
  await view(tab, /only a look[\s\S]*Classes That Move[\s\S]*Graduated/i, 'New Session Processing shows who would move up and who would leave');
  await inTab(tab, 'schAdmTab', 'term');
  // finish everything the checks ask for, as the pages would, then move
  await read(tab, () => {
    const d = window.ledgerDemo.BOOK.school;
    d.batches.filter((x) => ['draft', 'waiting'].includes(x.status)).forEach((x) => { x.status = 'rejected'; x.reason = 'walkthrough'; });
    d.claims.filter((c) => c.status === 'waiting').forEach((c) => { c.status = 'rejected'; c.reason = 'walkthrough'; });
    d.deductions.filter((x) => x.status === 'waiting').forEach((x) => { x.status = 'rejected'; x.reason = 'walkthrough'; });
    d.charges.filter((c) => c.amount > c.paid && !c.defaulter).forEach((c) => { c.defaulter = { on: '2026-12-28', batch: 0, reason: 'walkthrough', by: 'school' }; });
  });
  await move(tab, 'school');
  await move(tab, 'school/admin');
  await act(tab, 'sch-move-send');
  await view(tab, /is waiting to be started/, 'the new term waits for a second person');
  const before = await docCount(tab);
  await signInAgain(tab, 'approver', 'school/admin');
  await act(tab, 'sch-move-approve');
  await confirmIt(tab);
  await view(tab, /Now: Second Term 2026\/2027/, 'a second person starts the term');
  check(await docCount(tab) > before, 'the new charges are posted');
  await none(tab, '#view [data-act="sch-move-approve"]', 'it cannot be run twice');
  await settled(tab, 'new term');
  await looksRight(tab, 'school terms');
  await tab.context.close();
}

async function schoolPrintouts(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  const onClaim = school.students.find((x) => x.status === 'onclaim').id;
  const tabTo = (key, to) => `[data-act="intab"][data-key="${key}"][data-to="${to}"]`;
  const printouts = [
    ['school', ['[data-act="sch-summary-print"]'], /SCHOOL SUMMARY/],
    ['school/students', ['[data-act="sch-students-print"]'], /STUDENT LIST/],
    [`school/students/${onClaim}`, ['[data-act="sch-record-print"]'], /STUDENT FINANCIAL RECORD/],
    ['school/payments', ['[data-act="sch-schedule-print"]'], /PAYMENT SCHEDULE/],
    ['school/payments', [tabTo('schPayTab', 'diffs'), '[data-act="sch-diff-print"]'], /PAYMENT DISCREPANCIES/],
    ['school/payments', [tabTo('schPayTab', 'defaulters'), '[data-act="sch-default-print"]'], /DEFAULTERS/],
    ['school/claims', ['[data-act="sch-claim-report"]'], /CLAIM PAYMENT REPORT/],
    [`school/claims/${claimAt('approved')}`, ['[data-act="sch-claim-summary"]'], /CLAIM SUMMARY/],
    ['school/admin', [tabTo('schAdmTab', 'fees'), '[data-act="sch-fees-print"]'], /SCHOOL FEES/],
    ['school/reports', ['[data-act="sch-roll-print"]'], /NOMINAL ROLL/],
  ];
  for (const [route, steps, title] of printouts) {
    await go(tab, route, 'school');
    try {
      for (const s of steps) await press(page, s);
      const body = page.frameLocator('#pdf-frame').locator('body');
      await body.locator('.title').first().waitFor();
      const drawn = await body.innerText();
      check(title.test(drawn) && !/undefined|NaN|\[object/.test(drawn), `${route}: the printout ${title} is drawn`, drawn.slice(0, 80));
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `print-${title.source.replace(/\W+/g, '-')}.png`) });
      check(tab.errors.length === 0, `${route}: no browser error printing`, tab.errors.join(' | '));
    } catch (e) {
      check(false, `${route}: the printout ${title} is drawn`, e.message.split('\n')[0]);
    }
    tab.errors.length = 0;
  }
  await tab.context.close();
}

// the school has many buttons: two runs for each person keep them short
const SCHOOL_REST = /^school\/(claims|admin|reports)/;

// ---- the old system's names and order ----------------------------------------------------------------------
const MENU_NAMES = ['Dashboard', 'Document Processing', 'Personnel', 'Contribution', 'Payroll', 'Loan Processing', 'Claim Processing', 'Navip', 'Investment Register', 'Overview', 'Student Records', 'Payment Processing', 'Student Claims', 'School Administration', 'School Reports', 'Period Processing', 'Reports', 'Static Table', 'System Administration'];
const MODULE_TABS = {
  'accounts/documents': ['Document Enquiry', 'Chart of Account', 'Account History', 'Trial Balance', 'Fund Type'],
  'accounts/opening': ['Open Balance', 'Month End Processing', 'Year End Processing'],
  members: ['Personnel', 'Refresh From Payroll'],
};
// [what is typed, the page it opens, { tab: the tab showing } or { dialog: its title }]; old spellings among them
const OLD_NAMES = [
  ['Document Enquiry', 'accounts/documents'], ['Reciept Number', 'accounts/documents'], ['Document Capture', 'accounts/documents', { dialog: 'Document Capture' }],
  ['Payment Capture', 'accounts/documents', { dialog: 'Document Capture' }], ['Document Reversal', 'accounts/documents', { tab: 'Posted' }],
  ['Chart of Account', 'accounts/chart', { tab: 'Chart of Account' }], ['Create Chart of Account', 'accounts/chart', { dialog: 'Create Chart of Account' }],
  ['Main Account', 'accounts/chart', { tab: 'Main Account' }], ['Create Main Account', 'accounts/chart', { dialog: 'Create Main Account' }],
  ['Balance Sheet', 'accounts/chart', { tab: 'Balance Sheet' }], ['Create Balance Sheet', 'accounts/chart', { dialog: 'Create Balance Sheet' }],
  ['Fund Type', 'accounts/funds'], ['Create Fund Type', 'accounts/funds', { dialog: 'Create Fund Type' }],
  ['Open Balance', 'accounts/opening'], ['Open Balance Upload', 'accounts/opening'], ['Month End Processing', 'accounts/month-end'], ['Year End Processing', 'accounts/year-end'],
  ['Active Personnel', 'members', { tab: 'Active Personnel' }], ['In-Active Personnel', 'members', { tab: 'In-Active Personnel' }], ['Inactive Personels', 'members', { tab: 'In-Active Personnel' }],
  ['Refresh From Payroll', 'members/refresh'], ['Beneficiary', 'members'], ['Relationship', 'tables/relationship'], ['Create Relationship', 'tables/relationship', { dialog: 'Create Relationship' }],
  ['Contribution Generated', 'contributions/monthly'], ['Contribution Upload', 'contributions/monthly', { dialog: 'Contribution Upload' }], ['Contribution Discrepancy', 'contributions/discrepancies'],
  ['Pay Per-Rank', 'contributions/rates'], ['Payperrank List', 'contributions/rates'], ['Create Payperrank', 'contributions/rates', { dialog: 'Create Pay Per-Rank' }],
  ['Loan Register', 'loans'], ['Loan Application', 'loans', { dialog: 'Loan Application' }], ['Loan Application Upload', 'loans', { dialog: 'Loan Application Upload' }],
  ['Approve Loan', 'loans', { tab: 'Approve Loan' }], ['Loan Register Progressing', 'loans', { tab: 'Loan Register Progressing' }], ['Loan Enquiry', 'loans', { tab: 'Loan Enquiry' }],
  ['Batch Approval', 'loans/payments', { dialog: 'Batch Approval' }], ['Loan Repayment', 'loans/repayments'], ['Loan Repayment Upload', 'loans/repayments', { dialog: 'Loan Repayment Upload' }],
  ['Loan Discrepancy', 'loans/repayments', { tab: 'Loan Discrepancy' }], ['Loan Reversal', 'loans/repayments'], ['Loan Update', 'payroll/months'],
  ['Loan Type', 'loans/types', { tab: 'Loan Type' }], ['Create Loan Type', 'loans/types', { dialog: 'Create Loan Type' }], ['Review Loan Type', 'loans/types', { tab: 'Review Loan Type' }],
  ['LoanPerRank', 'loans/types', { tab: 'Loan Per Rank' }], ['Batch List', 'loans/reports', { tab: 'Batch List' }], ['Receiveable List', 'loans/reports', { tab: 'Receivable List' }],
  ['Loan Summary', 'loans/reports', { tab: 'Loan Summary' }], ['Loan Position', 'loans/reports', { tab: 'Loan Position' }],
  ['Claim Application', 'claims', { dialog: 'Claim Application' }], ['Claim Application Upload', 'claims', { dialog: 'Claim Application Upload' }], ['Cliam Approval', 'claims', { tab: 'Claim Approval' }],
  ['Claim Reversal', 'claims'], ['Claim Application Approval', 'claims/payments'], ['Claim Type', 'claims/types'],
  ['Claim Report By date', 'claims/reports', { tab: 'Claim Report By Date' }], ['Claim Report By Personel', 'claims/reports', { tab: 'Claim Report By Personnel' }],
  ['Navip', 'navip'], ['Navip Report', 'navip/schedule'], ['Navip Claim Report By date', 'navip/schedule'],
  ['Investment Register Money Market', 'investments', { dialog: 'Investment Register: Money Market' }], ['Capital Market', 'investments', { dialog: 'Investment Register: Capital Market' }],
  ['Registra', 'investments', { dialog: 'Investment Register: Capital Market' }], ['OutStanding Investment', 'investments', { tab: 'Outstanding Investment' }], ['Stock List', 'investments/shares'],
  ['Trial Balance Report', 'accounts/trial-balance'], ['Main Trial Balance Report', 'accounts/trial-balance'],
  ['Balsheet Report', 'reports/balance-sheet'], ['BalanceSheet Report', 'reports/balance-sheet'], ['Surplus & Deficit Report', 'reports/surplus'], ['Suplus/Deficit Report', 'reports/surplus'],
  ['Audit Trail', 'accounts/history'], ['Account History', 'accounts/history'],
  ['Add User', 'admin/users', { dialog: 'Add User' }], ['Add Roles', 'admin/roles', { dialog: 'Add Role' }],
];

const search = async (tab, typed) => {
  await go(tab, 'dashboard', 'admin');
  await tab.page.keyboard.press('Control+k');
  await tab.page.fill('#palette-input', typed);
  await tab.page.locator('#palette-input').press('Enter');
  await tab.page.waitForTimeout(150);
};

async function oldNames(browser) {
  const tab = await open(browser, 'desktop');
  const { page } = tab;
  await go(tab, 'dashboard', 'admin');
  const menu = (await page.locator('#rail nav a').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  check(menu.join('|') === MENU_NAMES.join('|'), 'the menu has the old names in the old order', menu.join(', '));
  for (const [route, names] of Object.entries(MODULE_TABS)) {
    await go(tab, route, 'admin');
    const tabs = (await page.locator('#tabs a').locator('visible=true').allInnerTexts()).map((t) => t.trim());
    check(tabs.join('|') === names.join('|'), `${route}: the module's tabs`, tabs.join(', '));
  }
  for (const [typed, route, want = {}] of OLD_NAMES) {
    await search(tab, typed);
    const at = await page.evaluate(() => {
      const title = document.querySelector('#overlay:not(.hidden) #dialog h2');
      const selected = document.querySelector('#view [role="tablist"] [role="tab"][aria-selected="true"]');
      return { route: location.hash.slice(1), dialog: title ? title.textContent.trim() : '', tab: selected ? selected.firstChild.textContent.trim() : '' };
    });
    check(at.route === route, `Search Screens "${typed}": opens ${route}`, at.route);
    if (want.tab) check(at.tab === want.tab, `Search Screens "${typed}": on the tab ${want.tab}`, at.tab);
    check(at.dialog === (want.dialog || ''), `Search Screens "${typed}": ${want.dialog ? `the dialog ${want.dialog}` : 'no dialog'}`, at.dialog);
    check(tab.errors.length === 0, `Search Screens "${typed}": no browser error`, tab.errors.join(' | '));
    tab.errors.length = 0;
  }
  await tab.context.close();

  // on a phone the same names are reached from the bar, and no name in the menu is cut off
  const phone = await open(browser, 'phone');
  await go(phone, 'dashboard', 'admin');
  await act(phone, 'more');
  const cut = await phone.page.evaluate(() => Array.from(document.querySelectorAll('#dialog a, #dialog a span, #bottom-bar a span')).filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim()));
  check(cut.length === 0, 'phone: no menu name is cut off', cut.join(', '));
  // the sheet calls the Dashboard Home, as the bar does
  const sheet = (await phone.page.locator('#dialog a').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  check(sheet.join('|') === ['Home', ...MENU_NAMES.slice(1)].join('|'), 'phone: the menu has the old names in the old order', sheet.join(', '));
  if (SHOTS) await phone.page.screenshot({ path: path.join(SHOTS, 'menu-390.png') });
  await phone.context.close();
}

const books = (re, not = false) => BOOKS_ROUTES.filter((r) => re.test(r) !== not);
const ACCOUNTS = /^(accounts|contributions|payroll)/;
// each part of the system, and who presses its buttons: one person at one width makes one run
const PARTS = [
  ['accounts', 'accounts, contributions and payroll', books(ACCOUNTS), [['accountant', 'desktop'], ['approver', 'desktop'], ['accountant', 'phone']]],
  ['members', 'dashboard, members, tables and administration', books(ACCOUNTS, true), [['accountant', 'desktop'], ['approver', 'desktop'], ['admin', 'desktop'], ['accountant', 'phone']]],
  ['loans', 'loans', LOAN_ROUTES, [['loans', 'desktop'], ['loans', 'phone'], ['approver', 'desktop'], ['admin', 'desktop']]],
  ['claims', 'claims and NAVIP', CLAIM_ROUTES, [['accountant', 'desktop'], ['accountant', 'phone'], ['approver', 'desktop'], ['admin', 'desktop']]],
  ['invest', 'investments and reports', INVEST_ROUTES, [['accountant', 'desktop'], ['accountant', 'phone'], ['approver', 'desktop'], ['admin', 'desktop']]],
  ['school', 'the school: home, students and payments', SCHOOL_ROUTES.filter((r) => !SCHOOL_REST.test(r)), [['school', 'desktop'], ['school', 'phone'], ['approver', 'desktop'], ['admin', 'desktop']]],
  ['schoolclaims', 'the school: claims, administration and reports', SCHOOL_ROUTES.filter((r) => SCHOOL_REST.test(r)), [['school', 'desktop'], ['school', 'phone'], ['approver', 'desktop'], ['admin', 'desktop']]],
];
const RUNS = {
  pages: ['Every page but the school’s, 1440 and 390 px, light and dark', [pages(ROUTES)]],
  'states-desktop': ['Empty, loading, error and not allowed, 1440 px', [states('desktop', ROUTES)]],
  'states-phone': ['Empty, loading, error and not allowed, 390 px', [states('phone', ROUTES)]],
  'school-pages': ['The school: every page and tab in both widths and themes, and its states', [pages(SCHOOL_ROUTES), schoolTabPages, states('desktop', SCHOOL_ROUTES), states('phone', SCHOOL_ROUTES)]],
  'school-menu': ['The school: its lines of the menu, and Search Screens by each old name', [schoolMenu]],
  'flows-school': ['Flows of the school: students, parents, set-up, payments', [schoolStudents, schoolPayments]],
  'flows-school-claims': ['Flows of the school: claims, terms and printouts', [schoolClaims, schoolTerms, schoolPrintouts]],
  flows: ['Flows of the accounts, members and My Profile', [flows, people]],
  'flows-benefits': ['Flows of loans, claims, beneficiaries, NAVIP, investments and reports', [benefitFlows, benefitPrintouts]],
  'old-names': ['The menu, its order and the old system\'s names in Search Screens', [oldNames]],
  ...Object.fromEntries(PARTS.flatMap(([part, what, routes, who]) => who.map(([user, width]) => [`buttons-${part}-${user}${width === 'phone' ? '-phone' : ''}`, [`Every button: ${what}, as ${user}, ${width}`, [everyButton(routes, user, width)]]]))),
};

// every run, as many at a time as the machine has cores, each in a process of its own with its own time limit
async function all() {
  const waiting = Object.keys(RUNS);
  const failed = [];
  const count = waiting.length;
  await Promise.all(Array.from({ length: os.availableParallelism() }, async () => {
    while (waiting.length) {
      const name = waiting.shift();
      const { code, out } = await new Promise((done) => {
        execFile(process.execPath, [__filename, name], { maxBuffer: 1 << 24 }, (e, stdout) => done({ code: e ? e.code : 0, out: stdout }));
      });
      if (code) failed.push(name);
      console.log(code ? out.trim() : out.trim().split('\n').pop());
    }
  }));
  console.log(`\nwalkthrough all: ${count - failed.length} of ${count} runs passed, ${seconds()} seconds${failed.length ? `; failed: ${failed.join(', ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
}

(async () => {
  if (process.argv[2] === 'all') return all();
  const run = RUNS[process.argv[2]];
  if (!run) {
    console.log(`Name a run, or "all":\n${Object.entries(RUNS).map(([k, [what]]) => `  ${k.padEnd(36)}${what}`).join('\n')}`);
    process.exit(2);
  }
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const timer = setTimeout(() => { console.log(`FAIL  still running after ${LIMIT_SECONDS} seconds`); process.exit(1); }, LIMIT_SECONDS * 1000);
  try {
    console.log(run[0]);
    for (const part of run[1]) {
      await part(browser);
      console.log(`  done at ${seconds()}s`);
    }
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
  console.log(`\nwalkthrough ${process.argv[2]}: ${passes} checks passed, ${failures.length} failed, ${seconds()} seconds`);
  process.exit(failures.length || seconds() > LIMIT_SECONDS ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
