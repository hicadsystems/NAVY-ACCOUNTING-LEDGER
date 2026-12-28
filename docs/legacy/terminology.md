# Old words and the words to use

For screens, printouts, column names and messages in the new system. "Use" is a proposal; where a meaning is not confirmed it says so, and the owner or the accounts office settles it.

`W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`, `P:` = the payroll repository (see [README.md](README.md)). In the school table, `Vue/` = `W/wwwroot/Vue/components/` and `Layout` = `W/Views/Shared/_SchoolLayout.cshtml`; `Vue/` means the same in the accounts table.

## Words used across the system

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Person, Personnel, Personels | `W/Views/Person/ViewPerson.cshtml:4`; `W/Views/Person/UploadChangeSvc.cshtml:3` | Member | one word for the people the funds serve |
| SVC_NO, svcno, Svc, Service No, OLDSVC_NO, Empl_ID, numb, his_empno, regno | `W/Controllers/PersonController.cs:91`; `W/Controllers/ContrDiscController.cs:357`; `P:routes/utilities/ippis-payment.js:486` | Service number | one thing, many names across both systems; "registration number" is kept for school students only |
| fund type, FundType, fundtypecode, npffundType | `W/Controllers/AuthenticationController.cs:68-70` | Fund | it is the fund itself |
| Loan Disc, ContrDisc, pf_loandisc, npf_contrdisc | `W/Views/LoanDisc/loadLoanDisc.cshtml:4`; `C/Entities/npf_contrdisc.cs` | Monthly contributions; monthly repayments | "Disc" explains nothing |
| Trialbalance, TrialBalance; Balsheet, BalSheet, bl_code | `W/Controllers/TrialbalanceReportController.cs:17`; `W/Controllers/BalsheetReportController.cs:31` | Trial balance; balance sheet line | one spelling |
| Period (school), Session | `W/wwwroot/Vue/components/SchoolFee/CreateUpdateSchoolFee.vue:10-11` | "Period" only for an accounting month; "session" and "term" for school | one meaning per word |
| RETRICTED | `W/Views/TrialbalanceReport/ReportPage.cshtml:9`; `W/Views/ClaimType/ReportPage2.cshtml:9`; `W/Views/AuditTrail/AuditReport.cshtml:11` and other printouts | RESTRICTED | misspelt on printouts |
| NIGERIAN NAVY NPF, NN-DNPF, Naval NPF, Directorate of Non-Public Fund | `W/Views/Shared/_Header.cshtml:50`; `W/Controllers/AuthenticationController.cs:111`; `W/Controllers/HomeController.cs:137` | "Non-Profit Funds" for NPF (owner, 28/12/2026; PLAN section 10); the full heading to be confirmed | four forms; the old system says "Non-Public Fund" |

