# Testing and Checks

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:db` | The money rules and the accounting routes against a real MySQL |
| `npm run test:speed` | How fast the accounting pages answer with 200,000 journal lines |
| `npm run test:speed:members` | A refresh of 30,000 members, and how fast their pages answer |
| `npm run ledger:check` | Every balance worked out again from the journal of the database in `.env` |
| `npm run check` | The code rules a machine can hold the project to |
| `npm run test:speed:statements` | How fast the balance sheet and the surplus and deficit answer with 200,000 lines and 30,000 members' accounts |
| `npm run test:speed:investments` | How fast the Investment Register answers with 5,000 investments |
| `npm run investments:check` | The Investment Register against the ledger's investment accounts, in the database of `.env` |
| `npm run test:speed:opening` | How long the load takes to work out the balances and loans of 42,000 people from 2,000,000 rows of payroll's history, its memory, and how fast Open Balance answers and approves |
| `npm run test:speed:loans` | How fast Loan Processing answers with 5,000 loans and 15,000 deductions |
| `npm run loans:check` | The loan register against the members' loan accounts, in the database of `.env` |
| `npm run test:speed:school` | How fast the School answers with 5,000 students beside 30,000 members, an upload of 5,000 rows, the whole roll on paper and in Excel |
| `npm run test:speed:school-money` | 5,000 students charged in one move, money held paying the next charge, a school's payment file and claims for 500; a move over 10 seconds or a page over a second fails it |
| `npm run test:speed:claims` | How fast Claim Processing and Navip answer with 5,000 claims and 2,500 NAVIP records; a page over a second fails it |
| `npm run test:speed:import` | 15,000 made-up students of the old books beside 30,000 members, tried, loaded and loaded again; each over five minutes fails it |
| `npm run test:import` | `import:read` against a SQL Server holding made-up old books in the old database's structure; without a server it says so and skips |
| `npm run school:check` | The School's records against its accounts in the ledger, in the database of `.env` |
| `npm run claims:check` | The paid claims against their documents, and the loans settled from claims, in the database of `.env` |
| `npm run guide:check` | The User Guide's chapters and pictures |
| `node tests/e2e/<name>-walkthrough.js` | A walkthrough of the running app in a browser |

A failing test is reported, never skipped, loosened or deleted.

## Unit tests

`npm test` runs `tests/unit/*.test.js` with Node's own test runner. It needs no database and no server. The tests
cover the money and period helpers, the Excel helper, the settings rules, the encryption and backup archive, the
request header and confirmation guards, and mail. **Every money rule has a test** with
figures worked out by hand in the test.
`printouts.test.js` fails when a printout is made without saying whose it is (`fund:` first in its data). `tests/db/pdf.js` reads
the words of a finished PDF for the database tests.

## Database tests

`npm run test:db` runs `tests/db/*.test.js`. Each file makes a database of its own beside the one in `.env`
(`<DB_NAME>_test_<name>`), runs the migrations in it and drops it at the end, so the files run side by side and the
database user must be allowed to create databases. The figures are worked out by hand in the tests.

- `engine.test.js`: the money rules, named by their numbers in the plan.
- `concurrency.test.js`: many postings, approvals and numbers at the same moment.
- `random.test.js`: thousands of random postings and reversals, compared with a plain addition kept beside them. It
  prints its seed; `SEED=<number> npm run test:db` repeats a run.
- `reading.test.js`: history, trial balance and the figures of the pages.
- `documents.test.js`, `setup.test.js`: documents, month-end, opening balances, funds and the chart through the real
  routes.
- `nightly.test.js`: the nightly check, fund by fund, and the Dashboard showing what it found.
- `backup.test.js`: a database with funds, months, requests, openings and postings backed up, restored and compared row
  for row, then `ledger:check` on the copy, for every pair of MySQL's and MariaDB's clients. It looks for them on the
  PATH; `TEST_MYSQL_BIN` and `TEST_MARIADB_BIN` name other folders. A client that is not found is skipped by name.
- `members-refresh.test.js`: every case of the refresh, against a second database (a made-up payroll) read with the granted
  login: `open('name', { payroll: true })` of the harness gives any test one.
- `settle.test.js`, `beneficiaries.test.js`, `contributions.test.js`, `contributions-due.test.js`, `member-links.test.js`: settling a number, beneficiaries,
  what was due against what came, and what hangs on a member elsewhere (users, opening balances, own-record refusals).
- The made-up payroll has payroll's own tables: `scripts/dev/payroll-structure.js` reads their definitions from
  `docs/legacy/payroll-structure/hicaddata.sql`. A name, type or key that payroll does not have cannot be used in a test by mistake. Payroll keeps the name of
  a class database in 45 characters, so keep `DB_NAME` and the names given to `open()` short.
- `payroll-read.test.js`: a month read from made-up class databases with the granted login: published, withdrawn, being applied,
  republished during the read, a table or column missing, payroll slow or away.
- `payroll-ippis-or-navy.test.js`: whether payroll says Yes to IPPIS for a code deciding which amount counts, in every case, with figures by hand.
- `payroll-codes-in-use.test.js`: codes payroll has switched off. Which are on Pay Codes, and that money collected before counts whatever the code says now.
- `payroll-old-months.test.js`: the migrations to one month for a class, up, down and up again on a database with rows, posted ones among them.
- `contributions-year.test.js` (in `tests/unit` and `tests/db`), `payroll-year.test.js`, `collections-migration.test.js`: a fund collected once a year. Which month was the collection, the year added up
  against the amount, a second collection before it is approved, arrears, a stray line, and the migration with rows in the tables; figures by hand.
- `payroll.test.js`: pay codes, matching, posting, supplements, changes and reversals, with figures by hand; two approvals at
  once; the connection cut half way through an approval.
- `investments.test.js`: placing, interest, maturity and dividends with figures by hand, each reversed; two approvals at once; a
  closed month; the check against the ledger.
- `loans.test.js`, `loans-payroll.test.js`, `loans-reports.test.js`, `loans-migration.test.js`: applying, paying, repaying and reversing with figures by hand; what payroll
  deducts, short, over and for two loans; claims; the reports; the check against the ledger; the migrations up, down and up on a database with rows.
- `loans-refunds.test.js`: money above what is owed, refunded by cheque, with figures by hand.
- `claims.test.js`: claims and NAVIP over the real routes: the three claim types, the schedule and its 12%, beneficiaries' shares, loans settled from
  a claim in its own fund and in another, payment, reversal, the check against the ledger; figures by hand.
- `school.test.js`: the School's records: schools, classes, fees, students with their parents, the upload and To Link.
- `school-money.test.js`, `school-held.test.js`, `school-claim-used.test.js`: terms, payments and claims, money held paying the next charge, and a claim
  used up, over the real routes with figures by hand; `school-held-migration.test.js` and `school-claim-used-migration.test.js` their migrations on a
  database with money in it.
- `statements.test.js`, `statements-demo.test.js`: the balance sheet and the surplus and deficit, by hand and over the demo books, each held against
  the trial balance.
- `year-end.test.js`, `year-end-whole.test.js`, `year-end-migration.test.js`: closing a year, with investments and payroll in it, and the migration.
- `old-books.test.js`, `old-books-blank.test.js`, `old-books-differs.test.js`: the load of the old books from made-up files (`tests/fixtures/old-books.js`):
  tried, loaded, loaded again, what they leave blank, and what stops a load.
- `opening-history.test.js`, `opening-load.test.js`: members' balances and running loans worked out from payroll's history, what the office adds, and the
  approval; figures by hand.
- `members-guard.test.js`: every route of the app that is not a GET is called, and none changes a member.
- `guards.test.js`: every route refuses without the privilege, for the wrong fund and for a locked session.

`npm run test:speed` fills a database of its own with 100,000 entries, times every accounting page and fails when one
takes over a second. `npm run test:speed:members` does the same with 30,000 members (a refresh over a minute fails it).
`npm run test:speed:payroll` takes in and approves one month of 30,000 members and 200,000 lines (about two minutes in all) and fails
when either takes over a minute or a page over a second.
`node tests/speed/payroll-speed.js --yearly` does it in two funds of once a year whose year was collected already, so that all 30,000 are collected from twice.
`npm run test:speed:investments` asks every page of the register with 5,000 investments and 16,000 events, and fails when one takes over a second.
`npm run test:speed:loans` asks every page of loans with 5,000 loans and 15,000 deductions, approves a payroll month of 2,500 of them, and fails when a page takes over a second.
`npm run test:speed -- --plans` also prints how MySQL answers each query.

## The payroll rehearsal

`npm run payroll:rehearsal -- run` runs the payroll app itself with made-up people through two months in six classes, publishes them with its own exporter, joins
the ledger to it, and tries what goes wrong in life. The IPPIS file
also holds a pay code payroll says comes from the Navy, so that a deduction in both places, and one only in the wrong place, are seen to be held out. It takes well under a minute, prints every check and fails when one does not hold. `setup` only makes the two payrolls; `drop` takes
databases, logins, keys and packages away again.

It needs, all on this machine:

- a clone of the payroll app beside this repository (`../hicadsystems/navy-payroll`) and of its exporter (`../navy-payslip-sync`), each after `npm install`;
  `REHEARSAL_PAYROLL` and `REHEARSAL_EXPORTER` name other folders;
- **two** MySQL 8 servers, since the office and the online payroll have databases of the same names: `REHEARSAL_OFFICE` (127.0.0.1:3307) and `REHEARSAL_ONLINE`
  (127.0.0.1:3306), with a login that may make databases (`REHEARSAL_DB_USER`, `REHEARSAL_DB_PASSWORD`; root without a password). The office's one must take
  table names in any case, as MySQL on Windows does (`--lower-case-table-names=1` when it is first made): the payroll app writes some of them two ways;
- `.env` of this repository for the ledger's own database server.

It refuses a server that is not on this machine, and one that holds a payroll it did not make. No mail or SMS setting is given to the app.

## `npm run check`

`scripts/check.js` reads every file Git tracks or would track, prints each breach as `file:line` and exits 1 when
there is one. Comments are ignored by the code rules.

| Rule | Looks at | Fails on |
|---|---|---|
| `sql` | `.sql` files, and JavaScript in `src/`, `scripts/` and `migrate.js` | Creating or altering a stored procedure, function, trigger or view; `DELIMITER`; `CALL` |
| `generated` | As `sql` | A generated column, in its long or short form |
| `money` | Money code | `parseFloat`, `Number(`, `toFixed` |
| `ledger` | `src/` and `scripts/`, outside `src/modules/ledger` | A ledger table named: every module posts and reads through `ledger.api.js` |
| `payroll` | `src/`, `scripts/` and `migrate.js` | The payroll connection opened anywhere but `payroll.db.js`; `SELECT *`, a sign-in column or a write in that module; the members' tables written anywhere but `members.refresh.repo.js` |
| `money` | `src/` and `migrate.js` | `decimalNumbers: true` |
| `colour` | `public/` (not `choices.js`, `output.css` or `icons.svg`) | A hex colour or white. The theme colour `meta` tags are exempt |
| `inline` | Pages and templates, and JavaScript in `public/js/` and `src/` | An inline event handler, or a `<script>` without `src` |
| `secrets` | The lines the branch adds | A key, password or token written into a file |
| `commits` | The branch's commit messages | A co-author or session line; the words in `FORBIDDEN_WORDS` |
| `names` | Every text file and file name | A name from the system this app was made from. The plan, administrator guide, open questions, work briefs, reports and old-code map are exempt, and so are the three role names |

**Money code** is every module in `src/modules/` and every screen in `public/js/sections/` except those the script
lists as holding no money, the money helpers themselves, and any file in `src/` or `public/` that imports one. So a
new module is checked without anyone adding it.

## Walkthroughs

Playwright scripts in `tests/e2e/` that sign in and use the app as a person would. Playwright is not an npm
dependency: install it on the machine.

```bash
NODE_PATH=$(npm root -g) node tests/e2e/<name>-walkthrough.js
```

| Walkthrough | What it covers |
|---|---|
| `access-walkthrough.js` | Sign in, users, roles and privileges, the audit trail, the session lock, sign out |
| `system-admin-walkthrough.js` | The System Administration screens and Change Password |
| `static-tables-walkthrough.js` | The Static Tables |
| `ledger-walkthrough.js` | The accounting pages: documents, opening balances, a year closed with a surplus and one with nothing to post, the books, funds and chart, who may do what. It makes its own database and server |
| `installable-walkthrough.js` | Installing the app, the offline page, the update message |
| `members-walkthrough.js` | Personnel, the refresh and settling, beneficiaries, contributions, the account's member, Bank. It makes its own database, made-up payroll and server |
| `statements-walkthrough.js` | Reports, the balance sheet, the surplus and deficit, the accounts behind a figure. It makes its own database and server |
| `payroll-walkthrough.js` | Payroll months from taking in to reversing, IPPIS, months changed or withdrawn, pay codes, who may do what. It makes its own database, made-up payroll and server |
| `investments-walkthrough.js` | The Investment Register from placing to reversing, shares, a fund's accounts, printouts, who may do what. It makes its own database and server |
| `loans-walkthrough.js` | Loan Processing from the application to the last repayment: payments, payroll, the counter, refunds, stops, types and limits, uploads, reports, who may do what. It makes its own database, made-up payroll and server |
| `school-money-walkthrough.js` | The School's money: its accounts, a term, the schools' payment files, money held and claims. It makes its own database, made-up payroll and server |
| `claims-walkthrough.js` | Claim Processing and Navip: claim types, NAVIP records and the schedule, claims entered, approved, paid and reversed, reports, who may do what. It makes its own database, made-up payroll and server |
| `names-walkthrough.js` | The names, the menu and its order, the tabs and the sign-in page, as the approved demo has them. It makes its own database and server |
| `profile-walkthrough.js` | My Profile: the photo, phone and e-mail, two-step sign-in set up again, recovery codes, sessions. It makes its own database and can run beside the others |
| `school-walkthrough.js` | The School's records: students, linking parents, the upload, schools, fees and amounts, the reports, who may do what. It makes its own database, made-up payroll and server |
| `demo-walkthrough.js` | A quick pass through the whole app on the demo data |
| `security-walkthrough.js` | Two-step sign-in, lockout, Reset 2FA, the request header, start-up refusals, the daily run, backup and restore. It starts its own servers |

**Signing in.** Every account needs a code, so the walkthroughs use `scripts/dev/two-step.js`: it gives the accounts a
secret made at random for the run, using the database and key of `.env`, and refuses anything but a development
database.

**Read the header of the one you run**: it says what database and servers it needs and what it changes. Run it against
a throw-away database. Each prints its time and fails when it takes more than five minutes.

## Testing a module you built

Test in this order, so a failure says which layer is wrong:

1. **The API alone**: success, refused input (422), not found (404), no session (401) and a role without the
   privilege (403). [Creating and Maintaining Modules](modules.md#4-check-the-backend) has a script to copy.
2. **The audit trail**: each write left its `INSERT`, `UPDATE` or `DELETE`.
3. **The screen**: desktop (1440 px) and phone (390 px), light and dark.
4. **Each role**: full, partial and no access.

Never run a walkthrough or `migrate:fresh` against a database that matters.
