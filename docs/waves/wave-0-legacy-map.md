# WP0: the map of the old system

Branch `legacy-map`. Documents only. You own `docs/legacy/` and `docs/reports/WP0.md`, and touch nothing else (WP1 is
running beside you and owns the rest).

## Read first (binding)

- `docs/PLAN.md`, whole.
- The model to follow for shape and depth: `docs/legacy/` in `https://github.com/hicadsystems/NAVALPERS` (public).
- The old code: `https://github.com/hicadsystems/AccountingLedger` (public).
- For the payroll file only: `https://github.com/hicadsystems/NAVY-PAYROLL` (public).

Clone all three outside your working copy, read only.

## Rules

- `docs/PLAN.md` section 3. In particular: no passwords or keys copied or quoted (`appsettings*.json` and the history
  hold some; say only that they are there), and from the sample workbooks in `wwwroot/uploads` only the headers and
  sheet layout, never the rows.
- No SQL copies of procedures. Describe logic in words.
- **Nothing guessed.** Where a rule sits in a procedure whose SQL is missing, give its name, parameters, callers and
  the result columns the C# reads, and mark it **UNCONFIRMED**. Every statement about a rule names its file and line.
- Menus live in the old database, not in the code, so derive the page list from the MVC controllers and views, and say
  which pages nothing links to.

## Write

One file per area, each with: its pages (controller, view, Vue component, API calls, service, repository, tables,
procedures); fields and columns shown; rules read from the C#; what each step writes to the ledger (accounts debited and
credited); upload layouts; printouts; the role check; and the old faults we must not copy.

| File | Content |
| --- | --- |
| `README.md` | How the old system is built, how to trace a page, cross-cutting faults, the file list |
| `accounts.md` | Funds, main and sub accounts, chart, balance sheet setup, receipts, payments, journals, reversal, trial balance and its upload, month-end, year-end, balance sheet, surplus and deficit. How account codes are made (prefix and service number) |
| `members.md` | Person, rank, bank, beneficiaries, service number format |
| `contributions.md` | Amounts by rank, uploads, discrepancies, posting |
| `loans.md` | Types, loan per rank, register, status flow, single and batch approval, schedule, repayment, variance, discrepancy, reversal |
| `claims-navip.md` | Claims, claim types, the 10 percent, outstanding loans, approval, reversal; NAVIP and its dated premiums |
| `investments.md` | Money market, capital market, stocks |
| `school.md` | Students, parents, guardians, schools, classes, fees, payment proposals, discrepancies, defaulters, claims, terms and sessions, reports. **Required by the owner: as deep as loans** |
| `static-tables.md` | Every reference table: columns, page, who uses it |
| `system-admin.md` | Sign-in and fund choice, users, roles, menus, audit, e-mail and SMS |
| `payroll.md` | What NAVY-PAYROLL holds that the ledger needs: the tables for Navy payroll and IPPIS lines, pay codes and their prefixes, the six class databases, how a month is closed and published, where past months are kept, what an IPPIS import skips. File and line for each |
| `sql/tables.md` | Every table and column, from the entities and migrations; money columns with their types; where they disagree |
| `sql/procedures.md` | All procedures called: parameters, callers, result columns, what the name and callers suggest (marked as inference), and **what to look for** when the script arrives |
| `import-map.md` | Old tables and what each holds, for the later import; keys, duplicates and formats to watch |
| `terminology.md` | The old words and the words we should use |
| `differences.md` | **What the plan waits for:** per module, every item as keep, rename, change or add, one line each with evidence and size (S, M, L); then questions for the owner |

## Check

- Every MVC controller and every API controller appears in a file. Show the count both ways in the report.
- Every procedure name in the code is in `sql/procedures.md`. Show how you counted.
- `grep -riE 'password|pwd|api[_-]?key' docs/legacy` shows no value.
- Pick ten statements at random across the files, open the cited lines, and confirm them. List them in the report.

## Finish

Commit, push, write `docs/reports/WP0.md`, push, send one message to the administrator, stop.
