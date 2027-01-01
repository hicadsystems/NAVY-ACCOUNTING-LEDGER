# WP11B: members' balances and running loans, from payroll's history

Branch `opening-from-payroll`, from `main`. Migrations `20270101_250200` onwards, if any are needed. Opus, high.
Read first: `CONVENTIONS.md`, `docs/ADMIN.md`, `docs/PLAN.md` sections 7 to 10 (every row of 31/12/2026 and 01/01/2027), `docs/reports/WP11A.md`,
`docs/runbooks/old-records.md`, `scripts/import/` whole, `src/modules/opening/`, `loans.work.js` and `loans.api.js` (`bringIn`), `claims/bring-in.js`.

**You never see a real record.** The real files stay with the administrator, who runs your work on them. Everything here is built and tested on made-up rows.

## What it does

One more part of the old-records load: from payroll's history, what each member has in NAVIP and the Dependant Fund, and what each still owes on loans,
entered as the opening figures, waiting for a second person. Nothing is posted by the load itself.

## The file

`payroll-history.xlsx`, or several `.csv`, in the same private folder as the other old records, with the columns of `scripts/import/payroll-history.sql`:
`payroll, paid_by, service_number, year, month, code, amount, payable, paid_to_date, initial_loan, months`. The workbook has a sheet for each payroll
class. It is about 90 MB with 2,000,000 rows, so it is read row by row, never whole, and the reading takes minutes at most and stays under 1 GB of memory.
Say rows read, never a row. Later months come as a second file of the same shape: files are read together.

What the real files are like (make your rows so):

1. **The same deduction is in several classes.** A member who changed class has the older months in each class's payroll. One member, code, year and month is
   one deduction, however often it is there. Where the copies differ, the one of the class the member was in last counts, and it is listed.
2. **From 2024 the same loan month can be in both `payroll` and `ippis`.** It is one deduction. Where the two differ, the `ippis` one counts, and it is counted in the list.
3. The heading of the first column may carry a leading `# `. IPPIS rows hold 7 columns; the last four are empty.
4. Service numbers are written with and without `/` and spaces. Match as the members' module does (`number_key`), old numbers of a member included.
5. A month may be missing for everybody (October 2024 of IPPIS is).
6. Contributions come once a year, in any month; NAVIP came twice in 2020 and both count. The 2026 Dependant Fund was not taken from one class: nothing is added.

## Contributions

- NAVIP is `PR308` + `PR317`; the Dependant Fund `PR305` + `PR315`. The fund of each code is what Pay Codes says, never a name written in the script.
- A member's balance is the sum of their deductions up to the month before the books begin, less what an old claim already paid them (`claims/bring-in.js` brings
  those in; the old claims are read as WP11A reads its tables). Never below nothing: one that would be is listed and brought in at nothing.
- A number that is no member here goes into **one sum for the fund**, never to a guess (owner, Q8). How many and how much is in the list.

## Loans

- Welfare `PL306` (`PL318`, `PL322` are of it), car `PL311` (`PL312`, `PL319`). The type is what Loan Type's pay codes say.
- As the old system (`docs/PLAN.md` section 10): 24 months, interest once on the whole at the type's rate in force when it was lent. The months and the rate are read
  from Loan Type, not written in the script. Monthly amount = (loan + interest) / 24; what is owed = (24 less the months deducted) times the monthly amount.
- **A loan in the old register** (`pf_LoanRegisters`, status 9, not `STOP`): its amount, its date, its application number; the months deducted are counted in payroll's
  history at its monthly amount, and the register's own count is not used. Add the table to `import:read` by named columns.
- **A loan only payroll knows**: a run of `ippis` deductions of one amount, a gap of up to two months allowed. Its loan amount is worked back from 24 times the
  monthly amount and the rate; when that is not a whole number of hundreds, it is still brought in and listed to be looked at. It starts with the first month of the run.
- Only loans with something left are brought in. One whose deductions stopped early still owes what is left, as in the old system, and is listed.
- A run that started before the history's first month of that source, and is not in the register, cannot be dated: listed, not brought in.
- **`PL311` of `payroll` with amounts that fall every month and no amount lent** is the car loan to payroll, but nothing says what was lent. No loan is made up. Count the
  members and the sum in the list.
- Through `loans.work.js` `bringIn`, posting nothing.

## The opening figures

- Entered on Open Balance for each fund as a batch that waits for a second person: each member's contribution and loan, the one sum for the unnamed, and the
  fund's own balance as what is left, so that it balances. **Banks, investments and what else is owed are not in it**: the page lets the office add them, and the
  fund's own balance follows. If Open Balance cannot hold some 40,000 lines in a fund, say what it takes and do it within the module, in one transaction.
- The first day of the books is asked for (`--begins dd/mm/yyyy`), and the month before it must be in the files, or the load says which months are missing and stops.
- Run again it adds nothing. Run with a newer file, it replaces what still waits, and refuses once it is approved.

## Command and list

`import:try` and `import:load` take it in as one more file of `steps/`. Counts on the screen; names and amounts only in the Excel list in the folder, in the app's
Excel design, with a sheet each for contributions, loans, loans to look at, and numbers that are no member.

## Done when

- Made-up files with every case above, in `tests/`, and a speed test with 2,000,000 rows and 42,000 people.
- After approval on a fresh database `ledger:check`, `loans:check`, `claims:check` and `contributions` pages agree, and a member's page shows the balance and loan.
- The runbook tells the administrator each step. The pages that show an opening line have been looked at beside the approved demo.
- Every test, all 17 walkthroughs, `check` and `guide:check` pass.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. The report is `docs/reports/WP11B.md`: done, checks with output, working
choices, what it does to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step.
One message to the administrator when done or truly blocked, then stop.
