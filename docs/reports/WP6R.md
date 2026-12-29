# WP6R: the real payroll app, run here with made-up people

Branch `payroll-rehearsal`, with `main` of 29/12/2026 (WP9A and WP10) merged in. No pull request. Migration block `20261228_17` (three files). `docs/design/` was not
changed. Nothing was written to NAVY-PAYROLL or to its exporter, and no real payroll server was ever connected.

**The ledger carries payroll's figures exactly.** Two months of six classes were worked, published and posted; every line, posting and balance is what
payroll's own tables have. Before that could be said, the ledger had to be put right in eleven places (below).

**One thing in payroll needs the owner's eye before anything real is posted:** a deduction typed as a yearly amount grew every month. It is the first of the
faults listed under "For the owner".

## What was run, and how to run it again

    npm run payroll:rehearsal -- run       the whole of it; every check printed, one that does not hold fails the command
    npm run payroll:rehearsal -- setup     only the two payrolls
    npm run payroll:rehearsal -- drop      takes databases, logins, keys and packages away

What it needs is in `docs/development/testing.md`. The code is in `scripts/dev/payroll-rehearsal/`.

| Brief | What was done |
| --- | --- |
| 1 Set up | Two payrolls, office and online, each with six databases made from `hicaddata.sql` as it is; lists made up from what the app and its procedures ask for; ten people in each class: the operator, one with a loan, one on contract, a leaver, two of the same name, one who changes class, one whose yearly form is not filled, one who left long ago, one with spouse, children and next of kin |
| 2 Two months | November and December 2026, all six classes, through the app's own pages in its own order: entries, lock, verify, save, changes printed, input printed, files updated, calculated, IPPIS file taken in, month-end. Then the exporter's package, uploaded, checked, prepared and made live by the online payroll itself |
| 3 The ledger joined | The printed grants were run as printed: 266 given, none refused. The four questions of the runbook were refused by MySQL. Refresh, Look, twelve months taken in each period (six classes, Navy and IPPIS), codes matched, sent, approved |
| 4 What goes wrong | All nine, below |
| 5 Put right | Below |
| 6 F7 | Left as built |

## The comparison

Payroll's side is read from its own tables with another login and added up apart from the ledger's code. "For the ledger" are the contribution codes PR401, PR409 (two
funds) and PR402 (through IPPIS). Amounts are what was posted, and equal payroll's in every row.

| Month | Class | Navy: lines read | for the ledger | Amount | IPPIS: amount | Staff | Net pay |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nov | 1 | 39 | 9 | 18,013.33 | 1,501.00 | 8 | 1,313,226.67 |
| Nov | 2 | 39 | 9 | 18,813.33 | 1,502.00 | 8 | 1,079,626.67 |
| Nov | 3 | 39 | 9 | 19,613.33 | 1,503.00 | 8 | 923,626.67 |
| Nov | 4 | 39 | 9 | 20,413.33 | 1,504.00 | 8 | 767,626.67 |
| Nov | 5 | 39 | 9 | 21,213.33 | 1,505.00 | 8 | 611,626.67 |
| Nov | 6 | 39 | 9 | 22,013.33 | 1,506.00 | 8 | 455,626.67 |
| Dec | 1 | 39 | 8 | 31,746.66 | 1,501.00 | 7 | 1,139,213.34 |
| Dec | 2 | 44 | 9 | 37,886.66 | 1,502.00 | 8 | 1,043,153.34 |
| Dec | 3 | 34 | 7 | 29,806.66 | 1,503.00 | 6 | 687,873.34 |
| Dec | 4 | 39 | 8 | 35,946.66 | 1,504.00 | 7 | 659,713.34 |
| Dec | 5 | 39 | 8 | 37,346.66 | 1,505.00 | 7 | 522,513.34 |
| Dec | 6 | 39 | 8 | 38,746.66 | 1,506.00 | 7 | 385,313.34 |

Staff and net pay are payroll's published figures, and what its tables add up to. In December one person of class 3 is in class 2, and one of each class has left.

**Three by hand**, both months:

| Member | Typed in payroll | November | December | Balance in the ledger |
| --- | --- | --- | --- | --- |
| NN/7101 | PR401 25,320 a year | 25,320 / 12 = 2,110.00 | 4,220.00 (it grew) | 6,330.00 |
| NN/7101 | PR402 through IPPIS 1,501 | 1,501.00 | 1,501.00 | 3,002.00 |
| NN/7106 | PR401 25,920 and PR409 10,000 a year | 2,160.00 + 833.33 | 4,320.00 + 1,666.66 | 8,979.99 |
| NN/7104, left in December | PR401 25,680 a year | 2,140.00 | not paid | 2,140.00 |

