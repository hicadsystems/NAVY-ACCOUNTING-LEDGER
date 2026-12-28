# Legacy map: Claims (members) and NAVIP

Source: the old system `AccountingLedger`. `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`. Read from source only; nothing was run, so statements about runtime behaviour that follow from types or framework behaviour are marked **(inferred, not run)**. The SQL of every stored procedure is missing; what it does is **UNCONFIRMED**. School claims (`sr_ClaimRecord`) are not covered here.

## Controllers

| Kind | Controller | File | Route |
|---|---|---|---|
| MVC | ClaimRegister | `W/Controllers/ClaimRegisterController.cs` | `/ClaimRegister/*` |
| MVC | ClaimType | `W/Controllers/ClaimTypeController.cs` | `/ClaimType/*` |
| MVC | Navips | `W/Controllers/NavipsController.cs` | `/Navips/*` |
| API | ClaimRegister | `W/Controllers/Api/Claim/ClaimRegisterController.cs` | `api/ClaimRegister` |
| API | Claimtype | `W/Controllers/Api/Claim/ClaimtypeController.cs` | `api/Claimtype` |
| API | Navip | `W/Controllers/Api/Transaction/NavipController.cs` | `api/Navip` |

## 1. Overview

- A "claim" is a row in `Npf_ClaimRegisters` (`C/Entities/Npf_ClaimRegister.cs:8-42`): `PersonID`, `FundTypeID` (a `pf_Funds.Code`, the "claim type"), `svcno`, `appdate`, `status`, `statusdate`, `TotalContribution`, `interest`, `loan`, `AmountDue`, `Remark`, `Beneficiary`, `chequeno`, `amountPaid`, `amountReceived`, `BatchNo`, `bank` (`py_Banks.Id`), `acctno`, `title` (a rank id).
- There is no claim-type table of its own. The claim type is a row of `pf_Funds`; the C# tells types apart by the fund's description (`NAVIP`, `DEPENDANT FUND`, `W/Controllers/Api/Claim/ClaimtypeController.cs:32,39`) or by hard-coded codes (`"10"`, `C/Repositories/NavipRepository.cs:138` and `W/Controllers/ClaimTypeController.cs:104`; `20`, `W/wwwroot/Vue/components/ClaimRegister/CreateClaimTypes.vue:167`). That `10` is NAVIP and `20` the dependant fund is an **inference**.
- The only status the C# writes is `"Pending"`. `"Approved"` is only read (`C/Repositories/ClaimRepository.cs:139,149,172`); it is presumably set by `npf_update_claim` (**inference**). Uploaded claims get no status at all (section 5).
- **Ledger:** no C# in this area writes to the ledger. Posting, if any, is inside `npf_update_claim`, `npf_update_claimReversal` and `npf_calculate_navip`: **UNCONFIRMED**. Accounts debited and credited are unknown.
- **Access:** the three MVC controllers carry `[SessionTimeout]`, which only checks that the session holds `fundtypedescription` (`W/AuditService/SessionExpire.cs:9-18`). **The three API controllers have no attribute, and there is no global authorisation filter** (`W/Startup.cs:146-152`): anyone who can reach the server can create, approve and reverse claims and save NAVIP data. No role check anywhere. No two-person rule.
- Menus are in the database (`W/Views/Shared/_Menu.cshtml`, links are `/Controller/Action`), so "no link in code" below does not prove a page is unused.

### 1.1 Pages

