# WP1: the base app

Branch `base-app`. NAVALPERS copied in and stripped to its shared parts, renamed to this system, running and tested. You
own everything except `docs/legacy/`, `docs/PLAN.md`, `docs/ADMIN.md`, `docs/OPEN-QUESTIONS.md` and `docs/waves/` (WP0
is running beside you in `docs/legacy/`).

## Read first (binding)

- `docs/PLAN.md`, whole. Sections 3 and 4 bind every line.
- `https://github.com/hicadsystems/NAVALPERS` (public): `CONVENTIONS.md`, `README.md`, `docs/development/`, `src/`,
  `public/`, `tests/`. Clone it outside your working copy, read only.

## Keep

Sign-in, forgotten password, session lock, users, roles and privileges, audit trail, settings, the static table engine,
lookups, file storage, Excel, printouts and PDF preview, mail, the migrator, the shell, search, the component kit, light
and dark, the installable app, Docker, the demo builder and the guide builder.

## Remove

Officers, appointment, provisional appointment, promotion, career, disciplinary, retirement, personnel reports and
dashboard content, with their migrations, seeds, templates, scheduled changes, screens, tests, demo pages, guide pages and
documents. Static tables: keep only State, Local Government, Bank if it exists, Relationship and Rank. Leave no dead
code, unused import, orphan icon or menu entry.

## Change

1. **The name:** NAVY ACCOUNTING LEDGER on screens; `navy-accounting-ledger` for the package; `navy_ledger` for the
   database; its own cookie name. No "NAVALPERS", "NAVPERS", "CIRERMS" or "officer" left outside `docs/PLAN.md` and
   `docs/waves/`.
2. **Users are staff accounts,** not tied to an officer or member: user name, full name, e-mail, phone, role, active.
   Remove every rule that made a user belong to an officer.
3. **Fresh migrations** in block `01`, clean and ordered, for the tables kept. No history of the old ones.
4. **Money foundation** (`docs/PLAN.md` section 4, rule 7): `decimalNumbers` off; `src/shared/money.js` with parse,
   format (₦ and thousands), add, subtract, compare, multiply by a rate with stated rounding, split without losing a
   kobo; all in `BigInt` kobo; refuses floats, exponents and more than two decimals; a matching display helper in
   `public/js/`. Unit tests with hand-worked figures, negatives and large amounts included. After turning
   `decimalNumbers` off, check every remaining place that read a decimal as a number.
5. **Periods:** `src/shared/period.js` for `YYYYMM`: parse, next, previous, compare, label. Tests.
6. **A test command:** `npm test` runs the unit tests (Node's own runner). `npm run check` fails on: procedures,
   functions, triggers or views in SQL; `parseFloat`, `Number(` or `toFixed` in money code; hex or white colours; inline
   handlers; the removed names. Prove each check catches a planted fault, then remove the fault.
7. **Demo accounts** by role: Administrator, Accountant, Approving Officer, Loans Officer, School Officer, Auditor (view
   only). Made-up people, a demo password, named in the README as demo only.
8. A dashboard with an honest empty state. No invented figures.
9. `CONVENTIONS.md` and `README.md` rewritten for this system, with `docs/PLAN.md` section 4 in the conventions as the
   Money chapter, and how a module registers itself.

The look stays NAVALPERS's; the owner will decide on changes at the design stage.

## Check

On a fresh MySQL 8 (Docker; `mirror.gcr.io/library/mysql:8.0` if Docker Hub refuses): `npm ci`, migrate, seed, start,
`npm test`, `npm run check`, and a walkthrough covering sign-in, users, roles, one static table, audit, session lock and
sign-out, at 1440 and 390 px, light and dark, no browser errors. Look at the screenshots yourself. Migrate down and up
again. Playwright and Chromium are already installed; do not install them.

## Finish

Commit, push, write `docs/reports/WP1.md`, push, send one message to the administrator, stop.
