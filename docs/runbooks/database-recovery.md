# Database Recovery

The commands use the development names from `docker-compose.yml` (database and user `navy_ledger`, password
`navy_ledger_password`). Use your own values, and do not leave a real password in the shell history.

## Back up

Before every deployment, and on a schedule. The nightly backup (`npm run cron:backup`) is encrypted and holds the
uploaded files too: [Keys, mail and backups](keys-mail-and-backups.md) says how to make and restore it. The commands
below are for a plain dump by hand, which is **not** encrypted.

With Docker:

```bash
docker compose exec -T db mysqldump -unavy_ledger -pnavy_ledger_password \
  --single-transaction --no-tablespaces navy_ledger > ledger-backup.sql
```

Without:

```bash
mysqldump -h127.0.0.1 -unavy_ledger -p \
  --single-transaction --no-tablespaces navy_ledger > ledger-backup.sql
```

Check it: the last line is a `-- Dump completed on ...` comment.

```bash
tail -n 1 ledger-backup.sql
```

- Keep backups on another machine, protected like the database: they hold everything, password hashes included.
- **Restore a backup into a spare database from time to time.** A backup never restored is only a hope.
- Uploaded files are not in the dump ([Uploads and storage](storage-and-uploads.md)). Back up both at the same time.

## Restore

A dump replaces the tables it holds but leaves any table made since. Restore into an empty database.

1. Stop the application (`docker compose stop app`, or your process manager).
2. Keep a backup of the present database, even a damaged one.
3. As the MySQL administrator, empty the database:
   ```sql
   DROP DATABASE navy_ledger;
   CREATE DATABASE navy_ledger CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
   The user's grant on the database stays.
4. Load the backup:
   ```bash
   docker compose exec -T db mysql -unavy_ledger -pnavy_ledger_password navy_ledger < ledger-backup.sql
   mysql -h127.0.0.1 -unavy_ledger -p navy_ledger < ledger-backup.sql     # without Docker
   ```
5. `npm run migrate:status`: the backup carries the `migrations` table, so anything newer than the backup is
   `PENDING`. Run `npm run migrate:up` if the running code needs it.
6. Start the application, check `/api/health` and sign in.
7. Record what was lost: everything saved after the backup was taken.

A restore also brings back the accounts, roles and passwords as they were then. Review accounts deactivated since.

## The database is unavailable

`/api/health` answers 503 `DB_UNAVAILABLE`, or the server exits with `Database connection failed`.

1. Is MySQL running? `docker compose ps`, or your service manager. Read its log: `docker compose logs --tail=200 db`.
2. Is the disk full?
3. Are `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` right? Test with
   `mysql -h<host> -u<user> -p <name> -e "SELECT 1"`.
4. Too many connections? Each server process holds up to `DB_POOL_LIMIT` (10).

The running server reconnects by itself when the database returns. A server that could not reach the database at
start-up has exited: start it again.
