'use strict';

/*
 * Funds. The main accounts members' accounts hang on belong to one fund and hold nothing else, so that a member's
 * account is never taken for an ordinary one; they cannot be changed once a member has an account under them.
 */
const db = require('../../db');
const audit = require('../../shared/audit');
const periods = require('../../shared/period');
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today, todayIso } = require('../../shared/printouts');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging, readFields, throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const authRepo = require('../auth/auth.repo');
const { WHO, HOW, USUAL, howIn, inYear, yearOf } = require('../contributions/contributions.rules');
const repo = require('./funds.repo');

// the accounts a fund names, in the order of the form. The first two are main accounts
const MAINS = [
  ['contribution', 'contribution_main_id', 'Fund Account'],
  ['loan', 'loan_main_id', 'Members’ Loan Account'],
];
const ACCOUNTS = [
  ['bank', 'bank_account_id', 'Bank Account'],
  ['trustee', 'trustee_account_id', 'NHQ Trustee Account'],
  ['income', 'income_account_id', 'Income Account'],
  ['interest', 'interest_account_id', 'Interest Account'],
  ['surplus', 'surplus_account_id', 'Surplus Account'],
];
// the order a fund's accounts are shown in: the old form's (income, interest, fund, NHQ trustee), then what is new
const SHOWN = ['income', 'interest', 'contribution', 'trustee', 'loan', 'bank', 'surplus'];
const RATE = /^\d{1,3}(\.\d{1,4})?$/;
const MAX_LIST = 5000;
const YEARS_AHEAD = 5; // how far ahead a change of how a fund collects may be entered
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => periods.label(inYear(2026, i + 1)).split(' ')[0]);
const collects = (c) => (c.yearly ? `${HOW.year}, usually from ${MONTH_NAMES[c.usual - 1]}` : HOW.month);

const shape = (f) => ({
  id: f.id, code: f.code, name: f.name, active: !!f.is_active, started: f.started_on, period: f.period, periodLabel: f.period ? periods.label(f.period) : '',
  contribution: f.contribution_code, loan: f.loan_code,
});

async function list({ q, page }) {
  const search = searchText(q);
  const p = paging(await repo.count(search), page);
  return { ...p, rows: (await repo.list(search, p.pageSize, p.offset)).map(shape) };
}

async function get(rawId) {
  const id = toId(rawId);
  const f = id ? await repo.find(id) : null;
  if (!f) throw notFound('That fund was not found.');
  const names = new Map((await repo.accountNames(ACCOUNTS.map(([, column]) => f[column]))).map((a) => [a.id, `${a.code} ${a.name}`]));
  const accounts = [
    ...MAINS.map(([key, column, label]) => ({ key, label, id: f[column], text: f[column] ? `${f[`${key}_code`]} ${f[`${key}_name`]}` : '' })),
    ...ACCOUNTS.map(([key, column, label]) => ({ key, label, id: f[column], text: names.get(f[column]) || '' })),
  ];
  const rates = (await repo.rates(id)).map((r) => ({ id: r.id, from: periods.label(r.from_period), interest: r.interest, rate: r.rate }));
  return { ...shape(f), who: f.contributions_due, whoText: f.contribution_main_id ? WHO[f.contributions_due] : '', collection: f.contribution_main_id ? await collectionOf(f) : null, accounts: SHOWN.map((key) => accounts.find((a) => a.key === key)), rates };
}

/** How a fund collects: what the form shows, and in words now and from later years on. `from`: the year the last word of it applies from, the open year at the earliest. */
async function collectionOf(f) {
  const said = await repo.collections(f.id);
  const year = yearOf(f.period || todayIso().slice(0, 7).replace('-', ''));
  const now = howIn(said, inYear(year, 1));
  const later = said.filter((s) => s.from_year > year);
  const last = later.length ? howIn(said, inYear(later[later.length - 1].from_year, 1)) : now;
  return {
    how: last.yearly ? 'year' : 'month', usual: last.usual, from: later.length ? later[later.length - 1].from_year : year,
    text: collects(now), later: later.map((s) => `From ${s.from_year}: ${collects(howIn(said, inYear(s.from_year, 1)))}`), years: Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => year + i),
  };
}

