# WP6P: one payroll month for a class, the pay code says IPPIS or Navy

Branch `payroll-one-month`, from `main` of 30/12/2026 (`960dcf1`). With the owner's two rules of 31/12/2026. No pull request, `main` not touched. Migration block `18`, two files:
`20261230_180000_one_match_for_each_pay_code.sql` and `20261230_180100_one_payroll_month_for_a_class.sql`. No old migration was changed. No real
payroll database was ever connected.

**A class has one month. When payroll says Yes to IPPIS for a pay code, IPPIS's amount is posted; in every other case the Navy's. The other amount is held out and named.** The
rehearsal with the payroll app itself holds: every line, posting and balance of two months in six classes is what payroll's own tables have.

**Before this goes live, the owner should know three things:** what the migrations do to months already there (below); that every fund's codes should be confirmed with payroll, for a missing Yes now means the Navy's
amount is posted (`docs/runbooks/payroll-login.md`, step 10); and that the payroll login's rights must be given again, for it now also reads the `Status` of the pay codes (272 grants, printed by the same command).

## Done

| Brief | What was done |
| --- | --- |
| 1 The rule | `payroll.choices.js` has it in words, `payroll.match.repo.js` does it. Both tables and the class's own code list are read in the one consistent read; each line keeps where it was found, each code whether it is IPPIS's, kept with the month. Only Yes or 1 is IPPIS; No, 0, empty, anything else and a code not in the class's list are the Navy's (31/12/2026). The other table's line is held out for one of two reasons: the person **has** the line that counts too, or it is **missing**. The missing ones are counted, listed first, and shown to the approver over the page with **See Them** |
| Codes not in use, 31/12/2026 | Pay Codes lists a code that is Active (or Yes, or 1) in a class, or has a match, or had money in a month taken in. One that is not in use says **Inactive in payroll now**. **Show Inactive Codes** brings the rest, so that NAVIP can be matched before June. **The status never decides about money**: a line taken in is posted, or Not Matched and named, whatever the code says now, and a code switched on or off is no change of a month |
| 2 Never twice | A month is unique by class and month; what is posted by member, month and code (`payroll_posted`); the key is `payroll:<fund>:<class>:<month>[:s<n>]`. A month posted under the old keys refuses the class's month until it is reversed, when it is taken in and again when it is posted. One match for a code; Pay Codes shows **Belongs To**, and **From IPPIS** as payroll's word |
| 3 Migrations | Below |
| 4 Changed later | A late IPPIS file or a changed Yes or No shows line by line, with where each amount came from. When nothing posted changed, **Take In the New Lines** adds them and they go as a supplement; otherwise the month is reversed whole. "No IPPIS lines for December 2026 yet" is said before a month is taken in, and the person waits or goes on |
| 5 Screens, paper, guide | One box for a class, one note with **Look at Payroll** before anybody has looked, one list with **From** and its filter, the IPPIS total against the IPPIS lines alone. One summary on paper and in Excel with the two sums as subtotals. Guide chapter and its seven pictures, runbook, PLAN section 5, conventions, file headers, demo |
| 6 Tests | Below |

**An IPPIS line of somebody with no Navy net pay counts like any other**, as it did before. Payroll says nothing of net pay beside an IPPIS line, so the net pay test is asked of the Navy's lines alone.

## What the migrations do to a database that is in use

| There now | After |
| --- | --- |
| A month posted or reversed | Kept exactly: lines, postings, documents, numbers, names. It can be read, printed, compared and reversed. Nothing is added to it: no match again, no supplement |
| A month being checked or waiting for approval | Discarded, with a row in the audit trail. It was only a copy; take it in again |
| A supplement waiting for approval | Rejected, with the reason and a row in the audit trail. Its month is reversed and taken in again |
| A code matched the same for Navy and IPPIS | One match; the later of the two is kept as replaced |
| A code matched differently | IPPIS's stays when payroll says Yes, the Navy's in every other case; the other is kept as **replaced**, with a row in the audit trail |
| A code matched for one of the two only | Keeps its match. If it only waits for approval, and for the side the code does not come from, it is rejected: enter it again |
| Pay codes payroll does not use | Kept, never deleted. All are listed until payroll is next looked at; then those not in use leave the page |
| The same deduction posted from both the Navy and IPPIS | Both stay in the books as they were, and are known: neither can be posted again until each is reversed |

To take a class's old month in as one, reverse its Navy month and its IPPIS month first; the page says so.

