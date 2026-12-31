'use strict';

/*
 * Year-end. A year closes with its December, by the same two people as a month: one sends it, having seen what will be posted, and
 * another approves. Approving posts one document, closes December and opens January together, or does none of it.
 *
 * The document (A5, the old npf_Yearend_Processing) is dated 31 December and takes every income and expense account of the fund to nil,
 * an account at a time, with the difference on the fund's own Surplus Account. Which accounts those are is the class of the main account
 * (ledger.accounts.js). Nothing is written for the others: their balances go on. A year with nothing on those accounts closes with no
 * document. The document is never edited and never reversed on Document Enquiry, and no closed month is opened again (choice A4).
 *
 * What is taken to nil is what stands on the accounts, so a year before this one that was closed as twelve months only, before there was a
 * year-end, goes with it, and the page says how much of it is that.
 */
const crypto = require('crypto');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { conflict, notFound } = require('../../shared/errors');
const { paging } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const documentsRepo = require('../documents/documents.repo');
const months = require('./periods.service');
const repo = require('./periods.repo');

const { classOf, RESULT_CLASSES } = ledger.accountSql;
const yearOf = (period) => period.slice(0, 4);
const sum = (rows, key) => rows.reduce((t, r) => money.add(t, money.parse(r[key])), 0n);
/** What an amount moved to the Surplus Account is called: a surplus above zero. */
const sideOf = (kobo) => (kobo > 0n ? 'Surplus' : kobo < 0n ? 'Deficit' : '');
const size = (kobo) => money.toDecimal(kobo < 0n ? -kobo : kobo);

/**
 * What closing the year posts as the books stand: { lines, moved, earlier, side, account, stamp }. Every line has its account's code and
 * name; moved is the surplus (a deficit below zero) and earlier the part of it from years before this one. The stamp is of exactly these
 * lines: what a person saw is what is posted, or nothing is.
 */
async function plan(fund, year, conn = null, locked = false) {
  const account = await repo.surplusAccount(fund.id, conn, locked);
  const standing = await ledger.resultsAt({ fundId: fund.id, year }, conn);
  // to nil: a balance on one side is posted on the other
  const lines = standing.map((a) => {
    const balance = money.parse(a.balance);
    return { accountId: a.id, class: a.class, code: a.code, name: a.name, active: a.active, debit: balance < 0n ? size(balance) : '0.00', credit: balance > 0n ? size(balance) : '0.00', memo: null };
  });
  const moved = -sum(standing, 'balance');
  const earlier = -sum(standing, 'earlier');
  if (moved !== 0n && account) {
    lines.push({
      accountId: account.id, class: account.main_code[0], code: account.code, name: account.name, active: !!account.active,
      debit: moved < 0n ? size(moved) : '0.00', credit: moved > 0n ? size(moved) : '0.00', memo: `${sideOf(moved)} of ${year}${standing.some((a) => a.earlier !== '0.00') ? ' and of earlier years not closed' : ''}`,
    });
  }
  const stamp = crypto.createHash('sha256').update(JSON.stringify([year, account && account.id, lines.map((l) => [l.accountId, l.debit, l.credit])])).digest('hex').slice(0, 24);
  return { standing, lines, moved, earlier, account, stamp };
}

/** What more than December's own checks a year needs: the accounts can take the posting. Nothing to post needs none of it. */
async function accountChecks(fund, p, conn = null) {
  const shut = p.standing.filter((a) => !a.active);
  const a = p.account;
  const usable = a && a.active && (await documentsRepo.postable(fund.id, [a.id], conn)).length > 0;
  const result = a && RESULT_CLASSES.includes(a.main_code[0]);
  const wrong = p.standing.length > 0 && (!usable || result);
  return [
    { key: 'surplus', title: 'Surplus Account the year can be closed to', count: wrong ? 1 : 0, says: 'The Surplus Account cannot take the surplus', href: 'accounts/funds',
      detail: !a ? 'Set the fund’s Surplus Account on Fund Type.' : `${a.code} ${a.name} ${result ? `is one of the ${classOf(a.main_code).toLowerCase()} accounts, which the close takes to nil` : 'is inactive'}: set another on Fund Type.` },
    { key: 'inactive', title: 'Inactive income and expense accounts with a balance', count: shut.length, href: 'accounts/chart',
      detail: `Nothing can be posted to an inactive account. Make active: ${shut.slice(0, 3).map((x) => `${x.code} ${x.name}`).join(', ')}${shut.length > 3 ? ` and ${shut.length - 3} more` : ''}.` },
  ].map((c) => ({ ...c, blocks: true, says: c.says || `${c.title}: ${c.count}` }));
}

