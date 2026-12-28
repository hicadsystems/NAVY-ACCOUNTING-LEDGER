# WP3B: the old system's names and order in the design demo

Branch `design-old-names`, from `main`. Only `docs/design/` and this file change. No pull request.

The design is as it was: side menu, tab strips, lists, dialogs, colours and spacing. What changed is the naming
and the order, and Search Screens now finds every old page and job by its old name.

## The menu

Dashboard, Document Processing, Personnel, Contribution, Payroll, Loan Processing, Claim Processing, Navip,
Investment Register, School, Period Processing, Reports, Static Table, System Administration.

- **The old menu's own order is not known** (it is rows in the old database). Names, order, grouping and tabs
  are one list, `MENU` in `docs/design/demo-src.html`: change it there when the database comes.
- The side menu's group "Records" is now "Period and Reports".
- Period Processing is a module of its own: Open Balance, Month End Processing, Year End Processing. Addresses
  and privilege ids are unchanged (`#accounts/opening` and the rest).
- On a phone the More sheet shows the full old names (Home for Dashboard). The bottom bar and the header keep
  short titles ("Documents", "Chart", "Repayment"); the page's own heading under the header has the full name.

## Every old page except School

"Search" below means Search Screens opens it by that name. Addresses are unchanged.

| Old page | Where the job is now | Name there | What differs, and why |
|---|---|---|---|
| `/CaptureFinancial/Reciept` | Document Processing, Document Enquiry | Document Enquiry | The receipt number is typed in the list's search box; the lines are in the document's dialog |
| `/CaptureFinancial/DocReversal` | A posted document's dialog | Document Reversal | Makes an opposite journal that a second person approves |
| `/CaptureFinancial/DocReversal2` | Same; payroll months are corrected in Payroll | Document Reversal | No reversal by batch number: the document is picked from the Posted tab |
| `/CaptureFinancial/captureDoc` | Receipt, Payment, Journal buttons | Document Capture (all three) | The old "Payment Capture" heading is the same dialog; search finds it by either name |
| `/Person/ViewPerson` | Personnel, first tab | Active Personnel | Read from payroll: no Edit |
| `/Person/InActivePerson` | Personnel, second tab | In-Active Personnel | Read from payroll: no Edit |
| `/Person/CreatePerson` | Not carried | - | Payroll holds the record; the old fields show on it in the old order |
| `/Person/PersonUpload` | Not carried | - | Refresh From Payroll replaces it |
| `/Person/UploadChangeSvc` | Not carried | - | Payroll changes numbers; former numbers show on the record |
| `/Beneficiary/Create` | A person's record | Beneficiaries | Search "Beneficiary" opens the Personnel list, to pick the person first |
| `/Relationship/CreateRelationship` | Static Table, Relationship | Relationship, Create Relationship | - |
| `/ContrDisc/contributiongen` | Contribution, first tab | Contribution Generated | Its old fields were the loan page's (Loan Type, Principal, Interest); columns here are expected, received and difference |
| `/ContrDisc/loadContrDisc` | Contribution Generated | Contribution Upload | Loads nothing yet: waiting for an answer on whether a file is still used |
| `/ContrDisc/Update` | Payroll, Months | search "Contribution Update" | Approving the payroll month posts the contributions |
| `/ContrDisc/variance`, `/ContrDisc/Discrepancy` | Contribution, Discrepancy | Discrepancy | These pages did not open in the old copy |
| `/NpfContribution/Index` | Contribution, third tab | Pay Per-Rank, Create Pay Per-Rank | One row a rank rather than one column a rank; no "Contract" or "Retired" row |
| `/ViewPFFundRate/Index` | Not carried | - | Fund rates: the owner's decision |
| `/LoanRegister/loanApplication` | Loan Processing, Loan Register | Loan Application | Status and No Of Month Paid are worked out; Effective Date is added. No Update or Delete |
| `/LoanRegister/loanUpload` | Loan Register | Loan Application Upload | - |
| `/LoanRegister/Index` | Loan Register, first tab | Approve Loan | - |
| `/LoanRegister/ViewLoanRegister` | Loan Register, second tab | Loan Register Progressing | No Update or Delete |
| `/LoanRegister/loanEnquiry` | Loan Register, last tab | Loan Enquiry | Same columns as the register; the cheque is on the loan's page |
| `/LoanRegister/PutBatchApprove` | Loan Processing, Batch Approval | Batch Approval | Cheque No and Cheque Date follow Batch No and Bank |
| `/LoanRegister/LoanBatchupdate` | Not carried | - | Editing and changing a status by hand |
| `/LoanRegister/loanBatchUpload` | Not carried | - | The approval upload |
| `/LoanRegister/LoanReversal` | A repayment received | Loan Reversal | The repayment is picked, so amount, period and date are not typed |
| `/LoanDisc/LoanStatus` | Not carried | - | Changing a status by hand |
| `/LoanDisc/Loanrepayment` | Loan Processing, Loan Repayment | Loan Repayment | Payroll makes the repayments; columns are due and received. Principal and interest are on the loan |
| `/LoanDisc/loadLoanDisc` | Loan Repayment | Loan Repayment Upload | For money not through payroll. "Record a Repayment" is new |
| `/LoanDisc/LoanrepaymentByType` | Loan Repayment | Loan Repayment | Did not open in the old copy |
| `/LoanDisc/UpdateRepayment` | Payroll, Months | search "Loan Update" | Approving the payroll month posts the repayments |
| `/LoanDisc/variance` | Not carried | - | The month-to-month variance list |
| `/LoanDisc/Discrepancy` | Loan Repayment tab | Loan Discrepancy | Short, missed and over, for a period |
| `/LoanType/GetAllLoanType` | Loan Processing, Loan Type | Loan Type, Create Loan Type | The form asks Code, Description, Fund Type, Tenure; the accounts come from the Fund Type, the interest from Review Loan Type |
| `/LoanType/ReviewLoanType` | Loan Type, second tab | Review Loan Type | A second person approves |
| `/LoanPerRank/Index` | Loan Type, third tab | Loan Per Rank | One grid of rank by loan type |
| `/LoanRegister/Batchlist` | Loan Processing, Reports | Batch List | Loan Type also narrows it |
| `/LoanRegister/LoanRecievable` | Loan Processing, Reports | Receivable List | - |
| `/LoanRegister/LoanSummary` | Loan Processing, Reports | Loan Summary | - |
| `/LoanPosition/Index` | Loan Processing, Reports | Loan Position | - |
| `/ClaimRegister/Index` | Claim Processing, Claim Application | Claim Application | Service Number first, then type, reason and date |
| `/ClaimRegister/Index3` | Claim Application, first tab | Claim Approval | - |
| `/ClaimRegister/Index2` | A paid claim's page | Claim Reversal | Claim Type narrows the list in place of Fund type |
| `/ClaimRegister/PersonelClaim` | Claim Report, second tab | Claim Report By Personnel | The claim type says the fund |
| `/ClaimType/Index` | Claim Application | Claim Application | One page with `/ClaimRegister/Index` |
| `/ClaimType/Index2` | Claim Application | Claim Application Upload | - |
| `/ClaimType/claimreport` | Claim Report, second tab | Claim Report By Personnel | As `/ClaimRegister/PersonelClaim` |
| `/ClaimType/Index3` | Claim Processing, second tab | Claim Application Approval | - |
| `/ClaimType/claimReportByDate` | Claim Report, first tab | Claim Report By Date | Claim Type follows Status, Start Date, End Date |
| `/Navips/Index`, `/Navips/Index2` | Navip | Navip | One page for both |
| `/Navips/NavipReport` | Navip, Navip Report | Navip Report, by Batch | - |
| `/Navips/NavipReportByDate` | Navip, Navip Report | Claim Report By Date | Search "Navip Claim Report By date" |
| `/InvestRegisterMvc/Index` | Investment Register | Money Market ("Investment Register: Money Market") | Maturing Date, Matured Amount and Receiving Bank are given or worked out at maturity; Stock and Transaction Type are not asked. Cheque No and Fund follow |
| `/InvestRegisterMvc/capitalmarket` | Investment Register | Capital Market ("Investment Register: Capital Market") | One list with Money Market: the company is under Issuance Bank, units in Description. The registrar is on the record |
| `/InvestRegisterMvc/outstanding` | Investment Register, first tab | Outstanding Investment | Date and Due Date share a column, as do Matured Amount and Date; Status is added |
| `/InvestRegisterMvc/listofinvestment` | Same tab | Outstanding Investment | As above |
| `/Stocks/Index` | Investment Register, second tab | Stock List | Units Held, Cost and Status follow Code and Description |
| `/MainAccount/ViewMainAccount` | Document Processing, Chart of Account | Main Account, Create Main Account | No Preferred Code: the ledger gives the code |
| `/Subsidiary/ViewSubsidiary` | Same page | Chart of Account, Create Chart of Account | The form asks Main Account and Description; sub type and balance sheet follow the main account |
| `/BalanceSheet/ViewFinancial` | Same page | Balance Sheet, Create Balance Sheet | - |
| `/FundType/ViewFundType` | Document Processing, Fund Type | Fund Type, Create Fund Type | Processing Month and Year are one box; Start Date is recorded on saving; accounts for members, bank and surplus are added |
| `/TrialBalanceUpload/Index` | Period Processing | Open Balance, Open Balance Upload | Loads once for a fund |
| `/MonthEndProcessing/monthend` | Period Processing | Month End Processing | Checks first; a second person approves |
| `/MonthEndProcessing/Yearend` | Period Processing | Year End Processing, Update Year | - |
| `/TrialbalanceReport/Index`, `getReportByYear` | Document Processing and Reports | Trial Balance | A month (Period) in place of Year |
| `/BalsheetReport/trialbalance` | Reports | Trial Balance Report | - |
| `/BalsheetReport/maintrialbalance` | Reports | Main Trial Balance Report | - |
| `/BalsheetReport/Index`, `/BalsheetReport/balancesheetsandd` | Reports | Balance Sheet Report | One report |
| `/BalsheetReport/suplusanddeficit`, `/SuplusReport/Index` | Reports | Surplus & Deficit Report | One report, spelled correctly |
| `/AuditTrail/Index` | Reports; Document Processing, Account History | Audit Trail, Account History | From and To months in place of Year. The system's own log is "System Audit Trail" |
| `/User/Index` | System Administration, Users | Add User | Email, User Name, Full Name, then Personnel, Role and Phone. First and last name are one; the password is a one-time one; Deactivate in place of Active |
| `/Role/Index` | System Administration, Roles | Add Role | Name, Description, then a grid of what the role may do in place of Menus |
| `/Menu/Index` | Not carried | - | The role grid replaces it |

