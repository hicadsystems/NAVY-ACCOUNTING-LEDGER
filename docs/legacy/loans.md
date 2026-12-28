# Legacy map: Loans

Source: `AccountingLedger` (read only). `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`. Stored procedure bodies are not in the repository, so everything a procedure does is **UNCONFIRMED**. Nothing here was run; behaviour is read from code, and points that depend on framework behaviour are marked "not run".

## 0. Overview

### 0.1 Controllers (7 MVC, 7 API)

| No. | Kind | File | Contents | State |
|---|---|---|---|---|
| M1 | MVC | `W/Controllers/LoanDiscController.cs` | repayment staging, upload, post, variance, discrepancy, member status page | live |
| M2 | MVC | `W/Controllers/LoanPerRankController.cs` | loan limit per rank, printout | live |
| M3 | MVC | `W/Controllers/LoanPositionController.cs` | loan position printout | live |
| M4 | MVC | `W/Controllers/LoanRegisterController.cs` | application, approval, uploads, batch and summary reports | live |
| M5 | MVC | `W/Controllers/LoanRepaymentController.cs` | repayment card printout | live |
| M6 | MVC | `W/Controllers/LoanScheduleController.cs` | loan schedule to Excel (namespace says Api, but it is an MVC controller, `:11-14`) | live |
| M7 | MVC | `W/Controllers/LoanTypeController.cs` | loan type and rate review pages, loan type printout | live |
| A1 | API | `W/Controllers/Api/ReferenceTable/LoanDiscController.cs` | older create of a repayment row | **not compiled** (`W/NavyAccountWeb.csproj:21`) |
| A2 | API | `W/Controllers/Api/ReferenceTable/LoanPerRankController.cs` | `api/LoanPerRank` | live |
| A3 | API | `W/Controllers/Api/ReferenceTable/LoanStatusController.cs` | `api/LoanStatus` | live |
| A4 | API | `W/Controllers/Api/ReferenceTable/LoanTypeController.cs` | `api/LoanType` (types and rate reviews) | live |
| A5 | API | `W/Controllers/Api/ReferenceTable/LoanTypeReviewController.cs` | empty stub `Index()` (`:9-15`), no view folder | dead |
| A6 | API | `W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs` | `api/Loandiscs/createLoandisc` | live |
| A7 | API | `W/Controllers/Api/Transaction/LoanRegisterController.cs` | `api/LoanRegister` | live |

### 0.2 Authorisation

**There is no role or permission check anywhere in this area.**

- MVC controllers carry only `[SessionTimeout]`, which redirects to logout when the session has no fund description (`W/AuditService/SessionExpire.cs:7-18`).
- API controllers carry no authorisation or session attribute. The only global filter validates the model (`W/Startup.cs:150`); `UseAuthorization` is commented out (`W/Startup.cs:195`). So create, edit, delete, approve, status change and reversal have no sign-in check in code. Some pass `User.Identity.Name` to a procedure; a null value is not sent by SqlClient, so whether an anonymous call succeeds depends on the procedure (not run).
- Only `LoanPosition/generate` checks the antiforgery token (`W/Controllers/LoanPositionController.cs:36-37`).
- One person can enter, approve, change status, reverse and delete. No second-person step exists.
- Menus are database rows (`W/Views/Shared/_Menu.cshtml:33`), so hiding a menu item is the only restriction.

### 0.3 What writes to the ledger

No C# code in this area creates a journal or history row. Every posting is inside a procedure (approve, batch approve, post repayments, reversal, possibly delete and status changes): accounts debited and credited are **UNCONFIRMED**. The one direct write to a balance is a fault: saving a single application zeroes the member's loan account balance (section 4.2).

Loan account code, as built in C#:

| Built as | Where |
|---|---|
| first 5 characters of loan type `loanacct` + service number | `W/Controllers/Api/Transaction/LoanRegisterController.cs:187, :493, :504`; `W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs:46` |
| first 4 characters + `-` + service number | `W/Services/ProcessLoanDiscUpload.cs:140` |
| part of `loanacct` before `-` + `-` + service number | `W/Services/LedgerService.cs:141-142` |

The three agree only if the 5th character of `loanacct` is a hyphen (the last form suggests codes look like `NNNN-`; confirm with data). The reversal procedure receives only the first 4 characters (`...LoanRegisterController.cs:428, :438`).

Balance of a ledger account as used here: opening + debit - credit (`npf_Ledgers.opbalance + adbbalance - crbalance`, `W/Services/LedgerService.cs:55-65`).

### 0.4 Tables

| Table (entity) | Row | Columns that matter | Money type |
|---|---|---|---|
| `Pf_loanType` (`C/Entities/Pf_loanType.cs:16-31`) | a loan product | `Code`, `Description`, `Tenure` text (months), `Interest` text (percent), `FundTypeID`, `loanacct`, `incomeacct`, `interestacct`, `trusteeacct`, `liabilityacct` | - |
| `npf_loantypereview` (`npf_LoanTypeReview`) | a rate from a date | `LoanType` (the type **code**), `ReviewDate`, `Interestrate` int | - |
| `loanPerRank` (`C/Entities/loanPerRank.cs`) | limits for one loan type | `loantype` (code), `amount01`..`amount22` by rank id | `money` (`W/Data/ApplicationDbContext.cs:231-283`) |
| `pf_LoanRegisters` (`Pf_LoanRegister`, `C/Entities/Pf_LoanRegister.cs:16-40`) | one loan, application to payoff | `PersonID`, `LoanTypeID`, `FundTypeID`, `Amount`, `Tenure` text, `Status` text, `batchNo`, `LoanAppNo`, `loancount` (months paid), `EffectiveDate`, `ApproveDate`, `BankID`, `ChequeNo`, `remarks`, `StatusAndStatusDate`, `LoanStatus`, `loanAccount` | `money` (`:355`) |
| `loanStatus` (`LoanStatus`) | `Id`, `Description` | joined to `Status` by text of `Id` | - |
| `npf_loanstatus` | `Id`, `code`, `description` | a second status list, used only by the member status page | - |
| `pf_loandisc` (`C/Entities/pf_loandisc.cs:8-31`) | staged monthly repayment of one loan account | `loanact`, `fundcode`, `loantype` (type id as text), `batchno`, `period`, `principal`, `interest`, `loanpay`, `prvloan`, `extpay`, `loanvar`, `loandiscr`, account codes | `money` (`:392-422`) |
| Also read | `person`, `ranks`, `npf_Charts`, `npf_Ledgers`, `npf_Histories`, `npffundType`, `pf_Funds` | | |

