# WP10A: balance sheet, surplus and deficit, and the Reports page

Branch `statements`, from `main` of 29/12/2026. No pull request. **No migration was needed.** One seed,
`006_demo_reports.sql`, gives the demo's Accountant, Approving Officer and Auditor the new privilege.
The package only reads the books: it posts nothing and changes no money rule. Investments and Close the Year are not in it.

## What was done against the brief

| Brief | Done |
| --- | --- |
| Balance Sheet Report | As at the end of a month, one fund or all together, beside the same month a year before. Says that it balances, or in red by how much it does not, and still shows. The surplus of the year is a line of its own |
| Behind a figure | Each line opens its accounts, each account its history (in the account's own fund when all are together). Members' accounts are one row, the members behind it 25 a page |
| Said in words | A line with nothing, a main account with no balance sheet line, a fund whose books had not started, a fund still in an earlier month |
| Surplus & Deficit Report | Income and expenses for a month or the year so far, one fund or all, beside the year before. "Surplus" or "Deficit" in words |
| Reports | `public/js/core/reports.js` is the one list, with comments where the reports to come go. 14 reports today, with search, each on its right tab; a person sees only what they may open |
| Printouts and Excel | The approved templates, A4, brackets, who and when, three signature lines. Excel amounts as text |
| Rules | `src/modules/reports`, reading through three new reading functions of `ledger.api.js` (`movementsByMain`, `movementsByAccount`, `movementsByMember`). One statement is read at one moment. Privilege `reports.statements` (view). All funds only for a person who may work in every one |
| Search Screens | Balance Sheet Report and Surplus & Deficit Report, also by their old spellings |
| Finish | Guide chapter Reports with four pictures, and the pictures of other chapters whose menu changed taken again; own lines in `CONVENTIONS.md`, `README.md` and `docs/development/testing.md` |

**Changed in shared places:** the two approved templates in `docs/design/printouts/` (kept the same as the app's) gained the line
that says whether the sheet balances, the notes, and a rule that keeps the totals and the signatures on one page. Without that
rule the signatures of the sheet of all funds printed alone on a second page.

## Working choices, until the Navy answers

All in `src/modules/reports/reports.rules.js`; an answer changes that file.

| | Choice |
| --- | --- |
| A6 | Assets, Liabilities, then Accumulated Fund and Surplus, the lines in the order of their codes. An overdrawn bank stays among the assets, in brackets |
| A7 | One page, for a month or the year so far. The year is the calendar year, January to December |
| A8 | One fund, or every fund in use added as it stands. What one fund owes another is **not** taken out |
| A9 | Headings BALANCE SHEET and SURPLUS AND DEFICIT; signatures Prepared By, Checked By, Approved By |

One more, which A6 to A9 do not name: income and expenses of **earlier years that are not closed** are a line of their own,
"Surplus / (Deficit) of Earlier Years, Not Yet Closed", shown only when there is one. Without it the sheet would not balance after
the first January, because Close the Year is not built.

The first year of a fund counts from the month its books start, with any income and expenses in its opening balances. The page says so.

## Checks run

On this machine (4 cores, MySQL 8.0.46 in memory):

    npm test                       # tests 77, pass 77, fail 0
    tests/db/*.test.js             # tests 146, pass 146, fail 0   (file by file, three at a time)
    npm run check                  no problems
    npm run guide:check            9 chapters, 40 sections, 91 tasks, 56 pictures, none to take again
    npm run ledger:check           37 entries, 96 lines, 76 balances: no differences   (demo books)

Three of the four backup tests failed at first: the MariaDB client unpacked on this machine had no `caching_sha2_password`
plugin to sign in with. With Ubuntu's own `libmariadb3` beside it all four pass. Nothing in the code was changed for it.

| Asked for | Proved in |
| --- | --- |
| Figures by hand | `statements.test.js`: every case the brief lists |
| Every fund and month of the demo books | `statements-demo.test.js`: assets equal liabilities and funds, the surplus is the same on both statements, both agree with the trial balance |
| Refused without the privilege, or for a fund the person may not see | `guards.test.js`, `statements.test.js` |
| The list of reports against the menu, the privileges and the demo's names | `reports-list.test.js` |

### 200,000 lines, 30,002 members' accounts (`npm run test:speed:statements`), slowest of five

                                      one fund    all funds
    Balance sheet                       125 ms       195 ms
    Accounts behind the liabilities      63 ms       131 ms
    Members, last page                  126 ms       224 ms
    Surplus, year so far                 54 ms       100 ms

The earlier speed tests still pass, run after this one with nothing beside them: `test:speed` (slowest page 555 ms) and `test:speed:members`
(slowest page 869 ms).

### Walkthroughs

`statements-walkthrough.js`, light and dark, 1440 and 390 px, five times beside two others (load up to 11.8 on 4 cores):
83 passed and 0 failed each time, in 26.5, 25.3, 21.2, 21.9 and 19.4 s. Its first run, while it was being written, failed; each failure
was a mistake of the script (it read the page before the next one was drawn, or pointed at the wrong line) and was put right there.

| Walkthrough | Passed | Failed | Time |
| --- | --- | --- | --- |
| access | 222 | 0 | 83.9 s |
| system-admin | 326 | 0 | 94.6 s |
| static-tables | 862 | 0 | 81.5 s |
| installable | all | 0 | 28 s |
| demo | 56 | 0 | 38 s |
| security | 259 | 0 | 159.3 s |
| ledger | 90 | 0 | 31.2 s |
| members | 83 | 0 | 35.2 s |
| profile | 179 | 0 | 42.4 s |
| names | 206 | 0 | 118.3 s |

Four of them (access, system-admin, static-tables, demo) failed at first because they counted what this package adds: seven lines in the menu, no
`reports.statements` in the roles, and a dialog on every page with a list. Each was traced and now expects the new, exact answer
(eight lines, the privilege of each role, the names of the lines). No check was removed. `demo` leaves the three new pages out of its search for a
dialog, as it does for others: `statements-walkthrough.js` opens those.

## Not verified

- **The choices above** (A6 to A9 and the line of earlier years) with the Navy.
- **The real chart of accounts.** Only the demo's and the tests' were read. A real main account with no balance sheet line shows in words under
  its section.
- **A year that is closed.** Close the Year is not built. If its entries are posted to classes 4 and 5 in December, the Surplus & Deficit Report of that
  year will read nothing unless those entries are left out: WP10 must settle it, and test both statements after a close.
- **Paper.** The PDFs were looked at on screen, never on a printer; the Excel files were read back by the tests, never opened in Excel.
- **Phones.** 390 px in Chromium only, not a real phone or another browser.
- Forbidden names in commits: `FORBIDDEN_WORDS` is not set on this machine, so that part of `npm run check` checked nothing.