/** What stands before the year's close, December's own checks when it is the open month. */
async function yearChecks(fund, p, conn = null) {
  const accounts = await accountChecks(fund, p, conn);
  if (months.isDecember(fund.period)) return [...(await months.checks(fund.id, fund.period, {}, conn)).list, ...accounts];
  const docs = await repo.unposted(fund.id, null, conn);
  const before = 12 - Number.parseInt(fund.period.slice(4), 10);
  return [
    { key: 'months', title: `Months before December ${yearOf(fund.period)} still to be closed`, count: before, detail: `${periods.label(fund.period)} is the open month.`, href: 'accounts/month-end' },
    { key: 'december', title: `December ${yearOf(fund.period)} is the open month`, count: 1, detail: 'The year closes with December.', href: '' },
    { key: 'documents', title: 'Documents not yet posted', count: Number.parseInt(docs.waiting, 10) + Number.parseInt(docs.unfinished, 10), detail: 'Post or discard them.', href: 'accounts/documents' },
    ...accounts,
  ].map((c) => ({ ...c, blocks: true }));
}

const shownLine = ({ accountId, code, name, debit, credit, memo }) => ({ accountId, code, name, debit: debit === '0.00' ? '' : debit, credit: credit === '0.00' ? '' : credit, memo: memo || '' });

/** The year of the open month: its figures, what closing it posts, what still stands before that, and who has asked for it. */
async function yearEnd(fund, user) {
  const year = yearOf(fund.period);
  const december = `${year}12`;
  const p = await plan(fund, year);
  const checks = await yearChecks(fund, p);
  const figures = await ledger.incomeAndExpenses(fund.id, `${year}01`, fund.period);
  const isDecember = months.isDecember(fund.period);
  return {
    fund: fund.name, year, month: periods.label(fund.period), december: isDecember, next: periods.label(periods.next(december)), ...figures,
    hasPostings: await ledger.hasEntries(fund.id),
    closing: {
      lines: p.lines.map(shownLine), debit: money.toDecimal(sum(p.lines, 'debit')), credit: money.toDecimal(sum(p.lines, 'credit')),
      moved: money.toDecimal(p.moved), side: sideOf(p.moved), earlier: p.standing.some((a) => a.earlier !== '0.00') ? money.toDecimal(p.earlier) : null,
      date: periods.lastDay(december), account: p.account && { code: p.account.code, name: p.account.name }, stamp: p.stamp,
    },
    checks, blocking: checks.filter((c) => c.count > 0).length,
    begun: months.hasBegun(fund.period), ended: periods.lastDay(december) < clock.today(), lastDay: periods.lastDay(december),
    request: isDecember ? await months.requestOf(fund, user) : null,
  };
}

/** Throws unless what will be posted is what the person has just seen. */
function assertSeen(p, body) {
  if (String((body && body.stamp) || '') !== p.stamp) throw conflict('Something was posted since you opened this page, so the figures are not the ones you saw. Look at them again.', 'FIGURES_CHANGED');
}

async function assertAccounts(fund, p, conn) {
  const wrong = (await accountChecks(fund, p, conn)).filter((c) => c.count > 0);
  if (wrong.length) throw conflict(`The year cannot be closed yet. ${wrong[0].says}. ${wrong[0].detail}`, 'YEAR_NOT_READY');
}

