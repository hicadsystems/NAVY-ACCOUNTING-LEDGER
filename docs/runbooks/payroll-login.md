# The payroll login

The ledger reads its members from payroll's own database, once a day, with a login that may read 41 named columns and do
nothing else. It is set up once, by the two people who look after the two servers. No real payroll has been connected yet:
everything here was tried against a made-up payroll only.

## What the login may do

- Read the columns listed in `src/modules/payroll-source/payroll.columns.js`: the people, their children, next of kin and
  spouses, the names of the classes, and the times payroll's packages were applied.
- Not the sign-in columns of the same table (`password`, `token`, `reset_hash`, `reset_expires_at`,
  `password_changed_at`), not pay, not write, and not any other database.

The app never asks for more: it names each column, reads inside a read-only transaction, and `npm run check` fails on a
`SELECT *` or a sign-in column in that code.

## Set it up

1. **Print the SQL** (this connects to nothing). `--host` is the address the ledger's server comes from; add `--tls` when the
   two are on different machines.

   ```bash
   npm run -s payroll:grants -- --database <payroll's central database> --host <ledger server's address> --tls > grants.sql
   ```

2. **Payroll's administrator** reads it, puts a long random password in place of `<a long random password>`, and runs it on
   payroll's server as an account that may create users:

   ```bash
   mysql --force < grants.sql
   ```

   `--force` goes on after an error. **Errors 1054 (unknown column) and 1146 (table doesn't exist) are expected** for what that
   payroll does not have; every other error is not. The last lines show what the login ended up with. Keep them, and delete
   the file: it holds the password.

3. **The ledger's administrator** puts the login in the ledger's `.env` and starts the app again:

   | Setting | Value |
   |---|---|
   | `PAYROLL_DB_HOST`, `PAYROLL_DB_PORT` | Payroll's server |
   | `PAYROLL_DB_NAME` | Payroll's central database |
   | `PAYROLL_DB_USER`, `PAYROLL_DB_PASSWORD` | The new login. Never payroll's own, and never the ledger's |
   | `PAYROLL_DB_TLS` | `true` when it goes over a network |
   | `PAYROLL_DB_TLS_CA` | The CA file, when the server's certificate is not a public one |
   | `PAYROLL_DB_TIMEOUT_SECONDS` | How long one question may take (60) |

4. **Prove it before the first refresh**, signed in as the new login. Each of these must be refused:

   ```sql
   SELECT password FROM hr_employees LIMIT 1;
   SELECT * FROM hr_employees LIMIT 1;
   UPDATE hr_employees SET Surname = Surname LIMIT 1;
   ```

5. **The first refresh.** Start it by hand (`POST /api/members/refresh`, or its page when there is one) and read what it says
   was not sent, and its notices, before trusting the list. Afterwards the nightly run does it (`npm run cron:daily`).

## When something goes wrong

A refresh changes everything or nothing. Whatever is below, the members stay as the last good refresh left them.

| It says | Do |
|---|---|
| The payroll connection is not set up | `PAYROLL_DB_HOST`, `_NAME` and `_USER` are needed; start the app again after changing `.env` |
| Payroll refused the login | The password, or the address the login was made for (`--host`) |
| Payroll does not let this system read what it needs | Print the grants again and have them run again |
| Payroll could not be reached, or took too long | The network, the firewall, `PAYROLL_DB_TIMEOUT_SECONDS` |
| Payroll is applying a package | Wait and refresh again. If it never ends, a row of payroll's `sync_runs` was left without `finished_at`: that is for payroll's administrator |
| More than 5% would be marked as gone or left | Look at payroll first. If it is true, a person who may approve says to go on. The share is a setting (Personnel) |
| A refresh was cut off | Nothing was changed. Refresh again |

The server's log has the error's code beside the plain sentence. It never has the login or a value from payroll.

## A new column, a new password, taking it away

- **A column payroll has now, or a new one we want:** add it to `payroll.columns.js` and to
  `src/modules/members/members.payroll.js`, print the grants again and run them. What is there already is not harmed.
- **A new password:** `ALTER USER ... IDENTIFIED BY ...` on payroll's server, then the ledger's `.env`, then start the app again.
- **To stop:** empty `PAYROLL_DB_HOST` and start the app again, then `DROP USER` on payroll's server. The members stay.

## In development

`npm run payroll:made-up` makes a payroll of invented people beside the development database, with a login of its own. Never put
a real payroll database in a development `.env`.
