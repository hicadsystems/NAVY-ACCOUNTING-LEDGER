'use strict';

/*
 * The choices of the payroll link, all of them here. The owner agreed to the first ones on 29/12/2026
 * (docs/decisions/Answers.md); the others are working choices nobody has been asked about (docs/reports/WP6.md, WP6P.md).
 *
 * THE RULE of 30/12/2026, the owner's: "The IPPIS (Yes or No) is what determines if the amount to be paid or deducted comes from IPPIS or
 * Navy." A class has one month, and payroll's own Yes or No for a pay code, in the class's own list, says which of payroll's two tables
 * that code's amounts are taken from. It is never a fact of a person, of a month or of a match made here. comesFrom() says it in words
 * and ownLines() does it, by what was read with the lines: a Yes or No changed later alters nothing that was taken in.
 *
 *   Yes (or 1)   the line in the IPPIS table counts          anything else, and a code that is not in the list   the line among the navy's own counts
 *                The owner, 31/12/2026: "any pay code that does not have IPPIS as Yes belongs to Navy". So it is always known
 *   The owner, 02/01/2027: "We have just one pay code. If it belongs to IPPIS then that's it; there is no Navy version of it", and: "Navy calculates
 *   the entire amount, so if an IPPIS amount is missing you can always use what Navy calculated". So a person has one amount of a code (ownLines):
 *     a code of IPPIS   the IPPIS line; for somebody IPPIS has no line for, the navy's own
 *     a code of the navy   the navy's line, whatever the IPPIS table has under it
 *   What is not that amount is no line of the month: not kept, not counted and not shown. A deduction whose amount is the same is no change when it
 *   comes from the other table later
 *   A line of the navy's of somebody payroll
 *   paid nothing (not paid, below): that is asked of the navy's lines alone, for payroll says nothing of net pay beside an IPPIS line, and
 *   an IPPIS line of somebody with no net pay from the navy counts like any other.
 *
 * PAY CODES THAT ARE NOT IN USE, the owner's of 31/12/2026: "Do not port in inactive pay codes". Payroll makes some codes Active only for the
 * month they are collected (NAVIP, Dependant Fund), so the Status we read is of now and not of the month. It says which codes are on Pay
 * Codes (payroll.codes.repo.js, LISTED) and never whether money counts: payroll works a code that is not in use out to nought, so
 * a line that is not nought was deducted while the code was in use, and is treated like any other. Going in or out of use is no change of a month.
 *
 *   Q4  a month is approved once, whole, by a second person: not who took it in, and not who sent it (mayNotApprove).
 *       The tables hold it too: ck_payroll_months_two and ck_payroll_supplements_two
 *   P1  a month is taken in once payroll has published it (payroll-source/payroll.months.js, isPublished)
 *   P5  a month payroll changed or withdrew after it was posted is reversed whole, every fund of it, and taken in again
 *       (payroll.changes.js). Nothing is reversed by itself
 *   Q2  PR codes are contributions and PL codes loans: proposed for a code nobody has matched, never matched by itself (proposal).
 *       A code nobody has matched that begins with BP, BT, PT or FP is pay and no deduction: its lines are not for the ledger, and nobody is asked about them
 *   P2  whether a code comes from IPPIS is payroll's own word (py_elementtype.ipis), shown on Pay Codes and changed by nobody here
 *   P3  a month may go without the total on the IPPIS schedule. When it is typed in it is compared with the IPPIS lines alone, and the gap stops nothing
 *
 *   negative lines   what a member's lines give a fund is added up, those below zero with the others. When the sum is
 *                    not above zero none of them is posted: they are held out and named
 *   fractions        a line with more than two decimals is held out and named. Nothing is rounded
 *   two numbers      a line of a member under a second number is the same deduction again, and is held out; IPPIS's
 *                    line stands for a code of IPPIS, and then the one under the number in use. Two spellings of ONE number add up
 *   two classes      a line another class of the same month holds already is held out: whichever was taken in first
 *   nothing yet      codes of the ledger come from IPPIS and it has no line for the month: that is said before the month is taken in, and the
 *                    person goes on or waits (noIppis). The month remembers that they went on
 *   came later       lines that count now and were not there when the month was posted go as a supplement, when nothing that was posted changed
 *                    or went; otherwise the month is reversed whole (payroll.changes.js)
 *   before 30/12/2026  Navy Payroll and IPPIS each had its own month. One that was posted stands, is read, printed, compared and reversed, and
 *                    nothing is added to it. While it stands the class's month is not taken in: it is reversed first (oldMonth)
 *   not paid         payroll keeps the last deductions of people it no longer pays, and its month-end puts them in every month's
 *                    history again. A line of somebody with no net pay in the month is held out and named: nothing was deducted
 *   moved            when payroll moves a person to another class, all their months go with them. What was posted stands, and it is no
 *                    change while the other class has the same amounts (payroll.changes.js)
 *   the date         today, or the nearest day of the fund's open month
 *   the narration    names the payroll month, and the month it is posted in when that is another one
 */