All 54 balances agree with payroll's deductions after each month. `ledger:check` at the end: 26 entries, 142 lines, 56 balances, no differences.

## What goes wrong in life

| What happened in payroll | What the ledger did |
| --- | --- |
| A published month is changed (one new deduction of 100.00) and published again | One of 24 months marked, with exactly that line. Reversed and taken again: every balance right |
| A month is withdrawn | Its Navy and IPPIS months are marked, stay in the books, and cannot be taken in |
| Somebody moves class; payroll moves their past months too | The person's class follows. November is not called changed (it was, before this package) |
| Leavers | Their old lines are held out as **Not Paid in This Month**. The refresh found 6 of 54 gone, over the 5% limit, stopped, and went on when a second person said so |
| A deduction of nought | Payroll does not carry it, so nothing comes |
| A third decimal (1,201.125, through IPPIS) | Held out: more than two decimals |
| IPPIS import skips a person | Payroll says only "1 skipped". The ledger cannot know who; the runbook now says to compare the count with the file |
| A class with nothing published | "Payroll has not published this month." |
| Reading while a package is prepared and goes live, asked again and again | A whole answer or a plain refusal every time, never half |

## What was found, and what was done in the ledger

| Payroll is | The ledger had | Now |
| --- | --- | --- |
| There is no `hr_employees.branch` | asked for it; one grant was refused | not asked for. A member's branch is the name of their unit, found by the location code (owner, 29/12/2026). N/A when no unit has the code; a unit listed twice doubles nobody |
| `Title`, `Status`, `exittype`, `command`, `Location`, `RShipcode` hold codes | showed the codes | the lists are read too, and what the code stands for is shown. A rank is found by code, name or payroll's description |
| Payroll's own list has 22 ranks | 20 of them, with an Acting Sub-Lieutenant and an Admiral of the Fleet that payroll does not have, and no Trainee or Cadet | the owner's list. Each is found however payroll writes it (`S/LT`, `Lt / Cdr`, `R ADM`); a title that is no rank is shown as it is and named in the refresh. A rank that a member already has is never deleted by the migration |
| Address, and names of children, spouse and next of kin are there | "Not sent by payroll" | shown |
| Month-end copies the last lines of people who left into every later month | would have posted them from a closed month: 1,500.00 in each class in the rehearsal | read, held out and listed, by whether payroll paid the person that month. Migration `170100` |
| A class move takes all past months to the other database | two past months called changed | the same amounts in another class are no change |
| Month-end leaves out `FP` lines | a month called changed as soon as it was closed | `FP` lines are not read; the mark of a month is the same before and after |
| Preparing a package changes the published staff and net pay at once, before Go live | showed the new figures with the old lines | refused until it is live, and not called changed |
| Go live swaps the tables under a reading | a plain database error | "Payroll was publishing while it was being read. Try again in a moment." |
| `force_change` is a sign-in column | not among those that may never be read | added; `npm run check` refuses it |
| Ids of packages are numbers, dates are text, keys differ | the tests' payroll was made up by hand | it is made from the structure file, so a test cannot use a column payroll does not have |

The proof of the change: the same rehearsal against the ledger as it was called 6 of 12 November months changed after December's package. None had.

## For the owner: what looks wrong in payroll itself

Nothing was changed there. These were seen while it ran; line numbers are of the structure file (`S`).

1. **Yearly amounts grow every month.** For a pay code with the indicator `P` or none, the calculation adds last month's amount to a twelfth of the yearly one (`sp_calculate_01_complete_optimized`,
   `S:8256-8273`, beside a comment that calls it a fix). A deduction of 25,320 a year was 2,110.00 in November and 4,220.00 in December; payments grow the same way.
   This is what the procedures in the export do with our made-up entries. **Lay two real payslips of one member with such a deduction beside each other.** If real payroll does it too, the ledger would post it.
2. **Leavers stay in the history.** Month-end does not ask whether a person was paid, so their last deductions stand in every later month (`S:6440-6470`). Anything that adds up history without that question is too high.
3. **The exit type and the status set at the office never reach the online payroll.** The day of leaving does.
4. **The IPPIS import skips people without naming them,** and looks for them in the class's own database, where the app itself does not keep people. A service number of more than ten characters makes it refuse the whole file.
5. **Preparing a package already changes the published figures** of a month, before anybody presses Go live.
6. **Back up and restore of a calculation call two procedures that are not in the export** (`sp_calc_backup_optimized`, `sp_calc_restore_optimized`). Either the export is not whole or those buttons fail.
7. A calculation that fails comes back as an ordinary answer with the word FAILED in it, and month-end empties a table in the middle of its transaction, which in MySQL makes everything before it final. Read in the code, not made to happen.

