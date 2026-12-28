# WP1: the base app

Branch `base-app`. Last commit of the work: `8ab36a0` (the merge of `origin/main`); this note comes after it. No pull
request.

## What was done against the brief

| Brief | Done |
|---|---|
| Base app copied in and stripped | Sign-in, forgotten password, session lock, users, roles and privileges, audit trail, settings, static table engine, lookups, file storage, Excel, printouts and PDF preview, mail, migrator, shell, search, component kit, light and dark, installable app, Docker, demo builder, guide builder |
| Removed | Every personnel module with its migrations, seeds, templates, scheduled changes, screens, tests, demo pages, guide pages and documents. Static tables: State, Local Government, Relationship, Rank. The base app has no Bank table, so none was added |
| Renamed | NAVY ACCOUNTING LEDGER, package `navy-accounting-ledger`, database `navy_ledger`, session cookie `navy_ledger_session` |
| Users | Staff accounts: user name, full name, e-mail, phone, role, active |
| Migrations | Seven new ones, block `01` (`20261228_010000` to `010600`) |
| Money and periods | `src/shared/money.js` (BigInt kobo), `public/js/core/money.js` (display), `src/shared/period.js`, with tests |
| Checks | `npm test`, `npm run check` |
| Demo accounts | `admin`, `accountant`, `approver`, `loans`, `school`, `auditor`; the password is in the README, marked demo only |
| Dashboard | An empty state, no figures |
| Documents | `CONVENTIONS.md` (with the Money chapter and how a module registers), `README.md`, development and runbook documents, User Guide with new pictures, demo, technical handbook |

No dependency was added; all versions are exact.

## Checks, with their results

Run on a fresh clone at `8ab36a0` against a new MySQL 8.0.46 in Docker, Node 22.24.0.

| Check | Result |
|---|---|
| `npm ci` | 400 packages, no error (one deprecation warning, for `uuid`) |
| `npm run migrate:up`, `npm run seed` | 7 migrations and 3 seed files applied |
| `npm test` | 20 passed, 0 failed, 0 skipped |
| `npm run check` | 357 files, no problems |
| `migrate:down`, `migrate:up`, `seed` | 7 rolled back (7 then pending), 7 applied again, seeds ran |
| `access-walkthrough.js` | 222 passed, 0 failed, 92 s |
| `system-admin-walkthrough.js` | 300 passed, 0 failed, 75 s |
| `static-tables-walkthrough.js` | 697 passed, 0 failed, 68 s |
| `installable-walkthrough.js` | passed, 29 s |
| `demo-walkthrough.js` (every screen, four layouts) | 56 passed, 0 failed, 26 s |

Each walkthrough started from `npm run migrate:fresh` and fails on a browser error. Between them they cover sign-in,
users, roles, the static tables, the audit trail, the session lock and sign-out, at 1440 and 390 px, light and dark.
Screenshots of those screens were looked at.

**The checks catch a planted fault.** Each was planted alone, `npm run check` failed naming the file and line, and the
file was removed again:

| Rule | Planted |
|---|---|
| No stored code | a trigger in a migration, a view in a repo, a procedure in a seed, a function in a script |
| Money | `parseFloat`, `Number(` and `toFixed` in a service, `Number(` in a screen, `decimalNumbers: true` |
| Colour | a hex colour and `text-white` in a script, `white` in a style sheet |
| No inline code | an `onclick` attribute, an inline `<script>` |
| Removed names | the old names in a document |

Also checked: `public/js/core/choices.js` is identical to the base app's; nothing under `docs/legacy/`, `docs/waves/`,
`docs/PLAN.md`, `docs/ADMIN.md` or `docs/OPEN-QUESTIONS.md` was changed by this branch.

## What was not checked

- Sending real e-mail: no mail server was set, so the Forgot Password code was never delivered.
- HTTPS behaviour (the `Secure` cookie, installing on a real phone) and any real device or browser other than
  Chromium.
- The walkthroughs were cut down with the features they tested; the cases that remain were not rewritten to be weaker,
  but no one has reviewed the removed ones line by line.
- The screenshots were sampled, not all read one by one.
- `docker compose up` as a whole. The image was built, and a container from it connected to MySQL, signed in, served
  the User Guide and printed a list.
- The rewritten documents were spot-checked, not proofread line by line.
- The settings screen and its save have no browser check, because no setting exists yet (`tests/unit/settings.test.js`
  covers the rules).

## Problems and questions

1. **The demo seed makes real accounts with a public password.** `npm run seed`, also run by the Compose start
   command, creates `admin` with the password in the README in any environment. WP1S item 9 covers this; until then no
   installation should be reachable by others (`docs/runbooks/deployment.md`).
2. **The base app's security is as it was:** `trust proxy` is `1`, the page may be framed, and there is no request
   header check or lockout. These are WP1S items.
3. **The rank list in the seed is a placeholder.** The client's own list is needed.
4. **Parts with no user yet,** kept because the brief keeps them or the next packages need them: the Settings screen
   (empty), lookups, the file upload middleware, the Excel helpers, and the stepper, progress, tabs, list record and
   stat tile components. Fund selection at sign-in is left to WP4.
5. **Removed from the static table engine:** child rows on a table, the View Details dialog and computed columns. No
   remaining table used them. The "coming soon" placeholder screens are gone too.
6. **Small fault carried over from the base app, not fixed:** when a list cannot load, the line above "Could Not Load
   the List" still says "0 entries".
7. The printout stylesheets keep their own colours; the colour check covers `public/` only.

## What the next package should know

- A module is a folder in `src/modules` with a manifest; the loader mounts it and refuses a route with no guard. The
  menu, search and privileges screen follow `public/js/core/nav.js`. Read `CONVENTIONS.md` before writing one.
- `npm run check` treats every new folder in `src/modules` as money code, so `Number(`, `parseFloat` and `toFixed` are
  refused there. A module with no money is added to `NO_MONEY_MODULES` in `scripts/check.js`.
- The same check refuses the base app's old names. The word it guards against is also an ordinary one that WP5 may
  need for members: change the rule then, on purpose. The three role names are already allowed.
- `DECIMAL` columns arrive as text. Turn them into kobo with `money.parse` and back with `money.toDecimal`.
- WP1S owns `src/modules/auth`, `src/modules/users`, `src/middleware` and `src/app.js`; its changes to sign-in will
  need the walkthroughs' sign-in helpers updated.
- Walkthroughs are in `tests/e2e/`. Each prints its time and needs the app running; the access one needs a second
  server that locks quickly (see the head of the file).