No database view is read by this area. 12 procedures (listed in [sql/procedures.md](sql/procedures.md)).

### 0.5 How pages are reached

No menu list exists in code. Apart from database menus, these are the only links:

| Target | Linked from |
|---|---|
| `LoanSchedule/CalculateScheduleLoan` | application form (`W/wwwroot/Vue/components/LoanRegister/CreateLoanRegisterComponent.vue:91`) |
| `LoanRepayment/CalaculateLoanRepayment` (sic) | loan enquiry (`.../LoanEnquiryComponent.vue:43`) |
| `LoanType/printloan` | `W/Views/LoanType/GetAllLoanType.cshtml:45`, `ReviewLoanType.cshtml:45` |
| `LoanDisc` delete, paging, print, post | the forms and links inside the `LoanDisc` views |
| `LoanPosition/generate`, `LoanPerRank/printLoanPerRank` | their own forms |

Every other page (`LoanRegister/*`, `LoanType/*`, `LoanPerRank/Index`, `LoanPosition/Index`, `LoanDisc/*`) has no link in code, so whether it is in a menu is unknown. Nothing in views or Vue calls: `LoanDisc/LoanrepaymentByType`, `POST LoanDisc/variance`, `LoanDisc/Loanledgervariance`, `LoanDisc/LoanrepaymentPost` (its only button is commented out, `W/Views/ContrDisc/contributiongen.cshtml:28-36`), `LoanRegister/updatestatus`, `api/LoanRegister/BatchApproveLoanRegister`, `getAllLoanRegisterees`, `getStoreProcedure`.

## 1. Loan types

**Chain:** `LoanType/GetAllLoanType` (`W/Controllers/LoanTypeController.cs:21-26`) -> `W/Views/LoanType/GetAllLoanType.cshtml` -> `create-loan-type-component` (:31), `view-loan-type-component` (:56) -> `api/LoanType` -> `LoanTypeService` -> `LoanTypeRepo` (`C/Repositories/LoanTypeRepo.cs:23-50`) -> `Pf_loanType`.

**Fields** (`W/wwwroot/Vue/components/LoanType/CreateLoanTypeComponent.vue:12-78`): Code (read only on update), Description, Fund Type, Tenure, Interest, Income Account, Interest Account, Loan Account, NHQ Trustee Account. There is no Liability Account field.

**Account pick lists** (`:121-137`, filters in `C/Repositories/ChartRepository.cs:179-243`):

| Field | List filter |
|---|---|
| Income Account | chart `subtype` = 4 (the list used elsewhere as the bank list) |
| Interest Account, Loan Account, NHQ Trustee Account | any chart code starting 1 or 2 (three identical queries) |

**Rules**

| Rule | Where |
|---|---|
| Code required and unique; nothing else is checked (tenure, rate, accounts) | `W/Controllers/Api/ReferenceTable/LoanTypeController.cs:76-102` |
| Update finds the row by code and overwrites description, tenure, fund, rate, all five accounts, and also `datecreated`/`createdby` | `:105-134` |
| `liabilityacct` is posted empty by the form, so every update blanks it | component `:109`; controller `:120` |
| Delete is a GET, with no in-use check; the not-found test is on the Task so never fires | `:25-35` |
| Saves are not awaited | `:94, :127`; `W/Services/LoanTypeService.cs:51-55` |

**List:** Code, Description, Tenure, Fund Type, Interest, Loan Account, Income Account, Interest Account; Edit and Delete.

**Printout:** `printloan` (`W/Controllers/LoanTypeController.cs:27-32`) renders `W/Views/LoanType/LoanReport.cshtml` to PDF: Code, Name, Loan Account, Tenure; all types, all funds. No totals or signatures.

## 2. Loan type review (interest rate history)

**Chain:** `LoanType/ReviewLoanType` (`:33-36`) -> `W/Views/LoanType/ReviewLoanType.cshtml` -> `create-loan-typer-component` (:31), `view-loan-typer-component` (:56) -> `api/LoanType/*r` actions -> `LoantypeReviewService` -> `LoanTypeReviewRepo` (`C/Repositories/LoanTypeReviewRepo.cs:22-38`) -> `npf_loantypereview`.

- Fields: Loan Type (stored as its code), Interest (whole number), Review Date. List: Loan Type, Interest, Review Date; Edit, Delete.
- Create has no checks at all: no duplicate date, no range, no existing type (`W/Controllers/Api/ReferenceTable/LoanTypeController.cs:163-189`).
- **Edit always fails:** the form never sets `Id` (`CreateLoanTyperComponent.vue:80-86`), so the lookup for id 0 returns nothing (`...LoanTypeController.cs:202-203`).
- Delete is a GET (`:136-146`).
- The print button prints loan types, not reviews (`ReviewLoanType.cshtml:45`).
- Which rate each computation uses is in section 9. The review rate is **not** used by the schedule.

