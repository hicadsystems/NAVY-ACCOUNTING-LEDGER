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

`npm run migrate:fresh` on 01/01/2027 makes these, grouped by the module that writes them. The migration that makes a table
is the place to read its columns.

| Module | Tables |
|---|---|
| Sign-in, users, roles | `users`, `user_sessions`, `user_recovery_codes`, `password_reset_codes`, `roles`, `privileges`, `role_privileges` |
| Audit, settings, jobs | `audit_trail`, `settings`, `job_runs` |
| Static Tables | `ref_rank`, `ref_state`, `ref_local_government`, `ref_relationship`, `ref_bank` |
| The ledger (written only by `src/modules/ledger`) | `journal_entries`, `journal_lines`, `account_balances`, `ledger_source_keys`, `ledger_checks` |
| Funds, chart, documents, periods | `funds`, `fund_periods`, `fund_rates`, `fund_collections`, `main_accounts`, `accounts`, `balance_sheet_lines`, `documents`, `document_lines`, `document_numbers`, `month_end_requests`, `opening_balances`, `opening_balance_lines`, `opening_hands`, `opening_loans` |
| Members (written only by the refresh) | `members`, `member_numbers`, `member_ranks`, `member_family`, `member_refreshes`, `member_refresh_changes`, `member_settlements`, `beneficiaries`, `beneficiary_sets` |
| Contributions | `contribution_rate_sets`, `contribution_rates`, `contribution_batches`, `contribution_receipts` |
| Payroll | `payroll_classes`, `payroll_codes`, `payroll_class_codes`, `payroll_code_matches`, `payroll_months`, `payroll_month_codes`, `payroll_lines`, `payroll_seen`, `payroll_seen_codes`, `payroll_differences`, `payroll_postings`, `payroll_posted`, `payroll_supplements` |
| Loans | `loan_types`, `loan_type_changes`, `loan_rates`, `loan_limit_sets`, `loan_limits`, `loans`, `loan_payments`, `loan_payment_items`, `loan_repayments`, `loan_repayment_items`, `loan_receipts`, `loan_receipt_codes`, `loan_receipt_parts`, `loan_refunds`, `loan_refund_parts`, `loan_standings`, `loan_stops` |
| Claims and NAVIP | `claim_types`, `claim_type_changes`, `claim_sets`, `claim_set_amounts`, `claim_fund_accounts`, `claims`, `claim_payees`, `claim_loans`, `claim_documents`, `claim_payments`, `claim_payment_items`, `claim_uploads`, `navip_records`, `navip_record_ranks`, `navip_record_history` |
| Investments | `investment_accounts`, `investments`, `investment_events`, `investment_stocks` |
| The School | `school_schools`, `school_classes`, `school_fees`, `school_amounts`, `school_people`, `school_students`, `school_student_events`, `school_desk`, `school_account_sets`, `school_accounts`, `school_terms`, `school_term_students`, `school_charges`, `school_uploads`, `school_upload_lines`, `school_held_brought`, `school_held_uses`, `school_claims`, `school_deductions`, `school_deduction_rows` |
| The old books | `old_records` |
| The migrator | `migrations` |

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
