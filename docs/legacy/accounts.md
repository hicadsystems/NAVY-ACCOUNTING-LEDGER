# Legacy map: Accounts (funds, chart, documents, ledger, reports, period end)

Source: the old fund accounting system (ASP.NET Core 2.2, EF Core, Vue 2, SQL Server). `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`. `Vue/` below means `W/wwwroot/Vue/components/`.

The SQL of the stored procedures and of the database view is not in the repository. Anything that happens inside them is marked **UNCONFIRMED**. Anything read from a name is marked **inference**. Entity columns and SQL types are in `docs/legacy/sql/tables.md`.

## 0. Controllers in this area

| # | Kind | Controller file | Section |
|---|---|---|---|
| 1 | MVC | `W/Controllers/BalanceSheetController.cs` | 5 |
| 2 | MVC | `W/Controllers/BalsheetReportController.cs` | 15 |
| 3 | MVC | `W/Controllers/CaptureFinancialController.cs` | 8, 9, 10 |
| 4 | MVC | `W/Controllers/FundTypeController.cs` | 4 |
| 5 | MVC | `W/Controllers/MainAccountController.cs` | 6 |
| 6 | MVC | `W/Controllers/SubsidiaryController.cs` | 7 |
| 7 | MVC | `W/Controllers/SuplusReportController.cs` | 16 |
| 8 | MVC | `W/Controllers/TrialbalanceReportController.cs` | 12 |
| 9 | MVC | `W/Controllers/TrialBalanceUploadController.cs` | 13 |
| 10 | MVC | `W/Controllers/MonthEndProcessingController.cs` | 14 |
| 11 | API | `W/Controllers/Api/ReferenceTable/BalanceSheetController.cs` | 5 |
| 12 | API | `W/Controllers/Api/ReferenceTable/ChartofAccountController.cs` | 7 |
| 13 | API | `W/Controllers/Api/ReferenceTable/FundTypeCodeController.cs` | 4 |
| 14 | API | `W/Controllers/Api/ReferenceTable/FundTypeController.cs` | 4 |
| 15 | API | `W/Controllers/Api/ReferenceTable/MainAccountController.cs` | 6 |
| 16 | API | `W/Controllers/Api/ReferenceTable/SubTypeController.cs` | 7 |
| 17 | API | `W/Controllers/Api/Transaction/FinancialDocController.cs` | 8, 9, 10 |
| 18 | API | `W/Controllers/Api/Transaction/AccountHistoryController.cs` | 11 |

## 1. Overview

### 1.1 What matters most for the rebuild

1. **Creating a loan application wipes the member's loan balance.** `createLoanRegister` reads the member's ledger row, sets opening, debit and credit to 0 (`W/Controllers/Api/Transaction/LoanRegisterController.cs:188-193`), so the outstanding balance test that follows can never fail (`:195-200`), and the later save writes the zeros to `npf_Ledgers` (`:228-229`; same database context, `C/Data/UnitOfWork.cs:129-132`). The history rows are untouched, so ledger and history then disagree. Read from code, not run.
2. **The open balance upload empties the ledger before it has read the file rows.** Procedure `DropNPFLedger` runs with no parameters (`W/Controllers/TrialBalanceUploadController.cs:85-95`); any blank cell in any later row throws (`:103-107`), leaving whatever the procedure removed, removed. What it removes is **UNCONFIRMED**.
3. **There is no server check that a document balances**, no database transaction and no approval step for receipts, payments and journals (`W/Controllers/Api/Transaction/FinancialDocController.cs:55-146`). Each line is a separate procedure call; errors come back only as "Failed" (`:141-145`).
4. **Anyone who can reach the server can call every API in this area without signing in** (section 1.2).
5. **There are two fund tables.** The Fund Type screen edits `pf_Funds`; posting, numbering, processing month and year and sign-in use `npffundType`, which no screen edits (section 4).
6. **Several reports are wrong or cannot run**: see sections 12, 15 and 16.

### 1.2 Access control

- MVC pages: the only filter is `SessionTimeout`, which tests that the session holds a fund description and otherwise signs out (`W/AuditService/SessionExpire.cs:7-19`). No role is checked. `BalsheetReportController` does not even carry it (`W/Controllers/BalsheetReportController.cs:16`).
- API controllers in this area: no `[Authorize]`, no session filter.
- No global authorisation filter: the only global filter is model-state validation (`W/Startup.cs:146-150`). The only `[Authorize]` among the controllers is on the roles controller (`W/Controllers/RoleController.cs:15`).
- Menus are stored in the database and filtered by role (`W/Views/Shared/_Menu.cshtml`), so roles hide links but do not protect addresses.
- Posting calls pass `User.Identity.Name` to the procedures (`FinancialDocController.cs:75`, `:100`). For an anonymous caller it is null; whether a procedure then fails is **UNCONFIRMED**.

### 1.3 Pages and links