| URL | View | Component (`W/wwwroot/Vue/components/`) | What it is | State |
|---|---|---|---|---|
| `/ClaimRegister/Index` | `W/Views/ClaimRegister/Index.cshtml` | `ClaimRegister/CreateClaimComponent.vue` | discharge calculation, printout, creates a claim | works (2.1) |
| `/ClaimType/Index` | `W/Views/ClaimType/Index.cshtml` | `ClaimRegister/CreateClaimTypes.vue` | claim by rank table, one fund code | entry screen (2.2) |
| `/ClaimType/Index2` | `W/Views/ClaimType/Index2.cshtml` | plain form | claim upload | (section 5) |
| `/ClaimType/Index4` | **no view file** | - | second upload | broken (5.3) |
| `/ClaimRegister/Index3` | `W/Views/ClaimRegister/Index3.cshtml` | `ClaimRegister/ClaimApproval.vue` | approve one claim | (6.1) |
| `/ClaimType/Index3` | `W/Views/ClaimType/Index3.cshtml` | plain form | approve a batch | (6.2) |
| `/ClaimRegister/Index2` | `W/Views/ClaimRegister/Index2.cshtml` | `ClaimRegister/RecalculateClaimComponent.vue` | reversal | (6.3) |
| `/ClaimRegister/PersonelClaim` | `W/Views/ClaimRegister/PersonelClaim.cshtml` | `Navip/ViewIndividualClaim.vue` | view one member's claim | display only (2.3) |
| `/ClaimType/claimreport` | `W/Views/ClaimType/claimreport.cshtml` | `ClaimRegister/ClaimReportComponent.vue` | print one member's claim | (7.1) |
| `/ClaimType/claimReportByDate` | `W/Views/ClaimType/claimReportByDate.cshtml` | plain form | payment schedule by date | (7.2) |
| `/Navips/Index` | `W/Views/Navips/Index.cshtml` | `Navip/CalculateNavip.vue` | NAVIP dates, rows filtered by rank | (section 8) |
| `/Navips/Index2` | `W/Views/Navips/Index2.cshtml` | `Navip/CreateNavip.vue` | same, all rows | (section 8) |
| `/Navips/NavipReport` | `W/Views/Navips/NavipReport.cshtml` | plain form | NAVIP schedule by batch | (8.4) |
| `/Navips/NavipReportByDate` | `W/Views/Navips/NavipReportByDate.cshtml` | plain form | NAVIP schedule by date, PDF or Excel | (8.4) |
| `/Navips/downloadnavip` | **no view file** (`W/Controllers/NavipsController.cs:96-123`) | - | Excel; the GET fails, only a POST works | dead |

None of these pages is linked from any view, component or script, so each is reachable only through a database menu entry or a typed URL. Never used by any view: `ClaimRegister/ViewClaimComponent.vue` (commented out, `W/Views/ClaimRegister/Index.cshtml:41-52`) and `ClaimRegister/DischargeCalcComponent.vue` (both only list `LoadAllClaim`). `wwwroot/Vue/components/TrialBalanceReport/AccountBalanceComponent.vue:104-107` holds a copy of the `GetClaim` call that its template does not wire.

## 2. Claim entry

### 2.1 Discharge calculation (`/ClaimRegister/Index`)

Chain: member search (`/api/PersonAPI/getAllPersonsByServiceNoLimited/`) -> `GET api/ClaimRegister/getDischargeCalculation/{svcno}/{fundcode}` (`W/Controllers/Api/Claim/ClaimRegisterController.cs:267-278`) -> `LedgerService.dischargeCalculation` (`W/Services/LedgerService.cs:110-126`) -> `getLedgerInfo` (`C/Repositories/LedgerRepository.cs:47-60`: ledger rows whose account code **ends with** the service number, in the fund). `fundcode` is the session fund type code (`W/Views/ClaimRegister/Index.cshtml:32`).

- Contributions (`LedgerService.cs:67-108`): for every `pf_Funds` row with `fundacct`, account = the part of `fundacct` before `-`, then `-`, then service number. Amount = `opbalance + adbbalance - crbalance`. If the sum is not zero a `Total` row and a **`10% on Contribution`** row (`sum * 10 / 100`, lines 96-103) are added.
- Loans (`LedgerService.cs:128-154`): same for every loan type's `loanacct`.
- Screen: Contribution and Loan tables, loan total added in JavaScript floating point (`CreateClaimComponent.vue:142-149`), an "Aplication Date" and a Submit button.

