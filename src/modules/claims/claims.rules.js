'use strict';

/*
 * The money rules of claims and NAVIP, with no SQL. The numbers are the questions they answer (docs/legacy/differences.md 3.5 and
 * 4, docs/decisions/Answers.md, docs/PLAN.md section 10).
 *
 *   C1    a claim type says which calculation it uses, chosen from CALCULATIONS: never a name or a code written here
 *   NAVIP (npf_calculate_navip, with its faults taken out) for each rank held, the months in it times the monthly amount in force,
 *         split at every change of the amount. A month is counted as the old procedure counts it, by calendar months between the two
 *         dates (SQL Server's DATEDIFF(MONTH)): 01/03/2021 to 01/01/2023 is 22. A rank ends on the day the next one was given, the last
 *         on the member's date left; with no date left nothing is worked out
 *   the amounts  Pay Per-Rank of the type's fund. In a year the fund is collected once a year the amount is the year's, and a month is
 *         a twelfth of it (owner, 31/12/2026); in any other year it is the month's. WORKING CHOICE: a piece held at a yearly amount is
 *         months x the year's amount / 12, half a kobo upwards, piece by piece. It is exact whenever the year's amount is a whole
 *         number of kobo times 12
 *   no amount  months in which no amount was in force, or the rank has none, count at nothing, as the old procedure counts them,
 *         and the working says so
 *   12%   the addition in force in the claim's month, on the sum, once: half a kobo upwards (the overall administrator, 01/01/2027,
 *         a working choice as loan interest, LN4). Nothing else is added: not the old claim screen's 10% (section 10, 01/01/2027)
 *   N1    a Dependant Fund claim is the amount for one dependant of the member's rank, in force in the claim's month (C13). No
 *         addition, no loan taken off
 *   Discharge  every contribution balance of the member, less their own loans still owed at their ledger balance (C5). The 10% the
 *         old screen shows (C3) is shown and never paid: half a kobo upwards, for the showing only
 *   C7    loans above the claim: it is not approved, nor paid
 *   N3, M7  a claim on the death of the member is paid to the approved beneficiaries by their shares, each rounded down, the kobo
 *         left to the first named; not until the shares make exactly 100%
 *   section 10  NAVIP and Dependant Fund are charged to the member's contribution account in the claim's fund until it is at nil,
 *         and what is paid above it to the fund's Claims Paid to Members; a larger balance stays on the account. A Discharge takes
 *         each balance whole
 *   N2    a loan of another fund is paid by the claim's fund to that fund's bank (loans.api.js settle does that fund's side)
 *   WORKING CHOICE, where a Discharge is paid from several funds: the funds in the order of their ids; a loan is taken from its own
 *         fund's balance first, then from the others in that order; whoever is paid is paid from what is left, in the same order
 */
const crypto = require('crypto');
const money = require('../../shared/money');
const periods = require('../../shared/period');

const CALCULATIONS = Object.freeze({ navip: 'NAVIP', dependant: 'Dependant Fund', discharge: 'Discharge' });
// what each calculation takes off, and whether it is one claim a member or one for each dependant (C8)
const DEDUCTS = Object.freeze({ navip: true, dependant: false, discharge: true });
const REASONS = Object.freeze(['Leaving the service', 'Retirement', 'Death of the member', 'Death of a dependant']);
const DEATH = 'Death of the member';
const STATUSES = Object.freeze({
  waiting: { label: 'Waiting for Approval', tone: 'warning' },
  approved: { label: 'Approved, Not Paid', tone: 'info' },
  paying: { label: 'Payment Waiting', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  reversed: { label: 'Payment Reversed', tone: 'neutral' },
});
const STANDING = ['waiting', 'approved', 'paying', 'paid'];
const WHOLE = 10000n; // 100.00 per cent, as hundredths

// ---- months ----

const parts = (iso) => ({ year: Number.parseInt(iso.slice(0, 4), 10), month: Number.parseInt(iso.slice(5, 7), 10) });
/** Calendar months from one date to another, the days not counted: DATEDIFF(MONTH, a, b) of the old procedure. */
function monthsBetween(a, b) {
  const [x, y] = [parts(a), parts(b)];
  return (y.year - x.year) * 12 + (y.month - x.month);
}
const periodOf = (iso) => `${iso.slice(0, 4)}${iso.slice(5, 7)}`;
const dayOne = (period) => `${period.slice(0, 4)}-${period.slice(4)}-01`;

// ---- rates ----

/** '12.0000' per cent to the factor multiply takes, '0.120000'. */
function factorOf(percent) {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(percent).trim());
  if (!m) throw new Error(`"${percent}" is not a percentage.`);
  const digits = `${m[1]}${m[2] || ''}`.replace(/^0+(?=\d)/, '');
  const decimals = (m[2] || '').length + 2;
  const padded = digits.padStart(decimals + 1, '0');
  return `${padded.slice(0, padded.length - decimals)}.${padded.slice(padded.length - decimals)}`;
}