`api/LoanType` also serves `getAllLoanTypes`, `getAllLoanDesc` (joined to `npffundType`), `getLoanTypeByCode/{id}`, and a stub `Getl` (`:37-73`).

## 3. Loan per rank (limits)

**Chain:** `LoanPerRank/Index` (`W/Controllers/LoanPerRankController.cs:27-30`) -> `W/Views/LoanPerRank/Index.cshtml` -> `CreateLoanPerrank.vue`, `ViewLoanPerrank.vue` -> `api/LoanPerRank` (`getAllLoanType`, `getAllLoanPerRank`, `createLoanPerRank`, `updateLoanPerRank`) -> `LoanPerRankService` -> `loanPerRank`.

- One row per loan type code, one amount per rank id. Form labels, in order 01-19: OS, SM, AB, LS, PO, WO, MWO, NWO, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired. Columns 20-22 exist but have no field.
- Create rejects a second row for a code (`W/Controllers/Api/ReferenceTable/LoanPerRankController.cs:42-58`). No check on the amounts.
- Update copies the type code and 22 amounts (`:61-100`); fields the form does not send become 0.
- The form's reset after save writes to `this.postbody` (lower case), a script error (`CreateLoanPerrank.vue:256-309`).
- The limit is chosen by `person.rank` (the rank table **id**) matching the column number. The rank table must therefore keep these ids (inference).

| Reader | Ranks covered | No row for the type | Where |
|---|---|---|---|
| upload eligibility | 1-22 | limit 0 | `C/Repositories/LoanRegisterRepository.cs:34-86` |
| single application eligibility | 1-22 | error | `:88-138` |
| schedule and card | 1-20 (21, 22 give 0) | error | `C/Repositories/LoanScheduleRepository.cs:29-69, :149-190` |

The fund type passed to the single-entry check is ignored (`W/Services/LoanRegisterService.cs:39-42`).

**Printout:** `LoanPerRank/printLoanPerRank?loancode=` (`W/Controllers/LoanPerRankController.cs:32-44`); with no code it shows the picker. PDF `LoanPerRankReport.cshtml`: the type's name and one line per rank for amounts 01-17 (Contract and Retired are not printed). Query selects 01-19 (`C/Repositories/LoanPerRankRepository.cs:23-52`). No signatures.

## 4. Application and register

### 4.1 Pages

| Page | View and component | Lists |
|---|---|---|
| `LoanRegister/loanApplication` (`W/Controllers/LoanRegisterController.cs:50-55`) | `create-loan-register-component` (view :28), list (:43) | status <= 2 |
| `LoanRegister/ViewLoanRegister` (`:292`) | `update-loan-register-component` (view :19), list (:28) | status not 2, 8, 9 |
| `LoanRegister/LoanBatchupdate` (`:742`) | `update-bybatch` (:26), list (:27) | status not 2, 8, 9 |
| `LoanRegister/Index` (`:44-48`), headed "Approve Loan" | `approved-loan-register-componet` (:19), list (:28) | status = 8 |

The list component (`ViewLoanRegisterComponent.vue:72-99`) calls `getAllLoanRegisterByStatus`, `...ByRangeStatus` or `...ByRangeStatusP`; the two range calls ignore the status argument (`C/Repositories/LoanRegisterRepository.cs:289-352`). Columns: Service No, Full Name, Loan Type, Tenure, Amount, Remarks, Status, Status and Date, Update, Delete. **The last two headers are swapped** (`:28-29`: "Status" shows the history text, "Status and Date" shows the status name). No paging. All lists inner-join `loanStatus`, so a loan with an empty or unknown status appears in none. The by-status and progress lists join the fund to `npffundType` (`:260, :325`), others to `pf_Funds` (`:177, :223, :293`).

### 4.2 Single application

**Chain:** component -> `POST api/LoanRegister/createLoanRegister` (`W/Controllers/Api/Transaction/LoanRegisterController.cs:170-237`) -> `LoanRegisterRepository.Create` -> `pf_LoanRegisters`.

**Fields** (`CreateLoanRegisterComponent.vue:19-81`): Service Number (autocomplete), Loan Type, Tenure (typed), Amount, Status (every row of `loanStatus`), Batch No, No Of Month Paid, Remarks. Link "Print Loan Schedule". Browser check: tenure, loan type and amount present (`:213-222`); nothing else.

**Server, in order:**

1. "No person" test `PersonID == null` (`:178`); the form's default is 0, so it never fires.
2. Loads person and loan type; builds the member's loan account (`:182-188`).
3. **Outstanding-loan check (broken and destructive).** It reads the ledger row for that account (first match, any fund), **sets opening, debit and credit balances to 0** (`:193`), then tests whether their sum is above 0 (`:195-200`), which it never is. The row is a tracked entity (`C/Repositories/LedgerRepository.cs:22-26`) on the same per-request context as the insert (`W/Startup.cs:86, :99`), so the save at `:229` **writes the zeros to `npf_Ledgers`** (not run; follows from EF change tracking). The member's loan balance is wiped on each new application.
4. Application number = service number + loan type code + year + month, not padded (`:204`).
5. Batch = typed batch + `_` + loan type description (`:205`).
6. Eligibility remarks (section 5); if any, status is forced to `2` (`:223-226`).
7. Otherwise the status is whatever the browser sent: a new loan can be saved as already approved or paid, or with an empty status.
8. `Create`, save (`:228-229`). Any error returns "Failed" (`:233-236`).

Not set: effective date (saved as 01/01/0001), `loanAccount`, `createdby`, `datecreated`; fund id comes from the browser. No duplicate check. `No Of Month Paid` is accepted on a new loan.

### 4.3 Edit an application