Top-level pages are reached from database menus, so the code cannot show which are on a menu. No view or Vue file links to any of these actions; each must be checked against the live menu table: `BalanceSheet/ViewFinancial`, the six `BalsheetReport` pages, `CaptureFinancial/captureDoc`, `Reciept`, `DocReversal`, `DocReversal2`, `FundType/ViewFundType`, `MainAccount/ViewMainAccount`, `Subsidiary/ViewSubsidiary`, `SuplusReport/Index`, `TrialbalanceReport/Index`, `TrialbalanceReport/getReportByYear`, `TrialBalanceUpload/Index`, `MonthEndProcessing/monthend`, `Yearend`.

Dead or broken by reading the code:
- `TrialbalanceReport/getReportByYear.cshtml:31` posts to an action `generateReportByYear` that does not exist; the controller also has two GET actions of the same name (`W/Controllers/TrialbalanceReportController.cs:147-176`).
- `Vue/TrialBalanceReport/ViewTriaBalanceReport.vue:47` calls `/api/TrialBalance/GenerateReport`, for which there is no controller; no view uses the component.
- `W/Views/BalsheetReport/Bsurplusndeficit.cshtml`, `W/Views/TrialBalance.cshtml`: no controller names them. `W/Views/FundType/GetStock.cshtml` is a stray.
- `api/SubType` and `api/FundType/GetReport` have no caller in the views or Vue files.
- Table `ac_accounttypes` has a repository (`C/Repositories/AccountTypeRepository.cs:8`) that nothing else uses.

## 2. The ledger

### 2.1 Tables

| Table | Holds | Key columns | Notes |
|---|---|---|---|
| `npf_Histories` (entity `npf_history`) | one row per account line of a posting | `fundcode`, `acctcode`, `docno`, `batchNo`, `refno`, `docdate`, `period` (text), `doctype`, `dbamt`, `cramt`, `netamt`, `remarks`, `datecreated`, `createdby` (`C/Entities/npf_history.cs:16-34`) | money type; no balancing header row |
| `npf_Ledgers` (entity `npf_ledger`) | one running balance row per fund and account | `fundcode`, `acctcode`, `opbalance`, `adbbalance` (debits), `crbalance` (credits), `balpl` (`C/Entities/npf_ledger.cs:17-29`) | money type; no period column; no unique key on fund and account |

**Balance = `opbalance` + `adbbalance` - `crbalance`**, debit positive (`C/Repositories/SurplusRepository.cs:32`, `:139`, `:227`; `W/Controllers/TrialbalanceReportController.cs:450-451`, `:459-480`).

Set-up tables: `npf_Charts` (accounts), `mainacts` (main accounts), `npf_Balsheets` (balance sheet lines), `sub_Types`, `npffundType` and `pf_Funds` (funds). `npf_Balsheets.bl_code` and `sub_Types.subtype` are unique (`W/Data/ApplicationDbContext.cs:138-144`); account codes and main codes are **not** unique in the database. View `V_TRIALBALANCE` is mapped (`W/Data/ApplicationDbContext.cs:474`).

### 2.2 Code that writes the ledger tables directly (no procedure), whole code base

| Where | What it writes |
|---|---|
| `W/Services/TrialBalanceUpload.cs:42-58` | inserts `npf_Histories` rows (opening balances) |
| `W/Services/TrialBalanceUpload.cs:77-87` | inserts `npf_Ledgers` rows |
| `W/Controllers/Api/Transaction/LoanRegisterController.cs:188-193`, saved at `:229` | updates one `npf_Ledgers` row to zero |

Searched: creates, updates, removes and field assignments on both tables in all controllers, services and repositories. No other direct write and no direct delete was found.

### 2.3 Code that writes the ledger through procedures

| Procedure | Called from | Area |
|---|---|---|
| `npf_Update_ledgerCR`, `npf_Update_ledgerDB` | `FinancialDocController.cs:69`, `:93`; `W/Controllers/ContrDiscController.cs:167`, `:194`, `:220` | documents; contributions |
| `npf_doc_reversal` | `FinancialDocController.cs:168` | reversal |
| `npf_approve_loan` | `FinancialDocController.cs:41`; `LoanRegisterController.cs:335` | loans |
| `npf_Monthend_Processing`, `npf_Yearend_Processing` | `W/Controllers/MonthEndProcessingController.cs:36`, `:65` | period end |
| `DropNPFLedger` | `TrialBalanceUploadController.cs:87` | opening balances |

That these write the ledger is **inference** from their names and parameters (**UNCONFIRMED**). Other loan, claim, contribution, NAVIP and school procedures may post too; they belong to other areas.

Note on the contributions posting (`ContrDiscController.cs:157-238`): when the group changes, the debit for the previous group's total is sent to the **new** group's trustee account (`:173-174`), and the running total is never reset (`:214`), so with two or more groups the debits exceed the credits.

### 2.4 Readers in this area

Balance reports read `npf_Ledgers` (current position only) or call procedures. Document enquiry, account history and the prior-year trial balance read `npf_Histories`. The dashboard reads the ledger for surplus figures (`W/Controllers/Api/DashBoard/DashBoardWidgetController.cs:28-58`). The method `LedgerService.getSurplus_LossC` can never match anything (it asks for a first character that is both 4 and 5, `W/Services/LedgerService.cs:46`), but nothing calls it: the dashboard action of the same name uses `getLedgerInfoCSD`, which takes accounts starting 4 or 5 (`C/Repositories/LedgerRepository.cs:35-46`; `W/Controllers/Api/DashBoard/DashBoardWidgetController.cs:42-58`).