/**
 * How the fund collects, as the form says it: null when it says nothing or nothing new. From a year on, the open one at the earliest, so that no year
 * that is over changes. `open`: the fund's open month.
 */
function readCollection(body, said, open, errors) {
  const how = body && body.how;
  if (how === undefined || how === null || how === '') return null;
  if (!Object.hasOwn(HOW, how)) { errors.how = 'Choose one of the two.'; return null; }
  const usual = how === 'year' ? toId(body.usual) : null;
  if (how === 'year' && !(usual >= 1 && usual <= 12)) errors.usual = 'Choose the month.';
  const first = yearOf(open);
  const from = body.fromYear === undefined ? first : toId(body.fromYear);
  if (!from || from < first || from > first + YEARS_AHEAD) errors.fromYear = `Choose a year from ${first} to ${first + YEARS_AHEAD}.`;
  if (errors.usual || errors.fromYear) return null;
  const same = (c) => c.yearly === (how === 'year') && c.usual === usual;
  if (same(howIn(said, inYear(from, 1))) && !said.some((s) => s.from_year > from)) return null;
  // no row where the years before say the same already
  return { from, row: same(howIn(said, inYear(from - 1, 1))) ? null : { how, usual }, text: `${collects({ yearly: how === 'year', usual })}, from ${from}` };
}
const saidText = (said) => (said.length ? said.map((s) => `${collects({ yearly: s.how === 'year', usual: s.usual_month })}, from ${s.from_year}`).join('; ') : HOW.month);

/** The months a new fund may start from, or a rate may begin in: two years back to one ahead of this month. */
function months(back, ahead) {
  const now = todayIso().slice(0, 7).replace('-', '');
  const out = [];
  let p = now;
  for (let i = 0; i < ahead; i += 1) p = periods.next(p);
  for (let i = 0; i <= back + ahead; i += 1) { out.push({ code: p, label: periods.label(p) }); p = periods.previous(p); }
  return out;
}

async function choices() {
  const { mains, accounts } = await repo.choices();
  const option = (a) => ({ id: a.id, text: `${a.code} ${a.name}`, active: !!a.is_active });
  return { who: Object.entries(WHO).map(([id, text]) => ({ id, text })), how: Object.entries(HOW).map(([id, text]) => ({ id, text })), usualMonths: MONTH_NAMES.map((text, i) => ({ id: i + 1, text })), usual: USUAL, mains: mains.map(option), accounts: accounts.map(option), months: months(24, 1), thisMonth: todayIso().slice(0, 7).replace('-', '') };
}

