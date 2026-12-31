# Payroll: what the ledger reads from NAVY-PAYROLL

Source: the `hicadsystems/NAVY-PAYROLL` repository, read only, at its merge of pull request 159 (23/12/2026). Cited as
`P:path:line`. `P:manifest:line` means `package/shared/manifest.js` inside
`P:vendor/navy-payslip-sync-0.1.4.tgz`.

Sections 1 to 14 were written from code and documents alone, before the owner's export of the structure
(`payroll-structure/hicaddata.sql`, cited as `S:line`) and before the payroll app was run here with made-up people. **Section 15 has what those two
showed and wins wherever it says something else.** What is marked **UNCONFIRMED** and is not in section 15 is still so.

## 1. Read this first

1. **There are two installations.** Payroll is calculated on an office server with no network connection. The online
   server holds copies of selected tables, moved by an encrypted package file (`P:docs/payslip-sync/01-system-plan.md:9`,
   `:17`). The ledger, being online, sees only the copies.
2. **The office may still run the old SQL Server payroll, not this repository's MySQL one.** The sync plan says "Today
   the office runs the legacy MSSQL system. Later it runs the new MySQL payroll" (`P:docs/payslip-sync/01-system-plan.md:10`).
   Formats and rules of the online rows may therefore come from the SQL Server system. **UNCONFIRMED.**
3. **A row being present does not mean it is final.** New IPPIS rows and history months are written to the online tables
   before the month is published (`P:services/sync/run.service.js:298-316`,
   `P:docs/payslip-sync/02-architecture.md:97`). Gate every read on `sync_publications` and on the payroll period.
4. **Loan balances in the payroll data-entry table do not reach the online server.** `py_payded` is not in the list of
   synced tables (`P:manifest:92-150`).
5. **IPPIS rows are only those the import accepted.** Skipped people and amounts are not stored anywhere (section 11).

## 2. The databases

### 2.1 Six class databases

| Package key | Class code | Readme class name (order inferred) |
| --- | --- | --- |
| `officers` (also the central database) | 1 | Officers |
| `wofficers` | 2 | Warrant Officers |
| `ratings` | 3 | Rate A |
| `ratingsA` | 4 | Rate B |
| `ratingsB` | 5 | Rate C |
| `juniorTrainee` | 6 | Trainees |

Keys and codes: `P:manifest:33-55`, `P:services/sync/db.js:37-44`. Class names: `P:readme.md:73-78`, matched to keys by
position (inference). Note that the key `ratingsA` is Rate **B**, not Rate A.

- The database for a class is `py_payrollclass.db_name` for its `classcode`, read from the central database
  (`P:services/sync/db.js:125-143`, `P:routes/user-dashboard/payslips/userpayslip.js:21-22`). The names in settings
  (`MYSQL_DB_OFFICERS` and so on, `P:config.js:36-41`) are a fallback only. The ledger must not hard-code database names.
- The usual names are `hicaddata` (central and officers) and `hicaddata1` to `hicaddata5`
  (`P:manifest:87-88`); an installation may add a prefix
  (`P:config/sql/migrations/20261022_184500_py_ipis_payhistory_everywhere.sql:8`).
- A member's class is `hr_employees.payrollclass` (a class code) (`P:sp_extractrec_optimized.sql:81-82`).
- **A class transfer moves the member's rows.** Pay history and IPPIS history are copied to the new class database and
  deleted from the old one (`P:routes/administration/payrollclassChange.js:224-225`, `:867`, `:911`). Online, a month
  package never deletes `py_payhistory` rows (`P:manifest:10`, `:121-128`), so the same person can have rows in two
  class databases online.

### 2.2 What is central

The central database is the officers one (`P:config/db.js:552`, `P:manifest:55`).

| Central only | Evidence |
| --- | --- |
| `hr_employees` (all staff; class databases have no copy online) | `P:services/sync/README.md:42`, `P:manifest:102-110` |
| `py_payrollclass`, `ac_months` and the lookups `py_bank`, `py_pfa`, `ac_businessline`, `ac_costcentre`, `py_elementtype` (online) | `P:manifest:87-101` |
| `sync_publications`, `sync_packages`, `sync_runs`, `sync_table_state` | `P:services/sync/schema.js:14-101`, `P:services/sync/README.md:13` |

