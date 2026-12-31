# Database and Migrations

## Conventions

- MySQL 8, `utf8mb4_unicode_ci`, InnoDB; its own database, shared with nothing
- `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY`, with `created_at`, `updated_at` and `created_by` on a table of records
- A declared foreign key for every link: the Static Tables read them to refuse deleting a row in use
- Lookup tables start with `ref_` and have `id`, `name`, `sort_order` and `is_active`
- Amounts `DECIMAL(19,2) NOT NULL`, periods `CHAR(6)` (`YYYYMM`), dates `DATE` or `DATETIME`, a missing date `NULL`
- Parameterised SQL only, and all of it in `*.repo.js`
- No stored procedures, functions, triggers or views, and no generated columns: a dump by MariaDB's client cannot be
  loaded into MySQL with them. An ordinary column held by a `CHECK` does the same (`fund_periods.open_fund_id`)

## The tables now

`roles`, `privileges`, `role_privileges`, `users`, `user_sessions`, `password_reset_codes`, `audit_trail`, `settings`,
`ref_rank`, `ref_state`, `ref_local_government`, `ref_relationship`, and the migrator's own `migrations`.

## Migration files

They live in `src/db/migrations/`, named `20261228_WWNNNN_name.sql`, where `WW` is the package's number:

```text
20261228_010000_create_roles_privileges.sql
```

Each has both sections:

```sql
-- UP
CREATE TABLE example (...);

-- DOWN
DROP TABLE example;
```

| Command | Does |
|---|---|
| `npm run migrate:make <WW> <name>` | A new empty file, next in the block, for example `npm run migrate:make 04 create_funds` |
| `npm run migrate:up` | Applies everything pending, as one batch |
| `npm run migrate:status` | Lists each file: `APPLIED`, `PENDING`, `CHANGED` or `MISSING` |
| `npm run migrate:down [n]` | Undoes the last `n` **batches** (default 1). Throw-away databases only |
| `npm run migrate:fresh` | Drops every table, migrates and seeds. Refused when `NODE_ENV=production` |

The `migrations` table keeps each file's name, batch and checksum. **Never edit or delete an applied file:** the
migrator then reports `CHANGED` or `MISSING` and applies nothing. Add a new one.

The migrator holds a named lock while it runs and stops at the first failed statement. MySQL commits schema changes at
once, so a file that fails part way stays `PENDING` with its earlier statements applied. See
[a migration stopped half way](../runbooks/migrations.md#a-migration-stopped-half-way).

A worked example of a table is in [Creating and Maintaining Modules](modules.md#step-1-create-the-table).

## Seeds

Seeds live in `src/db/seeds/`, run in file name order and **run again every time**, so they only add what is missing
(`INSERT IGNORE`, or `INSERT ... WHERE NOT EXISTS`) and never overwrite a value someone changed.

| File | Holds |
|---|---|
| `001_static_tables.sql` | Starting values of the Static Tables |
| `002_demo_roles.sql` | Demo roles and their privileges |
| `003_demo_users.sql` | Demo accounts, all with a public password |
| `004_demo_ledger.sql` | Demo funds and chart. NAVIP and the Dependant Fund are collected once a year, usually from June |
| `005_demo_members.sql` | Demo banks, and the demo roles' grants in Personnel and Contribution. Members are never seeded |
| `007_school.sql` | The 17 schools of the scheme (not demo data) |
| `008_demo_school.sql` | The demo roles' grants in the School. Students are never seeded |

Read [what the seeds do](../runbooks/deployment.md#read-this-first-what-the-seeds-do) before running them anywhere
that is not a development machine. `npm run seed` also syncs the privilege catalogue first, so a seed can grant from
it.

## Transactions

Use `db.transaction()` when a save touches more than one row or table, and write the audit row inside it.
