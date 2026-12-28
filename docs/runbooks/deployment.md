# Application Deployment

## Read this first: what the seeds do

`npm run seed`, which the Compose start command also runs, adds the Static Tables' starting values. **Demo roles and
demo accounts are added only when `NODE_ENV` is `development` or `test`** ([README](../../README.md#demo-accounts)).
A production database therefore has no account: make the first administrator with `npm run admin:create`
([Keys, mail and backups](keys-mail-and-backups.md#the-first-administrator)).

A database that was once seeded as a development one still holds the demo accounts, whose password is public:
deactivate every one before anyone else can reach the system.

A later seed run only adds rows that are missing. That also means that **what was removed comes back**: a starting
value deleted from a Static Table is added again.

## Before every deployment

1. Note the release commit and the target.
2. Back up the database ([Database recovery](database-recovery.md)) and the upload directory
   ([Uploads and storage](storage-and-uploads.md)).
3. Run `npm run migrate:status` against the target. Nothing may be `CHANGED` or `MISSING`.
4. Read the new migration files: what do they drop or rewrite?
5. Check the settings: `NODE_ENV=production`, a long random `JWT_SECRET`, the encryption key, `BACKUP_KEY`, the
   database's own user and password, and a mail server (`SMTP_HOST`), without which *Forgot password?* sends nothing
   ([Keys, mail and backups](keys-mail-and-backups.md)).
   A database on **another machine**, reached without TLS, also needs `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true`, or MySQL 8
   refuses the app's password after the database restarts. Set it only on a private network. A database on the same
   machine needs nothing.
6. At the first deployment, set up the two nightly cron jobs
   ([Keys, mail and backups](keys-mail-and-backups.md#the-nightly-jobs)).

## HTTPS and the reverse proxy

Serve the system over HTTPS only. Installing it as an app needs HTTPS, and in production the session cookie is
`Secure`. The proxy in front of Node must:

- **be on the same machine** and reach the app over the loopback: only there are `X-Forwarded-Proto` and
  `X-Forwarded-For` believed. It must pass both. Without the client's address (or from another machine, a container
  network included), every failed password counts against the proxy's address and the sign-in limit can stop everyone;
- not cache `/sw.js` or `/api/`.

Run **one** server process: the sign-in limits are kept in its memory.

## Docker Compose

`docker-compose.yml` as committed is a development set-up: `NODE_ENV=development`, passwords and a placeholder
`JWT_SECRET` written in the file, and MySQL published on port 3306. For a real environment replace all of these,
keep the secrets out of the repository and do not publish the database port.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=200 app
```

The image copies the code when it is **built**, so `--build` is what puts a release into the container. The container
runs `npm run migrate:up && npm run seed && npm start`, so **a failed migration stops the application from starting**:
read the log and follow [Migrations](migrations.md).

## Without Docker

1. Deploy the release, `public/`, `scripts/` and `docs/manual/` (the User Guide) included.
2. `npm ci --omit=dev`.
3. `npm run migrate:up`, and `npm run seed` for the Static Tables' starting values.
4. Restart the Node process with your process manager.

`public/css/output.css` and the icon sprite are committed, so nothing is built on the server. PDF printouts need a
Chromium: the one in `@sparticuz/chromium`, or `PDF_CHROMIUM_PATH`.

## Verify

```bash
curl -i http://localhost:3000/api/health
npm run migrate:status
```

Expect 200 with `"database":"connected"` and every migration `APPLIED`. Then sign in, open a screen from each module
and print one list.

## Rollback

Rolling back the code does not undo database changes.

1. Stop writes.
2. Put the previous release back (with Docker: check it out and `docker compose up -d --build`).
3. Do not run DOWN scripts unless their data loss has been reviewed. A DOWN that drops a table destroys its data.
4. If the release changed data or the schema in a way the old code cannot use, restore the backup taken before it.
5. Verify as above.

Where you can, fix forward with a new migration instead.
