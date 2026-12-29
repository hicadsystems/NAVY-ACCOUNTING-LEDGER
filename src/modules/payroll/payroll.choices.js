'use strict';

/*
 * The choices of the payroll link, all of them here. The owner agreed to the first ones on 29/12/2026
 * (docs/decisions/Answers.md); the others are working choices nobody has been asked about (docs/reports/WP6.md).
 *
 *   Q4  a month is approved once, whole, by a second person: not who took it in, and not who sent it (mayNotApprove).
 *       The tables hold it too: ck_payroll_months_two and ck_payroll_supplements_two
 *   P1  a month is taken in once payroll has published it (payroll-source/payroll.months.js, isPublished)
 *   P5  a month payroll changed or withdrew after it was posted is reversed whole, every fund of it, and taken in again
 *       (payroll.changes.js). Nothing is reversed by itself
 *   Q2  PR codes are contributions and PL codes loans: proposed for a code nobody has matched, never matched by itself (proposal)
 *   P2  whether a code comes through IPPIS is payroll's own word (py_elementtype.ipis), shown on Pay Codes
 *   P3  an IPPIS month may go without the total on its schedule. When it is typed in, the gap is shown and stops nothing
 *
 *   negative lines   what a member's lines give a fund is added up, those below zero with the others. When the sum is
 *                    not above zero none of them is posted: they are held out and named
 *   fractions        a line with more than two decimals is held out and named. Nothing is rounded
 *   two numbers      a line of a member under a second number is the same deduction again, and is held out; the line under
 *                    the number in use stands. Two spellings of ONE number add up
 *   two classes      a line another class of the same source and month holds already is held out: whichever was taken in first
 *   not paid         payroll keeps the last deductions of people it no longer pays, and its month-end puts them in every month's
 *                    history again. A line of somebody with no net pay in the month is held out and named: nothing was deducted
 *   moved            when payroll moves a person to another class, all their months go with them. What was posted stands, and it is no
 *                    change while the other class has the same amounts (payroll.changes.js)
 *   the date         today, or the nearest day of the fund's open month
 *   the narration    names the payroll month, and the month it is posted in when that is another one
 */
const periods = require('../../shared/period');
const { SOURCES } = require('../payroll-source/payroll.rules');

const OWN_TEXT = 'You took this month in or sent it, so another person must approve it.';
const mayNotApprove = (m, userId) => m.taken_by === userId || m.sent_by === userId;

/** Why a line is not posted, by its state. */
const WHY = Object.freeze({
  'no-member': 'No member has this number',
  'no-code': 'Pay code not matched',
  'not-ours': 'Not for the ledger',
  'not-paid': 'Payroll paid this person nothing in this month',
  loan: 'Waiting for loans',
  repeated: 'The same deduction again',
  'not-above-zero': 'The member’s lines do not add up to more than zero',
  fraction: 'More than two decimals',
});
const HELD = ['not-paid', 'loan', 'repeated', 'not-above-zero', 'fraction', 'not-ours'];

const sourceKey = ({ fundCode, source, classCode, period, supplement = 0 }) => `payroll:${fundCode}:${source}:${classCode}:${period}${supplement ? `:s${supplement}` : ''}`;

function wording({ source, className, period, open, supplement = 0 }) {
  const of = `${SOURCES[source]}, ${className}`;
  return {
    reference: `${of}, ${period}${supplement ? `, supplement ${supplement}` : ''}`.slice(0, 50),
    narration: `Deductions of ${periods.label(period)}, ${of}${supplement ? `, supplement ${supplement}` : ''}${open !== period ? `, posted in ${periods.label(open)}` : ''}`.slice(0, 200),
  };
}

/** What a pay code nobody has matched is taken to be, by its first two letters; null when they say nothing. */
const PROPOSED = Object.freeze({ PR: 'contribution', PL: 'loan', BP: 'none', BT: 'none', PT: 'none', FP: 'none' });
const proposal = (code) => PROPOSED[String(code).slice(0, 2).toUpperCase()] || null;

module.exports = { OWN_TEXT, proposal, mayNotApprove, WHY, HELD, sourceKey, wording };