**The way back** makes a one-month a Navy month with all its lines, and puts what only the new month knows aside in three `payroll_kept_…` tables. Coming forward again gives it back.
Months not posted go. Up, down and up again was tested on a database made by the old migrations, with rows, posted and reversed months among them.

## Checks

| Check | Result |
| --- | --- |
| `npm test` | 111 of 111 |
| `npm run test:db` | 254 of 254, in under two minutes |
| `npm run check` | no problems |
| `npm run guide:check` | 12 chapters, 80 pictures, no problems, none stale |
| `npm run ledger:check`, demo books | 39 entries, 101 lines, 78 balances: no differences |
| `npm run payroll:rehearsal -- run` | 106 checks, all held. The amounts are those of `WP6R.md`, now 12 months instead of 24 |
| `docs/design/check-data.js` | every figure agrees |
| Demo walkthrough, every run | Running again on the final code; this row is filled in when it ends |

The rehearsal's IPPIS file now also has a code payroll says comes from the Navy: for a person who has it in the Navy too, and for one who has not. In all twelve months both were held
out, each with its own reason, and no balance moved.

**Two demo checks failed first, and why.** Before the two rules of 31/12/2026, the first time all the demo's runs went together, two of them could not open one payroll page within 8 seconds. Both stalled on it at the same moment, while the
database tests were run beside them (those took 178 seconds instead of 100). The page was then opened twelve times by itself: 0.53 seconds at most, like the pages beside it. The two runs passed with
nothing else running, 874 and 820 checks. So it was the busy machine and not the page; nothing was changed for it.

**The fourteen walkthroughs**, each on a database and port of its own, light and dark, 1440 and 390 px:

| Walkthrough | Passed | Failed | Seconds |
| --- | --- | --- | --- |
| access | 222 | 0 | 105 |
| system-admin | 326 | 0 | 86 |
| static-tables | 863 | 0 | 85 |
| ledger | 92 | 0 | 49 |
| installable | all | 0 | 32 |
| members | 86 | 0 | 38 |
| statements | 89 | 0 | 24 |
| payroll | 74 | 0 | 40 |
| investments | 65 | 0 | 49 |
| school | 59 | 0 | 33 |
| demo | 56 | 0 | 42 |
| security | 259 | 0 | 191 |
| profile | 179 | 0 | 109 |
| names | 231 | 0 | 172 |

### Speed: 30,000 members, 200,000 lines

`main` and this branch, one after the other on the same machine. Now half of the lines are IPPIS's, and 10,000 deductions are in both tables.

| Step | `main` | Now |
| --- | --- | --- |
| Taking in | 19.7 s | 15.3 s |
| Matching again | 2.4 s | 1.7 s |
| Sending | 2.2 s | 1.8 s |
| Approving, 60,000 credits | 14.1 s | 12.7 s |
| Comparing, nothing changed | 0.92 s | 0.72 s |
| Comparing, 30,000 lines changed | 6.4 s | 6.3 s |
| Reversing | 2.5 s | 2.7 s |
| Every line in Excel | 12.2 s | 12.3 s |
| Summary on paper | 0.76 s | 0.74 s |
| The month, slowest | 323 ms | 227 ms |
| Lists of lines, slowest | 773 ms | 710 ms |
| **Payroll Months, slowest** | **10 ms** | **58 ms** |

**One page is slower by more than a tenth: Payroll Months, 58 ms instead of 10.** It now adds up what each class has for the ledger, from the Navy and from IPPIS, which it did not show before. Nobody will
notice it, so nothing is stored to avoid it. Of the other steps none is slower by more than a tenth, save pages of under 0.15 seconds that move a few
milliseconds either way from run to run. In repeated trials Excel was 6 to 10% slower, for it has one more column.

Six slow places were found by this test and put right, not run again until they passed: the lines in both tables were looked for without an index; the page of a changed month
asked the same way for every difference, and ran for minutes; matching again wrote the held out lines twice; the Excel file, one column wider, is packed more lightly (about 5% larger); the month's
page added up its lines through a table made for it each time, and now in the order of the index; and the Excel file's lines were put in order twice.

## Tests

**New.** `tests/db/payroll-ippis-or-navy.test.js` (11), every figure by hand: a Yes code and a No code in both tables, only in IPPIS, only in the Navy; a code with nothing there, and one not in the list; two classes that differ; changed after posting; one credit of the sum for a
member with a code from each, and the statement; a transfer, a former number, a late IPPIS file as a supplement, reversal and a fresh take; two approvals at once. `tests/db/payroll-old-months.test.js` (7): the migrations and the old postings.
`tests/db/payroll-codes-in-use.test.js` (10): PR308 with money in June and Inactive when June is taken in is posted; in July, with no line, nothing is said of it; one never matched is Not Matched and named; switched on and off before and after posting is no change; active in one class only; every spelling of the status; the status column not readable. The spellings are in `tests/unit/payroll-rule.test.js` too.