`PUT updateLoanAppRegister` (`...:268-325`): status set to `1`, or `2` if the eligibility test fails; copies status, tenure, amount, loan type, remarks, batch and months paid. No outstanding-loan test. `StatusAndStatusDate` is assigned twice and ends as the remarks (`:314-315`). No check of the current status, so an approved or paid loan can be put back to `1`. The batch is copied as sent (no type suffix added).

### 4.4 Delete

Delete button on every list -> `alert(id)` then at once `POST api/LoanRegister/RemoveLoan/{id}` with no confirmation (`ViewLoanRegisterComponent.vue:104-109`) -> `npf_remove_loan(@id)` (`...LoanRegisterController.cs:123-143`). The button is shown for approved loans too. Whether postings are reversed is UNCONFIRMED.

### 4.5 Application upload

`LoanRegister/loanUpload` (`W/Controllers/LoanRegisterController.cs:57-290`), sample `W/wwwroot/uploads/loanApplication.xlsx`.

**Layout:** sheet `Sheet1`, row 1 headers, data from row 2 (checks `:96-112`).

| Col | Header | Use |
|---|---|---|
| A | `SVC_NO` | required |
| B | `RANK` | required; rank name, used only to create an unknown person |
| C | `SURNAME` | required |
| D | `OTHERNAME` | required |
| E | `LOAN_TYPE` | required; matched on loan type **description** |
| F | `AMOUNT` | required; `Decimal.Parse` |
| G | `TENURE` | required; `int.Parse` |
| H | `STATUS` | required, then ignored |
| I | `MONTHS_PAID` | required; becomes `loancount` |
| J | `BATCH` | required |
| K | `EFFECTIVE_DATE` | header not checked; `Convert.ToDateTime` on every row, so a blank or bad value stops the whole upload (`:208, :229`) |

The sample's headers match.

**Processing** (`W/Services/ProcesUpload.cs:35-152`):

- Unknown service numbers are **created as persons** first, before any other check (`:42-58`).
- Per row: loan type must exist; rank limit and tenure tested; status `1` if clean else `2` (`:84-103`).
- A row is refused if the person already has a loan in batch `BATCH_description` (`:105-111`).
- Saved row (`:112-134`): `loanAccount` = the loan type's account (not the member's); tenure saved as **`-1`** when it differs from the type's; `remarks` empty and the eligibility reasons put in `StatusAndStatusDate`; application number = batch + `-` + service number; fund from the session.
- Saved row by row, no transaction (`:135`). An unexpected error stops the remaining rows but keeps those saved (`:141-145`).
- Errors come back as an `.xlsx`; rows missing required cells are only returned if there were no other errors (`W/Controllers/LoanRegisterController.cs:239-278`).
- `processUploadInThread2` in the same file (`:186-286`), which would create loans at status `9` with personal chart accounts and a hard-coded expiry date (`:278`), has no caller (dead).

## 5. Eligibility

| Test | Single new | Single edit | Upload | Effect of failure |
|---|---|---|---|---|
| Tenure equals the type's tenure | `...Api...:208-211` | `:289-292` | `ProcesUpload.cs:88-93` | status `2` |
| Amount not above the rank limit | `:215-220` | `:296-301` | `:97-102` | status `2` |
| Outstanding balance on a previous loan | `:191-201` (never fires, zeroes the balance) | none | none | - |
| Same person in same batch | none | none | `:105-111` | row refused |

No test of: service length, date left, other open loans, contribution balance, or minimum amount. `2` is saved, not rejected, and nothing later stops an ineligible loan being approved.

## 6. Status values

`Status` is text holding a `loanStatus.Id`. The names are database data (not seeded), so **meanings are UNCONFIRMED**. An unused enum lists seven stages from unit application to monthly deduction (`C/Models/LoanRegisterEnum.cs:4-13`); its numbering does not fit the values used.

| Value | What the code does with it | Where |
|---|---|---|
| empty / null | possible; the loan disappears from every list | section 4.2; 7.3 |
| `1` | clean application | `W/Services/ProcesUpload.cs:103`; API `:285` |
| `2` | failed a test | API `:225, :307`; `ProcesUpload.cs:103` |
| `3` | set by the batch download (file named for CPO) | `W/Controllers/LoanRegisterController.cs:361, :383` |
| `6` | offered on the batch download; choosing it stores empty | `:346, :392` |
| `8` | approved list, ready for batch approval; dashboard counts | `Index.cshtml:28`; `C/Repositories/LoanRegisterRepository.cs:207-217`; API `:414` |
| `9` | register report filtered by approval date (so presumably paid; inference) | `W/Controllers/LoanRegisterController.cs:310-318` |
| `10` | counted with `9` as outstanding for claims | `C/Repositories/ClaimTypeRepository.cs:200` |

Range filters: application list `<= 2`; progress lists `not 8, 9, 2`; upload-approval batch list `<= 8` (`:605`); download batches and pending count `< 8` (`W/Controllers/LoanRegisterController.cs:348`; `LoanRegisterRepository.cs:474-500`).

### 6.1 Every transition

| From -> to | Trigger | Code | Guard |
|---|---|---|---|
| new -> client value or `2` | single application | API `:223-229` | eligibility only |
| new -> `1` or `2` | application upload | `ProcesUpload.cs:103, :122` | eligibility, duplicate |
| any -> `1` or `2` | edit application | API `:285-309` | none |
| any -> client value | "Update" on register | API `:239-266` | none |
| any -> client value, whole batch | batch update | API `:381-408` -> `npf_Batch_update_loan` (UNCONFIRMED) | none in C# |
| any -> client description, one member and batch | member status page | API `:454-478` -> `npf_update_loanStatus` (UNCONFIRMED; may write `LoanStatus`, not `Status`: inference) | none |
| any -> `3`, **first record of batch only** | batch download | `W/Controllers/LoanRegisterController.cs:356-365` | none |
| any -> null, first record only | batch download with `6` | `:387-396` | none |
| any -> batch value | `updatestatus` (no caller) | `:616-639` -> `npf_Batch_status_loan` | none |
| any -> file's status | approval upload (writes nothing, see 7.4) | `W/Services/ProcesUpload.cs:153-185` | - |
| `8` -> ? | approve one / batch | `npf_approve_loan`, `npf_Batch_approval_loan` (UNCONFIRMED) | none in C# |
| ? -> ? | reversal | `npf_update_loanReversal` (UNCONFIRMED) | unknown |
| any -> deleted | delete | `npf_remove_loan` | none |