Each class database has its own `py_stdrate`, `py_masterpayded`, `py_mastercum`, `py_payhistory` and
`py_ipis_payhistory` (`P:manifest:111-150`).

Two documents and the code disagree, so both points are **UNCONFIRMED** until seen on the server:

- `P:docs/payslip-sync/02-architecture.md:71` says each class database has its own `hr_employees`;
  `P:services/sync/README.md:42` says only the central one does.
- The application reads `py_elementtype` from the class database, not the central one: it is commented out of the list
  of central tables (`P:config/db.js:27`), while the manifest says it lives only in the central database online
  (`P:manifest:87-93`).

## 3. Tables the ledger needs

### 3.1 `py_payhistory` (class database): own payroll, closed months

One row per staff, year and pay code, with twelve sets of month columns. Key `(his_empno, his_year, his_type)`
(`P:manifest:121-128`). The repository does not create that key; it only checks for it
(`P:config/sql/navy-monthend-tax-to-history.sql:66-78`).

| Column | Meaning | Evidence |
| --- | --- | --- |
| `his_empno` | service number | `P:services/helpers/historicalSqlTransform.js:197-200` |
| `his_year` | calendar year, whole number | `:215-217` |
| `his_type` | pay code, or `PY01` net pay, `PY02` tax, `PY03` round-up | `:171-173`, `:219` |
| `amtthismth1` to `amtthismth12` | amount for that month | `:202` |
| `totamtpayable<m>`, `totpaidtodate<m>`, `Initialloan<m>`, `payindic<m>`, `nmth<m>`, `loan<m>` | loan and recurring-item figures at that month | `:203-208` |
| `bankcode<m>`, `bankbranch<m>`, `bankacnumber<m>` | bank at that month | `:209-211` |
| `createdby`, `datecreated`, `modifiedby`, `datemodified` | stamps | `:212-215` |

- Month-end copies pay elements and net pay into it (`P:config/sql/navy-monthend-tax-to-history.sql:6-7`; procedure
  body **UNCONFIRMED**). Tax is added by a separate step (`P:services/helpers/monthendTaxHistory.js:28-43`,
  `P:routes/administration/monthendProcessing.js:159-166`).
- The application's own history view takes only amounts above zero (`P:services/helpers/historicalSqlTransform.js:218`).
  Whether negative lines exist is unknown; the ledger must read every non-zero amount and show negatives.

### 3.2 `py_masterpayded` and `py_mastercum` (class database): the working month

`py_masterpayded`: one row per staff and pay code, **no period column**. Columns read: `his_empno` (also spelt
`his_Empno`), `his_type`, `amtthismth`, `totamtpayable`, `initialloan`, `nmth`, `payindic`
(`P:services/Reports/payslipGenerationService.js:221-232`), plus `totpaidtodate`, `loan` and bank columns (inferred from
the history view, `P:services/helpers/historicalSqlTransform.js:197-215`). Key `(his_Empno, his_type)`
(`P:manifest:129-135`).

`py_mastercum`: one row per staff and **month number**, **no year**: `his_empno`, `his_type` (1 to 12), `his_grossmth`,
`his_taxmth`, `his_netmth`, `his_roundup`, to-date columns (`P:services/Reports/payslipGenerationService.js:193-203`,
`P:services/helpers/monthendTaxHistory.js:33-38`, `P:services/helpers/historicalSqlTransform.js:234-249`).

Traps:

- `py_masterpayded` keeps rows of staff who have left or were stopped. Payroll's own totals count only staff with a
  `py_mastercum` row for the month (`P:services/payroll-calculations/payrollCalculation.js:58-68`,
  `P:controllers/payroll-calculations/payrollCalculation.js:46-47`).
- The table is refilled by the master file update (stage 888). From month-end until then it still holds the closed
  month, while `py_stdrate` already shows the next one (inference from
  `P:services/file-update/masterFileUpdate.js:56-62` and `P:routes/administration/monthendProcessing.js:240-251`).
- A `py_mastercum` row for month 3 could be last year's.

**The ledger should not post from these two tables** unless the owner decides to take a month before payroll has closed
it (see [differences.md](differences.md), section 4).

