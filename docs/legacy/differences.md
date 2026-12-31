# What the plan waits for: keep, rename, change, add

Every item found by the map, per module, with its evidence and size. **S** is hours, **M** is about a day, **L** is several days of build work; the sizes are rough judgements, not measured. 'Keep' means the officers keep the feature; it is still rebuilt. Nothing here drops a feature: anything proposed to be left out is listed under its module as waiting for the owner.

Paths: `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`, `P:` = the payroll repository, `Vue/` = `W/wwwroot/Vue/components/`, `API/` = `W/Controllers/Api/StudentInsurance/` (school). A file named without a folder is the one cited in the module's map file. "§" and "plan" point to `docs/PLAN.md`.

## 1. Totals

| Module | Package | Keep | Rename | Change | Add | S | M | L | All |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Accounts and ledger | WP4, WP10 | 13 | 6 | 25 | 10 | 25 | 26 | 3 | 54 |
| Members, contributions and static tables | WP5 | 10 | 5 | 16 | 7 | 21 | 13 | 4 | 38 |
| Payroll link (replaces the Excel feeds) | WP6 | 3 | 3 | 5 | 7 | 7 | 8 | 3 | 18 |
| Loans | WP7 | 15 | 3 | 20 | 6 | 19 | 22 | 3 | 44 |
| Claims, NAVIP and investments | WP8, WP10 | 12 | 6 | 25 | 7 | 24 | 22 | 4 | 50 |
| School | WP9 | 14 | 7 | 25 | 8 | 26 | 25 | 3 | 54 |
| System administration | WP1, WP1S, WP4 | 7 | 4 | 13 | 4 | 22 | 6 | 0 | 28 |
| **All** | | **74** | **34** | **129** | **49** | **144** | **122** | **20** | **286** |

## 2. What the map found that changes the plan

1. **The old system can be used without signing in, and its code is public.** No API controller and no user-administration action checks who is calling; an anonymous request can create an administrator or call the posting functions (`W/Controllers/UserController.cs:16`; `W/Startup.cs:146-152`; [system-admin.md](system-admin.md) sections 0 and 1). It moves money until the change-over. This is for the owner now, not for a later package. Whether the live copy is reachable from outside was not checked.
2. **Old balances cannot be trusted as they stand.** Entering a loan application sets the member's loan account balance to zero (`W/Controllers/Api/Transaction/LoanRegisterController.cs:188-193, :229`); the opening balance upload empties the ledger before reading the file (`W/Controllers/TrialBalanceUploadController.cs:85-107`); document lines post one at a time with no transaction. WP11 must rebuild balances from history and expect differences from the old trial balance that someone has to settle.
3. **There are two fund tables** and only one has a screen: `pf_Funds` (edited) and `npffundType` (read at sign-in, holds the processing month and document numbers) (`W/Controllers/AuthenticationController.cs:60-73`; [static-tables.md](static-tables.md)). The import has to reconcile them.
4. **Approval, closed periods, roles and an audit trail do not exist in the old system.** Every one is new work and each needs the owner to say who may do what. The old "Audit Trail" page is an account history printout.
5. **Member accounts carry the service number inside the account code**, the number has no format rule or uniqueness, and the change-of-number upload does not work (`W/Services/ChangeUpload.cs:31-39`). The new accounts should hang on the member's id.
6. **The money rules of month-end, year-end, contributions, repayments, loan payment, claims, NAVIP and most school steps are not in the code.** 60 procedures hold them ([sql/procedures.md](sql/procedures.md)). Demos can be designed without them; WP4 to WP10 cannot finish their posting rules without the script or the owner's answer.
7. **Payroll publishes less than the plan's comparison assumes.** The totals available are net pay and staff count per database and month; there are none per pay code. An IPPIS line for a person payroll cannot find is only counted, and an amount written `"1,234.50"` is stored as 1 ([payroll.md](payroll.md) sections 10 and 11). "Compare with payroll's own totals" (plan section 5) needs to be restated, and the IPPIS total per code asked for.
8. **A source key of fund, source, class and period is not enough on its own.** A member moved between payroll classes can have lines in two class databases ([payroll.md](payroll.md) section 12); a key per member line is needed as well.
9. **Parts of the old school module do not work as written** (parent, guardian, school and fee editing; the reimbursement upload), and the termly charge and claim sum are fixed in the code (`W/Services/PaymentRecordService.cs:134-141`; `W/Services/ClaimRecordUpload.cs:49-52`). No school code names an account or a fund. WP9 is a redesign with the accounts side still to be established, not a copy.
10. **Some claim figures may have been wrong.** The loan deduction on a claim reads other members' loans of one status because of an operator precedence fault (`C/Repositories/ClaimTypeRepository.cs:200`), and the claim column `interest` holds three different things ([claims-navip.md](claims-navip.md)).

## 3. Per module

