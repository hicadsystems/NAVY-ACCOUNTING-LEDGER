# Legacy map: static (reference) tables

Read from the old source tree (read only). `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`. Entities are in
`C/Entities/`; the table names are the `DbSet` names in `W/Data/ApplicationDbContext.cs:23-76`. Stored procedure SQL is not in
the repository, so a procedure may read any of these tables without it showing here. Menus are held in the database.

## Controllers covered by this area

| Kind | Controller | File | Described in |
| --- | --- | --- | --- |
| MVC | Rank | `W/Controllers/RankController.cs` | `members.md` 3.7 |
| MVC | Relationship | `W/Controllers/RelationshipController.cs` | `members.md` 3.8 |
| MVC | Person | `W/Controllers/PersonController.cs` | `members.md` |
| MVC | Beneficiary | `W/Controllers/BeneficiaryController.cs` | `members.md` |
| MVC | ContrDisc | `W/Controllers/ContrDiscController.cs` | `contributions.md` |
| MVC | NpfContribution | `W/Controllers/NpfContributionController.cs` | `contributions.md` |
| API | StaticTables | `W/Controllers/Api/ReferenceTable/StaticTablesController.cs` | this file |
| API | Rank | `W/Controllers/Api/ReferenceTable/RankController.cs` | `members.md` |
| API | Bank | `W/Controllers/Api/ReferenceTable/BankController.cs` | `members.md` |
| API | PersonAPI | `W/Controllers/Api/ReferenceTable/PersonController.cs` | `members.md` |
| API | Beneficiary | `W/Controllers/Api/ReferenceTable/BeneficiaryController.cs` | `members.md` |
| API | NpfContribution | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs` | `contributions.md` |

`StaticTablesController` has three reads (`getallstate` `:23-28`, `getalllga/{statecode}` `:31-36`, `getallclass` `:37-42`) and
empty POST, PUT and DELETE stubs (`:43-59`).

Rules common to every maintenance page below: MVC pages check only that a session exists; **their APIs check nothing**; where
there is a delete it is a **GET that removes the row for good**, with no test of whether it is in use; no history is kept.

## 1. Overview

| Table | What | Maintained at | Owner area |
| --- | --- | --- | --- |
| `ranks` | ranks | **nowhere** | members |
| `relationships` | next-of-kin relationships | **nowhere** (page saves nothing) | members |
| `py_Banks` | banks and branches | **nowhere** | members, claims, investments |
| `pf_Funds` | funds and their control accounts | `FundType/ViewFundType` | accounts |
| `npffundType` | second fund table, used at sign-in | **no page** | accounts |
| `pf_FundRates` | pension fund rates | `ViewPFFundRate/Index` | accounts |
| `npf_Balsheets` | balance sheet headings | `BalanceSheet/ViewFinancial` | accounts |
| `mainacts` | main accounts | `MainAccount/ViewMainAccount` | accounts |
| `npf_Charts` | accounts, including member accounts | `Subsidiary/ViewSubsidiary` | accounts |
| `sub_Types` | account sub types | **no page** | accounts |
| `ac_accounttypes` | account types | **no page** | accounts |
| `npf_Contributions` | contribution by rank | `NpfContribution/Index` | contributions |
| `Pf_loanType` | loan types | `LoanType/GetAllLoanType` | loans |
| `npf_loantypereview` | interest rate reviews | `LoanType/ReviewLoanType` | loans |
| `loanPerRank` | loan limit by rank | `LoanPerRank/Index` | loans |
| `loanStatus` | loan application states | **no page** | loans |
| `npf_loanstatus` | a second list of loan states | **no page** | loans |
| `npf_Stocks` | stock names | `Stocks/Index` | investments |
| `company` | companies for investments | **no page** | investments |
| `sr_state`, `sr_lga` | states, local government areas | **no page** | school |
| `sr_ClassRecord` | classes and fee | **no page** | school |
| `sr_SchoolRecord` | schools | `SRSchoolRecord/Index` | school |
| `sr_SchoolFeeTB` | school fees | `SRSchoolFee/Create` | school |
| `sr_SchoolRecordControl` | current session and term | `SRSesssion/session`, `SRSesssion/term` | school |
| `Country` | countries | **no page, never read** | none |

## 2. Member tables

### `ranks` (`Rank.cs`): `Id`, `Description`

Read by `api/Rank` (person and NAVIP forms), every member list (`C/Repositories/PersonRepo.cs:34,59,86,113,140`), NAVIP
(`C/Repositories/NavipRepository.cs:32,84,136`), loan registers (`C/Repositories/LoanRegisterRepository.cs:430,453,538,565`), loan schedule
(`C/Repositories/LoanScheduleRepository.cs:131`), and every upload that matches a rank by description (`W/Services/PersonUpload.cs:34`,
`W/Services/ProcesUpload.cs:47,194`, `W/Services/ClaimProcessUpload.cs:41,166`, `W/Services/ChangeUpload.cs:34`). No rows are seeded in the code.
**The ids matter**: claim and loan amounts are chosen by rank id as a column position (`contributions.md` 2.3); ids above 21
are treated as "titles" (`C/Repositories/RankRepo.cs:24`).

### `relationships` (`Relationship.cs`): `Id`, `Description`

No code reads it. The person component has its own fixed list (`W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:188-194`).

### `py_Banks` (`py_bank.cs`)

`Id`, `bankcode`, `branchcode`, `bankname`, `branchname`, `address`, `CompanyAcctNo`, `ContactMgrAccountant`, `remarks`,
`telephone`, `email`, `contact`, `createdby`, `datecreated`, `cbn_code`, `cbn_branch`.

Read through `GET api/Bank/getAllBanks` (person form, NAVIP, claims, loan approval and investment components) and joined in
`C/Repositories/InvestmentRegisterRepository.cs:25,41,71,101,130`, `C/Repositories/NavipRepository.cs:33,85,137`, `C/Repositories/ClaimRepository.cs:81,102`,
`C/Repositories/ClaimTypeRepository.cs:48`, `C/Repositories/PersonRepo.cs:199`. The claim upload matches the sheet's bank to `bankcode`
(`W/Services/ClaimProcessUpload.cs:40`).

## 3. Fund tables

### `pf_Funds` (`Pf_fund.cs`)

`Id`, `Code`, `Description`, `startDate`, `processingYear`, `processingMonth`, `interestacct`, `incomeacct`, `fundacct`,
`receiptno`, `jvno`, `trusteeacct`, `profitacct`, `createdby`, `datecreated`.

- Page `FundType/ViewFundType` (`W/Controllers/FundTypeController.cs:24`) → `CreateFundTypeComponent.vue`,
  `ViewFundTypeComponent.vue` → `api/FundType` (`W/Controllers/Api/ReferenceTable/FundTypeController.cs`).
- Form: Code, Description, Start Date, Processing Month, Processing Year, Income, Interest, Fund and NHQ Trustee accounts
  (picked from the chart). No box for `profitacct`, `receiptno` or `jvno`.
- Create refuses a duplicate code; sets `createdby` to a fixed word and `startDate` to today, whatever was typed (`:80-87`).
  Update overwrites `createdby` and `datecreated` (`:106-118`). Delete by `RemoveFundType/{id}` GET (`:34-43`).
- Printout `Views/FundType/FundReport.cshtml`.
- Read by: contributions (`W/Services/ContributionServices.cs:49`, `W/Services/ProcessLoanDiscUpload.cs:200`, `W/Controllers/ContrDiscController.cs:253`), member
  balances (`W/Services/LedgerService.cs:69`), claims (`C/Repositories/ClaimRepository.cs:36,56,80,101,196`, `C/Repositories/ClaimTypeRepository.cs:28,47`,
  `W/Services/ClaimProcessUpload.cs:42`), loan registers (`C/Repositories/LoanRegisterRepository.cs:177,223,293,358,394`), pension rate page
  (`C/Repositories/pfFundRateRepository.cs:26`), contribution report (`C/Repositories/NPFContributionRepository.cs:39,70`).

### `npffundType` (`npf_fundType.cs`)

The same columns plus `paymentno`.

- **A separate table from `pf_Funds`, and the one the system signs in with**: the fund list on the log-in screen
  (`W/wwwroot/Vue/components/LoginComponent.vue:66`, `GET api/FundTypeCode/getAllFundTypeCodes`) and the session fund code, id and processing year and
  month (`W/Controllers/AuthenticationController.cs:60-73`).
- Also read by the loan type page, `C/Repositories/LoanTypeRepo.cs:32`, `C/Repositories/LoanRegisterRepository.cs:260,325`,
  `W/Controllers/LoanDiscController.cs:395-396`, `W/Controllers/ContrDiscController.cs:150`, month and year-end pages
  (`W/Controllers/MonthEndProcessingController.cs:28,55`); `W/Services/FundTypeCodeService.cs:37` takes the current year from the fund with code "10"
  (hard-coded). Other reports and the dashboard reach it through the same service.
- **No page adds or edits it.** The only C# writes are the last receipt, journal and payment numbers
  (`W/Controllers/Api/Transaction/FinancialDocController.cs:120-136`).
- So a change on the `FundType` page (accounts, processing month) does **not** reach the table used at sign-in unless the
  database keeps them in step, which the code does not show. The two must hold the same `Code` values: the session code is
  looked up in `pf_Funds`.

### `pf_FundRates` (`Pf_fundRate.cs`): `Id`, `FundCode`, `Period`, `Interest`, `Rate` (all text), `datecreated`, `createdby`

Page `ViewPFFundRate/Index` → `PFFundRate/CreateFundRate.vue`, `ViewFundRate.vue` → `api/PFfundRate`
(`PFfundRateController.cs`). Create refuses a second row for a fund (`:46-48`), so there is **one rate per fund**; update
overwrites it, with `datecreated` and `createdby` taken from the request (`:72-80`). No delete. Read by nothing else in C#.

## 4. Chart of accounts tables (detail in the accounts map)

| Table | Columns | Page and API | Rules seen |
| --- | --- | --- | --- |
| `npf_Balsheets` | `Id`, `bl_code` (unique), `bl_desc`, `datecreated`, `createdby` | `BalanceSheet/ViewFinancial`; `api/BalanceSheet` | update changes the description only (`W/Controllers/Api/ReferenceTable/BalanceSheetController.cs:96-98`); delete by GET `RemoveBalsheet` (`:74-82`) |
| `mainacts` | `Id`, `maincode`, `description`, `npf_balsheet_bl_code`, `subtype`, `shortname`, `datecreated`, `createdby` | `MainAccount/ViewMainAccount`; `api/MainAccount` | code suggested as type + "10", then last + 100, or a typed 4-character code starting 1-5 (`W/wwwroot/Vue/components/MainAccount/MainAccountComponent.vue:147-188`); delete by GET (`W/Controllers/Api/ReferenceTable/MainAccountController.cs:71-79`) |
| `npf_Charts` | `Id`, `acctcode`, `description`, `mainAccountCode`, `subtype`, `ispersonel`, `balSheetCode`, `datecreated`, `createdby` | `Subsidiary/ViewSubsidiary`; `api/ChartofAccount` | code = main code + "-" + serial padded to **4** digits (`W/wwwroot/Vue/components/ChartofAccount/ChartofAccountComponent.vue:147-153`), but the loan register screen pads to **5** (`W/wwwroot/Vue/components/LoanRegister/CreateLoanRegisterComponent.vue:241,245`); update changes the description only (`W/Controllers/Api/ReferenceTable/ChartofAccountController.cs:138-139`); delete by GET `RemoveChart` (`:21-28`); a method that would create member accounts has no caller (`W/Services/ProcesUpload.cs:186-286`) |
| `sub_Types` | `Id`, `subtype` (unique), `subtypedesc` | none; `GET api/SubType/getAllSubTypes` has no Vue caller | joined by the main account and chart lists (`C/Repositories/MainAccountRepository.cs:38,60`, `C/Repositories/ChartRepository.cs:27`). The screens use their own lists, which disagree (below) |
| `ac_accounttypes` | `Id`, `ac_type`, `ac_typedesc` | none | no reader found. Commented-out seed: 100 Assets, 200 Liabilities, 300 Capital and Reserve, 400 Income, 500 Expenses (`W/Seeder.cs:70-74`) |

Unique indexes: `W/Data/ApplicationDbContext.cs:138-144`. Balance sheet, main and chart tables are read by the account lists, surplus
and trial balance reports (`ChartRepository.cs`, `SurplusRepository.cs`, `TrialBalanceReportRepository.cs`); `npf_Charts` also
by contributions, loans, documents and the audit trail.

## 5. Loan tables (detail in `loans.md`)

| Table | Columns | Page and API | Readers |
| --- | --- | --- | --- |
| `Pf_loanType` | `Id`, `Code`, `Description`, `Tenure` (text), `Interest` (text), `FundTypeID`, `liabilityacct`, `interestacct`, `incomeacct`, `loanacct`, `trusteeacct`, `datecreated`, `createdby` | `LoanType/GetAllLoanType`; `api/LoanType` (create, update `W/Controllers/Api/ReferenceTable/LoanTypeController.cs:116-126`, delete by GET `:25-32`); printout `LoanReport` | loan registers, uploads, repayment, schedule, member balances, claims |
| `npf_loantypereview` | `Id`, `LoanType`, `ReviewDate`, `Interestrate` (whole number) | `LoanType/ReviewLoanType`; `api/LoanType` `createLoanTyper`, `updateLoanTyper`, `RemoveLoanTyper` (GET `W/Controllers/Api/ReferenceTable/LoanTypeController.cs:136-143`) | `C/Repositories/LoanScheduleRepository.cs:111`, `C/Repositories/LoanRegisterRepository.cs:516`, `W/Controllers/LoanRegisterController.cs:850,879` |
| `loanPerRank` | `Id`, `loantype` (loan code), `amount01`..`amount22` (money), `Createdby`, `Datecreated` | `LoanPerRank/Index`; `api/LoanPerRank` (one row per loan type, `W/Controllers/Api/ReferenceTable/LoanPerRankController.cs:46-49`); printout `LoanPerRankReport`. Labels OS to Retired as for contributions (`CreateLoanPerrank.vue`) | `C/Repositories/LoanRegisterRepository.cs:142`, `C/Repositories/LoanScheduleRepository.cs:29,149` (column by rank id) |
| `loanStatus` | `Id`, `Description` | none; `GET api/LoanStatus/getAllLoanStatus` | loan register screens and `C/Repositories/LoanRegisterRepository.cs:179,225,262,295,327`. Two components also call `getAllLoanStatus2/1`, which is commented out (`W/Controllers/Api/ReferenceTable/LoanStatusController.cs:27-34`) |
| `npf_loanstatus` | `Id`, `code`, `description` | none | `C/Repositories/LoanRegisterRepository.cs:620` |

## 6. Contribution table

`npf_Contributions`: see `contributions.md` section 2.

## 7. Investment tables (detail in the investments map)

| Table | Columns | Page and API | Readers |
| --- | --- | --- | --- |
| `npf_Stocks` | `Id`, `stockname`, `description`, `datecreated`, `createdby` | `Stocks/Index`; `api/Stock` (create, update description by name, delete by GET `RemoveStock` `W/Controllers/Api/ReferenceTable/StockController.cs:74-82`); printout `stockReport` | investment form (`W/wwwroot/Vue/components/InvestRegister/CreateInvestment.vue:182`). No migration creates this table |
| `company` | `Id`, `code`, `description` | none | `C/Repositories/InvestmentRegisterRepository.cs:158-166`, sent to the investment forms by `GET api/PfInvest/LoadAllPersonnel` |

## 8. School tables (detail in `school.md`)

| Table | Columns | Page | Readers |
| --- | --- | --- | --- |
| `sr_state` | `id`, `code`, `description` | none | `W/Controllers/Api/ReferenceTable/StaticTablesController.cs:27`; parent, guardian and school forms |
| `sr_lga` | `id`, `code`, `description`, `statecode`, `stateid` | none | `W/Controllers/Api/ReferenceTable/StaticTablesController.cs:35` (by `statecode`) |
| `sr_ClassRecord` | `id`, `ClassName`, `SchoolType`, `Schoolfee` (money) | none | `getallclass`; `C/Repositories/StudentRecordRepository.cs:39,67,94,123,152`; `W/Services/StudentUpload.cs:38` |
| `sr_SchoolRecord` | `id`, `SchoolCode`, `Schoolname`, `SchoolAddress`, `SchoolCount`, `SchoolCity`, `SchoolLGA`, `SchoolState`, `SchoolType`, `CreatedBy`, `CreatedDate` | `SRSchoolRecord/Index`; `api/SchoolRecord` (delete by GET `DeleteRecord`) | `SchoolRecordRepository.cs`, `C/Repositories/StudentRecordRepository.cs:36,64,91,120,149`; procedures `sr_getSchoolCount`, `sr_GetSchoolByName`, `sr_GetSchoolByClass` |
| `sr_SchoolFeeTB` | `id`, `Period`, `term`, `ClassCategory`, `Class`, `School`, `Type`, `ParentStatus`, `Amount`, `CreatedBy`, `CreatedDate` | `SRSchoolFee/Create`; `api/SchoolFee` (delete by GET `DeleteRecord`) | `SchoolFeeRepository.cs`; procedure `sr_GetSchoolFeeByName` |
| `sr_SchoolRecordControl` | `id`, `Period`, `term`, `Name`, `SchoolCount` | `SRSesssion/session`, `term`; moves on by procedures `sr_MigrateToNewSession`, `sr_MigrateToNewTerm` | procedure `sr_GetSession` (returns this shape) |

## 9. Entities that are not live tables

`Country` is mapped (`W/Data/ApplicationDbContext.cs:98`) and never used. `Organization`, `Title`, `COA_FUNDCODE`, `COA_MainAccount`
and `COA_Type` have no `DbSet` in the list above. Users, roles and menus belong to the administration map.

## 10. Lists fixed in the code instead of a table

| List | Where |
| --- | --- |
| Sex (M, F) | `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:184-187` |
| Relationship (six) | `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:188-194` |
| Account type (10 Assets, 20 Liabilities, 30 Capital and Reserve, 40 Income, 50 Expenses) | `W/wwwroot/Vue/components/MainAccount/MainAccountComponent.vue:91-95` |
| Sub type on main accounts (3 and 5 "None"; 8 "Assets") | `W/wwwroot/Vue/components/MainAccount/MainAccountComponent.vue:97-106` |
| Sub type on accounts (3 "Brokers") | `W/wwwroot/Vue/components/ChartofAccount/ChartofAccountComponent.vue:86` onwards |
| Rank names as amount labels | `CreateContributionComponent.vue`, `CreateLoanPerrank.vue`, `Contribution.cshtml` |
| Fund code "10" | `C/Repositories/NPFContributionRepository.cs:36`, `W/Services/FundTypeCodeService.cs:37` |
| Investment type text, e.g. "Money Market" | `C/Repositories/InvestmentRegisterRepository.cs:72` |

This list covers what was met while mapping; other areas may hold more.