/** Sends the year for closing, with December. */
async function send(fund, body, actor) {
  await months.send(fund, actor, {
    year: true,
    check: async (tx, open) => {
      const p = await plan(fund, yearOf(open.period), tx.connection, true);
      await assertAccounts(fund, p, tx.connection);
      assertSeen(p, body);
    },
  });
}

/** Closes the year: the document, December and January, all or nothing: { year, open, documentId, number }. */
async function approve(fund, body, actor) {
  let made = null;
  let year = null;
  const done = await months.approve(fund, actor, {
    year: true,
    finish: async (tx, open, request) => {
      year = yearOf(open.period);
      // the month is locked, so what is read from here on is what is posted
      const p = await plan(fund, year, tx.connection, true);
      await months.assertClosable(fund, open.period, tx.connection);
      await assertAccounts(fund, p, tx.connection);
      assertSeen(p, body);
      made = p.lines.length ? await documents.createPosted(tx, actor, {
        fundId: fund.id, kind: 'closing', date: periods.lastDay(open.period), reference: `YEAR ${year}`, narration: `Income and expenses of ${year} closed to ${p.account.code} ${p.account.name}`.slice(0, 200),
        sourceKey: ledger.yearKey(fund.id, year), enteredBy: request.requested_by, lines: p.lines.map(({ accountId, debit, credit, memo }) => ({ accountId, debit, credit, memo })),
      }) : null;
      return { yearEnd: true, documentId: made && made.id, number: made && made.number };
    },
  });
  return { year, open: done.open, documentId: made && made.id, number: made && made.number };
}

const reject = (fund, body, actor) => months.reject(fund, body, actor, { year: true });

// ---- the years closed ----

const shownYear = (r, moved) => ({
  id: yearOf(r.period), year: yearOf(r.period), documentId: r.document_id, number: r.number, moved: moved ? moved.moved : '0.00', side: sideOf(money.parse(moved ? moved.moved : '0.00')),
  closedBy: person(r, 'requested'), approvedBy: person(r, 'approved'), closedAt: r.closed_at,
});

async function closedYears(fund, query) {
  const p = paging(await repo.countYears(fund.id), query.page);
  const moved = new Map((await ledger.yearsClosed([fund.id])).map((y) => [y.period, y]));
  return { ...p, rows: (await repo.years(fund.id, { limit: p.pageSize, offset: p.offset })).map((r) => shownYear(r, moved.get(r.period))) };
}

/** One closed year: every account it took to nil, as income and as expenses, and where the difference went. */
async function closedYear(fund, rawYear) {
  const [r] = /^\d{4}$/.test(String(rawYear)) ? await repo.years(fund.id, { period: `${rawYear}12` }) : [];
  if (!r) throw notFound(`${fund.name} has no such closed year.`);
  const moved = (await ledger.yearsClosed([fund.id])).find((y) => y.period === r.period);
  const lines = r.document_id ? await documentsRepo.lines(r.document_id) : [];
  const of = (digit) => lines.filter((l) => l.code[0] === digit);
  // what was debited to close it was its income, and what was credited its expenses
  const accounts = (digit, sign) => of(digit).map((l) => ({ code: l.code, name: l.name, amount: money.toDecimal(sign * money.subtract(money.parse(l.debit), money.parse(l.credit))) }));
  const income = accounts('4', 1n);
  const expenses = accounts('5', -1n);
  return {
    ...shownYear(r, moved), fund: fund.name, income, expenses, incomeTotal: money.toDecimal(sum(income, 'amount')), expensesTotal: money.toDecimal(sum(expenses, 'amount')),
    lines: lines.map((l) => shownLine({ ...l, accountId: l.account_id })), total: r.total_debit || '0.00', narration: r.narration, date: periods.lastDay(r.period), month: periods.label(r.period),
    account: lines.filter((l) => !RESULT_CLASSES.includes(l.code[0])).map((l) => ({ code: l.code, name: l.name, memo: l.memo }))[0] || null,
  };
}

module.exports = { yearEnd, send, approve, reject, closedYears, closedYear };
