'use strict';

/*
 * Opening balances: once per fund, from a file in the template's layout. Every mistake in the file is listed before
 * anything is saved; a second person approves; it loads completely or not at all, through the posting engine as an
 * entry like any other, dated the first day of the open month.
 *
 * Those worked out from payroll's history wait here in the same way; the office may add to them (opening.history.js).
 *
 * A member's balance is given by the main account and the service number, 2110-NN/1234, however the number is
 * written. The member has to be in the register; an account that is not open yet is opened when the file is sent.
 */
const path = require('path');
const audit = require('../../shared/audit');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { AppError, conflict, forbidden, validationError } = require('../../shared/errors');
const { paging, readReason } = require('../../shared/request');
const { keyOf } = require('../../shared/service-number');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const members = require('../members/members.repo');
const loans = require('../loans/loans.api');
const history = require('./opening.history');
const repo = require('./opening.repo');

const COLUMNS = [
  { key: 'account', header: 'Account Number', width: 24, required: true, text: true, aliases: ['Account', 'Account No', 'Code'], accepts: 'The account as it is in the Chart of Account, each account once. A member’s account is the main account, a hyphen and the service number.' },
  { key: 'debit', header: 'Debit', width: 22, required: true, kind: 'money', must: 'Debit or Credit', accepts: 'The balance when it is a debit (money the fund has or is owed): digits, with at most two decimals. Leave it empty when the balance is a credit.' },
  { key: 'credit', header: 'Credit', width: 22, required: true, kind: 'money', must: 'Debit or Credit', accepts: 'The balance when it is a credit (money the fund owes, its reserves and income). Leave it empty when the balance is a debit.' },
];
const EXAMPLES = [{ account: '1010-0001', debit: '1250000.50', credit: '' }, { account: '2110-NN/1234', debit: '', credit: '1250000.50' }];
const NOTES = [
  ['Totals', 'The debits and the credits of the whole file must be equal. Do not add a total row.'],
  ['Members’ Accounts', 'Each member has a row of their own, for example 2110-NN/1234. The member has to be in Personnel.'],
];
const MAX_ROWS = 60000;
const LOOK_UP = 1000; // members looked for at once
const PAGE = 25;
const OWN_TEXT = 'You entered these balances, so another person must approve them.';
const HAND_TEXT = 'You entered or changed these balances, so another person must approve them.';
const ABOUT_TEXT = 'Your own member account is among these balances, so another person must approve them.';

const blank = (v) => (v === '0.00' ? '' : v);

/** Where the fund stands: { status: 'none' | 'waiting' | 'loaded', ... }. */
async function state(fund, user, query = {}) {
  const o = await repo.live(fund.id);
  if (!o) {
    const r = await repo.lastRejected(fund.id);
    return { status: 'none', rejected: r ? { file: r.file_name, reason: r.reason, by: person(r, 'decided'), at: r.decided_at } : null };
  }
  const p = paging(await repo.countLines(o.id), query.page, PAGE);
  const out = { status: o.status, file: o.file_name, total: o.total, enteredBy: person(o, 'entered'), enteredAt: o.entered_at, own: o.entered_by === user.id, aboutMe: user.memberId ? await repo.touchesMember(o.id, user.memberId) : false, count: p.total, page: p.page, totalPages: p.totalPages, pageSize: PAGE };
  out.lines = (await repo.lines(o.id, { limit: PAGE, offset: p.offset })).map((l) => ({ code: l.code, name: l.name, debit: blank(l.debit), credit: blank(l.credit), ...(l.part === 'office' ? { officeId: l.id } : {}), ...(l.part === 'own' || l.part === 'unnamed' ? { part: l.part } : {}) }));
  if (o.origin === 'payroll') Object.assign(out, { version: o.version, hand: await repo.hadAHand(o.id, user.id), worked: await worked(o) });
  if (o.status === 'loaded') {
    const asAt = periods.previous(o.document_date.slice(0, 7).replace('-', ''));
    Object.assign(out, { documentId: o.document_id, number: o.document_number, approvedBy: person(o, 'approved'), approvedAt: o.decided_at, asAt: `the end of ${periods.label(asAt)}` });
  }
  return out;
}

