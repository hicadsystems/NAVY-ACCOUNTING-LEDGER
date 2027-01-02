# The payroll login

The ledger reads its members and the months payroll has published from payroll's own databases, with a login that may read
named columns and do nothing else: 102 of the central database and 34 of each class database, 272 grants for all six. It is set up once, by the two people
who look after the two servers. No real payroll has been connected yet. The steps below were followed against the payroll app itself, run with made-up people
(`npm run payroll:rehearsal`, `docs/reports/WP6R.md`): every grant was taken and the four questions of step 5 were refused.

## What the login may do

- Read the columns listed in `src/modules/payroll-source/payroll.columns.js`: the people, their children, next of kin and
  spouses, the classes, the lists that say what payroll's codes stand for (ranks, statuses, exit types, commands, units, relationships), and the times
  payroll's packages were applied and went live; and for the months, what was published, the pay codes, and
  each class's period, pay history, working month, net pay and IPPIS lines.
- Not the sign-in columns of the same table (`password`, `token`, `reset_hash`, `reset_expires_at`,
  `password_changed_at`, `force_change`), not write, and not any other database.

The app never asks for more: it names each column, reads inside a read-only transaction, and `npm run check` fails on a
`SELECT *` or a sign-in column in that code.

## Set it up

1. **Ask payroll's administrator for the class databases**: `SELECT classcode, db_name FROM py_payrollclass` on the central one.
   Class 1 is normally in the central database itself.

2. **Print the SQL** (this connects to nothing). Name every class database that is not the central one in `--classes`: a class left
   out cannot be taken in, and the Months page says so. `--host` is the address the ledger's server comes from; add `--tls` when the
   two are on different machines.

   ```bash
   npm run -s payroll:grants -- --database <payroll's central database> --classes <db2>,<db3>,<db4>,<db5>,<db6> --host <ledger server's address> --tls > grants.sql
   ```

