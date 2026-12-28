# The old screens, as they look when running

The old system was run on 28/12/2026 in a private copy with an empty database and made-up records. This page lists what each
screen shows: its headings, fields and columns, in the order and with the spelling of the old system. Pictures: `screens/`.

**The main side menu is not known.** Its headings, grouping and order are rows in the old database. The headings and labels below
are real. The menu in the pictures of the accounting pages is a stand-in typed in for the test. School's menu is real: it is in the code.

School menu, in order: Student Records (New Student, New Student Upload, Existing Students, Former Students, Student on Claim);
Payment Processing (Print Payment Schedule, Payment Upload, Print Discrepancy Report, Payment Update); Claim Processing (Initiate
Claim, Claim Upload, Claim Payment Proposal, Reimbursement Upload, Claim School Reimbursement, Claim Status); Utility (Initiate
Term, New Session Processing, Defaulter for the Year); Static Table (School, School Fee, Parent, Guardian); Reports (Nominal Roll,
Students Fin Record, School Summary Reports).

## Documents

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/CaptureFinancial/Reciept` | Document Enquiry | Reciept Number | Account Code, Account Name, Debit Amount, Credit Amount, Remarks | - |
| `/CaptureFinancial/DocReversal2` | Document Reversal | Batch Number | Account Code, Account Name, Debit Amount, Credit Amount, Remarks | - |
| `/CaptureFinancial/DocReversal` | Document Reversal | Reciept Number | Account Code, Account Name, Debit Amount, Credit Amount, Remarks | Reverse |
| `/CaptureFinancial/captureDoc` | Document Capture; Payment Capture | Document Type, Document No, Reference No, Document Date | #, Account Code, Debit Amount, Credit Amount, Remarks, Action | Accept, Save, Add item |

## Personnel

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/Person/ViewPerson` | Personels; Active Personnel | Service Number | Service Number, Full Name, Rank, Gender, Account No, Update | Edit |
| `/Person/InActivePerson` | Personels; In-Active Personnel | - | Service Number, Full Name, Rank, Gender, Account No, Update | Edit |
| `/Person/CreatePerson` | Add Personnel | Service No, Rank, Date Of Birth, SurName, FirstName, MiddleName, Sex, Address, PhoneNumber, Email, Bank Name, Account Number, DateJoined, Date Left | - | Submit |
| `/Person/PersonUpload` | Personnel Upload | - | - | Upload |
| `/Person/UploadChangeSvc` | Change Svc; Upload Change Svc | - | - | Upload |
| `/Beneficiary/Create` | Beneficiary | - | - | - |
| `/Relationship/CreateRelationship` | Relationship | Create Relationship | - | - |