/** What a batch of payroll's comes to, part by part, for whoever approves it. */
async function worked(o) {
  const parts = new Map((await repo.byPart(o.id)).map((r) => [r.part, r]));
  const of = (part, side) => { const r = parts.get(part); return { count: r ? Number.parseInt(r[`${side}s`], 10) : 0, amount: r ? r[side] : '0.00' }; };
  const own = parts.get('own');
  return {
    contributions: of('member', 'credit'), loans: { ...of('member', 'debit'), loans: await repo.countLoans(o.id) }, unnamed: of('unnamed', 'credit').amount, office: { debit: of('office', 'debit'), credit: of('office', 'credit') },
    own: own ? { amount: own.credit === '0.00' ? own.debit : own.credit, side: own.credit === '0.00' ? 'debit' : 'credit' } : { amount: '0.00', side: 'credit' },
  };
}

async function template(fund) {
  const list = { title: 'Account Number', only: false, values: (await repo.accountsToOffer(fund.id)).map((a) => [a.code, a.name]) };
  const buffer = await excel.buildTemplateWorkbook('Open Balance', COLUMNS.map((c) => (c.key === 'account' ? { ...c, list } : c)), NOTES, { title: 'Open Balance', about: [['Fund', fund.name]], examples: EXAMPLES });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_open-balance_template.xlsx` };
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
  if (sheet.headerErrors.length) return { rows: [], total: '0.00', errors: sheet.headerErrors.map((wrong) => ({ row: '', account: '', wrong })) };
  if (!sheet.rows.length) return { rows: [], total: '0.00', errors: [{ row: '', account: '', wrong: 'The file has no rows.' }] };
  if (sheet.rows.length > MAX_ROWS) return { rows: [], total: '0.00', errors: [{ row: '', account: '', wrong: `The file has more than ${MAX_ROWS} rows.` }] };

  const code = (r) => String(r.data.account || '').trim().toUpperCase();
  const known = new Map((await repo.accountsByCode(fund.id, [...new Set(sheet.rows.map(code).filter(Boolean))])).map((a) => [a.code, a]));
  const member = await memberReader(sheet.rows.map(code).filter((c) => c && !known.has(c)));
  const errors = [];
  const rows = [];
  const seen = new Map();
  let debits = 0n;
  let credits = 0n;
  for (const r of sheet.rows) {
    const account = code(r);
    let a = known.get(account);
    const say = (wrong) => errors.push({ row: String(r.rowNumber), account, wrong });
    if (account && !a) {
      const m = member(fund, account);
      if (m.wrong) say(m.wrong); else a = m;
    }
    if (!account) say('Give the account number.');
    else if (a && !a.of_fund) say(`This account is another fund's, not ${fund.name}'s.`);
    else if (a && !a.active) say('This account is inactive.');
    // a member's number may be written in two ways, so it is the account that is looked for, not its text
    const same = a ? a.code : account;
    if (account && seen.has(same)) say(`This account is also on row ${seen.get(same)}.`);
    else if (account) seen.set(same, r.rowNumber);
    const debit = readAmount(r.data.debit);
    const credit = readAmount(r.data.credit);
    if (debit.wrong) say(debit.wrong);
    if (credit.wrong) say(credit.wrong);
    if (!debit.wrong && !credit.wrong) {
      if (debit.kobo > 0n && credit.kobo > 0n) say('Give a debit or a credit, not both.');
      else if (debit.kobo === 0n && credit.kobo === 0n) say('Give a debit or a credit.');
      debits += debit.kobo;
      credits += credit.kobo;
      if (a) rows.push({ rowNumber: r.rowNumber, accountId: a.id || null, memberId: a.memberId || null, type: a.type || null, code: a.code, name: a.name, debit: money.toDecimal(debit.kobo), credit: money.toDecimal(credit.kobo) });
    }
  }
  if (debits !== credits) errors.push({ row: 'Total', account: '', wrong: `Debits and credits differ by ${money.format(debits > credits ? debits - credits : credits - debits)}.` });
  if (!errors.length && rows.length < 2) errors.push({ row: '', account: '', wrong: 'Give at least two accounts.' });
  return { rows, errors, total: money.toDecimal(debits) };
}

/**
 * Reads the accounts of the file that are not in the chart by their code: a control main account and a service number.
 * Answers reader(fund, text): an account { memberId, type, code, name, of_fund, active } or { wrong }.
 */
async function memberReader(texts) {
  const controls = await repo.controls();
  const split = (text) => ({ main: text.slice(0, 4), key: keyOf(text.slice(4)) });
  const keys = [...new Set(texts.map(split).filter((s) => s.key && controls.some((c) => c.code === s.main)).map((s) => s.key))];
  const found = new Map();
  for (let i = 0; i < keys.length; i += LOOK_UP) {
    for (const m of await members.byKeys(keys.slice(i, i + LOOK_UP))) found.set(m.key, [...(found.get(m.key) || []), m]);
  }
  return (fund, text) => {
    const { main, key } = split(text);
    const of = controls.filter((c) => c.code === main);
    if (!of.length) return { wrong: 'This account is not in the chart.' };
    if (!key) return { wrong: 'Give the member’s service number after the main account, for example 2110-NN/1234.' };
    const own = of.find((c) => c.fund_id === fund.id);
    const who = found.get(key) || [];
    if (own && !who.length) return { wrong: `No member has the service number "${text.slice(4).replace(/^[\s-]+/, '')}".` };
    if (own && who.length > 1) return { wrong: 'More than one member had this service number. Give the number each has now.' };
    const [m] = who;
    return { memberId: own && m.id, type: own && own.type, code: m ? `${main}-${m.service_number}` : text, name: m ? m.full_name : '', of_fund: !!own, active: own ? !!own.active : true };
  };
}

/** Opens the members' accounts that are not there yet, and gives each row its account. */
async function openAccounts(tx, actor, fund, rows) {
  for (const type of ['contribution', 'loan']) {
    const of = rows.filter((r) => r.memberId && r.type === type);
    if (!of.length) continue;
    const ids = await ledger.openMemberAccounts(tx, actor, { fundId: fund.id, memberIds: of.map((r) => r.memberId), type });
    for (const r of of) r.accountId = ids.get(r.memberId);
  }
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
      await openAccounts(tx, actor, fund, rows);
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

async function approve(fund, user, actor, body = {}) {
  return ledger.transaction(async (tx) => {
    const o = await takeWaiting(tx, fund);
    if (o.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    if (await repo.hadAHand(o.id, actor.userId, tx.connection)) throw new AppError(403, 'SAME_PERSON', HAND_TEXT);
    // one of payroll's can change while it is being looked at; a file cannot
    if (o.origin === 'payroll' && body.version !== o.version) throw conflict(history.CHANGED, 'STATUS_CHANGED');
    if (user.memberId && await repo.touchesMember(o.id, user.memberId, tx.connection)) throw forbidden(ABOUT_TEXT, 'OWN_RECORD');
    const lines = await repo.lines(o.id, {}, tx.connection);
    const made = await documents.createPosted(tx, actor, {
      fundId: fund.id, kind: 'opening', date: periods.firstDay(fund.period), reference: 'Opening balances', narration: 'Balances brought in',
      sourceKey: `opening:${fund.id}`, enteredBy: o.entered_by, enteredAt: o.entered_at,
      lines: lines.map((l) => ({ accountId: l.account_id, debit: l.debit, credit: l.credit, memo: '' })),
    });
    await repo.markLoaded(o.id, actor.userId, made.id, tx.connection);
    // what the members owe is on their accounts now, so their loans may stand in the register
    const running = await history.loansOf(o.id, tx.connection);
    if (running.length) await loans.bringInAll(tx, actor, running.map((l) => ({ ...l, enteredBy: o.entered_by })));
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

module.exports = { state, template, check, send, approve, reject, add: history.add, remove: history.remove };