## 3. Account codes

### 3.1 Shapes

| Shape | Meaning |
|---|---|
| `MMMM` | main account (4 characters; first digit 1 to 5 is the class) |
| `MMMM-NNNN` | chart account: main code, hyphen, 4-digit serial |
| `MMMM-<service number>` | a member's own account (loan, contribution) under a control account |

The first digit decides the class in code: 1 assets, 2 liabilities, 3 capital and reserve, 4 income, 5 expenses (`Vue/MainAccount/MainAccountComponent.vue:91-95`). Nothing holds the class as a column.

The `MMMM` part of a member account is taken from a configured account: the loan type's `loanacct`, or the fund's `fundacct`. A service number may contain a slash (the account history code rebuilds `NN/nnnn`, `AccountHistoryController.cs:28-32`).

### 3.2 Every place that builds a code

| # | Where | Rule | Used for |
|---|---|---|---|
| 1 | `Vue/ChartofAccount/ChartofAccountComponent.vue:141-153` | main code + `-` + (last serial under that main account + 1), padded to 4; first is `0001` | new chart account |
| 2 | `Vue/LoanRegister/CreateLoanRegisterComponent.vue:232-245` | same, padded to **5** | copy of the above; the method is never called |
| 3 | `Vue/MainAccount/MainAccountComponent.vue:146-161`, `:185-219` | type + `10`, or last code starting with the type + 100; or the typed "Preferred Code" | new main code |
| 4 | `W/Services/ProcesUpload.cs:210`, `:216-220` | first **5** characters of `loanacct` + service number; would create the `npf_Charts` row (description surname and other name, `mainAccountCode` = first 4, `subtype` "0", `ispersonel` true, no balance sheet code) | **dead code**: the method holding it (`:186-286`) has no caller |
| 5 | `W/Services/ProcesUpload.cs:266` | same 5-character rule | dead code (same method). The live upload stores the control account itself as the loan register's account (`:118`) |
| 6 | `LoanRegisterController.cs:187` | first 5 + service number | the ledger row that is zeroed (2.2) |
| 7 | `LoanRegisterController.cs:493`, `:504` | first 5 + service number | loan period look-ups |
| 8 | `W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs:46` | first 5 + service number | `pf_loandisc.loanact` |
| 9 | `W/Services/ProcessLoanDiscUpload.cs:140` | first **4** + `-` + service number | loan repayment upload |
| 10 | `W/Services/ProcessLoanDiscUpload.cs:201` | first 4 of `fundacct` + `-` + service number | contribution upload (`npf_contrdisc.contract`) |
| 11 | `W/Services/LedgerService.cs:78-79` | `fundacct` up to the hyphen + `-` + service number | discharge: contributions |
| 12 | `W/Services/LedgerService.cs:141-142` | `loanacct` up to the hyphen + `-` + service number | discharge: loans |
| 13 | `AccountHistoryController.cs:38` | first 5 of the passed code + service number | account history |

Places that take a code apart (they break if the shape changes): `C/Repositories/LoandiscRepo.cs:79` (service number = 8 characters from position 6); `C/Repositories/LedgerRepository.cs:50` (all accounts **ending with** the service number, so a short number also matches longer ones); `W/Services/LedgerService.cs:26-27` (first 4); `LoanRegisterController.cs:428`, `:438` (first 4 sent as `@loantype`); `C/Repositories/TrialBalanceReportRepository.cs:198-216` and `C/Repositories/SurplusRepository.cs` (first 4, or up to the hyphen); `W/Controllers/SuplusReportController.cs:128`.

No account code building was found in the school or claim C#; their posting is inside `sr_` procedures and `npf_update_claim` (**UNCONFIRMED**).

### 3.3 Consequences

- **No live C# creates a member account in `npf_Charts`** (row 4 is dead; the chart screen makes only `MMMM-NNNN` accounts). The member accounts on the server were made by procedures, by the old upload before it was disconnected, or by hand (**UNCONFIRMED**). Lists that join the chart drop rows whose account is missing from it (`C/Repositories/FinancialDocRepo.cs:40-42`, `TrialBalanceReportRepository.cs:24-26`).
- The service number is part of the key of every member balance. The service number change upload changes only the person record (`W/Services/ChangeUpload.cs:29-41`), so balances would stay under the old number. That method also only acts when the old number is **not** found, and then fails on the empty record (`:32-35`).

## 4. Funds

### 4.1 Two tables

| | `npffundType` (entity `npf_fundType`) | `pf_Funds` (entity `Pf_fund`) |
|---|---|---|
| Edited by | no screen. Only the document counters are written (`FinancialDocController.cs:120-137`); procedures may write it (**UNCONFIRMED**). `AddFundTypeCode` has no caller (`W/Services/FundTypeCodeService.cs:19`) | Fund Type screen |
| Used by | sign-in (`W/Controllers/AuthenticationController.cs:60-73`), document numbers, processing year and month in reports and uploads, month-end screen, loan types (`C/Repositories/LoanTypeRepo.cs:32`) | contribution upload (`ProcessLoanDiscUpload.cs:200`), discharge (`LedgerService.cs:69`), fund rates, claims |
| Columns | code, description, start date, processing year and month, interest, income, fund, trustee and profit accounts, receipt, payment and journal counters (`C/Entities/npf_fundType.cs:16-35`) | the same but no `paymentno` (`C/Entities/Pf_fund.cs:16-34`) |

