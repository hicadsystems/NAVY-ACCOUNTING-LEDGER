# Stored procedures the old system calls

> **The definitions came on 31/12/2026.** What they really do is in `what-the-procedures-say.md`, which wins over every inference below.

The old system's money rules sit inside SQL Server procedures. **Their SQL is not in the repository**, so everything a procedure does is **UNCONFIRMED**. What is recorded here comes from the C# that calls it: the parameters, the callers, the result columns the C# reads, and what the name and callers suggest (marked **Inference**). No procedure is copied into the new system; when the database script arrives, its definitions are read to confirm the rules, which are then written again in the application and tested.

`W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`.

## How they were counted

A script read every `.cs` file of the old repository except the migrations and the Dapper wrapper (`Dapperr.cs`, `IDapper.cs`), removed comments, and collected the string literal (or the nearest string assigned to the variable) passed to `new SqlCommand`, `ExecuteSqlCommand`, `FromSql`, the Dapper wrapper's methods and the `Query`/`Execute` calls. A second pass listed every string literal starting `npf_`, `sp_`, `sr_`, `DropNPF`, `getpropose` or `deleteloan`; the two lists name the same procedures.

- **60 distinct procedure names, 79 call sites.**
- No inline SQL query is passed to any of these calls.
- One database view is read (`V_TRIALBALANCE`, last section). It is not counted among the 60.

## All 60 at a glance

'Writes money' is a reading of the name and the callers, not of the SQL.

| # | Procedure | Area file | Call sites | Writes money (inference) |
|--:|---|---|--:|---|
| 1 | `deleteloandisc` | loans.md | 1 | no |
| 2 | `DropNPFLedger` | accounts.md | 1 | yes |
| 3 | `getproposeclaim` | school.md | 1 | no |
| 4 | `npf_approve_loan` | loans.md | 2 | yes |
| 5 | `npf_Balance_Sheet` | accounts.md | 1 | no |
| 6 | `npf_Batch_approval_loan` | loans.md | 2 | yes |
| 7 | `npf_Batch_status_loan` | loans.md | 1 | unknown |
| 8 | `npf_Batch_update_loan` | loans.md | 1 | unknown |
| 9 | `npf_calculate_navip` | claims-navip.md | 2 | unknown |
| 10 | `npf_doc_reversal` | accounts.md | 1 | yes |
| 11 | `npf_generate_contr_loanrepay` | loans.md | 3 | no (work table) |
| 12 | `npf_generate_contribution` | contributions.md | 2 | no (work table) |
| 13 | `npf_generate_Discrepancy` | loans.md | 1 | no |
| 14 | `npf_generate_Discrepancy_contr` | contributions.md | 1 | no |
| 15 | `npf_generate_variance` | loans.md | 3 | no |
| 16 | `npf_generate_variance_contr` | contributions.md | 1 | no |
| 17 | `npf_main_trialbalance` | accounts.md | 1 | no |
| 18 | `npf_Monthend_Processing` | accounts.md | 1 | likely |
| 19 | `npf_remove_loan` | loans.md | 1 | unknown |
| 20 | `npf_trial_balance` | accounts.md | 1 | no |
| 21 | `npf_update_claim` | claims-navip.md | 2 | yes |
| 22 | `npf_update_claimReversal` | claims-navip.md | 1 | yes |
| 23 | `npf_update_contr2` | contributions.md | 1 | yes |
| 24 | `npf_Update_ledgerCR` | accounts.md | 2 | yes |
| 25 | `npf_Update_ledgerDB` | accounts.md | 3 | yes |
| 26 | `npf_update_loancontr` | loans.md | 1 | yes |
| 27 | `npf_update_loanReversal` | loans.md | 1 | yes |
| 28 | `npf_update_loanStatus` | loans.md | 1 | unknown |
| 29 | `npf_Yearend_Processing` | accounts.md | 1 | yes |
| 30 | `sp_GetDefaulter` | school.md | 1 | no |
| 31 | `sp_getPaymentproposalByregNum` | school.md | 2 | no |
| 32 | `sp_GetPaymentProposalByValue` | school.md | 1 | no |
| 33 | `sp_RemoveFromDiscrepancy` | school.md | 1 | no (work table) |
| 34 | `sp_UpdatePaymentProposal` | school.md | 1 | likely |
| 35 | `sr_AddToDefaulter` | school.md | 1 | unknown |
| 36 | `sr_FilterSchoolByStudent` | school.md | 1 | no |
| 37 | `sr_GetActiveStudentPaymentProposalRecord` | school.md | 1 | no |
| 38 | `sr_GetActiveStudentPaymentProposalRecordBySchool` | school.md | 1 | no |
| 39 | `sr_GetAllStudent` | school.md | 4 | no |
| 40 | `sr_GetAllStudentBySchool` | school.md | 2 | no |
| 41 | `sr_GetClaimRecord` | school.md | 1 | no |
| 42 | `sr_GetClaimRecordBySchool` | school.md | 1 | no |
| 43 | `sr_GetClaimReport` | school.md | 1 | no |
| 44 | `sr_GetClaimSummary` | school.md | 1 | no |
| 45 | `sr_GetClaimValue` | school.md | 1 | no |
| 46 | `sr_GetPaymentSummary` | school.md | 1 | no |
| 47 | `sr_GetSchoolByClass` | school.md | 1 | no |
| 48 | `sr_GetSchoolByName` | school.md | 1 | no |
| 49 | `sr_getSchoolCount` | school.md | 1 | no |
| 50 | `sr_GetSchoolFeeByName` | school.md | 1 | no |
| 51 | `sr_GetSession` | school.md | 1 | no |
| 52 | `sr_GetStudentCountUnderDescrepancy` | school.md | 1 | no |
| 53 | `sr_GetStudentDescrePancyReport` | school.md | 2 | no |
| 54 | `sr_GetStudentNominalRoll` | school.md | 1 | no |
| 55 | `sr_initiateclaim` | school.md | 1 | unknown |
| 56 | `sr_MigrateToNewSession` | school.md | 1 | unknown |
| 57 | `sr_MigrateToNewTerm` | school.md | 1 | unknown |
| 58 | `sr_UpdateClaimLedger` | school.md | 2 | likely |
| 59 | `sr_UpdateClaimRein` | school.md | 1 | likely |
| 60 | `sr_UpdatePaymentProposal` | school.md | 1 | no (work table) |

