'use strict';

/*
 * The rules of contributions that nobody has confirmed (docs/legacy/differences.md 4.3, M1 to M6), each as the
 * approved demo has it, and all of them here:
 *
 *   M1  contributions arrive by the payroll link alone (contributions.credits.js); no file is taken
 *   M2  an amount applies from its month on. Back months are not adjusted: a past month keeps its amount
 *   M3  every active member is due the amount of the rank; no amount for contract or retired people
 *   M4  nothing is done about fund code "10"
 *   M5  no 10 per cent is added
 *   M6  no interest is worked out on contributions
 *
 * Two more, found while building:
 *   who gives to which fund   every active member to every fund that has amounts. Who is in the Dependant Fund is not
 *                             known to payroll's tables as far as they are described, so it cannot be told apart
 *   the month a person joins or leaves   due whole: joined on or before its last day, not left before its first
 */

/** Who is due for a month, as SQL over m (members). Takes the month's last day, first day and first day again. */
const DUE = `m.status <> 'joined' AND (m.joined_on IS NULL OR m.joined_on <= ?)
      AND (m.date_left IS NULL OR m.date_left >= ?) AND (m.gone_on IS NULL OR m.gone_on >= ?)`;
const dueParams = (first, last) => [last, first, first];

module.exports = { DUE, dueParams };
