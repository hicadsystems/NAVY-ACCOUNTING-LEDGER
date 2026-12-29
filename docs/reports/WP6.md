# WP6: the payroll link

Branch `payroll-link`, with `main` of 29/12/2026 (WP10A) merged in. No pull request. Migration block `20261228_06` (two files). One seed,
`006_demo_payroll.sql`. `docs/design/` was not changed. Only made-up payroll databases were ever connected, and every person in
them is invented.

**The branch waits for the owner's answers to Q4, P1 and P5.** It is built as the approved demo has them.

## What was done against the brief

| Brief | Done |
| --- | --- |
| 1 Reading | `src/modules/payroll-source`: class databases from `py_payrollclass`, names checked; Navy payroll from the history or the working month, IPPIS by `bpm`; only what payroll has published, and never while a package is applied. What cannot be said for certain is "not ready", with the reason |
| 2 Pay codes | Contribution, loan repayment or not for the ledger; for Navy and IPPIS each; from a month on; entered by one, approved by another. Unmatched codes show their count and sum. Loans join in one file, `payroll.loans.js` |
| 3 A month | Taken in whole or not at all, matched, held out by name, compared with net pay, staff and the IPPIS schedule, previewed, sent, approved. One document for each fund, one transaction. A supplement for what is put right later |
| 4 Changed or withdrawn | The daily job and a button compare; the difference is shown line by line; the month is reversed whole by two people and taken again |
| 5 Screens, printouts, guide | Months, the month's page, Pay Codes; Contribution Update and Loan Update in Search Screens; Payroll Posting Summary, unmatched lines and discrepancy on paper and in Excel; the guide chapter Payroll with seven pictures |
| 6 Tests | Below |
| Finish | `CONVENTIONS.md` (Payroll months), `docs/runbooks/payroll-login.md` (the longer grants, and the first real month step by step), `README.md`, `docs/development/testing.md`, `docs/runbooks/README.md` |

**Changed in shared places.** The Reports page has the line Payroll Posting Summary, where WP10A left its place. A document posted by payroll says so
on its own page, with a link to its month. The demo's December contributions are now posted by the payroll link
(`npm run demo:members`): the same 19 contributions, with another narration. The phone's bar shows Payroll in place of Tables, by the
order `nav.js` already had.

## Working choices, for the owner to confirm

They are together in `src/modules/payroll/payroll.choices.js`, except where a file is named.

| | Choice |
| --- | --- |
| **Q4** | A month is approved once, whole, by a second person: not who took it in, and not who sent it. The tables hold it too |
| **P1** | A month is taken in once payroll has published it (`payroll.months.js` of `payroll-source`) |
| **P5** | A month payroll changed or withdrew after it was posted is reversed whole, every fund of it, and taken in again. Nothing is reversed by itself (`payroll.changes.js`) |

Nobody has been asked about these:

- **Lines below zero** are added to the member's other lines for the fund. When the sum is not above zero, none of them is posted and they are named.
- **More than two decimals:** held out and named. Nothing is rounded.
- **One member under two numbers:** the line under the number in use stands; the other is held out as the same deduction again.
- **One member in two classes** for the same month: whichever month was taken in first stands.
- **The date** is today, or the nearest day of the fund's open month. The narration names the payroll month, and the month it is posted in when that is another one.
- **The fund's bank account is debited**, as the brief says; the demo showed another account.
- **No line is matched by hand to a member.** A number is put right in Personnel, or in payroll, and the lines are matched again.
- An IPPIS month is not sent before the schedule's total is typed in. A gap stops nothing; the approver sees it.
- A month payroll changed or withdrew while it was still being checked cannot be sent or approved: it is discarded and taken again.
- A month with nothing to post can be approved. A reversal may be asked for on any posted month, with a reason.
- A contribution code only for a fund that takes contributions; a loan code only for one that gives loans.
- A member is called missing or short only when neither payroll has more to bring for the class.
- A month published again with the same lines, or changed only in codes that are not for the ledger, has not changed.
- On paper, lines not for the ledger are one row with their sum. The members of more than 8,000 credits are in Excel only.
- Looking at payroll and comparing need the same privilege as taking in.

## Checks run

On this machine (4 cores, MySQL 8.0.46 in memory), with `main` merged in:

    npm test                       # tests 84, pass 84, fail 0
    npm run test:db                # tests 178, pass 178, fail 0
                                     (backup and restore with MySQL's and MariaDB's clients among them)
    npm run check                  no problems
    npm run guide:check            10 chapters, 43 sections, 102 tasks, 63 pictures, none to take again
    npm run ledger:check           37 entries, 96 lines, 76 balances: no differences   (demo books with members and payroll)

