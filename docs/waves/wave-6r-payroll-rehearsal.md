# WP6R: the real payroll run here, with made-up people

Branch `payroll-rehearsal`, from the latest `origin/main`. Migration block `17`. The owner's idea (29/12/2026): run NAVY-PAYROLL itself on this
machine with a few made-up people and join the ledger to it. WP10 (investments) works beside you: leave it alone.

## You have

- `docs/legacy/payroll-structure/hicaddata.sql`: the owner's export of payroll's central database: 135 tables, 24 procedures, no records.
  It came from MySQL 9.4. The class databases have the same tables; no pay-code, class or month list came with it.
- The payroll app: repository `hicadsystems/navy-payroll`, **read only**. If the exporter `hicadsystems/navy-payslip-sync` can be attached, read it
  too; if not, say so and go on. Nothing is ever pushed to either.
- `docs/legacy/payroll.md`, `docs/reports/WP6.md`, `docs/runbooks/payroll-login.md`, `src/modules/payroll-source`, `docs/decisions/Answers.md`, `docs/PLAN.md` 3 to 5, `CONVENTIONS.md`.

Compared already: every table and column `payroll.columns.js` reads was looked for, and `hr_employees.branch` was the only one found missing. Repeat it
properly, optional ones and the alternatives included.

## Rules

- Made-up people, made-up amounts. No real payroll server, no address, key or password from payroll's files; its mail and SMS settings stay empty
  and nothing is sent. Every database is on this machine and is dropped at the end.
- Payroll's code and procedures are run as they are. What stops them from running is written down and got round outside them, never changed in them.
- The ledger reads payroll only with the login `npm run payroll:grants` makes.

## Do

1. **Set it up** as a script that can be run again (`scripts/dev/`): the central database and five class databases from the structure; the lists payroll
   needs, made from what its code and procedures expect; about ten people in each class, among them an officer, a rating, somebody on contract, a
   leaver, one who changes class, two with alike names, children, a spouse, next of kin; pay codes `BP`, `BT`, `PR`, `PL`, `PT`, `FP`, two of them for funds and one that
   comes through IPPIS. The structure file is never changed.
2. **Run payroll's own month** for two months: the app's steps in their order (its pages or routes; its procedures in the order the app calls them where a page
   cannot be used), to month-end. Then publish as the online payroll does. If the exporter is not to be had, make the package as payroll's own documents and
   receiving code say, and state which part was not the real one.
3. **Join the ledger:** print the grants, run them, prove the four refusals of the runbook; Refresh From Payroll; Look at Payroll; take each class's month in, for
   Navy and for IPPIS; match the codes; send; approve; the statements and `ledger:check`. Compare by hand: each member's deduction in payroll, the line, the
   posting, the balance; the staff count and net pay payroll published.
4. **What goes wrong in life:** payroll changes a published month and publishes again; withdraws one; a person moves class between months; a leaver's old rows; a
   deduction of nought; an amount with a third decimal; the IPPIS import that skips a person; a class with nothing published; the ledger reading while payroll applies a package.
5. **Put right in the ledger** whatever differs from the real structure or behaviour: names, types, meanings (`Title` as rank, `payrollclass`, statuses, exit types, dates as
   `YYYYMMDD` text, the month columns). Bring the made-up payroll the tests use (`scripts/dev/made-up-payroll*.js`) to the real definitions, so that the tests stand on them for good.
   A `branch` that is not there is not asked for.
6. **Which account of a fund a month debits (F7) is not yours to settle:** leave it as built.

## Tests and finish

All walkthroughs, unit and database tests pass; a failure is traced, never just run again. `docs/reports/WP6R.md`: what was run and how to run it again, the comparison table by hand, every difference found and what was done, what in payroll itself looks wrong (for the owner; nothing is changed there), what
was not the real thing, and what still can only be seen on the server. Update `docs/legacy/payroll.md` and the runbook. Commit and push often. One message to the administrator when done or truly blocked, then stop.
