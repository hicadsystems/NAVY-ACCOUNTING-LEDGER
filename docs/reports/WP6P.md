# WP6P: one payroll month for a class, the pay code says IPPIS or Navy

Branch `payroll-one-month`, from `main` of 30/12/2026 (`960dcf1`). No pull request, `main` not touched. Migration block `18`, two files:
`20261230_180000_one_match_for_each_pay_code.sql` and `20261230_180100_one_payroll_month_for_a_class.sql`. No old migration was changed. No real
payroll database was ever connected.

**A class has one month. Payroll's own Yes or No for IPPIS on each pay code says which of its two amounts is posted; the other is held out and named.** The
rehearsal with the payroll app itself holds: every line, posting and balance of two months in six classes is what payroll's own tables have.

**Before this goes live, the owner should know two things:** what the migrations do to months already there (below), and that every fund's codes should have their Yes or No
confirmed with payroll, for it now decides which amount is posted (`docs/runbooks/payroll-login.md`, step 10).

## Done

| Brief | What was done |
| --- | --- |
| 1 The rule | `payroll.choices.js` has it in words, `payroll.match.repo.js` does it. Both tables and the class's own code list are read in the one consistent read; each line keeps where it was found, each code its Yes or No, kept with the month. The other table's line is held out for one of two reasons: the person **has** the line that counts too, or it is **missing**. The missing ones are counted, listed first, and shown to the approver over the page with **See Them**. A code that is neither Yes nor No, or not in the class's list, is held out as that |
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
| A code matched differently | The one payroll's Yes or No names stays; the other is kept as **replaced**, with a row in the audit trail |
| A code matched differently, and payroll does not say Yes or No | **Neither stays.** Both are kept as replaced, and the code is Not Matched until two people match it again. Nothing is guessed |
| A code matched for one of the two only | Keeps its match |
| The same deduction posted from both the Navy and IPPIS | Both stay in the books as they were, and are known: neither can be posted again until each is reversed |

To take a class's old month in as one, reverse its Navy month and its IPPIS month first; the page says so.

**The way back** makes a one-month a Navy month with all its lines, and puts what only the new month knows aside in three `payroll_kept_…` tables. Coming forward again gives it back.
Months not posted go. Up, down and up again was tested on a database made by the old migrations, with rows, posted and reversed months among them.

## Checks

| Check | Result |
| --- | --- |
| `npm test` | 111 of 111 |
| `npm run test:db` | 244 of 244, in under three minutes |
| `npm run check` | no problems |
| `npm run guide:check` | 12 chapters, 80 pictures, no problems, none stale |
| `npm run ledger:check`, demo books | 39 entries, 101 lines, 78 balances: no differences |
| `npm run payroll:rehearsal -- run` | 106 checks, all held. The amounts are those of `WP6R.md`, now 12 months instead of 24 |
| `docs/design/check-data.js` | every figure agrees |
| Demo walkthrough, every run | 37 runs, 21,334 checks, all passed, each under four minutes. See below for two that failed first |

The rehearsal's IPPIS file now also has a code payroll says comes from the Navy: for a person who has it in the Navy too, and for one who has not. In all twelve months both were held
out, each with its own reason, and no balance moved.

**Two demo checks failed first, and why.** The first time all the demo's runs went together, two of them could not open one payroll page within 8 seconds. Both stalled on it at the same moment, while the
database tests were run beside them (those took 178 seconds instead of 100). The page was then opened twelve times by itself: 0.53 seconds at most, like the pages beside it. The two runs passed with
nothing else running, 874 and 820 checks. So it was the busy machine and not the page; nothing was changed for it.

**The fourteen walkthroughs**, each on a database and port of its own, light and dark, 1440 and 390 px:

| Walkthrough | Passed | Failed | Seconds |
| --- | --- | --- | --- |
| access | 222 | 0 | 98 |
| system-admin | 326 | 0 | 75 |
| static-tables | 863 | 0 | 63 |
| ledger | 92 | 0 | 44 |
| installable | all | 0 | 32 |
| members | 86 | 0 | 44 |
| statements | 89 | 0 | 30 |
| payroll | 72 | 0 | 44 |
| investments | 65 | 0 | 48 |
| school | 59 | 0 | 29 |
| demo | 56 | 0 | 41 |
| security | 259 | 0 | 139 |
| profile | 179 | 0 | 93 |
| names | 231 | 0 | 130 |

### Speed: 30,000 members, 200,000 lines

`main` and this branch, one after the other on the same machine. Now half of the lines are IPPIS's, and 10,000 deductions are in both tables.