Nothing keeps the two in step. Sign-in stores the fund code, id and description and the processing year and month in the session (`AuthenticationController.cs:68-73`).

### 4.2 Fund Type page

Chain: `FundType/ViewFundType` (`W/Controllers/FundTypeController.cs:23-27`) → `Vue/FundType/CreateFundTypeComponent.vue` and `ViewFundTypeComponent.vue` → `api/FundType` → `FundTypeService` → `pf_Funds`.

- Form: Code (read-only on update), Description, Start Date, Processing Month, Processing Year (typed text), Income Account, Interest Account, Fund Account, NHQ Trustee Account (`CreateFundTypeComponent.vue:10-72`). No profit account field.
- Account lists: income offers accounts starting 4; the other three offer accounts starting 1 or 2 (`:118-133`; `C/Repositories/ChartRepository.cs:179-230`, where the three "1/2" queries are identical and ignore the number passed).
- List columns: Code, Description, Start Date, Processing Month, Processing Year; Edit; Delete.
- API (`W/Controllers/Api/ReferenceTable/FundTypeController.cs`): create (`:70-94`) sets creator to a fixed text (`:85`) and replaces the typed start date with today (`:86`); update (`:97-124`) assigns the interest account twice (`:111-112`), never the profit account, and overwrites creation data (`:116-117`). **Delete is a GET** (`:34-45`), hard delete, no in-use check, no confirmation on screen (`ViewFundTypeComponent.vue:68-70`).
- Print: `FundType/printfund2` (`FundTypeController.cs:28-33`) → `Views/FundType/FundReport.cshtml`: Code, Name, Fund Account, "Tenure" (which shows the processing month, `:19`, `:28`). No totals or signatures.

### 4.3 `api/FundTypeCode` (read only, `npffundType`)

`getAllFundTypeCodes` (used by the sign-in form), `getFundTypeByCode/{code}` (document numbering), `getCurrentYear`, which reads the fund with code `10` fixed in code (`FundTypeCodeService.cs:35-38`).

## 5. Balance sheet set-up

Chain: `BalanceSheet/ViewFinancial` (`W/Controllers/BalanceSheetController.cs:20-24`) → `Vue/BalanceSheet/CreateBalancesheetComponent.vue`, `ViewBalancesheetComponent.vue` → `api/BalanceSheet` → `BalanceSheetService` → `npf_Balsheets`.

- Fields: code, description. List: Code, Description, Edit, Delete.
- Create (`API BalanceSheetController.cs:49-71`): code required and unique after trimming; creation date set, creator not.
- Update (`:87-104`): description only.
- Delete: **GET** `RemoveBalsheet/{id}` (`:74-83`), hard delete, not checked against main or chart accounts, no confirmation. The list also calls the delete function with no id on load and on refresh (`ViewBalancesheetComponent.vue:47`, `:52`); the request finds no route.
- Print: `printbalancesheet` (`BalanceSheetController.cs:25-30`) → `Views/BalanceSheet/balancesheetReport.cshtml`: Code, Name, with "RETRICTED" (sic) and the headings "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND" and "NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS". No totals or signatures.

A balance sheet line is linked to a main account (`mainacts.npf_balsheet_bl_code`) and copied to each chart account under it. There is no ordering, grouping or formula set-up.

## 6. Main accounts

Chain: `MainAccount/ViewMainAccount` (`W/Controllers/MainAccountController.cs:25-28`) → `Vue/MainAccount/MainAccountComponent.vue`, `ListMainAccountComponent.vue` → `api/MainAccount` → `MainAccountService` → `mainacts`.

- Form: Type of Account (10 Assets, 20 Liabilities, 30 Capital and Reserve, 40 Income, 50 Expenses, `:91-95`), Description, Short Name, Sub Type (fixed list: 1 GL Account, 2 Customers, 4 Bank, 6 Mgt Expenses, 7 Tech Expenses, 8 Assets, 9 Income, 3 and 5 "None", `:98-106`), Balance Sheet, Preferred Code.
- Numbering fault: after `1010` the next proposal is `1110`, which no longer starts with `10`, so the look-up (`C/Repositories/MainAccountRepository.cs:28-31`) keeps returning `1010` and proposes `1110` again, which is rejected as a duplicate (unless a higher preferred code starting `10` exists).
- Preferred code: must be 4 characters with first digit 1 to 5 (`:170-213`); it is not checked against the chosen type or for being digits. It is ignored on update.
- Create (`API MainAccountController.cs:83-102`): duplicate code refused (message wrongly names the balance sheet, `:91`); creator set.
- Update (`:106-128`): description, sub type, short name, balance sheet code; creation data overwritten; code cannot change. Chart accounts already under the main account keep their old sub type and balance sheet code.
- Delete: **GET** `RemoveMainAct/{id}` (`:71-80`), no in-use check, no confirmation (`ListMainAccountComponent.vue:100`).
- List: Code, Description, BalanceSheet, Sub Type, Action; 10 rows per page from the server (`:21-34`).
- Print: `printmainacct` (`MainAccountController.cs:29-34`) → `mainacctReport.cshtml`: Code, Name, Balance sheet, SubType.

