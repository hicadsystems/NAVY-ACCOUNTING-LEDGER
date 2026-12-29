'use strict';

/*
 * What people do with an investment.
 *
 *   placing            waiting -> running                      rejected stays rejected, and is entered again
 *   interest, dividend the investment runs on
 *   taken back         whole: closed; in part: the rest runs on
 *   rolled over        closed, and a new deposit runs in its place
 *
 * One person enters, another approves, and approving posts. One thing waits at a time for an investment. A mistake is
 * reversed whole by the opposite entry, the last one first; that too is asked for by one person and approved by another.
 *
 * Order of the locks: the investment (a rolled one, then the deposit it made), the fund's accounts, then the ledger's own.
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, notFound } = require('../../shared/errors');
const { toId, readFields, readReason, throwIf } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const rules = require('./investments.rules');
const repo = require('./investments.repo');
const setup = require('./investments.setup.repo');
const { NOT_SET } = require('./investments.setup');
const { willPost, lastOne } = require('./investments.service');

const USED = 'That voucher number is already in the register.';
const CHANGED = 'Someone else changed this investment after you opened it. Load the page again.';
const record = (tx, actor, voucher, action, changes) => audit.record(tx, actor, { action, table: 'investments', recordId: voucher, changes });
const set = (field, to, from = null) => ({ field, from, to });

// ---- reading what is typed ----

function readAmount(body, key, label, errors, { least = 1n } = {}) {
  const raw = String((body && body[key]) ?? '').trim();
  if (!raw && least === 0n) return 0n;
  let kobo = null;
  try { kobo = money.parse(raw); } catch (_) { kobo = null; }
  if (kobo === null || kobo < least || kobo > rules.MOST) { errors[key] = `Give ${label}, ${least ? 'above zero, ' : ''}with at most two decimals.`; return null; }
  return kobo;
}
function readDate(body, key, label, errors) {
  const read = parseIsoDate(body && body[key]);
  if (!read.valid || !read.value) { errors[key] = `Give ${label} as dd/mm/yyyy.`; return null; }
  return read.value;
}
function readRate(body, key, errors) {
  const rate = String((body && body[key]) ?? '').trim();
  if (!/^\d{1,2}(\.\d{1,4})?$/.test(rate) || /^0+(\.0+)?$/.test(rate)) { errors[key] = 'Give the rate a year as a number, for example 12.25.'; return null; }
  return rate;
}
async function readBankAccount(fund, body, errors, conn = null) {
  const accounts = await repo.bankAccounts(fund.id, conn);
  const found = accounts.find((a) => a.id === toId(body && body.bankAccountId));
  if (!found) errors.bankAccountId = 'Choose one of the fund’s bank accounts.';
  return found || null;
}
/** The paper's month has come: a later one cannot be posted yet. */
function assertCome(date, fund, errors, key) {
  if (date && !rules.postingDate(date, fund.period)) errors[key] = `This is after ${periods.label(fund.period)}, the fund’s open month.`;
}

const isBlank = (v) => v === undefined || v === null || v === '';
const tooMuch = (bank, held) => `${bank.name} holds ${money.format(held)}, so this cannot be paid from it.`;

/** A voucher two people used at once, or a second thing entered on one investment: the database keeps each once. */
async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_investments_voucher/.test(err.sqlMessage || err.message)) throw conflict(USED, 'VOUCHER_USED', { voucher: USED });
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_investment_events_busy/.test(err.sqlMessage || err.message)) throw conflict(CHANGED, 'STATUS_CHANGED');
    throw err;
  }
}

// ---- the first person: placing ----