No C# code raises `loancount` after entry; months paid must be advanced by a procedure or not at all (UNCONFIRMED).

## 7. Changing status

### 7.1 Register "Update" (`UpdateLoanRegisterComponent.vue`)

Shows name, loan type, amount, tenure (read only), Status, Approval Date (only when status 8 is picked, `:57-61`), Status And Date, Remarks -> `PUT updateLoanRegister` (`:182`). The server copies approval date, bank, history text, remarks and status onto the record (API `:252-257`), not awaiting the save. The component never loads the bank (`:117, :123-140`), so a save writes an empty bank code. Approval date starts null, which a non-nullable date will probably reject with 400 unless picked (not run). It first calls `getAllLoanStatus2/1`, which is commented out (`:146`; `LoanStatusController.cs:27-34`), then `getAllLoanStatus`.

### 7.2 Batch update (`UpdateBybatch.vue`)

Loan type, Status, Batch (`getAllBatch`: status <= 8) -> `PUT updateLoanRegisterbybatch` (`:105`). The check function calls the save twice (`:90-96`), so the procedure runs twice per click. Loan type is ignored by the server. The procedure's `@message` output is never read; the reply is always "Updated Successfully".

### 7.3 Batch download (`LoanRegister/loandownloadinbatch`, `:343-418`)

Pick a batch and status 3 or 6 -> Excel `LoanShedule.xlsx` (sic). Data is changed although the screen says Download.

- With `3`: first record of the batch set to `3`, `datecreated` overwritten; file columns rank, service number, name, loan type, amount, "AmountWithInterst" (interest only, section 9 C4), tenure, status, batch.
- Otherwise: the form posts no `Status`, so the first record's status is set to **null**; file columns as above without the interest column.

### 7.4 Approval upload (`LoanRegister/loanBatchUpload`, `:419-604`)

Sheet `Sheet1`, headers `SVC_NO, RANK, SURNAME, OTHERNAME, LOAN_TYPE, AMOUNT, TENURE, STATUS, BATCH_NO` in A-I (`:456-470`); required cells: columns 1, 2, 3, 5, 6, 7, 8 (`:533-539`).

- **The offered sample `loanApproval.xlsx` is rejected:** its headers are the application layout (`MONTHS_PAID` in I, `BATCH` in J, `EFFECTIVE_DATE` in K).
- **It can never update anything:** the drop-down is named `batchNo` (`W/Views/LoanRegister/loanBatchUpload.cshtml:31`) but the action reads `batch` (`:426`), so it is null and no record matches (`W/Services/ProcesUpload.cs:168`). The message is still "Uploaded Successfully" (`:581`).
- Intended rule: take the person's **first** loan of any batch; if its batch matches, set approval date = now and status = id of the status named in the file (`ProcesUpload.cs:167-179`). Unknown person or status name crashes. No transaction.

### 7.5 Member status page (`LoanDisc/LoanStatus`, `W/Controllers/LoanDiscController.cs:612-615`)

`loan-status-update`: Service Number, Batch (all batches), Status (from `npf_loanstatus`, value = description), Date (ignored by the server) -> `PUT UpdateLoanStatus` -> `npf_update_loanStatus(@globaluser, @batchno, @persid, @status)`. An `alert`, not a confirm (`LoanStatusUpdate.vue:113-114`).

## 8. Approval and payment

### 8.1 Single (`LoanRegister/Index`)

Lists status 8. "Update" fills `ApprovedLoanRegisterComponet.vue`: name, application number, loan type, amount, tenure, status (all read only), Approval Date (from about 2.4 hours ago onward, `:137-139`), Cheque No, Cheque Date, Bank (`getChartofAccount4/4`), Status And Date, Remarks -> `PUT ApproveLoanRegister` (`:223`).

API `:327-353` runs `npf_approve_loan(@globaluser, @fundcode, @applno, @chqno, @bankcode)`. **Approval date, cheque date, remarks and amount are not passed.** Values come from the browser; no check of status, balance or approver. The reply is always success unless the procedure throws.

`W/Controllers/Api/Transaction/FinancialDocController.cs:34-53` (`FinancialDocUpdate`) also runs `npf_approve_loan` with only `@globaluser`.

### 8.2 Batch (`LoanRegister/PutBatchApprove`, `:607-615`)

`loan-approve-update-componet`: Batch (distinct batches having a status-8 loan), batch total, Bank, bank balance.

- Batch total = sum of amounts of **all** loans in the batch, any status (API `:68-82`).
- Bank balance = opening + debit - credit of the first ledger row with that code, any fund (`:83-93`).
- The button is disabled while balance < total (`LoanApproveUpdateComponet.vue:36`). **This is the only funds check and it is in the browser.**
- An `alert` then `PUT ApproveLoanInBatch/{batchNo}/{acctcode}` (`:101-103`) -> `npf_Batch_approval_loan(@globaluser, @fundcode, @chqno = batch number, @batchno, @bankcode)`, timeout 1200 s (API `:94-122`).

`BatchApproveLoanRegister` (`:354-380`) calls the same procedure with `@batchno` = application number; no caller.

