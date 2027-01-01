# WP7: loans

Branch `loans`, with `main` of 01/01/2027 (`bcdf22d`) merged in. No pull request. Migrations `20261231_200000`, `200100`, `200200`.

**Result:** built and tested against the brief. One test of the whole suite fails, on `main` as well: a year-end test that has 31/12/2026 written in it (see Checks). Nothing was tried on real records.

## What was done against the brief

| Brief | Done |
|---|---|
| Paid out | Approving the payment posts one document: debit each member's loan account with the amount and the whole interest, credit the fund's bank with the amount and its interest account with the interest. Status and document are one transaction. Approving an application posts nothing |
| Repaid through payroll | `payroll.loans.js` is on. A payroll month debits the NHQ trustee account and credits each member with what was really deducted. Lines that waited in months posted before go as a supplement, after Match Again |
| 1. Pages | Loan Register, Batch Approval, Loan Repayment, Loan Type (rates and rank limits), the loan's own page, Reports. Old names in Search Screens. Five privileges: `loans.register`, `loans.payments`, `loans.repayments`, `loans.types`, `loans.reports` |
| 2. Second person | For a loan type, a rate, limits, an application, a payment, a repayment, stop, reactivate, retired, and each reversal |
| 3. The check | On the Loan Register and as `npm run loans:check`: the register against each member's loan account, every difference named |
| 4. The rest | Loans tab of a member, the dashboard, every list on paper and in Excel, `core/reports.js`, uploads of applications and repayments with templates, the file for the CPO |
| 5. For WP8 | `loans.api.js`: `owes`, `settle`, `unsettle`. Its header says how to call them |
| 6. For WP11 | `bringIn`: a loan as it stands, posting nothing. `loans:check` then names every member whose opening balance is not what they owe |
| 7. Demo and guide | `npm run demo:loans`; a Loans chapter with 12 pictures; the lines of Payroll, Personnel and the Dashboard that changed |

No document kind was added: a pay-out is a payment, a repayment at the counter a receipt, a reversal a journal.

## Figures by hand

In `tests/db/loans.test.js`, `loans-payroll.test.js`, `loans-reports.test.js` and `tests/unit/loans-rule.test.js`. After the cases in the database the trial balance, `ledger:check` and the loans check agree.

| Case | Figures |
|---|---|
| Pay-out | ₦100,000 at 12%: owes 112,000.00, is paid 100,000.00, interest 12,000.00 |
| 24 instalments | 23 of 4,666.67 and one of 4,666.59, then 0.00 |
| A remainder of kobo | 110.00 over 3 months: 36.67, 36.67, 36.66 |
| Short, over, missed | 4,000.00, 5,000.00 and nothing against 4,666.67 each: 98,333.33 left after the fourth month. No month is added to another |
| Two loans | 5,000.00 with no type: 4,666.67 to the older, 333.33 to the other. 1,200.00 whose code names the younger's type: all to the younger |
| Above what is owed | 109,600.00 against 109,100.00: both repaid, 500.00 in credit, taken up by the next loan |
| A rate reviewed between application and approval | Effective before the review 12%, after it 15% |
| Stopped and started | Nothing due for two months, 107,333.33 still owed, then 4,666.67 again |
| A payroll month reversed and taken in again; a supplement | Every loan as before, then as after; the waiting month counts for its own month |
| Counter repayment, pay-out, each reversed | Every account back as it was. The pay-out only once nothing is repaid |
| Approved twice at once, by two people | Posted once |
| A closed month; no loan account on the fund; the bank short | Refused, with the reason |
| Privileges | Every address refused without its own, and to whoever entered it |

## LN3: where the old rule and the new one differ

The old procedures choose the rate by year alone. The two differ when **a review is dated later in the same year than the loan's effective date**: a loan of 10/03 with a review dated 01/07 took the new rate by year, and takes the earlier one now. A review
dated 1 January gives the same answer both ways. How many old loans this touches is not known; loans brought in keep the rate they are given.

## Working choices

| | Choice |
|---|---|
| A deduction for more than one loan | To loans of the type the pay code names. Otherwise the oldest first, each up to its instalment, then what is left to the oldest. Shown on the loan and on Loan Repayment |
| Money above what is owed | Posted, in credit on the member's loan account, and taken up by their next loan. Whoever approves the month is shown the names and the sum first. **Giving it back is not built:** nobody has given that rule |
| A missed month | Due again after the last month; the balance decides |
| First deduction | The month after the cheque date |
| Half a kobo | Rounded up, in interest and instalment |
| Service test | The member is in service in the register read from payroll |
| No rate in force on the effective date | The application is refused |
| A date before the fund's open month | Posted on the first day of the open month |
| Retired | What is due pauses and the balance stays owed until money or a claim settles it |
| At the counter | More than the loan owes is refused |
| The list of members to choose from | Also open to a person who may see the Loan Register |
| A fund with no loan account | Left out wherever a fund that lends is chosen; the Loan Register says so |

