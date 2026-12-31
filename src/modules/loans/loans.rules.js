'use strict';

/*
 * The money rules of loans, with no SQL. The numbers are the questions they answer (docs/legacy/differences.md, LN1 to LN16).
 *
 *   LN2   interest is charged once on the whole amount, whatever the months: 100,000.00 at 12% is 112,000.00
 *   LN3   the rate is the one in force on the loan's effective date, and is the loan's for its life. It is looked up again when the
 *         loan is approved and when it is paid out, since a review with an earlier date can be approved in between
 *   LN4   the total over the months, to the kobo, half a kobo upwards; the last month takes what is left, so a loan ends at nothing
 *   LN9   what was really deducted is what is posted. A short month is not added to the next and a part payment is not divided into
 *         amount and interest
 *
 * What is due in a month comes from what is owed, never from a count: an instalment, or all of it once no more than the last
 * instalment is left. So a month that was missed is due again after the last one, an instalment a month, until nothing is owed. The
 * old system also went on until every instalment was in.
 *
 *   the date   a date in the fund's open month is the document's; an earlier one is posted on the first day of the open month and
 *              the narration says the date it has; a later month is refused
 *   the first  deduction is of the month after the loan is paid out
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');

const MOST = 99999999999999n; // kobo: far above any loan, and no sum of them outgrows a DECIMAL(19,2)
const MOST_MONTHS = 360;

const STATUSES = Object.freeze({
  waiting: { label: 'Waiting for Approval', tone: 'warning' },
  failed: { label: 'Did Not Pass a Test', tone: 'error' },
  approved: { label: 'Approved, Not Paid', tone: 'info' },
  paying: { label: 'Payment Waiting', tone: 'warning' },
  paid: { label: 'Being Repaid', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'warning' },
  retired: { label: 'Retired', tone: 'warning' },
  repaid: { label: 'Repaid', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'error' },
  reversed: { label: 'Payment Reversed', tone: 'neutral' },
});
/** Where a loan stands, as its pill says it. */
const standing = (l) => (l.status === 'waiting' && !l.passed ? 'failed' : l.status === 'paid' && l.pause ? l.pause : l.status);