/** Checks the form against the chart, holding every account it names. `before` is the fund's row when it is edited. */
async function readForm(body, before, conn) {
  const { values, errors } = readFields(body, { name: ['Description', 100, true] });
  const who = String((body && body.who) || (before ? before.contributions_due : 'everyone'));
  if (!Object.hasOwn(WHO, who)) errors.who = 'Choose one of the two.';
  const out = { name: values.name, contributions_due: who };
  // the locks first, in one order, and the questions after them: what they answer then holds to the end
  MAINS.forEach(([key, column]) => { out[column] = toId(body && body[key]); });
  ACCOUNTS.forEach(([key, column]) => { out[column] = toId(body && body[key]); });
  const mainIds = [...new Set(MAINS.map(([, column]) => out[column]).filter(Boolean))];
  const mains = new Map((await repo.lockMains(mainIds, conn)).map((m) => [m.id, m]));
  const accountIds = [...new Set(ACCOUNTS.map(([, column]) => out[column]).filter(Boolean))];
  const accounts = new Map((await repo.lockAccounts(accountIds, conn)).map((a) => [a.id, a]));

  if (!errors.name && await repo.nameTaken(values.name, before && before.id, conn)) errors.name = `${values.name} is already a fund.`;

  // a fund may have neither: a school's fund keeps no account for a member
  if (out.contribution_main_id && out.contribution_main_id === out.loan_main_id) errors.loan = 'Not the same main account as the contributions.';
  const ordinary = await repo.withOrdinary(mainIds, conn);
  const owners = await repo.controlOwners(mainIds, before && before.id, conn);
  for (const [key, column, label] of MAINS) {
    const id = out[column];
    const m = mains.get(id);
    const changed = !before || before[column] !== id;
    if (id && !errors[key]) {
      const owner = owners.find((o) => o.contribution_main_id === id || o.loan_main_id === id);
      if (!m || !['1', '2'].includes(m.code[0])) errors[key] = 'Choose a main account from the list.';
      else if (changed && !m.is_active) errors[key] = `${m.code} ${m.name} is inactive.`;
      else if (owner) errors[key] = `${m.code} ${m.name} is used by ${owner.name}.`;
      else if (ordinary.has(m.id)) errors[key] = `${m.code} ${m.name} has ordinary accounts under it. Members’ accounts need a main account of their own.`;
    }
    if (before && changed && before[column] && await repo.hasMemberAccounts(before.id, before[column], conn)) {
      errors[key] = `${label} cannot be changed: members already have accounts under it.`;
    }
  }

  ACCOUNTS.forEach(([key, column, label]) => { if (!out[column]) errors[key] = `${label} is required.`; });
  for (const [key, column] of ACCOUNTS) {
    const a = accounts.get(out[column]);
    const changed = !before || before[column] !== out[column];
    if (!errors[key]) {
      if (!a || a.member_id) errors[key] = 'Choose an account from the list.';
      else if (changed && !a.is_active) errors[key] = `${a.code} ${a.name} is inactive.`;
      else if (changed && (key === 'bank' || key === 'trustee')) {
        // once a fund names it, only that fund may post to it: another fund's entries on it could not be put right
        const others = [...(await ledger.balancesByFund({ accountId: a.id }, conn)).keys()].filter((id) => !before || id !== before.id);
        if (others.length) errors[key] = `${a.code} ${a.name} already has postings of another fund.`;
      }
    }
  }
  if (!errors.trustee && out.bank_account_id === out.trustee_account_id) errors.trustee = 'Not the same account as the bank account.';
  return { values: out, errors };
}

async function saveCollection(tx, actor, fund, said, { from, row, text }) {
  await repo.setCollection(fund.id, from, row, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'fund_collections', recordId: fund.code, changes: [{ field: 'contributions are collected', from: saidText(said), to: text }] });
}

function asValidation(err) {
  if (err && err.code === 'ER_DUP_ENTRY') return validationError('Another fund was saved with the same code, name or members’ account. Check the list and try again.');
  return err;
}

async function create(body, user, actor) {
  try {
    const id = await db.transaction(async (tx) => {
      const { values, errors } = await readForm(body, null, tx.connection);
      const code = String((body && body.code) || '').trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) errors.code = 'The code is three letters.';
      else if (await repo.codeTaken(code, tx.connection)) errors.code = `${code} is already a fund.`;
      const start = String((body && body.start) || '');
      const begins = months(24, 1).some((m) => m.code === start);
      if (!begins) errors.start = 'Choose the processing month and year.';
      const collection = begins && values.contribution_main_id ? readCollection(body, [], start, errors) : null;
      throwIf(errors);
      const newId = await repo.insert(code, todayIso(), values, actor.userId, tx.connection);
      await repo.openFirstPeriod(newId, start, actor.userId, tx.connection);
      await audit.record(tx, actor, { action: 'INSERT', table: 'funds', recordId: code, after: await repo.raw(newId, tx.connection) });
      await audit.record(tx, actor, { action: 'INSERT', table: 'fund_periods', recordId: `${code} ${start}`, changes: [{ field: 'status', from: null, to: 'open' }] });
      if (collection) await saveCollection(tx, actor, { id: newId, code }, [], collection);
      // the first fund: whoever adds it goes on working in it
      if (!user.fund) await authRepo.setSessionFund(user.sessionId, newId, tx.connection);
      return newId;
    }, { attempts: 3 });
    return await get(id);
  } catch (err) {
    throw asValidation(err);
  }
}

