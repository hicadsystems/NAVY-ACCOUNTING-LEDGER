'use strict';

/*
 * The chart of accounts. A code never changes: a main account's first digit is its class, an account's code is its
 * main account and the next free serial, given by the server under a lock. What is used is never deleted, it is made
 * inactive: nothing new can be posted to it and its history stays.
 */
const db = require('../../db');
const audit = require('../../shared/audit');
const { renderPdf, today } = require('../../shared/printouts');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging, readFields, throwIf } = require('../../shared/request');
const money = require('../../shared/money');
const ledger = require('../ledger/ledger.api');
const investments = require('../investments/investments.setup.repo');
const school = require('../school/accounts.repo');
const repo = require('./chart.repo');

const { classOf, CLASSES } = ledger.accountSql;
const KINDS = ['GL Account', 'Customers', 'Brokers', 'Bank', 'Insurance Coys', 'Mgt Expenses', 'Tech Expenses', 'Assets', 'Income'];
const MAX_LIST = 5000;
const NIL = '0.00';
const inUse = (message) => conflict(message, 'IN_USE');
const readActive = (raw) => (raw === false || raw === 0 || raw === '0' || raw === 'false' || raw === '' ? 0 : 1);

/** Anything a foreign key still holds is in use, whatever holds it. */
function asRefusal(err, what) {
  if (err && err.code === 'ER_ROW_IS_REFERENCED_2') return inUse(`${what} is used by other records. Make it inactive instead.`);
  if (err && err.code === 'ER_DUP_ENTRY') return validationError(`${what} was given to another entry a moment ago. Try again.`);
  return err;
}

const fundBalances = async (what) => {
  const by = await ledger.balancesByFund(what);
  return (await repo.funds()).map((f) => ({ fund: f.name, balance: by.get(f.id) || NIL }));
};

// ---- balance sheet lines ----

/** Every line with its main accounts and their net balance in the fund. There are few: no pages. */
async function listLines(fund) {
  const [lines, mains, balances] = [await repo.lines.all(), await repo.mains.all(), await ledger.mainBalances(fund.id)];
  return lines.map((l) => {
    const under = mains.filter((m) => m.balance_sheet_line_id === l.id);
    const total = under.reduce((sum, m) => money.add(sum, money.parse(balances.get(m.id) || NIL)), 0n);
    return { id: l.id, code: l.code, name: l.name, mains: under.map((m) => ({ code: m.code, name: m.name })), balance: money.toDecimal(total) };
  });
}

/** A line in the caller's transaction: { id, code }. */
async function addLine(tx, actor, body) {
  const { values, errors } = readFields(body, { code: ['Balance Sheet Code', 10, true], name: ['Description', 100, true] });
  const code = values.code.toUpperCase();
  if (!errors.code && !/^[A-Z0-9]+$/.test(code)) errors.code = 'Letters and digits only.';
  if (!errors.code && (await repo.lines.all(tx.connection)).some((l) => l.code === code)) errors.code = `${code} is already a line.`;
  throwIf(errors);
  const id = await repo.lines.insert({ code, name: values.name }, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'balance_sheet_lines', recordId: code, after: await repo.lines.find(id, tx.connection) });
  return { id, code };
}
const createLine = (body, actor) => db.transaction((tx) => addLine(tx, actor, body)).catch((err) => { throw asRefusal(err, 'That code'); });

async function updateLine(rawId, body, actor) {
  const { values, errors } = readFields(body, { name: ['Description', 100, true] });
  throwIf(errors);
  return db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.lines.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That balance sheet line was not found.');
    await repo.lines.update(before.id, values, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'balance_sheet_lines', recordId: before.code, before, after: await repo.lines.find(before.id, tx.connection) });
    return { id: before.id, code: before.code };
  });
}

async function removeLine(rawId, actor) {
  return db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.lines.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That balance sheet line was not found.');
    if (await repo.lines.inUse(before.id, tx.connection)) throw inUse(`${before.code} ${before.name} has main accounts on it.`);
    await repo.lines.remove(before.id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'balance_sheet_lines', recordId: before.code, before });
    return { code: before.code };
  }).catch((err) => { throw asRefusal(err, 'This line'); });
}

// ---- main accounts ----

const mainShape = (m, balance = NIL) => ({
  id: m.id, code: m.code, name: m.name, class: classOf(m.code), kind: m.kind, shortCode: m.short_code || '', active: !!m.is_active, control: !!m.is_control,
  lineId: m.balance_sheet_line_id, line: `${m.line_code} ${m.line_name}`, lineName: m.line_name, balance,
});