async function place(fund, body, actor) {
  const kind = body && body.kind;
  const { values, errors } = readFields(body, { voucher: ['The voucher', 50, true], remark: ['Remarks', 200, false], cheque: ['The cheque number', 30, false] });
  if (!rules.KINDS[kind]) errors.kind = 'Choose Money Market or Capital Market.';
  const date = readDate(body, 'date', 'the date', errors);
  assertCome(date, fund, errors, 'date');
  const amount = readAmount(body, 'amount', 'the amount', errors);
  const bankAccount = await readBankAccount(fund, body, errors);
  const row = { fund_id: fund.id, kind, voucher: values.voucher, remark: values.remark, cheque_number: values.cheque, placed_on: date, created_by: actor.userId };
  let name = '';
  if (kind === 'money') {
    const bank = toId(body.bankId) ? await repo.bank(toId(body.bankId)) : null;
    if (!bank) errors.bankId = 'Choose the deposit bank.';
    row.due_on = readDate(body, 'due', 'the due date', errors);
    if (date && row.due_on && row.due_on <= date) errors.due = 'The due date is after the date.';
    row.rate = readRate(body, 'rate', errors);
    if (bank) { row.bank_id = bank.id; name = bank.name; }
  } else if (kind === 'shares') {
    const stock = toId(body.stockId) ? await setup.stock(toId(body.stockId)) : null;
    if (!stock || !stock.is_active) errors.stockId = 'Choose the company.';
    else { row.stock_id = stock.id; name = stock.name; }
    if (body.registrarId) {
      const registrar = toId(body.registrarId) ? await repo.bank(toId(body.registrarId)) : null;
      if (registrar) row.registrar_id = registrar.id;
      else errors.registrarId = 'Choose the registrar from the list.';
    }
    const typed = String(body.units ?? '').trim();
    row.units = toId(/^\d{1,3}(,\d{3})+$/.test(typed) ? typed.replace(/,/g, '') : typed);
    if (!row.units) errors.units = 'Give the units as a whole number.';
  }
  if (values.voucher && !errors.voucher && await repo.voucherTaken(values.voucher)) errors.voucher = USED;
  if (bankAccount && amount) {
    const held = money.parse(await ledger.balance({ fundId: fund.id, accountId: bankAccount.id }));
    if (amount > held) errors.amount = tooMuch(bankAccount, held);
  }
  throwIf(errors);
  if (!await setup.current(fund.id)) throw conflict(NOT_SET, 'ACCOUNTS_NOT_SET');
  return once(() => ledger.transaction(async (tx) => {
    const id = await repo.insert({ ...row, amount: money.toDecimal(amount) }, tx.connection);
    await repo.insertEvent({ investment_id: id, kind: 'placing', event_date: date, reference: values.voucher, principal: money.toDecimal(amount), bank_account_id: bankAccount.id, entered_by: actor.userId }, tx.connection);
    await record(tx, actor, values.voucher, 'INSERT', [
      set('type', rules.KINDS[kind]), set(kind === 'money' ? 'bank' : 'company', name), set('date', date), set('amount', money.toDecimal(amount)),
      ...(kind === 'money' ? [set('due date', row.due_on), set('rate', row.rate)] : [set('units', row.units)]), set('paid from', bankAccount.name), set('status', 'waiting'),
    ]);
    return { id };
  }));
}

// ---- the first person: what came ----

/**
 * The investment, held, as the person last saw it: { i, events, made, accounts }. Every lock is taken before anything is
 * read without one, so what is read is what stands now: `made`, the deposit a rolled one became, and, with
 * `withAccounts`, the fund's accounts, which lets the approvals of a fund through one at a time.
 */
async function hold(tx, fund, rawId, body, { withAccounts = false } = {}) {
  const id = toId(rawId);
  const held = id ? await repo.lock(fund.id, id, tx.connection) : null;
  if (!held) throw notFound('That investment is not in this fund.');
  if (toId(body && body.version) !== held.version) throw conflict(CHANGED, 'STATUS_CHANGED');
  const made = held.status === 'rolled-over' ? await repo.lockMade(id, tx.connection) : null;
  const accounts = withAccounts ? await setup.lockCurrent(fund.id, tx.connection) : null;
  return { i: await repo.find(fund.id, id, tx.connection), events: await repo.events(id, tx.connection), made, accounts };
}

function assertFree(i, events) {
  if (events.some((e) => e.busy_investment_id)) throw conflict('Something on this investment already waits for approval. Approve or reject it first.', 'ALREADY_WAITING');
  if (i.status !== 'running') throw conflict(`This investment is ${rules.standing(i, i.placed_on).label.toLowerCase()}, so nothing more can be entered on it.`, 'STATUS_CHANGED');
}

