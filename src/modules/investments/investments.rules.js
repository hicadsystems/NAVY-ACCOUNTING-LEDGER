'use strict';

/*
 * The rules of the register, and what each thing that happens posts. The owner's answers C14 to C17, and the working
 * choices nobody has been asked about, are all here; docs/reports/WP10.md lists them. No SQL.
 *
 *   C14  every movement posts once a second person approves it
 *   C15  interest, the due date and what came are typed from the bank's paper. simpleInterest() is shown beside them for
 *        comparison and never reaches the ledger
 *   C16  a deposit is taken back, whole or in part, or rolled over, whole or in part, with its interest or without
 *   C17  shares: the company, the units, the cost and the dividends. No price and no market value
 *
 *   the date         the paper's own when it is in the fund's open month; a paper of an earlier month is posted on the first
 *                    day of the open one, and its narration says the date it has. A later month is refused
 *   the bank         an amount above what the bank account holds is not placed
 *   a part rolled    what is not rolled over comes back to the bank with the same document
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');

const KINDS = Object.freeze({ money: 'Money Market', shares: 'Capital Market' });
const EVENTS = Object.freeze({ placing: 'Placed', interest: 'Interest Received', dividend: 'Dividend Received', 'taken-back': 'Taken Back', 'rolled-over': 'Rolled Over' });
const FOR = Object.freeze({ money: ['interest', 'taken-back', 'rolled-over'], shares: ['dividend'] });
const eventName = (kind, of) => (kind === 'placing' && of === 'shares' ? 'Shares Bought' : EVENTS[kind]);
const DUE_DAYS = 30;
const MOST = 99999999999999999n; // kobo, what a DECIMAL(19,2) holds

const DAY = 86400000;
const stamp = (iso) => Date.UTC(Number.parseInt(iso.slice(0, 4), 10), Number.parseInt(iso.slice(5, 7), 10) - 1, Number.parseInt(iso.slice(8, 10), 10));
const daysBetween = (from, to) => Math.round((stamp(to) - stamp(from)) / DAY);
const addDays = (iso, days) => new Date(stamp(iso) + days * DAY).toISOString().slice(0, 10);

/** Simple interest of a 365-day year in kobo, half a kobo upwards. `rate` is text, per cent a year with at most 4 decimals. For comparison only. */
function simpleInterest(kobo, rate, days) {
  const [whole, part = ''] = String(rate).split('.');
  const top = kobo * BigInt(`${whole}${part.padEnd(4, '0')}`) * BigInt(days);
  const under = 10000n * 100n * 365n;
  return (2n * top + under) / (2n * under);
}

/** "12.5000" as "12.5" is written. */
const rateText = (rate) => (rate === null || rate === undefined ? null : String(rate).replace(/(\.\d\d)0+$/, '$1'));

/** Where an investment stands, as its pill says: { key, label }. */
function standing(i, today) {
  if (i.status === 'running' && i.kind === 'shares') return { key: 'held', label: 'Held' };
  if (i.status === 'running') {
    const days = daysBetween(today, i.due_on);
    if (days < 0) return { key: 'past', label: 'Past Due' };
    return days <= DUE_DAYS ? { key: 'soon', label: 'Due Soon' } : { key: 'running', label: 'Running' };
  }
  return { key: i.status, label: { waiting: 'Waiting for Approval', 'taken-back': 'Taken Back', 'rolled-over': 'Rolled Over', rejected: 'Rejected', reversed: 'Reversed' }[i.status] };
}

/** The day a paper of `date` is posted while `open` is the open month, or null when its month has not come. */
function postingDate(date, open) {
  if (date > periods.lastDay(open)) return null;
  return date < periods.firstDay(open) ? periods.firstDay(open) : date;
}

const dmy = (iso) => iso.split('-').reverse().join('/');
const nameOf = (i) => (i.kind === 'shares' ? i.stock_name : i.bank_name);

function narration(i, e, date) {
  const text = {
    placing: () => (i.kind === 'shares' ? `Shares bought: ${nameOf(i)}, ${unitsText(i.units)} units` : `Money market placement, ${daysBetween(i.placed_on, i.due_on)} days, ${nameOf(i)}`),
    interest: () => `Interest received, ${i.voucher}, ${nameOf(i)}`,
    dividend: () => `Dividend received, ${i.voucher}, ${nameOf(i)}`,
    'taken-back': () => `Deposit taken back${money.parse(e.principal) < money.parse(i.principal) ? ' in part' : ''}, ${i.voucher}, ${nameOf(i)}`,
    'rolled-over': () => `Deposit rolled over${money.parse(e.rolled) < money.parse(e.principal) ? ' in part' : ''}, ${i.voucher}, ${nameOf(i)}`,
  }[e.kind]();
  // the date the paper has is never lost: the end of a long name gives way
  const dated = date === e.event_date ? '' : `, dated ${dmy(e.event_date)}`;
  return `${text.slice(0, 200 - dated.length)}${dated}`;
}

/**
 * The lines an event posts, [{ accountId, debit, credit, memo }]; none when no money moved (a deposit rolled over whole,
 * with no interest). `accounts` is the fund's set, and `accountId` the account the investment stands on.
 */
function linesOf(i, e, accounts, accountId) {
  const [principal, rolled, interest] = [e.principal, e.rolled, e.interest].map((v) => money.parse(v));
  const lines = [];
  const debit = (id, kobo, memo) => { if (kobo > 0n) lines.push({ accountId: id, debit: money.toDecimal(kobo), credit: '0.00', memo }); };
  const credit = (id, kobo, memo) => { if (kobo > 0n) lines.push({ accountId: id, debit: '0.00', credit: money.toDecimal(kobo), memo }); };
  const bank = e.bank_account_id;
  const at = i.voucher;
  if (e.kind === 'placing') {
    debit(accountId, principal, at);
    credit(bank, principal, i.cheque_number ? `Cheque ${i.cheque_number}` : at);
  } else if (e.kind === 'interest' || e.kind === 'dividend') {
    debit(bank, interest, e.reference);
    credit(e.kind === 'interest' ? accounts.interest_account_id : accounts.dividend_account_id, interest, at);
  } else {
    const back = money.subtract(principal, rolled);
    debit(bank, e.interest_added ? back : money.add(back, interest), e.reference);
    if (e.interest_added) debit(accountId, interest, `Interest added, ${e.reference}`.slice(0, 200));
    credit(accountId, back, at);
    credit(accounts.interest_account_id, interest, `Interest, ${at}`);
  }
  return lines;
}

/** What the new deposit of a roll over starts with, in kobo. */
const rolledAmount = (e) => money.add(money.parse(e.rolled), e.interest_added ? money.parse(e.interest) : 0n);

/** 5000 units as they are read: '5,000'. */
const unitsText = (n) => String(n ?? '').replace(/\B(?=(\d{3})+$)/g, ',');

module.exports = {
  unitsText, KINDS, EVENTS, FOR, DUE_DAYS, MOST, eventName, daysBetween, addDays, simpleInterest, rateText, standing, postingDate, nameOf, narration, linesOf, rolledAmount, dmy };
