# WP10Y: Close the Year

Branch `close-the-year`, from `main` of 31/12/2026 (`13fb847`, still the newest when the last checks ran). Migration block `21`, one file: `20261231_210000_close_the_year.sql`. No pull
request, `main` not touched. No old migration was changed. Every figure and name in it is made up.

**A fund's year closes with its December. One document, dated 31 December, takes every income and expense account to nil and puts the surplus or deficit in the fund's own Surplus Account. One person sends it, another
approves it, and the document, December and January are done together or not at all.**

**Three things the owner should know:**

1. **Nothing reopens a closed month in this app** (working choice A4, unchanged). The brief asks for the closing document to be reversed "if the app lets a month be reopened". It does not, so **there is no button and no
   address for it**. The engine can do it safely (below), and it is tested; only the way in is missing.
2. **A year that was closed as twelve months before this was built is not closed by itself.** Its income and expenses go to the Surplus Account with the next year that is closed, and the page says how much of the amount is theirs.
3. **December is closed by whoever holds the rights of Year End Processing**, no longer by those of Month End Processing. The demo roles have both.

## Done

| Brief | What was done |
| --- | --- |
| 1 The close | Year End Processing (Period Processing) shows income, expenses and the surplus or deficit; what stands in the way; and **What Will Be Posted**, account by account, on any day of the year. The year can be sent once January to November are closed, December's own checks pass, the Surplus Account can take it, and no account with a balance is inactive. **Update Year** sends it; **Approve and Close Year** asks who it is, posts, closes December and opens January in one transaction. **Reject** wants a reason |
| 1 What was seen is what is posted | The page's figures carry a stamp. If anything changed the figures since, sending or approving is refused and the new ones are shown |
| 2 Nothing in the year | Closes with no document. The page, the confirmation, the message and the list of closed years say so |
| 3 Never edited | The document cannot be edited, and Document Reversal refuses it. The engine reverses a closing entry only in its own month, which has to be open again, and only while no later year is closed |
| 4 The reports | The Surplus & Deficit Report leaves the entry out, on the screen, behind each figure, on paper and in Excel. The balance sheet balances before and after; the line for the year then says **Closed**, and the surplus is in the accumulated fund, once. The Trial Balance has December twice: as it stands, and **before Closing** |
| 5 The rest | The table below |
| 6 Guide, seed, paper | The guide's section on Year End Processing with four new tasks and three pictures; `npm run demo:year-end`; **Print What Was Closed**, with places to sign |

`npm run demo:year-end` adds a Sports Fund of its own, so no other demo fund changes: 2025 closed with a deficit of 12,500.50, and 2026 ready to be closed with a surplus of 107,998.75.

## Everything that sums income and expense

Entries that close a year, and entries that reverse one, are of the kind `closing`. Nothing else is, and that alone is how they are told apart.

| What | Where | The closing entry |
| --- | --- | --- |
| Surplus & Deficit Report: both columns, year to date and one month, one fund and all funds | `reports.service` | **Left out** |
| The accounts and members behind one of its figures, its printout and its Excel file | the same answer | **Left out**, and the dialog says so |
| Dashboard, Surplus This Year | `ledger.incomeAndExpenses` | **Left out** |
| Year End Processing: income, expenses, surplus | `ledger.incomeAndExpenses` | **Left out** |
| Year End Processing: what will be posted | `ledger.resultsAt` | **In**: what still stands on each account, so a year closed before is not taken twice |
| Balance sheet: assets, liabilities, accumulated fund, both columns | `reports.service` | **In**, as in every balance |
| Balance sheet: Surplus / (Deficit) for the Year, and of Earlier Years | `reports.service` | **In**. A fund whose year closed in that very month is left out of both lines, since its surplus is in the fund by then. With all funds together, only the open ones are on the line and a note names the closed ones |
| Trial Balance, on screen, paper and in Excel | `ledger.trialBalance` | **In**. "December, before Closing" **leaves it out** |
| Account History | `ledger.history` | **In**: it is a line of the account, and the balance after it is nil |
| Chart of Account, main accounts, fund balances, the dashboard's cash and members' tiles | `mainBalances`, `balancesByFund` | **In**: they are balances |
| `npm run ledger:check` | `ledger.check` | **In**. New: it names a closed year whose income and expenses are not at nil, and a closing entry that no closed month knows |

## What the migration does to a database in use

| There now | After |
| --- | --- |
| Postings, documents, balances, closed months | Not touched |
| A December closed as a month | Stays closed, and is not counted as a year-end. Its income and expenses go with the next year that is closed |
| A December month-end waiting for approval | Rejected, with the reason and a row in the audit trail. It is sent again from Year End Processing |
| Any other month waiting | Waits on |
| Kinds of document added by another package | Kept: the new kind is added to whatever is there, whichever migration runs first |

**The way back** keeps what was posted: the document becomes a journal and the entry keeps its kind. Up again finds those years and marks them. **A year closed with nothing to post is not marked again**, for nothing in the
books says it was; it stays a closed December. Up, down and up again was tested with rows, in the tests and on the demo books with a closed year: 44 entries before and after, no differences.