Ledger entries for both: UNCONFIRMED. By inference from the fields, debit the member loan account, credit the bank, with interest to the interest or income account.

## 9. Interest and repayment computations (exactly as coded)

`P` amount, `r` percent, `n` months. Interest is **flat, charged once on the whole amount**, never per year and never on a reducing balance.

| Id | Used by | Rate | Principal | Where |
|---|---|---|---|---|
| C1 | schedule export, repayment card rows | loan type `Interest` | **rank limit**, not the loan's amount | `C/Repositories/LoanScheduleRepository.cs:18-105` |
| C2 | repayment card header | review rate chosen by year | rank limit | `:107-195` |
| C3 | receivable list | review rate chosen by date | loan amount | `C/Repositories/LoanRegisterRepository.cs:511-592` |
| C4 | batch download | loan type `Interest` as integer | loan amount | `:448-472` |
| C5 | loan summary | every qualifying review rate | loan amount | `W/Controllers/LoanRegisterController.cs:841-897` |

**C1, schedule.** `a = P*r/100`, `b = P+a`, in `double`. For month j = 1..n (n = loan type tenure): opening = round(b,2); principal = round(P/n,2); interest = round(a/n,2); monthly deduction = round((P+a)/n,2); paid to date = round(running unrounded sum of (P+a)/n, 2); outstanding = round(b - (P+a)/n, 2); then `b` = that rounded figure. Rounding is .NET default (half to even). The last month does not absorb the remainder, so the balance can end a few kobo off zero. Output: `LoanSchedule/CalculateScheduleLoan?id=&loantypeid=` (`W/Controllers/LoanScheduleController.cs:23-49`) exports all fields of each row to sheet `Sheet2`, file `LoanShedule.xlsx`.

**C2, repayment card.** `LoanRepayment/CalaculateLoanRepayment` (`W/Controllers/LoanRepaymentController.cs:25-70`): the first `loancount` rows of C1, numbered 1.. ; `loancount` is that of the first register row for person and type (`LoanScheduleRepository.cs:197-203`). Rows are **not** actual receipts. With 0 months: "No payment has been made" and empty header. Header rate: of review rows whose code, converted to a number, equals the loan type **id** (`:111`), the last (database order) with review year <= the effective year of the person's **first loan of any type**; else 0. So header rate and row figures can disagree.

**C3, receivable.** Rate = last (database order) review of the type with date <= effective date of the **first loan in the batch**; 0 if none; the loan type's own rate is not used. `interest = Amount*rate/100`; `total = Amount+interest`; `monthly = total/Tenure` (unrounded); `repaid = monthly*loancount`; `outstanding = total - repaid`; `months left = Tenure - loancount`. Tenure is the loan's; `-1` from a bad upload gives negative figures. Nothing uses actual receipts.

**C4, batch download.** `AmountWithInterst = Amount * int(Interest) / 100`. It is the interest, not amount plus interest. A non-integer rate fails.

**C5, summary.** `getinterest(batch)`: for each loan, for **each** review row of its type dated <= the loan's effective date, add `Amount + Amount*rate/100`. Two qualifying reviews count the loan twice; none leaves it out. `getAmountPaid` is the same with `/Tenure*loancount` ("expected payment to date").

**C6, months elapsed** (`W/Controllers/LoanRegisterController.cs:774-787`): (year now - year of effective date)*12 + month difference; days ignored.

**C7, outstanding for claims** (used by the claims area, `C/Repositories/ClaimTypeRepository.cs:192-217`): per loan `int(Interest)*Amount/100 + (Tenure - loancount)*Amount/Tenure`, so full interest even when nearly repaid. The filter "person AND status 9 OR status 10" picks up **every member's** status-10 loans (`:200`).

The amount actually deducted each month is produced inside `npf_generate_contr_loanrepay` (UNCONFIRMED).

## 10. Monthly repayment (staging table `pf_loandisc`)

Sequence suggested by the pages (inference): generate -> add or upload external figures -> variance / discrepancy -> update ledger.

### 10.1 Generate and list (`LoanDisc/Loanrepayment`, `W/Controllers/LoanDiscController.cs:47-104`)

GET form: service number search; Loan Type + "Generate Repayment"; Print; Add dialog. List: Account, Name, Principal, Interest, Loan Pay, Delete; 10 a page, cut from the full list in memory, largest principal first. Rows with no matching chart account are hidden (inner join, `C/Repositories/LoandiscRepo.cs:30-74`).

- With a loan type picked, `npf_generate_contr_loanrepay(@globaluser, @fundcode, @loanTypes)` runs **on a GET** (`:63-86`), only if the session value `deleted` equals 0. On the first visit it is unset, so the first press does nothing but set it (`:61-63, :91`).
- `LoanrepaymentByType` (`:105-161`) and `LoanrepaymentPost` (`:191-215`) call the same procedure with `@loantype`. Unless the procedure declares both names, one form fails.
- Service number search matches characters 6-13 of the account code (exactly 8 characters) and otherwise falls back to the batch held in the session (`LoandiscRepo.cs:75-119`).

### 10.2 Add by hand

Dialog `CreateLoanDiscComponent.vue` (also on the contributions page): Service Number, Loan Type, Principal, Interest, Loan Amount -> `POST api/Loandiscs/createLoandisc` (`LoandiscprocessController.cs:30-63`): account = 5 characters + service number; type id; income and trustee accounts from the type; fund from session.

- Period = `processingYear + processingMonth` with both integers, so **year plus month is added** (e.g. 2025 and 4 give "2029") (`:50`).
- The object passed to the table is a subclass `LoanDiscVM` that is not mapped (`W/ViewModels/LoanDiscVM.cs:9`), and the save is not awaited (`:53`): the framework should throw, silently, while the reply says "Created Successfully" (not run; test before assuming any hand-added rows exist).
- The dialog's update path calls `updateLoanType` by mistake (`CreateLoanDiscComponent.vue:152`).

