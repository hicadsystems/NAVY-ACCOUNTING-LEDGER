# Local Setup

## Prerequisites

- Node.js 20 or later, and npm
- MySQL 8, or Docker with Compose
- Chromium or Chrome for PDF printouts (or the one that comes with the `@sparticuz/chromium` package, on Linux)
- Playwright, only for the browser walkthroughs and the guide's pictures

## With Node and your own MySQL

Create an empty database and a user for it, as the MySQL administrator (use your own password):

```sql
CREATE DATABASE navy_ledger CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'navy_ledger'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON navy_ledger.* TO 'navy_ledger'@'localhost';
```

Then:

```bash
npm ci
cp .env.example .env          # set DB_USER, DB_PASSWORD, DB_NAME and JWT_SECRET
npm run migrate:up
npm run seed
npm start                     # http://localhost:3000
```

`npm run dev` restarts the server when a file changes.

## With Docker

```bash
docker compose up --build
```

Open `http://localhost:3000`. The application container runs the migrations and the seeds before it starts. This is
a development set-up: it uses the database passwords and the placeholder `JWT_SECRET` written in
`docker-compose.yml`, and it publishes MySQL on port 3306. Never put it on a network others can reach; see
[Deployment](../runbooks/deployment.md).

The data lives in the volumes `navy_ledger_mysql_data` and `navy_ledger_uploads`. `docker compose down` keeps them;
`docker compose down -v` deletes them.

The image holds a **copy** of the code taken when it was built. After a change run `docker compose up --build`.

## Signing in

The seeds make demo accounts, one for each role, with the password `Ledger@123`: see the
[project README](../../README.md#demo-accounts). They are for development only.

## Demo books

`npm run seed` makes four made-up funds and a chart of accounts, with nothing posted. `npm run demo:books` then posts
opening balances, 36 documents and five month-ends through the same services the screens use, and leaves December 2026
open with a document of every status. It refuses anything but a development database with nothing posted; to run it
again, start with `npm run migrate:fresh`.

The other demo seeds build on it, each entered by one demo account and approved by another, in this order: `demo:members`,
`demo:investments`, `demo:loans`, `demo:school`, `demo:school-money`, `demo:year-end`, `demo:claims`. What each makes is in
[How Money Moves](accounting.md#made-up-books-for-development). The User Guide's pictures are taken on all of them.

`npm run demo:year-end` adds a made-up Sports Fund of its own whose books are ready for a year to be closed: 2025 is
closed with a deficit, January to November 2026 are closed, and nothing is left to clear in December 2026.

`npm run demo:opening`, run after the members and the loans, adds a made-up Comfort Fund whose opening balances, worked out
from payroll's history, wait on Open Balance with the fund's bank still to add.

## Settings

Every setting and its default is in `src/config/index.js`; `.env.example` explains them. The list is in the
[runbook index](../runbooks/README.md#settings). Variables already set in the shell win over `.env`, so you can run a
second copy without editing it:

```bash
DB_NAME=ledger_test PORT=3002 npm run migrate:up
DB_NAME=ledger_test PORT=3002 npm start
```

With `NODE_ENV=production` the server refuses to start without a real `JWT_SECRET`.

With no `SMTP_HOST`, the code that *Forgot password?* e-mails is written to a file in `storage/mail/`.

## Check your setup

1. `npm run migrate:status` lists every migration as `APPLIED`.
2. `curl http://localhost:3000/api/health` answers `{"data":{"status":"ok","database":"connected"}}`.
3. Sign in as `admin` and open a few screens.
4. `npm test` and `npm run check` pass.

If a step fails, see [Troubleshooting](../runbooks/incident-troubleshooting.md#the-server-will-not-start).

Next: [Creating and Maintaining Modules](modules.md).