| Asked for | Proved in |
| --- | --- |
| Figures by hand: two funds and two sources, short, over, missing, two spellings, a former number, a transfer, an unknown code, a negative line, kobo, another open month, a supplement, withdrawn, changed, reversed and taken again, who is due in the Dependant Fund | `payroll.test.js` |
| Approved twice at once, and by two people at once | `payroll.test.js`: posted once |
| Killed half way | `payroll.test.js`: the connection to MySQL is cut after the document of the first fund and before the second; nothing is posted |
| Payroll away, slow, in the middle of a package, published again during the read; a table or column missing; December | `payroll-read.test.js`, `payroll-months.test.js` |
| The login reads nothing else and cannot write | `payroll-read.test.js`: refused by MySQL, in every class database |
| Refused without the privilege, and to whoever took it in | `guards.test.js`, `payroll.test.js` |

### 30,000 members, 200,000 lines of one month, 60,000 credits in two funds (`npm run test:speed:payroll`)

    Looking at payroll, every class                 0.3 s
    Taking in                                      16.6 s
    Matching again                                  2.3 s
    Sending                                         2.1 s
    Approving and posting                          14.1 s
    Comparing, nothing changed                      0.3 s
    Comparing, 30,000 lines changed                 2.9 s
    Reversing, both funds                           2.8 s
    Every page and search, the slowest of five     7 to 780 ms   (slowest: lines left out, looked for by a number)
    The summary on paper 0.6 s; every line in Excel 11.5 s
    The books agree afterwards: 120,004 lines

The earlier speed tests pass, each run with nothing beside it: `test:speed` (slowest page 600 ms), `test:speed:members`
(slowest page 925 ms), `test:speed:statements` (slowest 251 ms).

### Walkthroughs

`payroll-walkthrough.js`, light and dark, 1440 and 390 px, five times on the final code: three side by side, then two beside two busy
loops (load up to 9.4 on 4 cores). 58 passed and 0 failed each time, in 36.3 to 38.1 s. While it was being written it failed for mistakes of
its own (it compared before a page was drawn, and expected the wrong status or wording) and for one of the page: Match Again was used before it was
defined. Each was traced and put right.

The earlier ones, three at a time, each on a fresh database, once each and none run again:

| Walkthrough | Passed | Failed | Time |
| --- | --- | --- | --- |
| access | 222 | 0 | 86.8 s |
| system-admin | 326 | 0 | 75.4 s |
| static-tables | 862 | 0 | 72.5 s |
| security | 259 | 0 | 147.6 s |
| ledger | 90 | 0 | 41.2 s |
| profile | 179 | 0 | 43.3 s |
| names | 215 | 0 | 139.2 s |
| demo | 56 | 0 | 42 s |
| installable | all | 0 | 31 s |
| members | 83 | 0 | 43.9 s |
| statements | 84 | 0 | 22.4 s |

### Found by the tests and put right

- **A month opened part of the way down its page.** The tab strip brings its open tab into view when it is drawn, and on this page it lies below the
  first screen. The strip was not touched: the page goes back to its top. The walkthrough checks it.
- **The members walkthrough** left the made-up class databases behind. It drops them now.
- Expectations of six earlier walkthroughs changed only where this package changes what they describe: nine lines in the menu, the
  phone's bar, two screens in the roles grid, what the demo roles hold, the Reports list, and the narration above. `demo` leaves the two pages out of its search for a dialog, because
  nothing is taken in there; `payroll-walkthrough.js` opens those. No check was removed.

## Waits for a real login

No definition of payroll's tables has been seen (Q15). Every name comes from `docs/legacy/payroll.md`. What to look at on the first
real month, and in which order, is in `docs/runbooks/payroll-login.md`. The heaviest questions are whether Payslip Sync is in use at all
(without a published month the ledger takes nothing) and which system the online data comes from.

## Not verified

- Anything against a real payroll: names, decimals, how month-end leaves the tables, how IPPIS reaches them.
- The choices above with the Navy.
- Loans: their lines are listed as waiting, and no loan has been posted from payroll.
- Payroll over TLS, and MariaDB as payroll's server.
- The speed on the live server and its disk, and the daily job run by a real scheduler.
- Paper: the PDFs were looked at on screen. The Excel files were read back by the tests, never opened in Excel.
- Phones: 390 px in Chromium only.
- Forbidden names in commits: `FORBIDDEN_WORDS` is not set on this machine, so that part of `npm run check` checked nothing.

## For the next package

- **WP7 joins in `payroll.loans.js`**: set `ready` to true and give `credits` its work; its header says what it is given and what it answers. Lines of
  months posted before then go as a supplement by **Match Again**.
- A month holds its fund's source key only while the posting stands: a repayment counts while `ledger.standingKeys` has it.
- `scripts/dev/made-up-payroll-months.js` publishes, changes and withdraws months in a made-up payroll, for a test or the demo.
- A new table with a member in it still goes into the joining of two records: `payroll_lines` is there already.