async function listMains(fund, { q, page }) {
  const search = searchText(q);
  const p = paging(await repo.mains.count(search), page);
  const balances = await ledger.mainBalances(fund.id);
  return { ...p, rows: (await repo.mains.list(search, p.pageSize, p.offset)).map((m) => mainShape(m, balances.get(m.id))) };
}

async function getMain(rawId) {
  const m = toId(rawId) ? await repo.mains.find(toId(rawId)) : null;
  if (!m) throw notFound('That main account was not found.');
  return { ...mainShape(m), funds: await fundBalances({ mainId: m.id }) };
}

/** The next free code of a class: the highest in it and ten, from 1000 (or 2000, ...) up. */
function nextMainCode(first, highest) {
  const code = String(Number.parseInt(highest || `${first}000`, 10) + 10);
  if (code.length !== 4 || code[0] !== first) throw conflict(`There is no free code left in ${CLASSES[first]}.`, 'NO_CODE_LEFT');
  return code;
}

async function readMain(body, before, conn) {
  const { values, errors } = readFields(body, { name: ['Description', 100, true], kind: ['Sub Type', 20, true], shortCode: ['Short Name', 10, false] });
  if (!errors.kind && !KINDS.includes(values.kind)) errors.kind = 'Choose the sub type from the list.';
  const lineId = toId(body && body.lineId);
  if (!lineId) errors.lineId = 'Balance Sheet is required.';
  else if (!(await repo.lines.find(lineId, conn))) errors.lineId = 'Choose the balance sheet from the list.';
  if (!before && !CLASSES[String(body && body.class)]) errors.class = 'Type of Account is required.';
  throwIf(errors);
  return { name: values.name, kind: values.kind, short_code: values.shortCode || null, balance_sheet_line_id: lineId, is_active: readActive(body.active) };
}

/**
 * A main account in the caller's transaction: { id, code }. `given`: the number it has in the old books, which it keeps; the
 * page gives none, and the next free one of its class is taken.
 */
async function addMain(tx, actor, body, given = null) {
  if (given && !/^[1-5]\d{3}$/.test(given)) throw validationError('The number of a main account is four digits, the first from 1 to 5.');
  const first = given ? given[0] : String(body.class);
  const values = await readMain({ ...body, class: first }, null, tx.connection);
  const code = given || nextMainCode(first, await repo.mains.highest(first, tx.connection));
  const id = await repo.mains.insert({ ...values, code }, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'main_accounts', recordId: code, after: await repo.mains.raw(id, tx.connection) });
  return { id, code };
}
async function createMain(body, actor) {
  const { id } = await db.transaction((tx) => addMain(tx, actor, body), { attempts: 3 }).catch((err) => { throw asRefusal(err, 'That code'); });
  return getMain(id);
}

async function updateMain(rawId, body, actor) {
  await db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.mains.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That main account was not found.');
    const values = await readMain(body, before, tx.connection);
    if (before.is_active && !values.is_active) {
      const control = await repo.mains.controlOf(before.id, tx.connection);
      const use = control ? null : await repo.mains.fundUsing(before.id, tx.connection);
      if (control) throw inUse(`${before.code} ${before.name} holds the members’ accounts of ${control.name}, so it stays active.`);
      if (use) throw inUse(`${use.account}, under it, is an account of ${use.name}. Choose another on Fund Type first.`);
      const invested = await investments.use({ mainId: before.id }, tx.connection);
      if (invested) throw inUse(`${invested.code}, under it, is an account the investments of ${invested.fund} post to, so it stays active.`);
      const schooled = await school.use({ mainId: before.id }, tx.connection);
      if (schooled) throw inUse(`The school posts to ${schooled.code}, so ${before.code} ${before.name} stays active.`);
    }
    await repo.mains.update(before.id, values, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'main_accounts', recordId: before.code, before, after: await repo.mains.raw(before.id, tx.connection) });
  });
  return getMain(rawId);
}

async function removeMain(rawId, actor) {
  return db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.mains.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That main account was not found.');
    const control = await repo.mains.controlOf(before.id, tx.connection);
    if (control) throw inUse(`${before.code} ${before.name} holds the members’ accounts of ${control.name}.`);
    if (await repo.mains.hasAccounts(before.id, tx.connection)) throw inUse(`${before.code} ${before.name} has accounts under it. Make it inactive instead.`);
    await repo.mains.remove(before.id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'main_accounts', recordId: before.code, before });
    return { code: before.code };
  }).catch((err) => { throw asRefusal(err, 'This main account'); });
}

// ---- accounts ----