### 10.3 Upload (`LoanDisc/loadLoanDisc`, `loanDiscUpload`, `:281-454`)

Page: Loan Type (value = type **code**), Period (read only), file; sample `loanDisc.xlsx`. The page crashes if `pf_loandisc` is empty (`:287`).

**Layout:** sheet `Sheet1`; A `svc_no`, B `amount` (headers any case, `:345-348`); the sample matches. Amount parsed as decimal, blank = 0; rows with a blank cell are set aside (`:349-391`).

**Gate:** the session period (year and month joined as text, month not padded) must equal that of the **first fund type in the table** (`npffundType`), not the user's fund, else "It Seems You Have Not Done Month End..." (`:315, :395-409`).

**Per row** (`W/Services/ProcessLoanDiscUpload.cs:113-189`): person by service number, type by code; account = 4 characters + `-` + service number. If any staged row has that account (no period, fund or type test), set its `extpay`. Else insert a row with `extpay` only: **`fundcode` = the loan type code** (the 7th argument, `:157`), batch = type description, type id, no period. Such rows will not show in fund-filtered lists unless the two codes coincide. Saved row by row; errors returned as `.xlsx`.

### 10.4 Delete a staged row

Link `LoanDisc/DeleteConfirmed?id=` (`Loanrepayment.cshtml:133`): a **GET that deletes**, no confirmation -> `deleteloandisc(@id, @batchno)` (`:162-190`).

### 10.5 Update ledger (`LoanDisc/UpdateRepayment`, `:457-470`, `:532-554`)

Lists every staged row of the fund: Account, Name, Amount (`loanpay`); not paged. Button "Update" -> `POST Loanledgerupdate` -> `npf_update_loancontr(@globaluser, @fundcode)`. **The loan type drop-down on the page is ignored** (`UpdateRepayment.cshtml:38`): the whole fund is processed. No preview total, period check in C#, or second person. Message "Uploaded Successfully". This is presumably where repayments reach the ledger (inference; accounts UNCONFIRMED).

### 10.6 Variance (`LoanDisc/variance`, `:216-279`)

GET with a loan type runs `npf_generate_variance(@globaluser, @fundcode, @loantype)`. The drop-down offers only the type last used on the repayment page (`:241-244`); the list shows all types (`:250`). Columns: Account, Name, Loan Pay, Previous Pay (`prvloan`), Difference (`loanvar`). The POST variant passes `@batchno2` and `Loanledgervariance` passes no filter (`:255-279, :555-575`); neither has a caller.

### 10.7 Discrepancy (`LoanDisc/Discrepancy`, `:471-507`)

GET with a loan type runs `npf_generate_Discrepancy(@globaluser, @fundcode, @loantype)`. Columns: Account, Name, Generated Pay (`loanpay`), Exact Pay (`extpay`), Difference (`loandiscr`). Without a type the list is empty. The "next" link is hard-coded to type 1 and "previous" passes a list object (`Discrepancy.cshtml:89, :92`).

### 10.8 Printouts

| Action | Template | Columns | Faults |
|---|---|---|---|
| `printloandisc` (`:577-594`) | `LoanDisc/loanRepaymentReport.cshtml` | Account, Name, Principal, Interest, Loan Pay | forms send `batchNo`, not `loantype`, so all types print |
| `printloandiscVariance` (`:595-601`) | `LoanVarianceReport.cshtml` | Account, Loan Name, Loan Pay, Previous Loan, Loan Variance | gets type 0, so no rows, and the header line then fails (`:13`) |
| `printloandiscdiscrepancy` (`:602-611`) | `LoanDiscrepancyReport.cshtml` | SN, Account, Loan Name, Loan Pay, External Loan, Loan Discrepancy | all types of the fund |

Header period is the first row's. No totals, no signatures. Marked "RETRICTED" (sic).

## 11. Reversal (`LoanRegister/LoanReversal`, `:748-751`)