## Contribution

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/ContrDisc/contributiongen` | Contribution; Contribution Generated; Add User | Service Number, Loan Type, Principal, Interest, Loan Amount | - | Add, Print, Submit |
| `/ContrDisc/loadContrDisc` | Contribution; Loan Application Upload | Fund Code | - | Loan Disc Upload |
| `/ContrDisc/Update` | Update | - | - | Update |
| `/NpfContribution/Index` | Pay Per-Rank; Create Payperrank; Payperrank List | fund type, OS, SM, AB, LS, PO, WO, MWO, NWO, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired | FundType, OS, SM, AB, LS, PO, WO, MWO, NWO, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired | Submit, Edit |
| `/ViewPFFundRate/Index` | Main Account; Create PFundRate; PFFundRate List | Fund Code, Period, Interest, Rate | Code, Interest, Rate, Period | Submit |

## Loans

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/LoanRegister/loanApplication` | Loan Processing; Loan Application; Loan Application Register List | Service Number, Loan Type, Tenure, Amount, Status, Batch No, No Of Month Paid, Remarks | Service No, Full Name, Loan Type, Tenure(Months), Amount, Remarks, Status, Status and Date, Action | Submit, Update, Delete |
| `/LoanRegister/loanUpload` | Loan Register; Loan Application Upload | - | - | Loan Upload |
| `/LoanRegister/Index` | Loan Register; Loan Register-- Approve Loan | - | Service No, Full Name, Loan Type, Tenure(Months), Amount, Remarks, Status, Status and Date, Action | - |
| `/LoanRegister/PutBatchApprove` | Batch Approval | Batch No, Bank | - | Submit |
| `/LoanRegister/LoanBatchupdate` | Loan Register; Loan Update By Batch | Loan Type, Status, Batch | Service No, Full Name, Loan Type, Tenure(Months), Amount, Remarks, Status, Status and Date, Action | Update, Delete |
| `/LoanRegister/loanBatchUpload` | Loan Approval; Loan Approval Upload | Batch | - | Loan Upload |
| `/LoanRegister/ViewLoanRegister` | Loan Register; Loan Register Progressing | - | Service No, Full Name, Loan Type, Tenure(Months), Amount, Remarks, Status, Status and Date, Action | Update, Delete |
| `/LoanRegister/loanEnquiry` | Loan Enquiry | Service Number, Loan Type | Application Number, Loan Name, Amount, Status, Status and Date, Cheque, Action | - |
| `/LoanRegister/LoanReversal` | Loan Register; Loan Reversal | Service Number, Loan Type, Batch No, Period, Amount, Date | - | Submit |
| `/LoanRegister/Batchlist` | Report; Batch List | Batch | - | Continue |
| `/LoanRegister/LoanRecievable` | Report; Receiveable List | Batch, Loan Type, Only Outstanding | - | Continue |
| `/LoanRegister/LoanSummary` | Loan Summary; Loan Summary List | Year, Loan Type | - | Continue |
| `/LoanDisc/LoanStatus` | Loan Register; Loan Status Update | Service Number, Batch No, Status, Date | - | Submit |
| `/LoanDisc/Loanrepayment` | Loan Repayment Generated; Add User | Period, Service Number, Loan Type, Principal, Interest, Loan Amount | - | Search, Generate Repayment, Print, Add, previous, next, Submit |
| `/LoanDisc/UpdateRepayment` | Loan Update | Loan Type | - | Update |
| `/LoanDisc/variance` | Loan Variance | Loan Type | - | Generate Variance, Print, previous, next |
| `/LoanDisc/Discrepancy` | Loan Discrepancy Report; Loan Discrepancy | Loan Type | - | Generate Discrepancy, Print, previous, next |
| `/LoanType/GetAllLoanType` | Loan Type; Create Loan Type; Loan Type List | Code, Description, Fund Type, Tenure, Interest, Income Account, Interest Account, Loan Account, NHQ Trustee Account | Code, Description, Tenure, Fund Type, Interest, Loan Account, Income Account, Interest Account | Submit, Print, Edit, Delete |
| `/LoanType/ReviewLoanType` | Loan Type; Create Loan Type; Loan Type List | Loan Type, Interest, Review Date | Loan Type, Interest, Review Date | Submit, Print |
| `/LoanPerRank/Index` | Pay Per-Rank; Create LoanPerRank; LoanPerRank List | Loan type, OS, SM, AB, LS, PO, WO, MWO, NWO, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired | Loan Type, OS, SM, AB, LS, PO, WO, MWO, NWO, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired | Submit, Edit |
| `/LoanPosition/Index` | Loan | Loan Account | - | Generate |

## Claims

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/ClaimRegister/Index` | Claim Processing; Claim Application | Service Number | - | - |
| `/ClaimRegister/Index3` | Claim Processing; Claim Approval | Pending Claim | - | - |
| `/ClaimRegister/Index2` | Claim Processing; Claim Reversal | Fund type, Pending Claim | - | - |
| `/ClaimRegister/PersonelClaim` | Claim Processing; Claim Report | Fund type, Service Number | - | - |
| `/ClaimType/Index` | Claim Processing; Claim Application | Fund type, Service Number | - | - |
| `/ClaimType/Index2` | Claim Process; Claim Application Upload | - | - | Upload |
| `/ClaimType/claimreport` | Claim Processing; Claim Report By Personnel | Service Number, Fund type | - | Submit |
| `/ClaimType/Index3` | Claim Process; Claim Application Approval | BatchNo, Beneficiary | - | Continue |
| `/ClaimType/claimReportByDate` | Claim Processing; Claim Report By date | Status, startdate, enddate | - | Print |

## Navip

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/Navips/Index` | Payperrank; Navip | Service Number, Rank/Rate/Title, Beneficiary, Bank Name, Account Number | Service Number, Name, Employment Date, Current Rank | Submit |
| `/Navips/Index2` | Payperrank; Navip | Service Number, Rank/Rate/Title, Beneficiary, Bank Name, Account Number | Service Number, Name, Employment Date, Current Rank | Submit |
| `/Navips/NavipReport` | Report; List | Batch | - | Continue |
| `/Navips/NavipReportByDate` | Claim Processing; Navip Claim Report By date | startdate, enddate | - | Print |