/** What is typed of an event, checked against the investment: the row to insert. */
async function readEvent(fund, i, body, conn) {
  const kind = body && body.kind;
  const { values, errors } = readFields(body, { reference: ['The advice or reference', 50, true] });
  if (!rules.FOR[i.kind].includes(kind)) errors.kind = 'Choose what happened.';
  throwIf(errors.kind ? { kind: errors.kind } : {});
  const e = { kind, event_date: readDate(body, 'date', 'the date', errors), reference: values.reference };
  if (e.event_date && e.event_date < i.placed_on) errors.date = `This is before it was placed, on ${rules.dmy(i.placed_on)}.`;
  assertCome(e.event_date, fund, errors, 'date');
  const only = kind === 'interest' || kind === 'dividend';
  const interest = readAmount(body, 'interest', kind === 'dividend' ? 'the dividend' : 'the interest', errors, { least: only ? 1n : 0n });
  const standing = money.parse(i.principal);
  if (kind === 'taken-back') {
    const back = isBlank(body.amount) ? standing : readAmount(body, 'amount', 'what was taken back', errors);
    if (back > standing) errors.amount = `Only ${money.format(standing)} stands.`;
    e.principal = back;
  }
  if (kind === 'rolled-over') {
    const rolled = isBlank(body.amount) ? standing : readAmount(body, 'amount', 'what is rolled over', errors);
    if (rolled > standing) errors.amount = `Only ${money.format(standing)} stands.`;
    e.principal = standing;
    e.rolled = rolled;
    e.interest_added = interest > 0n && body.interestAdded === true ? 1 : 0;
    e.new_due_on = readDate(body, 'newDue', 'the new due date', errors);
    if (e.event_date && e.new_due_on && e.new_due_on <= e.event_date) errors.newDue = 'The new due date is after the date.';
    e.new_rate = readRate(body, 'newRate', errors);
    if (!errors.reference && await repo.voucherTaken(values.reference, conn)) errors.reference = 'This becomes the new deposit’s voucher, and it is already in the register.';
  }
  const bankAccount = await readBankAccount(fund, body, errors, conn);
  throwIf(errors);
  return {
    row: { ...e, investment_id: i.id, bank_account_id: bankAccount.id, interest: money.toDecimal(interest), principal: money.toDecimal(e.principal || 0n), rolled: money.toDecimal(e.rolled || 0n) },
    bankAccount,
  };
}

async function enter(fund, rawId, body, actor) {
  return once(() => ledger.transaction(async (tx) => {
    const { i, events } = await hold(tx, fund, rawId, body);
    assertFree(i, events);
    const { row, bankAccount } = await readEvent(fund, i, body, tx.connection);
    await repo.insertEvent({ ...row, entered_by: actor.userId }, tx.connection);
    await repo.update(i.id, {}, tx.connection);
    await record(tx, actor, i.voucher, 'UPDATE', [
      set(rules.EVENTS[row.kind].toLowerCase(), 'waiting'), set('date', row.event_date), set('reference', row.reference), ...(row.principal !== '0.00' ? [set('amount', row.kind === 'rolled-over' ? row.rolled : row.principal)] : []),
      set('interest', row.interest), set('bank account', bankAccount.name), ...(row.kind === 'rolled-over' ? [set('interest added', row.interest_added ? 'yes' : 'no'), set('new due date', row.new_due_on), set('new rate', row.new_rate)] : []),
    ]);
    return { id: i.id };
  }));
}

// ---- the second person ----

