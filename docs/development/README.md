# Developer Onboarding

For engineers working on NAVY ACCOUNTING LEDGER.

## Start here

1. Read [Local setup](setup.md) and get the application running.
2. Learn the request and module flow in [Architecture](architecture.md).
3. Read [How Money Moves](accounting.md): what each module posts to the ledger, and how each register is checked against it.
4. Follow [Creating and Maintaining Modules](modules.md) once, end to end.
5. Read [Frontend](frontend.md): how screens are served and when CSS and icons must be rebuilt.
6. Follow [Database and migrations](database.md) for schema work.
7. Run the [tests and checks](testing.md) before you submit work.
8. Follow [CONVENTIONS.md](../../CONVENTIONS.md): the binding rules, money first.

When something breaks, go to [Troubleshooting](../runbooks/incident-troubleshooting.md). To look after a running
system, see the [runbooks](../runbooks/README.md).

## The project in one minute

A plain JavaScript single-page app in `public/` and an Express 4 API in `src/`, served by one Node process. MySQL 8
holds the data.

- Node.js 20 or later, CommonJS on the server, ES modules in the browser, no bundler
- Tailwind CSS v3 with a committed, precompiled stylesheet
- `mysql2` with parameterised SQL; no ORM, no stored procedures, functions, triggers or views
- A session in an HttpOnly cookie; one role per user; privileges per screen and action
- Handlebars and Chromium for PDF printouts
- Money exact, in kobo, never a JavaScript number
- Unit tests with Node's runner; browser walkthroughs with Playwright (not an npm dependency)

## Main locations

| Area | Location |
|---|---|
| Entry point | `src/server.js` |
| Express setup, security headers, static files | `src/app.js` |
| Configuration | `src/config/index.js` |
| Database pool and transactions | `src/db/index.js` |
| Module loader | `src/modules/index.js` |
| Feature modules | `src/modules/<module>/` |
| Shared server helpers | `src/shared/` |
| Browser shell and navigation | `public/js/core/`, `public/js/shell/` |
| Screens | `public/js/sections/` |
| Reusable screen parts | `public/js/ui/` |
| Migrations and seeds | `src/db/migrations/`, `src/db/seeds/` |
| Printout templates | `src/templates/printouts/` |
| User Guide chapters and pictures | `docs/manual/` |
| The posting engine | `src/modules/ledger/ledger.api.js` |
| The daily jobs | `src/shared/jobs/`, `src/modules/<module>/<module>.jobs.js`, `scripts/cron/` |
| Checks, demo seeds, the old books' import | `scripts/`, `scripts/dev/`, `scripts/import/` |
| Tests | `tests/unit/`, `tests/db/`, `tests/e2e/`, `tests/speed/`, `tests/import/` |

## Two things that surprise new engineers

- **Screens are not HTML files.** Each screen is a JavaScript file that draws itself, chosen by
  `public/js/core/nav.js`. See [Frontend](frontend.md#how-screens-are-served).
- **Modules register themselves.** A folder `src/modules/<name>/` with a `<name>.module.js` is enough. The same screen
  id must appear in the manifest, the route guards and `nav.js`.