**Rewritten, because they said the old rule:**

| File | What changed |
| --- | --- |
| `tests/db/payroll.test.js` | A month has no source; keys `payroll:ALP:3:202612`; one match for a code; narration; "Schedule Less Our IPPIS Lines". The amounts are the same |
| `tests/db/payroll-read.test.js` | A read has both tables; a class without its code list, or without the Yes or No column, is **not ready** (it was read before, with the Yes or No unknown); six boxes instead of twelve |
| `tests/db/settle.test.js` | Rows have the new columns; one case added, a deduction posted in two documents |
| `tests/unit/payroll-months.test.js` | Keys and narration; two tests added |
| `tests/e2e/payroll-walkthrough.js` | One box for a class; the late IPPIS file and the missing line are walked |
| `tests/speed/payroll-speed.js` | Lines from both tables. The limits are the same |

Written on this branch for a code that was neither Yes nor No, and changed to the rule of 31/12/2026: figures in `payroll-ippis-or-navy.test.js` (that code's Navy line of 5.00 is now posted), four matches in
`payroll-old-months.test.js`, the flags in `payroll-read.test.js`, `payroll.test.js` and the unit tests, and one step of the payroll walkthrough.

None was skipped or loosened.

## Working choices

Together in `payroll.choices.js`, the safest where the brief left it open:

1. **A class whose code list, or its IPPIS column, cannot be read is not ready.** The month waits, for otherwise every line would be taken for the Navy's. A `Status` that may not be read stops nothing: then no code is hidden.
2. **What counts as "has it there"** when a line is held out: the line that counts under the same number, or of the same member, or in another class's month (payroll moved them). A counting line that waits for loans, has more than two decimals or has no member is there too.
3. **Order of reasons.** Code not matched, not for the ledger, not paid, wrong table. The first that is true is the one said.
4. **Whoever took later lines in, or sent them, may not approve the supplement.**
5. **A month taken in without IPPIS** is marked so on its page, its box and its paper. Nobody is called missing for a code from IPPIS until its lines come.
6. **The box's total** is what is, or will be, posted. Before the month is taken in it still has lines of numbers nobody knows, so it may be a little more.
7. **The same amount that moved from one table to the other** after posting is shown as a change, for the ledger said where it came from.
8. **On paper** the lines held out beside a line that counts, and those not for the ledger, are one row each with their number and sum. Excel lists every one.
9. **Old months keep their names** (Navy Payroll, IPPIS) on their page and papers, and take nothing new.
10. **Lines of BP, BT, PT and FP codes nobody has matched are Not for the Ledger**, in use or not, and listed under Left Out without a warning. Every other code nobody has matched is Not Matched, not only PR and PL, so that nothing is dropped in silence.
11. **A code listed twice in a class with different words** is IPPIS's only when all of them say Yes.
12. **"No IPPIS lines yet" does not look at the status**: an IPPIS file that is late for a code switched off since must still be said.

## Also found

- The demo's member record did not open on `main`: a label of Paid Through was still asked for after it was taken away. Put right here, as `source` leaves the demo's members.
- The rehearsal's office server must take table names in any case, as MySQL on Windows does. It is now in `docs/development/testing.md`.
- The warning of `WP6R.md` stands: a deduction typed as a yearly amount grows every month in NAVY-PAYROLL.

## Not verified

- **A real payroll database.** That each class's own list says Yes where it should is not known. **Where a Yes is missing, the Navy's amount is posted and IPPIS's is held out and named.**
- **The old payroll's own calculation.** NAVY-PAYROLL's procedures set a code that is Inactive to nought, so a line that is not nought was deducted while it was Active. We have no copy of the old payroll's procedures to see the same in them. Nothing here rests on it: every line that is not nought is counted.
- **The owner's own database.** The migrations ran on made-up ones, on MySQL 8. Take a backup first.
- Printouts were read by the tests as text and looked at in the demo, not on a printer.
- The handbook in `docs/handbook/` (Word and PDF) was not built again. It is made from the development documents and runbooks, was behind them already, and says nothing of IPPIS.

## For the next package

- Loans join in `payroll.loans.js` as before. Which table a loan code comes from is settled before that file is asked.
- `payroll_months.source` is for months of before 30/12/2026 only. Nothing new may set it.
