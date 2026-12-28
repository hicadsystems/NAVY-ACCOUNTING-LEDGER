# Migration Runbook

For writing a migration see [Database and migrations](../development/database.md).

## Check state

```bash
npm run migrate:status          # docker compose exec app npm run migrate:status
```

| State | Meaning | Action |
|---|---|---|
| `APPLIED` | Run, and the file matches what was run | None |
| `PENDING` | Not run yet | `npm run migrate:up` |
| `CHANGED` | The applied file's text differs from what was run | Put the original text back; put the change in a new migration |
| `MISSING` | Recorded as applied, but the file is not there | Restore the file from the release it came from |

`CHANGED` or `MISSING` stops `migrate:up` altogether, on purpose.

## Apply

Back up first, then:

```bash
npm run migrate:up
npm run migrate:status
```

Everything pending is applied as one **batch**, under a named lock so two runs cannot collide.

## A migration stopped half way

MySQL commits each schema change at once: when statement 2 of 3 fails, statement 1 stays and the file stays
`PENDING`. The error names the file, the statement, the MySQL error and the statements that already ran.

1. Keep the complete output.
2. `npm run migrate:status`: the file is `PENDING`.
3. **Fix forward or undo by hand.** Either way, the database must end up as the file expects when it runs again.
4. Correct the file only if it has never been applied on any database; otherwise add a new migration.
5. `npm run migrate:up`, then `npm run migrate:status`.

If you cannot tell what state the database is in, restore the backup.

## Checksum drift (`CHANGED`)

Restore the original file from version control, then add the change as a new migration:

```bash
npm run migrate:make <WW> fix_something     # WW: the package's two-digit number
npm run migrate:up
```

## Missing migration (`MISSING`)

A file was removed, or the checkout is incomplete. Restore the file exactly as released and check the status. Do not
delete rows from the `migrations` table to hide it.

## Roll back

```bash
npm run migrate:down          # the last batch
npm run migrate:down 2        # the last two
```

The number counts **batches, not files**: one batch may be several files. Look at `migrate:status` first. Use DOWN
scripts only on a throw-away database, or after reviewing what data they lose. Elsewhere, fix forward.

## A fresh database

`npm run migrate:fresh` drops every table, runs every migration and loads the seeds, demo accounts included. Throw-away
databases only; it refuses to run when `NODE_ENV=production`.