## Posting, documents and month end (accounts.md)

### npf_Update_ledgerDB

- **Parameters (all input, no type declared):** `@globaluser` (string), `@fundcode` (string), `@Doctype` (string), `@Debitcode` (string, account code), `@Debitamt` (decimal), `@Docdate` (string from documents, date-time from contributions), `@docRem` (string), `@Docno` (string), `@Refno` (string, a `char` at the two contribution calls), `@batchno` (string, documents only).
- **Callers:** `W/Controllers/Api/Transaction/FinancialDocController.cs:93-112` (`@Doctype` Receipt, Journal or Payment); `W/Controllers/ContrDiscController.cs:167-178`, `:220-231` (`@Doctype` "FUND", action `contrledgerupdate`, which no page links to).
- **Result columns read:** none.
- **Inference:** posts one debit line: a history row and the account's debit total.
- **What to look for:** tables written; which balance column moves; whether a missing `npf_Ledgers` or `npf_Charts` row is created; the key used (fund and account?); how `period` is set (from `@Docdate` or the fund's processing month); sign of `netamt`; how a text date is converted; duplicate document check; balance check; transaction handling; default for `@batchno` (contributions omit it); effect on `balpl`.

### npf_Update_ledgerCR

- **Parameters (all input, no type declared):** `@globaluser` (string), `@fundcode` (string), `@Doctype` (string), `@Creditcode` (string, account code), `@Creditamt` (decimal), `@Docdate` (string from documents, date-time from contributions), `@docRem` (string), `@Docno` (string), `@Refno` (string), `@batchno` (string, documents only).
- **Callers:** `W/Controllers/Api/Transaction/FinancialDocController.cs:69-87` (`@Doctype` Receipt, Journal or Payment; `@batchno` = document number; fund code from the request body); `W/Controllers/ContrDiscController.cs:194-205` (`@Doctype` "FUND", `@Refno` "0", same unlinked action, once per member row).
- **Result columns read:** none.
- **Inference:** posts one credit line: a history row and the account's credit total.
- **What to look for:** tables written; which balance column moves; whether a missing `npf_Ledgers` or `npf_Charts` row is created; the key used (fund and account?); how `period` is set (from `@Docdate` or the fund's processing month); sign of `netamt`; how a text date is converted; duplicate document check; balance check; transaction handling; default for `@batchno` (contributions omit it); effect on `balpl`.

### npf_doc_reversal

- **Parameters (Input):** `@globaluser` (string), `@docno` (string).
- **Callers:** `W/Controllers/Api/Transaction/FinancialDocController.cs:168-175` (from a GET request).
- **Result columns read:** none.
- **Inference:** posts opposite entries under the document number followed by `R` (the page hides numbers ending `R` and their originals, `W/wwwroot/Vue/components/CaptureFinancialDocument/ViewFinancialDocumentReversal.vue:79-87`).
- **What to look for:** whether it posts new rows or deletes or edits old ones; whether it refuses a second reversal; which document types it accepts; how it picks the fund when two funds share a number; period and date of the reversal; ledger totals adjusted.

### DropNPFLedger

- **Parameters:** none.
- **Callers:** `W/Controllers/TrialBalanceUploadController.cs:87-92`, before the opening balance file rows are read.
- **Result columns read:** none.
- **Inference:** empties the ledger table.
- **What to look for:** whether it deletes all of `npf_Ledgers` for every fund; whether it also touches `npf_Histories`; whether it keeps a copy.

### npf_Monthend_Processing

- **Parameters (Input):** `@globaluser` (string), `@fundcode` (string, from the session).
- **Callers:** `W/Controllers/MonthEndProcessingController.cs:36-43`. Reached from two pages: `Views/MonthEndProcessing/monthend.cshtml:26` and `Views/Rank/CreateRank.cshtml:26`.
- **Result columns read:** none.
- **Inference:** moves the fund to the next processing month and posts documents whose number starts `Mend` (see `C/Repositories/AuditRailRepository.cs:24`).
- **What to look for:** which `npffundType` fields change and whether `pf_Funds` does; month 12 handling; anything posted (interest, income, contributions, loan charges); what `Mend` documents contain; checks before running; protection against running twice.

### npf_Yearend_Processing

- **Parameters (Input):** `@globaluser`, `@fundcode`.
- **Callers:** `W/Controllers/MonthEndProcessingController.cs:65-72`.
- **Result columns read:** none.
- **Inference:** moves the fund to the next year and carries balances forward.
- **What to look for:** how income and expense accounts are closed and to which account (fund `profitacct`?); how `opbalance`, `adbbalance`, `crbalance`, `balpl` are reset; whether it writes opening documents `Open...` and in what number format; history archiving; reversibility.

## Trial balance and balance sheet (accounts.md)

### npf_trial_balance

- **Parameters:** `@fundtype` (NVarChar, Input, the fund code), `@report_type` (NVarChar, Input, fixed `1`).
- **Callers:** `C/Repositories/TrialBalanceReportView.cs:42-62` (command time-out 1200 s); used by `W/Controllers/BalsheetReportController.cs:79`, `:106`.
- **Result columns read:** `maincode`, `maindesc`, `acctcode`, `codedesc`, `opbalance`, `openDB`, `openCR`, `dbbalance`, `crbalance`, `amount` (`:74-83`).
- **Inference:** trial balance by account for the current position. The printout takes debit or credit from the sign of `amount`.
- **What to look for:** formula of `amount`, `openDB`, `openCR`; tables or view read; whether zero balances and member accounts are included or summed into the control account; meaning of `@report_type`.

### npf_main_trialbalance

- **Parameters:** `@fundtype` (NVarChar, Input), `@report_type` (NVarChar, Input, `1`).
- **Callers:** `C/Repositories/TrialBalanceReportView.cs:108-128`; used by `W/Controllers/BalsheetReportController.cs:132-183`.
- **Result columns read:** the same ten (`:140-149`).
- **Inference:** trial balance by main account. The printout shows `dbbalance` and `crbalance` as the two columns.
- **What to look for:** how lines are summed; whether debit and credit are netted; difference from `npf_trial_balance`.

### npf_Balance_Sheet

- **Parameters:** `@fundtype` (NVarChar, Input), `@report_type` (NVarChar, Input, `1`).
- **Callers:** `C/Repositories/TrialBalanceReportView.cs:174-194`; used by `W/Controllers/BalsheetReportController.cs:423`, `:444`.
- **Result columns read:** the same ten (`:206-215`). The printout groups on `acctcode` / `codedesc` and lists `maincode` / `maindesc` under each.
- **Inference:** `acctcode` / `codedesc` here stand for a balance sheet line.
- **What to look for:** what each column holds; how the surplus or deficit is brought in; sign rules; which classes are included.

## Contributions (contributions.md)

### npf_generate_contribution

- **Parameters:** `@globaluser` (in, string: signed-in user name), `@fundcode` (in, string: session fund code).
- **Callers:** `W/Controllers/ContrDiscController.cs:104` (GET `contributiongen`, open and execute not awaited, `:111-112`),
  `:127` (POST `GenContributionPost`, no page posts to it). Timeout 1200 s.
- Result columns read: none. The page then lists `npf_contrdisc` for the fund.
- **Inference:** clears and rebuilds the fund's `npf_contrdisc` rows: one per member due to contribute, with `amountpay` by
  rank, `trusteeact`, `period`, `groupcode`.
- **What to look for:** which members it picks (leavers, members without accounts); whether it reads `npf_Contributions` and how rank
  maps to `amountNN`; which period (`npffundType.processingYear/Month`?); what it does with existing rows (`extamt`, `prvamt`);
  whether it creates chart accounts; what `groupcode` is.

### npf_generate_Discrepancy_contr

- **Parameters:** `@globaluser`, `@fundcode` (as above).
- **Callers:** `W/Controllers/ContrDiscController.cs:83` (GET `Discrepancy`). Timeout 1200 s.
- Result columns read: none. The page reads `amountpay`, `extamt`, `amtdiscr`.
- **Inference:** sets `amtdiscr` from `extamt` and `amountpay`.
- **What to look for:** the sign of the difference; rows with no uploaded amount; rows only in the upload; any write to the ledger.

### npf_generate_variance_contr

- **Parameters:** `@globaluser`, `@fundcode`.
- **Callers:** `W/Controllers/ContrDiscController.cs:51` (GET `variance`). Timeout 1200 s.
- Result columns read: none. The page reads `amountpay`, `prvamt`, `amtvar`.
- **Inference:** fills `prvamt` from the previous month and sets `amtvar`.
- **What to look for:** where "previous" comes from (history, ledger, a kept copy); sign of `amtvar`; new and dropped members.

### npf_update_contr2

- **Parameters:** `@globaluser`, `@fundcode` (session fund), `@funds` (string: `fundacct` of each row of `pf_Funds` in turn).
- **Callers:** `W/Controllers/ContrDiscController.cs:260` (POST `contrledgerupdate2`, the live "Update" button), once per fund row.
  Timeout 1200 s.
- Result columns read: none.
- **Inference:** posts the run to the ledger for one contribution control account.
- **What to look for (the key money rule):** debit and credit accounts; whether it posts `amountpay` or `extamt`; how `@funds` filters
  rows (and what happens for funds that have no rows); document type, number, date and period; balancing; transaction; guard
  against a second run; whether it clears or marks `npf_contrdisc`; whether it updates the month.

## Loan approval, status and reversal (loans.md)

### npf_approve_loan

- **Parameters (input):** `@globaluser`; from the loan screen also `@fundcode`, `@applno` (`LoanAppNo`), `@chqno`, `@bankcode` (account code), all strings.
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:335-347` (`ApproveLoanRegister`); `W/Controllers/Api/Transaction/FinancialDocController.cs:41-47` (passes **only** `@globaluser`; no caller of that endpoint found).
- **Result columns read:** none.
- **Inference:** pays one approved loan from a bank account and moves its status on.
- **What to look for:** accounts debited and credited, treatment of interest and of `trusteeacct`, `incomeacct`, `interestacct`; the new status; updates to `ApproveDate`, `EffectiveDate`, `BankID`, `ChequeNo`, `loancount`, `loanAccount`; creation of the member's chart and ledger rows and the account number it builds; document date and period (the screen's approval date is not passed); guard against running twice; whether `@applno` is unique (upload numbers are batch + service number); defaults for the omitted parameters.

### npf_Batch_approval_loan

- **Parameters:** `@globaluser`; `@fundcode`; `@chqno`; `@batchno`; `@bankcode` (all strings).
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:103-115` (`ApproveLoanInBatch`: `@chqno` = batch number, timeout 1200); `:362-374` (`BatchApproveLoanRegister`: `@batchno` = application number; no screen calls it).
- **Result columns read:** none.
- **Inference:** pays every loan of a batch.
- **What to look for:** which statuses in the batch are paid (the screen totals all of them); whether ineligible loans (status 2) are excluded; posting lines and totals; funds check; transaction handling; repeat guard.

### npf_Batch_update_loan

- **Parameters:** `@globaluser`; `@fundcode`; `@batchno`; `@status` string; `@message` char(500) **output** (never read).
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:389-401` (`updateLoanRegisterbybatch`; the screen calls it twice per click).
- **Inference:** sets the status of a whole batch.
- **What to look for:** side effects for particular statuses (posting, dates, `StatusAndStatusDate`); allowed transitions; what `@message` reports.

### npf_update_loanStatus

- **Parameters:** `@globaluser`; `@batchno`; `@persid` int; `@status` string (the status **description**, from `npf_loanstatus`). No fund code.
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:462-472` (`UpdateLoanStatus`).
- **Inference:** records a status for one member's loan in a batch.
- **What to look for:** whether it writes `Status`, `LoanStatus` or both; any posting (for example write-off or pay-off statuses); the list of descriptions it tests for.

### npf_Batch_status_loan

- **Parameters:** `@globaluser`; `@fundcode`; `@status` (value of the form's `VoucherNo` field); `@batch`.
- **Callers:** `W/Controllers/LoanRegisterController.cs:621-633` (`updatestatus`; no view calls it).
- **Inference:** older batch status change.
- **What to look for:** whether anything else in the database calls it; otherwise treat as dead.

### npf_remove_loan

- **Parameters:** `@id` int (register row). No user, no fund.
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:129-136` (`RemoveLoan`).
- **Inference:** deletes a loan.
- **What to look for:** hard or soft delete; status guard; what happens to postings, ledger balances and `pf_loandisc` rows of an already paid loan.

### npf_update_loanReversal

- **Parameters:** `@globaluser`; `@fundtype` (session fund type code, note the different name); `@batchno`; `@loantype` = first 4 characters of the loan account; `@persid` int; `@periodH` = document number chosen; `@docdate` date; `@error` char(500) **output** (shown to the user as the reply).
- **Callers:** `W/Controllers/Api/Transaction/LoanRegisterController.cs:431-447` (`UpdateLoanReversal`).
- **Inference:** reverses one repayment receipt of one member.
- **What to look for:** how it finds the history row (document number only, or with account and batch); opposite entry or edit/delete; `loancount` adjustment; remarks written (C# expects the text `LOAN REVERSAL`); refno format (the summary report compares its first 3 characters with the batch); repeat guard.

## Loan repayments (loans.md)

### npf_generate_contr_loanrepay

- **Parameters:** `@globaluser`; `@fundcode`; `@loantype` (int or string) **or** `@loanTypes` int.
- **Callers:** `W/Controllers/LoanDiscController.cs:69-78` (`@loanTypes`, GET); `:130-139` (`@loantype`, GET, no screen links to it); `:198-207` (`@loantype`, POST, button commented out).
- **Result columns read:** none directly; the page then reads `pf_loandisc` (`principal`, `interest`, `loanpay`, `prvloan`, `extpay`, `loanvar`, `loandiscr`, `loanact`, `loanappno`, `period`) joined to the chart name.
- **Inference:** builds the month's expected deduction per member for a loan type. The name suggests contributions too.
- **What to look for:** **the monthly instalment, principal/interest split and rounding**; which loans qualify (status, `loancount` < tenure); period stamped; whether rows are deleted and rebuilt; which parameter name exists.

### deleteloandisc

- **Parameters:** `@id` int; `@batchno` string.
- **Callers:** `W/Controllers/LoanDiscController.cs:168-176` (from a plain link).
- **Inference:** deletes one staged repayment row.
- **What to look for:** why the batch is passed (more than one row may go).

### npf_generate_variance

- **Parameters:** `@globaluser`; `@fundcode`; then `@loantype` int, or `@batchno2` string, or nothing.
- **Callers:** `W/Controllers/LoanDiscController.cs:224-234` (`@loantype`, GET); `:261-271` (`@batchno2`, no screen); `:560-568` (no filter, no screen).
- **Result columns read:** none; page reads `loanpay`, `prvloan`, `loanvar`.
- **Inference:** compares this month's expected deduction with last month's.
- **What to look for:** how `prvloan` and `loanvar` are filled; defaults of the filter parameters.

### npf_generate_Discrepancy

- **Parameters:** `@globaluser`; `@fundcode`; `@loantype` int.
- **Callers:** `W/Controllers/LoanDiscController.cs:483-492` (GET); a commented-out variant with `@batchno` at `:513-519`.
- **Result columns read:** none; page reads `loanpay`, `extpay`, `loandiscr`.
- **Inference:** expected deduction minus the figure received from outside (upload).
- **What to look for:** the sign of `loandiscr`; treatment of rows with `extpay` only.

### npf_update_loancontr

- **Parameters:** `@globaluser`; `@fundcode`. **No loan type or period**, although the page shows a loan type drop-down.
- **Callers:** `W/Controllers/LoanDiscController.cs:537-545` (`Loanledgerupdate`).
- **Result columns read:** none.
- **Inference:** posts the staged repayments to the ledger.
- **What to look for:** amount used (`loanpay` or `extpay`); debit and credit accounts including interest, income and trustee accounts; period and document numbering; `loancount` increment; status change on full repayment; whether staged rows are cleared and what stops a second run posting twice.

## Claims and NAVIP (claims-navip.md)

### npf_update_claim

- **Parameters:** `@globaluser` (in, signed-in user name), `@claimtype` (in, string: the claim's `FundTypeID`, a `pf_Funds.Code`), `@fundtype` (in, int: session `fundtypeid`, `npf_fundType.Id`), `@bankcode` (in, string: chosen account, `npf_Charts.acctcode` with sub-type 4), `@persid` (in, int: `person.PersonID`), `@error` (out, char 500). Types are inferred by ADO.NET from the values except `@error`.
- **Callers:** `W/Controllers/Api/Claim/ClaimRegisterController.cs:143-158` (single, with `@error`); `W/Controllers/ClaimTypeController.cs:201-215` (batch, **without** `@error`; `@bankcode` from `model.Beneficiary`). Timeout 1200 s.
- **Result columns read:** only `@error`, shown to the user as the answer.
- **Inference**: approves the member's pending claim of that type, sets `status` = `Approved` and posts the payment against the chosen bank account.
- **What to look for**: which accounts are debited and credited and how the codes are built; which amount is paid (`AmountDue`, `TotalContribution`, `interest`, `loan`); how outstanding loans are settled and loan status/`loancount` changed; where the 10% goes; which claim row is picked (member + type only, no claim id); any status test (batch sends every status); transaction and error handling; whether `@error` has a default; period and posting date; reference/voucher stored.

### npf_update_claimReversal

- **Parameters:** `@globaluser` (in), `@claimtype` (in, string fund code), `@fundtype` (in, int session fund id), `@persid` (in, int).
- **Caller:** `W/Controllers/Api/Claim/ClaimRegisterController.cs:173-184`. Timeout 1200 s.
- **Result columns read:** nothing; the answer is always "Successfully Reverse".
- **Inference**: undoes the approval.
- **What to look for**: whether ledger rows are deleted or opposed; the status left on the claim; restoring of loans; what happens with two approved claims of one type, or a second reversal; closed periods.

### npf_calculate_navip

- **Parameters:** `@globaluser` (in), `@perid` (in, int `person.PersonID`).
- **Callers:** `W/Controllers/Api/Transaction/NavipController.cs:86-95` and `:113-122`. Timeout 1200 s.
- **Result columns read:** nothing.
- **Inference**: from the member's promotion dates (`npf_NavipContribution`) and the NAVIP rank amounts (`npf_Contributions`, review dates) writes `npf_navip` rows (`surval`, `smonth`, `calcdate1`, `caldate2`, `Batch`). No C# writes `npf_navip`.
- **What to look for**: the whole formula (amount per rank period, month counting, rounding); how `reviewDate`/`reviewDate2` and ranks 15-17 are used; how `Batch`, `svcno` (not set by the entry screen), bank and `acctno` (int) are filled; whether it deletes and rebuilds the member's rows or appends (the report sums all rows); which `npf_NavipContribution` row it takes when there are several; any ledger posting or claim row (`Npf_ClaimRegisters` with type 10); whether 10% or 12% is applied inside.

## School (school.md)

Parameter types are those the C# values carry; all are inputs. Calls go through `W/Services/Dapperr.cs:27-50` (no transaction, 4000 s time-out) except `sr_initiateclaim` (ADO.NET).
Short names used below: `PRS` = `W/Services/PaymentRecordService.cs`, `CRS` = `W/Services/ClaimRecordService.cs`, `SRS` = `W/Services/StudentRecordService.cs`, `API/` = `W/Controllers/Api/StudentInsurance/`.
For every school procedure, first check in the script whether it writes an accounting table, and with which account codes and fund: **no school C# holds an account or fund code**.

### sr_getSchoolCount

- **Parameters:** none (an empty `DynamicParameters` is passed, `W/Services/SchoolRecordService.cs:44-45`).
- **Callers:** `W/Services/SchoolRecordService.cs:45`, from `W/Controllers/HomeController.cs:33` only.
- **Result columns read:** `Schoolname`, `SchoolCount` (`W/Views/Home/SchoolHome.cshtml:57-367`), mapped to `sr_SchoolRecord`.
- **Inference:** number of students per school for the school home page.
- **What to look for:** the table counted; whether former students are excluded; how schools are matched; whether a school with no students is returned (the page fails if one of its 17 fixed names is missing); whether it writes `sr_SchoolRecord.SchoolCount`.

### sr_GetSchoolByName

- **Parameters:** `@schoolName` string.
- **Callers:** `SchoolRecordService.cs:72`, from `API/SchoolRecordApiController.cs:60`.
- **Result columns read:** `sr_SchoolRecord`.
- **Inference:** schools matching a name.
- **What to look for:** exact or partial match.

### sr_GetSchoolByClass

- **Parameters:** `@classid` int.
- **Callers:** `SchoolRecordService.cs:81`, from `API/SchoolRecordApiController.cs:54`.
- **Result columns read:** `id`, `schoolname`.
- **Inference:** schools whose `SchoolType` matches the class's `SchoolType`.
- **What to look for:** the matching rule between class and school.

### sr_GetSchoolFeeByName

- **Parameters:** `@SchoolFeeName` string.
- **Callers:** `W/Services/SchoolFeeService.cs:60`, from `API/SchoolFeeApiController.cs:47` (no screen calls the route).
- **Result columns read:** `sr_SchoolFeeTB`.
- **Inference:** fee lookup.
- **What to look for:** whether it is used by other procedures.

### sr_GetAllStudent

- **Parameters:** none.
- **Callers:** `SRS:59, 67, 75, 111`, from `API/StudenRecordApiController.cs:44, 55, 75, 65`.
- **Result columns read:** `id`, `Reg_Number`, `Surname`, `FirstName`, `MiddleName`, `Email`, `Age`, `Sex`, `ParentalStatus`, `SchoolCode`, `PhoneNumber`, `ClassName`, `ParentName`, `GuardianName`, `ClassCategory`, `ExitReason`, `ExitDate`, `SchoolId`, `Status`.
- **Inference:** every student with school, class, parent and guardian names.
- **What to look for:** joins (inner joins would hide students with no parent or guardian, such as uploaded ones), what `SchoolCode` returns (name or type), whether `Status` is upper-cased.

### sr_GetAllStudentBySchool

- **Parameters:** `@schoolId` int.
- **Callers:** `W/Controllers/SRStudentRecordController.cs:339`; `SRS:159` (no caller of that method found).
- **Result columns read:** `Reg_Number`, `Surname`, `FirstName`, `MiddleName`, `Schoolname`, `ClassName`, `Sex`, `ParentName`, `PhoneNumber`.
- **Inference:** student list of one school.
- **What to look for:** status filter.

### sr_GetStudentNominalRoll

- **Parameters:** none (C# filters and sorts, `SRS:120-152`).
- **Callers:** `SRS:124`, from `API/StudenRecordApiController.cs:204, 225`; `W/Controllers/SRSchoolReportController.cs:59, 80`.
- **Result columns read:** all of `StudentRecordVM` (`C/Models/StudentRecordVM.cs:10-35`), notably `SchoolId`, `ClassId`, `ParentalStatus`, `Status`, `Term`, `Session`, `Schoolname`, `ParentName`.
- **Inference:** nominal roll with the current session and term.
- **What to look for:** source of `Term` and `Session`, whether history rows are included.

### sr_GetClaimValue

- **Parameters:** `@studentid` int.
- **Callers:** `CRS:74`, from `API/ClaimRecordApiController.cs:48`.
- **Result columns read:** `ClaimAmount` (decimal).
- **Inference:** the claim sum a student is entitled to.
- **What to look for:** the amounts and what they depend on; compare with 200,000 / 400,000 in `W/Services/ClaimRecordUpload.cs:49-52`.

### sr_initiateclaim

- **Parameters:** `@globaluser` string, `@regno` string, `@amount` decimal.
- **Callers:** `API/ClaimRecordApiController.cs:137-145`.
- **Result columns read:** none.
- **Inference:** creates `sr_ClaimRecord`, sets the student on claim.
- **What to look for:** period and term source, `Status` change, `ClaimAmount`/`ClaimDate`, any posting.

### getproposeclaim

- **Parameters:** none.
- **Callers:** `CRS:82`, from `API/ClaimRecordApiController.cs:69`.
- **Result columns read:** `Reg_Number`, `Surname`, `ParentName`, `Sex`, `Age`, `Schoolname`, `SchoolType`, `ClassName`, `ClaimAmount`, `FeeAmount` (class `ClaimPaymentReport` also has `Period`).
- **Inference:** students on claim with this term's fee due.
- **What to look for:** how `FeeAmount` is chosen from `sr_SchoolFeeTB` (session, term, category, parent status, day/boarding) or `sr_ClassRecord.Schoolfee`; what `ClaimAmount` is (original or remaining).

### sr_GetClaimRecord

- **Parameters:** none.
- **Callers:** `CRS:90`, from `W/Controllers/SRClaimRecordController.cs:347, 385`.
- **Result columns read:** as `getproposeclaim`.
- **Inference:** claim payment list for all schools.
- **What to look for:** difference from `getproposeclaim`.

### sr_GetClaimRecordBySchool

- **Parameters:** `@school` string (school name).
- **Callers:** `CRS:109`, from `SRClaimRecordController.cs:360, 402`; `API/ClaimRecordApiController.cs:77`.
- **Result columns read:** as `getproposeclaim`.
- **Inference:** the same for one school.
- **What to look for:** as above.

### sr_GetClaimReport

- **Parameters:** none.
- **Callers:** `CRS:98`, from `API/ClaimRecordApiController.cs:164` (no screen calls the route).
- **Result columns read:** `Reg_Number` (class `ClaimReport`: names, `Sex`, `Age`, `ParentName`, `Schoolname`, `SchoolType`, `ClassName`, `ClaimAmount`, `FeeAmount`, `Transdate`, `Period`).
- **Inference:** claim history.
- **What to look for:** whether other procedures use it.

### sr_GetClaimSummary

- **Parameters:** `@id` int (student id).
- **Callers:** `CRS:65`, from `API/ClaimRecordApiController.cs:172`; `SRClaimRecordController.cs:48`; `SRSchoolReportController.cs:110`.
- **Result columns read:** `studentid`, `Reg_Number`, `StudentName`, `SchoolName`, `ClassName`, `VoucherNo`, `ClaimAmount`, `AmountToDate`, `session`, `Term`, `TransDate`.
- **Inference:** each deduction from one student's claim with the running total.
- **What to look for:** which table holds the term-by-term rows (`sr_ClaimRecord` or another), meaning of `AmountToDate`.

### sr_UpdateClaimLedger

- **Parameters:** two call shapes. (a) `@schoolname` string (`NULL` text for all), `@globaluser` string, `@refno` string (voucher number). (b) none.
- **Callers:** (a) `CRS:126`, from `API/ClaimRecordApiController.cs:92`; (b) `CRS:116` (reads one int), from `:84`, no screen.
- **Result columns read:** (b) a single int.
- **Inference:** deducts the term's school fees from claims of a school under a voucher.
- **What to look for:** **the accounts debited and credited**, how the codes are built, fund, what `'NULL'` does, guard against running a term twice, what happens when a claim is used up, `AmountToDate`.

### sr_UpdateClaimRein

- **Parameters:** `@reg_num` string, `@school` string, `@classs` string (three s), `@amount` decimal, `@refno` string (the upload's Remark), `@globaluser` string.
- **Callers:** `CRS:140`, from `W/Services/ClaimRecordUpload.cs:96`.
- **Result columns read:** none.
- **Inference:** records an amount taken from a student's claim from an uploaded list.
- **What to look for:** sign and meaning of the amount, tables written, postings, limit against the remaining claim.

### sr_GetActiveStudentPaymentProposalRecord

- **Parameters:** none.
- **Callers:** `PRS:84`, from `W/Controllers/SRPaymentRecordController.cs:44, 60`; `API/PaymentRecordApiController.cs:58`.
- **Result columns read:** `Req_Number`, `Surname`, `Schoolname`, `SchoolCity`, `SchoolType`, `Amount`, `Period`, `Term`.
- **Inference:** active students due to pay this term.
- **What to look for:** who is included (status, claim), source of `Amount` (C# overwrites it for PRIMARY and SECONDARY, `PRS:129-149`), whether it fills a work table.

### sr_GetActiveStudentPaymentProposalRecordBySchool

- **Parameters:** `@school` string (upper-cased name).
- **Callers:** `PRS:124`, from `SRPaymentRecordController.cs:156, 182`; `API/PaymentRecordApiController.cs:65`.
- **Result columns read:** as above.
- **Inference:** the same for one school.
- **What to look for:** as above.

### sr_UpdatePaymentProposal

- **Parameters:** `@Req_Number` string, `@amount` decimal, `@schoolname` string.
- **Callers:** `PRS:164`, from `SRPaymentRecordController.cs:386` (once per uploaded row).
- **Result columns read:** none.
- **Inference:** writes the paid amount to the proposal work table.
- **What to look for:** **the table name**, key, behaviour on repeats, unknown students, wrong school.

### sr_GetStudentDescrePancyReport

- **Parameters:** none.
- **Callers:** `PRS:56, 66`, from `API/PaymentRecordApiController.cs:74`; `SRPaymentRecordController.cs:259`.
- **Result columns read:** `Req_Number`, `Surname`, `Schoolname`, `SchoolCity`, `SchoolType`, `Amount` (the screen also binds `firstName`, `middleName`).
- **Inference:** proposal rows whose paid amount is missing or different.
- **What to look for:** the definition of a discrepancy and which amount `Amount` is.

### sr_GetStudentCountUnderDescrepancy

- **Parameters:** none.
- **Callers:** `PRS:237`, from `SRPaymentRecordController.cs:225, 233`; `API/PaymentRecordApiController.cs:186`.
- **Result columns read:** one int.
- **Inference:** number of open discrepancies.
- **What to look for:** same rule as the report.

### sp_GetPaymentProposalByValue

- **Parameters:** `@proposalValue` string.
- **Callers:** `PRS:181`, from `API/PaymentRecordApiController.cs:31`.
- **Result columns read:** `Surname`, `Req_Number`.
- **Inference:** search of the discrepancy list.
- **What to look for:** which table is searched.

### sp_getPaymentproposalByregNum

- **Parameters:** `@RegNum` string.
- **Callers:** `PRS:96` (from `API/PaymentRecordApiController.cs:50`); `PRS:205` (from `:154`).
- **Result columns read:** `Req_Number`, `Surname`, `FirstName`, `MiddleName`, `Schoolname`, `SchoolCity`, `SchoolType`, `Amount`, `Period`, `Term`. One row only.
- **Inference:** one student's work-table row.
- **What to look for:** which row when there are several terms.

### sp_RemoveFromDiscrepancy

- **Parameters:** `@Req_Number` string.
- **Callers:** `PRS:191`, from `API/PaymentRecordApiController.cs:155`.
- **Result columns read:** none.
- **Inference:** deletes or flags the work-table row.
- **What to look for:** delete or flag, all terms or one.

### sp_UpdatePaymentProposal

- **Parameters:** `@username` string.
- **Callers:** `SRPaymentRecordController.cs:238` (inline, not in a service).
- **Result columns read:** none.
- **Inference:** moves the uploaded payments into `sr_PaymentRecord` and clears the work table.
- **What to look for:** **any posting**, accounts, fund, how period and term are set, what happens to unpaid students, guard against running twice.

### sr_GetPaymentSummary

- **Parameters:** `@id` int (student id).
- **Callers:** `PRS:172`, from `API/PaymentRecordApiController.cs:164`; `SRSchoolReportController.cs:111`.
- **Result columns read:** `studentid`, `Reg_Number`, `StudentName`, `SchoolName`, `ClassName`, `Amount`, `session`, `Term`, `TransDate`.
- **Inference:** one student's payments.
- **What to look for:** tables joined (current and history class).

### sr_AddToDefaulter

- **Parameters:** `@Reg_Number` string, `@Surname` string, `@FirstName` string, `@MiddleName` string, `@Schoolname` string, `@period` string, `@term` string, `@Amount` decimal, `@createdby` string.
- **Callers:** `PRS:230`, from `API/PaymentRecordApiController.cs:154`.
- **Result columns read:** none.
- **Inference:** inserts into `sr_Defaulter`.
- **What to look for:** duplicate guard, `Remarks`, other effects on the student.

### sp_GetDefaulter

- **Parameters:** none.
- **Callers:** `PRS:246`, from `SRPaymentRecordController.cs:84, 108, 132, 146`; `API/PaymentRecordApiController.cs:39`.
- **Result columns read:** `Reg_Number`, `Surname`, `FirstName`, `MiddleName`, `SchoolName`, `Period`, `Term`, `Amount`.
- **Inference:** all defaulters.
- **What to look for:** whether settled ones are excluded and how.

### sr_FilterSchoolByStudent

- **Parameters:** none.
- **Callers:** `PRS:31`, from `SRPaymentRecordController.cs:198, 205`.
- **Result columns read:** `schoolName`, `schoolType`, `SchoolCount`, `ClaimCount`, `session`.
- **Inference:** strength and number on claim per school.
- **What to look for:** definition of "Strength" and of "Students On Insurance" (on claim, or paid up).

### sr_GetSession

- **Parameters:** none.
- **Callers:** `W/Services/SessionService.cs:36`, from `W/Controllers/SRSesssionController.cs:19, 24`; `W/Controllers/SRSchoolFeeController.cs:34, 41`.
- **Result columns read:** `Period`, `term` (class `sr_SchoolRecordControl`, first row).
- **Inference:** the current session and term.
- **What to look for:** format of both values; one row or many.

### sr_MigrateToNewSession

- **Parameters:** `@scCreatedBy` string.
- **Callers:** `SessionService.cs:23`, from `SRSesssionController.cs:32`.
- **Result columns read:** none.
- **Inference:** new academic session: snapshot to `sr_StudentRecordHist`, promote classes, reset the term.
- **What to look for:** every table written, promotion and leaver rules, fee carry-over, postings.

### sr_MigrateToNewTerm

- **Parameters:** none (no user recorded).
- **Callers:** `SessionService.cs:30`, from `SRSesssionController.cs:47`.
- **Result columns read:** none.
- **Inference:** next term; may create defaulters or a new proposal list.
- **What to look for:** term values and order, every table written, postings.

## Database view

### V_TRIALBALANCE

- Mapped at `W/Data/ApplicationDbContext.cs:474`, read at `C/Repositories/TrialBalanceReportView.cs:26-32`.
- **Columns:** `maincode`, `maindesc`, `acctcode`, `subdesc`, `opbalance`, `adbbalance`, `crbalance`, `amount`, `openDB`, `openCR` (`C/Models/V_TRIALBALANCE.cs:7-21`).
- Its only use is a call that is commented out (`W/Controllers/BalsheetReportController.cs:104`).
- **What to look for:** the view text, and whether any procedure reads it.

## When the script arrives

1. Ask for the definitions only: procedures, functions, triggers, views and table definitions. No data.
2. Read the money procedures first, in this order: the two ledger lines, month end and year end, the contribution run (`npf_update_contr2`), the repayment run and list (`npf_update_loancontr`, `npf_generate_contr_loanrepay`), loan approval, claims and NAVIP, then the school posting procedures.
3. Look for procedures, triggers or scheduled jobs that **no C# calls**: the 60 names are only what the application asks for.
4. Compare each procedure's parameter list with the callers above; a mismatch means the live database differs from this code.
5. Replace each **UNCONFIRMED** in the area files with the rule found, and record any rule the owner decides to change.