3. **Payroll's administrator** reads it, puts a long random password in place of `<a long random password>`, and runs it on
   payroll's server as an account that may create users:

   ```bash
   mysql --force < grants.sql
   ```

   `--force` goes on after an error. **Errors 1054 (unknown column) and 1146 (table doesn't exist) are expected** for what that
   payroll does not have; every other error is not. The payroll whose structure we hold (MySQL 9.4, 135 tables) gives none. The last lines show what the login ended up with. Keep them, and delete
   the file: it holds the password.

4. **The ledger's administrator** puts the login in the ledger's `.env` and starts the app again:

   | Setting | Value |
   |---|---|
   | `PAYROLL_DB_HOST`, `PAYROLL_DB_PORT` | Payroll's server |
   | `PAYROLL_DB_NAME` | Payroll's central database |
   | `PAYROLL_DB_USER`, `PAYROLL_DB_PASSWORD` | The new login. Never payroll's own, and never the ledger's |
   | `PAYROLL_DB_TLS` | `true` when it goes over a network |
   | `PAYROLL_DB_TLS_CA` | The CA file, when the server's certificate is not a public one |
   | `PAYROLL_DB_TIMEOUT_SECONDS` | How long one question may take (60) |

5. **Prove it before the first refresh**, signed in as the new login. Each of these must be refused:

   ```sql
   SELECT password FROM hr_employees LIMIT 1;
   SELECT * FROM hr_employees LIMIT 1;
   UPDATE hr_employees SET Surname = Surname LIMIT 1;
   DELETE FROM sync_publications LIMIT 1;
   ```

6. **The first refresh.** Start it by hand (`POST /api/members/refresh`, or its page when there is one) and read what it says
   was not sent, and its notices, before trusting the list. Afterwards the nightly run does it (`npm run cron:daily`).

A login made before the payroll months were built has the members' columns only: print the SQL again with `--classes` and run
it. What is there already is not harmed. The same goes for a login made before 31/12/2026, which may not read the `Status` of the pay codes: until it may,
Pay Codes lists every code, in use or not. The months do not depend on it.

## The first real month

The names and types are those of payroll's own structure, and a rehearsal with made-up people held (`docs/reports/WP6R.md`), but no real record
was ever read (`docs/legacy/payroll.md` 14). Do the first month with one small class, with
somebody who knows that class's payroll beside you, and **post nothing until each of these is answered**.

1. **Is anything published?** On Payroll, Months press **Look at Payroll** for the last month. If every class says it is not
   published, ask whether Payslip Sync is in use at all: the ledger takes only what `sync_publications` says is published.
2. **Is it the right data?** Some offices may still run the old SQL Server payroll. Ask which system the online copy came from.
3. **What is missing?** A table or column the page says is not there: either the grants, or a name that differs in the real payroll.
   A name is put right in `payroll.columns.js`, and the grants are printed again.
4. **Take the month in. Do not send it.** On its page compare with payroll's own reports for that class and month: the number
   of staff, the net pay, and the total of one deduction. The page says whether the first two agree.
5. **The amounts.** Look for lines held out for having more than two decimals, or for coming to less than zero. Many of either means
   the columns do not hold what we think.
6. **Who has no member?** A long list means the members were not refreshed first, or numbers are written in another way.
7. **Leavers.** Payroll keeps the last deductions of people who left, in the working month and in every history month after. They are under
   **Left Out** as **Not Paid in This Month** and are never posted. Pick two people who left lately and see that they are there. If somebody who was paid
   is among them, stop: their net pay is not where we read it.
8. **An amount by the year.** In the rehearsal, a deduction typed as a yearly amount grew every month (2,110.00, then 4,220.00). Take one member with such a
   deduction and lay two of their payslips beside each other before anything is posted (`docs/reports/WP6R.md`, for the owner).
9. **The pay codes.** Two people match each code that is for a fund, once, whichever way its amounts come. Ask payroll what each
   one is; never go by its name alone. NAVIP and Dependant Fund may be Inactive in payroll until the month they are collected: press **Show Inactive Codes** to match them before it.
   - **Once a year.** On Fund Type, two funds are changed by hand: **NAVIP** and the **Dependant Fund** to **Once a Year**, usually expected from **June**, from the year the ledger starts in.
     Every other fund, and these until somebody changes them, stays Every Month: the migration guesses nothing. Do it before the first month with a contribution is sent.
   - **Arrears.** PR317 (NAVIP) and PR315 (Dependant Fund) are matched as arrears of their fund. The form proposes it from the name, so look at it when payroll's name for the code does not say so.
   - **The amounts.** On Pay Per-Rank, the amounts of these two funds are each for a whole year, and those of the month the money is collected in apply. Have them approved from that month or
     an earlier one before it is closed: a set cannot begin in a closed month. Without them everybody collected from is shown as Over.
   - **The first month after a collection**, look at the top of each class's month before sending it: "have been collected from already in" means the code was left Active in payroll.
10. **IPPIS.** Read each fund's code on Pay Codes: **From IPPIS** is payroll's own word, class by class, and decides which amount is posted: IPPIS's when it says Yes, and the Navy's in every other case, an empty one too, and where IPPIS has nothing for a person. Have payroll confirm it for
    every code of a fund before anything is sent. A month says how many of its IPPIS amounts are the Navy's own because IPPIS has none: many of them mean the Yes or No, or the import, is wrong. Ask where IPPIS is imported. If online, the next package may overwrite it. Compare its total with the schedule, and its number of people
    with the file: the import leaves out whoever it does not find in the class and gives only their number.
11. **Then** send it, have it approved by somebody else, look at the documents of each fund, and run `npm run ledger:check`.

A person moved to another class takes every month they ever had along. That is no change while the amounts are the same, and the ledger does not call it one.

The next month, look at whether payroll changed the first one after it was posted: the Months page shows it after the daily run.

## When something goes wrong

A refresh, and the taking in of a month, change everything or nothing. Whatever is below, the members and the books stay as
they were.

| It says | Do |
|---|---|
| The payroll connection is not set up | `PAYROLL_DB_HOST`, `_NAME` and `_USER` are needed; start the app again after changing `.env` |
| Payroll refused the login | The password, or the address the login was made for (`--host`) |
| Payroll does not let this system read what it needs | Print the grants again and have them run again |
| Payroll could not be reached, or took too long | The network, the firewall, `PAYROLL_DB_TIMEOUT_SECONDS` |
| Payroll is applying a package | Wait and try again. If it never ends, a row of payroll's `sync_runs` was left without `finished_at`: that is for payroll's administrator |
| Payroll has a new package of this month that is not live yet | Payroll has prepared it and nobody has pressed Go live. What it says of the month is already the new package's, and its lines are still the old ones. Try again after Go live |
| Payroll was publishing while it was being read | Go live puts new tables in the place of the old ones. Try again in a moment |
| More than 5% would be marked as gone or left | Look at payroll first. If it is true, a person who may approve says to go on. The share is a setting (Personnel) |
| A payroll table “is not there, or this system may not read it” | The class database was not named in `--classes`, or the real payroll has another name for it |
| A month is changed or withdrawn by payroll | Look at what changed on the month's page, then reverse the month and take it in again |
| A refresh was cut off | Nothing was changed. Refresh again |

The server's log has the error's code beside the plain sentence. It never has the login or a value from payroll.

## A new column, a new password, taking it away

- **A column payroll has now, or a new one we want:** add it to `payroll.columns.js` (one about a person also to
  `src/modules/members/members.payroll.js`), print the grants again and run them. What is there already is not harmed.
- **A new password:** `ALTER USER ... IDENTIFIED BY ...` on payroll's server, then the ledger's `.env`, then start the app again.
- **To stop:** empty `PAYROLL_DB_HOST` and start the app again, then `DROP USER` on payroll's server. The members stay.

## In development

`npm run payroll:made-up` makes a payroll of invented people in payroll's own tables (read from its structure file), with a database for each class, beside the development database, with a login of its own. Never put
a real payroll database in a development `.env`.

`npm run payroll:rehearsal -- run` goes further: it runs the payroll app and its exporter themselves with made-up people and joins the ledger to them.
`docs/development/testing.md` says what it needs.
