# Keys, Mail and Backups

The secrets the system needs, the first administrator, locked-out people, e-mail, the two nightly jobs, and getting a
backup back. Commands run in the application's folder; with Docker, put `docker compose exec app` before them.

## The keys

All of them are in `.env` (or the environment) or in a file it names. None is ever in Git, in the database, in a
backup or in a log.

| Key | What it does | If it is lost | If it leaks |
|---|---|---|---|
| `JWT_SECRET` | Signs sessions and Forgot Password codes | Set a new one: everyone signs in again | Set a new one |
| Encryption key (`ENCRYPTION_KEY_FILE`) | Encrypts the two-step sign-in secrets | Authenticator codes stop working: see *The encryption key is lost* | Add a new version and reset everyone's 2FA |
| `BACKUP_KEY` | Encrypts the nightly backups | The backups made with it cannot be opened | Set a new one, and protect or destroy the old backups |

Make them on the server itself:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # JWT_SECRET
npm run key:generate                                                        # the encryption key file
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # BACKUP_KEY
```

The server does not start with a weak or missing `JWT_SECRET` unless `NODE_ENV` is `development` or `test`, and in
production does not start without the encryption key. `BACKUP_KEY` must not be the encryption key.

**Keep offline copies** of the encryption key file and `BACKUP_KEY`, apart from the server and apart from the
backups, with people the system's owner names. A backup without them is of no use.

### A new encryption key version

The file holds a version and its keys: `{ "current": 1, "keys": { "1": "<64 hex characters>" } }`.

1. Keep a copy of the file.
2. Add `"2": "<64 new hex characters>"` to `keys` and set `current` to `2`. **Keep version 1**: what it encrypted still
   needs it.
3. Restart the app. New and reset authenticator set-ups use version 2; the others keep working with version 1.

There is no script that re-encrypts old values. To retire version 1, reset the 2FA of everyone set up under it
(Manage Users), then remove it.

### The encryption key is lost

Nobody's authenticator code can be checked. Recovery codes still work, as they do not depend on the key.

1. `npm run key:generate` (move the unreadable file away first) and restart.
2. An administrator signs in with a recovery code, or `npm run admin:create` makes a new one.
3. That administrator resets the 2FA of every other account; each person sets it up again at their next sign-in.

## The first administrator

A production database gets no demo account. After `npm run migrate:up`:

```bash
npm run admin:create
```

It asks for the user name, the full name and the e-mail address, and prints a one-time password **once**. The person
signs in with it, chooses their own password, sets up two-step sign-in with an authenticator app and saves ten
recovery codes. Make a second administrator soon, so one can reset the other.

## Somebody cannot sign in

| What happened | What to do |
|---|---|
| Too many wrong passwords or codes: the account is locked | Wait, or an administrator presses **Unlock** (Manage Users) |
| Every administrator is locked | `npm run admin:unlock` on the server |
| Forgot the password | *Forgot password?* on the sign-in page, or an administrator resets it. Two-step sign-in stays on |
| Lost the phone, has a recovery code | Sign in with the code, then ask for **Reset 2FA** and set up the new phone |
| Lost the phone and the codes | An administrator presses **Reset 2FA** (it ends the person's sessions) |
| The only administrator lost both | `npm run admin:create` under a new user name, then reset the first one's 2FA |
| "Too many failed attempts" for a whole office | The limit is by address (25 refused sign-ins in 15 minutes). Wait 15 minutes; check the proxy passes `X-Forwarded-For` |

A code is refused although the phone shows it: check the server's clock (`date -u`) and the phone's. Codes change
every 30 seconds, and a code works once.

Only an administrator makes, edits or resets an administrator. The lockout's attempts and minutes, and how long a
confirmation of identity lasts, are on the **Settings** page (Sign-In Security).

## Mail

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`true` for port 465), `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM`, and
restart. The start-up log says where mail goes:

| Where | Without `SMTP_HOST` |
|---|---|
| Development | Each message is written as a file in `storage/mail/` (`MAIL_DIR`) |
| Production | Nothing is sent, and the log says so: *Forgot password?* sends no codes |

To check it, use *Forgot password?* for an account with your e-mail address. A failure to send is logged with the
mail server's reason (never the message) and stops nothing else: nothing that moves money waits for mail.

## The nightly jobs

Two cron entries, run as the application's user:

```cron
# the daily jobs (once a day however often they run; today is the UTC date, so keep away from 00:00 UTC)
30 5 * * *  cd /srv/navy-ledger && npm run --silent cron:daily
# the encrypted backup
40 22 * * * cd /srv/navy-ledger && npm run --silent cron:backup
```

Both exit non-zero when something failed, so cron's own e-mail reports it. With Docker, run them from the host:
`docker compose exec -T app npm run cron:daily`.

**The daily jobs** run each module's work in its own transaction. A failed job is tried again at the next run; the
table `job_runs` says what ran and why one failed.

**The backup** puts the database and the uploaded files into one encrypted file,
`BACKUP_DIR/ledger-backup-<date>T<time>Z.tar.gz.enc` (default `storage/backups/`), and removes those older than
`BACKUP_KEEP_DAYS` (14). It needs `mysqldump` (or `mariadb-dump`); set `MYSQLDUMP_PATH` if it is not on the path. When
it fails, the administrators are e-mailed. **Copy the files to another machine**: a backup on the same disk is lost
with it. With Docker, give `storage/backups` a volume or a mounted folder, or the files go when the container does.
A file removed while the backup runs (a photo replaced, say) is left out, and the line the job prints says how many
were; the count `--check` gives is of the files in the backup.

## Restore

Restore into a new, empty database, then point the app at it. The old one stays until you are sure.

1. Check the file opens (changes nothing):
   ```bash
   npm run backup:restore -- storage/backups/<file> --check
   ```
2. Stop the application. As the MySQL administrator, make an empty database and grant the app's user all on it:
   ```sql
   CREATE DATABASE navy_ledger_restored CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   GRANT ALL PRIVILEGES ON navy_ledger_restored.* TO 'navy_ledger'@'localhost';
   ```
3. Restore:
   ```bash
   npm run backup:restore -- storage/backups/<file> --database navy_ledger_restored
   ```
   Uploaded files go into `UPLOAD_DIR` (`--uploads <folder>` puts them elsewhere). A database that has tables is
   refused unless you add `--force`; a wrong key or a changed file is refused before anything is written.
4. Put back the encryption key file the backup was made with (from the offline copy).
5. Set `DB_NAME=navy_ledger_restored`, run `npm run migrate:status` (then `migrate:up` if the code is newer), start
   the app, check `/api/health` and sign in.
6. Record what was lost: everything saved after the backup was taken. Accounts, roles and passwords are as they were
   then, so review those deactivated since.

**Practise it.** Restore the latest backup into a spare database from time to time.