## What was not the real thing

- **The part of the exporter that reads the office's SQL Server.** The office payroll here is MySQL, so `mysql-source.js` answers the exporter's questions in its place. All the rest of the exporter and of the receiving side is their own code.
- **Every list** (pay codes, classes, ranks, scales, bank and tax lists) is made up.
- **Outside payroll's code, to let it run:** each class database was given the names of the months and a copy of its people, or the IPPIS import would have skipped everybody outside class 1.
- **No mail and no SMS.** The second step of signing in was made with the key the rehearsal itself gives the app.
- About sixty people. Speed with real numbers was not tried on the real app.

## What only the server can show

`docs/legacy/payroll.md` section 14 has the list. The first of it: whether Payslip Sync is in use and which payroll's data is online; whether yearly amounts grow there; whether real amounts have more
than two decimals; the real pay codes, ranks and units; whether the server has the procedures and columns of the export; whether its MySQL takes the grants.

## Tests

    npm test                       109 tests: 109 pass, 0 fail
    npm run test:db                225 tests: 225 pass, 0 fail, 0 skipped   (with MariaDB's clients for the backup test)
    npm run check                  no problems
    npm run guide:check            12 chapters, 80 pictures, none to take again (those of members and payroll were taken again)
    npm run payroll:rehearsal      82 checks, every one held

| Walkthrough | Passed | Failed |
| --- | --- | --- |
| access | 222 | 0 |
| static-tables | 863 | 0 |
| names | 231 | 0 |
| ledger | 92 | 0 |
| statements | 89 | 0 |
| profile | 179 | 0 |
| school | 59 | 0 |
| payroll | 59 | 0 |
| members | 85 | 0 |
| installable | all | 0 |
| security | 259 | 0 |
| system-admin | 326 | 0 |
| demo | 56 | 0 |
| investments | 65 | 0 |

Speed, 30,000 members and 200,000 lines (`npm run test:speed:payroll`): looking at payroll 1.0 s, taking in 18.6 s, approving and posting 13.3 s, reversing 2.5 s, the slowest page 800 ms; the books agree afterwards.
Comparing takes longer than in WP6: 0.9 s for 0.3 when nothing changed, 6.3 s for 2.9 when 30,000 lines did, since it now asks who was paid and looks for people in the other classes.
Members (`npm run test:speed:members`): a refresh of 30,000 in 2.6 s, every page in under a second.

**Failures, each traced.** Members: it waited for "Not sent by payroll" where payroll now sends everything (the walkthrough changed), and it found 2,000.00 for 1,500.00 because the demo
gave out amounts by the place of a rank, which moved with the new list (the demo changed). It was also started once beside the profile walkthrough, which uses the same port. Statements demo: payroll keeps the
name of a class database in 45 characters and the test's was longer; the script now says so. Speed of payroll: the test gave most people one pay code twice in a month, which payroll's key does not allow, so
19,980 lines fell together; the extra line has its own code now.

## Commits

| Commit | What |
| --- | --- |
| `9f0277b` | Payroll rehearsal: the real payroll app set up on this machine with made-up people, two months worked and published |
| `b8652cb` | Payroll rehearsal: the login from the printed grants, and the ledger's own books beside it |
| `d1c914c` | Payroll as it really is: people it did not pay, a change of class, a package not live yet, addresses, names and what its codes stand for |
| `4804453` | The made-up payroll of the tests stands on payroll's own table definitions, with a test for each thing the rehearsal found |
| `f48db10` | npm run payroll:rehearsal: two months of the real payroll app, the ledger joined to it, and what goes wrong in life |
| `7643b85` | Walkthrough of the members: what payroll does not send is said when a column can no longer be read |
| `1166699` | The 22 ranks are payroll's own list; a member's branch is the name of their unit |
| `ca5f264` | Payroll as its structure and the rehearsal show it: the legacy notes, the runbook of the login, how to run the rehearsal |
| `f0401f8` | Demo amounts beside the ranks they belong to; the guide's pictures of a member and of a payroll month taken again |
| `3a13684` | WP6R report: the rehearsal, the comparison, what was found; the last walkthroughs and speed tests still to be filled in |
| `afc15b2` | Every one of payroll's 22 ranks is found however it is written; a unit listed twice doubles nobody |
| `d999c50` | The guide's pictures of members and payroll taken again |
| `42f83b9` | Payroll speed test: one line of a code for a person in a month, as payroll's own key has it |