### 3.3 `py_ipis_payhistory` (class database): IPPIS lines

Primary key `(period, numb, Type)` (`P:config/sql/migrations/20261021_173000_payroll_index_fixes.sql:39`).

| Column | Meaning | Evidence |
| --- | --- | --- |
| `numb` | service number | `P:routes/utilities/ippis-payment.js:485-498` |
| `period` | text `YYYYMM` | `:355-356` |
| `Type` | pay code (the CSV column heading) | `:405-418`, `:493` |
| `bpm` | **amount** | `:494` |
| `bpc` | first two letters of the code, upper case | `:474`, `:495` |
| `bp` | description, first 40 characters of `elmDesc` | `:414`, `:496` |
| `bpa` | category text: `TAXABLE PAYMENT`, `NON-TAXABLE PAY`, `DEDUCTIONS`, `LOAN`, `OTHER` | `:475-480` |
| `datecreated`, `createdby` | stamps; this import does not set `createdby` | `:486`, `P:docs/payslip-sync/05-contracts.md:78` |

`bpc` is the prefix and `bpm` the amount, whatever the names suggest.

### 3.4 `py_elementtype`: pay codes

Columns: `PaymentType`, `elmDesc`, `Ledger`, `perc`, `std`, `maxi`, `bpay`, `yearend`, `Status`, `dependence`,
`payfreq`, `pmonth`, `freetax`, `createdby`, `datecreated`, `ipis` (`P:routes/refrence-tables/payelements.js:52-55`).

- `PaymentType` is at most 6 characters on the screen and saved upper case
  (`P:public/sections/pay-element-description.html:14`, `P:routes/refrence-tables/payelements.js:40`); `elmDesc` at
  most 35 (`P:public/sections/pay-element-description.html:19`).
- `Ledger` is chosen from the payroll's account chart `accchart` (`P:routes/refrence-tables/dropdownhelper.js:30`,
  `P:public/sections/pay-element-description.html:287`). `accchart` is not synced (`P:manifest:91-150`). Whether these
  accounts have anything to do with the ledger's chart is unknown.
- `ipis` is the Yes/No field labelled "required by IPPIS"
  (`P:public/sections/pay-element-description.html:117`, `:601`).
- Codes can be edited and deleted freely, with no check for use (`P:routes/refrence-tables/payelements.js:195`, `:284`).

### 3.5 `py_stdrate` row `type = 'BT05'` (each class database): the payroll period

`ord` = year, `mth` = month, `pmth` = previous month, `sun` = processing stage, `sat` = validation stage
(`P:routes/administration/monthendProcessing.js:22-27`, `P:routes/data-entry/paymentDeductionsValidation.js:3-19`).
Each class has its own period and stage. `BT03` and `BT04` are other rows of the same table, not pay codes
(`P:routes/refrence-tables/overtime.js:14`, `:69`).

### 3.6 `sync_publications` (central database): published months

`database_name` (the **package key**, for example `ratingsA`, not the schema name), `period` CHAR(6) `YYYYMM`, `status`,
`staff_count`, `total_net` DECIMAL(20,4), `package_id`, `run_id`, `prepared_at`, `published_by`, `published_at`,
withdrawn and rolled-back stamps. Primary key `(database_name, period)` (`P:services/sync/schema.js:84-100`).

### 3.7 `hr_employees` (central database): matching members

Columns that payroll sends online: `EMPL_ID`, `Surname`, `othername`, `Title`, `gradelevel`, `bankcode`, `BankACNumber`,
`pfacode`, `nsitfcode`, `factory`, `location`, `payrollclass`, `dateleft` (`P:manifest:58-72`). The same table holds
login data owned by the website (`P:docs/payslip-sync/01-system-plan.md:54`). The ledger's login should be granted
only the columns it needs.

## 4. Pay codes by prefix

The first two letters of the code decide what it is.

| Prefix | What it is | Evidence |
| --- | --- | --- |
| `BP`, `BT` | earnings (taxable) | `P:services/Reports/reportServices.js:373` |
| `PT` | non-taxable allowance | `:375`; `P:routes/utilities/ippis-payment.js:478` |
| `FP` | tax-free allowance | `P:services/Reports/reportServices.js:374` |
| `PU` | counted with `PT` in one report only; meaning unknown | `P:services/Reports/reconciliationService.js:214` |
| `PR` | **deduction** | `P:services/Reports/reportServices.js:376` |
| `PL` | **loan** (repayment) | `:310`, `:377` |
| `PY01`, `PY02`, `PY03` | net pay, tax, round-up; history rows, not pay elements | `P:services/helpers/historicalSqlTransform.js:171-173` |