async function update(rawId, body, actor) {
  const id = toId(rawId);
  try {
    await db.transaction(async (tx) => {
      const before = id ? await repo.lock(id, tx.connection) : null;
      if (!before) throw notFound('That fund was not found.');
      const { values, errors } = await readForm(body, before, tx.connection);
      const said = await repo.collections(id, tx.connection);
      const open = await ledger.openPeriod(id, tx.connection);
      const collection = open && values.contribution_main_id ? readCollection(body, said, open, errors) : null;
      throwIf(errors);
      await repo.update(id, values, tx.connection);
      if (collection) await saveCollection(tx, actor, { id, code: before.code }, said, collection);
      await audit.record(tx, actor, { action: 'UPDATE', table: 'funds', recordId: before.code, before, after: await repo.raw(id, tx.connection) });
    }, { attempts: 3 });
    return await get(id);
  } catch (err) {
    throw asValidation(err);
  }
}

async function addRate(rawId, body, actor) {
  const id = toId(rawId);
  const { values, errors } = readFields(body, { interest: ['Interest', 100, true], rate: ['Rate', 8, true] });
  if (!errors.rate && !RATE.test(values.rate)) errors.rate = 'The rate is a number with at most four decimals.';
  if (!months(24, 1).some((m) => m.code === String((body && body.from) || ''))) errors.from = 'Choose the month.';
  throwIf(errors);
  try {
    await db.transaction(async (tx) => {
      const fund = id ? await repo.lock(id, tx.connection) : null;
      if (!fund) throw notFound('That fund was not found.');
      await repo.insertRate(id, { from: body.from, interest: values.interest, rate: values.rate }, actor.userId, tx.connection);
      await audit.record(tx, actor, {
        action: 'INSERT', table: 'fund_rates', recordId: fund.code,
        changes: [{ field: 'from', from: null, to: periods.label(body.from) }, { field: 'interest', from: null, to: values.interest }, { field: 'rate', from: null, to: values.rate }],
      });
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('This interest already has a rate from that month.', 'DUPLICATE', { from: 'Already has a rate from this month.' });
    throw err;
  }
  return get(id);
}

async function printList({ q }, generatedBy) {
  const rows = (await repo.list(searchText(q), MAX_LIST, 0)).map(shape);
  const buffer = await renderPdf('static-table-list', {
    fund: ALL_FUNDS, title: 'FUND TYPE', generatedBy, orientation: 'portrait', subtitle: `${rows.length} ${rows.length === 1 ? 'fund' : 'funds'}  |  Printed ${today()}`,
    facts: [{ label: 'Search', value: searchText(q) || 'None' }],
    table: {
      columns: [{ label: 'Code', key: 'code', kind: 'code', w: '8%' }, { label: 'Description', key: 'name', kind: 'name' }, { label: 'Start Date', key: 'startDate', nowrap: true, w: '13%' }, { label: 'Processing Month', key: 'month', w: '13%' }, { label: 'Processing Year', key: 'year', w: '11%' }, { label: 'Member Accounts', key: 'members', w: '24%' }],
      rows: rows.map((f) => {
        const [month = '', year = ''] = f.periodLabel.split(' ');
        return { ...f, month, year, startDate: String(f.started || '').split('-').reverse().join('/'), members: [f.contribution && `Contributions ${f.contribution}`, f.loan && `Loans ${f.loan}`].filter(Boolean).join(', ') };
      }),
    },
  });
  return { buffer, fileName: 'NAVY-LEDGER_fund-type.pdf' };
}

module.exports = { list, get, choices, create, update, addRate, printList };