The button opens `GET /ClaimRegister/finishClaimRequest/{yyyymmdd}/{svcno}/{fundcode}` (`CreateClaimComponent.vue:168-170`; `W/Controllers/ClaimRegisterController.cs:137-187`), which **creates the claim on a GET**:
- `theTwoTotal = sum of loan balances + the "Total" contribution row` (lines 144-161). The 10% row is shown but **not** included. Whether adding the two nets the loan off depends on the sign of the balances (the code computes debit minus credit): **UNCONFIRMED**.
- If any claim of any type already exists for the service number it sets "The Person has exited" and redirects (lines 166-169).
- Otherwise inserts: `svcno`, `loan` = loan sum, `appdate` = the picked date, `AmountDue` = the total, `status` Pending, `statusdate` now, **`interest = 10`** (a percentage put in a money column, line 180), `TotalContribution`. **`PersonID` and `FundTypeID` are not set** (lines 172-182).
- Consequence: the single-approval screen lists claims by `claim.PersonID == personId` (`C/Repositories/ClaimRepository.cs:149`), so these claims appear in the drop-down (joined by service number, line 127) but their rows never load: **they cannot be approved there** (inferred, not run).

Printout `W/Views/ClaimRegister/ReportPage.cshtml`: "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND / NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS", year and date produced, Contribution table (Description, Amount) with Total, Loan table with Total, "Total Due". **Each table prints only when it has more than one row** (lines 16, 39): a member with a single loan gets no loan line, although it is in Total Due. No member name or number, no signatures.

The component's POST to `api/ClaimRegister/CreateClaim` and PUT to `updateClaimRegister` (lines 219-254) are not reachable: no button calls `checkForm`.

### 2.2 Claim by rank table (`/ClaimType/Index`)

`CreateClaimTypes.vue`: member search; the fund code is hidden and fixed at **20** (line 167). Picking a member calls `GET api/Claimtype/GetClaim/{PersonID}/20` (line 222; the route parameter named `serviceNo` is really the person id).

Server (`ClaimtypeController.cs:24-59`), by the fund's description:

| Description | Computation |
|---|---|
| `NAVIP` | `a` = rank amount from `npf_Contributions`; contribution = `a + 10% of a`; loan = outstanding loans (section 3); due = contribution − loan (may go negative) |
| `DEPENDANT FUND` | contribution = due = rank amount; no 10%, no loan deduction |
| anything else | all zero |

Rank amount (`C/Repositories/ClaimTypeRepository.cs:68-119`, NAVIP `123-176`): the **first** `npf_Contributions` row for the fund (review dates ignored), column `amountNN` where NN = the member's rank id, **ranks 1 to 20 only** (21 and 22 give zero). No row for the fund throws.

Table columns: Contribution Amount, Loan Amount, Amount Due, "Add Beneficiary". Form: Contribution, "10% Of Amount" (never shown: `v-if="postBody.Amount"` is never set, line 69), Outstanding Amount, Amount Due, Beneficiary, Bank Name (`py_Banks`), Account Number (cut to 10 characters, line 209).

Save: `axios.post('api/ClaimRegister/CreateClaim')` (line 240). The URL is **relative**: from `/ClaimType/Index` it resolves to `/ClaimType/api/...`, which no route serves, and the layout sets no base href (**inferred, not run**).

API `CreateClaim` (`Api/Claim/ClaimRegisterController.cs:36-105`):
- Looks up the claim by service number + fund type.
- Pending claim exists: overwrites `TotalContribution`, `AmountDue`, `interest` (= the posted `amountPaid`, the 10% money), `loan` (= the posted `amountReceived`), `Beneficiary`, `appdate`, `statusdate` (lines 45-60).
- None: inserts the same with `status` Pending (lines 64-80), then returns a PDF from `ClaimType/ReportPage2.cshtml`. That view expects `navipVM5` and is given `ClaimModel` (lines 82-84), so the answer is "Failed" although the claim was saved (**inferred, not run**).
- Any other status (including none): "Claim has been approveddo you want to do reversal?".
- **`bank` and `acctno` are typed on the form and thrown away** (not in lines 66-77), so `bank = 0` and the claim drops out of every report that inner-joins `py_Banks`.
- **Every amount comes from the browser**; the server does not recompute.

`MVC ClaimRegister/CreateClaim` (`W/Controllers/ClaimRegisterController.cs:44-117`) is the same but saves bank and account and sets `Remark` = "Dependant For Late <rank> <names> <service number>" (column is 60 characters, lines 65, 94). Its only caller, `ViewIndividualClaim.vue:185`, has no button that reaches it.