async function listAccounts(fund, { q, page }) {
  const search = searchText(q);
  const p = paging(await repo.accounts.count(search), page);
  const rows = await repo.accounts.list(search, p.pageSize, p.offset);
  const balances = await ledger.balances(fund.id, rows.map((a) => a.id));
  return {
    ...p,
    rows: rows.map((a) => ({ id: a.id, code: a.code, name: a.name, main: a.main_code, line: a.line_name, kind: a.kind, class: classOf(a.code), active: !!a.is_active, balance: balances.get(a.id) || NIL })),
  };
}

async function getAccount(rawId) {
  const a = toId(rawId) ? await repo.accounts.find(toId(rawId)) : null;
  if (!a) throw notFound('That account was not found.');
  return {
    id: a.id, code: a.code, name: a.name, main: `${a.main_code} ${a.main_name}`, class: classOf(a.code), active: !!a.is_active,
    used: (await ledger.isPosted(a.id)) || (await repo.accounts.onPaper(a.id)), funds: await fundBalances({ accountId: a.id }),
  };
}

const accountCode = (mainCode, serial) => `${mainCode}-${String(serial).padStart(4, '0')}`;

/**
 * The next account under a main account, in the caller's transaction: { id, code }. For work that opens its own accounts
 * (the school's); a person adds one with createAccount. The main account's row is the lock: two at once get two serials.
 * `given`: the serial it has in the old books, which it keeps.
 */
async function openAccount(tx, actor, { mainId, name, given = null }) {
  const main = await repo.mains.lock(mainId, tx.connection);
  if (!main) throw validationError('Choose the main account from the list.', { mainId: 'Choose the main account from the list.' });
  if (!main.is_active) throw validationError(`${main.code} ${main.name} is inactive.`, { mainId: `${main.code} ${main.name} is inactive.` });
  const control = await repo.mains.controlOf(mainId, tx.connection);
  if (control) throw validationError(`${main.code} ${main.name} holds the members’ accounts of ${control.name}. They are opened with the member, not added here.`, { mainId: 'Members’ accounts only.' });
  const serial = given || (await repo.accounts.highest(mainId, tx.connection)) + 1;
  if (serial > 9999) throw conflict(`There is no free number left under ${main.code} ${main.name}.`, 'NO_CODE_LEFT');
  const code = accountCode(main.code, serial);
  const id = await repo.accounts.insert({ main_id: mainId, serial, code, name }, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'accounts', recordId: code, after: await repo.accounts.raw(id, tx.connection) });
  return { id, code };
}

/** An ordinary account in the caller's transaction, with the page's rules: { id, code }. `given`: the serial it keeps. */
async function addAccount(tx, actor, body, given = null) {
  const { values, errors } = readFields(body, { name: ['Description', 150, true] });
  const mainId = toId(body && body.mainId);
  if (!mainId) errors.mainId = 'Main Account is required.';
  throwIf(errors);
  // the main account's row is held first, so that it does not become the school's in between
  await repo.mains.lock(mainId, tx.connection);
  if ((await school.ownMains(tx.connection)).has(mainId)) throw validationError('The accounts under this main account are opened by the school’s own postings, not added here.', { mainId: 'The school’s accounts only.' });
  return openAccount(tx, actor, { mainId, name: values.name, given });
}
async function createAccount(body, actor) {
  const { id } = await db.transaction((tx) => addAccount(tx, actor, body), { attempts: 3 }).catch((err) => { throw asRefusal(err, 'That number'); });
  return getAccount(id);
}

async function updateAccount(rawId, body, actor) {
  const { values, errors } = readFields(body, { name: ['Description', 150, true] });
  throwIf(errors);
  await db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.accounts.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That account was not found.');
    const active = readActive(body.active);
    if (before.is_active && !active) {
      const use = await repo.accounts.fundUse(before.id, tx.connection);
      if (use) throw inUse(`${before.code} ${before.name} is the ${use.purpose} of ${use.name}. Choose another on Fund Type first.`);
      const invested = await investments.use({ accountId: before.id }, tx.connection);
      if (invested) throw inUse(`The investments of ${invested.fund} post to ${before.code} ${before.name}, so it stays active.`);
      if (await school.use({ accountId: before.id }, tx.connection)) throw inUse(`The school posts to ${before.code} ${before.name}, so it stays active.`);
    }
    await repo.accounts.update(before.id, { name: values.name, is_active: active }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'accounts', recordId: before.code, before, after: await repo.accounts.raw(before.id, tx.connection) });
  });
  return getAccount(rawId);
}

async function removeAccount(rawId, actor) {
  return db.transaction(async (tx) => {
    const before = toId(rawId) ? await repo.accounts.lock(toId(rawId), tx.connection) : null;
    if (!before) throw notFound('That account was not found.');
    const use = await repo.accounts.fundUse(before.id, tx.connection);
    if (use) throw inUse(`${before.code} ${before.name} is the ${use.purpose} of ${use.name}.`);
    if ((await ledger.isPosted(before.id, tx.connection)) || (await repo.accounts.onPaper(before.id, tx.connection))) {
      throw inUse(`${before.code} ${before.name} is used in documents. Make it inactive instead.`);
    }
    await repo.accounts.remove(before.id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'accounts', recordId: before.code, before });
    return { code: before.code };
  }).catch((err) => { throw asRefusal(err, 'This account'); });
}

