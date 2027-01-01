# Architecture

## How a request travels

```text
Browser
  public/index.html or public/app.html
  public/js/core/api.js
           |
           v
Express /api routes
  middleware/auth.js        who is signed in
  middleware/access.js      may they do this
  <module>.routes.js
           |
           v
<module>.service.js         validation, rules, transaction, audit
           |
           v
<module>.repo.js            parameterised SQL
           |
           v
MySQL 8
```

## Server entry points

- `src/server.js` checks the database, syncs the privilege catalogue from the module manifests, starts listening and
  shuts down cleanly on `SIGTERM` and `SIGINT`.
- `src/app.js` sets the security headers, answers `/api/health`, mounts the modules, serves PDF.js, the service worker
  and `public/`, and ends with the 404 and error handlers.
- `src/config/index.js` reads `.env` into one frozen object.

## Modules

Every folder in `src/modules/` with a manifest `<folder>/<folder>.module.js` is mounted. There is no list to edit, and
a manifest with another name is silently ignored.

| Module | Path | What it does |
|---|---|---|
| `auth` | `/api/auth` | Sign in and out, two-step sign-in, the session lock, change and forgotten password |
| `profile` | `/api/profile` | My Profile: a person's own photo, contact details, sign-in security and sessions |
| `dashboard` | `/api/dashboard` | The fund's figures, what waits for a second person, month-end, the latest postings and the nightly check |
| `funds` | `/api/funds` | Funds, the accounts each uses, its interest rates (Fund Type) |
| `chart` | `/api/chart` | The chart of accounts: main accounts, accounts, members' accounts, balance sheet lines |
| `documents` | `/api/documents` | Receipts, payments and journals, entered by one person and approved by another |
| `books` | `/api/books` | Account History and the Trial Balance |
| `opening` | `/api/opening` | Open Balance: a fund's opening balances, from a file or from payroll's history |
| `periods` | `/api/periods` | Month End Processing and Year End Processing |
| `members` | `/api/members` | Personnel: the read-only copy of payroll's members, the refresh, settling a number, beneficiaries |
| `contributions` | `/api/contributions` | Pay Per-Rank, what each member was due, what came, the discrepancies |
| `payroll` | `/api/payroll` | Payroll months taken in, matched, approved and posted; Pay Codes |
| `loans` | `/api/loans` | Loan Processing: applications, payments, repayments, refunds, loan types, reports |
| `claims` | `/api/claims` | Claim Processing and Navip: claims, their payment, claim types, NAVIP records and schedule, reports |
| `investments` | `/api/investments` | The Investment Register: deposits and shares, what they bring in |
| `school` | `/api/school` | The School: schools, fees, students, parents and guardians, terms, payments, claims, reports |
| `reports` | `/api/reports` | The balance sheet and the surplus and deficit |
| `users` | `/api/users` | Manage Users and Manage Password |
| `access` | `/api/access` | Manage Roles: roles and privileges |
| `audit` | `/api/audit` | Reading the audit trail |
| `settings` | `/api/settings` | The values the business may change |
| `tables` | `/api/tables` | The Static Tables, one engine driven by `tables.config.js` |
| `lookups` | `/api/lookups` | Dropdown rows for signed-in people |
| `guide` | `/api/guide` | The User Guide, its search, pictures and PDF book |

Two folders have no manifest and no routes, and are called by the others: `ledger` (the posting engine: the journal, the
balances, the source keys; `ledger.api.js`) and `payroll-source` (the read-only connection to payroll). What each module
posts is in [How Money Moves](accounting.md).

| File | Does | Must not |
|---|---|---|
| `<module>.routes.js` | Read the request, check the privilege, call the service, send the answer | Hold SQL or business decisions |
| `<module>.service.js` | Validation, rules, transactions, audit | Touch `req` or `res`, write SQL |
| `<module>.repo.js` | Parameterised SQL | Decide business policy |

## Database access

`src/db/index.js`:

- `db.query(sql, params, conn)`: one parameterised statement.
- `db.transaction(async (tx) => ...)`: writes that are saved together or not at all, with their audit row.
- `db.ping()`: is the database there.

`DECIMAL` columns arrive as strings (`decimalNumbers: false`) and `DATE` columns as `YYYY-MM-DD` text.

## Money and periods

`src/shared/money.js` works in `BigInt` kobo: text in, text out, and every rounding named at the call.
`src/shared/period.js` handles accounting periods written `YYYYMM`. `public/js/core/money.js` only formats an amount
for the screen. The rules are in [CONVENTIONS.md](../../CONVENTIONS.md#money).

## Sign-in and access

The session is an HttpOnly cookie, `navy_ledger_session`, holding a signed token that names a `user_sessions` row. A
Bearer token is accepted for browsers that refuse the cookie. `requireAuth` reads the session, user, role and
privileges on **every** request, so a change of role or a deactivated account applies at once. It answers 423 for a
locked session and 403 `PASSWORD_CHANGE_REQUIRED` for an account that must still choose its password.

A privilege is `screen:action`, with the actions `view`, `add`, `edit`, `delete` and `approve`. Manifests declare them;
the server adds them to the catalogue at start-up and gives them to the Administrator role. It only ever adds, so a
retired privilege is deleted by a migration. A module's route without a privilege guard stops the server from
starting. `auth` and `guide` are marked `public` and guard themselves.

Every account signs in in two steps, a password and then a code from an authenticator app or a recovery code
(`auth.service.js`). A wrong password or code counts against the account: at the Settings' `auth.lockout_attempts` in a row it is
locked for `auth.lockout_minutes`, and an administrator may unlock it. Failed attempts are also counted per client address
and, for a signed-in person, per account: 25 within 15 minutes are refused with 429 (`auth.throttle.js`). That count is kept
in memory, so it assumes one server process; the public routes also count the refusals the audit trail holds for the address.

## The browser

`public/app.html` is the shell. `public/js/core/nav.js` is the one catalogue of areas, modules, tabs and pages;
`core/router.js` follows the hash; `sections/app-shell.js` loads each page's section file. `js/core/api.js` makes every
request, `js/ui/` holds the components and `js/shell/` the rail, phone bars, search, session, lock and guide panel.
See [Frontend](frontend.md).

## Shared helpers (`src/shared/`)

`money`, `period`, `audit`, `password`, `errors`, `dates`, `initials`, `excel`, `settings/`, `mail/`, `printouts/`, `jobs/`
(the daily jobs), `service-number.js` (matching numbers however they are written) and `old-records.js` (what came from the old
books). Uploaded files are checked and stored by `src/middleware/upload.js`; every upload has its own `.xlsx` template.

## Answers and errors

```json
{ "data": {}, "meta": { "page": 1, "pageSize": 25, "total": 0, "totalPages": 1 } }
{ "error": { "code": "VALIDATION_ERROR", "message": "Check the values and try again.", "fields": { "name": "Enter a name." } } }
```

`meta` appears on paged lists and `fields` on validation errors. Services throw the errors of `src/shared/errors.js`,
and `src/middleware/error.js` turns them into answers. The messages a person reads come from the server.