### 3.1 Accounts and ledger

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Account shape: 4-character main code, hyphen, serial; member account = control account main code + service number | `Vue/ChartofAccount/ChartofAccountComponent.vue:149`; `W/Services/ProcesUpload.cs:216` | §6; needed for import and for officers to recognise codes |
| S | Class from the first digit of the main code (1 assets to 5 expenses) | `Vue/MainAccount/MainAccountComponent.vue:91-95` | §6; store the class as a column, set from the digit |
| S | Balance = opening + debits - credits, debit positive | `C/Repositories/SurplusRepository.cs:32` | §4 rule 9 |
| S | Main account carries sub type and balance sheet line; chart accounts inherit them | `Vue/ChartofAccount/ChartofAccountComponent.vue:155-157` | §6 |
| S | Next serial proposed under the chosen main account | `Vue/ChartofAccount/ChartofAccountComponent.vue:141-153` | allocate on the server |
| M | Three document kinds (receipt, journal, payment) on one entry screen with lines of account, debit, credit, remarks | `Vue/CaptureFinancialDocument/CaptureFinancialDocumentComponent.vue:12-63` | §4, WP4 |
| S | Document number prefixes R, J, P with a running serial per fund | same `:248-305` | §4 rule 4 |
| S | Save only when the document balances | same `:42` | §4 rule 2, also on the server |
| S | Document enquiry by number, and view by batch | `Vue/CaptureFinancialDocument/ViewFinancialDocument.vue:18-22`; `ViewFinancialDocumentByBatch.vue:64-71` | add search and paging |
| S | Three trial balance choices: main ledger, subsidiary ledger, one main account | `Vue/TrialBalanceReport/AccountBalanceComponent.vue:70` | §6 |
| S | Surplus and deficit: income and expense by main account under balance sheet lines with subtotals | `W/Views/SuplusReport/SurplusReport.cshtml:29-54` | §6, WP10 |
| S | Excel as well as PDF for trial balance and balance sheet | `W/Controllers/BalsheetReportController.cs:77-96`, `:149-168`, `:421-440` | §3 |
| M | Opening balance upload with a list of rejected rows returned to the officer | `W/Controllers/TrialBalanceUploadController.cs:148-164` | WP11; see Change |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | "Subsidiary" / "Chart" page | `W/Controllers/SubsidiaryController.cs:21` | "Chart of accounts" |
| S | "Balance Sheet" set-up (code and name of a line) | `W/Controllers/BalanceSheetController.cs:20` | "Balance sheet lines" |
| S | "Balsheet Report", "Suplus/Deficit Report" | `W/Views/BalsheetReport/Index.cshtml:23`; `W/Views/SuplusReport/Index.cshtml:22` | correct spelling |
| S | "Payment Capture" / "Capture Loan" heading on the document screen | `W/Views/CaptureFinancial/captureDoc.cshtml` | "Receipts, payments and journals" |
| S | "Open Balance Upload" / "Loan Balance" | `W/Views/TrialBalanceUpload/Index.cshtml:8`, `:13` | "Opening balances" |
| S | "RETRICTED" on printouts | `W/Views/TrialbalanceReport/ReportPage.cshtml:9` | "RESTRICTED" |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| L | Posting line by line through procedures, no transaction, no server checks | `W/Controllers/Api/Transaction/FinancialDocController.cs:55-146` | §4 rules 1-3: one posting engine |
| M | Floating-point amounts in the browser | `Vue/CaptureFinancialDocument/CaptureFinancialDocumentComponent.vue:199-211` | §4 rule 7 |
| M | Document number made in the browser, year part never changes | same `:248-305`; `FinancialDocController.cs:120-137` | allocate inside the posting transaction; decide yearly restart |
| M | Fund taken from the request body | `FinancialDocController.cs:76` | §10: fund from the signed-in session |
| M | Reversal on a GET, hidden only in the browser | `FinancialDocController.cs:161-181`; `ViewFinancialDocumentReversal.vue:79-87` | §4 rule 5: linked opposite entry, once, with reason |
| M | Creating a loan application zeroes the member's ledger row | `W/Controllers/Api/Transaction/LoanRegisterController.cs:188-193`, `:219` | §4 rules 5 and 9: never overwrite balances |
| L | Opening balance upload empties the ledger first, no balance check, no transaction, skips unknown codes | `W/Controllers/TrialBalanceUploadController.cs:85-134`; `W/Services/TrialBalanceUpload.cs:30-93` | §4 rules 2-5: validate whole file, preview, refuse unbalanced, post once |
| S | Upload layout: batch number column required by code, absent from the sample | `TrialBalanceUploadController.cs:77`, `:129` | publish one template that matches |
| M | Month-end: one button, no checks, second hidden trigger | `W/Controllers/MonthEndProcessingController.cs:31-51`; `W/Views/Rank/CreateRank.cshtml:26-31` | §4 rules 6, 8, 10; period named and confirmed |
| M | Year-end: one button | `MonthEndProcessingController.cs:60-80` | §4; WP10 |
| M | Two fund tables | `W/Controllers/Api/ReferenceTable/FundTypeController.cs:70-124`; `W/Controllers/AuthenticationController.cs:60-73` | one funds table; screen edits the one posting uses |
| S | Fund screen has no profit account and saves the interest account twice; start date replaced by today | `FundTypeController.cs:86`, `:111-112`; `Vue/FundType/CreateFundTypeComponent.vue:10-72` | all accounts editable |
| M | Deletes by GET with no in-use check or confirmation | API BalanceSheet `:74-83`, MainAccount `:71-80`, ChartofAccount `:21-31`, FundType `:34-45` | refuse delete when used; confirm; audit |
| S | Main code numbering fails after the second code of a type | `Vue/MainAccount/MainAccountComponent.vue:146-161`; `C/Repositories/MainAccountRepository.cs:28-31` | server allocates next free code |
| S | Changing a main account leaves chart accounts with old sub type and line | `W/Controllers/Api/ReferenceTable/MainAccountController.cs:106-128` | read them through the main account |
| S | Account codes not unique in the database | `W/Data/ApplicationDbContext.cs:138-144` | unique per code; ledger unique per fund and account |
| M | Lists and pickers hide member accounts and broken links | `C/Repositories/ChartRepository.cs:74-77`, `:99-102` | search picker over all postable accounts |
| S | Ten rows per page; other lists unpaged | `W/Controllers/Api/ReferenceTable/ChartofAccountController.cs:38` | §3: 25 rows from the server |
| M | Prior-year trial balance always empty; year typed by hand | `W/Controllers/TrialbalanceReportController.cs:81`; `C/Repositories/TrialBalanceReportRepository.cs:137` | choose a period (YYYYMM); computed from the journal |
| M | Balance sheet report: control total always 0, columns misaligned on negatives | `W/Views/BalsheetReport/BalsheetReport.cshtml:102-151` | §4 rule 9; totals from the server |
| M | Balance sheet with surplus prints no class totals or surplus line | `W/Views/BalsheetReport/BalsheetReport_surplusndeficit.cshtml:36-80` | WP10 |
| S | Surplus report form posts to a controller that does not exist | `W/Views/SuplusReport/Index.cshtml:28` | one surplus and deficit report |
| M | Reports and look-ups mix funds | `C/Repositories/SurplusRepository.cs:215-277`, `:20-65`; `C/Repositories/FinancialDocRepo.cs:27-71` | every query filtered by fund |
| S | Printouts name no fund, period or signatories; headings fixed in code | `W/Views/TrialbalanceReport/ReportPage.cshtml:10-15` | §3: Handlebars to PDF, preview; fund and period shown |
| S | Account history: no balance, all funds, dates sorted as text | `W/Services/AccountHistoryService.cs:20-40`; `C/Repositories/AccountHistoryRepository.cs:21-24` | ledger enquiry with opening and running balance |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| L | Second officer approves documents, reversals, opening balances, period close | none; `FinancialDocController.cs:55-146` | §4 rule 8 |
| M | Accounting periods with open and closed status | none; `FinancialDocController.cs:80` takes any date | §4 rules 6 and 10 |
| M | Unique source key so a submission cannot post twice | `FinancialDocController.cs:55-146` | §4 rule 4 |
| M | Roles on every accounts route | `W/AuditService/SessionExpire.cs:7-19` | §3, §10 |
| M | Audit row for each posting and set-up change | none in C# | §4 rule 3 |
| M | Ledger rebuild and history-to-balance check | none | §4 rule 9 |
| M | Way to post to a member's account from a receipt, payment or journal | `ChartRepository.cs:74-77` excludes them | §3 member search select |
| M | Member account follows the person when the service number changes | `W/Services/ChangeUpload.cs:29-41` | key member accounts on the person id, show the service number |
| M | Printed receipt, payment voucher and journal voucher | none found | §3 printouts; confirm with owner |
| M | Trial balance, balance sheet, surplus for any closed period | `BalsheetReportController.cs:75`, `:419` | §6 |