## Accounts and ledger

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Subsidiary | `W/Controllers/SubsidiaryController.cs:21` | Chart of accounts | the page sets up chart accounts |
| Chart / "Possible Account Code" | `Vue/ChartofAccount/ChartofAccountComponent.vue:15` | Account / Next account code | plain |
| Main Account / "mainact" | `Vue/MainAccount/MainAccountComponent.vue:91-106` | Main account | keep, spell out |
| "Type of Account" | `Vue/MainAccount/MainAccountComponent.vue:91-95` | Class | assets to expenses |
| Sub Type | `Vue/ChartofAccount/ChartofAccountComponent.vue:86-96` | Account kind | "sub type" says nothing |
| "Capital and Reserve" / "Equity" | `Vue/MainAccount/MainAccountComponent.vue:93`; `W/Views/BalsheetReport/BalsheetReport_surplusndeficit.cshtml:69` | Capital and reserves | one word for one class |
| "Suplus" | `W/Controllers/SuplusReportController.cs:16`; `W/Views/SuplusReport/Index.cshtml:22` | Surplus | misspelt |
| "Dedificit" | `W/Views/BalsheetReport/SurplusDedificitReport.cshtml` (file name) | Deficit | misspelt |
| "Febuary" | `W/Controllers/TrialbalanceReportController.cs:132` | February | misspelt |
| "Reciept" | `W/Controllers/CaptureFinancialController.cs:17` | Receipt; the page is "Document enquiry" | misspelt, and it shows all documents |
| "laodFinanCialDocument" | `W/Controllers/Api/Transaction/FinancialDocController.cs:55` | post document | misspelt |
| "Capture Loan" / "Payment Capture" | `W/Views/CaptureFinancial/captureDoc.cshtml` | Receipts, payments and journals | not a loan screen |
| "Document Reversal" (batch view) | `W/Views/CaptureFinancial/DocReversal2.cshtml` | Documents by batch | it reverses nothing |
| "Open Balance" / "Loan Balance" | `W/Views/TrialBalanceUpload/Index.cshtml:8`, `:13` | Opening balances | not only loans |
| "Tenure" (column) | `W/Views/FundType/FundReport.cshtml:19` | Processing month | wrong label |
| "NHQ Trustee Account" / "trusteeacct" | `Vue/FundType/CreateFundTypeComponent.vue:70` | Headquarters trustee account | confirm meaning with owner |
| "profitacct" | `C/Entities/npf_fundType.cs:16-35` | Surplus account | inference from use (`W/Controllers/Api/DashBoard/DashBoardWidgetController.cs:28-41`) |
| "adbbalance" / "dbbalance" / "dbamt" | `C/Entities/npf_ledger.cs:24`; `C/Repositories/TrialBalanceReportView.cs:81` | debit total / debit amount | three names for debit |
| "netamt" | `W/Services/TrialBalanceUpload.cs:48` | net (debit less credit) | state the sign |
| "docno" / "refno" / "batchNo" / "chequeno" | `C/Entities/npf_history.cs:16-34`; `W/Controllers/ContrDiscController.cs:155` | document number / reference / batch / cheque number | contributions use the "cheque number" as the document number |
| "Month End" / "Mend" | `W/Views/MonthEndProcessing/monthend.cshtml:37`; `C/Repositories/AuditRailRepository.cs:24` | Month-end | |
| "Update Year" | `W/Views/MonthEndProcessing/Yearend.cshtml:37` | Year-end | says what it does |