## Investment

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/InvestRegisterMvc/Index` | Investment Register--Money Market; Create Investment Register--Money Market | Date, Deposit Bank, Voucher, Remark, Amount, DueDate, Tenure, Interest Rate, MaturingDate, cheque No, Matured Amount, Receiving Bank, Stock, Transaction Type, From Date:, To Date: | Issuance Bank, Voucher, Description, Amount, Date, DueDate, InvestmentType, Matured Amt, Matured Date, Interest, Tenure | Submit, Print |
| `/InvestRegisterMvc/capitalmarket` | Investment Register--Capital Market; Create Investment Capital Market | Date, Company, Registrar, Voucher, Remark, Amount, Unit | Company, Registra, Voucher, Description, Amount, Date, Unit | Submit, Print |
| `/InvestRegisterMvc/outstanding` | OutStanding Investment | From Date:, To Date: | Issuance Bank, Voucher, Description, Amount, Date, DueDate, InvestmentType, Matured Amt, Matured Date, Interest, Tenure | Print |
| `/InvestRegisterMvc/listofinvestment` | OutStanding Investment | - | Company, Registra, Voucher, Description, Amount, Date, Unit | Print |
| `/Stocks/Index` | Change Svc; Upload Change Svc; Stock List | Code, Description | Code, Description | Submit, Print, Edit, Delete |

## Accounts and periods

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/MainAccount/ViewMainAccount` | Main Account; Create Main Account; Main Account List | Type of Account, Description, Short Name, Sub Type, Balance Sheet, Preferred Code | Code, Description, BalanceSheet, Sub Type, Action | Submit, Print, Edit, Delete |
| `/Subsidiary/ViewSubsidiary` | Chart of Account; Create Chart of Account; Chart of Account List | Main Account, Description, Sub Type, Balance Sheet | Account Code, Main Account, Description, BalanceSheet, Sub Type | Submit, Print, Edit, Delete |
| `/BalanceSheet/ViewFinancial` | Balance Sheet; Create Balance Sheet; Balance Sheet List | Balance Sheet Code, Description | Code, Description | Submit, Print, Edit, Delete |
| `/FundType/ViewFundType` | Fund Type; Create Fund Type; Fund Type List | Code, Description, Start Date, Processing Month, Processing Year, Income Account, Interest Account, Fund Account, NHQ Trustee Account | Code, Description, Start Date, Processing Month, Processing Year | Submit, Print, Edit, Delete |
| `/TrialBalanceUpload/Index` | Open Balance Upload; Open Balance Application Upload | - | - | Upload |
| `/MonthEndProcessing/monthend` | Month End Processing | - | - | Month End |
| `/MonthEndProcessing/Yearend` | Year End Processing | - | - | Update Year |

## Reports

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/TrialbalanceReport/Index` | Report; Trial balance | Indicator, Year, Main Account | - | submit |
| `/BalsheetReport/trialbalance` | Report; Trial Balance Report | Period | - | Continue |
| `/BalsheetReport/maintrialbalance` | Report; Main Trial Balance Report | Period | - | Continue |
| `/BalsheetReport/Index` | Report; Balsheet Report | Period | - | Continue |
| `/BalsheetReport/suplusanddeficit` | Report; Surplus & Deficit Report | Period | - | Continue |
| `/BalsheetReport/balancesheetsandd` | Report; BalanceSheet Report | Period | - | Continue |
| `/SuplusReport/Index` | Report; Suplus/Deficit Report | Period | - | Continue |
| `/AuditTrail/Index` | Report; Audit Trail | Account, Enter Year | - | Continue |

## Administration

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/User/Index` | User; Add User | Search:, Email, Username, First Name, Last Name, Password, Confirm Pasword, Active, Roles | - | Add User, Deactivate, Cancel, Save |
| `/Role/Index` | Roles; Add Roles | Search:, Name, Description, Menus, Active | - | Add Role, Deactivate, Cancel, Save |
| `/Menu/Index` | Edit Menu | Search:, Name, Code, Description, Controller, Action, Menus Group, Active | - | Add Menu, Deactivate, Cancel, Save |