/** '12.5000' as the factor '0.125000', which money.multiply takes. */
function factor(rate) {
  const [whole, part = ''] = String(rate).split('.');
  const digits = whole.padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}${part}`;
}
/** "12.5000" as "12.5" is written. */
const rateText = (rate) => (rate === null || rate === undefined ? null : String(rate).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));

/** kobo over a number, half a kobo upwards. */
function over(kobo, parts) {
  const n = BigInt(parts);
  return (2n * kobo + n) / (2n * n);
}

/** What a loan of this amount comes to, in kobo: { interest, total, monthly, last }. */
function terms(amount, rate, months) {
  const interest = money.multiply(amount, factor(rate), 'half-up');
  const total = money.add(amount, interest);
  const monthly = over(total, months);
  return { interest, total, monthly, last: total - monthly * BigInt(months - 1) };
}

/** What a loan of these terms takes in a month in which `owed` is owed. l: { monthly, rest } in kobo, rest: what the last instalment is more. */
const instalment = (l, owed) => (owed <= l.monthly + (l.rest > 0n ? l.rest : 0n) ? owed : l.monthly);
/** The part of a loan's terms the sums need, in kobo. */
function figures(l) {
  const [total, monthly] = [money.parse(l.total), money.parse(l.monthly)];
  return { total, monthly, rest: total - monthly * BigInt(l.months), start: l.brought_owed === null || l.brought_owed === undefined ? total : money.parse(l.brought_owed) };
}

/**
 * The months a loan is paused in, out of what was approved of it, oldest first: [{ from, to }], to null while it lasts.
 * changes: [{ kind: stop|retired|reactivate, from_period }]. A month it starts again in is due.
 */
function pauses(changes) {
  const out = [];
  let from = null;
  for (const c of changes) {
    if (c.kind !== 'reactivate') from = from || c.from_period;
    else if (from) {
      if (c.from_period > from) out.push({ from, to: periods.previous(c.from_period) });
      from = null;
    }
  }
  if (from) out.push({ from, to: null });
  return out;
}
const isPaused = (list, period) => list.some((x) => period >= x.from && (!x.to || period <= x.to));

/** Whether anything is due of a loan in a month. */
const runsIn = (firstPeriod, paused, period) => !!firstPeriod && period >= firstPeriod && !isPaused(paused, period);

/** What is due in a month before which `owed` was owed. */
const dueIn = (l, owed, period) => (owed > 0n && runsIn(l.firstPeriod, l.paused, period) ? instalment(l, owed) : 0n);

/** How many instalments were asked by the end of a month, stopped months left out, never more than the loan has. */
function monthsDue({ firstPeriod, paused, months }, through) {
  let n = 0;
  for (let p = firstPeriod; p && p <= through && n < months; p = periods.next(p)) if (!isPaused(paused, p)) n += 1;
  return n;
}
/** How many whole instalments what was repaid covers; all of them once nothing is owed. l in kobo. */
function monthsPaid({ total, monthly, months, owed }) {
  if (owed <= 0n) return months;
  const n = (total - owed) / monthly;
  return n < 0n ? 0 : n >= BigInt(months) ? months - 1 : Number.parseInt(n.toString(), 10);
}
/** What was to be repaid after so many months. */
const expected = ({ total, monthly, months }, n) => (n >= months ? total : monthly * BigInt(n) < total ? monthly * BigInt(n) : total);

/**
 * The repayment plan: a row a month, [{ n, period, before, principal, interest, deducted, after }] in kobo. Months it is stopped in
 * are passed over; those after a stop with no end have no month yet.
 */
function schedule({ amount, interest, months, firstPeriod = null, paused = [] }) {
  const total = money.add(amount, interest);
  const l = { monthly: over(total, months), rest: 0n };
  l.rest = total - l.monthly * BigInt(months);
  const each = over(amount, months);
  const rows = [];
  let owed = total;
  let ofAmount = amount;
  let period = firstPeriod;
  for (let n = 1; n <= months && owed > 0n; n += 1) {
    while (period && isPaused(paused, period)) period = paused.some((x) => x.from <= period && !x.to) ? null : periods.next(period);
    const deducted = n === months ? owed : instalment(l, owed);
    const after = owed - deducted;
    const principal = after === 0n ? ofAmount : (each < ofAmount ? each : ofAmount) < deducted ? (each < ofAmount ? each : ofAmount) : deducted;
    rows.push({ n, period, before: owed, principal, interest: deducted - principal, deducted, after });
    ofAmount -= principal;
    owed = after;
    if (period) period = periods.next(period);
  }
  return rows;
}

const dmy = (iso) => iso.split('-').reverse().join('/');
const periodOf = (iso) => iso.slice(0, 7).replace('-', '');

/** The day something of `date` is posted while `open` is the open month, or null when its month has not come. */
function postingDate(date, open) {
  if (date > periods.lastDay(open)) return null;
  return date < periods.firstDay(open) ? periods.firstDay(open) : date;
}
/** A narration of at most 200 characters that never loses the date the paper has. */
function narration(text, date, posted) {
  const dated = date === posted ? '' : `, dated ${dmy(date)}`;
  return `${text.slice(0, 200 - dated.length)}${dated}`;
}

/** How many months from one to another. */
const monthsBetween = (a, b) => (Number.parseInt(b.slice(0, 4), 10) - Number.parseInt(a.slice(0, 4), 10)) * 12 + Number.parseInt(b.slice(4), 10) - Number.parseInt(a.slice(4), 10);
/** The latest review not after a date, of approved ones: { id, from_date, rate } or null. */
const rateOn = (rates, date) => rates.filter((r) => r.from_date <= date).sort((a, b) => b.from_date.localeCompare(a.from_date))[0] || null;

/** An application number: the service number without its marks, the loan type and the month. */
const applicationNumber = (serviceNumber, code, date) => `${serviceNumber.replace(/[^A-Za-z0-9]/g, '')}${code}${periodOf(date)}`;

module.exports = {
  MOST, MOST_MONTHS, STATUSES, standing, rateText, over, terms, instalment, figures, pauses, isPaused, runsIn, dueIn, monthsDue, monthsPaid, expected, schedule, dmy, periodOf, postingDate, narration, monthsBetween, rateOn, applicationNumber,
};