`PUT api/ClaimRegister/updateClaimRegister` (lines 244-265) changes only `appdate`. `GET LoadAllClaim` (235-240) returns every claim.

### 2.3 View one member's claim (`/ClaimRegister/PersonelClaim`)

Fund type + member -> `GET api/Claimtype/GetPersonelClaim/{PersonID}/{fund}` (`ClaimtypeController.cs:61-68`; `ClaimTypeRepository.cs:43-67`: first match, inner join to banks, so claims with bank 0 are invisible). Columns: SVC NO, Beneficiary, Bank, Account No, Amount (`TotalContribution`, not amount due), Date, Remark. No actions.

## 3. Rates and deductions: every place one is applied

| Rate | Where | Applied to | Stored or shown |
|---|---|---|---|
| 10% added | `C/Repositories/ClaimTypeRepository.cs:170-172` | NAVIP rank amount | contribution = 110%; the 10% goes to `interest` as money (`Api/Claim/ClaimRegisterController.cs:73`) |
| 10% | `W/Services/LedgerService.cs:96-102` | sum of the member's contribution balances | display row only, not in Total Due |
| 10 | `W/Controllers/ClaimRegisterController.cs:180` | nothing computed | stored in `interest` of a discharge claim |
| `interest` read as % | `C/Repositories/NavipRepository.cs:147` | NAVIP by-date claim schedule: `AmountDue + AmountDue * interest / 100` | printout |
| 12% added | `C/Repositories/NavipRepository.cs:124-130` | sum of a member's NAVIP `surval` | NAVIP batch and date schedules |
| loan type % | `C/Repositories/ClaimTypeRepository.cs:207` | whole loan amount | part of the outstanding loan deduction |

**One column, three meanings:** `interest` holds 10% in naira (2.2), the number 10 (2.1) or nothing (upload, 0); the by-date schedule treats it as a percentage (`NavipRepository.cs:147`). For a claim saved through 2.2 with NAVIP this would multiply the amount due by (1 + 10%-in-naira / 100). `npf_calculate_navip` and `npf_update_claim` may apply further rates: **UNCONFIRMED**.

### Outstanding loans deducted (`ClaimTypeRepository.cs:192-218`)

1. Loans where `PersonID == member && Status == "9" || Status == "10"` (line 200). Because `&&` binds first, **every member's status-10 loans are deducted from this claim**. No fund filter. The meaning of 9 and 10 is data in `loanStatus`: unknown.
2. For each: interest = `int.Parse(type.Interest) * Amount / 100` (the **whole** interest, whatever has been paid); monthly = `Amount / Tenure`; left = `(Tenure - loancount) * monthly`; deduct interest + left. No rounding. A non-integer rate or tenure throws.

Status `9` is what a loan upload method with no caller wrote (`W/Services/ProcesUpload.cs:269`, with `loancount` = months already paid), so rows like it may be in the data. That method (`:267`) and the live upload (`:119`) store `Tenure` `-1` when the file's tenure differs from the loan type's; the formula then deducts (1 + months paid) × the loan amount. A tenure of 0 divides by zero.

Deducted only for `NAVIP` in `GetClaim`. Nothing in the C# marks the loans settled.

## 4. Claim types

No screen is specific to claim types: a type is a `pf_Funds` row (maintained with fund types, outside this file) plus an `npf_Contributions` row of amounts by rank (`W/Controllers/Api/ReferenceTable/NpfContributionController.cs:47-101`: one row per fund only; the update does not touch `reviewDate`/`reviewDate2`, and no input for them exists in `NPFContribution/CreateContributionComponent.vue`).

## 5. Upload

### 5.1 `/ClaimType/Index2` (`W/Controllers/ClaimTypeController.cs:247-440`, `W/Services/ClaimProcessUpload.cs:28-155`)

`.xlsx`, sheet `Sheet1`, row 1 headers, data from row 2. Columns by position:

| Col | Field | Header checked (line 293) | Row handling |
|---|---|---|---|
| 1 | Rank | - | matched to `ranks.Description`; unknown -> `title` = **1** |
| 2 | Service number | - | matched to `person.SVC_NO` |
| 3 | Account name | `AccountName` | stored as `Beneficiary` |
| 4 | Bank | `Bank` | matched to `py_Banks.bankcode`; unknown -> `bank` 0 |
| 5 | Account number | `AccountNo` | text |
| 6 | Amount | - | `Convert.ToDecimal`; no sign or range check |
| 7 | Remark | `Remark` | text (column 60) |
| 8 | Batch number | - | stored |
| 9 | Type | - | matched to `pf_Funds.Description`; unknown throws |

**The sample offered on the page (`wwwroot/uploads/Claim_Application.xlsx`, linked at `W/Views/ClaimType/Index2.cshtml:26`) does not match**: its headers are `sn`, `Fundtype`, `Service No`, `BatchNo`. Reading header cell 5 of the sample, which is empty, would fail (`W/Controllers/ClaimTypeController.cs:285`) (**inferred, not run**).

Row rules (`ClaimProcessUpload.cs`):
- Unknown member and type exactly `Navip`: **creates a member** (rank, service number, last name = account name) (lines 59-75). Unknown member otherwise: claim saved with `PersonID` 0.
- Every row is saved: `TotalContribution` = `AmountDue` = the amount, `appdate` now, **no `status`** (lines 99-115). Nothing is deducted or added.
- No duplicate check and no batch check (both commented out, `ClaimTypeController.cs:364-369`, `ClaimProcessUpload.cs:47-48`): the same file twice doubles every claim.
- Each row is committed on its own (line 115); an error halfway leaves the earlier rows in and shows the exception text (`ClaimTypeController.cs:434-438`). The error list is always empty.

### 5.2 Effect of the missing status
A claim with no status is not in the single-approval drop-down (needs `"Pending"`, `ClaimRepository.cs:128`), not in the batch list (same, `ClaimTypeRepository.cs:180`), and `CreateClaim` treats it as already approved. By the C# alone **no path writes both a batch number and the status Pending**, so the batch approval list would always be empty. It works only if the database supplies a default or a trigger (the migrations declare none): check the script.

### 5.3 `/ClaimType/Index4` (`ClaimTypeController.cs:446-625`)
No view file. Columns: service number, account name, bank, account number, amount, remark, batch, then fund type (read into `status`/`type`). Refuses an existing batch number (line 557). It runs the row loop of 5.1 **and then** a second insert for the same rows (lines 564, 583), so each known member gets two claims (the second with a computed amount for the dependant fund, zero otherwise), then prints `ReportPage4.cshtml`. Treat as dead.

## 6. Approval, batch, reversal

### 6.1 Single (`/ClaimRegister/Index3`)
Drop-down `GET api/ClaimRegister/GetClaimNotApproved` (members with a Pending claim, `ClaimRepository.cs:124-134`) -> `GetClaimNotApprovedBySvc/{PersonID}` (every claim not `Approved`, `147-169`). Columns: Service No, Total Contribution, Additions (= `interest`), Deduction (= `loan`), Amount Due, "Update Approval". Then a "Bank" list = chart accounts of sub-type `4` (`ClaimApproval.vue:158-160`, `C/Repositories/ChartRepository.cs:231-243`).
`POST api/ClaimRegister/UpdateApproval` (`Api/Claim/ClaimRegisterController.cs:136-164`) -> `npf_update_claim(@globaluser, @claimtype, @fundtype, @bankcode, @persid, @error out)`: **UNCONFIRMED**. `@claimtype` is the claim's fund code, `@fundtype` the session fund id, `@bankcode` the chosen account. The claim is identified by member + type, not by claim id. The response is always code 200 with the `@error` text.

### 6.2 Batch (`/ClaimType/Index3`, `ClaimTypeController.cs:178-236`)
Choose a batch number and a bank account. Every claim of the batch, **whatever its status** (`ClaimTypeRepository.cs:184-187`), is passed one by one to `npf_update_claim` **without `@error`** (lines 205-209). If the procedure requires that parameter, every row fails. Failures are caught and dropped; only the success count is shown. No batch transaction.