School's pages are WP3's.

## Other differences

- **The organisation heading on printouts is not the old one.** It is drawn by the app's shared partial,
  `src/templates/printouts/partials/header.hbs` ("NIGERIAN NAVY / NAVY ACCOUNTING LEDGER"), which is outside
  `docs/design/`. The old printouts say "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND" over the fund
  portfolios (`docs/legacy/accounts.md`). The full heading is still to be confirmed
  (`docs/legacy/terminology.md`). Printout titles and column headings do follow the old ones.
- Printouts say "Service No" where the old paper did; screens say "Service Number".
- "Record a Repayment" and "Reverse Payment" (of a loan payment) have no old name.
- One Status column holds the old "Status" and "Status and Date".
- Tabs inside a person's record keep their names (Accounts, Loans, Claims and so on).

## Checks

Run on the final code, on the machine the work was done on. The output is in the last section.

| Command | Result |
|---|---|
| `npm run demo:build` | builds; `demo.html` is committed |
| `node docs/design/check-data.js` | every figure agrees (samples rewritten with `printouts/make-samples.js`) |
| `npm run check` | no problems. `FORBIDDEN_WORDS` is not set here, so names were not checked |
| `walkthrough.js all` | 25 of 25 runs passed, 592 seconds in all; the longest run 210 seconds |
| `npm run printouts:render` | the eight committed PDFs in `printouts/pdf/` rendered again (`NODE_ENV=development`) |