## Checks

| Check | Result |
| --- | --- |
| `npm test` | 119 of 119 |
| `npm run test:db` | 309 of 309, none skipped, 61 seconds, the MySQL and the MariaDB backup client both there |
| `npm run check` | 1198 files, no problems. `FORBIDDEN_WORDS` was not set here, so the names were not checked |
| `npm run guide:check` | 12 chapters, 82 pictures, no problems, none stale |
| `npm run ledger:check`, all the demo books | 49 entries, 122 lines, 97 balances: no differences |
| `docs/design/check-data.js` | every figure agrees |
| Design demo's own walkthrough | 37 of 37 runs, 17 minutes |

**The fourteen walkthroughs**, each on a database and port of its own, light and dark, 1440 and 390 px. No checks failed but the one told below:

| Walkthrough | Passed | Seconds |
| --- | --- | --- |
| ledger, with the year in it | 143 | 53 |
| access | 222 | 94 |
| system-admin | 326 | 71 |
| static-tables | 863 | 57 |
| installable | 136 | 30 |
| members | 86 | 46 |
| statements | 87 | 19 |
| payroll | 88 | 54 |
| investments | 65 | 45 |
| school | 59 | 41 |
| demo | 56 | 39 |
| security | 259 | 157 |
| profile | 179 | 59 |
| names | 231 | 168 |

**The payroll walkthrough failed once, and why.** In its first run one check failed: the "approved and posted" message of class 2 never came. The whole walkthrough then passed four times, once alone and three at once. Its four posting lanes were run eight more
times, four at once, with every answer of the server written down. One of those failed in the same place, and there the server had answered 409: "Contributions of NAVIP came in for 2026 just now. Load the page again and look at it first." Two lanes of that walkthrough post contributions of the
same fund at the same time, and when one posts between the other's page and its approval, the server is right to refuse. It is not of this package: neither the rule nor the walkthrough was touched. **The lanes should be put right by whoever
has payroll next**; it was left alone, as the brief asks.

### Speed: 200,000 lines, 24,012 balances

| Page | Slowest of 5 |
| --- | --- |
| Year End Processing, with what it would post | 0.70 s |
| Month End Processing | 0.65 s |
| Trial Balance | 0.03 s |
| Dashboard | 0.11 s |
| Balance sheet, one fund and all | 0.16 s, 0.25 s |
| Surplus & Deficit, year to date, one fund and all | 0.08 s, 0.16 s |
| One posting | 6 ms |

`main` was not timed beside it. Run while the design demo's walkthrough had the machine, three pages took over a second; alone, every page of both speed tests is under one.

## Tests

New, with figures worked out by hand: `year-end.test.js` (17: surplus with an account the other way round, deficit, nil, income and expenses alike, one fund closed and another not, two years in a row, a fund that began in November, a late entry refused, reversed and closed again, two approving at
once, kobo), `year-end-whole.test.js` (2: a year with investments and a payroll month in it) and `year-end-migration.test.js` (2). The ledger's walkthrough closes one year with a surplus and one with nothing to post.

**Reversed and closed again** opens December in the test by a line of SQL, since the app has no way to, and reverses the document with it in one transaction.

Rewritten because they said the old rule; none was loosened or left out:

| Test | It said | It says |
| --- | --- | --- |
| `documents.test.js`, month-end | December is closed by Month End Processing | The same checks, refusals and race, sent and approved as a year; month-end refuses December |
| `backup.test.js` | A December close was waiting in the backup | The year is closed, with its document, and January's close is waiting |
| `guards.test.js` | 147 routes | 153, with the approval of a year among those that ask who it is |
| `ledger-walkthrough.js`, opening | December is closed from Month End Processing | Month End Processing points to the year; the year is closed with nothing to post |

## Working choices, to be confirmed

- **Income and expense** are the accounts whose **main account's** code begins with 4 or 5. The app keeps no other mark of a main account's class: Type of Account gives the code its first digit. The old procedure took "4 and above", so also 6 to 9; the app has no such classes.
- **A year can be closed before 31 December is over**, with a warning on the page and in both confirmations, as a month can.
- **The document is numbered as a journal** (J) of the year it closes, and is called Year End.
- **When income and expenses are the same**, the document has no line on the Surplus Account.
- **The Surplus Account** must be active and must not itself be an income or expense account; otherwise the year cannot be sent.

## Not verified

- No real books were closed, and nothing was compared with a year closed by the old system. That belongs to the parallel run.
- Whether the accounts office wants a way to open a closed December again.
- The other chapters' pictures were taken again, since they share a file this package changed, and compared with the old ones by the computer. Four of the 15 that differed outside the Accounts chapter were looked at: only times, dates and the made-up rows had changed. The old
  ones stay, marked as current.

## For the next package

- A new kind of document or entry must not be called `closing`. A new sum of what a year earned or spent asks the ledger for it without closings (CONVENTIONS, Posting).
- A test or script that closes a December does it through `periods.year` with the stamp of what it read.