### 6.3 Reversal (`/ClaimRegister/Index2`)
Fund type (ignored: the chosen row overwrites it), member with an `Approved` claim, the claim row, "Continue", "Update". `POST UpdateReversal` (`Api/Claim/ClaimRegisterController.cs:166-190`) -> `npf_update_claimReversal(@globaluser, @claimtype, @fundtype, @persid)`: **UNCONFIRMED**. No output parameter; always answers "Successfully Reverse". No reason, date, claim id or second person.

## 7. Claim printouts

All are Razor views made into PDF by wkhtmltopdf; **none has signature lines or totals**; "RESTRICTED" is spelt "RETRICTED".

### 7.1 One member (`/ClaimType/claimreport`)
Member + fund type or "All" -> `GET /ClaimType/finishClaimRequest/{svcno}/{fundcode}` (`ClaimTypeController.cs:64-80`).
- One type: `ClaimType/ReportPage.cshtml`: Service No, Contributed Amount, Outstanding Loan (hidden for `DEPENDANT FUND`), Amount Due, Beneficiary.
- "All": `ClaimType/ReportPage2.cshtml` with the wrong model type, so it fails (inferred).
`GET /ClaimRegister/finishClaimRequest/{personid}/{fundcode}` (`W/Controllers/ClaimRegisterController.cs:119-135`) does the same by person id; no button reaches it. `ClaimRegister/ReportPage2.cshtml` is referenced only in commented-out code (line 74).

### 7.2 Schedule by date (`/ClaimType/claimReportByDate`)
Fields: "Status" (actually the claim type), start, end, Excel tick, a "Personnel" tick bound to nothing. Filter is on `appdate`; claim status is not filtered.

| Choice | Data | Output |
|---|---|---|
| type code `10` | `NavipRepository.cs:131-154` (claims of fund 10; needs member, `title` rank and bank) | PDF `ReportPage2.cshtml`: Account Name (member), Designation (rank), Bank, Account Number, Amount (formula in section 3), Remark "Navip Refund For ..."; period. Titled **"SCHEDULE OF PAYMENT FOR DEPENDANT FUND BENEFICIARIES"**. Excel `Navip.xlsx`: every property |
| any other | `ClaimRepository.cs:73-122` | PDF `ReportPage3.cshtml`: Account Name (= `Beneficiary`), Designation (**always "Civilian"**), Bank, Account Number, Amount (= `TotalContribution`, **not** amount due), Remark; title carries the first row's batch number; fails when empty (line 11). Excel `Dependant.xlsx` |

## 8. NAVIP