- Payroll's net is `BP` + `BT` + `PT` − `PR` − `PL`: deductions and loans are stored as positive amounts
  (`P:services/payroll-calculations/payrollCalculation.js:62-66`).
- There is **no contribution category**. A fund contribution can only be a particular `PR` code (or `PL` for a loan).
  Which codes belong to which fund cannot be told from the code. `PR309` is used as the housing fund (NHF) code
  (`P:services/helpers/periodValidatorService.js:343`); `PR3…` codes are treated as pension in the history view
  (`P:services/helpers/historicalSqlTransform.js:241`).
- A commented-out condition suggests some `PR` items with indicator `T` once counted as loans
  (`P:services/Reports/reportServices.js:311`).

## 5. How a month is processed and closed

Each class database is processed on its own. `BT05.sun`:

| `sun` | Meaning | Set by |
| --- | --- | --- |
| 0 | data entry open | month-end (`P:routes/administration/monthendProcessing.js:240-251`); recall (`P:controllers/file-update/recallPayment.js:21`) |
| 666 | data entry closed, payroll files saved | `P:controllers/file-update/savePayroll.js:34` (needs `sat` = 600, `:17`) |
| 775 | first report | `P:controllers/file-update/personnelData.js:54` |
| 777 | second report | `P:controllers/file-update/inputVariable.js:51` |
| 888 | master files updated | `P:controllers/file-update/masterFileUpdate.js:91`; after a restore (`P:controllers/payroll-calculations/restore.js:15`) |
| 889 | backup taken | `P:controllers/payroll-calculations/backup.js:16` |
| 999 | calculated, ready for month-end | `P:controllers/payroll-calculations/payrollCalculation.js:17` |

- `sat`: 0 open, 500 locked for validation, 600 all rows verified, 700 saved
  (`P:routes/data-entry/paymentDeductionsValidation.js:6-13`).
- Separate routes move `sun` forward, back to 0 or advance the month with no stage check
  (`P:routes/refrence-tables/overtime.js:170-197`, `:214-221`, `:233-247`). The stage is not a safe proof by itself.
- **Month-end** needs `sun` = 999 (`P:routes/administration/monthendProcessing.js:105`), refuses a month already in
  `py_monthend` (`:115-129`), calls `py_py37Monthend` (`:151`), records `py_monthend` (`:212-223`), then sets `mth` to
  the next month with `sun` = `sat` = 0 (`:240-251`).
- **December:** month-end leaves `mth` = 12 and the same year, with `pmth` = 12 (`:231-251`). Year-end later sets `ord` + 1, `mth` = 1,
  `pmth` = 0 (`:491-533`). Between the two, December is closed although `BT05` still shows it.
- `py_monthend` (`process_year`, `process_month`, `employees_processed`, `records_processed`, `datecreated`,
  `createdby`) is the office record of closed months, but it is **not synced** (`P:manifest:91-150`).

## 6. Publishing to the online server

The only "published monthly figures" are those of Payslip Sync. (The emolument form's "payroll sync" screen is a
different thing: it pushes form data into payroll, `P:public/emolument-sections/admin/payroll-sync.html:55-56`.)

**What is sent** (`P:manifest:91-150`):

| Table | Month package | When applied |
| --- | --- | --- |
| lookups, including `py_elementtype` | whole table | before publishing |
| `hr_employees` | payroll columns, matched rows updated, new added, none deleted | before publishing |
| `py_ipis_payhistory` | rows of one period replaced | before publishing |
| `py_payhistory` | only the month columns closed since the last package | before publishing |
| `py_masterpayded`, `py_mastercum`, `py_stdrate` | whole table | at "Go live" |

`py_payded`, `py_monthend`, `py_cumulated`, `py_payind` and `accchart` are not sent.

**Statuses** of `sync_publications`: `prepared`, `published`, `withdrawn`, `rolled_back`.

