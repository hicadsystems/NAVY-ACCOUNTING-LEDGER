# Application Deployment

## Read this first: what the seeds do

`npm run seed`, which the Compose start command also runs, adds the Static Tables' starting values, **demo roles and
demo accounts**. The demo accounts, the administrator `admin` among them, all use the password `Ledger@123`, which is
public ([README](../../README.md#demo-accounts)). There is no separate seed for a real system, and the demo seed is
what creates the first account.

Before the first deployment to a real environment, agree with the system's owner which seeds run there and what
happens to the demo accounts. At the least, before anyone else can reach the system:

1. Sign in as `admin` and change its password.
2. Create the real accounts ([User Guide, System Administration](../manual/system-administration.md)).
3. Deactivate every demo account, `admin` too once a real administrator exists.

A later seed run does not reactivate an account or change its password: it only adds rows that are missing. That
also means that **what was removed comes back**: a privilege taken from a demo role, a demo role that was deleted, or
a starting value deleted from a Static Table is added again. Give real people roles of your own, or do not run the
seeds again.

## Before every deployment

1. Note the release commit and the target.
2. Back up the database ([Database recovery](database-recovery.md)) and the upload directory
   ([Uploads and storage](storage-and-uploads.md)).
3. Run `npm run migrate:status` against the target. Nothing may be `CHANGED` or `MISSING`.
4. Read the new migration files: what do they drop or rewrite?
5. Check the settings: `NODE_ENV=production`, a long random `JWT_SECRET`, the database's own user and password, and a
   mail server (`SMTP_HOST`), without which *Forgot password?* sends nothing.

## HTTPS and the reverse proxy

Serve the system over HTTPS only. Installing it as an app needs HTTPS, and the session cookie is marked `Secure` only
on an HTTPS request. The proxy in front of Node must:

- pass `X-Forwarded-Proto` and `X-Forwarded-For`. The server trusts one proxy; without the client's address, every
  failed password counts against the same address and the sign-in limit can stop everyone;
- not cache `/sw.js` or `/api/`.

Run **one** server process: the sign-in limit is kept in its memory.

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

1. Deploy the release, `public/` and `docs/manual/` (the User Guide) included.
2. `npm ci --omit=dev`.
3. `npm run migrate:up`, and seeds only as agreed above.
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
