# Runbooks

For looking after a running system, and for finding where to look when something breaks.

| Runbook | Use when |
|---|---|
| [Troubleshooting](incident-troubleshooting.md) | Something is unavailable, wrong or showing an error. Start here: it is organised by what you see |
| [Deployment](deployment.md) | Deploying a release, or rolling one back |
| [Migrations](migrations.md) | A migration is pending, failed half way, changed or missing |
| [Database recovery](database-recovery.md) | The database is down, or data must be backed up or restored |
| [Uploads and storage](storage-and-uploads.md) | Files on disk: what they are, how to back them up, a full disk |
| [Keys, mail and backups](keys-mail-and-backups.md) | Making and keeping the keys, the first administrator, somebody locked out, mail, the nightly jobs, restoring a backup |
| [The payroll login](payroll-login.md) | Letting the ledger read its members from payroll, or a refresh that does not work |
| [The old records](old-records.md) | Bringing in the old system's chart, loan set-up, schools, students and claims, and members' balances and loans worked out from payroll's history |

## Rules that always apply

1. Back up the database before any schema or destructive change.
2. Never run `npm run migrate:fresh` outside a throw-away database: it drops everything.
3. Never edit or delete an applied migration. Add a new one.
4. Never correct records by hand in the database. The audit trail records only what goes through the application.
5. Look at the server first (health, logs, the API), the screen second.
6. Write down what you saw and what you did: the message, the time, the command, who ran it.

## Where to find what

| I need | Look here |
|---|---|
| Start-up and shutdown | `src/server.js` |
| Security headers, static files, `/api/health` | `src/app.js` |
| Every setting and its default | `src/config/index.js`, `.env.example` |
| Which modules exist | `src/modules/`, mounted by `src/modules/index.js` |
| An API route, its rules, its SQL | `<name>.routes.js`, `<name>.service.js`, `<name>.repo.js` |
| Who may do what | `src/middleware/auth.js`, `src/middleware/access.js`, `src/modules/access/` |
| Error types and HTTP statuses | `src/shared/errors.js`, `src/middleware/error.js` |
| The audit trail | Written by `src/shared/audit.js` to `audit_trail`; screen **Audit Trail** |
| Migrations and seeds | `src/db/migrations/`, `src/db/seeds/`, run by `migrate.js` |
| Uploaded files | `UPLOAD_DIR` (default `storage/uploads/`) |
| PDF printouts | `src/shared/printouts/`, `src/templates/printouts/` |
| E-mail | `src/shared/mail/` |
| Sign-in, two-step sign-in, lockout | `src/modules/auth/`, `src/middleware/auth.js`, `src/middleware/protect.js` |
| Daily jobs, backup | `src/shared/jobs/`, `src/shared/backup/`, `scripts/cron/` |
| Members from payroll | `src/modules/payroll-source/` (reading), `src/modules/members/members.refresh.js` |
| Payroll months | `src/modules/payroll-source/payroll.months.js` (reading), `src/modules/payroll/` (matching, posting, reversing) |
| Posting to the ledger | `src/modules/ledger/ledger.api.js`, the one way in ([How Money Moves](../development/accounting.md)) |
| Investments | `src/modules/investments/`; `npm run investments:check` compares the register with the ledger |
| Loans | `src/modules/loans/`; `npm run loans:check` |
| Claims and NAVIP | `src/modules/claims/`; `npm run claims:check` |
| The School | `src/modules/school/`; `npm run school:check` |
| Month-end and year-end | `src/modules/periods/` |
| The old books | `scripts/import/` ([The old records](old-records.md)) |
| Screens and routes | `public/js/core/nav.js`, `public/js/sections/` |

## Settings

Set in `.env` (see `.env.example`) or in the environment, which wins. Defaults are in `src/config/index.js`.

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `development` | Unless it is `development` or `test`, a weak `JWT_SECRET` is refused and no demo account is seeded. `production` also requires the encryption key, caches static files and refuses `migrate:fresh` |
| `HOST`, `PORT` | `0.0.0.0`, 3000 | Where the server listens |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `127.0.0.1`, 3306, `root`, empty, `navy_ledger` | The database. Inside Compose the host is `db` |
| `DB_POOL_LIMIT` | 10 | Database connections |
| `PAYROLL_DB_*` | empty | Payroll's database, read once a day for the members ([The payroll login](payroll-login.md)). Empty: members are not refreshed |
| `JWT_SECRET` | a development value | Signs sessions. 32 characters or more. Changing it signs everyone out, and unused Forgot Password codes stop working |
| `ENCRYPTION_KEY_FILE` (or `ENCRYPTION_KEY_<n>`, `ENCRYPTION_KEY_CURRENT`) | empty | The key for two-step sign-in secrets ([Keys](keys-mail-and-backups.md#the-keys)) |
| `BACKUP_KEY`, `BACKUP_DIR`, `BACKUP_KEEP_DAYS` | empty, `storage/backups`, 14 | The nightly backup |
| `MYSQLDUMP_PATH`, `MYSQL_PATH` | empty | The database programs the backup and restore run, when not on the path |
| `JWT_EXPIRES_IN` | `8h` | Session token lifetime |
| `SESSION_IDLE_MINUTES` | 15 | Minutes without use before the screen locks |
| `SESSION_SERVER_GRACE_SECONDS` | 120 | Added to the idle time before the server locks a silent session itself |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | empty, 587, false | The mail server for Forgot Password |
| `SMTP_USER`, `SMTP_PASSWORD` | empty | Its sign-in, if it needs one |
| `MAIL_FROM` | `NAVY ACCOUNTING LEDGER <no-reply@ledger.example>` | The sender |
| `MAIL_DIR` | `storage/mail` | Where development mail is written when `SMTP_HOST` is empty |
| `UPLOAD_DIR` | `storage/uploads` | Uploaded files |
| `MAX_DOC_SIZE_MB`, `MAX_EXCEL_SIZE_MB` | 15, 10 | Upload limits |
| `PDF_CHROMIUM_PATH` | empty | A Chromium for PDFs; otherwise the one in `@sparticuz/chromium` |
| `PDF_TAB_POOL_SIZE`, `PDF_TIMEOUT_MS`, `PDF_MAX_HTML_MB` | 2, 60000, 10 | PDF limits |
| `PDF_BROWSER_IDLE_MS`, `PDF_BROWSER_MAX_PAGES`, `PDF_FONT_WAIT_MS`, `PDF_TEMP_DIR` | 60000, 300, 5000, empty | PDF browser behaviour; see `.env.example` |

## Key commands

```bash
docker compose ps
docker compose logs --tail=200 app
curl -i http://localhost:3000/api/health
docker compose exec app npm run migrate:status     # or: npm run migrate:status
npm run ledger:check                               # every balance against the journal; exits 1 on a difference
npm run loans:check && npm run investments:check && npm run school:check && npm run claims:check
npm run cron:daily                                 # the daily jobs, once a day
```