/** n / d for n of zero or more, half a kobo upwards (the WORKING CHOICE above). */
const overHalfUp = (n, d) => (n * 2n + d) / (d * 2n);

/** The set in force in a month: the latest that starts in it or before. */
const inForce = (sets, period) => sets.filter((s) => periods.compare(s.from, period) <= 0).sort((a, b) => periods.compare(b.from, a.from))[0] || null;

// ---- NAVIP ----

/**
 * The schedule of a member: [{ rankId, rank, from, to, months, set, each, yearly, value, none }], the sum, and `problem` when it cannot
 * be worked out.
 *   held     [{ rankId, rank, from }] the ranks given, in the order of the Rank table, each with the day it was given
 *   left     the member's date left, or null
 *   sets     [{ from: 'YYYYMM', amounts: Map(rank id -> kobo) }] the approved amounts of the fund, in any order
 *   yearlyIn (period) -> true when the fund was collected once a year in that month's year
 */
function navipSchedule({ held, left, sets, yearlyIn }) {
  if (!held.length) return { rows: [], sum: 0n, problem: 'No rank has a date yet.' };
  if (!left) return { rows: [], sum: 0n, problem: 'The member has no date left in payroll, so the schedule is not worked out. It ends on the day the member left.' };
  if (left < held[held.length - 1].from) return { rows: [], sum: 0n, problem: 'The member’s date left is before the date of the last rank.' };
  const rows = [];
  const starts = [...new Set(sets.map((s) => s.from))];
  held.forEach((h, i) => {
    const end = i + 1 < held.length ? held[i + 1].from : left;
    // every month in which the amount may change: a new set, or a new year whose collection may differ
    const cuts = new Set();
    for (const p of starts) cuts.add(dayOne(p));
    for (let y = parts(h.from).year + 1; y <= parts(end).year; y += 1) cuts.add(`${y}-01-01`);
    const inside = [...cuts].filter((d) => monthsBetween(h.from, d) > 0 && monthsBetween(d, end) > 0).sort();
    const bounds = [h.from, ...inside, end];
    const pieces = [];
    for (let k = 0; k + 1 < bounds.length; k += 1) {
      const [a, b] = [bounds[k], bounds[k + 1]];
      const set = inForce(sets, periodOf(a));
      const piece = { a, b, set, amount: set ? set.amounts.get(h.rankId) || 0n : 0n, yearly: !!yearlyIn(periodOf(a)) };
      const last = pieces[pieces.length - 1];
      // a new year with the same amount, collected the same way, is not a change: one row
      if (last && last.set === piece.set && last.yearly === piece.yearly) last.b = b;
      else pieces.push(piece);
    }
    for (const { a, b, set, amount, yearly } of pieces) {
      const months = monthsBetween(a, b);
      if (months <= 0) continue;
      // WORKING CHOICE above: months x the year's amount / 12, half a kobo upwards
      const value = yearly ? overHalfUp(amount * BigInt(months), 12n) : amount * BigInt(months);
      rows.push({
        rankId: h.rankId, rank: h.rank, from: a, to: b, months, set: set ? set.from : null, amount, yearly, each: yearly ? overHalfUp(amount, 12n) : amount, value, none: !set || amount === 0n,
      });
    }
  });
  return { rows, sum: rows.reduce((t, r) => t + r.value, 0n), problem: null };
}