## School

| Page | Headings | Fields | Columns | Buttons |
| --- | --- | --- | --- | --- |
| `/SRStudentRecord/Create` | Add Student | Reg Number, SurName, FirstName, MiddleName, Parent Name, Parental Status, Guardian Name, Age, Sex, Email, PhoneNumber, Class, School, Class Category, Status, Enrolment Date | - | Submit |
| `/SRStudentRecord/studentupload` | Student Batch Upload | - | - | Upload |
| `/SRStudentRecord/ViewStudent` | - | School | - | Print |
| `/SRStudentRecord/OldStudent` | Old Student List | Student Number / Name | Registration Number, Full Name, Parent Name, Gender, Age, Class, School, Update | Print |
| `/SRPaymentRecord/Index` | Generate Payment Proposal | School Name | - | Export to Pdf, Export to Excel |
| `/SRPaymentRecord/PaymentProposalupload` | Payment Proposal Upload | - | - | Proposal Upload |
| `/SRPaymentRecord/ViewDiscrepancyReport` | Discrepancy Report | Reg Number/Surname/Firstname | Registration Number, Full Name, School name, School city, School type, Amount | - |
| `/SRPaymentRecord/Index3` | Payment default report | Period | - | Export to Pdf, Export to Excel |
| `/SRPaymentRecord/Index2` | School Report | - | - | Export to Pdf, Export to Excel |
| `/SRClaimRecord/ClaimPayment` | ClaimPayment; Claim List | School Name | - | Export to Pdf, Export to Excel |
| `/SRClaimRecord/InitiateClaim` | Student Cliam Initiation | Student Number | - | Print |
| `/SRClaimRecord/CliamUpload` | Student Claim Batch Upload | - | - | Upload |
| `/SRClaimRecord/CliamReinUpload` | Claim Payment Batch Upload | - | - | Upload |
| `/SRClaimRecord/ClaimReimbursment` | Student Claim | School Name, Voucher Number | Registration Number, Full Name, Parent Name, Sex, Age, School Name, School Type, Class, Amount, School Fee | Update |
| `/SRClaimRecord/ClaimSummary` | Claim Summary | Registration Number | - | Export to Pdf |
| `/SRSchoolRecord/Index` | School Record; Add New School; School List | School Code, School Name, School Address, School State, School City | - | Submit, Export to Pdf, Export to Excel, Edit, Delete |
| `/SRSchoolFee/Create` | Add New School Fee; School Fee List | School Session, Term, School Fee, Class Category, Parental Status, Type | - | Submit, Export to PDF, Export to Excel, Edit, Delete |
| `/SRParentRecord/Index2` | Add New Guardian; Guardian List | Name | Full Name, Adress, Phone Number, Email, Work Class, Update | Print |
| `/SRSchoolReport/NominalRoll` | Student Nominal Roll | School Name, Class, Status, Parential Status, Sort By | Registration Number, Full Name, Parent Name, Gender, Age, School Name, School Type, Class | Export to Pdf, Export to Excel |
| `/SRSchoolReport/ClaimPaySummary` | Claim/Payment Summary | Student Registration Number | - | Export to Pdf |

## Not opened

These gave an error in the test copy (cause not looked into): `/LoanDisc/LoanrepaymentByType`, `/LoanDisc/loadLoanDisc`, `/ContrDisc/variance`, `/ContrDisc/Discrepancy`, `/TrialbalanceReport/getReportByYear`, `/SRPaymentRecord/UpdatePaymentProposal`, `/SRSesssion/term`, `/SRSesssion/session`, `/SRParentRecord/Index`, `/Home/SchoolHome`. Their labels are in the old code.

Fields that appear only after a search or a choice are not listed; the other pages of this folder have them.
