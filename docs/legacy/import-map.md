# Import map: old tables and what each holds

For the later import of the old system's records into the new ledger. It names tables and columns only; it holds no record and no password. Everything here is read from the old code and its model: **no database, backup or uploaded row was read**. Column names and SQL types are listed in [sql/tables.md](sql/tables.md); the live database may differ from the model, so the database script (definitions only) comes first.

`W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`, `P:` = the payroll repository (see [README.md](README.md)). A bare file name is the file cited in full earlier in the same section or in the area's map file.

The import is a later package. It reads records only on the owner's authority; until then only definitions are read (PLAN section 3).

## 1. Decide these first

| # | Question | Why it blocks the import |
|--:|---|---|
| 1 | Can we have the database script (tables, procedures, views, triggers; no data)? | Real keys, constraints, types and tables the code does not know are only there. |
| 2 | Which fund table is right, `pf_Funds` or `npffundType`? | Control accounts and processing month may differ; other records point at one or the other. |
| 3 | Import the full ledger history, or opening balances at a cut-over month plus history for reference? | Decides what is checked and how closed periods are set. |
| 4 | What is the cut-over month, and are all old batches (contributions, loan repayments, loan and claim approvals, school payments) finished first? | Work tables hold unposted money. |
| 5 | Who settles differences between a stored balance and the sum of its history? | Loan applications and opening uploads change balances outside the history. |
| 6 | Who settles duplicate members, and old against new service numbers? | Uploads create members with only a rank and a name; a change of number never re-keys accounts. |

## 2. Rules for every row

| Rule | Detail |
|---|---|
| Nothing is posted again | Imported history is loaded as history. No old claim, loan or contribution run is replayed through the posting engine. |
| Money | Old SQL `money` (4 decimal places) to `DECIMAL(19,2)`. Report every value with a non-zero third or fourth decimal; never round silently. |
| Periods | To `YYYYMM`. Old joined text has no leading zero, and one screen adds year to month. Take the month from the fund's two integers or from the document date; report any value that cannot be read. |
| Member key | Records are linked by `PersonID` in some tables and by service number text in others, and service numbers sit inside account codes. Trim, compare with and without `/`, report blanks, duplicates and unmatched. |
| Balances | Recompute from history, account by account and fund by fund; stop and report on a difference. Never load a stored balance unchecked. |
| Checks | Each document balances within its fund; each fund's total balances; the new trial balance equals the old one for the cut-over month (needs a printed or exported old trial balance). |
| Dates | Uploads were read with the server's culture and screens with the browser's time zone: day and month may be swapped, a date may be a day out. Report 01/01/0001 and dates in the future. |
| Never imported | Password hashes, security stamps, reset codes, connection strings. |
| Exceptions | Every row that cannot be placed goes to an exceptions report that is read and settled. Nothing is dropped or cut short silently. |

## 3. Load order

1. Static lists, keeping old ids where an id carries meaning: ranks, banks, relationships, loan status lists, states.
2. Funds, balance sheet lines, main accounts, chart of accounts.
3. Members, beneficiaries, user accounts (without passwords).
4. Rank amounts, loan types, rate reviews, limits per rank, fund rates.
5. Ledger history, then balances recomputed and compared.
6. Loans, claims, NAVIP, investments.
7. School: states, schools, classes, fees, parents, guardians, students, claims, payments, defaulters.

## 4. Accounts and ledger

SQL types and columns are in `docs/legacy/sql/tables.md`. No data was read; "likely" problems below follow from how the code writes. All money is SQL `money` (4 decimal places) going to `DECIMAL(19,2)`: report any third or fourth decimal.