## 7. Chart of accounts ("Subsidiary")

Chain: `Subsidiary/ViewSubsidiary` (`W/Controllers/SubsidiaryController.cs:21-26`) → `Vue/ChartofAccount/ChartofAccountComponent.vue`, `ListChartofAccountComponent.vue` → `api/ChartofAccount` → `ChartofAccountService` → `ChartRepository` → `npf_Charts`.

- Form: Main Account, Description, Sub Type and Balance Sheet (both copied from the main account and locked, `:155-157`), "Possible Account Code" shown (`:15`).
- Sub type list is fixed in the page: 1 GL Account, 2 Customers, 3 Brokers, 4 Bank, 5 Insurance Coys, 6 Mgt Expenses, 7 Tech Expenses, 8 Assets, 9 Income (`:86-96`). It does not match the main account list. The loan screens treat sub type 4 as the bank accounts (`W/Controllers/LoanRegisterController.cs:610`; `ChartRepository.cs:231-243`). `api/SubType` returns table `sub_Types` but no page calls it.
- Create (`API ChartofAccountController.cs:109-126`): duplicate account code refused (message names the balance sheet, `:117`); no creator or date. The code is made in the browser, so two officers can propose the same one.
- Update (`:129-146`): description only.
- Delete: **GET** `RemoveChart/{id}` (`:21-31`), no check that the account has a balance or history, no confirmation (`ListChartofAccountComponent.vue:103-104`).
- List: Account Code, Main Account (code before the hyphen), Description, BalanceSheet, Sub Type; 10 per page (`:34-45`).
- **The list and the document-entry picker hide accounts.** They inner-join main account, balance sheet and sub type (`C/Repositories/ChartRepository.cs:74-77`, `:99-102`), so member accounts (no balance sheet code, sub type "0") and accounts with a broken link never appear.
- Print: `Subsidiary/printchart` (`:27-32`) → `chartofacctReport.cshtml`: Code, Name, Main Account, Balance Sheet, Sub Type; only rows whose sub type and balance sheet code are not "0" (`ChartRepository.cs:53`).
- Other endpoints: `getAllChartofAccounts`, `getLastChartofAccount/{main}` (highest non-member code starting with it, `ChartRepository.cs:246-249`), `getChartofAccount1` to `5` (pickers by first digit or sub type), a stub `getChartofAccountById`.

## 8. Receipts, payments and journals

Chain: `CaptureFinancial/captureDoc` (`W/Controllers/CaptureFinancialController.cs:13`) → `captureDoc.cshtml:25` (passes the session fund code) → `Vue/CaptureFinancialDocument/CaptureFinancialDocumentComponent.vue` → `api/FinancialDoc/laodFinanCialDocument` → procedures. The page heading says "Payment Capture" and the breadcrumb "Capture Loan".

One form serves all three. The type changes only the number series and the `@Doctype` text; no rule requires a bank or cash account on a receipt or payment.

**Fields:** Document Type (Receipt, Journal, Payment), Document No (read-only), Reference No, Document Date. **Lines:** Account Code (picker showing the description), Debit, Credit, Remarks.

**Browser rules:**
- Account required; no negative amounts; not both debit and credit; not both zero (`:373-398`).
- An account used on one line is removed from the picker (`:400-405`), so once per document.
- "Accept" (get number) and Save are enabled only when credit minus debit equals zero and the sum is not zero (`:39`, `:42`). Amounts are JavaScript floating-point numbers (`:199-211`), so a balanced document with fractions of a naira can fail the equality test.
- Lines sent: credits = credit above 0 and debit exactly 0; debits the reverse (`:313-320`). A line matching neither is silently left out.
- Reference and remarks are not required (`:323`).
- The picker is the full chart from `getAllChartofAccounts` (`:215`), so **member accounts cannot be used** on a receipt, payment or journal (section 7).

**Numbering** (`:248-305`): prefix `R`, `J` or `P`. If the fund's counter is 0 the number is prefix + current calendar year + `0001`; otherwise prefix + (counter + 1). The counter keeps the whole number, so the year part never changes with the calendar. The number is not reserved: two officers can get the same one.

**Server** (`FinancialDocController.cs:55-146`):
1. One connection, transaction commented out (`:59`, `:68`, `:118`).
2. For each credit line `npf_Update_ledgerCR` (`:69-89`); for each debit line `npf_Update_ledgerDB` (`:93-114`). Parameters include fund code, type, account, amount, date (as text), remarks, document number, reference, and batch number = document number (`:84`, `:109`).
3. The fund counter is set to the number after the prefix letter and saved without waiting for the result (`:120-137`).
4. No validation of balance, account existence, duplicate document number or period. The fund code comes from the request body (`:76`), not from the session.