- A verified, loaded package marks its period `prepared`; a period already `published` stays `published` while new data
  is applied to it (`P:services/sync/publication.service.js:53-66`).
- "Go live", pressed by a user with the sync role, swaps the tables and marks the period `published`
  (`P:services/sync/golive.service.js:38-80`, `P:routes/sync/admin.routes.js:184-186`).
- A published period can be **withdrawn** (`P:services/sync/golive.service.js:91-97`) and re-published (`:50-55`), or the
  latest package **rolled back**, which puts the old data back (`:105-129`).
- For payslips, a period with no row is treated as visible if it is older than the first synced one, or if nothing was
  ever synced (`P:services/sync/publication.service.js:38-49`). The ledger must not copy that rule.
- The period of a package is chosen at export, "default: current period" (`P:docs/payslip-sync/02-architecture.md:84`).
  Closed history months travel inside it as `payhistoryMonths` (`P:docs/payslip-sync/05-contracts.md:96-97`) and get
  **no publication row of their own**. The exporter's code is not in this repository, so which `BT05` state it exports
  is **UNCONFIRMED**.
- `staff_count` and `total_net` come from the package and are taken from `py_mastercum` for the period's month
  (`P:docs/payslip-sync/05-contracts.md:116`, `P:services/sync/run.service.js:306-316`). They are the only control totals
  sent. There are no totals per pay code.
- The month package replaces IPPIS rows for the exported period only (`P:manifest:111-119`). An IPPIS file imported at
  the office after that month was exported may never reach the online server. **UNCONFIRMED.**

## 7. Past months and periods

- History is `py_payhistory` (own payroll: `his_year` plus a column per month) and `py_ipis_payhistory` (IPPIS:
  `period` text `YYYYMM`).
- A past month has own-payroll history when `PY01` rows have `amtthismth<m>` above 0
  (`P:services/helpers/periodValidatorService.js:205-215`).
- The ledger must turn a month into a column name from a checked whole number 1 to 12, never from input text.

## 8. Service numbers

- A free-text column: `hr_employees.Empl_ID`, repeated as `his_empno`, `numb` and `Empl_id`. No format rule was found.
- People type it with `/`, `-`, spaces, or no separator, or digits only; the website strips
  space `/` `-` `.` `_` and upper-cases to compare (`P:routes/user-dashboard/emolument/emolument.search.js:6-20`,
  `:44-78`). Templates show two letters, a slash, digits and sometimes a final letter (`NN/…`, `NA/…`).
- It can be **changed**. The change rewrites payroll tables in the current class database
  (`P:routes/administration/changeregNo.js:45-46`, `:205-290`). Online, the old-number rows are not deleted
  (`P:manifest:10`), so the same person can appear under both numbers. The ledger needs its own member identifier and a
  list of former numbers.

## 9. Loans and balances on the payroll side

`py_payded` (office only; key `(Empl_ID, type)`,
`P:config/sql/migrations/20260211_111703_py_payded_constraint.sql:42`):

| Column | Meaning | Evidence |
| --- | --- | --- |
| `amtp` | "Payment Amount" / "Amount Payable" per month | `P:public/sections/payments-deductions.html:240-244`, `:318` |
| `amttd` | "Amount to date" | `:262-268` |
| `nomth` | months (tenor) | `P:routes/file-upload-helper/paydedUpload.js:57-61` |
| `payind` | `T` temporary, `P` permanent | `:601-630` |
| `mak1` | `Yes` = stopped; sets `amtp` to 0 | `P:routes/data-entry/paymentDeductions.js:892` |
| `amt`, `amtad` | a one-off variation: `amtad` holds `Add` or `Deduct`, `amt` the amount; on ordinary rows `amtad` is a number | `P:routes/file-upload-helper/variationUpload.js:11`, `:60` |
| `verifiedby`, `dateverified`, `batchName` | verification and upload batch | `P:config/sql/migrations/20260624 151352 payded verification columns.sql:25`, `:45` |

- Online, loan figures come only from `py_masterpayded` and `py_payhistory` (`totamtpayable`, `initialloan`, `nmth`,
  `totpaidtodate`, `loan`).
