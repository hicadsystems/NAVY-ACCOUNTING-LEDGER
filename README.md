# NAVY ACCOUNTING LEDGER

The fund accounting system for the Nigerian Navy: funds, ledger, members' contributions, loans, claims, NAVIP,
investments and the school scheme. It replaces the old system, `AccountingLedger`.

The plan and the status of the work: `docs/PLAN.md`. The rules the code follows: `CONVENTIONS.md`.

What runs today is the base app: sign-in with two steps (a password and an authenticator code) and forgotten
password, the session lock, users, roles and privileges, the
audit trail, settings, four static tables (Rank, States, Local Government, Relationship), printouts, the User Guide
and the installable web app. The accounting modules are built on it, package by package.

## Run it

Needs Node.js 20 or later and MySQL 8.

```bash
npm ci
cp .env.example .env          # set DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET; keep NODE_ENV=development on your machine
npm run key:generate          # the encryption key for two-step sign-in
npm run migrate:up            # create the tables
npm run seed                  # static tables and the demo accounts
npm start                     # http://localhost:3000
```

The database and its user must exist first:

```sql
CREATE DATABASE navy_ledger CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'navy_ledger'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON navy_ledger.* TO 'navy_ledger'@'localhost';
```

Or with Docker: `docker compose up --build`. That is a development set-up: it creates the tables and seeds them,
demo accounts included. Production is in `docs/runbooks/deployment.md`.

## Demo accounts

**Demo only.** With `NODE_ENV=development` or `test` the seeds create these made-up people, all with the password
`Ledger@123`, which is public. A production database gets none: `npm run admin:create` makes its first administrator.

At its first sign-in each account sets up two-step sign-in: scan the picture with an authenticator app (or type the key
into it), enter the 6-digit code, and save the ten recovery codes shown once. Every later sign-in asks for a code.

| User name | Role |
|---|---|
| `admin` | Administrator |
| `accountant` | Accountant |
| `approver` | Approving Officer |
| `loans` | Loans Officer |
| `school` | School Officer |
| `auditor` | Auditor (view only) |

Each of them has **My Profile** in the account menu: their photo, phone and e-mail, password, two-step sign-in and
recovery codes, and the places they are signed in.

## Settings in `.env`

| Setting | What it is |
|---|---|
| `PORT`, `HOST`, `NODE_ENV` | Where and how the server runs |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_POOL_LIMIT` | The ledger's own database |
| `PAYROLL_DB_*` | Payroll's database, read for the members with a login of its own (`docs/runbooks/payroll-login.md`) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Signing the session; a long random secret, required outside development |
| `ENCRYPTION_KEY_FILE` (or `ENCRYPTION_KEY_<n>`) | The key for two-step sign-in secrets; production does not start without it |
| `BACKUP_KEY`, `BACKUP_DIR`, `BACKUP_KEEP_DAYS` | The nightly encrypted backup |
| `SESSION_IDLE_MINUTES` | Minutes without use before the screen locks |
| `UPLOAD_DIR`, `MAX_DOC_SIZE_MB`, `MAX_EXCEL_SIZE_MB` | Uploaded files, account photos included |
| `PDF_*` | Printouts (Chromium); see `.env.example` |
| `SMTP_*`, `MAIL_FROM`, `MAIL_DIR` | E-mail; without `SMTP_HOST` development writes it to `storage/mail/` and production sends nothing |

## Commands

| Command | Does |
|---|---|
| `npm start`, `npm run dev` | Run the server (dev restarts on a change) |
| `npm test` | Unit tests |
| `npm run test:db`, `test:speed`, `test:speed:members`, `test:speed:statements`, `test:speed:payroll`, `test:speed:investments`, `test:speed:loans`, `test:speed:school`, `test:speed:school-money` | The money rules and the members against a real MySQL; the books with 200,000 lines; 30,000 members; the statements over both; a payroll month of 200,000 lines; 5,000 investments; 5,000 loans |
| `npm run import:read`, `import:try`, `import:load` | The old system's set-up and school records, into the ledger (`docs/runbooks/old-records.md`). `npm run test:import` tests the reading against a SQL Server, and skips without one; `test:speed:import` loads 15,000 students |
| `npm run ledger:check` | Works out every balance again from the journal and names each difference |
| `npm run school:check` | Compares the school's charges, payments and claims with the ledger, for each school and student, and names each difference |
| `npm run investments:check` | Compares the Investment Register with the ledger's investment accounts and names each difference |
| `npm run loans:check` | Compares the loan register with the members' loan accounts in the ledger and names each difference |
| `npm run demo:all` | A database of its own (`navy_ledger_demo`) with everything the User Guide's pictures show, and the lines for `.env`: the `demo:` commands below, in order (development only) |
| `npm run demo:books` | Fills the demo funds with made-up documents and five closed months (development only) |
| `npm run demo:members` | After `demo:books`: made-up members and payroll months read from a made-up payroll, contributions and beneficiaries (development only; needs the `PAYROLL_DB_` lines `npm run payroll:made-up` prints in `.env`) |
| `npm run demo:investments` | After `demo:books` (and `demo:members`): a made-up Investment Register that agrees with those books (development only) |
| `npm run demo:loans` | After `demo:members`: made-up loan types, loans at every step and repayments, which agree with those books (development only) |
| `npm run demo:school` | After `demo:members`: made-up students, parents, guardians, fees and an amount that waits (development only) |
| `npm run demo:school-money` | After `demo:school` and `demo:books`: a made-up School Scheme Fund, its accounts, a term, payments and claims (development only) |
| `npm run demo:year-end` | Last of them, after `demo:books`: a made-up Sports Fund whose 2025 is closed and whose 2026 is ready to be closed (development only) |
| `npm run payroll:made-up` | A payroll of invented people to refresh from (development only); `-- --later` moves it on some weeks |
| `npm run payroll:grants` | Prints the SQL of the read-only payroll login; `--classes` names the class databases |
| `npm run check` | The code rules (`CONVENTIONS.md`, Checks) |
| `npm run migrate:up`, `migrate:down`, `migrate:status`, `migrate:fresh`, `seed` | The database |
| `npm run css:build`, `icons:build` | Rebuild the stylesheet and the icon sprite |
| `npm run demo:build` | Rebuild the design demo, `docs/design/demo.html` |
| `npm run guide:shots`, `guide:check` | The User Guide's pictures and checks |
| `npm run key:generate`, `admin:create`, `admin:unlock` | The encryption key, the first administrator, a locked account |
| `npm run cron:daily`, `cron:backup`, `backup:restore` | The nightly jobs and getting a backup back |

More: `docs/development/` (how it is put together) and `docs/runbooks/` (running it; keys, mail and backups in
`docs/runbooks/keys-mail-and-backups.md`).
