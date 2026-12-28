# WP1S: security and e-mail

Branch `security-mail`, from `main` at `3e89400`. Last commit of the work: `012de13`; this note comes after it. No pull
request. The code was ported from `office-internal-system` (read only, at `c831624`) to Express 4; its password vault
was not taken.

## What was done against the brief

| Brief | Done |
|---|---|
| Two-step sign-in | Every account. Ticket cookie between the steps; a code accepted once; secret encrypted (AES-256-GCM); ten recovery codes kept as hashes; Reset 2FA ends the sessions; a new or reset account chooses its password and enrols before anything else opens (the server refuses every other route) |
| Lockout | Settings for the tries and minutes, Unlock on Manage Users and Manage Password; a throttle by address that also counts the audit trail, so it survives a restart; 300 requests in 15 minutes on the public sign-in routes |
| Confirm It Is You | `requireConfirmed()`, minutes a setting; the app asks and sends the request again. On Reset 2FA now |
| Request header, cookies | `X-Requested-With: navy-ledger` on every change; `SameSite=Strict`, HttpOnly; cookie only, no bearer token |
| Headers, proxy | Never framed, `worker-src 'self'`, `Permissions-Policy`; `trust proxy` loopback only |
| Start-up refusals | Weak or missing `JWT_SECRET` in production or with no `NODE_ENV`; no encryption key in production |
| Administrators | Only a full-access role makes, edits or resets one; nobody adds to a role a privilege their own lacks |
| No demo account in production | Demo seeds run only when `NODE_ENV` is `development` or `test`; `admin:create`, `admin:unlock` |
| Backup | `cron:backup` and `backup:restore`, encrypted with `BACKUP_KEY`; restored into an empty database by the security walkthrough and once in the Docker image |
| Checks | The secrets and commit checks are part of `npm run check` |
| Mail | One sender and one layout (`src/shared/mail`), the Forgot Password code in it |
| Daily jobs | `src/shared/jobs`, `cron:daily`. No business job yet |
| Money and mail | Written in `CONVENTIONS.md` |
| Documents | `README.md`, `CONVENTIONS.md`, `docs/runbooks/keys-mail-and-backups.md` (and the runbooks it touches), the User Guide with every picture retaken |

Migrations: four, block `02` (`20261228_020000` to `020300`).

**New dependencies**, exact versions, the same as `office-internal-system` uses: `otplib` 13.6.0 (authenticator codes),
`qrcode` 1.5.4 (the set-up picture), `express-rate-limit` 8.7.6 (the cap on the public routes).

**Outside the package's own folders,** because the brief could not be done without them: `src/modules/access` (the
privilege rule), `src/modules/settings/settings.groups.js` (the three settings), `src/shared/audit.js` (two actions),
`src/shared/backup`, `src/db/migrator.js` (demo seeds), `src/server.js`, `package.json`, `.env.example`, `Dockerfile`
(scripts and database programs), `docker-compose.yml` (makes and keeps a development encryption key; without it nobody
could sign in there), `public/js/core/api.js` and the shell.

## Checks, with their results

MySQL 8.0 in Docker, Node 22.

| Check | Result |
|---|---|
| `npm test` | 31 passed, 0 failed |
| `npm run check` | 391 files, no problems (`FORBIDDEN_WORDS` not set, so the commit check looked for no names) |
| `guide:check` | 26 pictures, no problem, none to retake |
| The six walkthroughs **at the same time**, each on its own database and port | all passed |
| `access-walkthrough.js` | 222 passed, 0 failed, 119 s |
| `system-admin-walkthrough.js` | 325 passed, 0 failed, 102 s |
| `static-tables-walkthrough.js` | 697 passed, 0 failed, 89 s |
| `demo-walkthrough.js` | 56 passed, 0 failed, 65 s |
| `installable-walkthrough.js` | passed, 48 s |
| `security-walkthrough.js` (new) | 188 passed, 0 failed, 157 s |
| Docker image | Built; in it on Node 20, a code was made and checked, and a backup was made and restored into an empty database with the MariaDB programs |

The security walkthrough covers the brief's check list; the screens in it run at 1440 and 390 px, light and dark, and
screenshots of them were looked at as contact sheets.

## What changed in the existing walkthroughs

No check was removed or loosened; where a rule changed, the check now tests the new rule.

- All sign in with a code through `scripts/dev/two-step.js` (a secret made for the run; development databases only) and
  send the request header.
- `system-admin`: the first sign-in is now on the sign-in page (password, authenticator, recovery codes); a reset keeps
  two-step sign-in; a lesser role is refused on administrators; the Settings page has its first group and a change is
  saved. "The last active administrator cannot be moved or deactivated" can no longer be reached by a signed-in person
  (only an administrator changes one, and never themselves), so it is now tried on the service.
- `access`: Reset 2FA and Unlock added to the routes a lesser role is refused.
- All but `installable` block the service worker. `installable` moves a file's time to make a new version, which every
  server of the same checkout sees; its update banner covered buttons in two walkthroughs running beside it.

## What was not checked

- Sending through a real mail server (only the development file, production with none, and an unreachable server).
- A real authenticator app and phone, HTTPS behind a real proxy, and any browser other than Chromium.
- `docker compose up` as a whole. The image was built with the session's proxy certificate added to a copy of the
  `Dockerfile`.
- The cron entries in the runbook, on a real host.
- The changed documents were not proofread line by line; guide pictures were sampled.

## Problems and questions

1. **`docs/design/demo.html` does not show the new screens** (sign-in steps, Confirm It Is You, the account's new
   buttons). `CONVENTIONS.md` says a screen is designed there first; that folder was another session's.
2. **No script re-encrypts after a new encryption key version.** Old versions stay in the key file until the accounts
   set up under them have had their 2FA reset.
3. **Someone who may add accounts can give one an existing role with more privileges than their own** (any role but a
   full-access one). The brief limits administrators and the editing of roles, not this. The owner may want it closed.
4. **A proxy that is not on the loopback** (another machine, a container network) is not believed, so every user would
   share its address in the throttle and the audit trail. The deployment runbook says so.
5. **`npm audit` reports `mysql2` (high), `unzipper` under `exceljs` (high) and `uuid` (moderate).** They were there
   before this package and were not changed.
6. A database already seeded with demo accounts keeps them when it becomes production; deactivate them
   (`docs/runbooks/deployment.md`).

## What the next package should know

- **Sensitive actions:** add `requireConfirmed()` after `requirePrivilege` on approving, posting, reversing and closing
  a period. The screen needs nothing: `js/core/api.js` opens the dialog and repeats the request.
- **Mail:** `mail.send({ to, ...mail.compose({ subject, title, rows }) })`, after the transaction has committed, never
  inside it. In a daily job, from `afterCommit`.
- **Daily jobs:** `src/modules/<module>/<module>.jobs.js` with `jobs.register`.
- A secret value to keep: `src/shared/crypto/aes-gcm.js`.
- A new walkthrough signs in with `scripts/dev/two-step.js`; an `/api/` change from a test needs the request header.
  Block the service worker unless the walkthrough is about it.