- **The meaning of `totamtpayable` is UNCONFIRMED.** The payslip shows it as the loan **balance**, zeroed below 5
  (`P:services/Reports/payslipGenerationService.js:389-397`); the loan analysis report shows the same column as the
  **original loan** (`P:services/Reports/reportServices.js:301`). The calculation procedure is not available.
- The ledger should treat payroll loan figures as something to compare with, and hold its own loan balances from what
  was actually deducted.

## 10. Payroll control totals available

| Total | Where | Note |
| --- | --- | --- |
| Net pay and staff count per database and period | `sync_publications.total_net`, `staff_count` | from `py_mastercum` |
| Net pay per staff | `py_payhistory` `PY01` | closed months |
| Deductions per pay code | none stored; the ledger sums the lines | |

So "compare with payroll's own totals" (plan section 5) can check net pay and head count, but **not** the deduction
lines taken. A per-code total has to come from payroll as a report, or be typed in.

## 11. IPPIS import and what it skips

`POST /ippis/import` (`P:routes/index.js:219`, `P:routes/utilities/ippis-payment.js:307`). Input: CSV, at most 10 MB
(`:38-46`); first column is the service number, every other heading is a pay code (`:397-399`). The user picks year and
month; the year must be 2024 to 2050 (`:325-333`); the period is independent of `BT05`.

In order:

1. All rows of that period in the current class database are deleted first; the screen always asks for this (`P:public/sections/ippis-payments.html:868`,
   `P:routes/utilities/ippis-payment.js:358-363`).
2. A column whose heading is not a `py_elementtype.PaymentType` is skipped; its heading is returned, its money is not
   totalled (`:405-418`, `:456`).
3. A row with an empty service number is reported (`:431-437`).
4. A person not found in `hr_employees` with the chosen class is skipped with the whole row: **only a count**, no number,
   name or amount (`:440-448`).
5. Empty and zero cells are skipped (`:459`).
6. A cell that is not a number is skipped and listed; only the first 10 are returned (`:461-470`, `:524`).
7. The same person and code twice: the last value replaces, amounts are not added (`:488-489`). A repeated column
   heading also keeps only the last one (tried with the same parser version, `csv-parse` 6.1.0, on made-up data).

Silent wrong values, tried with the same parser settings on made-up data (`:374-380`, `:461`):

- an amount written with a thousands separator, `"1,234.50"`, is stored as **1**;
- a number-like service number loses leading zeros.

Also: the payroll class comes from the form and is not checked against the database (`:311`, `:442`); the check step
looks at only five rows (`:244-245`) and reads `hr_employees` from a different place than the import does (the import's
connection is not redirected to the central database, `:308`, `:440`, `P:config/db.js:98`); the uploaded file is deleted
(`:512`) and the result is not saved. A period can also be deleted whole with one call (`DELETE /ippis/period/:period`).

**How to detect skipped amounts:** not from the payroll database. The only way is to give the ledger something outside
it: the IPPIS total per period (plan section 5), better per pay code, or the IPPIS file itself, which the ledger can
read and compare line by line with `py_ipis_payhistory`. A single grand total must be of the same columns the import
keeps (all categories, earnings included) to be comparable; a total per pay code avoids that.

## 12. What the ledger's payroll link must read

One read-only MySQL login on the **online** server, `SELECT` only.

### 12.1 Central database

| Table | Columns | Use |
| --- | --- | --- |
| `py_payrollclass` | `classcode`, `classname`, `status`, `db_name` | find the class databases |
| `sync_publications` | all | which periods are published, control totals, detect re-publication |
| `sync_runs` | `id`, `status`, `started_at`, `finished_at`, `live_at` | refuse to read while a package is being processed |
| `sync_packages` | `id`, `seq`, `kind`, `period`, `status`, `header_json` | which package and months are applied |
| `py_elementtype` | `PaymentType`, `elmDesc`, `Status`, `ipis` | pay code list for the mapping screen (check class copies too, section 2.2) |
| `hr_employees` | `EMPL_ID`, `Surname`, `othername`, `Title`, `payrollclass`, `dateleft` | member matching |

### 12.2 Each class database