## What the migrations do to an existing database

They add 15 tables and change no table or record that is there. No loan is made up. The way back drops them: documents already posted stay, and the check then names every difference. Up, down and up again were run on a database with loans, payments and repayments in it.

Nothing can be lent until a fund's loan types, rates and limits are entered and approved. A live database gives the five privileges to its roles in Manage Roles. Loan lines of payroll months posted before stay under "Waiting for Loans" until Match Again is pressed on the month.

## Changed outside loans

- **Payroll:** approval and supplements with loans, the sum above what is owed, and what the page says of them. **Members:** joining two records moves the loans. **Documents:** a loan document is reversed from Loans, never from Documents.
- **Two faults found and put right:** in System Settings a dialog moved the cursor into its first box late, so a figure could be typed into the wrong one; Search Screens put a tab before a page whose whole name was typed.
- **The payroll walk-through** failed now and then because lanes posted contributions of one fund at the same moment. They now take turns to post. The server's check is as it was.
- **Tests that said the old rule, rewritten:** `payroll.test.js` (loan lines no longer wait) and the keys in `settle.test.js`; the payroll walk-through (loans are posted, in three funds); the lists in `names`, `access`, `system-admin`, `statements` and `demo`.
- The guide's picture tool takes a `fund:` line.

## Checks run

4 cores, MySQL 8.0.46, 01/01/2027. The walk-throughs, the speed test and the unit tests ran before the last merge of `main`, which brought four documents and no code; the database tests ran after it.

    npm test                 138 pass, 0 fail
    npm run test:db          357 tests: 353 pass, 1 fail (below), 3 skipped (they need a MariaDB client)
    npm run check            1371 files, no problems
    npm run guide:check      13 chapters, 60 sections, 167 tasks, 101 pictures, none to take again
    loans:check              10 loan accounts: no differences          (the demo's books)
    ledger:check             63 entries, 178 lines, 138 balances: no differences
    school:check, investments:check    no differences
    test:speed:loans         5,000 loans: every page under a second

**The failure:** `tests/db/year-end.test.js:277` looks for "Closed On 31/12/2026", and the paper prints the day the test is run. It fails the same way on `main` alone (`38438a4`), since 01/01/2027. It belongs to Close the Year, so it was left.
Smallest change: fix the day in that test, as the loans tests do with `clock.today`.

Speed: the slowest page 0.34 s (figures and check, all funds together); a batch on paper 0.83 s; a payroll month of 2,500 deductions posted in 0.58 s.

Walk-throughs, side by side, each on its own database and port. Each has desktop and phone, light and dark:

    loans          84 passed, 0 failed    60 s    (new)
    payroll        89 passed, 0 failed    63 s
    members        86 passed, 0 failed    55 s
    investments    65 passed, 0 failed    58 s
    ledger        142 passed, 0 failed    66 s
    statements    101 passed, 0 failed    23 s
    school         59 passed, 0 failed    54 s
    school-money   59 passed, 0 failed    60 s
    names         299 passed, 0 failed   155 s
    access        222 passed, 0 failed    96 s
    system-admin  326 passed, 0 failed   100 s
    security      259 passed, 0 failed   175 s
    profile       179 passed, 0 failed    57 s
    static-tables 863 passed, 0 failed    88 s
    demo           56 passed, 0 failed    49 s
    installable    PASSED                 34 s

**Failures met in the last runs, traced:** the loans walk-through failed once on 01/01/2027, because the demo's "rate to come" began that day and the program rightly called it in force; the demo now dates it ahead of the day it is made. The migration test
compared two installs to the second across the blocks that came after this one; it now measures its own block.

## Not verified

- Anything against real records: the old loans, their rates, and how many fall under LN3 above.
- The rehearsal with copies of the payroll program (`payroll:rehearsal`) was not run. Payroll was tested on the made-up payroll.
- Taking every migration down, to the first, on a database with investments in it stops at `20261228_100000_add_investment_documents.sql`, an older file, while investment documents exist.
- Paper was read on screen, never printed. Excel files were read back by tests, not opened in Excel. Phones: Chromium only.
- `FORBIDDEN_WORDS` is not set on this machine, so `npm run check` checked no names in commits.
- The speed on the live server.

## After the merge

The year-end test named under "The failure" now expects the day the year was really closed, as the paper prints it.