/** The addition on the sum, once, half a kobo upwards. */
const additionOf = (sum, percent) => (percent === null || percent === undefined ? 0n : money.multiply(sum, factorOf(percent), 'half-up'));

// ---- Discharge ----

/** What a member has in the funds: [{ fundId, balance }] with balance as the ledger has it (debits less credits); only what is owed to them counts. */
const dischargeSources = (balances) => balances.map((b) => ({ ...b, available: -b.balance })).filter((b) => b.available > 0n).sort((a, b) => a.fundId - b.fundId);
/** The 10% the old discharge screen shows, never paid. */
const tenPercent = (gross) => money.multiply(gross, '0.10', 'half-up');

// ---- who is paid ----

/** Shares in per cent as text, to hundredths as BigInt. */
const hundredths = (share) => money.parse(String(share));
/**
 * The amount of each beneficiary: rounded down, the kobo left to the first named (N3). { list, total } with total in hundredths of a
 * per cent; `ready` once they make exactly 100%.
 */
function sharesOf(due, beneficiaries) {
  const total = beneficiaries.reduce((t, b) => t + hundredths(b.share), 0n);
  const list = beneficiaries.map((b) => ({ ...b, amount: money.multiply(due, factorOf(money.toDecimal(hundredths(b.share))), 'down') }));
  const ready = list.length > 0 && total === WHOLE;
  if (ready) list[0].amount += due - list.reduce((t, b) => t + b.amount, 0n);
  return { list, total, ready };
}

// ---- where the money comes from and goes ----

/**
 * Which fund pays what. sources: [{ fundId, available }] in the order they are used; loans: [{ loanId, fundId, owed }] the oldest
 * first; payees: [{ position, amount }]. Answers { taken: [{ loanId, loanFundId, fromFundId, amount }], paid: [{ position, fromFundId,
 * amount }], left: Map(fund id -> kobo not used) } or throws when the sources do not reach.
 */
function allocate(sources, loans, payees) {
  const left = new Map(sources.map((s) => [s.fundId, s.available]));
  const order = sources.map((s) => s.fundId);
  const take = (want, first) => {
    const out = [];
    let rest = want;
    for (const fundId of [...(first && left.has(first) ? [first] : []), ...order.filter((f) => f !== first)]) {
      if (rest <= 0n) break;
      const part = left.get(fundId) < rest ? left.get(fundId) : rest;
      if (part <= 0n) continue;
      left.set(fundId, left.get(fundId) - part);
      rest -= part;
      out.push({ fromFundId: fundId, amount: part });
    }
    if (rest > 0n) throw new Error('What is owed is more than the claim.');
    return out;
  };
  const taken = loans.flatMap((l) => take(l.owed, l.fundId).map((p) => ({ loanId: l.loanId, loanFundId: l.fundId, ...p })));
  const paid = payees.flatMap((p) => take(p.amount, null).map((x) => ({ position: p.position, ...x })));
  return { taken, paid, left };
}

/**
 * What the claim's money is charged to, in the fund of a NAVIP or Dependant Fund claim (section 10): the member's own balance up to the
 * payment, the rest a cost. { member, cost } in kobo.
 */
function chargeOf(gross, balance) {
  const held = balance < 0n ? -balance : 0n;
  const member = held < gross ? held : gross;
  return { member, cost: gross - member };
}

/** A short fingerprint of what a claim comes to, to tell whether it changed between the page and the approval. */
const fingerprint = (what) => crypto.createHash('sha256').update(JSON.stringify(what, (_, v) => (typeof v === 'bigint' ? v.toString() : v))).digest('hex');

/** A rate as people write it: '12.0000' is 12, '12.5000' is 12.5. */
const percent = (rate) => String(rate).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

module.exports = {
  percent,
  CALCULATIONS, DEDUCTS, REASONS, DEATH, STATUSES, STANDING, WHOLE, monthsBetween, periodOf, dayOne, factorOf, inForce, navipSchedule, additionOf, dischargeSources, tenPercent,
  hundredths, sharesOf, allocate, chargeOf, fingerprint,
};