| Source | Table | Columns |
| --- | --- | --- |
| Navy payroll | `py_payhistory` | `his_empno`, `his_year`, `his_type`, `amtthismth<m>`; for loans also `totamtpayable<m>`, `totpaidtodate<m>`, `Initialloan<m>`, `nmth<m>`, `payindic<m>`, `loan<m>`; `datecreated`, `datemodified` |
| IPPIS | `py_ipis_payhistory` | `numb`, `period`, `Type`, `bpm`, `bpc`, `bp`, `datecreated` |
| period check | `py_stdrate` where `type = 'BT05'` | `ord`, `mth`, `pmth`, `sun` |
| only if the owner takes a month before it is closed | `py_masterpayded` joined to `py_mastercum` (`his_type` = month) | as in section 3.2 |

### 12.3 Rules for the take (recommended; from the findings above)

1. Own payroll, month M: take from `py_payhistory` once `BT05` for that class is past M (December is closed when `mth` = 12 and
   `pmth` = 12, to be confirmed; `mth` = 12 with `pmth` = 11 is December still open), a period M or later is `published` for that database, and no sync run
   is in progress. Keep non-zero lines of the mapped codes; ignore `PY…` rows except to compare net pay.
2. IPPIS, month M: take rows with `period` = M only when `sync_publications` for M is `published`.
3. Store what was read (the lines, `package_id`, `run_id`, `published_at`) with the batch, and post from that copy, not
   from a second read.
4. On later visits compare again. Withdrawn, rolled back or changed figures are shown to the officer and corrected by
   reversal, never edited (plan section 4).
   (Since 30 and 31/12/2026: which of 1 and 2 counts is `ipis` of the pay code, Yes for IPPIS and anything else for the Navy; `Status` is of now, not of the month, and decides nothing about a line.)
5. Never-twice keys must cover the member line (source, period, service number, pay code) as well as the class, because a
   class transfer or a changed number can bring the same line again.
6. Show every line whose code is not mapped or whose service number is not a member.
7. Read amounts as decimal strings. The payroll app turns decimals into floating point
   (`P:config/adapters/mysql-adapter.js:86`); do not copy that.

## 13. Faults not to copy

| Fault | Evidence |
| --- | --- |
| Money handled as floating point | `P:config/adapters/mysql-adapter.js:86`, `P:routes/utilities/ippis-payment.js:461` |
| Silent skip of people; no record of an import | `:445-448`, `:512-528` |
| Replace-all then insert, keeping no old copy | `:358-363` |
| Status moved by hand with no check | `P:routes/refrence-tables/overtime.js:170-247` |
| Period and status held in columns named `sun`, `sat`, `ord` | `P:routes/administration/monthendProcessing.js:22-25` |
| Twelve month columns for one amount | `P:services/helpers/historicalSqlTransform.js:202-211` |

## 14. To confirm on the server

1. Is Payslip Sync in use, and has a package reached the online server? Do `sync_publications` rows exist?
2. Which payroll runs at the office today, SQL Server or this MySQL one? Which system's data is online?
3. Real names of the six databases; contents of `py_payrollclass`.
4. **Answered by the structure (15.1).** Definitions (only) of `py_payhistory`, `py_masterpayded`, `py_mastercum`, `py_ipis_payhistory`, `py_elementtype`,
   `py_stdrate`, `hr_employees`: column types, decimal places, keys, collations.
5. Where `py_elementtype` and `hr_employees` exist online and at the office (central only, or per class).
6. At which point of the month the office exports; which months `payhistoryMonths` carries; whether IPPIS rows imported
   late are ever sent again.
7. **Answered for month-end (15.3); the meaning of `loan` on a real loan is still open.** Procedures `py_update_payrollfiles`, `py_py37Monthend`, `py_calculate_pay`: what goes into history (leavers' stale
   rows, negative lines), what `totamtpayable`, `loan`, `totpaidtodate` mean.
8. Whether IPPIS is imported at the office or online (an online import is overwritten by the next package for that
   period; `P:services/sync/README.md:43`, `P:manifest:111-119`).
9. That the ledger can be given a `SELECT`-only login across the central and five class databases. The scripts in the
   repository create only a writing user for the sync (`P:scripts/sync-grants.js:24-38`). **It can, on MySQL 8 with the structure we hold; the server itself is still to be asked.**