What the two procedures write (history rows, ledger totals, period) is **UNCONFIRMED**.

`PUT api/FinancialDoc/FinancialDocUpdate` (`:34-53`) ignores its body and runs `npf_approve_loan` with only the user name. No caller was found in the Vue files.

## 9. Document enquiry and batch view

| Page | Component | Source | Columns |
|---|---|---|---|
| `CaptureFinancial/Reciept` ("Document Enquiry") | `ViewFinancialDocument.vue` | all document numbers from `npf_Histories`, every fund (`FinancialDocRepo.cs:27-36`), then `getAllDocument/{docno}` | Account Code, Account Name, Debit, Credit, Remarks |
| `CaptureFinancial/DocReversal2` (titled "Document Reversal") | `ViewFinancialDocumentByBatch.vue` | batch list from `/api/LoanRegister/getloanbyBatch2`, then `getAllDocument2/{batch}` | same; **no reverse button** |

Both look-ups ignore the fund and join the chart, so lines on accounts missing from the chart are not shown (`FinancialDocRepo.cs:38-71`). Neither page prints. There is no printed receipt or voucher anywhere in this area.

## 10. Reversal of documents

Chain: `CaptureFinancial/DocReversal` → `ViewFinancialDocumentReversal.vue` → `GET api/FinancialDoc/getAllDocumentReversal/{docno}` → `npf_doc_reversal`.

- The page hides numbers ending `R` and the originals of those (`ViewFinancialDocumentReversal.vue:79-87`): **inference**, the procedure posts the reversal as number + `R`.
- It asks for confirmation (`:98-105`).
- Server (`FinancialDocController.cs:161-181`): **posting on a GET**; parameters user and document number only, no fund; connection opened without waiting (`:174`); always answers success code 200 as a number, while the page compares with the text "200" (`ViewFinancialDocumentReversal.vue:103`), so the list is not refreshed.
- Nothing on the server stops a second reversal, or the reversal of a loan, contribution or opening document by calling the address. What the procedure refuses is **UNCONFIRMED**.

## 11. Account history

Component `Vue/AccountHistory/ViewAccountHistoryComponent.vue`, used only by the loan enquiry page (`Vue/LoanRegister/LoanEnquiryComponent.vue:84`, `:159-161`) → `api/AccountHistory/getAccountHistoryByRefNo/{refno}/{accountcode}/{svcno}` → `AccountHistoryService` → `npf_Histories`.

- Columns: Date, Document No, Remarks, Debit, Credit. No opening or running balance.
- The server rebuilds the service number slash for numbers starting `NN` and then makes reference = first 3 characters + `-` + service number (`AccountHistoryController.cs:28-32`). The second branch can never run (`:33`, a zero-length substring compared with "F").
- Rows where `refno` and account both match, all funds (`C/Repositories/AccountHistoryRepository.cs:21-24`); sorted by date **as text** (`W/Services/AccountHistoryService.cs:20-40`; controller `:41`).
- The component's refresh watcher calls a shorter address that has no route (`ViewAccountHistoryComponent.vue:96`).
- `getYearListForReport` loads the whole history table to list years (`AccountHistoryService.cs:43-47`).

## 12. Trial balance report (`TrialbalanceReport`)

Chain: `TrialbalanceReport/Index` (`W/Controllers/TrialbalanceReportController.cs:36-43`) → `Vue/TrialBalanceReport/AccountBalanceComponent.vue` → `ProcessReport/{indicator}/{year}/{mainacct}` (`:55-124`) → `TrialBalanceReportService` → `TrialBalanceReportRepository` → PDF `Views/TrialbalanceReport/ReportPage.cshtml`.

**Inputs:** report kind ("Main Ledger", "Subsidiary Ledger", "Specific Main ledger", `AccountBalanceComponent.vue:70`), year typed by hand (`:30`), main account. The page asks `/api/FundType/getCurrentYear` (`:89`), which does not exist (it is on `api/FundTypeCode`), and shows an alert with the empty year (`:92`).