### npf_Histories
- **Row:** one account line of a posting (`C/Entities/npf_history.cs:16-34`).
- **Keys:** `Id` only. Logical: `fundcode`, `docno`, `acctcode`.
- **Likely duplicates:** opening rows loaded more than once (the upload never clears history, `W/Services/TrialBalanceUpload.cs:30-69`); one document number used by two officers (`W/wwwroot/Vue/components/CaptureFinancialDocument/CaptureFinancialDocumentComponent.vue:248-305`); part-posted documents, since lines post one at a time (`W/Controllers/Api/Transaction/FinancialDocController.cs:69-114`).
- **Formats:** `period` is text; `YYYYMM` from the upload (`TrialBalanceUpload.cs:51`); what procedures write is UNCONFIRMED. `docdate` may be null; documents pass it as text (`FinancialDocController.cs:80`), so check for swapped day and month. `doctype`: `JV` (upload `:52`), `FUND` (`W/Controllers/ContrDiscController.cs:199`), `Receipt`, `Journal`, `Payment` as sent (`FinancialDocController.cs:77`). `docno`: `R`, `J`, `P` + digits; `Open` + fund + yy + mm (`TrialBalanceUpload.cs:49`); period + group prefix, month not zero-padded (`ContrDiscController.cs:151-155`), so ambiguous; `Mend...`; reversals probably end `R`.
- **Checks:** each document balances within its fund; each fund's total balances; `netamt` = debit - credit for every row (sign rule of the procedures unknown); every `acctcode` exists in the chart.

### npf_Ledgers
- **Row:** running balance for a fund and account (`C/Entities/npf_ledger.cs:17-29`).
- **Keys:** `Id`; logical `fundcode` + `acctcode`, not enforced.
- **Likely duplicates:** repeated codes in an opening upload file give repeated rows (`TrialBalanceUpload.cs:73-90`).
- **Problems:** rows zeroed by loan applications (`W/Controllers/Api/Transaction/LoanRegisterController.cs:188-193`); rows removed by `DropNPFLedger`; no period, so the figures are "as at export"; meaning of `balpl` UNCONFIRMED (the upload writes 0).
- **Checks:** recompute from history and report every difference; do not import balances blind.

### npf_Charts
- **Row:** an account (`C/Entities/npf_chart.cs:16-31`).
- **Keys:** `Id`; logical `acctcode`, not unique in the database.
- **Likely duplicates:** same code proposed to two officers; same member under `MMMM-nnn` variants.
- **Formats:** `MMMM-NNNN` (4-digit serial); possibly 5-digit serials if any came from the other padding (`W/wwwroot/Vue/components/LoanRegister/CreateLoanRegisterComponent.vue:241`, method not called now); member accounts `MMMM-<service number>`, service number possibly containing `/` (`W/Controllers/Api/Transaction/AccountHistoryController.cs:28-38`); old service numbers left after a change (`W/Services/ChangeUpload.cs:29-41`). Member rows have `subtype` "0", `ispersonel` true, no `balSheetCode` (`W/Services/ProcesUpload.cs:216-220`). `mainAccountCode` may not match the code's prefix for hand-entered data: check. Trim spaces.
- **Checks:** ledger and history codes with no chart row; chart rows with no main account.

### mainacts
- **Row:** a main account (`maincode`, description, short name, sub type, balance sheet code).
- **Keys:** `Id`; logical `maincode`, not unique.
- **Formats:** 4 characters; typed codes are not checked to be digits (`W/wwwroot/Vue/components/MainAccount/MainAccountComponent.vue:170-190`). `npf_balsheet_bl_code` is text with no foreign key.

### npf_Balsheets
- **Row:** a balance sheet line (`bl_code` unique, `W/Data/ApplicationDbContext.cs:138-140`).
- **Watch:** deleted lines still named by main and chart accounts (`W/Controllers/Api/ReferenceTable/BalanceSheetController.cs:74-83`).

### sub_Types
- **Row:** account kind (`subtype` unique, `W/Data/ApplicationDbContext.cs:142-144`). Screens use fixed lists instead (`W/wwwroot/Vue/components/ChartofAccount/ChartofAccountComponent.vue:86-96`, `MainAccount/MainAccountComponent.vue:98-106`); compare table values with both lists.

### npffundType
- **Row:** a fund as used by sign-in and posting; also processing year and month and the R, P, J counters (`C/Entities/npf_fundType.cs:16-35`).
- **Keys:** `Id` (referenced by loan types and loan registers), `Code` (used in ledger and history).
- **Formats:** month and year are integers, unpadded; counters hold the whole number including the year of first use.

