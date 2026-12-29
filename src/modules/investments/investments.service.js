'use strict';

/*
 * What the register shows: the list and its figures, one investment with all that happened to it and what approving would
 * post, what is due soon, and whether the register agrees with the ledger. The changes are in investments.work.js.
 */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { can } = require('../../middleware/access');
const { forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const { ALL_FUNDS, mayWorkInEvery } = require('../reports/reports.rules');
const rules = require('./investments.rules');
const repo = require('./investments.repo');
const setup = require('./investments.setup.repo');

const SCREEN = 'investments.register';
const TABS = ['running', 'due', 'waiting', 'closed', 'all'];
const WAITING_SHOWN = 10;
const DUE_SHOWN = 8;
const count = (n) => Number.parseInt(n, 10);
const dueBy = () => rules.addDays(clock.today(), rules.DUE_DAYS);

// ---- what is asked for ----

/** The fund in view, or every fund in use for a person who may work in all of them. No request names another fund. */
async function scopeOf(fund, query = {}) {
  const all = query.funds === 'all';
  if (query.funds && !all) throw validationError('Choose the fund from the list.', { funds: 'Choose the fund from the list.' });
  const inUse = (await setup.funds()).filter((f) => f.is_active);
  const mayAll = inUse.length > 1 && await mayWorkInEvery(inUse.map((f) => f.id));
  if (all && !mayAll) throw forbidden('All funds together is for a person who may work in every fund.', 'NOT_EVERY_FUND');
  return { all, mayAll, name: all ? ALL_FUNDS : fund.name, code: all ? 'ALL' : fund.code, fundIds: all ? inUse.map((f) => f.id) : [fund.id] };
}

function readDate(raw, field) {
  const read = parseIsoDate(raw);
  if (!read.valid) throw validationError('Write the date as dd/mm/yyyy.', { [field]: 'Write the date as dd/mm/yyyy.' });
  return read.value;
}

/** The filters of the list, which its printout and its Excel file use as they are. */
async function readFilter(fund, query) {
  const scope = await scopeOf(fund, query);
  const f = {
    fundIds: scope.fundIds, tab: TABS.includes(query.tab) ? query.tab : 'running', kind: rules.KINDS[query.kind] ? query.kind : '', stockId: toId(query.stock),
    from: readDate(query.from, 'from'), to: readDate(query.to, 'to'), q: searchText(query.q), dueBy: dueBy(),
  };
  if (f.from && f.to && f.from > f.to) throw validationError('From Date is after To Date.', { from: 'This is after To Date.' });
  return { scope, f };
}

// ---- shapes ----

function shape(i, came = null) {
  const closed = i.closed_on !== null;
  return {
    id: i.id, fundId: i.fund_id, fund: i.fund_name, kind: i.kind, kindName: rules.KINDS[i.kind], name: rules.nameOf(i), voucher: i.voucher, remark: i.remark, units: i.units,
    amount: i.amount, principal: i.principal, date: i.placed_on, due: i.due_on, days: i.due_on ? rules.daysBetween(i.placed_on, i.due_on) : null,
    daysLeft: i.status === 'running' && i.due_on ? rules.daysBetween(clock.today(), i.due_on) : null, rate: rules.rateText(i.rate),
    interest: came && money.parse(came.interest) > 0n ? came.interest : null,
    matured: closed && came ? money.toDecimal(money.add(money.parse(came.returned), money.parse(came.interest))) : null, closedOn: i.closed_on,
    receiving: came ? came.bank || '' : '',
    status: i.status, standing: rules.standing(i, clock.today()),
    waitingFor: i.waiting_kind ? { event: rules.eventName(i.waiting_kind, i.kind), reversal: i.waiting_status === 'posted' } : null,
  };
}

async function rowsOf(f, limit, offset) {
  const rows = await repo.list(f, limit, offset);
  const came = await repo.cameOf(rows.map((r) => r.id));
  return rows.map((r) => shape(r, came.get(r.id)));
}

// ---- the page ----

async function list(fund, query) {
  const { scope, f } = await readFilter(fund, query);
  const t = await repo.totals(f);
  const p = paging(t.n, query.page);
  return { ...p, rows: await rowsOf(f, p.pageSize, p.offset), meta: { fund: scope.name, all: scope.all, amount: t.amount, principal: t.principal } };
}

const waitingShape = (e, user) => {
  const reversal = e.event_status === 'posted';
  return {
    id: e.id, eventId: e.event_id, fundId: e.fund_id, fund: e.fund_name, name: rules.nameOf(e), voucher: e.voucher, reversal,
    event: rules.eventName(e.event_kind, e.kind), amount: money.toDecimal(money.add(money.parse(e.event_principal), money.parse(e.interest))), interest: money.parse(e.interest) > 0n ? e.interest : null,
    by: person(e, reversal ? 'asked_user' : 'entered_user'), at: reversal ? e.reversal_at : e.entered_at, own: (reversal ? e.reversal_by : e.entered_by) === user.id,
  };
};

const waiting = async (fundIds, user, limit = WAITING_SHOWN) => (await repo.waiting(fundIds, limit)).map((e) => waitingShape(e, user));

/** The figures over the list, what waits, whether the accounts are set, and whether the register agrees with the ledger. */
async function overview(fund, query, user) {
  const scope = await scopeOf(fund, query);
  const year = fund.period.slice(0, 4);
  const [t, income, waits, first, agree, set] = await Promise.all([
    repo.standingTotals(scope.fundIds, dueBy()), repo.income(scope.fundIds, `${year}01`, `${year}12`), repo.waitingCount(scope.fundIds), waiting(scope.fundIds, user), check(scope.fundIds), setup.current(fund.id),
  ]);
  return {
    fund: scope.name, all: scope.all, mayAll: scope.mayAll, year,
    deposits: { count: count(t.deposits), amount: t.deposited }, shares: { count: count(t.holdings), amount: t.held }, due: { count: count(t.due), amount: t.due_amount, within: rules.DUE_DAYS },
    income, waitingCount: waits, waiting: first, accountsSet: !!set, check: agree,
  };
}

/** Deposits due within 30 days, and those past due: the first few, and how many there are in all. */
async function dueSoon(fundId) {
  const f = { fundIds: [fundId], tab: 'due', dueBy: dueBy() };
  const t = await repo.totals(f);
  return { total: t.n, amount: t.principal, within: rules.DUE_DAYS, rows: await rowsOf(f, DUE_SHOWN, 0) };
}

// ---- one investment ----

const eventShape = (i, e, user) => ({
  id: e.id, kind: e.kind, name: rules.eventName(e.kind, i.kind), status: e.status, date: e.event_date, reference: e.reference,
  principal: e.principal, rolled: e.rolled, back: money.toDecimal(money.subtract(money.parse(e.principal), money.parse(e.rolled))), interest: e.interest, interestAdded: !!e.interest_added,
  bank: `${e.bank_account_code} ${e.bank_account_name}`, newDue: e.new_due_on, newRate: rules.rateText(e.new_rate), newDays: e.new_due_on ? rules.daysBetween(e.event_date, e.new_due_on) : null,
  newDeposit: e.new_investment_id ? { id: e.new_investment_id, voucher: e.new_voucher, amount: e.new_amount, status: e.new_status } : null,
  document: e.document_id ? { id: e.document_id, number: e.document_number, date: e.document_date, amount: e.document_amount } : null,
  reversalDocument: e.reversal_document_id ? { id: e.reversal_document_id, number: e.reversal_number, date: e.reversal_date } : null,
  enteredBy: person(e, 'entered_user'), enteredAt: e.entered_at, decidedBy: person(e, 'decided_user'), decidedAt: e.decided_at, rejectReason: e.reject_reason,
  reversal: e.reversal_by ? { waiting: e.status === 'posted', by: person(e, 'asked_user'), at: e.reversal_at, reason: e.reversal_reason, approvedBy: person(e, 'reversed_user'), approvedAt: e.reversed_at, own: e.reversal_by === user.id } : null,
  refused: e.reversal_refused ? { by: person(e, 'refused_user'), reason: e.reversal_refused } : null,
  own: e.entered_by === user.id,
});

/** What approving the event posts, in the open month: { month, date, dated, lines, seen, problem }. `seen` comes back with the approval. */
async function willPost(i, e, conn = null) {
  const [open, set] = [await ledger.openPeriod(i.fund_id, conn), await setup.current(i.fund_id, conn)];
  const seen = `${open || 'none'}:${set ? set.id : 0}`;
  if (!open) return { seen, lines: [], problem: 'This fund has no open month, so nothing can be posted in it.' };
  if (!set) return { seen, lines: [], problem: 'The accounts this fund’s investments post to are not set.' };
  const date = rules.postingDate(e.event_date, open);
  if (!date) return { seen, lines: [], problem: `Its date is after ${periods.label(open)}, the open month.` };
  const lines = rules.linesOf(i, e, set, i.account_id || set[i.kind === 'shares' ? 'share_account_id' : 'deposit_account_id']);
  const names = await setup.names([...new Set(lines.map((l) => l.accountId))], conn);
  return { seen, month: periods.label(open), date, late: date !== e.event_date, problem: null, lines: lines.map((l) => ({ code: names.get(l.accountId).code, name: names.get(l.accountId).name, debit: l.debit, credit: l.credit })) };
}

/** Why the last thing posted cannot be reversed here, or null: { event, blocked }. */
function lastOne(i, events, parent) {
  const event = [...events].reverse().find((e) => e.status === 'posted');
  if (event) {
    const stuck = event.kind === 'rolled-over' && event.new_status !== 'running';
    return { event, blocked: stuck ? `Something was posted on ${event.new_voucher} since. Reverse that first, from its own page.` : null };
  }
  if (parent && i.status === 'running') return { event: null, blocked: `This deposit was made by rolling over ${parent.voucher}. It is reversed from there.` };
  return { event: null, blocked: null };
}

async function get(fund, rawId, user) {
  const id = toId(rawId);
  const i = id ? await repo.find(fund.id, id) : null;
  if (!i) throw notFound('That investment is not in this fund.');
  const [events, came, parent] = [await repo.events(id), await repo.cameOf([id]), await repo.parentOf(id)];
  const waits = events.find((e) => e.busy_investment_id);
  const last = lastOne(i, events, parent);
  const free = !waits && i.status === 'running';
  const days = i.due_on ? rules.daysBetween(i.placed_on, i.due_on) : null;
  return {
    ...shape(i, came.get(id)), version: i.version, origin: i.origin, stock: i.stock_code, registrar: i.registrar_name, cheque: i.cheque_number,
    account: i.account_id ? (await setup.names([i.account_id])).get(i.account_id) : null, parent: parent ? { id: parent.id, voucher: parent.voucher } : null,
    compare: i.kind === 'money' ? { amount: i.amount, rate: rules.rateText(i.rate), days, interest: money.toDecimal(rules.simpleInterest(money.parse(i.amount), i.rate, days)) } : null,
    events: events.map((e) => eventShape(i, e, user)),
    posts: waits && waits.status === 'waiting' ? await willPost(i, waits) : null,
    openMonth: fund.period, openLabel: periods.label(fund.period),
    can: {
      enter: free && can(user, SCREEN, 'add') ? rules.FOR[i.kind] : [],
      reverse: !waits && !!last.event && !last.blocked && can(user, SCREEN, 'edit') ? last.event.id : null,
      blocked: !waits ? last.blocked : null,
    },
  };
}

async function ofDocument(fund, rawId) {
  const id = toId(rawId);
  const i = id ? await repo.ofDocument(fund.id, id) : null;
  if (!i) throw notFound('That document is not one of the register’s.');
  return i;
}

// ---- the forms ----

async function start(fund) {
  const accounts = await repo.bankAccounts(fund.id);
  const held = await ledger.balances(fund.id, accounts.map((a) => a.id));
  const set = await setup.current(fund.id);
  return {
    fund: fund.name, month: periods.label(fund.period), first: periods.firstDay(fund.period), last: periods.lastDay(fund.period), accountsSet: !!set,
    bankAccounts: accounts.map((a) => ({ id: a.id, code: a.code, name: a.name, own: !!a.own, balance: held.get(a.id) || '0.00' })), banks: await repo.banks(), stocks: await setup.stockChoices(),
  };
}

/** Simple interest of a 365-day year, to set beside what the bank's paper says. Nothing keeps it. */
function compare(query) {
  let kobo;
  try { kobo = money.parse(query.amount); } catch (_) { kobo = 0n; }
  const [from, to] = [parseIsoDate(query.from), parseIsoDate(query.to)];
  const rate = String(query.rate ?? '').trim();
  if (kobo <= 0n || kobo > rules.MOST || !/^\d{1,2}(\.\d{1,4})?$/.test(rate) || !from.value || !to.value || to.value <= from.value) return { interest: null, days: null };
  const days = rules.daysBetween(from.value, to.value);
  return { interest: money.toDecimal(rules.simpleInterest(kobo, rate, days)), days };
}

// ---- the register against the ledger ----

/** Every difference between the register and the ledger's investment accounts, in words, and what was compared. */
async function check(fundIds) {
  const accounts = await setup.standingByAccount(fundIds);
  const differences = [];
  const compared = [];
  for (const fundId of [...new Set(accounts.map((a) => a.fund_id))]) {
    const own = accounts.filter((a) => a.fund_id === fundId);
    const held = await ledger.balances(fundId, own.map((a) => a.account_id));
    for (const a of own) {
      const books = held.get(a.account_id) || '0.00';
      const difference = money.toDecimal(money.subtract(money.parse(books), money.parse(a.standing)));
      const row = { fund: a.fund_name, code: a.code, name: a.name, register: a.standing, ledger: books, difference };
      compared.push(row);
      if (difference !== '0.00') differences.push({ ...row, says: `${a.fund_name}, ${a.code} ${a.name}: the ledger has ${books} and the register ${a.standing}, a difference of ${difference}.` });
    }
  }
  for (const b of await setup.broken(fundIds)) {
    differences.push({ fund: b.fund_name, voucher: b.voucher, says: count(b.wrong) ? `${b.fund_name}, ${b.voucher}: a document is not as the register has it.` : `${b.fund_name}, ${b.voucher}: ${b.principal} stands, and what happened to it comes to ${b.told}.` });
  }
  return { agrees: differences.length === 0, compared, differences };
}

module.exports = { TABS, scopeOf, readFilter, rowsOf, list, overview, waiting, dueSoon, get, willPost, lastOne, ofDocument, start, compare, check };