**Current year** (last two digits equal the fund's processing year, `:65-76`): ledger rows of the fund joined to the chart (`TrialBalanceReportRepository.cs:19-91`); "Main Ledger" uses the first 4 characters and the main account name.

**Any other year** (`:81-87`): history rows whose document number's first 8 characters equal `"Open" + fund + yy + "00"` (`TrialBalanceReportRepository.cs:137`). That string is longer than 8 characters for any fund code, so **the prior-year report is always empty**.

**Figures:** each account's balance (opening + debit - credit) goes to Debit Balance if zero or positive, otherwise, as a positive figure, to Credit Balance (`:440-480`). "Main Ledger" adds the debit column and the credit column separately by main code, without netting (`:342-374`). "Specific Main ledger" keeps accounts whose first 4 characters equal the chosen main code (`:286-320`); heading is the main account name in lower case (`:114`).

**Printout:** "RETRICTED" (sic) top and bottom; "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND"; "NAVIP, DEPENDANT FUND, CAR REFURBISHING LOAN AND WELFARE LOAN PORTFOLIOS"; heading, year, produced-on; Code, Description, Debit Balance, Credit Balance; Total debit and Total credit (`ReportPage.cshtml:9-43`). No fund name, period month, difference line or signatures. The year printed is the one typed.

## 13. Open balance upload (`TrialBalanceUpload`)

Chain: `TrialBalanceUpload/Index` → `Views/TrialBalanceUpload/Index.cshtml` (title "Open Balance Upload", breadcrumb "Loan Balance", sample `uploads/trial_balance.xlsx`) → POST `Index` (`W/Controllers/TrialBalanceUploadController.cs:41-173`) → `W/Services/TrialBalanceUpload.cs`.

**Layout** (sheet `Sheet1`, `:70`):

| Column | Header checked (`:73-83`) | Read as |
|---|---|---|
| A | none | ignored |
| B | `Code` | account code |
| C | `Description` | description |
| D | `Debit` | debit (`:127`) |
| E | `Credit` | credit (`:126`) |
| F | read but not compared (`:77`) | batch number (`:107`, `:129`) |

The sample workbook's `Sheet1` has headers `sn`, `Code`, `Description`, `Debit`, `Credit` and nothing in F. With F1 empty, line 77 is expected to throw (it relies on the spreadsheet library returning the cell address for the first test, not verified by running). Data rows were not read.

**Steps:**
1. Checks: a file, `.xlsx`, the four headers (`:44-83`).
2. `DropNPFLedger`, no parameters (`:85-95`).
3. Rows from 2 to the sheet's last used row (`:99-134`). Every cell B to F must hold a value or the request fails with an unhandled error.
4. Period = the fund's processing year + 2-digit processing month (`:135-139`).
5. History (`TrialBalanceUpload.cs:30-69`): for each row whose code exists in `npf_Charts` (`C/Repositories/TrialBalanceRepository.cs:17-27`): debit, credit, net = debit - credit, document number `"Open" + fund + yy + mm`, date today, period `YYYYMM`, type `JV`, remarks "Open balance". Saved (`:66`).
6. Ledger (`:71-93`): a new row per known code with `opbalance` 0, debit in `adbbalance`, credit in `crbalance`. Saved separately (`:92`).
7. Unknown codes are returned as a download `Trialbalance-<timestamp>.xlsx` (controller `:148-164`); otherwise redirect.

**Faults:** no check that debits equal credits; rows with unknown codes are left out, so the loaded ledger can be unbalanced; no transaction across the three steps; repeated codes give repeated rows; the C# never clears history, so unless the procedure does, a second upload doubles the opening rows; the emptying takes no fund or period argument; no confirmation; POST without anti-forgery check (`:41`).

## 14. Month-end and year-end

Both exist. All logic is in procedures (**UNCONFIRMED**).

| | Month-end | Year-end |
|---|---|---|
| Page | `MonthEndProcessing/monthend` (`MonthEndProcessingController.cs:26-30`), button "Month End" | `Yearend` (`:53-59`), button "Update Year" |
| Shows | processing month of the **first** fund in `npffundType`, not the signed-in fund (`:28`) | processing year of the first fund (`:55`) |
| Posts to | `Index` (`:31-51`) → `npf_Monthend_Processing` | `YearendPost` (`:60-80`) → `npf_Yearend_Processing` |
| Parameters | user, session fund code | the same |
| After | "Uploaded Successfully" | same text; the year box is left empty |

- The text box can be edited but has no name, so what is typed is ignored (`monthend.cshtml:31`, `Yearend.cshtml:31`).
- No confirmation, no check of unposted or unbalanced items, no second officer, no record in C# of who ran which period, no anti-forgery check on the server.
- **A second trigger:** `/Rank/CreateRank` (`W/Controllers/RankController.cs:10-13`) renders `Views/Rank/CreateRank.cshtml`, a page headed "Month End Processing" whose "Loan Upload" button posts to month-end (`:26-31`).
- Traces of what they do: audit code leaves out documents starting `Open` and `Mend` (`C/Repositories/AuditRailRepository.cs:24`), so **inference** month-end writes `Mend...` documents, and year-end writes opening ones.
- There is no period lock anywhere in the C#: a document may carry any date (section 8).

## 15. Balance sheet reports (`BalsheetReport`)

Each page is a form with a "Period" box holding the fund's processing year (`W/Controllers/BalsheetReportController.cs:31-43` and the like), most with an "Excel" tick box. **If the typed year differs from the processing year, nothing is produced**; there is no prior-year report (the old code for it is commented out, `:186-293`, `:451-511`).

| Page (action) | Data | Output |
|---|---|---|
| `Index` "Balsheet Report" (`:378-450`) | `npf_Balance_Sheet` for the fund | PDF `BalsheetReport.cshtml`; Excel `BalanceSheetReport.xlsx` |
| `trialbalance` (`:58-116`) | `npf_trial_balance` | PDF `BalsheetReport_trialbalance.cshtml`; Excel `TrialBalance.xlsx` |
| `maintrialbalance` (`:118-183`) | `npf_main_trialbalance` | PDF `BalsheetReport_maintrialbalance.cshtml`; Excel `MainTrialBalance.xlsx` |
| `suplusanddeficit` (`:296-338`) | EF query `GetSurplus_Deficit` | PDF `SurplusDedificitReport.cshtml` |
| `balancesheetsandd` (`:339-376`) | EF query `GetBalanceSheetSurplus_Deficit` | PDF `BalsheetReport_surplusndeficit.cshtml` |

The three procedures get the fund code and a report type fixed at `1` (`C/Repositories/TrialBalanceReportView.cs:48-62`) and return main code and name, account code and name, opening, open debit, open credit, debit, credit and amount (`:74-83`). No period is passed. The Excel files dump those fields under their C# names.

PDF columns, totals and faults (none has signatures or names the fund):

- **Balance sheet** (`BalsheetReport.cshtml`): Code, Description, Debit, Credit, grouped by account code with a total per group, then "T O T A L SUMMARY" and "Control Total". **Control Total always prints 0.00**: its variable is never added to (`:6`, `:122`, `:151`). A negative debit prints as 0.00 but is still added to the totals (`:102-129`). A negative credit prints no cell at all, because the second test repeats the first (`:111-120`).
- **Trial balance** (`BalsheetReport_trialbalance.cshtml`): Code, Description, Debit (amount above 0), Credit (amount below 0, shown positive), "T O T A L SUMMARY", "Control Total" = sum of amounts (`:66-119`). A zero amount prints no money cells.
- **Main trial balance** (`BalsheetReport_maintrialbalance.cshtml`): main code, name, Debit, Credit from the debit and credit fields (`:51-72`); a summary line of those, then a "Total" line built from the signed amounts, the credit negative (`:39-47`, `:92-97`). The two lines measure different things.
- **Surplus and deficit** (`SurplusDedificitReport.cshtml`): one line per main account of classes 4 and 5 (balance, debit positive), then "(SURPLUS) / DEFICIT" (`:31-70`). The query **adds all funds together** (`C/Repositories/SurplusRepository.cs:215-246`).
- **Balance sheet with surplus** (`BalsheetReport_surplusndeficit.cshtml`, headed "Main Trial balance report"): meant to show Asset, Liability and Equity totals and a surplus line, but it compares 4-character main codes with "1", "2", "3", "4", "5" (`:36`, `:50-66`), so **none of the headings or the surplus line ever appears**; every main account of classes 1 to 5 is listed with a grand total. All funds added together (`SurplusRepository.cs:248-277`).

The `trialbalance` PDF path also computes a surplus that it never uses (`:101-102`). A helper holds a fixed opening document number for one fund and period (`:618`).

## 16. Surplus and deficit report (`SuplusReport`)

Intended chain (it breaks at the form, see the first point below): `SuplusReport/Index` (`W/Controllers/SuplusReportController.cs:28-40`) → `Views/SuplusReport/Index.cshtml` → POST `Index` (`:44-123`) → `SurplusService.GetAllSurplus` → PDF `Views/SuplusReport/SurplusReport.cshtml`.

- **The page cannot run:** its form posts to controller `Surplus` (`Index.cshtml:28`), which does not exist.
- What the action would print if reached: accounts whose first digit is above 3, amount = -(opening + debit - credit) so surplus is positive (`C/Repositories/SurplusRepository.cs:20-65`); main account lines under their balance sheet line with a subtotal each, then "SURPLUS/(DEFICIT)" (`SurplusReport.cshtml:21-55`).
- The query has no fund filter and keeps only one row per account code (`SurplusRepository.cs:63`), so with several funds the figures of all but one are dropped for a shared code.
- Two other queries here are wrong but unused or unreached: the by-document surplus mixes `and`/`or` so that every account starting 5 is included (`:119`).

## 17. Faults not to copy (summary)

| Fault | Evidence |
|---|---|
| No authorisation on APIs; no roles on pages | 1.2 |
| State changed on GET (deletes, reversal) | `FinancialDocController.cs:161-163`; API BalanceSheet `:74`, MainAccount `:71`, ChartofAccount `:21`, FundType `:34` |
| No transaction; line-by-line posting | `FinancialDocController.cs:55-118` |
| Balance rule only in the browser, in floating point | `CaptureFinancialDocumentComponent.vue:199-211` |
| No period control; no second officer | 8, 14 |
| Numbers made in the browser | 8, 7 |
| Balances overwritten or emptied | `LoanRegisterController.cs:193`; `TrialBalanceUploadController.cs:87` |
| Hard deletes of accounts in use | 4.2, 5, 6, 7 |
| Errors swallowed or hidden | `FinancialDocController.cs:141-145` |
| Fund filter missing from reports and look-ups | 9, 11, 15, 16 |
| Fixed values in code | fund `10` (`FundTypeCodeService.cs:37`); creator text (`FundTypeController.cs:85`); opening number (`BalsheetReportController.cs:618`); organisation headings in each printout |

## 18. Not verified

- Every stored procedure and the view `V_TRIALBALANCE`: no SQL.
- Which pages are on the live menus.
- Nothing was run; all behaviour is from reading code. The two statements about library behaviour (section 13, header cell F; database comparison in section 12) should be confirmed on a test copy.