A new run, `old-names`, checks the menu and its order, the tabs of Document Processing, Personnel and Period
Processing, that each old name opens its page, tab or dialog from Search Screens (old spellings among them), and
the phone menu. Existing checks were changed only where they looked for a renamed heading: the printout titles
and the loan reports card. None was skipped or removed.

Pictures looked at: the side menu and the More sheet; desktop light of Document Enquiry, Chart of Account, Fund
Type, Loan Register, Loan Type, Loan Reports, Claim Application, Claim Report and Investment Register; phone
light and dark of about twenty pages; the user form at 390 px. The walkthrough checks every page at 1440 and
390 px, light and dark, for sideways scrolling.

**Not checked:** most dialogs were not looked at in a picture (the walkthrough opens them); no real phone; the
printouts were checked by their titles and data, not each page against the old paper; the `old-names` run types
its own list of names, not every spelling `demo/77-old-names.js` accepts.

## For merging with WP3

WP3 works in the same files. Conflicts are likely, and small, in `demo-src.html` (the `MODULES` and `PAGES`
lines near School, `openMore`, the Search Screens list), `35-funds.js` (the list's columns and `funds-print`),
`34-opening.js`, `31-chart.js`, `40-members.js`, `76-reports.js` and `walkthrough.js`; `demo.html` is to be
rebuilt, not merged. After the merge: put School's pages in `MENU` as WP3 has them, add its old names to Search
Screens if they are not there already, and run every walkthrough again.

## Output

```
check-data: 4857 checks on 49 members, 153 documents, 54 payroll months
  NVP: trial balance ₦13,380,202.25 debit, ₦13,380,202.25 credit, 57 accounts
  DPF: trial balance ₦5,723,995.52 debit, ₦5,723,995.52 credit, 45 accounts
  WLF: trial balance ₦4,635,500.00 debit, ₦4,635,500.00 credit, 14 accounts
  CRF: trial balance ₦0.00 debit, ₦0.00 credit, 0 accounts
check-data: every figure agrees
> navy-accounting-ledger@1.0.0 check
> node scripts/check.js
secrets: 1517 added line(s), since the branch left origin/main
commits: 6 commit(s) since the branch left origin/main, FORBIDDEN_WORDS not set, so no names checked
check: 744 files, no problems
walkthrough flows: 92 checks passed, 0 failed, 35 seconds
walkthrough flows-benefits: 112 checks passed, 0 failed, 40 seconds
walkthrough pages: 792 checks passed, 0 failed, 82 seconds
walkthrough states-phone: 792 checks passed, 0 failed, 83 seconds
walkthrough states-desktop: 792 checks passed, 0 failed, 97 seconds
walkthrough old-names: 256 checks passed, 0 failed, 46 seconds
walkthrough buttons-accounts-accountant-phone: 865 checks passed, 0 failed, 119 seconds
walkthrough buttons-accounts-approver: 817 checks passed, 0 failed, 139 seconds
walkthrough buttons-accounts-accountant: 865 checks passed, 0 failed, 148 seconds
walkthrough buttons-members-admin: 61 checks passed, 0 failed, 10 seconds
walkthrough buttons-members-accountant: 733 checks passed, 0 failed, 116 seconds
walkthrough buttons-members-approver: 682 checks passed, 0 failed, 109 seconds
walkthrough buttons-members-accountant-phone: 733 checks passed, 0 failed, 96 seconds
walkthrough buttons-loans-loans-phone: 934 checks passed, 0 failed, 128 seconds
walkthrough buttons-loans-loans: 934 checks passed, 0 failed, 168 seconds
walkthrough buttons-claims-accountant: 427 checks passed, 0 failed, 72 seconds
walkthrough buttons-claims-accountant-phone: 427 checks passed, 0 failed, 60 seconds
walkthrough buttons-loans-approver: 922 checks passed, 0 failed, 171 seconds
walkthrough buttons-claims-approver: 376 checks passed, 0 failed, 68 seconds
walkthrough buttons-loans-admin: 1123 checks passed, 0 failed, 210 seconds
walkthrough buttons-claims-admin: 463 checks passed, 0 failed, 77 seconds
walkthrough buttons-invest-accountant-phone: 391 checks passed, 0 failed, 46 seconds
walkthrough buttons-invest-accountant: 391 checks passed, 0 failed, 62 seconds
walkthrough buttons-invest-approver: 442 checks passed, 0 failed, 50 seconds
walkthrough buttons-invest-admin: 487 checks passed, 0 failed, 54 seconds
walkthrough all: 25 of 25 runs passed, 592 seconds
```
