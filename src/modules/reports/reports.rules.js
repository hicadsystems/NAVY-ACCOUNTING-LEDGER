'use strict';

/*
 * The choices the statements are made by, each in one place (docs/legacy/differences.md, A6 to A9). The owner agreed to A8 and
 * A9 on 29/12/2026 (docs/decisions/Answers.md). Of A6 the owner says there are more groupings than these: the old data will show
 * them. A7 is the approved demo's, until the accounts office answers.
 */
const money = require('../../shared/money');
const auth = require('../auth/auth.service');
const { ALL_FUNDS } = require('../../shared/organisation');
const { CLASSES } = require('../ledger/ledger.api').accountSql;

/*
 * A6. How the balance sheet is grouped, and in what order: these sections, and in each its balance sheet lines by code.
 * `classes` are the first digits of the main accounts in it; `sign` turns debits less credits into the side the section
 * is read on. The last section also carries the surplus, which is not posted until the year is closed. An account with a
 * balance on the other side stays in its own section, in brackets: an overdrawn bank is a negative asset.
 */
const SHEET = Object.freeze([
  { key: 'assets', title: 'Assets', classes: ['1'], sign: 1n },
  { key: 'liabilities', title: 'Liabilities', classes: ['2'], sign: -1n },
  { key: 'funds', title: 'Accumulated Fund and Surplus', classes: ['3'], sign: -1n, surplus: true },
]);
const FUNDED = 'Total Liabilities, Fund and Surplus';
const SURPLUS_LINE = 'Surplus / (Deficit) for the Year';
const EARLIER_LINE = 'Surplus / (Deficit) of Earlier Years, Not Yet Closed';

// A7. One surplus and deficit page, for a month or for the year so far. The year is the calendar year.
const RESULTS = Object.freeze([
  { key: 'income', title: CLASSES[4], classes: ['4'], sign: -1n },
  { key: 'expenses', title: CLASSES[5], classes: ['5'], sign: 1n },
]);
const MODES = Object.freeze({ year: 'Year to Date', month: 'One Month' });
const yearStart = (period) => `${period.slice(0, 4)}01`;
const yearBefore = (period) => `${String(Number.parseInt(period.slice(0, 4), 10) - 1)}${period.slice(4)}`;

/*
 * A8. One fund, or every fund in use added together as they stand: nothing one fund owes another is taken out. Only for a
 * person who may work in every one of them.
 */
async function mayWorkInEvery(fundIds) {
  const mine = new Set((await auth.listFunds()).map((f) => f.id));
  return fundIds.every((id) => mine.has(id));
}

// A9. The title of each statement; whose they are and who signs is in shared/organisation.js.
const HEADINGS = Object.freeze({ sheet: 'BALANCE SHEET', surplus: 'SURPLUS AND DEFICIT' });

/** An amount on paper: a negative one in brackets. */
const bracketed = (decimal) => {
  const kobo = money.parse(decimal);
  return kobo < 0n ? `(${money.format(-kobo)})` : money.format(kobo);
};

module.exports = {
  SHEET, FUNDED, SURPLUS_LINE, EARLIER_LINE, RESULTS, MODES, yearStart, yearBefore, ALL_FUNDS, mayWorkInEvery, HEADINGS, bracketed,
};