// ---- members' accounts (list only: they are opened with the member) ----

async function listMembers(fund, { q, page }) {
  const search = searchText(q);
  const p = paging(await repo.members.count(fund.id, search), page);
  const rows = await repo.members.list(fund.id, search, p.pageSize, p.offset);
  const balances = await ledger.balances(fund.id, rows.map((a) => a.id));
  return { ...p, meta: { controls: await repo.members.controls(fund.id) }, rows: rows.map((a) => ({ ...a, balance: balances.get(a.id) || NIL })) };
}

/** What the forms' dropdowns offer. `next` is the code each would be given now; the server decides at the save. */
async function choices() {
  const mains = await repo.mains.all();
  const highest = await repo.accounts.highestByMain();
  const schools = await school.ownMains();
  return {
    kinds: KINDS,
    classes: Object.entries(CLASSES).map(([code, name]) => {
      const top = mains.filter((m) => m.code[0] === code).map((m) => m.code).sort().pop();
      let next = '';
      try { next = nextMainCode(code, top); } catch (_) { next = ''; }
      return { code, name, next };
    }),
    lines: await repo.lines.all(),
    mains: mains.filter((m) => m.is_active && !m.is_control && !schools.has(m.id)).map((m) => ({ id: m.id, text: `${m.code} ${m.name}`, next: accountCode(m.code, (highest.get(m.id) || 0) + 1) })),
  };
}

// ---- printing the tab in view ----

// each list's file is named for the list
const FILES = { accounts: 'chart-of-account', mains: 'main-account', members: 'member-accounts', lines: 'balance-sheet-list' };

async function printTab(fund, tab, query, generatedBy) {
  const search = searchText(query.q);
  const read = {
    accounts: async () => {
      const rows = await repo.accounts.list(search, MAX_LIST, 0);
      const balances = await ledger.balances(fund.id, null);
      return ['CHART OF ACCOUNT', [['Account Code', 'code'], ['Main Account', 'code'], ['Description', 'name'], ['Type of Account'], ['Status'], ['Balance', 'num']], rows.map((a) => [a.code, a.main_code, a.name, classOf(a.code), a.is_active ? 'Active' : 'Inactive', balances.get(a.id) || NIL])];
    },
    mains: async () => {
      const rows = await repo.mains.list(search, MAX_LIST, 0);
      const balances = await ledger.mainBalances(fund.id);
      return ['MAIN ACCOUNT', [['Code', 'code'], ['Description', 'name'], ['Sub Type'], ['Type of Account'], ['Balance', 'num']], rows.map((m) => [m.code, m.name, m.kind, classOf(m.code), balances.get(m.id) || NIL])];
    },
    members: async () => {
      const rows = await repo.members.list(fund.id, search, MAX_LIST, 0);
      const balances = await ledger.balances(fund.id, null);
      return ['MEMBER ACCOUNTS', [['Account Code', 'code'], ['Name', 'name'], ['Balance', 'num']], rows.map((a) => [a.code, a.name, balances.get(a.id) || NIL])];
    },
    lines: async () => ['BALANCE SHEET LIST', [['Code', 'code'], ['Description', 'name'], ['Main Accounts'], ['Balance', 'num']], (await listLines(fund)).map((l) => [l.code, l.name, l.mains.map((m) => m.code).join(', ') || '-', l.balance])],
  }[tab];
  if (!read) throw notFound('There is no such list.');
  const [title, columns, rows] = await read();
  const balanceAt = columns.length - 1;
  const buffer = await renderPdf('static-table-list', {
    fund: fund.name, title, generatedBy, orientation: 'portrait', subtitle: `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}  |  Printed ${today()}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Balances', value: 'To date' }, { label: 'Search', value: search || 'None' }],
    table: {
      columns: columns.map(([label, kind], i) => ({ label, kind, key: `c${i}`, nowrap: i === balanceAt || kind === 'code' })),
      rows: rows.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, i === balanceAt ? money.sided(money.parse(v)) : v]))),
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_${FILES[tab]}.pdf` };
}

module.exports = {
  KINDS, listLines, addLine, createLine, updateLine, removeLine, listMains, getMain, addMain, createMain, updateMain, removeMain,
  listAccounts, getAccount, openAccount, addAccount, createAccount, updateAccount, removeAccount, listMembers, choices, printTab,
};