`loan-reversal-componet` (`W/Views/LoanRegister/LoanReversal.cshtml:27`): Service Number, Loan Type, Batch (all), Period (document numbers of history rows for the member's loan account and batch, excluding remarks `LOAN REVERSAL`; `getloanperiod`, API `:487-497`), Amount (read only: credit of the **first** row with that document number on the account, `:498-512`), Date.

`PUT UpdateLoanReversal` (API `:420-452`) -> `npf_update_loanReversal(@globaluser, @fundtype, @batchno, @loantype = first 4 characters of the loan account, @persid, @periodH = document number, @docdate, @error OUTPUT char 500)`. The amount is not sent. The reply is always code 200 with `@error` as the text, so a failure looks like success to the script. An `alert`, not a confirm (`LoanReversalComponet.vue:144-145`). The original row stays in the list; whether a second reversal is blocked is UNCONFIRMED. From its inputs it reverses one repayment receipt (inference); no screen is offered for reversing a disbursement (only delete, section 4.4).

## 12. Enquiry and reports

All PDFs use `Wkhtmltopdf`. None has a signature block; only the loan summary has totals.

### 12.1 Loan enquiry (`LoanRegister/loanEnquiry`, `:297`)

Member and loan type; link to the repayment card; table of the member's loans in the session fund (Application Number, Loan Name, Amount, Status, Status and Date, Cheque, View Details) from `getLoanListPerPerson` (`C/Repositories/LoanRegisterRepository.cs:219-253`). "View Details" shows history (Date, Document No, Remarks, Debit, Credit) by application number and account (`W/Controllers/Api/Transaction/AccountHistoryController.cs:24-42`, which re-inserts `/` for `NN` service numbers). The account passed is `loanAccount`, which single entry never fills, so unless a procedure fills it that call should fail for those loans (not run).

### 12.2 Register report (`LoanRegister/loanRegisterReport`, `:301-322`)

Status, start date, end date -> `GET printloanregister`. Dates apply only for status `9` (by approval date). PDF `Views/LoanRegister/LoanRegisterReportPage.cshtml`: Service No, Full Name (first name only), Loan Type, Tenure, Amount, Remarks, Status. Title "NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS".

### 12.3 Batch list (`LoanRegister/Batchlist`, `:323-342`)

PDF `BatchListReport.cshtml`: S/No, Rank, Service No, Full Name, Amount, Status; loan type and tenure from the first row; highest rank id first. Fails on an empty batch.

### 12.4 Receivable list (`LoanRecievable` `:641-672`, `downloadRecieveable` `:673-740`)

Batch, Loan Type, "Only Outstanding". The PDF page posts to `LoanRecieveable` (extra e; `LoanRecievable.cshtml:30`), an action that does not exist, so the PDF cannot be produced from it. PDF `RecieveableListReport.cshtml`: S/No, Rank, Full Name, Service No, Principal, Interest, Total Loan Amount, Tenure, Monthly Deduction, No of Month Paid, Total Loan Repayment, No of Month Outstanding, Outstanding Repayment. The Excel download posts correctly, but its layout changes with the tick box: ticked, it dumps raw register rows of the type and batch; unticked, it gives the C3 columns (`:688-734`). "Outstanding" = `loancount < Tenure`.

### 12.5 Loan summary (`LoanSummary`, `LoanSummary2`, `:788-840`)

Year and loan type. One line per batch whose first record has that type (`:800`). PDF `Views/LoanPosition/LoansummaryReport.cshtml`, headed "CAR REFURBISHING LOAN AND WELFARE LOAN PORTFOLIOS" (hard-coded, `:12`).

| Column | Value |
|---|---|
| Batch No, Effective Date, Tenure, Current Count | first record of the batch |
| No Of People | loans in the batch |
| Total Loan, Expected Payment Todate | C5 |
| Current Year Payment | credits in history for the batch, type not `JV`, period year = input, less those with remarks `LOAN REVERSAL` whose ref starts like the batch (`:811-813, :825`) |
| Cumulative Paymanet Todate (sic) | `Total - JVcredits + otherCredits`; if >= Total, Total is subtracted (`:814-815, :826-830`) |
| Discrepancy | Expected - Cumulative (`:832`) |

Totals row for the five money columns. A batch with no receipts in the year is **left out** (`:821-823`).

### 12.6 Summary by batch (`LoanSummarybyBatch`, `:752-773`)

Lists loans of a batch where months paid differ from months elapsed (C6, from the first loan's date, capped at tenure) and the loan is not finished. PDF `Views/LoanPosition/LoanRegisterReportPage.cshtml`: Service No, Full Name, Loan Type, Tenure, Amount, Remarks, Count (months paid), EffectiveDate. No page title says these are defaulters (inference from the filter).

### 12.7 Loan position (`LoanPosition/Index`, `generate`; `W/Controllers/LoanPositionController.cs:25-118`)

Pick a loan account (first 4 characters of each loan type's `loanacct`, `C/Repositories/TrialBalanceReportRepository.cs:93-111`). The fund code comes from a hidden field (`:41`), so it can be altered. Reads all `npf_Ledgers` rows of the fund joined to chart (`:19-36`, no procedure), keeps those with that prefix, and prints **|debit - credit|** per member: the opening balance is ignored and the sign lost (`:110`). PDF `Views/LoanPosition/LoanReport.cshtml`: Code, Description, Balance, Total.

## 13. Old faults not to copy

| No. | Fault | Where |
|---|---|---|
| 1 | Saving an application zeroes a ledger balance; outstanding-loan check dead | API `:187-201, :229` |
| 2 | No authorisation; no two-person rule | section 0.2 |
| 3 | Status, fund and amounts trusted from the browser; any status to any status | section 6.1 |
| 4 | Data changed on GET (generate, variance, discrepancy, delete staged row, delete type and review); a "Download" that also writes (POST) | `LoanDiscController.cs:63, :162, :219, :480`; API `LoanTypeController.cs:25, :136`; `LoanRegisterController.cs:361, :392` |
| 5 | Money in `double` (schedule); unrounded division elsewhere; SQL `money` | `LoanScheduleRepository.cs:75-96`; `LoanRegisterRepository.cs:549-551` |
| 6 | Four different interest rules; schedule ignores the amount lent | section 9 |
| 7 | Uploads and entries saved row by row, no transaction; saves not awaited | `ProcesUpload.cs:135`; `ProcessLoanDiscUpload.cs:169`; API `:257`; `LoandiscprocessController.cs:53` |
| 8 | Success shown when nothing happened or it failed | `LoanRegisterController.cs:581`; API `:404, :448`; `LoandiscprocessController.cs:53-55` |
| 9 | Errors swallowed into "Failed" | API `:233-236, :262-265`; `LoandiscprocessController.cs:57-60` |
| 10 | Shared staging table regenerated in place, no period or run key in the screens | section 10 |
| 11 | Batch actions that touch one record | `LoanRegisterController.cs:358-395` |
| 12 | Funds check only in the browser | `LoanApproveUpdateComponet.vue:36` |
| 13 | Periods as unpadded text or added integers | `LoandiscprocessController.cs:50`; `LoanDiscController.cs:288, :315, :397`; API `:204` |
| 14 | Hard-coded values: report title, expiry date, "next" type 1, status ids | `LoansummaryReport.cshtml:12`; `ProcesUpload.cs:278`; `Discrepancy.cshtml:92`; `LoanRegisterController.cs:346` |
