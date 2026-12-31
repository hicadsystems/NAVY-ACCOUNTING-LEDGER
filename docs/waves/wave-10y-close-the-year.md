# WP10Y: Close the Year

Branch `close-the-year`, from the latest `origin/main`. Migration block `21` (`20261231_21NNNN_...sql`). WP7 (loans) works beside you: leave `payroll*`, `contributions`, members and anything of loans alone.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/legacy/sql/what-the-procedures-say.md`; `npf_Monthend_Processing` and `npf_Yearend_Processing` in `docs/legacy/ledger-structure/navyaccount.sql`; the year-end parts of `docs/legacy/accounts.md`; the headers of `ledger.api.js` and `documents.service.js`; `docs/reports/WP4.md`, `WP10A.md`;
the approved demo's Close the Month and Close the Year; `WP3B.md` for the old names (one menu line, Period Processing).

## The rule (A5)

The old procedure takes every income and expense account (codes from 4 up) to nil and puts the total in the fund type's profit account. The same here, with the class of the main account and not the first digit of a code: **one closing document for the fund, dated the last day of the year, that a second person approves**, into the fund's own Surplus
Account on Fund Type. Balances of the other accounts simply go on: nothing is written for them, since a balance here is the sum of the journal.

## Build

1. On Period Processing: the year closes with December, once every month before is closed and December's own checks pass. Show first what will be posted, account by account, the surplus or deficit, and what still stands in the way. One person sends, another approves; approving posts the document and closes December together, or neither.
2. A year with nothing in income and expense closes with no document, and says so.
3. The closing document is never edited. Reopening December, if the app lets a month be reopened, reverses it in the same transaction, and only while no later year is closed.
4. The Surplus & Deficit Report of the year leaves the closing entry out and still shows the year's income and expense, whenever it is printed. The balance sheet balances before and after, with the surplus counted once. The trial balance after closing shows income and expense at nil; before closing is still to be had by the month.
5. The year-before columns, account history, dashboard and `ledger:check` stay right. List in the report everything that sums income and expense and how each treats the entry.
6. The guide with pictures, the demo seed, printout of what was closed.

## Tests and finish

By hand figures: surplus, deficit, nil, one fund closed and another not, two years in a row, a fund that began in the middle of a year, income with a debit balance, late entry refused after closing, reversed and closed again, two people approving at once, kobo; a year with investments and payroll in it. `npm test`, `test:db`, `check`, `guide:check`, every
walkthrough, with this added to the ledger's within its 5 minutes.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP10Y.md`. Commit and push after each step. One message to the administrator when done or truly blocked, then stop.