### pf_Funds
- **Row:** a fund as edited on the Fund Type screen (`C/Entities/Pf_fund.cs:16-34`).
- **Watch:** ids and codes may differ from `npffundType`, and records in other tables point at one or the other (see section 4.1 of the map). Match by code, list every difference, and confirm with the owner which account settings are right.

### ac_accounttypes
- Unused by live code; do not import without a reason.

## 5. Members, contributions and static tables

Table names are those of the model (`W/Data/ApplicationDbContext.cs:23-76`); confirm them, the column types and the real
constraints from the database script (definitions only). The live database may differ from the model: several tables have no screen, so
their rows must have been loaded outside the application (inference).

| Old table | One row holds | Keys | Likely duplicates | Formats to watch | Evidence |
| --- | --- | --- | --- | --- | --- |
| `person` | a member | `PersonID`; `SVC_NO` not unique | same number with and without "/", with spaces, in different case; old and new numbers of one person; members auto-created by loan and claim uploads | number free text (other copies cut to 12 or 30 characters); surname may hold "surname other-names" from NAVIP or claim upload; first name holds all other names; birth and entry dates often empty; bank and phone probably blanked by edits; `rank` must exist in `ranks` or the member is hidden | `C/Entities/Person.cs:25-26,82`; `W/Controllers/Api/ReferenceTable/PersonController.cs:115-121,204`; `W/Services/ClaimProcessUpload.cs:62-69`; `C/Repositories/PersonRepo.cs:34-35` |
| `Beneficiaries` | a next of kin | `Id`; `PersonID` | repeats from the old triple-beneficiary form | `RelationshipId` and `Proportion` are text; probably nearly empty | `C/Entities/Beneficiary.cs:18-36` |
| `ranks` | a rank or "title" | `Id` | same rank spelt twice | **ids carry meaning** (amount column = id); ids above 21 are titles; keep an old-id column | `C/Repositories/ClaimTypeRepository.cs:74-110`; `C/Repositories/RankRepo.cs:24` |
| `relationships` | a relationship | `Id` | | may be empty | `C/Entities/Relationship.cs` |
| `py_Banks` | a bank branch | `Id` | same bank once per branch; `bankcode` repeated | codes as text (leading zeros) | `C/Entities/py_bank.cs:18-34` |
| `pf_Funds` | a fund and control accounts | `Id`, `Code` | against `npffundType`: compare code by code and report differences | account codes `MMMM-...`; month and year as integers | `C/Entities/Pf_fund.cs:18-33` |
| `npffundType` | the sign-in copy of a fund, with last document numbers | `Id`, `Code` | as above | `receiptno`, `jvno`, `paymentno` must seed the new numbering | `W/Controllers/Api/Transaction/FinancialDocController.cs:120-136` |
| `pf_FundRates` | one rate per fund | `Id`, `FundCode` | more than one per fund if entered outside the screen | `Rate`, `Interest`, `Period` are free text | `C/Entities/Pf_fundRate.cs:18-25` |
| `npf_Contributions` | 22 amounts for one fund | `Id`, `fundtype` | two rows for a fund (update can change the fund; code takes the first) | `money` (4 places); `amount20`-`22` zeroed by any edit; no effective date; turn columns into rows by rank | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs:54-99`; `W/Data/ApplicationDbContext.cs:182-228` |
| `npf_contrdisc` | a member line of the current run | `Id`; `contract` + `fundcode` in practice | one account under two funds | work table: import only if a run is open; `contract` = 4 digits + "-" + number; `period` is year + month without a leading zero, or empty on uploaded rows | `C/Entities/npf_contrdisc.cs`; `W/Controllers/ContrDiscController.cs:151`; `W/Services/ProcessLoanDiscUpload.cs:201-222` |
| `npf_Stocks`, `company` | stock and company names | `Id` | by name | no migration creates `npf_Stocks` in the source | `C/Entities/npf_Stock.cs`; `C/Entities/Company.cs` |
| Chart tables | accounts | `Id`, codes | member accounts with 4- and 5-digit serials; member accounts for numbers no longer current | codes are text; `money` balances are in the ledger (accounts area) | `W/wwwroot/Vue/components/ChartofAccount/ChartofAccountComponent.vue:149`; `W/Services/ProcesUpload.cs:214-222` |
| Loan tables | see the loans area | | | `Tenure`, `Interest` are text; `loanPerRank` is positional like contributions | `C/Entities/Pf_loanType.cs:22-23`; `loanPerRank.cs` |
| School tables | see the school area | | school names repeated | `Schoolfee`, `Amount` money; period and term text | `C/Entities/sr_SchoolFeeTB.cs` |

Periods: this area holds a month as two integers on the fund, and as joined text (no leading zero) elsewhere. Convert to
`YYYYMM` from the two integers, never by splitting the joined text (`20241` is readable, but the form is not fixed width).
Money: SQL `money`; round nothing silently when moving to `DECIMAL(19,2)`: list any value with a non-zero third or fourth
decimal place.

## 6. Loans

Read from code and entities only; no record was read. `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`. Table names: `W/Migrations/ApplicationDbContextModelSnapshot.cs:185, :534, :631, :883, :1225, :1389, :1493`. Confirm column types against the database script.

### Pf_loanType
- Row: one loan product. Key `Id`; `Code` is the business key.
- Duplicates: code is checked only on single create, not by a database rule in code (`W/Controllers/Api/ReferenceTable/LoanTypeController.cs:86`). Uploads match on `Description` (`W/Services/ProcesUpload.cs:72`), so duplicate descriptions matter.
- Watch: `Tenure` and `Interest` are text (`C/Entities/Pf_loanType.cs:22-23`), parsed with `int.Parse` in places. `loanacct` is used by its first 4 or 5 characters and by the part before `-`. `liabilityacct` is likely blank after any edit (`W/Controllers/Api/ReferenceTable/LoanTypeController.cs:120`).

### npf_loantypereview
- Row: a rate from a date. Key `Id`; links by `LoanType` = type **code** (one reader converts it to a number and compares with the type **id**, `C/Repositories/LoanScheduleRepository.cs:111`).
- Duplicates: several rows per type and date are possible (no check).
- Watch: `Interestrate` whole number; "latest" is taken by row order, not date (`C/Repositories/LoanRegisterRepository.cs:515-532`).

### loanPerRank
- Row: limits for one loan type (`loantype` = code), `amount01`..`amount22` indexed by rank id. `money`.
- Duplicates: guarded on create only. `amount20`-`amount22` have no form field, and may be zeroed by an edit (`CreateLoanPerrank.vue:21-144` sends 01-19; update copies all 22, `W/Controllers/Api/ReferenceTable/LoanPerRankController.cs:70-91`).

### pf_LoanRegisters
- Row: one loan from application to payoff. Key `Id`. Refers to `person.PersonID`, `Pf_loanType.Id`, fund id, bank account code.
- Duplicates: single entry has no check; upload refuses same person + batch only. `LoanAppNo` is **not unique** and has three formats: service number + type code + year + month, unpadded (`W/Controllers/Api/Transaction/LoanRegisterController.cs:204`); batch + `-` + service number (`ProcesUpload.cs:133`); voucher number + `-` + service number (dead path, `:280`).
- Watch:
  - `Status` text of `loanStatus.Id`; may be empty or null (map section 6).
  - `Tenure` text, may be `-1` (`ProcesUpload.cs:119`).
  - `batchNo` normally `batch_loan type description`; an edit may save it as typed.
  - `EffectiveDate` and `ApproveDate` may be 01/01/0001 (never set by single entry).
  - Upload dates were read with the server's culture (`W/Controllers/LoanRegisterController.cs:229`): day and month may be swapped.
  - `loancount` is set at entry and not raised by C#; check against history.
  - `loanAccount` is null for single entries, the **type's** account for uploads (`ProcesUpload.cs:118`).
  - `datecreated` is overwritten by the batch download (`W/Controllers/LoanRegisterController.cs:362, :393`).
  - `FundTypeID` comes from the browser; some queries read it against `npffundType`, others `pf_Funds` (`C/Repositories/LoanRegisterRepository.cs:260` and `:358`): confirm the two ids agree.
  - `Amount` is `money`. Persons created by upload have only rank and name, and may duplicate members (`ProcesUpload.cs:42-58`).

### loanStatus
- Row: `Id`, `Description`. The meaning of every stored status; import first.

### npf_loanstatus
- Row: `Id`, `code`, `description`. Second list used by the member status page; its descriptions may appear in `pf_LoanRegisters.LoanStatus` or `Status` (**inference**).

### pf_loandisc
- Row: staged monthly figures for one loan account. Key `Id`; business key in practice `loanact`.
- Likely **not history**: regenerated and updated in place. Import only for open-month checks, if at all.
- Watch: `period` is text in several forms (year + unpadded month; or, from manual add, a sum of year and month, `LoandiscprocessController.cs:50`; empty for uploaded rows); uploaded rows carry the loan type code in `fundcode` (`W/Services/ProcessLoanDiscUpload.cs:157`); `loantype` is the type id as text; account codes `XXXX-svcno`; `money` columns.

### Loan account balances (npf_Ledgers, owned by the accounts area)
- Balances of member loan accounts may have been set to zero by application entry (`W/Controllers/Api/Transaction/LoanRegisterController.cs:193, :229`). Rebuild from `npf_Histories` (account code, `batchNo`, `dbamt`, `cramt`, `period` text, `doctype`, `remarks` including `LOAN REVERSAL`) and compare before loading any opening balance.
- Service numbers are inside account codes and may contain `/` (`W/Controllers/Api/Transaction/AccountHistoryController.cs:28-37`); one search assumes 8 characters (`C/Repositories/LoandiscRepo.cs:79`).

## 7. Claims, NAVIP and investments

General: money columns are SQL `money` (4 decimal places); import to DECIMAL(19,2) and report any row that rounds. Members are linked sometimes by `PersonID` and sometimes by service number text.

### Npf_ClaimRegisters
- Row: one claim. Key `Id`; natural key in the code is service number + claim type (`C/Repositories/ClaimRepository.cs:23-26`).
- Watch: `PersonID` may be 0 (upload of unknown member, `W/Services/ClaimProcessUpload.cs:77`) or empty/0 with `FundTypeID` null (discharge claims, `W/Controllers/ClaimRegisterController.cs:172-182`); `status` is `Pending`, `Approved` or null (uploads); `interest` is naira (10%), the number 10, or 0/null (see claims-navip.md section 3); `bank` 0 or null when discarded or unmatched; `title` is a rank id, 1 when unmatched (`ClaimProcessUpload.cs:96`); `acctno` text; `amountPaid`/`amountReceived` are not written by the create paths; `svcno` max 12, `Remark` max 60 (`C/Entities/Npf_ClaimRegister.cs:18,30`).
- Likely duplicates: same file uploaded twice; second upload screen inserts each row twice (`W/Controllers/ClaimTypeController.cs:564,583`); discharge claim beside a claim made by another screen.
- Do not post imported claims again: the ledger entries (if any) come from the procedure.

### npf_NavipContribution
- Row: one saved set of promotion dates for a member. Key `Id`; should be one per `PersonID` (`W/Services/NavipService.cs:19-22`).
- Likely duplicates: every re-save adds a row (inferred, `W/Controllers/Api/Transaction/NavipController.cs:79-81`); the newest is probably the right one (confirm).
- Watch: `svcno` null; dates may be a day out (browser time zone) or default values; `acctno` text.

### npf_navip
- Row: one line of a NAVIP calculation (written only by `npf_calculate_navip`). Key `Id`; grouped by `Batch` (30) and `svcno` (30).
- Watch: `acctno` is **int** (lost leading zeros, overflow) (`C/Entities/npf_navip.cs:25`); `reviewdate1/2`, `calcdate1`, `caldate2` are `date`; `surval` money; `title` rank id.
- Likely duplicates: the same member in several batches; reports sum them all (`C/Repositories/NavipRepository.cs:118-130`).

### npf_Contributions (rank amounts; maintained elsewhere, read here)
- One row per fund type with `amount01..amount22`, `reviewDate`, `reviewDate2` (`C/Entities/npf_contribution.cs:11-35`). Column number = rank id. No history.

### pf_InvestRegisters
- Row: one placement or share holding. Key `Id`; no natural key (voucher not unique-checked).
- Watch: `InvestmentType` `Money Market` / `Capital Market` text; `interest` and `Tenure` free text; `receivingBankId`, `createdby`, `datecreated`, `closecode` often blanked by edits (`W/Controllers/Api/ReferenceTable/InvestRegisterController.cs:101-112,166-168`); `IssuanceBankId` is `py_Banks.Id` (registrar for shares); `company` free text (same company spelt differently); `StockId`, `TransactionType` have no migration, so check they exist.
- Likely duplicates: double submit; no duplicate check.

### npf_Stocks
- Row: stock code (`stockname`) and description. Unique by code in the C# only (`StockController.cs:59`). No migration or snapshot entry (`C/Entities/npf_Stock.cs:16-24`): confirm the table exists.

### pf_FundRates
- Row: fund code, period, interest, rate, all text (`C/Entities/Pf_fundRate.cs:19-26`). One per fund code (`PFfundRateController.cs:46-49`). `createdby`/`datecreated` blanked by edits.

## 8. School

Column types: `docs/legacy/sql/tables.md`, "Area: school.md". `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`, `API/` = `W/Controllers/Api/StudentInsurance/`. No data was read.

General: keys are identity `id`; children are linked by the text `Reg_Number` or by unconstrained ids; no unique or foreign keys are declared. All text is `nvarchar(max)` in the model. The live database may differ, and the procedures may use tables that EF does not know (at least the payment work table). Get the database script first. Reconcile per student: payments, claim sum, deductions and balance, and totals against the accounts.

### sr_StudentRecord
- Row: one current student.
- Keys: `id`; business key `Reg_Number`; `SchoolId`, `ClassId`, `Parentid`, `Guardianid`.
- Duplicates: uniqueness is checked only in C# (`API/StudenRecordApiController.cs:176`, `W/Services/StudentUpload.cs:34-35`); the update route can rewrite a number (`API/StudenRecordApiController.cs:247`).
- Watch: `Reg_Number` may contain `/` (searches strip it, `C/Repositories/StudentRecordRepository.cs:179`): compare with and without. `Status` in several casings (`ACTIVE`, `Active`, `ONCLAIM`, `INACTIVE`, `Inactive`; `On Claim` possible). `ParentalStatus` free text on upload. `SchoolCode` may hold a school type, a code or nothing. Uploaded rows have no parent, guardian, `SchoolCode`, creator (`StudentUpload.cs:41-59`). `Age` is a stored number that goes stale. `CommencementDate` parsed with the server culture (`StudentUpload.cs:49`): day and month may be swapped. `ClaimAmount` money, may be 0 for claimed students (`W/Services/ClaimRecordUpload.cs:48-52`). No migration creates this table.

### sr_StudentRecordHist
- Row: (**inference**) a student as at an earlier term or session.
- Keys: `id`; `Reg_Number` with `Period`.
- Duplicates: expected, one per migration run; double runs of migration would double rows.
- Watch: C# never reads or writes it (`C/Entities/sr_StudentRecordHist.cs:8`); `decimal(18,2)` claim amount; most columns not null, so placeholders (zero, 1/1/0001) likely.

### sr_ParentRecord, sr_GuardianRecord
- Row: one parent; one guardian.
- Keys: `id` (referenced by `Parentid`, `Guardianid`).
- Duplicates: likely by name and phone; no working duplicate check (`API/ParentRecordApiController.cs:110`).
- Watch: `Reg_Number` probably empty; `Workclass` = `Military`/`Civilian` or empty; `StatusDate` is text; phone formats free; no service number column; hard deletes leave dangling ids (`:161-171`).

### sr_SchoolRecord
- Row: one school.
- Keys: `id`; `Schoolname` is what uploads and reports match; `SchoolCode`.
- Duplicates: likely: the add check compares codes with the new name (`API/SchoolRecordApiController.cs:75`).
- Watch: `SchoolType` may be null or mixed case (no form field); `SchoolAddress` empty for schools added on screen; `SchoolState` and `SchoolCity` hold codes; `SchoolCount` is derived, recompute it. The 17 names fixed on the home page (`W/Views/Home/SchoolHome.cshtml:60-367`) are a check list.

### sr_ClassRecord
- Row: one class with school type and a fee.
- Keys: `id`.
- Duplicates: class names are matched by text on upload (`W/Services/StudentUpload.cs:38`).
- Watch: `Schoolfee` money, unused by C#.

### sr_SchoolFeeTB
- Row: a fee for session, term, category, parental status, day or boarding.
- Keys: `id`; natural key `Period`, `term`, `ClassCategory`, `ParentStatus`, `Type` (and `School`, `Class` if filled).
- Duplicates: likely: no check (`API/SchoolFeeApiController.cs:61-66`).
- Watch: `Period` and `term` free text; `Amount` `decimal(18,2)`; `ParentStatus` `Rating` against student `RATING`; `School`, `Class` normally empty.

### sr_SchoolRecordControl
- Row: current session (`Period`) and `term`.
- Keys: `id`; the C# takes the first row (`W/Views/SRSesssion/term.cshtml:43`).
- Duplicates: more than one row possible.
- Watch: formats of session (probably `YYYY/YYYY`, `W/Controllers/SRPaymentRecordController.cs:107`) and term.

### sr_ClaimRecord
- Row: (**inference**) a claim, and perhaps each deduction from it (`VoucherNumber`, `AmountToDate`).
- Keys: `id`; `Reg_Number`, `Period`, `Term`.
- Duplicates: C# allows one per registration number (`API/ClaimRecordApiController.cs:130`); procedures may add one per term. Settle which from the script before summing.
- Watch: `Amount` money, `AmountToDate` `decimal(18,2)`; `SchoolId`, `ClassId` empty from uploads (`W/Services/ClaimRecordUpload.cs:54-63`); zero amounts; `VoucherNumber` free text; `Period` from upload column D.

### sr_PaymentRecord
- Row: a payment by a student for a session and term.
- Keys: `id`; `Reg_Number`, `Period`, `Term`.
- Duplicates: possible if the same file was uploaded and updated twice (`W/Controllers/SRPaymentRecordController.cs:377-387`, UNCONFIRMED).
- Watch: `Amount` money; `Transdate`; soft-delete columns unused by C#.

### sr_Defaulter
- Row: a student who did not pay for a session and term.
- Keys: `Id`; `Reg_Number`, `Period`, `Term`.
- Duplicates: possible if the record step ran and the removal failed (two calls, `API/PaymentRecordApiController.cs:154-155`).
- Watch: `Amount` is the fixed charge, not the shortfall (`W/Services/PaymentRecordService.cs:207-215`); `decimal(18,2)`; names and school copied as text.

### sr_state, sr_lga
- Row: a state; a local government area.
- Keys: `id`; `code`; `sr_lga.statecode`, `stateid`.
- Duplicates: check codes.
- Watch: `sr_lga` has both `statecode` and `stateid`.

### Payment work table (name unknown)
- Row: (**inference**) one student's scheduled and paid amount.
- Keys: `Req_Number`.
- Duplicates: unknown.
- Watch: should be empty or fully resolved at cut-over; any open row is unposted money.

## 9. System administration

Columns are listed in `sql/tables.md`. All dates here are server local time (`DateTime.Now`).

| Table | A row holds | Keys | Duplicates and formats to watch | Evidence |
|---|---|---|---|---|
| `AspNetUsers` | a staff account: user name, e-mail, first and last name, active flag | `Id`; unique `NormalizedUserName` | E-mail uniqueness is only checked by the app. **Do not import** `PasswordHash`, `SecurityStamp`, `ResetPasswordCode` (plan section 3 rule 5); hashes are in two Identity formats. `IsActive` was never enforced, so "inactive" accounts may have been in use. The open create function means unknown accounts may exist: have the owner confirm the list | `C/Entities/User.cs:7-22`; `W/Controllers/HomeController.cs:212, 237-254` |
| `AspNetRoles` | a role: name, description, active flag | `Id`; unique `NormalizedName` | Only `Administrator` has meaning in code | `C/Entities/Role.cs`; `W/Controllers/RoleController.cs:15` |
| `AspNetUserRoles` | user holds role | `UserId`, `RoleId` | Has a `Discriminator` column; `IsActive` is not read; a user may have none or several | `W/Migrations/ApplicationDbContextModelSnapshot.cs:77-91, 1915-1928` |
| `Menus`, `MenuGroups`, `RoleMenus` | sidebar entries and which role sees them | `Id`; unique `Menus.Code` | Needed only to learn which pages are used and by whom, not to load. `CreatedOn` may be a default date on edited menus; possible repeated role and menu pairs (no unique index) | `C/Entities/Menu.cs`; `W/Controllers/MenuController.cs:48-66` |
| Other `AspNet*` tables (claims, logins, tokens) | unused by the code | | Expected to be empty | `W/Startup.cs:56-66` |

**Across other tables:**
- `createdby` and similar columns hold the sign-in user name (`User.Identity.Name`). Keep a mapping from old user name to new account, and allow empty or unknown names (calls could be made without signing in).
- Periods written by screens that join the session year and month have **no leading zero** (`W/Controllers/LoanDiscController.cs:288, 315`; `ContrDiscController.cs:336`), so `20251` and `202501` may both mean January 2025, and `YYYYM` text does not sort correctly. Normalise to `YYYYMM` and report every value that is not six digits.
- Check for entries filed under the wrong fund where `npffundType.Id` and `Code` differ (`W/Controllers/AuthenticationController.cs:60`).

## 10. Payroll (read, not migrated)

The ledger does not migrate payroll data. These are the tables it reads repeatedly (and may read once for past months
if the owner wants history, which the old fund system's own records must be checked against first, to avoid crediting a
month twice). Column types are not defined in the repository; confirm on the server. See `payroll.md` sections 3 and 12.

| Table | A row holds | Keys | Likely duplicates | Formats to watch | Evidence |
| --- | --- | --- | --- | --- | --- |
| `py_payhistory` (class db) | one staff, year, pay code; 12 month columns | `(his_empno, his_year, his_type)`, not created by the repository | same member in two class dbs after a transfer; old and new service numbers online | year as number; month is in the column name; `PY01/02/03` are totals, not deductions; negative amounts possible | `P:vendor/navy-payslip-sync-0.1.4.tgz` `package/shared/manifest.js:121-128`; `P:config/sql/navy-monthend-tax-to-history.sql:66-78` |
| `py_ipis_payhistory` (class db) | one staff, period, pay code, amount | primary key `(period, numb, Type)` | across class dbs after a transfer | `period` text `YYYYMM`; `bpm` is the amount; wrong amounts from thousands separators; leading zeros lost in numeric numbers; class dbs may differ in column type from central | `P:config/sql/migrations/20261021_173000_payroll_index_fixes.sql:39`; `P:routes/utilities/ippis-payment.js:461-498` |
| `py_masterpayded` (class db) | one staff and pay code, current month only | `(his_Empno, his_type)` | stale rows of leavers | no period column | `P:services/payroll-calculations/payrollCalculation.js:58-68` |
| `py_mastercum` (class db) | one staff and month number, totals | `(his_Empno, his_type)` | last year's row for the same month | no year | `P:services/helpers/monthendTaxHistory.js:33-38` |
| `py_elementtype` | one pay code | `PaymentType` | the same code may differ between central and class copies | up to 6 characters, upper case; editable and deletable | `P:routes/refrence-tables/payelements.js:40-55`, `:284` |
| `hr_employees` (central) | one staff | `Empl_ID` (column spelt `EMPL_ID` in the manifest) | renumbered staff leave the old row online | dates such as `DateLeft` are text, `YYYY-MM-DD` or `YYYYMMDD`; separators in numbers vary | `P:sp_extractrec_optimized.sql:81-93`; `P:routes/user-dashboard/emolument/emolument.search.js:44-78` |
| `sync_publications` (central) | one database and period | `(database_name, period)` | none | `database_name` is the package key, not the schema; `period` CHAR(6) | `P:services/sync/schema.js:84-100` |

Text comparisons between tables may hit different collations (the payroll procedure forces one,
`P:sp_extractrec_optimized.sql:82`).
