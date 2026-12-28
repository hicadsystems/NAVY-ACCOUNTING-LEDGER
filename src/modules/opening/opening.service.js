'use strict';

/*
 * Opening balances: once per fund, from a file in the template's layout. Every mistake in the file is listed before
 * anything is saved; a second person approves; it loads completely or not at all, through the posting engine as an
 * entry like any other, dated the first day of the open month.
 */
const path = require('path');
const audit = require('../../shared/audit');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, validationError } = require('../../shared/errors');
const { paging, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const repo = require('./opening.repo');

const COLUMNS = [
  { key: 'account', header: 'Account Number', width: 20, required: true, text: true, aliases: ['Account', 'Account No', 'Code'] },
  { key: 'debit', header: 'Debit', width: 22, required: true, text: true },
  { key: 'credit', header: 'Credit', width: 22, required: true, text: true },
];
const NOTES = [
  ['Account Number', 'The account as it is in the Chart of Accounts, for example 1010-0001. Each account once.'],
  ['Debit', 'The balance when it is a debit (money the fund has or is owed): digits with at most two decimals, for example 1250000.50. Leave it empty when the balance is a credit.'],
  ['Credit', 'The balance when it is a credit (money the fund owes, its reserves and income). Leave it empty when the balance is a debit.'],
  ['Totals', 'The debits and the credits of the whole file must be equal. Do not add a total row.'],
  ['Members’ Accounts', 'They cannot be given here until the members are in the system.'],
];
const MAX_ROWS = 20000;
const PAGE = 25;
const OWN_TEXT = 'You entered these balances, so another person must approve them.';

const blank = (v) => (v === '0.00' ? '' : v);

/** Where the fund stands: { status: 'none' | 'waiting' | 'loaded', ... }. */
async function state(fund, user, query = {}) {
  const o = await repo.live(fund.id);
  if (!o) {
    const r = await repo.lastRejected(fund.id);
    return { status: 'none', rejected: r ? { file: r.file_name, reason: r.reason, by: person(r, 'decided'), at: r.decided_at } : null };
  }
  const p = paging(await repo.countLines(o.id), query.page, PAGE);
  const out = { status: o.status, file: o.file_name, total: o.total, enteredBy: person(o, 'entered'), enteredAt: o.entered_at, own: o.entered_by === user.id, count: p.total, page: p.page, totalPages: p.totalPages, pageSize: PAGE };
  out.lines = (await repo.lines(o.id, { limit: PAGE, offset: p.offset })).map((l) => ({ code: l.code, name: l.name, debit: blank(l.debit), credit: blank(l.credit) }));
  if (o.status === 'loaded') {
    const asAt = periods.previous(o.document_date.slice(0, 7).replace('-', ''));
    Object.assign(out, { documentId: o.document_id, number: o.document_number, approvedBy: person(o, 'approved'), approvedAt: o.decided_at, asAt: `the end of ${periods.label(asAt)}` });
  }
  return out;
}

async function template(fund) {
  return { buffer: await excel.buildTemplateWorkbook('Opening Balances', COLUMNS, NOTES), fileName: `NAVY-LEDGER_${fund.code}_opening-balances_template.xlsx` };
}

/** An amount cell: { kobo } or { wrong }. */
function readAmount(text) {
  if (!text) return { kobo: 0n };
  try {
    const kobo = money.parse(text);
    return kobo < 0n ? { wrong: `"${text}" is below zero. Put it on the other side.` } : { kobo };
  } catch (_) {
    return { wrong: `"${text}" is not an amount.` };
  }
}

/** Reads the file and lists everything wrong with it: { rows, errors: [{ row, account, wrong }], total }. */
async function read(fund, file) {
  let sheet;
  try {
    sheet = await excel.readUpload(file.buffer, COLUMNS);
  } catch (_) {
    throw validationError('The file could not be read. Save it as an Excel workbook (.xlsx) and upload it again.');
  }
  if (sheet.headerErrors.length) return { rows: [], total: '0.00', errors: sheet.headerErrors.map((wrong) => ({ row: '1', account: '', wrong })) };
  if (!sheet.rows.length) return { rows: [], total: '0.00', errors: [{ row: '', account: '', wrong: 'The file has no rows.' }] };
  if (sheet.rows.length > MAX_ROWS) return { rows: [], total: '0.00', errors: [{ row: '', account: '', wrong: `The file has more than ${MAX_ROWS} rows.` }] };

  const code = (r) => String(r.data.account || '').trim().toUpperCase();
  const known = new Map((await repo.accountsByCode(fund.id, [...new Set(sheet.rows.map(code).filter(Boolean))])).map((a) => [a.code, a]));
  const controls = new Set(await repo.controlCodes());
  const errors = [];
  const rows = [];
  const seen = new Map();
  let debits = 0n;
  let credits = 0n;
  for (const r of sheet.rows) {
    const account = code(r);
    const a = known.get(account);
    const say = (wrong) => errors.push({ row: String(r.rowNumber), account, wrong });
    if (!account) say('Give the account number.');
    else if (!a && controls.has(account.slice(0, 4)) && account.length > 4) say('Members’ accounts cannot be loaded until the members are in the system.');
    else if (!a) say('This account is not in the chart.');
    else if (!a.of_fund) say(`This account is another fund's, not ${fund.name}'s.`);
    else if (!a.active) say('This account is inactive.');
    if (account && seen.has(account)) say(`This account is also on row ${seen.get(account)}.`);
    else if (account) seen.set(account, r.rowNumber);
    const debit = readAmount(r.data.debit);
    const credit = readAmount(r.data.credit);
    if (debit.wrong) say(debit.wrong);
    if (credit.wrong) say(credit.wrong);
    if (!debit.wrong && !credit.wrong) {
      if (debit.kobo > 0n && credit.kobo > 0n) say('Give a debit or a credit, not both.');
      else if (debit.kobo === 0n && credit.kobo === 0n) say('Give a debit or a credit.');
      debits += debit.kobo;
      credits += credit.kobo;
      if (a) rows.push({ rowNumber: r.rowNumber, accountId: a.id, code: a.code, name: a.name, debit: money.toDecimal(debit.kobo), credit: money.toDecimal(credit.kobo) });
    }
  }
  if (debits !== credits) errors.push({ row: 'Total', account: '', wrong: `Debits and credits differ by ${money.format(debits > credits ? debits - credits : credits - debits)}.` });
  if (!errors.length && rows.length < 2) errors.push({ row: '', account: '', wrong: 'Give at least two accounts.' });
  return { rows, errors, total: money.toDecimal(debits) };
}

const MAX_SHOWN = 200;

/** Upload and Check. Saves nothing: { ok, count, total, rows } or { ok: false, errors }. */
async function check(fund, file) {
  const { rows, errors, total } = await read(fund, file);
  if (errors.length) return { ok: false, errorCount: errors.length, errors: errors.slice(0, MAX_SHOWN) };
  return { ok: true, count: rows.length, total, rows: rows.slice(0, MAX_SHOWN).map((r) => ({ code: r.code, name: r.name, debit: blank(r.debit), credit: blank(r.credit) })) };
}

/** Sends the file for approval. It is read and checked again: nothing is taken from what the screen showed. */
async function send(fund, file, actor) {
  const { rows, errors, total } = await read(fund, file);
  if (errors.length) throw new AppError(422, 'FILE_HAS_MISTAKES', 'The file has mistakes, so nothing was saved. Check it again.');
  const fileName = path.basename(String(file.originalname || 'opening-balances.xlsx')).replace(/[^\w .()-]/g, '_').slice(0, 150);
  try {
    await ledger.transaction(async (tx) => {
      // no close of the month passes between this and its end, so a close always sees the file waiting
      await ledger.holdOpenPeriod(tx, fund.id, fund.period);
      const id = await repo.insert({ fundId: fund.id, fileName, total, enteredBy: actor.userId }, tx.connection);
      await repo.insertLines(id, rows, tx.connection);
      await audit.record(tx, actor, {
        action: 'INSERT', table: 'opening_balances', recordId: fund.code,
        changes: [{ field: 'file', from: null, to: fileName }, { field: 'accounts', from: null, to: rows.length }, { field: 'total', from: null, to: total }, { field: 'status', from: null, to: 'waiting' }],
      });
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict(`The opening balances of ${fund.name} are already waiting for approval or loaded.`, 'STATUS_CHANGED');
    throw err;
  }
}

async function takeWaiting(tx, fund) {
  const o = await repo.lockLive(fund.id, tx.connection);
  if (!o || o.status !== 'waiting') throw conflict(o ? 'The opening balances are already loaded.' : 'No opening balances are waiting. Load the page again.', 'STATUS_CHANGED');
  return o;
}

async function approve(fund, actor) {
  return ledger.transaction(async (tx) => {
    const o = await takeWaiting(tx, fund);
    if (o.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    const lines = await repo.lines(o.id, {}, tx.connection);
    const made = await documents.createPosted(tx, actor, {
      fundId: fund.id, kind: 'opening', date: periods.firstDay(fund.period), reference: 'Opening balances', narration: 'Balances brought in',
      sourceKey: `opening:${fund.id}`, enteredBy: o.entered_by, enteredAt: o.entered_at,
      lines: lines.map((l) => ({ accountId: l.account_id, debit: l.debit, credit: l.credit, memo: '' })),
    });
    await repo.markLoaded(o.id, actor.userId, made.id, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'opening_balances', recordId: fund.code, changes: [{ field: 'status', from: 'waiting', to: 'loaded' }, { field: 'document', from: null, to: made.number }] });
    return { number: made.number };
  });
}

async function reject(fund, body, actor) {
  const reason = readReason(body && body.reason);
  await ledger.transaction(async (tx) => {
    const o = await takeWaiting(tx, fund);
    await repo.markRejected(o.id, actor.userId, reason, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'opening_balances', recordId: fund.code, changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }] });
  });
}

module.exports = { state, template, check, send, approve, reject };
