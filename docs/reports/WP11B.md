# WP11B: members' balances and running loans, from payroll's history

Branch `opening-from-payroll`, from `main` at `8c48d74`. No pull request. One migration, `20270101_250200`.

Built and tested on made-up rows alone. **It has not been run on the real files**: the administrator does that, with
[the runbook](../runbooks/old-records.md#members-balances-and-loans-from-payrolls-history).

## What was done against the brief

| Brief | Done |
|---|---|
| The file | `payroll-history*.xlsx` and every `.csv` in the folder are read together, row by row, once, before anything is written. A leading `# `, seven columns, empty columns, numbers as Excel keeps them and dates of any month are taken. A row that cannot be understood is listed and left out |
| One deduction in several classes, or in both payrolls | Counted once. Of two classes the one the member was in last counts, and a difference is listed. Of `payroll` and `ippis`, `ippis` counts, and differences are counted |
| Service numbers | Matched by their key, old numbers of a member included |
| Contributions | What was deducted up to the month before the books begin, less what old claims paid, never below nothing. The fund of each code is what Pay Codes says |
| Old claims | One new step, **Old Claims**, through `claims/bring-in.js`. They show on the member's page and stop a second claim of the same kind |
| Numbers that are no member | One sum for each fund, on the account named with `--unnamed`. Who and how much is on a sheet of its own |
| Loans | The old register's, and those payroll alone knows, by the rules of the brief. The months and the rates come from Loan Type |
| Car deductions that fall every month | No loan is made. How many people and how much is in the list |
| The opening figures | A batch for each fund waits on **Open Balance**. The office adds banks, investments and the rest; the fund's own balance follows each time |
| `--begins`, missing months, run again, newer file | As asked. A newer file replaces what waits and keeps what the office added; after the approval it is refused |
| The list | Four more sheets: Contributions, Loans, Loans to Look At, No Member |
| Memory and time | 2,394,000 rows and 42,000 people: under 600 MB, and under a minute |
| Runbook, guide, demo | The runbook has steps A to G. The User Guide has the task and a picture. The demo has the same state of Open Balance. `npm run demo:opening` makes a made-up fund to see it with |

### Where it is

| Part | File |
|---|---|
| Reading, loans, figures, sheets | `scripts/import/history/` |
| The two steps | `scripts/import/steps/claims-paid.js`, `opening.js` |
| The batch that waits | `src/modules/opening/opening.history.js` |
| The loans, at the approval | `bringInAll` in `src/modules/loans/loans.work.js` |
| Large Excel files | `buildExportSheets` in `src/shared/excel.js` |

## Working choices

**Please look at these, they are about money:**

1. **The loans enter the register when the opening balances are approved**, in the same transaction, not at the load. Before that the register would say members owe what the ledger does not have, and `loans:check` would fail.
2. **What is owed is the loan with its interest, less the months deducted times the monthly amount.** It differs by a few kobo from "months left times the monthly amount", because a month is rounded to the kobo. It is what the
   register itself works out.
3. **An old claim takes off the contributions and what the fund added**, whole, the loan recovered from it included, because the old system charged the claim to the member's own account. A claim counts as paid when it is approved or has an amount
   paid. One that is neither, one whose amounts do not agree, and one of another fund is listed, and nothing is taken off.
4. **What was deducted after a claim counts too.** If somebody was paid everything years ago and went on contributing, the balance is what was deducted in all less what was paid in all.
5. **A month missing for everybody counts as not deducted**, so the member still owes it. October 2024 of IPPIS is one. The missing months are at the head of the list.
6. **A loan the old register says is `STOP` is listed and not brought in.** One of a retired member (`RTD`) is brought in and listed.
7. **Two cases of the same monthly amount one after the other** are two loans once the first has its full number of months.
8. **Deductions match a loan's monthly amount within 2 kobo.**

Others:

- The rows of one member's NAVIP claim with several beneficiaries are one claim.
- A person whose own account is among the balances cannot approve them. This is the rule Open Balance already had; with everybody's balance in the batch it matters more, for an approver who is a member.
- A page opened before somebody else added an account cannot approve; it has to be loaded again.
- One posting holds 65,000 lines, so a fund with over 64,000 balances is refused in words. NAVIP or the Dependant Fund alone, with some 42,000, fits. Contributions of everybody and car loans in one fund may not.
- `Loans` is no longer among the old records the list says stay behind.

## What could not be told, and is left out

| What | What happens |
|---|---|
| What was lent for the car loans the Navy's payroll took with falling amounts | No loan. The count and the sum are in the list |
| A run of deductions that was already going when the history begins, and is not in the register | Listed, not brought in |
| A claim whose own amounts do not agree, or of a fund that is neither NAVIP nor the Dependant Fund | Listed, nothing taken off |
| A pay code nobody has set up, or a loan type without a rate for the day | Everything that needs it waits, and the list says where to set it up |

## What it does to an existing database

- The migration adds columns to `opening_balances` and `opening_balance_lines`, and two tables, `opening_hands` and `opening_loans`. Every batch that is there becomes `origin = file` and behaves as before. Nothing is worked out again. On a database with a batch that waited, up, down and up gave back exactly what was there.
- The load changes nothing without a history file in the folder, except that old claims now come in when `import:read` has been run again.
- **A folder made by the earlier version has to be read again**, for the loan register and the old claims. The restored old database is needed for that.

## Tests that said an old rule

| Test | Now |
|---|---|
| `tests/db/old-books.test.js` | 13 kinds of old record stay behind, not 14: loans are brought in |
| `tests/db/settle.test.js` | `opening_loans` is in the list of tables with a member, and a waiting loan goes with a member who is joined to another |
| `tests/db/old-books-blank.test.js` | It takes back what came after its own migration first. The next one is `20270101_250200` now |
| `tests/import/read.test.js` | The four tables more, and that only persons with a loan are read |

## Checks

| Check | Output |
|---|---|
| `npm run check` | no problems |
| `npm test` | 169 pass, 0 fail |
| `npm run test:db` | 445 tests: 442 pass, 0 fail, 3 skipped, as on `main` (no MariaDB client on this machine) |
| `npm run test:import`, against SQL Server 2022 | 3 pass: every column and row of the new tables as it stands, and no person without a loan |
| `npm run guide:check` | 15 chapters, 116 pictures, none to retake |
| `npm run test:speed:opening` | below |
| `npm run test:speed:import`, `test:speed:loans` | 15,018 students loaded in 5.4 s; every page of loans under a second |
| The migration on a database with a batch that waited | down gives back what was there, up again is the same |
| The demo's own walkthrough, all runs | 37 of 37 pass |

**A speed run** makes 2,394,000 rows for 42,000 people and knows each balance and loan beforehand. Contributions, loans, members and the unnamed sum came out equal to the kobo:

| | |
|---|---|
| Tried, loaded, loaded again | 45 s, 54 s, 39 s |
| Most memory | 585 MB |
| Open Balance while it waits | 0.5 to 0.7 s |
| Approved: NAVIP, the loans, the Dependant Fund | 5.6 s, 16.9 s, 2.7 s |
| `ledger:check` and `loans:check` after it | 1.2 s, no problems |

**The 17 walkthroughs**, each on a database and port of its own:

| Walkthrough | Passed | Seconds | | Walkthrough | Passed | Seconds |
|---|---|---|---|---|---|---|
| access | 222 | 135 | | payroll | 89 | 52 |
| claims | 79 | 71 | | profile | 179 | 61 |
| demo | 56 | 111 | | school | 59 | 47 |
| installable | all | 50 | | school-money | 67 | 66 |
| investments | 65 | 80 | | security | 259 | 279 |
| ledger | 142 | 93 | | statements | 106 | 32 |
| loans | 109 | 111 | | static-tables | 863 | 99 |
| members | 86 | 69 | | system-admin | 326 | 125 |
| names | 370 | 199 | | | | |

None failed. Three ran side by side on four processors when `security` took 279 seconds. It has to listen on the machine's network address: with `HOST=127.0.0.1` in `.env` it cannot finish, so it was run with `HOST=0.0.0.0`.

**After the approval on a fresh database** `ledger:check`, `loans:check` and `claims:check` agree and a member's page has the balance, the loans and the old claim (`tests/db/opening-load.test.js`). In the browser, the loans
walkthrough has a new lane, `brought`: the office adds its bank, takes it out and adds it again; neither that person nor somebody with an old page can approve; another person approves on a phone; then the member's page, the loan register and
the contributions page are opened.

**Looked at beside the demo.** Open Balance while it waits (desktop and phone, light and dark) is the same as in the demo. A member's Contributions and Loans, the Loan Register and Contribution Generated were looked at on a desktop, light.
They show the opening figures rightly. This work did not change those four, and they differ from the demo where they already did: the filters stand above the tiles on the Loan Register, and a member's loans have other columns.

## Not verified

- **The real files.** How many loans need a look, how many numbers are no member's, and whether the totals agree with the old books is for the first `import:try` to show.
- **A file exported by another program than Excel or MySQL.** Made-up files had the shapes of the brief.
- **The time on the office's own server.** The figures above are of this machine, with the database in memory.

## The administrator's check, 01/01/2027

I read the money code, ran every check again, and then tried the load on the real files, on a practice database made and dropped for it.
Counts alone are here; the figures went to the owner. It found what made-up rows could not, and I put it right on this branch:

| Found | Now |
|---|---|
| Payroll divided 8,760 loan deductions beyond the kobo (nearly all of 2011, 22 of IPPIS in 2024). They were left out, so a running loan had a month too few | A loan's deduction is taken to the nearest kobo and counted in the head of the list. A contribution is still never rounded; none is written so |
| Payroll deducts many loans in whole naira (17,667.00 for 17,666.67), and the register's loan was not recognised | A loan's monthly amount and the deduction may be a naira apart |
| Car loans were lent at 4% until 2022 and at 6% from January 2023, whatever the old books say: 97 of the 100 of January 2022 agree with 4% to the kobo | The two rates are entered on Loan Type with those days (runbook, step B). The amount worked back may be at another rate of the type |
| 62,076 rows in Loans to Look At, nearly all of them the Navy's payroll's car deductions that change every month | 1,571. What could be no loan is counted in one line, **Deductions With No Loan**; only an unfinished run of the last two years is listed |

What the real files said: 42,198 balances in NAVIP, 40,174 in the Dependant Fund, and 1,060 loans, of which some 440 are still deducted, about as
many as IPPIS has in that month. The old backup holds **no claim at all**, so working choices 3 and 4 touch nobody. 25 loans of the old register
have no date and are listed. The Navy's payroll ends in October 2026 and the load rightly refused a later first day. 37 seconds.

Two things are for the owner: the members who stopped contributing years ago and may have been paid without a record, and the loans whose deductions
stopped before the end (610, of which 249 lack one or two months). IPPIS has nothing for October 2024 and much too little for July 2024 (see below).

### The owner's answers, 01/01/2027, and `settled.xlsx`

Both as recommended: everybody's contributions come in and the accounts office marks who was paid already; a loan whose deductions stopped is still owed, and
the office looks the list through. There was no way to mark either: Take Out on Open Balance is for the lines the office added itself. So the load now writes
`settled.xlsx` into the folder, reads it back with the office's Yes, and leaves those out (`scripts/import/history/settled.js`; runbook, step E). No page,
no table and no migration. Tested in `tests/db/opening-load.test.js`, figures by hand.

A balance marked as paid leaves no claim behind, since nobody knows its date or amount: if such a person ever applies, the contribution account at nothing is
what tells the approver.

### The two lost months of IPPIS

The owner says what is not in payroll's database can hardly be had any more. The loans themselves say what happened: car loans that ran through July and
October 2024 without a record in either ended after exactly 24 calendar months, like the others, so payroll took them as deducted. `--lost 07/2024,10/2024`
counts such a month for a loan deducted in the month before and in the month after it. It lessens what members owe, so it is off until the owner agrees.
On the real files it would touch some 98 loans, about 70 of which would then be repaid in full.