function waitingEvent(events, actor) {
  const e = events.find((x) => x.status === 'waiting');
  if (!e) throw conflict('Nothing on this investment waits for approval. Load the page again.', 'STATUS_CHANGED');
  if (e.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', 'You entered this, so another person must approve it.');
  return e;
}

/** The document of an event, or null when no money moved. */
async function post(tx, actor, i, e, accounts, accountId, open) {
  const lines = rules.linesOf(i, e, accounts, accountId);
  if (!lines.length) return null;
  const date = rules.postingDate(e.event_date, open);
  return documents.createPosted(tx, actor, {
    fundId: i.fund_id, kind: 'investment', date, reference: e.reference, narration: rules.narration(i, e, date), sourceKey: `investment:${i.id}:${e.id}`,
    enteredBy: e.entered_by, enteredAt: e.entered_at, lines,
  });
}

/** body: { version, seen }. `seen` is the open month and the accounts the page showed; others now, and the person looks again first. */
async function approve(fund, rawId, body, actor) {
  return once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { i, events, accounts } = await hold(tx, fund, rawId, body, { withAccounts: true });
    const e = waitingEvent(events, actor);
    const shown = await willPost(i, e, conn);
    if (!accounts) throw conflict(NOT_SET, 'ACCOUNTS_NOT_SET');
    if (shown.problem) throw conflict(shown.problem, 'PERIOD_NOT_OPEN');
    if (shown.seen !== String((body && body.seen) ?? '')) throw conflict('The open month or the accounts changed after you opened this. Load the page again and look at what it posts first.', 'WHAT_IS_POSTED_CHANGED');
    const open = shown.seen.split(':')[0];
    await ledger.holdOpenPeriod(tx, fund.id, open);

    const accountId = i.account_id || (i.kind === 'shares' ? accounts.share_account_id : accounts.deposit_account_id);
    if (e.kind === 'placing') {
      const held = money.parse(await ledger.balance({ fundId: fund.id, accountId: e.bank_account_id }, conn));
      if (money.parse(e.principal) > held) throw conflict(tooMuch({ name: e.bank_account_name }, held), 'NOT_ENOUGH_IN_BANK');
    }
    const made = await post(tx, actor, i, e, accounts, accountId, open);
    const done = { status: 'posted', decided_by: actor.userId, decided_at: repo.NOW, document_id: made ? made.id : null, busy_investment_id: null };
    const changes = [set(rules.EVENTS[e.kind].toLowerCase(), 'posted', 'waiting'), ...(made ? [set('document', made.number)] : [])];
    if (e.kind === 'placing') {
      await repo.update(i.id, { status: 'running', principal: i.amount, account_id: accountId }, conn);
    } else if (e.kind === 'taken-back') {
      const rest = money.subtract(money.parse(i.principal), money.parse(e.principal));
      await repo.update(i.id, rest > 0n ? { principal: money.toDecimal(rest) } : { principal: '0.00', status: 'taken-back', closed_on: e.event_date }, conn);
      changes.push(set('standing', money.toDecimal(rest), i.principal));
    } else if (e.kind === 'rolled-over') {
      const amount = money.toDecimal(rules.rolledAmount(e));
      done.new_investment_id = await repo.insert({
        fund_id: fund.id, kind: 'money', origin: 'rolled', voucher: e.reference, bank_id: i.bank_id, remark: `Rolled over from ${i.voucher}`, placed_on: e.event_date, due_on: e.new_due_on, rate: e.new_rate,
        amount, principal: amount, account_id: accountId, status: 'running', created_by: e.entered_by,
      }, conn);
      await repo.update(i.id, { principal: '0.00', status: 'rolled-over', closed_on: e.event_date }, conn);
      changes.push(set('new deposit', `${e.reference}, ${amount}`));
      await record(tx, actor, e.reference, 'INSERT', [set('rolled over from', i.voucher), set('amount', amount), set('due date', e.new_due_on), set('rate', e.new_rate)]);
    } else {
      await repo.update(i.id, {}, conn);
    }
    await repo.updateEvent(e.id, done, conn);
    await record(tx, actor, i.voucher, 'UPDATE', changes);
    return { id: i.id, number: made ? made.number : null, newId: done.new_investment_id || null };
  }));
}

async function reject(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const { i, events } = await hold(tx, fund, rawId, body);
    const e = waitingEvent(events, actor);
    await repo.updateEvent(e.id, { status: 'rejected', decided_by: actor.userId, decided_at: repo.NOW, reject_reason: reason, busy_investment_id: null }, tx.connection);
    await repo.update(i.id, e.kind === 'placing' ? { status: 'rejected', live_voucher: null } : {}, tx.connection);
    await record(tx, actor, i.voucher, 'UPDATE', [set(rules.EVENTS[e.kind].toLowerCase(), 'rejected', 'waiting'), set('reason', reason)]);
    return { id: i.id };
  });
}

// ---- reversing the last thing posted ----

/** Nothing may have happened to the deposit a roll over made. */
async function assertUntouched(made, conn) {
  const own = await repo.events(made.id, conn);
  if (made.status !== 'running' || own.some((x) => ['waiting', 'posted'].includes(x.status))) throw conflict(`Something was entered on ${made.voucher}, the deposit this made. Reverse or reject that first, from its own page.`, 'NOT_THE_LAST');
}

async function askReversal(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason, 'the reason for the reversal');
  return ledger.transaction(async (tx) => {
    const { i, events, made } = await hold(tx, fund, rawId, body);
    if (events.some((e) => e.busy_investment_id)) throw conflict('Something on this investment already waits for approval. Approve or reject it first.', 'ALREADY_WAITING');
    const last = lastOne(i, events, await repo.parentOf(i.id, tx.connection));
    if (last.blocked) throw conflict(last.blocked, 'NOT_THE_LAST');
    if (!last.event) throw conflict('Nothing is posted for this investment here, so there is nothing to reverse.', 'NOTHING_TO_REVERSE');
    if (toId(body.eventId) !== last.event.id) throw conflict('What happened last is reversed first. Load the page again.', 'NOT_THE_LAST');
    if (made) await assertUntouched(made, tx.connection);
    await repo.updateEvent(last.event.id, { reversal_by: actor.userId, reversal_at: repo.NOW, reversal_reason: reason, reversal_refused_by: null, reversal_refused: null, busy_investment_id: i.id }, tx.connection);
    await repo.update(i.id, {}, tx.connection);
    await record(tx, actor, i.voucher, 'UPDATE', [set(`reversal of ${rules.EVENTS[last.event.kind].toLowerCase()}`, 'waiting'), set('reason', reason)]);
    return { id: i.id };
  });
}

