# NAVY ACCOUNTING LEDGER: Documentation

NAVY ACCOUNTING LEDGER is the Nigerian Navy's Non-Profit Funds accounting system: a browser application on a
Node/Express server with its own MySQL database, fed by NAVY-PAYROLL, which it reads and never writes. It keeps each fund's
books (documents, month-end and year-end, the trial balance and the statements), the members and their contributions from
payroll, loans, claims and NAVIP, investments and the School, on the base of sign-in, roles and privileges, the audit
trail, printouts, the User Guide and the installable web app. Every posting goes through one engine and is approved by a
second person.

## New to the project? Read in this order

1. [Development overview](development/README.md): what the project is and where things are.
2. [Local setup](development/setup.md): get it running on your machine.
3. [Architecture](development/architecture.md): how a request travels.
4. [How Money Moves](development/accounting.md): what each module posts, and the checks.
5. [Creating and Maintaining Modules](development/modules.md): build a feature from the database to the screen.
6. [Troubleshooting](runbooks/incident-troubleshooting.md): when something breaks, organised by what you see.

The technical guide and the runbooks are also built into one book, as a PDF and a Word file
([Technical Handbook](handbook/README.md)). `npm run docs:book` rebuilds it.

## Developer documentation

- [Development overview](development/README.md)
- [Local setup](development/setup.md)
- [Architecture](development/architecture.md)
- [How Money Moves](development/accounting.md): the posting engine, what each module posts, the checks, the daily jobs
- [Creating and Maintaining Modules](development/modules.md)
- [Frontend](development/frontend.md): how screens are served, CSS, icons, the installable app
- [Database and migrations](development/database.md)
- [Testing and checks](development/testing.md)
- [Coding conventions](../CONVENTIONS.md)

## Runbooks

- [Runbook index](runbooks/README.md)
- [Troubleshooting](runbooks/incident-troubleshooting.md)
- [Deployment](runbooks/deployment.md)
- [Migrations](runbooks/migrations.md)
- [Database recovery](runbooks/database-recovery.md)
- [Uploads and storage](runbooks/storage-and-uploads.md)
- [Keys, mail and backups](runbooks/keys-mail-and-backups.md)
- [The payroll login](runbooks/payroll-login.md)
- [The old records](runbooks/old-records.md)

## Project reference

- [Project overview and quick start](../README.md)
- [Project plan](PLAN.md)
- [Approved design](design/README.md)
- [Administrator guide](ADMIN.md)
- [Open questions](OPEN-QUESTIONS.md)
- [The User Guide's chapters](manual/README.md)
