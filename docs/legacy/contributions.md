# Legacy map: contributions

Read from the old source tree (read only). `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`. Stored procedure SQL is not
in the repository, so what a procedure does is **UNCONFIRMED**. Menus are held in the database.

## Controllers covered by this area

| Kind | Controller | File | Described in |
| --- | --- | --- | --- |
| MVC | NpfContribution | `W/Controllers/NpfContributionController.cs` | this file, section 2 |
| MVC | ContrDisc | `W/Controllers/ContrDiscController.cs` | this file, sections 3 and 4 |
| MVC | Person | `W/Controllers/PersonController.cs` | `members.md` |
| MVC | Beneficiary | `W/Controllers/BeneficiaryController.cs` | `members.md` |
| MVC | Rank | `W/Controllers/RankController.cs` | `members.md` |
| MVC | Relationship | `W/Controllers/RelationshipController.cs` | `members.md` |
| API | NpfContribution | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs` | this file, section 2 |
| API | PersonAPI | `W/Controllers/Api/ReferenceTable/PersonController.cs` | `members.md` |
| API | Beneficiary | `W/Controllers/Api/ReferenceTable/BeneficiaryController.cs` | `members.md` |
| API | Rank | `W/Controllers/Api/ReferenceTable/RankController.cs` | `members.md` |
| API | Bank | `W/Controllers/Api/ReferenceTable/BankController.cs` | `members.md` |
| API | StaticTables | `W/Controllers/Api/ReferenceTable/StaticTablesController.cs` | `static-tables.md` |

Access: both MVC controllers have only `[SessionTimeout]` (`W/Controllers/ContrDiscController.cs:23`), which checks that a session exists;
the API controller has nothing. **No role check, no second person, no antiforgery check** on any action here.

## 1. Tables

| Table | Entity | One row is | Columns |
| --- | --- | --- | --- |
| `npf_Contributions` | `C/Entities/npf_contribution.cs` | the monthly amounts for one fund | `fundtype` (fund code), `reviewDate`, `reviewDate2`, `amount01`..`amount22` (money, `W/Data/ApplicationDbContext.cs:182-228`), `Createdby`, `Datecreated` |
| `npf_contrdisc` | `C/Entities/npf_contrdisc.cs` | one member account in the current contribution run of a fund | `fundcode`, `contract` (member account code), `amountpay` (expected), `prvamt` (previous), `extamt` (exact amount received), `amtvar`, `amtdiscr` (all money, `W/Data/ApplicationDbContext.cs:429-447`), `period` (text), `trusteeact`, `incomeact`, `liabilityact`, `intract`, `groupcode`, `datecreated`, `createdby` |

`npf_contrdisc` is a **work table**: one set of rows per fund, shared by all users, with no run or batch key. The C# never
clears it.

## 2. Contribution amounts by rank ("Payperrank")

### 2.1 Page `NpfContribution/Index`

`W/Controllers/NpfContributionController.cs:25-28` → `W/Views/NpfContribution/Index.cshtml` (cards "Create Payperrank" `:22`, "Payperrank
List" `:43`) → `CreateContributionComponent.vue` and `ViewContributionComponent.vue` (in `W/wwwroot/Vue/components/NPFContribution/`)
→ `api/NpfContribution` → `npf_Contributions`.

- Fund list from `getAllFundType`, which reads `pf_Funds` (`W/Controllers/Api/ReferenceTable/NpfContributionController.cs:22-27`). The fund select
  is marked `readonly` when editing, which a browser ignores (`W/wwwroot/Vue/components/NPFContribution/CreateContributionComponent.vue:12`), so the fund of a row can
  be changed.
- Nineteen amounts, free text boxes, default 0. The labels, in order `amount01`..`amount19`: OS, SM, AB, LS, PO, WO, MWO, NWO,
  S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired. `amount20`..`amount22` have no box.
- Create (`W/Controllers/Api/ReferenceTable/NpfContributionController.cs:48-66`): refused if the fund already has a row (`:54-56`); no check on
  the amounts; the save is not awaited (`:58`).
- Update (`:69-107`): copies `fundtype` and all 22 amounts from the request (`:77-99`). The screen never sends 20-22, so
  **they are reset to 0 on every edit**. No duplicate check, no history, no effective date.
- The list shows FundType (code), the 19 amounts and Edit (`W/wwwroot/Vue/components/NPFContribution/ViewContributionComponent.vue:9-30`). There is no delete.
- After a successful create the script writes to `this.postbody` (wrong case) and fails (`W/wwwroot/Vue/components/NPFContribution/CreateContributionComponent.vue:267`).

### 2.2 Printout "Contribution Per Rank Report"

`NpfContribution/printNpFContribution?fundcode=` (`W/Controllers/NpfContributionController.cs:30-42`). Without a fund code it shows a fund
chooser (`W/Views/NpfContribution/printNpFContribution.cshtml:29-35`); with one it renders
`W/Views/NpfContribution/Contribution.cshtml` to PDF. No link to it in views or Vue.

- Headings: "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND" (`:10`), "Produced on" today (`:11`), "CONTRIBUTION PAYABLE
  AND.........................ACCRUING" (`:13`).
- Two columns: "RANK/RATE" against "MONTHLY CONTRIBUTOR <year>" (`:20-22`), one line each for OS to Adm (`:28` onwards).
  Contract and Retired are not printed. No totals, no signatures. The fund name is fetched but not shown.
- Data: `C/Repositories/NPFContributionRepository.cs:36-95`. **Hard-coded fund code "10"** (`:36`): only for it is the review
  year filled (`:63-64`, year and year minus one). No screen writes `reviewDate`, so for fund 10 a row without it is likely to
  fail (inference).

### 2.3 Who reads the amounts

- Claim calculation: `GetAmountPerDependent` and `GetAmountPerNavip` (`C/Repositories/ClaimTypeRepository.cs:68-121`,
  `:123-175`) take the first row of the fund and pick `amountNN` where **NN = the member's rank id** (1 to 20); a rank id above
  20 gives 0. NAVIP adds 10% (`:170`). Callers: `W/Controllers/Api/Claim/ClaimtypeController.cs:34,41`,
  `W/Services/ClaimProcessUpload.cs:216` (see the claims map).
- So the rank table's ids carry meaning. From the screen labels the ids 1..19 are expected to be OS..Retired in the order above
  (**inference**: the rank rows are not in the code).
- `npf_generate_contribution` probably reads them (inference, UNCONFIRMED).
- The same positional layout is used by loan limits per rank (`loanPerRank`, see `static-tables.md`).

## 3. The monthly contribution run (ContrDisc)

Intended order, **inferred** from page titles and procedure names: generate what is expected → load what was actually
received → list differences → compare with last month → post. No page links these steps in the code.

Every page lists `npf_contrdisc` rows of the signed-in fund through `ContrdiscService` → `C/Repositories/ContrRepo.cs:26-45`,
which **inner-joins `contract` to `npf_Charts.acctcode`**: a row whose account is not in the chart is invisible on every page
and printout (and in the dead posting action of 4.2).

| Step | Action (`ContrDiscController.cs`) | What runs | Columns shown |
| --- | --- | --- | --- |
| Generate | `contributiongen` GET `:99-120` | `npf_generate_contribution(@globaluser, @fundcode)` | Account, Name, Amount |
| Generate (POST) | `GenContributionPost` `:123-142` | same procedure | redirects to `Loanrepayment`, which this controller does not have |
| Load exact amounts | `loadContrDisc` `:307-314`, `ContrDiscUpload` `:315-430` | C#, see 3.2 | none |
| Discrepancy | `Discrepancy` GET `:79-98` | `npf_generate_Discrepancy_contr` | Account, Name, Amount, Exact Pay, Difference |
| Variance | `variance` GET `:46-69` | `npf_generate_variance_contr` | Account, Name, Amount, Previous Pay, Difference |
| Review and post | `Update` `:73-78`, then `contrledgerupdate2` `:247-276` | see section 4 | Account, Name, "Extact Pay" (sic) |

Faults in the steps:

- `variance`, `Discrepancy` and `contributiongen` **recalculate on a plain GET**: opening or reloading the page changes data.
  Each shows "Uploaded Successfully" whatever happened.
- `contributiongen` does not await the open or the execute (`:111-112`), then reads the table at once: the procedure may not
  run, or the list may be stale.
- `loadLoanDisc` (`:41-44`) has no view in this controller's folder.

### 3.1 Generate page extras (`W/Views/ContrDisc/contributiongen.cshtml`)

- "Add" opens a modal "Add User" holding the **loan** repayment component (`W/Views/ContrDisc/contributiongen.cshtml:109`), which posts to
  `api/Loandiscs/createLoandisc` and creates a loan line, not a contribution row
  (`W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs:15`, `:30-50`).
- Each row has a Delete link (`W/Views/ContrDisc/contributiongen.cshtml:81`) to `DeleteConfirmed` (`W/Controllers/ContrDiscController.cs:299-305`): a **GET that deletes** the row
  for good, with no confirmation, no fund check and no record; it then redirects to a missing action.
- The "Generate Repayment" button is commented out (`:29-38` of the same view). "Print" runs `printloandisc` (`:45-49`).

### 3.2 Upload of exact amounts (`ContrDisc/loadContrDisc`)

Page `W/Views/ContrDisc/loadContrDisc.cshtml`: card "Loan Application Upload" (wrong title, `:17`), "Fund Code" drop-down
(value = fund code, `:32-33`), "Download Sample" `uploads/loanDisc.xlsx` (`:23`), button "Loan Disc Upload" (`:40`).

Sample layout: sheet `Sheet1`, columns `SVC_NO`, `AMOUNT`. It is the loan repayment sample.

Checks (`W/Controllers/ContrDiscController.cs:315-430`):

1. No file: returns a view that does not exist (`:318-322`). Only `.xlsx` (`:326`), sheet `Sheet1` (`:346`).
2. Heading must be `svcno`, `amount`, ignoring case (`:362-364`). **The offered sample says `SVC_NO`, so it is rejected**
   ("File not in the Right format").
3. Values trimmed; the amount is read with `Decimal.Parse` (`:377`): text that is not a number stops the whole file.
4. A row with a blank in either column goes to an error list (`:380-388`), returned as `UserList-<timestamp>.xlsx`
   (`:412-427`) after the good rows have been saved.

Save (`W/Services/ProcessLoanDiscUpload.cs:191-228`), one row at a time, each committed separately, no transaction:

- The fund is the one **chosen in the drop-down**, not the signed-in one (`W/Controllers/ContrDiscController.cs:405`, service `:200`).
- Account = first 4 characters of the fund's `fundacct` + "-" + service number (`:201`).
- The member is looked up and the result **ignored** (`:199`): unknown numbers are accepted.
- If a row with that account exists (any period) only `extamt` is overwritten (`:203-208`); otherwise a row is added with
  `extamt`, `fundcode`, `contract`, `trusteeact`, `incomeact`, `intract` = interest account (`:212-222`), with no period,
  group, expected amount or `createdby`.
- A service number twice in one file: the last amount wins. Rows from an earlier month that are not in the new file keep their
  old exact amount (as far as the C# goes).
- No total is checked against anything. Nothing is posted.

## 4. Posting contributions to the ledger

### 4.1 The live button: `contrledgerupdate2` (UNCONFIRMED)

The "Update" button (`W/Views/ContrDisc/Update.cshtml:28-33`, no confirmation) → `W/Controllers/ContrDiscController.cs:247-276`. For **every**
row of `pf_Funds` it runs `npf_update_contr2(@globaluser, @fundcode = signed-in fund, @funds = that fund's fundacct)`, one
connection each, no transaction. **Which accounts are debited and credited is inside the procedure.** Nothing in the C# stops
a second run of the same month.

### 4.2 The dead action: `contrledgerupdate` (`W/Controllers/ContrDiscController.cs:144-245`)

No page posts to it, but it is reachable by a POST to its address. It shows how the accounts were once meant to move:

- **Credit** each member account `contract` with `amountpay` (the expected amount, not `extamt`) through `npf_Update_ledgerCR`
  (`:192-213`).
- **Debit** the NHQ trustee account `trusteeact` through `npf_Update_ledgerDB` (`:165-183`, `:218-236`).
- Document type "FUND", remark "Fund Contribution", document number = year + month (no leading zero) + first 4 characters of
  the first row's `groupcode` (`:151-155`), date = now.

It is broken: when the group changes it debits the **new** group's trustee account with the running total so far, never reset
(`:161-186`, `:214`), then debits the first row's trustee account with the grand total (`:218-231`). With more than one group
the debits exceed the credits and go to the wrong account. Rows are not ordered. No transaction.

## 5. Account codes and balances

| What | How it is built | Evidence |
| --- | --- | --- |
| Member contribution account | `fundacct[0..3]` + "-" + service number | `W/Services/ProcessLoanDiscUpload.cs:201` |
| Trustee (cash) account | `pf_Funds.trusteeacct` | `W/Services/ProcessLoanDiscUpload.cs:219` |
| Income, interest accounts | copied to the row from the fund | `:220-221` |
| Member's contribution balance | for each `pf_Funds` row: ledger row whose code = text of `fundacct` before "-" + "-" + number; balance = `opbalance + adbbalance - crbalance` | `W/Services/LedgerService.cs:67-105` |

The last is used by the discharge calculation for claims (`W/Services/LedgerService.cs:141-157`): it lists each fund's balance, a
"Total" and "10% on Contribution", and omits both lines when the total is zero. The sign convention of `adbbalance` and
`crbalance` is set by the ledger procedures and was not verified.

## 6. Pension fund rates

Page `ViewPFFundRate/Index` → `api/PFfundRate` → table `pf_FundRates` (`FundCode`, `Period`, `Interest`, `Rate`, all text).
No C# outside that page reads the table, so **nothing in the code links a rate to contributions**; a procedure may
(UNCONFIRMED). Full columns in `static-tables.md`.

## 7. Printouts

| Action | View | Heading | Columns | Totals, signatures |
| --- | --- | --- | --- | --- |
| `printloandisc` (`W/Controllers/ContrDiscController.cs:278-284`) | `W/Views/ContrDisc/LoanRepayReport.cshtml` | directorate name, "NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS" (loan wording), "Period:" of the first row | Account, Name, Amount | none |
| `printloandiscVariance` (`W/Controllers/ContrDiscController.cs:285-291`) | `LoanVarianceReport.cshtml` | with "Period:" | Account, Name, Amount, Previous Amount, Variance | none |
| `printloandiscdiscrepancy` (`W/Controllers/ContrDiscController.cs:292-298`) | `LoanDiscrepancyReport.cshtml` | with "Period:" | Account, Name, Amount, External Loan, Loan Discrepancy | none |

All print every row of the signed-in fund. With no rows the "Period:" line (`@Model.FirstOrDefault().period`,
`W/Views/ContrDisc/LoanRepayReport.cshtml:14`) is likely to fail (inference). Views and actions are named "loan" but serve contributions.

## 8. Pages nothing links to

In views, Vue and js nothing outside the ContrDisc views points to `ContrDisc/contributiongen`, `loadContrDisc`,
`Discrepancy`, `variance` or `Update`, nor to `NpfContribution/Index` or `printNpFContribution`. They may be on the database
menu.

## 9. Old faults not to copy

1. No authorisation or second person; API open to anyone (section "Controllers").
2. Posting is one click with no confirmation, no record of the run, no guard against posting twice (`W/Views/ContrDisc/Update.cshtml:28-33`,
   `W/Controllers/ContrDiscController.cs:247-276`).
3. The dead posting action is unbalanced, has no transaction and is still reachable (`:144-245`).
4. Data recalculated on GET; unawaited procedure call (`:46-120`); hard delete on GET (`:299-305`).
5. Shared work table with no period or run key; rows outside the chart hidden (`C/Repositories/ContrRepo.cs:28-29`).
6. Upload: sample rejected, members not checked, fund can differ from the signed-in one, row-by-row commits, no control total
   (section 3.2).
7. Amounts by rank tied to rank ids by position; 10% and fund code "10" hard-coded (`C/Repositories/ClaimTypeRepository.cs:170`,
   `C/Repositories/NPFContributionRepository.cs:36`).
8. Editing amounts overwrites history and zeroes three columns (`W/Controllers/Api/ReferenceTable/NpfContributionController.cs:77-99`).
9. Period built without a leading zero, so it has no fixed width and does not sort (`W/Controllers/ContrDiscController.cs:151`).
10. Success messages that do not depend on the result.