function waitingReversal(events, actor) {
  const e = events.find((x) => x.status === 'posted' && x.reversal_by);
  if (!e) throw conflict('No reversal waits on this investment. Load the page again.', 'STATUS_CHANGED');
  if (e.reversal_by === actor.userId) throw new AppError(403, 'SAME_PERSON', 'You asked for this reversal, so another person must approve it.');
  return e;
}

/** body: { version, open }. The opposite entry goes in today, or the nearest day of the open month, and never before what it reverses. */
async function approveReversal(fund, rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const { i, events, made } = await hold(tx, fund, rawId, body);
    const e = waitingReversal(events, actor);
    if (made) await assertUntouched(made, conn);
    let reversal = null;
    if (e.document_id) {
      const day = await documents.dayInOpenMonth(fund.id, conn);
      if (String((body && body.open) ?? '') !== day.slice(0, 7).replace('-', '')) throw conflict('The open month changed after you opened this. Load the page again.', 'WHAT_IS_POSTED_CHANGED');
      reversal = await documents.createReversal(tx, actor, { fundId: fund.id, documentId: e.document_id, date: day < e.document_date ? e.document_date : day, reason: e.reversal_reason, enteredBy: e.reversal_by, enteredAt: e.reversal_at });
    }
    await repo.updateEvent(e.id, { status: 'reversed', reversed_by: actor.userId, reversed_at: repo.NOW, reversal_document_id: reversal ? reversal.id : null, busy_investment_id: null }, conn);
    const changes = [set(rules.EVENTS[e.kind].toLowerCase(), 'reversed', 'posted'), ...(reversal ? [set('document', reversal.number)] : [])];
    if (e.kind === 'placing') {
      await repo.update(i.id, { status: 'reversed', principal: '0.00', live_voucher: null }, conn);
    } else if (e.kind === 'taken-back' || e.kind === 'rolled-over') {
      const back = money.toDecimal(money.add(money.parse(i.principal), money.parse(e.principal)));
      await repo.update(i.id, { status: 'running', principal: back, closed_on: null }, conn);
      changes.push(set('standing', back, i.principal));
    } else {
      await repo.update(i.id, {}, conn);
    }
    if (made) {
      await repo.update(made.id, { status: 'reversed', principal: '0.00', live_voucher: null }, conn);
      await record(tx, actor, made.voucher, 'UPDATE', [set('status', 'reversed', 'running'), set('with the roll over of', i.voucher)]);
    }
    await record(tx, actor, i.voucher, 'UPDATE', changes);
    return { id: i.id, number: reversal ? reversal.number : null };
  });
}

async function rejectReversal(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const { i, events } = await hold(tx, fund, rawId, body);
    const e = waitingReversal(events, actor);
    await repo.updateEvent(e.id, { reversal_by: null, reversal_at: null, reversal_reason: null, reversal_refused_by: actor.userId, reversal_refused: reason, busy_investment_id: null }, tx.connection);
    await repo.update(i.id, {}, tx.connection);
    await record(tx, actor, i.voucher, 'UPDATE', [set(`reversal of ${rules.EVENTS[e.kind].toLowerCase()}`, 'rejected', 'waiting'), set('reason', reason)]);
    return { id: i.id };
  });
}

// ---- those that were there before the register ----

/**
 * An investment already in the opening balances: in the register and running, with nothing posted, in the caller's
 * transaction: { id }. It is for the load of the old books (and the demo's), and no screen has it. The ledger's account must already hold
 * it; the check says when it does not.
 *   { fundId, kind, voucher, bankId | stockId, registrarId, units, remark, cheque, date, due, rate, amount }
 */
async function bringIn(tx, actor, v) {
  const accounts = await setup.lockCurrent(v.fundId, tx.connection);
  if (!accounts) throw conflict(NOT_SET, 'ACCOUNTS_NOT_SET');
  const id = await repo.insert({
    fund_id: v.fundId, kind: v.kind, origin: 'brought', voucher: v.voucher, bank_id: v.bankId, stock_id: v.stockId, registrar_id: v.registrarId, units: v.units, remark: v.remark, cheque_number: v.cheque,
    placed_on: v.date, due_on: v.due, rate: v.rate, amount: v.amount, principal: v.amount, account_id: v.kind === 'shares' ? accounts.share_account_id : accounts.deposit_account_id, status: 'running', created_by: actor.userId,
  }, tx.connection);
  await record(tx, actor, v.voucher, 'INSERT', [set('brought in', 'with the opening balances'), set('amount', v.amount)]);
  return { id };
}

module.exports = { place, enter, approve, reject, askReversal, approveReversal, rejectReversal, bringIn };