10. Whether a deduction typed as a yearly amount grows from month to month on real payslips, as it did in the rehearsal (`docs/reports/WP6R.md`).
11. How many decimals real amounts have. The ledger holds out what has more than two.

## 15. What the structure and a rehearsal showed

The structure is the owner's export of the central database from MySQL 9.4: 135 tables and 24 procedures, no records. The rehearsal
(`docs/reports/WP6R.md`) ran the app, its procedures and its exporter with made-up people through two months in all six classes.

### 15.1 Types and keys

| Table | What matters |
| --- | --- |
| `hr_employees` | `Empl_ID` varchar(12), the key. `Title` varchar(15), `payrollclass` varchar(2), `Status` one letter, `exittype` varchar(10), `Location` varchar(10), `command` varchar(15). **Every date is text of eight digits, `YYYYMMDD`.** No `branch`. Phone `gsm_number`, address `HOMEADDR`. Sign-in columns: `password`, `token`, `reset_hash`, `reset_expires_at`, `password_changed_at`, `force_change` |
| `children`, `spouse`, `nextofkin` | Keys `child_id`, `spouse_id`, `nok_id`. Names are there: `chname`, `spname`, `FirstName` and `LastName`. `dateofbirth` and `marrieddate` are real dates |
| `py_masterpayded` | Key `(his_Empno, his_type)`. `amtthismth` decimal(18,3) |
| `py_mastercum` | Key `(his_Empno, his_type)`. `his_netmth` decimal(18,2) |
| `py_payhistory` | Key `(his_empno, his_year, his_type)`. `amtthismth1` to `12` decimal(19,4) |
| `py_ipis_payhistory` | Key `(period, numb, Type)`. `bpm` decimal(19,4). **`numb` is varchar(10), two letters shorter than a service number may be** |
| `sync_publications`, `sync_runs` | Whole-number ids; `total_net` decimal(20,4); `sync_runs.live_at` is empty until Go live |

One person has one line for a code in a month: the keys see to it.

### 15.2 What the codes stand for

| Column | List (central database) | Key and text |
| --- | --- | --- |
| `Title` | `py_title` | `Titlecode`, `Description` |
| `Status` | `py_status` | `StatusCode`, `StatusDescrip` |
| `exittype` | `py_exittype` | `Name`, `Description` |
| `command` | `py_navalcommand` | `navalcmd`, `name` |
| `Location` | `ac_costcentre` | `unitcode`, `unitdesc`: the member's branch |
| `RShipcode` | `py_relationship` | `RShipcode`, `Relationship` |

The app's own list of ranks has 22 places: Trainee, OS, SM, AB, LS, PO, WO, MWO, Cadet, NWO, Midshipman, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm,
Contract, Rtd (`P:public/sections/fixed-amount-rank.html:321-352`). An amount by rank is not found by `Title` but by the first two figures of `gradelevel` (`S:6270-6300`).

### 15.3 How a month behaves

1. **Leavers.** The working month keeps the last lines of people who left. Month-end copies every line above nought into history whether its person was paid or
   not (`S:6440-6470`), so they stand in **every** later month of history too. Whoever was paid has a `py_mastercum` row for the month, and in history a `PY01`
   line. Nobody else was.
2. **Month-end leaves out** `FP` lines and lines of nought or less (`S:6466-6467`). So the same month has fewer lines in history than it had while it was worked on.
3. **A class change moves everything**: the working lines, all history and all IPPIS rows go to the other database. A past month then has the person in another class.
   The package carries it: online the person is in the new database only.
4. **Prepared is not published.** When a package is prepared, `sync_publications` of a month that is published already gets the new package, run, number of staff and net pay **at once**,
   while the working lines stay the old ones until Go live. `sync_runs.live_at` of the row's `run_id` tells the two apart.
5. **Go live** puts new tables in the place of the old ones. A reading that is going on then fails with "table definition has changed". The grants of a reading
   login survive it.
6. **What reaches the online copy of a person** is the 13 columns of section 3.7. The day somebody left arrives. `exittype`, `Status`, phone and address do **not**: online they are what the website holds.
7. **IPPIS:** a person who is not in the class is left out, and the answer gives only how many. The import looks for people and for the names of the months in the class's **own**
   database. A number of more than ten characters stops the whole file. A cell of nought is not stored. A third decimal is.
