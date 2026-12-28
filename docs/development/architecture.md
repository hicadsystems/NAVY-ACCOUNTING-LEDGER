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
| `auth` | `/api/auth` | Sign in and out, the session lock, change and forgotten password |
| `dashboard` | none | Its privilege only; the screen shows no figures yet |
| `users` | `/api/users` | Accounts, and resetting a password |
| `access` | `/api/access` | Roles and privileges |
| `audit` | `/api/audit` | Reading the audit trail |
| `settings` | `/api/settings` | The values the business may change (there are none yet) |
| `tables` | `/api/tables` | The Static Tables, one engine driven by `tables.config.js` |
| `lookups` | `/api/lookups` | Dropdown rows for signed-in people |
| `guide` | `/api/guide` | The User Guide, its search, pictures and PDF book |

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

Failed password attempts are counted per client address: 25 within 15 minutes are refused with 429. The count is kept
in memory, so it assumes one server process.

## The browser

`public/app.html` is the shell. `public/js/core/nav.js` is the one catalogue of areas, modules, tabs and pages;
`core/router.js` follows the hash; `sections/app-shell.js` loads each page's section file. `js/core/api.js` makes every
request, `js/ui/` holds the components and `js/shell/` the rail, phone bars, search, session, lock and guide panel.
See [Frontend](frontend.md).

## Shared helpers (`src/shared/`)

`money`, `period`, `audit`, `password`, `errors`, `dates`, `initials`, `excel`, `settings/`, `mail/`, `printouts/`.
Uploaded files are checked and stored by `src/middleware/upload.js`. The upload and Excel helpers have no screen
using them yet.

## Answers and errors

```json
{ "data": {}, "meta": { "page": 1, "pageSize": 25, "total": 0, "totalPages": 1 } }
{ "error": { "code": "VALIDATION_ERROR", "message": "Check the values and try again.", "fields": { "name": "Enter a name." } } }
```

`meta` appears on paged lists and `fields` on validation errors. Services throw the errors of `src/shared/errors.js`,
and `src/middleware/error.js` turns them into answers. The messages a person reads come from the server.