const periods = require('../../shared/period');
const { keyOf } = require('../../shared/service-number');

const OWN_TEXT = 'You took this month in or sent it, so another person must approve it.';
const mayNotApprove = (m, userId) => m.taken_by === userId || m.sent_by === userId;
const ADDED_TEXT = 'You took these lines in or sent them, so another person must approve them.';
const mayNotApproveSupplement = (m, s, userId) => s.sent_by === userId || m.added_by === userId;

/** Which of payroll's tables a code's amounts are taken from: IPPIS when payroll says Yes, and the navy's own in every other case. */
const comesFrom = (byIppis) => (byIppis === true ? 'ippis' : 'navy');
/** THE RULE: of the lines read, the one amount each person has of each code. `saysOf(line)` is payroll's Yes or No for the line's code. */
function ownLines(lines, saysOf) {
  const at = (l) => `${keyOf(l.number)}|${l.code}`;
  const ofIppis = (l) => comesFrom(saysOf(l)) === 'ippis';
  const there = new Set(lines.filter((l) => l.source === 'ippis' && ofIppis(l)).map(at));
  return lines.filter((l) => (l.source === 'ippis' ? ofIppis(l) : !ofIppis(l) || !there.has(at(l))));
}
const FROM = Object.freeze({ navy: 'Navy', ippis: 'IPPIS' });

const noIppis = (period) => `No IPPIS lines for ${periods.label(period)} yet.`;
const oldMonth = (label) => `${label} is posted already, from when Navy Payroll and IPPIS each had its own month. Reverse it first, then take the month in.`;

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
const why = (state) => WHY[state] || '';
// in the order they are listed: what a person must look at first
const HELD = ['not-ours', 'loan', 'repeated', 'not-above-zero', 'fraction', 'not-paid'];

const sourceKey = ({ fundCode, classCode, period, supplement = 0 }) => `payroll:${fundCode}:${classCode}:${period}${supplement ? `:s${supplement}` : ''}`;

function wording({ className, period, open, supplement = 0 }) {
  return {
    reference: `Payroll, ${className}, ${period}${supplement ? `, supplement ${supplement}` : ''}`.slice(0, 50),
    narration: `Payroll deductions of ${periods.label(period)}, ${className}${supplement ? `, supplement ${supplement}` : ''}${open !== period ? `, posted in ${periods.label(open)}` : ''}`.slice(0, 200),
  };
}

/** What a pay code nobody has matched is taken to be, by its first two letters; null when they say nothing. */
const PROPOSED = Object.freeze({ PR: 'contribution', PL: 'loan', BP: 'none', BT: 'none', PT: 'none', FP: 'none' });
const NOT_OURS = Object.keys(PROPOSED).filter((k) => PROPOSED[k] === 'none'); // of pay, not of deductions
const proposal = (code) => PROPOSED[String(code).slice(0, 2).toUpperCase()] || null;
/** Whether a contribution code is proposed as arrears, by its name: DEPENDANT FUND ARRS, NAVIP ARREARS. Another person approves it with the match. */
const proposedArrears = (description) => /\bARR(EAR)?S?\b/i.test(String(description ?? ''));

module.exports = { OWN_TEXT, ADDED_TEXT, proposal, proposedArrears, NOT_OURS, mayNotApprove, mayNotApproveSupplement, comesFrom, ownLines, FROM, noIppis, oldMonth, why, HELD, sourceKey, wording };