### 3.2 Members, contributions and static tables

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Member register: service number, rank, names, sex, birth date, address, phone, e-mail, bank, account number, date joined, date left | `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:31-110` | Plan 6, Members |
| S | Active and in-active lists; a member with a leaving date is in-active | `C/Repositories/PersonRepo.cs:33-35`; `W/Controllers/Api/ReferenceTable/PersonController.cs:44-49` | Two tabs of one page (25 rows, server side) |
| S | Member register shared by all funds | `C/Entities/Person.cs:25-26` | Plan 3.10 |
| M | Contribution amounts per fund and rank, one screen and a report | `W/Controllers/NpfContributionController.cs:25-42`; `W/Views/NpfContribution/Contribution.cshtml:10-94` | Plan 6, Contributions |
| M | Monthly comparison: expected, received, difference, change from last month, then post | `W/Controllers/ContrDiscController.cs:46-120,247-276` | Plan 5 (compare totals, list short and over, approve, post) |
| M | Three printouts: contribution list, variance, discrepancy | `W/Controllers/ContrDiscController.cs:278-298` | Handlebars to PDF (plan 3.9) |
| S | Change of service number by file (old, new, rank) | `W/Controllers/PersonController.cs:314-323` | Keep the feature; make it work (see Change) |
| S | Upload of members by file | `W/Controllers/PersonController.cs:89-102` | Keep, unless the owner says payroll replaces it (question) |
| S | Contribution amount upload (service number, amount) | `W/Controllers/ContrDiscController.cs:357-362`; `wwwroot/uploads/loanDisc.xlsx` headings | Question: the payroll link may replace it (plan 5) |
| S | Pension fund rate per fund | `W/Controllers/Api/ReferenceTable/PFfundRateController.cs:40-81` | Static Tables |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | "Personnel" / "Personels" to "Members" | `W/Views/Person/ViewPerson.cshtml:4,22` | Plan 6 |
| S | "Payperrank" / "Pay Per-Rank" to "Contribution rates" | `W/Views/NpfContribution/Index.cshtml:22,43` |  |
| S | "Extact Pay" / "Exact Pay" to "Amount received" | `W/Views/ContrDisc/Update.cshtml:45`; `W/Views/ContrDisc/Discrepancy.cshtml:46` |  |
| S | "External Loan", "Loan Discrepancy" headings on contribution printouts | `W/Views/ContrDisc/LoanDiscrepancyReport.cshtml:19-20` | "Amount received", "Difference" |
| S | "Change Svc" to "Change of service number" | `W/Views/Person/UploadChangeSvc.cshtml:3` |  |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Sign-in, role and server-side permission on every member, contribution and table request | `W/AuditService/SessionExpire.cs:9-18`; `W/Controllers/Api/ReferenceTable/PersonController.cs:11` | Plan 6, System Administration |
| M | Service number: one normal form, unique, trimmed, checked everywhere | `W/Controllers/Api/ReferenceTable/PersonController.cs:115-121`; `C/Repositories/PersonRepo.cs:142` | Format to be confirmed (question) |
| L | Change of service number: really works; keeps history; member accounts follow by member id, not by re-reading the number out of a code | `W/Services/ChangeUpload.cs:31-39`; `W/Services/ProcessLoanDiscUpload.cs:201` | Account links by member id; two-person approval |
| M | Edit saves every field shown, including rank, birth date, account number, bank, phone; keep who changed what | `W/Controllers/Api/ReferenceTable/PersonController.cs:196-205`; `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:275-276` | Audit trail |
| S | Lists show surname, are ordered, and page correctly | `W/wwwroot/Vue/components/Person/ListPersonComponent.vue:34`; `W/Controllers/Api/ReferenceTable/PersonController.cs:28` | 25 rows from the server (plan 3.9) |
| S | Member found by search select | `W/Controllers/Api/ReferenceTable/PersonController.cs:83-101` | After 2 characters, 10 at a time (plan 3.10) |
| M | Member upload: all columns saved, every row checked and reported, all or nothing, duplicates listed | `W/Services/PersonUpload.cs:31-44`; `W/Controllers/PersonController.cs:187-211`; `W/Views/Person/PersonUpload.cshtml:22-23` | Preview then confirm |
| S | No member created silently by loan or claim upload; unmatched rows are listed | `W/Services/ProcesUpload.cs:42-58`; `W/Services/ClaimProcessUpload.cs:59-75` | Plan 5 "never silently dropped" (confirm with owner) |
| M | Contribution rates: effective date and history, approval, validated amounts, no columns zeroed, linked to rank by key not by position | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs:54-99`; `C/Repositories/ClaimTypeRepository.cs:68-121` | Rate table with one row per fund, rank and start month |
| L | Contribution run: a numbered run per fund and period (`YYYYMM`), no shared work table, nothing recalculated on opening a page | `C/Entities/npf_contrdisc.cs`; `W/Controllers/ContrDiscController.cs:46-120` | Plan 4.4, 4.10, 5 |
| L | Posting through the posting engine only: balanced, one transaction, unique source key, approval by a second person, closed months refused, reversal instead of edit or delete | `W/Controllers/ContrDiscController.cs:144-276,299-305` | Plan 4.1-4.8. Accounts to be confirmed from the database script (plan 4.12) |
| S | Upload: heading `SVC_NO` accepted, unknown members listed, fund taken from the sign-in, control total shown | `W/Controllers/ContrDiscController.cs:362-381,405`; `W/Services/ProcessLoanDiscUpload.cs:199-225` |  |
| S | Money as exact decimals; no text amount boxes without checks | `W/wwwroot/Vue/components/NPFContribution/CreateContributionComponent.vue:142-151` | Plan 4.7 |
| S | Delete of reference rows: refused when in use; never on GET | `W/Controllers/Api/ReferenceTable/BalanceSheetController.cs:74-82`; `W/Controllers/Api/ReferenceTable/StockController.cs:74-82` | Every table page |
| M | One fund table | `W/Controllers/AuthenticationController.cs:60-73`; `W/Controllers/Api/ReferenceTable/FundTypeController.cs:106-118` | Funds page is the only source |
| S | Account serial width the same everywhere (4 against 5 digits) | `W/wwwroot/Vue/components/ChartofAccount/ChartofAccountComponent.vue:149`; `W/wwwroot/Vue/components/LoanRegister/CreateLoanRegisterComponent.vue:241` | Chart rules (accounts area) |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Beneficiary screen: add, edit, relationship, proportion with a 100 per cent check | `W/Views/Beneficiary/Create.cshtml:11`; `W/Controllers/Api/ReferenceTable/BeneficiaryController.cs:28-41` | Plan 6 |
| M | Ranks page (with a stable order number) | `W/Views/Rank/CreateRank.cshtml:21-31` | Static Tables |
| S | Relationships page | `W/Views/Relationship/CreateRelationship.cshtml:19-20` | Static Tables |
| S | Banks and branches page | `W/Controllers/Api/ReferenceTable/BankController.cs:19-23` | Static Tables |
| S | Pages for account sub types, account types, loan states, companies, states, local government areas, classes, where still needed | `static-tables.md` section 1 | Static Tables, with their area packages |
| L | Contributions from payroll (Navy and IPPIS), pay codes set on a screen | none | Plan 5 |
| M | Member statement of contributions per fund | `W/Services/LedgerService.cs:67-105` (only inside discharge calculation) | Confirm it is wanted |

#### Waiting for the owner

Nothing is proposed for removal. The two unreachable actions (`contrledgerupdate`, `GenContributionPost`) and the pages listed
in `members.md` section 7 are asked in section 4.

### 3.3 Payroll link (replaces the Excel feeds)

#### Keep

| Size | What | Evidence | New system (plan section, or note) |
|---|---|---|---|
| S | Payroll class (six classes) as the unit of a monthly take | `P:vendor/navy-payslip-sync-0.1.4.tgz` `package/shared/manifest.js:33-46` | Plan 4 rule 4 source key: fund, source, class, period |
| S | Each payroll line says whether it is the Navy’s or IPPIS’s (one month for a class since 30/12/2026) | `P:routes/user-dashboard/payslips/userpayslip.js:160` | Plan 5 |
| S | Pay code identified by the payroll code itself | `P:routes/refrence-tables/payelements.js:40` | Plan 5 mapping screen |

#### Rename

| Size | What | Evidence | New system (plan section, or note) |
|---|---|---|---|
| S | `bpm`, `bpc`, `bp`, `bpa` shown as amount, prefix, description, category | `P:routes/utilities/ippis-payment.js:485-497` | Use plain words on screens |
| S | `ord`, `mth`, `sun` shown as year, month, payroll stage | `P:routes/administration/monthendProcessing.js:22-25` |  |
| S | Class keys shown by the class name from payroll, not `ratingsA` and so on | `P:services/sync/db.js:37-44` |  |

#### Change

| Size | What | Evidence | New system (plan section, or note) |
|---|---|---|---|
| L | Credits come from payroll's published figures, not typed or uploaded sheets | `P:services/sync/publication.service.js:21-50` | Plan 1 and 5 |
| M | Only closed and published months are taken; rows present but unpublished are ignored | `P:services/sync/run.service.js:298-316` | Plan 5; question P1 |
| M | Unmapped code or unknown service number is listed with its amount, never dropped | `P:routes/utilities/ippis-payment.js:445-456` | Plan 5 |
| M | Amounts read and held exactly | `P:config/adapters/mysql-adapter.js:86` | Plan 4 rule 7 |
| M | A take posts once, all or nothing, and is corrected only by reversal | `P:routes/utilities/ippis-payment.js:358-363` | Plan 4 rules 3 to 5 |

#### Add

| Size | What | Evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Screen to map each payroll code to a fund and a contribution or loan type | none | Plan 5 |
| L | Take screen: per class and period, matched, unmatched, short, over, approve | none | Plan 5 |
| M | Entry of the IPPIS total paid (per code if possible) and the gap | `P:routes/utilities/ippis-payment.js:440-448` | Plan 5 |
| L | Optional comparison of the IPPIS file line by line (needs question P3) | none | Proposal |
| M | Stored copy of what was taken, with publication identifiers, and a re-check that reports later changes | `P:services/sync/golive.service.js:91-129` | Proposal |
| M | Former service numbers for each member | `P:routes/administration/changeregNo.js:205-290` | Members module |
| S | Guard against the same member line arriving from two class databases | `P:routes/administration/payrollclassChange.js:224-225` | Plan 4 rule 4 needs a line-level key as well |

### 3.4 Loans

In this module "LR" = `W/Controllers/LoanRegisterController.cs`, "API" = `W/Controllers/Api/Transaction/LoanRegisterController.cs`, "LD" = `W/Controllers/LoanDiscController.cs`.

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Loan type: code, description, fund, months, rate, loan, interest, income and trustee accounts | `C/Entities/Pf_loanType.cs:16-31` | §6 Loans, static data |
| S | Dated history of interest rates per loan type | `W/Controllers/Api/ReferenceTable/LoanTypeController.cs:163-215` | Which computations use it: question LN3 |
| M | Loan limit per loan type and rank | `W/Controllers/Api/ReferenceTable/LoanPerRankController.cs:40-100` | One row per type and rank, not 22 columns |
| S | Eligibility tests: months equal the type's, amount within the rank limit; reasons recorded | API `:208-226`; `W/Services/ProcesUpload.cs:84-103` |  |
| M | Batches of applications, approved and paid together | API `:94-122`; LR `:607-615` |  |
| M | Application upload for opening or bulk entry (same columns) | LR `:96-112` | §1 says payroll replaces uploads for credits, not applications |
| S | Member loan account per loan type (loan account prefix + service number) | API `:187` | Through the posting engine |
| M | Loan schedule for a member | `C/Repositories/LoanScheduleRepository.cs:75-100` | Export; figures from the loan itself |
| M | Repayment card printout | `W/Views/LoanRegister/LoanRepaymentReport.cshtml` | §3.9 Handlebars to PDF |
| M | Receivable (repayment status) list per batch and type, with "only outstanding", PDF and spreadsheet | LR `:641-740` | From posted amounts |
| S | Batch list and register report by status and date | LR `:301-342` |  |
| M | Loan summary per batch for a year, and list of loans behind or ahead | LR `:752-840` | From posted amounts |
| S | Loan position per loan account | `W/Controllers/LoanPositionController.cs:38-50` | Signed balance from the journal |
| M | Loan enquiry with account history | `W/wwwroot/Vue/components/LoanRegister/LoanEnquiryComponent.vue:54-84` |  |
| S | Loan type and rank limit printouts | `W/Controllers/LoanTypeController.cs:27-32`; `LoanPerRankController.cs:32-44` |  |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | "Loan Disc" / "Loan Repayment Generated" pages become "Monthly repayments" | `W/Views/LoanDisc/loadLoanDisc.cshtml:4`; `Loanrepayment.cshtml:9` |  |
| S | "Loan PerRank" to "Loan limits by rank"; "Review Loan Type" to "Interest rate history" | `W/Views/LoanPerRank/Index.cshtml:21`; `W/Views/LoanType/ReviewLoanType.cshtml` |  |
| S | Spellings: RETRICTED, Paymanet, INTREST, Receiveable, Shedule | `W/Views/LoanPosition/LoansummaryReport.cshtml:26`; `LoanRepaymentReport.cshtml:29`; LR `:380` | See terms |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Applying must never change a balance; real outstanding-loan test from the journal | API `:187-201, :229` | §4.1; rule itself is a question |
| M | Member picked by the search select | `CreateLoanRegisterComponent.vue:19-23` | §3.10 |
| M | Status is a fixed set with allowed transitions checked on the server; client never sends a status | API `:223-229, :239-266, :381-408, :454-478` | §4.3 |
| M | Two people for approval, status change, reversal and repayment posting; role checks on every route | `W/Startup.cs:195`; no attribute in any API loan controller | §4.8 |
| S | Ineligible applications cannot be paid without an explicit, recorded decision | `W/Services/ProcesUpload.cs:103` | Question |
| L | Disbursement through the posting engine, balanced, in one transaction with the status change, with a unique key; funds check on the server | API `:327-380`; `LoanApproveUpdateComponet.vue:36` | §4.1-4.4 |
| M | Approval date, cheque number and date stored and used; bank picked from bank accounts | API `:341-343` | §4.6 |
| M | Exact amounts and one written rounding rule; last instalment takes the remainder | `C/Repositories/LoanScheduleRepository.cs:24-96` | §4.7, §4.11 |
| M | One interest rule, fixed on the loan at approval (rate, total, instalment stored) | section 9 of the map | §4.12; question |
| M | Schedule, card and reports use the amount lent and actual receipts, not the rank maximum and a month count | `LoanScheduleRepository.cs:29-81`; `C/Repositories/LoanRegisterRepository.cs:547-552` |  |
| L | Repayment posting: per period and source, preview with totals, approve, post once | LD `:532-554`; `UpdateRepayment.cshtml:38` | §4.4, §5 |
| M | Reversal as a linked opposite entry, once, open period; also for disbursement | API `:420-452` | §4.5, §4.6 |
| S | No delete of a paid loan; an unpaid application is cancelled, kept and audited | API `:123-143` | §4.5 |
| S | Batch download only downloads; "sent to CPO" is a separate action on the whole batch | LR `:352-418` | §4.3 |
| M | Upload: header and row checks, preview, all or nothing, refusal list; unknown members refused, not created; blank dates reported by row | LR `:113-278`; `ProcesUpload.cs:42-58, :119, :135` | §4.3; question on creating members |
| S | Months and periods as `YYYYMM` | `W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs:50`; LD `:315, :397` | §4.10 |
| M | Lists of 25 rows from the server; delete asks for confirmation | LD `:82-103`; `ViewLoanRegisterComponent.vue:104-106` | §3.9 |
| S | Printouts name the whole member, have totals; correct column headings; title from fund settings, not typed in | `W/Views/LoanRegister/LoanRegisterReportPage.cshtml:37`; `ViewLoanRegisterComponent.vue:28-29`; `LoansummaryReport.cshtml:12` |  |
| S | Loan type edits validate accounts and do not blank fields; type in use cannot be deleted; rate history editable | `LoanTypeController.cs:25-35, :105-134, :202` (API) |  |
| S | Summary counts each loan once and keeps batches with no receipts in the year | LR `:821-823, :841-897` |  |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| L | Repayments taken from Navy payroll and IPPIS, pay code matched to loan type, matched to loans, unmatched/short/over listed | upload only today: LD `:293-454` | §5 (WP6, then WP7) |
| M | Repayment schedule stored per loan, with paid and due per month | `loancount` only, `C/Entities/Pf_LoanRegister.cs:36` | Needed for section 5 matching |
| S | Automatic close when fully repaid; handling of over-payment | none in C# | Question |
| M | Audit row for every entry, approval, change and reversal | only `createdby` on uploads, `ProcesUpload.cs:123` | §4.3 |
| S | Closed-period refusal | none in C# | §4.6 |
| S | Signature blocks on approval and batch printouts | none in any loan template | Question |

#### Waiting for the owner

Approval upload (cannot update anything as coded), manual and uploaded external figures, variance and discrepancy pages, member status page with its second status list, `updatestatus`, `BatchApproveLoanRegister`: see section 4.

### 3.5 Claims, NAVIP and investments

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Claim register: member, claim type, date, contribution, interest/additions, loan deduction, amount due, beneficiary, bank, account, remark, batch, status | `C/Entities/Npf_ClaimRegister.cs:8-42` | WP8 |
| M | Dependant fund claim = amount for the member's rank, no addition, no loan deduction | `W/Controllers/Api/Claim/ClaimtypeController.cs:39-43` | Keep once the owner confirms |
| M | NAVIP claim shows contribution, outstanding loan and net amount before saving | `W/wwwroot/Vue/components/ClaimRegister/CreateClaimTypes.vue:38-58` | WP8 |
| M | Discharge calculation: contribution and loan balances of a member, with printout | `W/Services/LedgerService.cs:67-154`, `W/Views/ClaimRegister/ReportPage.cshtml:16-61` | §4: from ledger balances |
| S | View one member's claim | `W/Controllers/Api/Claim/ClaimtypeController.cs:61-68` |  |
| M | Claim printouts: one member, schedule by date and type, Excel | `W/Controllers/ClaimTypeController.cs:64-175` | §3: PDF with preview |
| M | NAVIP entry of promotion dates by rank, bank and beneficiary | `W/wwwroot/Vue/components/Navip/CalculateNavip.vue` | §3: dialog, member search |
| M | NAVIP schedules by batch and by date, Excel | `W/Controllers/NavipsController.cs:42-95` |  |
| M | Investment register for money market and capital market with their fields | `C/Entities/Pf_InvestRegister.cs:16-39` | WP10 |
| S | Stock code list | `W/Controllers/Api/ReferenceTable/StockController.cs:49-105` | WP10 |
| S | Fund rate list (fund, period, interest, rate) | `W/Controllers/Api/ReferenceTable/PFfundRateController.cs:40-84` | What uses it is a question |
| S | Investment printouts (money market, capital market) | `W/Controllers/InvestRegisterMvcController.cs:52-68` |  |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | Column `interest` on claims to "Addition (10%)"; `loan` to "Loan deduction" | `W/wwwroot/Vue/components/ClaimRegister/ClaimApproval.vue:33-38` |  |
| S | "Claim Application Approval" filter "Status" to "Claim type" | `W/Views/ClaimType/claimReportByDate.cshtml:38` |  |
| S | Titles "RETRICTED" to "RESTRICTED"; "Aplication Date" to "Application date" | `W/Views/ClaimType/ReportPage2.cshtml:9`, `W/wwwroot/Vue/components/ClaimRegister/CreateClaimComponent.vue:86` |  |
| S | "The Person has exited" to "A claim already exists for this member" | `W/Controllers/ClaimRegisterController.cs:168` |  |
| S | Page headings "Change Svc" (stocks) and "Main Account" (fund rates) | `W/Views/Stocks/Index.cshtml:3`, `W/Views/ViewPFFundRate/Index.cshtml:13` |  |
| S | "Registra" to "Registrar"; "Matured Date" to "Maturity date"; "OutStanding Investment" to what the list holds | `W/wwwroot/Vue/components/InvestRegister/ViewInvestmentCapital.vue:18`, `ViewInvestment.vue:36` |  |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Permission check on every claim, NAVIP and investment action | `W/Startup.cs:146-152`; API files have no attribute | §3, §4 |
| L | Approval: enterer cannot approve; approve by claim id, not member + type | `W/Controllers/Api/Claim/ClaimRegisterController.cs:136-164` | §4 two people |
| L | Claim payment posted by the posting engine, balanced, once, with audit row | procedure `npf_update_claim` | §4; rule **UNCONFIRMED** until the script is read |
| L | Reversal: linked opposite entry, once, reason recorded, closed periods respected | `W/Controllers/Api/Claim/ClaimRegisterController.cs:166-190` | §4 |
| M | Batch approval: only pending claims, all-or-nothing, each failure shown | `W/Controllers/ClaimTypeController.cs:197-228` | §4 |
| M | Server computes and re-checks every amount; browser values not trusted | `W/Controllers/Api/Claim/ClaimRegisterController.cs:48-77` | §4 |
| S | Save bank and account typed on the claim | `W/Controllers/Api/Claim/ClaimRegisterController.cs:66-77` |  |
| M | No claim created by a GET; discharge claim stores member id and type | `W/Controllers/ClaimRegisterController.cs:137-182` | §4 |
| M | Deduct only this member's running loans; define the statuses and the outstanding-loan formula (use the loan's ledger balance if the owner agrees) | `C/Repositories/ClaimTypeRepository.cs:192-218` | §4; blocker until confirmed |
| S | The 10% held as a named setting in its own money column; never a percentage and an amount in one field | `C/Repositories/ClaimTypeRepository.cs:170-172`, `C/Repositories/NavipRepository.cs:147`, `W/Controllers/ClaimRegisterController.cs:180` | §4 |
| M | Rank amount chosen by review date, all ranks, clear message when none | `C/Repositories/ClaimTypeRepository.cs:71-113` | §4 |
| M | Upload: template matching the columns, check all rows first, duplicates refused, no member created silently, status Pending, all-or-nothing | `W/Controllers/ClaimTypeController.cs:247-440`, `W/Services/ClaimProcessUpload.cs:59-115` | §3, §4 |
| S | Claim types chosen by a stored flag, not by description text or codes 10 and 20 | `W/Controllers/Api/Claim/ClaimtypeController.cs:32,39` |  |
| M | NAVIP save updates the member's one record; dates checked (order, not future) | `W/Controllers/Api/Transaction/NavipController.cs:79-106` |  |
| S | All rank positions can be entered; one ordering of R/Adm, V/Adm, Adm | `W/wwwroot/Vue/components/Navip/CalculateNavip.vue:352-368`, `NPFContribution/CreateContributionComponent.vue:123-136` | question |
| M | NAVIP schedule totals the batch printed only, rounded, with totals; 12% a named setting | `C/Repositories/NavipRepository.cs:118-130` | §4 |
| S | Correct titles (NAVIP schedule headed "Dependant Fund"; blank batch number); show real designation, not "Civilian" | `W/Views/ClaimType/ReportPage2.cshtml:11`, `C/Repositories/ClaimRepository.cs:92` |  |
| S | Printouts with totals and signature blocks; no failure on empty data | `W/Views/ClaimType/ReportPage3.cshtml:11` | §3; signatories are a question |
| S | Discharge printout shows a single contribution or loan line and names the member | `W/Views/ClaimRegister/ReportPage.cshtml:16,39` |  |
| S | Investment edits keep receiving bank, stock, transaction type and audit fields | `W/Controllers/Api/ReferenceTable/InvestRegisterController.cs:97-112,162-173` | §4 audit |
| S | Investment save reports failure; amounts, dates and rate validated; rate and tenure numeric | `W/Controllers/Api/ReferenceTable/InvestRegisterController.cs:74` | §4 |
| S | Investment report date filter is a real range; receiving bank printed | `C/Repositories/InvestmentRegisterRepository.cs:43-59` |  |
| S | Stock delete is not a GET; refused when in use | `W/Controllers/Api/ReferenceTable/StockController.cs:74-84` | §4 |
| S | Fund rates kept per period (history), not one row per fund | `W/Controllers/Api/ReferenceTable/PFfundRateController.cs:46-49` | confirm with owner |
| M | Lists paged on the server, 25 rows | `W/wwwroot/Vue/components/InvestRegister/ViewInvestment.vue:105-110` | §3 |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Claim list with filters and every status (pending, approved, reversed, rejected) | only drop-downs: `C/Repositories/ClaimRepository.cs:124-145` | §3 |
| S | Reject or cancel a pending claim; edit it with history | none in the C# | §4 |
| M | Audit row for create, change, approve, reverse, upload, NAVIP calculation | none in the C# | §4 |
| M | NAVIP calculation result shown on screen before any payment | `W/Controllers/Api/Transaction/NavipController.cs:97` returns only a message |  |
| L | Investment postings (placement, interest, maturity) through the posting engine, if the owner wants them | `W/Services/InvestRegisterServices.cs:21-32` posts nothing | §4; question first |
| M | Investment status (running, matured, liquidated, rolled over) and maturity list | `closecode` never set: `C/Entities/Pf_InvestRegister.cs:32` | question first |
| S | Automated tests for every money rule | none | §4 |

#### Waiting for the owner

Old pages that look broken or unused, to be listed as questions rather than dropped: `/ClaimType/Index4`, `/Navips/downloadnavip`, `/InvestmentRegister/*`, `/InvestRegisterMvc/outstanding` and `listofinvestment`, stock print.

### 3.6 School

Question numbers point to section 4.

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | School home page: strength per school, secondary and primary groups | `W/Views/Home/SchoolHome.cshtml:38,201` | Section 6; schools read from data |
| M | Student fields (registration number, names, sex, age, parent, guardian, parental status, class, school, class category, status, enrolment, exit date and reason) | `Vue/StudentRecord/AddOrUpdateRecord.vue:10-145` | Section 6; age or date of birth is question S16 |
| M | Existing and former student lists with search by name or number | `Vue/StudentRecord/ViewActiveStudent.vue:13-55` | Section 6 |
| S | Student list printout per school | `W/Views/SRStudentRecord/StudentRecordReport.cshtml:22-48` | Handlebars and Chromium (rule 9) |
| M | Nominal roll with filters (school, class, status, parental status), sort, PDF, Excel | `Vue/SchoolReports/StudentNominalRole.vue:8-65` | Section 6 |
| M | School fee table by session, term, category, parental status, day or boarding, with printout | `Vue/SchoolFee/CreateUpdateSchoolFee.vue:10-45` | Section 6 |
| M | Termly payment schedule, all or one school, PDF and Excel | `W/Controllers/SRPaymentRecordController.cs:41-78,152-193` | Section 6 |
| M | Payment upload (registration number, school, amount) with an error list | `W/Controllers/SRPaymentRecordController.cs:284-418` | Section 6; preview and approval under Change |
| S | Payment update blocked while discrepancies are open | `W/Controllers/SRPaymentRecordController.cs:233-234` | Keep the gate, check on the server |
| M | Defaulter list by period, PDF and Excel | `W/Controllers/SRPaymentRecordController.cs:80-150` | Section 6 |
| S | One claim per student | `W/Services/ClaimRecordUpload.cs:46`, `API/ClaimRecordApiController.cs:130-133` | Unique index; whether a second claim is ever allowed is question S4 |
| M | Claim status and student financial record (claim history, payment history), with printouts | `W/Controllers/SRSchoolReportController.cs:104-126` | Add the balance (Add table) |
| M | Claim payment report grouped by school | `W/Views/SRClaimRecord/ClaimReportpdf.cshtml:25-72` | Section 6 |
| S | School summary: strength and students on insurance, NNSS and NNPS with totals | `W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:24-87` | Section 6 |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | "Students Welfare" / "School Welfare Scheme" / "Welfare Schools Insurance Scheme": one name | `W/Views/Shared/_SchoolLayout.cshtml:209`; `W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:23-24` | official name: question S17 |
| S | "SchoolCode" upload column to "School" (it holds the name) | `W/Services/StudentUpload.cs:37` | Template heading |
| S | "Nominal Role" to "Nominal roll"; "Parential" to "Parental" | `_SchoolLayout.cshtml:175`; `StudentNominalRole.vue:30` |  |
| S | "Cliam Upload" to "Claim upload"; "Migreate" to "Start new term / session" | `_SchoolLayout.cshtml:113`; `W/Views/SRSesssion/term.cshtml:60` |  |
| S | "Payment Proposal" to "Payment schedule" (menu already says so) | `_SchoolLayout.cshtml:91`; `W/Views/SRPaymentRecord/PaymentProposal.cshtml:19` |  |
| S | "Print Discrepancy Report" to "Discrepancies" (the page acts, it does not print) | `_SchoolLayout.cshtml:97` |  |
| S | Reimbursement words: "Claim School Reimbursement", "Reimbursement Upload", "Claim Deduction" to one term each | `_SchoolLayout.cshtml:121,124`; `W/Services/ClaimRecordUpload.cs:103` | what each is: question S3 |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Sign-in and roles on every school page and API | no `[Authorize]`; `W/Startup.cs:146-151` | Staff accounts and roles (sections 6, 10) |
| L | Every money step posts only through the posting engine, balanced, in one transaction, in one fund, with a source key | procedures; `W/Services/ClaimRecordService.cs:119-127`, `W/Controllers/SRPaymentRecordController.cs:238` | Rules 1-4, 12; blocked until the script and answer on accounts (question F9) |
| L | Two-person approval: payment update, claim initiation, claim upload, fee deduction, reimbursement upload, new term and session | `W/Controllers/SRPaymentRecordController.cs:229-246`; `API/ClaimRecordApiController.cs:86-99,124-158` | Rule 8 |
| M | Reversal of payments, claims and deductions; no delete | `API/PaymentRecordApiController.cs:168-179`; `API/ClaimRecordApiController.cs:178-189` | Rule 5 |
| S | Closed months refuse school postings | no check anywhere | Rule 6 |
| M | Money as `DECIMAL(19,2)`; charge, claim sum and fee | `W/Data/ApplicationDbContext.cs:153-167`; `C/Entities/sr_SchoolFeeTB.cs:19` (no mapping) | Rule 7 |
| M | Termly charge (500 / 1,000) and claim sum (200,000 / 400,000) become dated settings, not code | `W/Services/PaymentRecordService.cs:134-141`; `W/Services/ClaimRecordUpload.cs:49-52` | Rule 12; current values: question S1 |
| M | Sessions and terms as fixed records; each school posting also carries its accounting month `YYYYMM` | `W/Views/SRSesssion/term.cshtml:41-50` | Rule 10 |
| M | New term / session: preview, checks, confirmation, once only, audit, logic in services | `W/Controllers/SRSesssionController.cs:27-56` | Rules 3, 4, 7 (no procedures); blocked on the script |
| M | One status list (Active, On claim, Inactive), set by events; status change saved with its date and reason | `API/StudenRecordApiController.cs:261-266`; `W/Services/StudentUpload.cs:56`; `W/Services/StudentRecordService.cs:60` |  |
| S | Parent, guardian and school picked with search select, not whole-list drop-downs | `Vue/StudentRecord/AddOrUpdateRecord.vue:45-63` | Rule 10 |
| S | 25 rows a page from the server, correct page offset and totals | `API/StudenRecordApiController.cs:43-46` | Rule 9 |
| M | Student upload: all headers checked, names resolved before saving, preview, row errors, all or nothing, parent and guardian handled | `W/Controllers/SRStudentRecordController.cs:149,249`; `W/Services/StudentUpload.cs:34-60` | Rule 3 |
| M | Payment upload: batch with period and term, duplicate and unknown-student checks, control total, preview; the exported schedule can be filled in and uploaded | `W/Controllers/SRPaymentRecordController.cs:320-387` | Rules 3, 4 |
| M | Discrepancy: show expected, paid and difference; resolve by correcting, accepting or marking default, with confirmation and reason | `Vue/PaymentProposal/PaymentProposalDiscrepancy.vue:18-36`; `API/PaymentRecordApiController.cs:149-158` | Rule 3; part payment: question S5 |
| S | Claim amount worked out on the server | `API/ClaimRecordApiController.cs:142` | Rules 1, 12 |
| M | Claim upload: template and reader agree (session, term), all checks before any save | `W/Controllers/SRClaimRecordController.cs:99-141` | Rule 3; whether the upload is still wanted: question S13 |
| S | Reimbursement upload: working screen | `W/Views/SRClaimRecord/CliamReinUpload.cshtml:27` | Preview and approval |
| M | Fee deduction: preview per student with total, voucher required, no state change on GET, once per school and term | `Vue/StudentClaim/ClaimReimbursment.vue:129-143` | Rules 4, 8 |
| S | Parent and guardian screens that add and edit; guardian list shows guardians | `Vue/ParentRecord/CreateUpdateParent.vue:44,170`; `Vue/ParentRecord/ViewGuardian.vue:88` | Adds in a dialog (rule 9) |
| S | School form: school type required, address saved, edit works, duplicate check on code and name | `Vue/SchoolRecord/CreateUpdateSchoolRecord.vue:23,139`; `API/SchoolRecordApiController.cs:75` |  |
| S | Fee form: session and term picked, duplicate combination refused, edit works | `API/SchoolFeeApiController.cs:61-63`; `Vue/SchoolFee/CreateUpdateSchoolFee.vue:149` |  |
| S | Deactivate schools, parents, guardians instead of deleting; refuse while in use | `API/SchoolRecordApiController.cs:121-132` |  |
| M | Printouts: correct grouping and totals, right titles and spelling, in-app preview | `W/Views/SRPaymentRecord/PaymentProposal.cshtml:38-59`; `DefaultersReport.cshtml:38-55`; `W/Views/SRClaimRecord/ClaimReportpdf.cshtml:58-74`; `W/Views/SRStudentRecord/StudentRecordReport.cshtml:18` | Rule 9; dates dd/mm/yyyy |
| S | One school menu in the app's navigation; no broken links or print buttons for other modules | `_SchoolLayout.cshtml:161`; `W/Views/SRStudentRecord/ViewStudent.cshtml:14` | Rules 9, 12 |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Class setup screen (name, school type) | none: `W/Controllers/Api/ReferenceTable/StaticTablesController.cs:37-42` reads only | Static tables; `Schoolfee` column: question S13 |
| S | States and LGAs maintenance | `StaticTablesController.cs:23-36` | Static tables; share with the rest of the system |
| M | Account and fund mapping for school postings, on a screen | none in C# | Rules 2, 12; like the pay-code screen of section 5 |
| L | Per-student claim ledger and premium account: granted, deducted, balance; rebuildable | `AmountToDate` only, `W/ViewModels/StudentClaimViewModel.cs:8` | Rule 9; confirm against the script |
| M | Settle a defaulter (pay later, waive) with approval | `W/Controllers/SRPaymentRecordController.cs:80-150` (list only) | Question S6 |
| S | Audit trail for every school action | `API/StudenRecordApiController.cs:180-181` (creator commented out) | System administration |
| S | Class and school history per student per session | `C/Entities/sr_StudentRecordHist.cs:8` (no C# use) | Depends on the migration procedures |
| S | Automated tests of each school money rule with hand-worked figures | none | Rule 11 |

#### Waiting for the owner

Claim upload; reimbursement upload; the unused fee column on classes; "Students Fin Record"; the school home page. Unreachable or unused today (discrepancy Excel export, claim-status list by `sr_GetClaimReport`, API delete actions) are not proposed for rebuilding as they stand: see section 4.

### 3.7 System administration

The plan now gives sign-in security and e-mail to package WP1S (`docs/waves/wave-1s-security-mail.md`); where a row below says "as NAVALPERS", that brief governs.

#### Keep

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | Sign in with user name and password, fund chosen on the same screen; no choice shown when there is one fund | `W/wwwroot/Vue/components/LoginComponent.vue:15-25` | Plan section 10 |
| S | The chosen fund's name shown at the top of every page | `W/Views/Shared/_Header.cshtml:78` | Plan section 10 |
| S | Users are staff accounts, not tied to a member | `C/Entities/User.cs:7-22` | Plan section 10 |
| S | Activate and deactivate users and roles, never delete | `W/Controllers/UserController.cs:107-125`; `RoleController.cs:86-104` | Must really take effect (see Change) |
| S | Forgotten password by e-mailed link with an expiry | `W/Controllers/AuthenticationController.cs:87-178` | One flow only; WP1S sends a code by e-mail |
| M | Dashboard: surplus or deficit, current surplus or deficit, pending and approved loan applications, total of approved loans | `W/Views/Home/Index.cshtml:28-94` | Figures from the journal; one sign convention; by permission, not a fixed role number |
| S | School home: number of students per school | `W/Controllers/HomeController.cs:29-42` | School (WP9); list every school from the table, none fixed in code |

#### Rename

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| S | "Audit Trail" page is an account history report; keep the words "audit trail" for the record of who did what | `W/Views/AuditTrail/Index.cshtml`; `W/Controllers/AuditTrailController.cs:39-55` | "Account history" (Reports) |
| S | "Confirm Pasword" | `W/Views/User/Index.cshtml:132` | "Confirm password" |
| S | "RETRICTED" on printouts | `W/Views/AuditTrail/AuditReport.cshtml:11, 44` (and many other printouts) | "RESTRICTED" |
| S | "Fund type" | session keys, `npffundType` | "Fund" |

#### Change

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | Every route requires sign-in and a named permission, checked on the server | `W/Startup.cs:146-152`; `RoleController.cs:15` is the only `[Authorize]` | NAVALPERS access model; plan section 4 rule 8 needs "enter" and "approve" as separate permissions |
| M | Roles carry permissions (screen and action), not just menu links | `C/Entities/RoleMenu.cs`; `W/Views/Shared/_Menu.cshtml:7-19` | NAVALPERS roles and privileges; menu follows permissions |
| S | Inactive user cannot sign in and is signed out; inactive role grants nothing | `W/Services/AuthenticationService.cs:22-47` | Checked on the server |
| S | Never return password hashes or reset codes; never disable yourself or the last administrator | `UserController.cs:87-125` | Checked on the server |
| S | Password rules, attempt limit, one message for unknown user and wrong password | `Startup.cs:58-62`; `AuthenticationService.cs:29, 39, 46` | As NAVALPERS |
| S | Sign-out ends the whole session; one idle time | `AuthenticationController.cs:180-184`; `Startup.cs:141, 155` | Checked on the server |
| M | Fund is carried safely: identified by its key, checked on the server for each request, never taken on trust from the browser; an open page cannot post to a fund switched in another tab | `LoginComponent.vue:20`; `AuthenticationController.cs:60-73` | Plan section 4 rule 2; each entry form shows and sends its fund and the server refuses a mismatch |
| S | Current period read from the fund when needed, one type `YYYYMM` | `AuthenticationController.cs:72-73`; `LoanDiscController.cs:315` | Plan section 4 rule 10 |
| S | All changes by POST with forged-request protection, in one transaction | `UserService.cs:75-92`; `RoleService.cs:88-100` | Plan section 4 rule 3 |
| S | Lists paged by the server, 25 a page; adds and edits in dialogs; results and errors shown | `UserController.cs:29-36` | Plan section 3 rule 9 |
| S | Administrator can reset a user's password (one-time password) | none: `UserController.cs:38-61` changes no password | As NAVALPERS |
| M | Account history report: running balance starts from the opening balance, limited to the chosen year and fund, heading shows that year | `AuditReport.cshtml:5, 17, 33`; `AuditRailRepository.cs:19-46` | Reports (WP10); computed from the journal; Handlebars PDF |
| S | Menu editing page replaced by the app's own menu driven by permissions | `W/Controllers/MenuController.cs:45-97` | NAVALPERS base. Owner question |

#### Add

| Size | What | Old evidence | New system (plan section, or note) |
|---|---|---|---|
| M | A real audit trail: sign-in, failed sign-in, sign-out, password changes, every saved change and every approval and reversal, in the same transaction | none: `W/NavyAccountWeb.csproj:19-20` | Plan section 4 rule 3, section 6 |
| S | Change fund from the top bar | none | Plan section 10 |
| S | Change own password; idle lock | none | NAVALPERS base |
| S | Two-person rule enforced by user identity | none | Plan section 4 rule 8 |

#### Waiting for the owner: proposed not to carry over, or to ask

| Size | What | Old evidence (file:line) | New system (plan section, or note) |
|---|---|---|---|
| S | Second password reset flow | `W/Controllers/HomeController.cs:81-229` | Proposed: not rebuilt |
| S | Demo PDF page | `W/Controllers/DemoController.cs:11-54` | Proposed: not rebuilt |
| S | `POST api/Account` sign-in | `W/Controllers/Api/AccountController.cs:37-48` | Proposed: not rebuilt |
| S | Menu editing page | `W/Controllers/MenuController.cs` | Ask |
| S | Unused SMS and e-mail senders | `W/Services/MailService.cs:21-140` | Ask whether any message is wanted |


## 4. Questions for the owner

`docs/OPEN-QUESTIONS.md` already holds Q1 (database script and trial balances; the owner has said the script will be provided), Q2 (pay codes), Q3 (published figures on the online server), Q4 (approval of payroll postings) and Q6 (e-mails to members); they are not repeated as new ones. What NPF stands for is answered: Non-Profit Funds (`docs/PLAN.md` section 10). The area files name where each question arises.

### 4.1 First

| No. | Question | Why it matters |
|---|---|---|
| F1 | The old system can be used without signing in (user administration and every API). Is it reachable from the internet, and will it be restricted or taken off line now? | It moves money until the change-over, its code is public, and its records may already need checking. |
| F2 | With the database script (open question Q1), can we also have the rows of the old role and menu tables? | Menus and roles are only in the database; they show which pages are used and by whom. |
| F3 | Are member balances known to have gone to zero after a loan application, or to be wrong after an opening balance upload? Where the balance table and the history disagree, which is the truth? | Decides what is imported and whether the new trial balance can match the old one to the kobo. |
| F4 | Is the opening balance upload still used, and has it been run on the live system with several funds? | It empties the ledger without naming a fund. |
| F5 | Which funds exist, with their row ids, codes and accounts, and which of the two fund tables is right? Who moves the processing month? | With several funds the old sign-in may file entries under the wrong one, and every posting is stamped with that month. |
| F6 | For each module, who enters, who approves, who only views and who administers? May a user work in every fund? | Two-person rule and roles; the old system has no permission check. |
| F7 | What is posted each month for contributions, the expected amount by rank or the amount actually deducted, to which accounts, and what happens to a shortfall or an excess? | The rule is inside a procedure; unused code in the application suggests one answer but does not prove it. |
| F8 | What are all the valid shapes of a service number, which spelling do Navy payroll and IPPIS send, and how have changes of number been handled so far? | Matching payroll to members, account codes and duplicate members at import all depend on it. |
| F9 | How does the school scheme work (who pays the termly charge, what puts a student on claim), which fund holds its money, and which accounts move at each step? | No school code names an account or a fund; a posting cannot be designed without them. |
| F10 | Which payroll calculates pay today, the old SQL Server one or NAVY-PAYROLL, and who publishes the month on the online server? | Decides where the ledger reads from; related to open question Q3. |

### 4.2 Accounts and ledger

| No. | Question | Why it matters |
|---|---|---|
| A1 | Should receipt, payment and journal numbers restart each year, and are gaps or duplicates acceptable? | The old counter never restarts and can issue one number twice. |
| A2 | Must a receipt or payment always include a bank or cash account? | The old screen treats all three kinds alike. |
| A3 | Do officers need to post receipts and journals directly to a member's account? | The old screen cannot pick member accounts, so there may be a manual workaround through control accounts. |
| A4 | What should month-end post or calculate, and may a closed month ever be reopened? | Needed to design periods; the C# only calls a procedure. |
| A5 | What does year-end do with surplus or deficit: which account receives it, per fund? | Closing entries; the fund has a "profit account" that no screen sets. |
| A6 | Is "Balance sheet" printout wanted grouped by balance sheet line, and in what order of lines and classes? Please supply a signed sample of each report. | The old layouts have faults (a zero control total, missing class totals), so they cannot be copied as the standard. |
| A7 | Which of the two surplus and deficit reports, and the two trial balance pages, are actually used? Which are on the menus? | One surplus page cannot run and there are overlapping pages; nothing should be dropped silently. |
| A8 | Are reports ever needed for a fund other than the one signed in to, or for all funds together? | Several old reports add all funds together; we need to know whether anyone relies on that. |
| A9 | Which signatures, titles and fund names must appear on each printout? Is the heading "NAVIP, Dependant Fund and Welfare Loan Portfolios" right for every fund? | The headings are fixed in code and differ between reports. |
| A10 | May the second entry point to month-end (the page at Rank/CreateRank) be removed? Has month-end ever been run from it by mistake? | Accidental period processing would explain odd balances. |
| A11 | What are all the sub types in use, and what do "None" (3, 5) and the differences between the main account and chart lists mean? | The two screens offer different lists; bank accounts are recognised by sub type 4. |

### 4.3 Members, contributions and static tables

| No. | Question | Why it matters |
|---|---|---|
| M1 | Do contributions still come by the Excel file of exact amounts, or only from payroll once the link exists? | Decides whether the upload screen is built. |
| M2 | Are the contribution amounts per rank still those in the old table, and from which month does a change apply? Are back months adjusted? | The old table keeps no history or effective date. |
| M3 | What do the "Contract" and "Retired" columns apply to, and do retired members still contribute? | They are not on the printout and the register has no such rank in code. |
| M4 | What is special about fund code "10" (the report prints the review year only for it)? | Hard-coded rule with no explanation. |
| M5 | Is the 10 per cent added to contributions (NAVIP and the discharge calculation) a fixed rule or a rate that changes? | It is written into the code; in the new system it must be a setting. |
| M6 | How is the pension fund rate used (interest on contributions, how often, posted how)? | No code reads it; only the database script could. |
| M7 | What beneficiary details are required, and must the proportions total 100 per cent? Is there paper or spreadsheet data to load? | There has been no working screen, so the old table may be empty or partial. |
| M8 | Should a loan or claim upload be allowed to create a member who is not yet in the register? | The old system does, with only number, rank and name. |
| M9 | Who may maintain ranks, banks and relationships, and where did the existing rows come from? | No screen exists; they were loaded outside the system. |
| M10 | Are the pages nothing links to (personnel upload, change of service number, in-active list, contribution pages) on the live menu and in use? | Menus are in the database; tells what staff actually rely on. |
| M11 | The address of the rank page shows a month-end button. Is it on anyone's menu, and has month-end ever been run from it? | It runs month-end processing under the label "Loan Upload". |

### 4.4 Payroll link

| No. | Question | Why it matters |
|---|---|---|
| P1 | Should a month be credited only after payroll has closed it (month-end), or as soon as its payslips are published? | A closed month is final but, as the sync is designed, may only arrive with the next month's package. An earlier take can still change. |
| P2 | Which fund deductions come through IPPIS, and who gives the office or the ledger the IPPIS file and its totals? | IPPIS rows of skipped people are lost in payroll; only an outside figure shows the gap. |
| P3 | May the ledger itself be given the IPPIS file (read only) to compare line by line? | It is the only way to name who was skipped and by how much. A total alone shows the size of the gap, not the members. |
| P4 | Who supplies payroll's total per deduction code each month, if the officer must compare more than net pay? | Payroll publishes only net pay and head count per database. |
| P5 | When payroll corrects or withdraws a month already credited, should the ledger reverse the whole batch and take it again, or post only the differences? | Decides how corrections appear on member statements. Entries are never edited. |
| P6 | Are payroll's account numbers against pay codes (`py_elementtype.Ledger`) the same chart as the fund accounts? | If so they can prefill the code mapping screen; if not they must be ignored. |
| P7 | Should the ledger's loan balance be its own, with payroll's balance only shown for comparison? | Payroll's balance column is used in two different senses in its own reports. |

### 4.5 Loans

| No. | Question | Why it matters |
|---|---|---|
| LN1 | What are the loan statuses in use (both lists), in order, and which mean "paid out", "fully repaid" and "cancelled"? What are 9 and 10? | The names are data, not code. Every list, total and the import depend on them |
| LN2 | Is interest charged once on the whole amount, whatever the number of months (as the old screens compute it), and is it the same for every loan type? | A different reading changes every balance |
| LN3 | Which rate applies to a loan: the loan type's, or the rate history by date? If by date, which date: application, approval or cheque date? | The old system uses four different answers |
| LN4 | How is the monthly instalment rounded, and which month takes the remainder? | Loans must close at exactly zero |
| LN5 | May a member take a new loan while one is outstanding (same type, another type)? | The old check never worked, so practice cannot be read from the code |
| LN6 | May an application that fails a test (status 2) still be approved, and by whom? | Decides whether the tests block or warn |
| LN7 | Must the bank balance cover the batch before approval? | Today only the browser stops it |
| LN8 | With payroll and IPPIS feeding repayments, are the manual add, the upload of outside figures, the variance list and the discrepancy list still needed? | Otherwise they would be dropped, which needs approval |
| LN9 | How is a short, over or late deduction treated, and is a part payment split to interest or principal first? | Payroll matching and receivable reports need one rule |
| LN10 | Is the "download for CPO" step still used, and was the approval upload ever used (it cannot update anything as written)? | Decides whether to keep, fix or drop both |
| LN11 | Should reversal cover a paid-out loan as well as a repayment? Should a paid loan ever be deletable? | The old system offers delete and no disbursement reversal |
| LN12 | May a loan upload create members it does not find? | The old upload does, with name and rank only |
| LN13 | Does the rank limit table follow the rank list's numbering 1-22, and what are ranks 20-22? What do "Contract" and "Retired" limits cover? | Limits are picked by rank number |
| LN14 | Which titles should loan printouts carry per fund (NAVIP, Dependant Fund, Welfare, Car Refurbishing), with "Restricted"? Who signs them? | Titles are typed into the old templates and none has signatures |
| LN15 | Are the "member status" page and its own status list still used? | It is a second way to change a status |
| LN16 | Can a loan type's monthly figure differ from amount plus interest divided by months (for example interest taken up front at pay-out)? | Settles the posting at disbursement if the database script does not |

### 4.6 Claims, NAVIP and investments

| No. | Question | Why it matters |
|---|---|---|
| C1 | Which claim types exist, and is fund code 10 NAVIP and 20 the dependant fund? | The code branches on these codes and on the description text; a wrong mapping pays the wrong formula. |
| C2 | Is a NAVIP claim the rank amount plus 10% less outstanding loans? What is the 10% (interest, bonus)? Does it apply to any other type? | It changes every payment. |
| C3 | The discharge calculation shows "10% on Contribution" but leaves it out of the total due. Should it be paid? |  |
| C4 | The NAVIP schedule adds 12% to the calculated sum, while the NAVIP claim adds 10% to the rank amount. Are these two separate payments, or is one obsolete? |  |
| C5 | When loans are deducted from a claim, what is owed: the principal left, plus the whole interest again (as the old formula does), or the loan's ledger balance? | Which loan statuses count (the code uses 9 and 10), and is deduction meant for NAVIP claims only? |
| C6 | Were claims already paid with other members' status-10 loans deducted? | If so they need checking before balances are imported. |
| C7 | If loans exceed the entitlement, is the claim refused, paid as nil, or is the remainder still owed? |  |
| C8 | May a member have more than one claim of a type (for example several dependants)? | The old discharge screen allows one claim of any type per member; the upload allows any number. |
| C9 | Are uploaded claims meant to await approval? | By the code they get no status and never reach the approval lists. How are they paid today? |
| C10 | Which upload layout do officers really use? | The sample offered (sn, Fundtype, Service No, BatchNo) does not fit the nine columns the upload reads. |
| C11 | Should an upload add a member who is not on record (the old NAVIP upload does)? |  |
| C12 | NAVIP dates: what does each date mean (date promoted to that rank?), is the order at the top R/Adm, V/Adm, Adm or R/Adm, Adm, V/Adm, and are positions 18 (Contract), 19 (Retired) and above needed? |  |
| C13 | Which review date picks the rank amount, and how are past amounts kept? | The system holds one row per fund. |
| C14 | Do investments post to the ledger (placement, interest received, maturity)? | Today the register saves only a record; if officers post by journal or receipt, linking the two needs their accounts. |
| C15 | How are interest, maturity date and matured amount worked out (simple interest, day basis, tax), and in what unit is tenure? | Today all are typed. |
| C16 | What happens at maturity: liquidation, roll-over, part withdrawal? | Nothing records it. |
| C17 | For shares, are units, price, dividends and market value needed? | Only company, registrar, amount and units are kept. |
| C18 | What are the fund rates (interest, rate, period) used for, and is it done by the database or by hand? |  |
| C19 | Are these old pages still wanted: second claim upload, NAVIP Excel download, outstanding investments, list of investments, stock print? |  |

### 4.7 School

| No. | Question | Why it matters |
|---|---|---|
| S1 | Are 500 (primary) and 1,000 (secondary) per term, and 200,000 (primary) and 400,000 (secondary) per claim, the current figures? Do they differ by parental status or day / boarding? | They are fixed in the code; a wrong figure corrupts every schedule, defaulter and claim. |
| S2 | Is a claim an expense and liability when granted, or only as each term's fee is paid? | Decides what "initiate claim" posts and what the balance sheet shows. |
| S3 | What is the difference between "Claim School Reimbursement" (by school, with a voucher number) and "Reimbursement Upload" (per student amount and remark)? Is money going to the school, to the parent, or being taken back? | The two write through different procedures; the second screen cannot upload as built. |
| S4 | What happens when a claim is used up, when a claimed student leaves or finishes school, and is any unused balance paid out or returned? Can one child ever have a second claim? | Balance rules and the one-claim limit. |
| S5 | When a student pays part, too much, or late: what should happen? Today the only way to clear a difference is to record a default for the full charge. | Money received could be lost from the records. |
| S6 | Can a defaulter pay later or be excused, and does default affect the right to claim? | No screen settles a defaulter today. |
| S7 | What are the term names, the session format, and what exactly should happen at "new term" and "new session" (promotion, leavers, new charges)? | Procedure bodies are not available and the step cannot be undone. |
| S8 | Is the parent always a serving or retired member with a service number? Should parents link to the member register? | The old records hold only free-text names; linking affects search, import and any payroll deduction. |
| S9 | Is a guardian required for every student, and is the guardian list different from the parent list? | The form requires both; uploaded students have neither; the guardian page shows parents. |
| S10 | How are parents and guardians being entered today? | The screens, as written, do not work; there may be another route or a different deployed build that we need to match. |
| S11 | Is the school list on the home page (8 secondary, 9 primary) complete and correct? | Seed data for schools; names are fixed in code. |
| S12 | Do the schedule, defaulter list and claim report need signature lines ("prepared by", "checked by", "approved by")? Whose titles? | None has any today. |
| S13 | Is the claim upload still used (its sample file does not match what the program reads)? Is the "school fee" held on each class used for anything? | Decides whether to build them. |
| S14 | Should the Excel discrepancy report (present in code, no button) and the claim-status list of all students (present, no page) be provided? | Old features are not dropped silently. |
| S15 | May records ever be deleted (student, payment, claim), or only cancelled or reversed? | The old API allows hard deletes; plan section 4 rule 5 forbids it for postings. |
| S16 | Should the student record hold a date of birth instead of a typed age? | A stored age goes stale. |
| S17 | What is the official name of the school scheme, as screens and printouts should show it? | The old system uses five forms, one misspelt. |

### 4.8 System administration

| No. | Question | Why it matters |
|---|---|---|
| Y1 | May a user work in every fund, or should access be limited by fund? | The old system does not limit it; the design of roles depends on it. |
| Y2 | Which menu entries are really used? | It shows which of the old pages are live; several have no link in the code. |
| Y3 | Should the menu stay editable on screen, or follow from permissions? | The old system has an edit page for menus. |
| Y4 | Does the password reset e-mail work today, and do all users have an e-mail address? Which mail server may the new system send through? | The old system passes the whole message to a one-time-code service and has a second flow through a personal-looking sender address. |
| Y5 | Are text messages wanted as well as e-mail (for example loan or claim notices)? E-mails to members are open question Q6. | The old code has SMS senders that nothing calls. |
| Y6 | Does anyone use the "Audit Trail" printout (account history), and is the heading with "NAVIP, Dependant Fund and Welfare Loan portfolios" still right for every fund? | It is kept as an account history report and its balance column is wrong today. |
| Y7 | Dashboard: who may see the surplus and loan totals, and should the surplus show as a positive figure? | The two old figures use opposite signs. |
| Y8 | Is there any record outside the application of who did what (database triggers, server logs)? | The application keeps no audit trail, so imported history cannot say who entered or approved unless the database does. |