### 8.1 Data
| Table | Holds | Written by |
|---|---|---|
| `npf_NavipContribution` (`C/Entities/npf_NavipContribution.cs`) | per member: `prmdate01`..`prmdate22` (date for each rank position), bank, account, beneficiary, `title` (rank id) | `api/Navip/createNavip` |
| `npf_navip` (`C/Entities/npf_navip.cs:8-31`) | calculation result: `Batch`, `svcno`, `rank`, `reviewdate1/2`, `surval` (money), `smonth`, `calcdate1`, `caldate2`, beneficiary, `bank`, `acctno` (**int**), `title` | only `npf_calculate_navip` (no C# writes it) |
| `npf_Contributions` rows of the NAVIP fund | amount per rank position and review dates: the **dated premiums** (inference; the report reads the year and the year before, `C/Repositories/NPFContributionRepository.cs:36-64`) | rates screen (section 4) |

### 8.2 Entry (`/Navips/Index`, `/Navips/Index2`)
Member search -> `GET api/Navip/getPersonByID/{PersonID}` (`NavipController.cs:27-72`): header table Service Number, Name, Employment Date, Current Rank; saved dates **1 to 17 only**, bank, account, beneficiary, title. Form: Rank/Rate/Title, Beneficiary, Bank Name, Account Number, then one date per rank labelled `OS, SM, AB, LS, PO, WO, MWO, NWO, S/LT, LT, LT/CDR, CDR, CAPT, CDRE, R/ADM, ADM, V/ADM` (`CalculateNavip.vue:352-368`). The labels are editable boxes that are never saved. Positions 18 to 22 cannot be entered.
- `CalculateNavip.vue` shows rows up to the member's rank id: ids 1 to 9 (ratings, hard-coded boundary) show rows 1..id; ids 9 and above show rows 9..id (lines 85-287).
- `CreateNavip.vue` shows all 17 and refuses an account number over 10 characters (lines 433-436). Only the client checks.
- The rates screen orders positions 15 to 17 as R/Adm, **V/Adm, Adm** (`NPFContribution/CreateContributionComponent.vue:123-136`); this form says R/ADM, **ADM, V/ADM**. One of them puts the date against the wrong amount unless the labels are wrong.
- Dates are sent as browser date-times; a time-zone shift of a day is possible (not tested).

### 8.3 Save and calculate (`NavipController.cs:73-139`)
`POST api/Navip/createNavip` saves the row and calls `npf_calculate_navip(@globaluser, @perid)` at once: **UNCONFIRMED**.
- An "update" sends no `Id`, and EF `Update` on a zero key **inserts another row** (lines 79-81; `C/Repositories/Repository.cs:110-121`) (**inferred, not run**). The screen then reloads the first row found (`W/Services/NavipService.cs:19-22`), so the old dates appear to remain.
- Neither `AddNavip` nor `updateNavip` is awaited (lines 81, 105) before the procedure is called.
- `svcno` is not sent, so the saved row is linked by `PersonID` only.
- No approval, no reversal, no NAVIP payment step in the C#. Whether the procedure posts to the ledger is **UNCONFIRMED**.

### 8.4 NAVIP schedules
| Page | Filter | Printout |
|---|---|---|
| NavipReport (`NavipsController.cs:42-54`) | distinct `npf_navip.Batch` | `NavipReportList.cshtml`: Rank, Account Name, Service Number, Bank, Account Number, Amount, Remark "Navip Refund For <rank> <name> <number>". The batch number in the title is always blank (never copied, `NavipRepository.cs:55-72`) |
| NavipReportByDate (`55-95`) | `npf_navip.datecreated` in range | `NavipReportListByDate.cshtml`, same columns; Excel `Navip.xlsx` with rank, name, number, bank, account, total, 12%, grand total, remark. The date order is checked only for the PDF |

Amount = `sum of surval + 12%` (`NavipRepository.cs:72-73,118-130`). The sum is over **all the member's rows in every batch**, not the batch printed (`118-123`), and `gettotalval` loads the whole table for each member. No rounding, total or signature. These figures are a different calculation from the "NAVIP" claim schedule of 7.2.

## 9. Faults not to copy

| Fault | Evidence |
|---|---|
| No authorisation on any claim or NAVIP API | the three API files; `W/Startup.cs:146-152` |
| Claim created by a GET, without member id or type | `W/Controllers/ClaimRegisterController.cs:137-182` |
| Other members' status-10 loans deducted | `C/Repositories/ClaimTypeRepository.cs:200` |
| `interest` holds money, a percentage or nothing, read as a percentage | section 3 |
| Amounts trusted from the browser | `Api/Claim/ClaimRegisterController.cs:48-77` |
| Bank and account discarded | `Api/Claim/ClaimRegisterController.cs:66-77` |
| Uploaded claims have no status; sample file does not match | 5.1, 5.2 |
| Upload: partial loads, no duplicate check, creates members | `ClaimProcessUpload.cs:59-115` |
| Batch approval ignores status, swallows errors, not atomic | `ClaimTypeController.cs:197-228` |
| Errors swallowed as "Failed" | `Api/Claim/ClaimRegisterController.cs:100-103,261-264,275-277`; `NavipController.cs:135-138` |
| Reversal always reports success | `Api/Claim/ClaimRegisterController.cs:183-186` |
| Hard-coded fund codes, rank boundaries, rates, default rank 1, "Civilian" | sections 1, 3, 5, 7, 8 |
| Wrong view model for two printouts | `Api/Claim/ClaimRegisterController.cs:82-84`; `ClaimTypeController.cs:70-72` |
| Repeat NAVIP saves add rows | 8.3 |
| Account number as `int` in `npf_navip` (10-digit numbers can overflow, leading zeros lost) | `C/Entities/npf_navip.cs:25` |