| Step | `main` | Now |
| --- | --- | --- |
| Taking in | 18.4 s | 14.4 s |
| Matching again | 2.3 s | 1.9 s |
| Sending | 2.1 s | 1.7 s |
| Approving, 60,000 credits | 13.6 s | 11.5 s |
| Comparing, nothing changed | 0.87 s | 0.69 s |
| Comparing, 30,000 lines changed | 6.1 s | 5.9 s |
| Reversing | 2.4 s | 2.5 s |
| Every line in Excel | 11.3 s | 11.8 s |
| Summary on paper | 0.69 s | 0.72 s |
| The month, slowest | 298 ms | 249 ms |
| Lists of lines, slowest | 740 ms | 653 ms |
| **Payroll Months, slowest** | **10 ms** | **38 ms** |

**One page is slower by more than a tenth: Payroll Months, 38 ms instead of 10.** It now adds up what each class has for the ledger, from the Navy and from IPPIS, which it did not show before. Nobody will
notice it, so nothing is stored to avoid it. Everything else is within the tenth.

Four slow places were found by this test and put right, not run again until they passed: the lines in both tables were looked for without an index; the page of a changed month
asked the same way for every difference, and ran for minutes; matching again wrote the held out lines twice; and the Excel file, one column wider, is packed more lightly (about 5% larger).

## Tests

**New.** `tests/db/payroll-ippis-or-navy.test.js` (11), every figure by hand: a Yes code and a No code in both tables, only in IPPIS, only in the Navy; no Yes or No; two classes that differ; changed after posting; one credit of the sum for a
member with a code from each, and the statement; a transfer, a former number, a late IPPIS file as a supplement, reversal and a fresh take; two approvals at once. `tests/db/payroll-old-months.test.js` (7): the migrations and the old postings.

**Rewritten, because they said the old rule:**

| File | What changed |
| --- | --- |
| `tests/db/payroll.test.js` | A month has no source; keys `payroll:ALP:3:202612`; one match for a code; narration; "Schedule Less Our IPPIS Lines". The amounts are the same |
| `tests/db/payroll-read.test.js` | A read has both tables; a class without its code list, or without the Yes or No column, is **not ready** (it was read before, with the Yes or No unknown); six boxes instead of twelve |
| `tests/db/settle.test.js` | Rows have the new columns; one case added, a deduction posted in two documents |
| `tests/unit/payroll-months.test.js` | Keys and narration; two tests added |
| `tests/e2e/payroll-walkthrough.js` | One box for a class; the late IPPIS file and the missing line are walked |
| `tests/speed/payroll-speed.js` | Lines from both tables. The limits are the same |

None was skipped or loosened.

## Working choices

Together in `payroll.choices.js`, the safest where the brief left it open:

1. **A class whose code list, or its Yes or No column, cannot be read is not ready.** The whole month waits, rather than every line being held out.
2. **What counts as "has it there"** when a line is held out: the line that counts under the same number, or of the same member, or in another class's month (payroll moved them). A counting line that waits for loans, has more than two decimals or has no member is there too.
3. **Order of reasons.** Code not matched, not for the ledger, no Yes or No, not paid, wrong table. The first that is true is the one said.
4. **Whoever took later lines in, or sent them, may not approve the supplement.**
5. **A month taken in without IPPIS** is marked so on its page, its box and its paper. Nobody is called missing for a code from IPPIS until its lines come.
6. **The box's total** is what is, or will be, posted. Before the month is taken in it still has lines of numbers nobody knows, so it may be a little more.
7. **The same amount that moved from one table to the other** after posting is shown as a change, for the ledger said where it came from.
8. **On paper** the lines held out beside a line that counts, and those not for the ledger, are one row each with their number and sum. Excel lists every one.
9. **Old months keep their names** (Navy Payroll, IPPIS) on their page and papers, and take nothing new.

## Also found

- The demo's member record did not open on `main`: a label of Paid Through was still asked for after it was taken away. Put right here, as `source` leaves the demo's members.
- The rehearsal's office server must take table names in any case, as MySQL on Windows does. It is now in `docs/development/testing.md`.
- The warning of `WP6R.md` stands: a deduction typed as a yearly amount grows every month in NAVY-PAYROLL.

## Not verified

- **A real payroll database.** That each class's own list has the Yes or No filled in, and rightly, is not known. Where it is empty the lines are held out and named.
- **The owner's own database.** The migrations ran on made-up ones, on MySQL 8. Take a backup first.
- Printouts were read by the tests as text and looked at in the demo, not on a printer.
- The handbook in `docs/handbook/` (Word and PDF) was not built again. It is made from the development documents and runbooks, was behind them already, and says nothing of IPPIS.

## For the next package

- Loans join in `payroll.loans.js` as before. Which table a loan code comes from is settled before that file is asked.
- `payroll_months.source` is for months of before 30/12/2026 only. Nothing new may set it.