## Members, contributions and static tables

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| SurName, LastName, SURNAME | `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:49-52`; `W/Controllers/PersonController.cs:93` | Surname | |
| OTHERNAME saved as FirstName | `W/Services/PersonUpload.cs:40` | Other names | The column holds all other names |
| DateJoined, DATEEMPLOYED, dateemployed | `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:102-105`; `W/Controllers/PersonController.cs:99` | Date of entry | |
| Date Left, dateleft, In-Active | `W/Views/Person/InActivePerson.cshtml:22` | Exit date; "Left" | "In-Active" means has an exit date |
| Gender, Sex | `W/wwwroot/Vue/components/Person/ListPersonComponent.vue:24` | Gender | Form says Sex, list says Gender |
| titles (ranks with id above 21) | `C/Repositories/RankRepo.cs:24` | (ask) | Not a rank in the usual sense |
| Payperrank, Pay Per-Rank, Contribution Per Rank | `W/Views/NpfContribution/Index.cshtml:22`; `W/Views/NpfContribution/printNpFContribution.cshtml:22` | Contribution rates | |
| NPFContribution, NpfContribution, NpFContribution, npf_contributions | `W/Controllers/NpfContributionController.cs:30`; `W/Views/NpfContribution/printNpFContribution.cshtml:29` | Contribution | Three spellings |
| amountpay / Amount | `W/Views/ContrDisc/variance.cshtml:45` | Expected amount | |
| extamt, Extact Pay, Exact Pay, External Loan | `W/Views/ContrDisc/Update.cshtml:45`; `W/Views/ContrDisc/Discrepancy.cshtml:46`; `W/Views/ContrDisc/LoanDiscrepancyReport.cshtml:19` | Amount received | Four names for one figure |
| amtdiscr, Difference, Loan Discrepancy | `W/Views/ContrDisc/Discrepancy.cshtml:47`; `W/Views/ContrDisc/LoanDiscrepancyReport.cshtml:20` | Difference | |
| prvamt, Previous Pay, Previous Amount | `W/Views/ContrDisc/variance.cshtml:46`; `W/Views/ContrDisc/LoanVarianceReport.cshtml:19` | Last month | |
| amtvar, Variance | `W/Views/ContrDisc/LoanVarianceReport.cshtml:20` | Change from last month | Distinguish from Difference |
| Loan Application Upload, Loan Disc Upload | `W/Views/ContrDisc/loadContrDisc.cshtml:17,40` | Contribution upload | Wrong labels on a contribution page |
| Generate Repayment | `W/Views/ContrDisc/contributiongen.cshtml:35` (commented out) | Prepare contributions | |
| trusteeact, NHQ Trustee Account, trusteeacct | `W/wwwroot/Vue/components/FundType/CreateFundTypeComponent.vue:68`; `npf_contrdisc.cs` | NHQ trustee account | |
| Fund Account (fundacct) | `W/wwwroot/Vue/components/FundType/CreateFundTypeComponent.vue:59` | Contribution control account | It is the stem of member contribution accounts |
| Subsidiary, Chart of Account, npf_chart | `W/Controllers/SubsidiaryController.cs:21` | Account | |
| Balance Sheet Code already Exist (for accounts) | `W/Controllers/Api/ReferenceTable/ChartofAccountController.cs:117`; `W/Controllers/Api/ReferenceTable/MainAccountController.cs:91` | (name the right thing) | Copied message |
| function type code already Exist | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs:56`; `W/Controllers/Api/ReferenceTable/PFfundRateController.cs:48` | "This fund already has a rate" | |
| SRSesssion, Fail To Uplaod | `W/Controllers/SRSesssionController.cs:10`; `W/Controllers/PersonController.cs:271` | Session; "Upload failed" | Misspellings |
| PFundRate, PFFundRate | `W/Views/ViewPFFundRate/Index.cshtml:26,45` | Pension fund rate | |

## Loans

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Loan Repayment Generated / Generate Repayment | `W/Views/LoanDisc/Loanrepayment.cshtml:9, :81` | Expected repayments / Prepare month | They are not yet paid |
| Loan Update / Update | `W/Views/LoanDisc/UpdateRepayment.cshtml:8, :43` | Post repayments | It writes to the ledger |
| Uploaded Successfully (after generate, delete, post, variance) | `W/Controllers/LoanDiscController.cs:80, :178, :550` | Say what was done | Nothing was uploaded |
| Generated Pay / Loan Pay | `W/Views/LoanDisc/Discrepancy.cshtml:62`; `variance.cshtml:64` | Amount due | Two names for one column |
| Exact Pay / External Loan (`extpay`) | `Discrepancy.cshtml:63`; `LoanDiscrepancyReport.cshtml:21` | Amount received | Two names for one column |
| Previous Pay / Previous Loan (`prvloan`) | `variance.cshtml:65`; `LoanVarianceReport.cshtml:20` | Last month's amount | Two names |
| Variance; Discrepancy | `variance.cshtml:66`; `LoanDiscrepancyReport.cshtml:22` | "Change from last month"; "Short or over" | The difference is not obvious (meaning is inference) |
| Discrepancy (loan summary) | `W/Views/LoanPosition/LoansummaryReport.cshtml:27` | Arrears | Same word for another thing |
| Loan Position Report (two reports) | `LoansummaryReport.cshtml:14`; `LoanPosition/LoanReport.cshtml` | "Loan summary"; "Loan balances" | One title for two reports |
| Tenure / TENOR / term | `CreateLoanRegisterComponent.vue:48`; `W/Views/LoanRegister/LoanRepaymentReport.cshtml:30`; `W/Controllers/LoanRegisterController.cs:810` | Months | Three words |
| No Of Month Paid / loancount / Count / Current Count | `CreateLoanRegisterComponent.vue:74`; `W/Views/LoanPosition/LoanRegisterReportPage.cshtml:22`; `LoansummaryReport.cshtml:22` | Months paid | Four words |
| Status And Date / Status and Date (swapped with Status) | `ViewLoanRegisterComponent.vue:15-16, :28-29` | History; Status | Headings are swapped |
| Cheque Date (`EffectiveDate`) | `ApprovedLoanRegisterComponet.vue:83-84` | Effective date or Cheque date, one only | Field and label differ |
| AmountWithInterst | `C/Repositories/LoanRegisterRepository.cs:466` | Interest | It is interest only; misspelt |
| INTREST RATE | `LoanRepaymentReport.cshtml:29` | Interest rate | Spelling |
| Cumulative Paymanet Todate; Expected Payment Todate | `LoansummaryReport.cshtml:24, :26` | Paid to date; Due to date | Spelling |
| Receiveable / Recievable / Recieveable | `W/Views/LoanRegister/LoanRecievable.cshtml:22, :30`; `W/Controllers/LoanRegisterController.cs:652, :685` | Repayment status | Three spellings |
| LoanShedule.xlsx / LoanSchedule | `W/Controllers/LoanRegisterController.cs:380`; `LoanScheduleController.cs:39` | Loan schedule | Spelling; the batch file is not a schedule |
| CalaculateLoanRepayment | `W/Controllers/LoanRepaymentController.cs:25` | Repayment card | Spelling |
| Fail To Uplaod; Compulsory filde(s) | `LoanRegisterController.cs:285`; `CreateLoanRegisterComponent.vue:224` | Upload failed; required fields | Spelling |
| Loan Register-- Approve Loan | `W/Views/LoanRegister/Index.cshtml:25` | Approve and pay loans | Clearer |
| NHQ Trustee Account | `CreateLoanTypeComponent.vue:71` | Keep, confirm meaning | Term of the service |
| Batch No (with type name appended) | `W/Controllers/Api/Transaction/LoanRegisterController.cs:205` | Batch | Store batch and loan type apart |

## Claims, NAVIP and investments

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Claim Application / claim types | `W/Views/ClaimRegister/Index.cshtml`, `W/Views/ClaimType/Index.cshtml:29` | Claim; "Claim type" | two different pages share one heading |
| interest (10%) / Additions / "10% Of Amount" | `C/Entities/Npf_ClaimRegister.cs:26`, `W/wwwroot/Vue/components/ClaimRegister/ClaimApproval.vue:33-38`, `CreateClaimTypes.vue:71` | Addition (10%) | one value, three names |
| loan / amountReceived / Deduction / Outstanding Amount | `C/Entities/Npf_ClaimRegister.cs:27,37` | Loan deduction | one value, four names |
| amountPaid | `W/Controllers/Api/Claim/ClaimRegisterController.cs:73` | Addition | it carries the 10%, not a payment |
| Contributed Amount / Total Contribution / Contribution Amount | `W/Views/ClaimType/ReportPage.cshtml`, `ClaimApproval.vue:33-38` | Contribution | same figure |
| Status (on report filter) | `W/Views/ClaimType/claimReportByDate.cshtml:38` | Claim type | it is not the status |
| Update Approval / Recalculate / Claim Reversal | `ClaimApproval.vue:51`, `W/Views/ClaimRegister/Index2.cshtml:24` | Approve; Reverse | plain actions |
| The Person has exited | `W/Controllers/ClaimRegisterController.cs:168` | A claim already exists | message misleads |
| Navip / NAVIP / npf_navip | `W/Services/ClaimProcessUpload.cs:61`, `W/Controllers/Api/Claim/ClaimtypeController.cs:32` | NAVIP | upload matches `Navip` exactly |
| surval | `C/Entities/npf_navip.cs:19` | NAVIP amount (meaning to confirm) | unexplained |
| prmdate01..22 | `C/Entities/npf_NavipContribution.cs:16-58` | Date of rank (to confirm) | unexplained |
| Designation "Civilian" | `C/Repositories/ClaimRepository.cs:92,113` | member's rank | hard-coded |
| Deposit Bank / Issuance Bank / Registrar | `W/wwwroot/Vue/components/InvestRegister/CreateInvestment.vue`, `ViewInvestment.vue:28`, `CapitalMarket.vue` | "Placement bank" (money market), "Registrar" (shares) | one column, three names |
| Maturingdate / MatureDate / Matured Date / DueDate | `C/Entities/Pf_InvestRegister.cs:28-29`, `ViewInvestment.vue:33-36` | Maturity date; due date only if different | to confirm |
| Remark / Description | `C/Entities/Pf_InvestRegister.cs:25` | Remark | one value, two names |
| Stock / Change Svc | `W/Views/Stocks/Index.cshtml:3,8,16` | Stock | wrong heading |
| Main Account | `W/Views/ViewPFFundRate/Index.cshtml:13` | Fund rates | wrong heading |
| Intrest | `W/wwwroot/Vue/components/PFFundRate/CreateFundRate.vue:80` | Interest | spelling causes a fault |

## School

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Students Welfare; Students Welfare Scheme; School Walfare Scheme; School Welfare Scheme; Welfare Schools Insurance Scheme | `Layout:50,209`; `W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:23-24`; `W/Views/SRClaimRecord/ClaimReportpdf.cshtml:20` | School (module); one official scheme name | Five forms, one misspelt |
| SRSesssion | `W/Controllers/SRSesssionController.cs:10` | Sessions | Three s |
| StudenRecordApiController | `W/Controllers/Api/StudentInsurance/StudenRecordApiController.cs:17` | Students | Letter missing |
| Cliam Upload; CliamReinUpload; CliamRenUpload; ClaimReimbursment | `Layout:113,121,124`; `W/Views/SRClaimRecord/CliamReinUpload.cshtml:27` | Claim upload; Reimbursement upload | Misspelt; one mistake breaks a form |
| Reg_Number; Req_Number | `C/Entities/sr_StudentRecord.cs:12`; `W/Models/PaymentProposalRecord.cs:5` | Registration number | Two names for one key |
| SchoolCode | `W/Services/StudentUpload.cs:37`; `Vue/StudentRecord/AddOrUpdateRecord.vue:296`; `Vue/StudentRecord/ViewActiveStudent.vue:54` | School, school type, school code (three fields) | Holds the name in the upload, the type in the form, is shown as the school in lists |
| Period; Session; session; School Session | `Vue/SchoolFee/CreateUpdateSchoolFee.vue:10-11`; `C/Models/StudentRecordVM.cs:34` | Session | "Period" means accounting month elsewhere (plan rule 10) |
| Term; term | `C/Entities/sr_SchoolFeeTB.cs:13`; `W/Views/SRSesssion/term.cshtml:50` | Term | Casing |
| ParentalStatus; ParentStatus; Parential Status; Parent Status | `Vue/SchoolReports/StudentNominalRole.vue:30`; `Vue/SchoolFee/CreateUpdateSchoolFee.vue:36` | Parental status | One list of values |
| RATING/OFFICER/CIVILIAN; Rating/Officer/Civilian | `Vue/StudentRecord/AddOrUpdateRecord.vue:233-237`; `Vue/SchoolFee/CreateUpdateSchoolFee.vue:85-89` | Rating, Officer, Civilian | Casing must match for fee lookup |
| ClassCategory (student: free text; fee: Primary/Secondary) ; SchoolType (PRIMARY/SECONDARY); Type (Day/Boarding, shown as "School Type") | `Vue/StudentRecord/AddOrUpdateRecord.vue:123-125`; `Vue/SchoolFee/ViewSchoolFee.vue:17,28` | School level (Primary, Secondary); Boarding status (Day, Boarding) | One meaning per word |
| ACTIVE; Active; ONCLAIM; On Claim; INACTIVE; Inactive; InActive | `Vue/StudentRecord/AddOrUpdateRecord.vue:220-224`; `W/Services/StudentUpload.cs:56`; `C/Repositories/StudentRecordRepository.cs:153,242` | Active, On claim, Inactive | Casing hides records |
| Former Students; OldStudent; Inactive | `Layout:77` | Former students | Keep one |
| Payment Proposal; Print Payment Schedule | `Layout:91`; `W/Views/SRPaymentRecord/PaymentProposal.cshtml:19` | Payment schedule | Menu and printout differ |
| Payment Update | `Layout:100` | Post payments | Says what it does (confirm from the script) |
| Descrepancy; DecrepancyReport; Discrepancy | `W/Controllers/SRPaymentRecordController.cs:256,270`; `Layout:97` | Discrepancy | Spelling |
| Trash | `Vue/PaymentProposal/PaymentProposalDiscrepancy.vue:36` | Record as defaulter | The button does not bin the row |
| Claim Payment Proposal; Student on Claim | `Layout:80,117` | Students on claim | Same page twice |
| Claim School Reimbursement; Claim Deduction | `Layout:124`; `W/Services/ClaimRecordUpload.cs:103` | To be settled (differences.md, question S3) | Meaning unclear |
| Students Fin Record | `Layout:178` | Student financial record | Abbreviation |
| Nominal Role | `Layout:175` | Nominal roll | Misspelt |
| Defaulter for the year | `Layout:143` | Defaulters | The page is by session |
| Initiate Term; New session processing; Migreate | `Layout:137,140`; `W/Views/SRSesssion/session.cshtml:61` | Start new term; Start new session | Misspelt |
| No of Students On Insurance; Strength | `W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:32-33` | Students on claim (or insured); Number of students | Confirm which |
| Type of Account; Workclass; Work Class | `Vue/ParentRecord/CreateUpdateParent.vue:42-43` | Service category (Military, Civilian) | Not an account |
| Enrolment Date; CommencementDate | `Vue/StudentRecord/AddOrUpdateRecord.vue:133` | Enrolment date | One name |
| Exit Left | `Vue/StudentRecord/AddOrUpdateRecord.vue:139` | Exit date | Unclear label |
| schoolAdress; Adress; SurName | `Vue/SchoolRecord/CreateUpdateSchoolRecord.vue:23`; `Vue/ParentRecord/ViewParent.vue:22` | School address; Address; Surname | Misspelt (the first loses data) |

## System administration

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| Audit Trail | `W/Views/AuditTrail/Index.cshtml`; `W/Views/AuditTrail/AuditReport.cshtml:15` | Account history | It lists an account's transactions; it is not a record of user actions |
| AuditRail, trail | `C/Repositories/AuditRailRepository.cs:10` | account history | Same confusion, misspelt |
| STUDENTS WELFARE / NIGERIAN NAVY STUDENTS WELFARE SCHEME | `W/Views/Shared/_SchoolLayout.cshtml:50, 209` | one agreed name | Two forms |
| Confirm Pasword | `W/Views/User/Index.cshtml:132` | Confirm password | Misspelt |
| updataed | `W/Controllers/MenuController.cs:70, 74` | updated | Misspelt |
| Menus Group; Select Menus (for a group) | `W/Views/Menu/Index.cshtml:120, 124` | Menu group; Select group | Wrong words |
| Username / UserName / Email ID / Email Address | `W/Views/User/Index.cshtml:36, 104`; `LoginComponent.vue:6`; `W/Views/Home/ForgotPassword.cshtml:60` | User name; E-mail | Inconsistent |
| LOGIN / Sign out / Log Out / Logout | `LoginComponent.vue:38`; `_Header.cshtml:218`; `_SchoolLayout.cshtml:193` | Sign in / Sign out | Inconsistent |
| Forgot pwd? | `LoginComponent.vue:32` | Forgotten password? | Abbreviation |
| Deactivate / Inactive | `W/Views/User/Index.cshtml:53-65` | keep | Consistent |
| Current Surplus/Deficit beside Surplus/Deficit | `W/Views/Home/Index.cshtml:38, 56` | name each by what it sums | The two titles do not say how they differ |
| Surplus_Loss, Suplus | `W/Services/LedgerService.cs:24`; controller `SuplusReport` | Surplus or deficit | Inconsistent and misspelt |
| adbbalance | `C/Entities/npf_ledger.cs` | debit balance (confirm) | Unclear; used as the debit side (inference) |
| Total Sum of Loan Figures | `W/Views/Home/Index.cshtml:87` | Total approved loans | Clearer |
| Nominal Role | `W/Views/Shared/_SchoolLayout.cshtml:175` | Nominal roll | Wrong word |
| Cliam | `W/Views/Shared/_SchoolLayout.cshtml:113` | Claim | Misspelt |
| SRSesssion | `W/Controllers/SRSesssionController.cs:10` | school session | Misspelt; "session" also means the sign-in session |

## Payroll

| Old word | Where (file:line) | Use | Why |
|---|---|---|---|
| `his_type` | `P:services/helpers/historicalSqlTransform.js:201` | pay code | In `py_mastercum` the same name means the month number (`P:services/helpers/monthendTaxHistory.js:36`) |
| `py_ipis_payhistory`, IPPIS, IPPS | `P:routes/utilities/ippis-payment.js:361` | IPPIS | Table name is missing a "P" |
| `bpm` / `bpc` / `bp` / `bpa` | `P:routes/utilities/ippis-payment.js:486` | amount / prefix / description / category | Names say nothing |
| `ord`, `mth`, `pmth` | `P:routes/administration/monthendProcessing.js:22` | year, month, previous month | `ord` is the year |
| `sun`, `sat` | `P:routes/data-entry/paymentDeductionsValidation.js:3-19` | processing stage, validation stage | Named after days, mean neither |
| `py_payded` (pay/ded, payment/deduction, payded) | `P:routes/data-entry/paymentDeductions.js:588` | standing payments and deductions | |
| `ratings`, `ratingsA`, `ratingsB` | `P:services/sync/db.js:40-42`; `P:readme.md:75-77` | Rate A, Rate B, Rate C | The key `ratingsA` is Rate B (by position) |
| `juniorTrainee`, Trainees | `P:readme.md:78` | Trainees | |
| Payment indicator, `payind`, `payindic` | `P:routes/file-upload-helper/paydedUpload.js:60`; `P:services/helpers/historicalSqlTransform.js:206` | temporary or permanent | |
| `ternor` | `P:routes/file-upload-helper/paydedUpload.js:61` | tenor (months) | Misspelt |
| Payment type, element type, pay element, payment code, `PaymentType`, `type` | `P:routes/refrence-tables/payelements.js:52`; `P:public/sections/pay-element-description.html:14` | pay code | Plan 5 says pay code |
| `totamtpayable` | `P:services/Reports/reportServices.js:301`; `P:services/Reports/payslipGenerationService.js:391` | unconfirmed | Shown as "original loan" in one place and loan balance in another |
| Payroll sync / Payslip Sync | `P:public/emolument-sections/admin/payroll-sync.html:55`; `P:docs/payslip-sync/README.md:1` | publication (payslip sync) | Two unrelated features with near-identical names |
