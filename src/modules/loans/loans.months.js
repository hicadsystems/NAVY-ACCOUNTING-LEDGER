'use strict';

/*
 * Months: what each loan was due and what came, for Loan Repayment and the loan's own page. All of it is worked out from what is owed and
 * what was received, never from a count of instalments.
 *
 *   matched   what came is what was due            short   less came, and something did
 *   missed    nothing came, and the payroll month of the member's class is posted (or it is an earlier month than the fund's)
 *   over      more came than was due               not-taken   nothing came and the class's month is not posted yet
 *
 * What came above everything a member owed has a row of its own: it is on no loan and stands in credit on their loan account.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { loansTaken } = require('../payroll/payroll.outstanding');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const receipts = require('./loans.money.repo');

const STATES = Object.freeze({ matched: 'Matched', short: 'Short', over: 'Over', missed: 'Missed', 'not-taken': 'Not Taken Yet' });
const DIFFERENT = ['short', 'missed', 'over'];
const dec = (kobo) => money.toDecimal(kobo);

const stateOf = (due, came, taken) => (came === due ? 'matched' : came > due ? 'over' : came > 0n ? 'short' : taken ? 'missed' : 'not-taken');

/** Map(loan id -> its pauses), of what was approved. */
async function pausesOf(loanIds) {
  const by = new Map();
  for (const s of await receipts.stops(loanIds, null, '')) by.set(s.loan_id, [...(by.get(s.loan_id) || []), s]);
  return new Map([...by].map(([id, list]) => [id, rules.pauses(list)]));
}

/** Every loan of the funds in a month: [{ id, member, due, came, state, ... }], in kobo as `kobo` and as decimal text. */
async function ofMonth(fundIds, period) {
  const loans = await repo.ofMonth(fundIds, period);
  const [paused, around, taken, above] = [await pausesOf(loans.map((l) => l.id)), new Map((await repo.aroundMonth(fundIds, period)).map((r) => [r.loan_id, r])), await loansTaken({ period }), await repo.above(fundIds, period)];
  const rows = loans.flatMap((l) => {
    const f = rules.figures(l);
    const a = around.get(l.id);
    const came = a ? money.parse(a.in_it) : 0n;
    const due = rules.dueIn({ ...f, firstPeriod: l.first_period, paused: paused.get(l.id) || [] }, f.start - (a ? money.parse(a.before_it) : 0n), period);
    if (due === 0n && came === 0n) return [];
    const byPayroll = a ? money.parse(a.by_payroll) : 0n;
    return [{
      id: l.id, memberId: l.member_id, serviceNumber: l.service_number, name: l.full_name, rank: l.rank_name, type: l.type_name, number: l.application_number, fundId: l.fund_id, fund: l.fund_name, from: came === 0n ? '' : byPayroll === came ? 'Payroll' : byPayroll > 0n ? 'Payroll and Counter' : 'Counter',
      due: dec(due), came: dec(came), state: stateOf(due, came, taken.has(`${l.class_code}:${period}`)), kobo: { due, came },
    }];
  });
  for (const r of above) rows.push({ id: null, memberId: r.member_id, serviceNumber: r.service_number, name: r.full_name, rank: '', type: 'Above what is owed', number: '', fundId: r.fund_id, fund: r.fund_name, from: 'Payroll', due: '0.00', came: r.amount, state: 'over', kobo: { due: 0n, came: money.parse(r.amount) } });
  return rows.sort((a, b) => a.name.localeCompare(b.name) || (a.id || Infinity) - (b.id || Infinity));
}

/** One loan's months, from its first (or the one it was brought in with) to the open one: [{ period, due, came, state }]. */
async function ofLoan(l, classCode, open) {
  if (!l.first_period) return [];
  const f = rules.figures(l);
  const own = new Map((await repo.byMonth([l.id])).map((r) => [r.period, money.parse(r.amount)]));
  const paused = (await pausesOf([l.id])).get(l.id) || [];
  const taken = await loansTaken({ classCode });
  const first = [l.brought_period || l.first_period, ...own.keys()].sort()[0];
  const last = [open || l.first_period, ...own.keys()].sort().pop();
  const rows = [];
  let owed = f.start;
  for (let p = first; p <= last; p = periods.next(p)) {
    const due = rules.dueIn({ ...f, firstPeriod: l.first_period, paused }, owed, p);
    const came = own.get(p) || 0n;
    if (due > 0n || came > 0n) rows.push({ period: p, label: periods.label(p), due: dec(due), came: dec(came), state: stateOf(due, came, taken.has(`${classCode}:${p}`)) });
    else if (owed > 0n && rules.isPaused(paused, p)) rows.push({ period: p, label: periods.label(p), due: '0.00', came: '0.00', state: 'stopped' });
    owed -= came;
  }
  return rows;
}

module.exports = { STATES, DIFFERENT, pausesOf, ofMonth, ofLoan };
