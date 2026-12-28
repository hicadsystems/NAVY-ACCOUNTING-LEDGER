# WP2B: design demo of loans, claims, NAVIP, investments and reports

Branch `design-loans-claims`, from `main` at `6e7e07a`. Only `docs/design/` and this report changed. No pull
request. No new dependency.

Open `docs/design/demo.html` in a browser. The user name picks the person: `loans` enters loans, `accountant`
enters claims, NAVIP and investments, `approver` approves, `auditor` only looks, `admin` does all; any password.
All names, numbers and figures are made up, and nothing is saved.

**Most rules of these modules are not confirmed.** Where one is used, the screen says "Waiting for an answer" with
its number, and the question is below with the old code's place and a figure.

## The ten screens to look at first

Each address is added after `demo.html`.

| No. | Screen | Address | What to judge |
| --- | --- | --- | --- |
| 1 | A new loan application | `?user=loans#loans`, then New Application | The tests one by one; no balance changes |
| 2 | One loan | `?user=loans#loans/9` | Terms, repayment plan, what came from payroll, history; LN2, LN3, LN4 |
| 3 | Paying loans | `?user=approver#loans/payments`, open batch WL-2612 | Approval posts at once; the posting shown before it is made (LN16) |
| 4 | Repayments of a month | `?user=loans#loans/repayments` | Due, received, short and missed |
| 5 | A claim worked out | `?user=accountant#claims/2` | Every figure step by step; the loan deducted (C5) |
| 6 | A death claim | `?user=approver#claims/3` | Paid to the approved beneficiaries by their shares |
| 7 | Beneficiaries | `?user=approver#members/5`, Beneficiaries tab | A change waiting for a second person, payroll's next of kin beside it |
| 8 | A NAVIP record | `?user=accountant#navip/14` | Dates per rank and the working of the schedule (C12) |
| 9 | Balance sheet | `?user=accountant#reports/balance-sheet` | Against the year before; press a figure to see its accounts |
| 10 | Investments | `?user=approver#investments` | What is due, what waits, what is past due |

## What was done

| Brief | Done |
| --- | --- |
| 1. Loans | Types, rates with their date, limits by rank (a second person approves a rate or a limit); single applications and an upload that lists every mistake before anything is saved; tests one by one; statuses; approval; payment by cheque or batch as a posting; repayment plan; payroll repayments against each loan; short, over, missed; counter payments; reversal; enquiry; six reports |
| 2. Claims | Types; amounts by rank with their month; discharge, NAVIP and dependant claims worked out step by step; only the member's own loans deducted, one by one; upload; approval; payment and batch; reversal; reports |
| 3. Beneficiaries | Entered in the ledger, shares no more than 100% in all, approved by a second person, payroll's next of kin beside them to pick from; the member's tab matches |
| 4. NAVIP | Dates per rank, amounts and their months, the schedule with its working, the claim |
| 5. Investments | Register, placement, interest, maturity, roll-over, withdrawal, shares, what is due within 30 days |
| 6. Reports | Balance sheet; surplus and deficit by month or year; against the year before; drill-down; one page listing every report |
| 7. Changed service number | On Refresh From Payroll one person proposes the settlement and a second approves it |
| 8. Printouts | 13 templates in `docs/design/printouts/` with samples, and the lists printed with the app's list template |

Whoever entered a loan, claim, payment or change cannot approve it, and nobody approves their own. Confirm It Is
You comes before approving, paying and reversing. A new application posts nothing.

The books are the same books: loans, claims and investments post into the one journal, and `check-data.js` now
also proves that each loan account agrees with its loans, the register of investments agrees with accounts
1210, the balance sheet balances in both columns for every fund and month, its surplus is the surplus
statement's, and all of it still holds after approving everything that waits and reversing the loan payments.

The year-before column is made-up month-end figures for 2025. The demo's journal starts on 01/07/2026, so a
2026 surplus counts July onwards.

## Old pages against new

"Demo" names are the menu and tab. `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`. The citations here
and below are those of `docs/legacy/`; the old repository was not opened for this package.

### Loans

| Old page, upload or printout | In the demo |
| --- | --- |
| Loan types; `printloan` | Loans, Types, Rates and Limits; Print List |
| Rate review | Interest Rates tab; a second person approves |
| Loan limit by rank; its printout | Limits by Rank tab; Print |
| Application (`loanApplication`) | Register, New Application |
| Edit an application | **Not carried.** What was entered is not rewritten: it is rejected with a reason and entered again |
| Delete (a button that deletes at once, approved loans too) | **Not carried.** Reject, or reverse a payment; nothing is deleted |
| Application upload | Register, Upload Applications |
| Change status, one and whole batch (`ViewLoanRegister`, `LoanBatchupdate`) | **Not carried.** A status changes only by the step that causes it (approve, pay, repay, reverse) |
| Member status page (`LoanDisc/LoanStatus`) | **Not carried**, same reason (LN15). The loan's History tab shows what happened |
| Batch download for CPO | "File for CPO" on a loan payment; it changes nothing (LN10) |
| Approval upload (`loanBatchUpload`) | **Not carried.** As written it can never update a record (LN10) |
| Approve one; approve a batch | Register and Payments |
| Generate repayments; add by hand; delete a staged row; upload figures; update ledger | Repayments: payroll brings the deductions; Record a Repayment and Upload Repayments for money taken outside payroll, approved by a second person (LN8) |
| Variance, Discrepancy, and their printouts | Repayments shows Short, Over, Missed and Matched against what is due. **The month-to-month variance is not carried** (LN8) |
| Repayment list printout | Repayments, Print List |
| Reversal | The loan's Repayments tab (one receipt); Reverse Payment (a payment with nothing repaid yet) |
| Loan enquiry | Search on the Register, the loan's page, and the member's Loans tab |
| Schedule export to Excel | Repayment Plan: Excel and Print |
| Repayment card | Repayments tab, Repayment Card. It lists what was received; the old card listed rows of the plan |
| Register report | Reports, Register |
| Batch list | Reports, Batch List |
| Receivable list and its Excel | Reports, Receivables: Print and Excel |
| Loan summary | Reports, Summary |
| Summary by batch (loans behind) | Reports, Behind |
| Loan position | Reports, Position. It keeps the opening balance and the sign, which the old one dropped |

### Claims

| Old | In the demo |
| --- | --- |
| Discharge calculation (`/ClaimRegister/Index`) and its printout | New Claim, Discharge Claim; Calculation printout |
| Claim by rank (`/ClaimType/Index`) | New Claim, NAVIP or Dependant Fund |
| View one member's claim | The claim's page and the member's Claims tab |
| Upload (`Index2`) | Upload Claims |
| Second upload (`Index4`) | **Not carried.** It has no page and saves every claim twice (C19) |
| Approve one, approve a batch | The claim's page; Claims, Payments (a batch is one payment) |
| Reversal | Reverse Payment on a paid claim, approved by a second person |
| Change the claim date (`updateClaimRegister`) | **Not carried**, as for loans |
| Member claim report | Reports, one member; Voucher and Calculation printouts |
| Schedule by date, PDF and Excel | Reports, schedule by date: Print and Excel |
| Claim types (rows of the fund table, amounts by rank) | Types and Amounts, with the month each set takes effect |

### NAVIP

| Old | In the demo |
| --- | --- |
| Dates, two pages (`Navips/Index`, `Index2`) | One: Records, New Record or Change Dates |
| Schedule by batch and by date, PDF and Excel | Schedule: Print and Excel |
| `Navips/downloadnavip` | **Not carried.** It has no page and fails (C19); the Excel button does its job |
| Amounts and their dates | Amounts |

### Investments

| Old | In the demo |
| --- | --- |
| Money market form and list | Register, New Placement |
| Capital market form and list | Shares, Buy Shares |
| Outstanding investments, list of investments (both show the wrong list) | Register: Running, Due Soon, Closed, All (C19) |
| `InvestmentRegister/Index`, `ViewInvestment` | **Not carried.** No view files |
| Edit an investment | **Not carried.** Posted money is not rewritten; interest, roll-over and taking back are their own entries |
| Stock codes, add and delete; stock print (broken) | Shares: the company list and Print (C19) |
| Fund rates | **Not carried.** Nothing reads them (C18) |
| Printouts: money, money all, outstanding, capital | Investment Register, by fund; Shares list |

### Balance sheet, surplus and other reports

| Old | In the demo |
| --- | --- |
| Balance sheet report, PDF and Excel | Reports, Balance Sheet |
| Surplus and deficit, two pages (one cannot run), and balance sheet with surplus (its headings never appear) | Reports, Surplus and Deficit; the balance sheet carries the surplus line (A7) |
| Trial balance pages | Accounts, Trial Balance (WP2A), listed on Reports |
| Reports only for the processing year | Any month, with the year before |

## Questions

Each shows the rule the demo uses now. A figure changes if the answer differs.

### Loans

| No. | The demo's rule, and where the old code says it | Example |
| --- | --- | --- |
| LN1 | One status for each step: waiting, did not pass, approved, payment waiting, being repaid, repaid, rejected, reversed. Old values 1, 2, 8, 9 are mapped to these; 3, 6 and 10 are not used. `loanStatus` ids, `C/Repositories/ClaimTypeRepository.cs:200` | A loan of ₦400,000 at status 10: is it paid out and owing, or closed? |
| LN2 | Interest once on the whole amount. `C/Repositories/LoanScheduleRepository.cs:18-105` | Car loan ₦1,500,000 at 4% over 36 months: interest ₦60,000, ₦43,333.33 a month. If 4% were per year, interest would be ₦180,000 |
| LN3 | The rate in force on the loan's effective date. The old code has five answers: the loan type's rate (`LoanScheduleRepository.cs:18-105`), a rate picked by year (`:107-195`), the review in force on the date of the first loan of the batch (`C/Repositories/LoanRegisterRepository.cs:511-592`, the receivable list), the type's rate as a whole number (`:448-472`), every review up to the date (`W/Controllers/LoanRegisterController.cs:841-897`) | Welfare ₦500,000 applied 31/10/2026, approved 02/11/2026, rate 5% from 01/11/2026: ₦0 by application date, ₦25,000 by approval date |
| LN4 | Total divided by months, a half kobo to the even kobo; the remainder is left. `LoanScheduleRepository.cs:75-96` | ₦103,000 over 12 months: ₦8,583.33 a month, ₦0.04 left after the last. Or the last month takes ₦8,583.37 |
| LN5 | A loan still owed is shown and stops nothing: the old test never works. `W/Controllers/Api/Transaction/LoanRegisterController.cs:191-201` | NN/9006 owes ₦260,000 welfare and has applied for ₦400,000 more (`#loans/16`) |
| LN6 | A failed application may still be approved, with a warning. API `:223-226`; nothing stops it later | NN/9038, Able Seaman, asks ₦250,000; the limit is ₦200,000 (`#loans/11`) |
| LN7 | Approval is blocked while the fund's bank holds less than the payment. Old: the browser only, `LoanApproveUpdateComponet.vue:36` | Batch WL-2612 needs ₦650,000; the Welfare bank holds ₦2,076,123.50 |
| LN8 | No manual add, variance or discrepancy list: payroll, counter payments and the month's short and over. `W/Controllers/LoanDiscController.cs:216-279, :471-507`; API `LoandiscprocessController.cs:30-63` | December: ₦36,083.33 due on the loans taken in, ₦33,583.33 received, one short by ₦2,500 |
| LN9 | A short month is not added to the next; money goes to that loan's instalment first; a part payment is not split. Old: counts months paid only, `LoanRegisterRepository.cs:511-592` | ₦5,000 received of an ₦8,583.33 instalment (₦250 of it interest): interest first gives ₦250 interest; in proportion gives ₦145.63 |
| LN10 | CPO file offered, approval upload dropped. `W/Controllers/LoanRegisterController.cs:343-418, :419-604`; `ProcesUpload.cs:153-185` | Batch WL-2612: 2 loans, ₦650,000 |
| LN11 | Reversal: one repayment receipt, or a payment with nothing yet repaid. No delete. API `:123-143, :420-452` | Reversing batch WL-2612 after approval writes the exact opposite: bank +₦650,000, the two members −₦682,500, interest income −₦32,500 |
| LN12 | An upload does not create a member; the row is listed as a mistake. `W/Services/ProcesUpload.cs:35-58` | A row for NN/9999: the old system adds a person with name and rank only |
| LN13 | Limits for the ranks of the ledger's list; no Contract or Retired column. `W/Controllers/Api/ReferenceTable/LoanPerRankController.cs:42-100` | Welfare limit: Leading Seaman ₦250,000, Warrant Officer ₦400,000. What are ranks 20 to 22? |
| LN14 | Printouts are headed with the fund's name and signed Entered By, Approved By, Received By. Old: fixed headings, no signature lines, `LoansummaryReport.cshtml:12` | See Print on `#loans/9` |
| LN15 | Member status page not carried. `W/Controllers/LoanDiscController.cs:612-615` | - |
| LN16 | The member's loan account is charged amount plus interest, the bank pays the amount, the interest is income at once. The posting is inside `npf_approve_loan`, which is missing | Emergency ₦100,000 at 3%: member charged ₦103,000, paid ₦100,000, income ₦3,000, ₦8,583.33 a month. With interest taken up front: paid ₦97,000, charged ₦100,000, ₦8,333.33 a month |

### Claims, NAVIP and investments

| No. | The demo's rule, and where the old code says it | Example |
| --- | --- | --- |
| C1 | NAVIP (code 10), Dependant Fund (20), Discharge. `W/Controllers/Api/Claim/ClaimtypeController.cs:32, :39`; `C/Repositories/NavipRepository.cs:138` | - |
| C2 | NAVIP claim = rank amount + 10% − the member's loans. `C/Repositories/ClaimTypeRepository.cs:170-172` | Warrant Officer: ₦300,000 + ₦30,000 − ₦210,000 = ₦120,000 (`#claims/5`). Also: the by-date schedule adds the claim's "interest" figure again (`NavipRepository.cs:147`); the demo does not |
| C3 | 10% shown in the discharge calculation and left out. `W/Services/LedgerService.cs:96-103`; `W/Controllers/ClaimRegisterController.cs:144-161` | NN/9018 discharge ₦142,500; with the 10% it would be ₦156,750 |
| C4 | Claim adds 10% to the rank amount; schedule adds 12% to the premiums. `ClaimTypeRepository.cs:170-172`; `NavipRepository.cs:124-130` | The same member: schedule ₦468,000 + ₦56,160 = ₦524,160; claim ₦330,000 before loans |
| C5 | NAVIP claim: the whole interest again plus the months not paid. Discharge: the loan account's balance. `ClaimTypeRepository.cs:192-218`; `LedgerService.cs:128-154` | NN/9029 (`#claims/2`): old rule ₦86,333.33, ledger ₦85,833.34. Due ₦111,666.67 against ₦112,166.66 |
| C6 | Only the member's own loans. The old filter takes every member's status-10 loans, `ClaimTypeRepository.cs:200` | If another member had a status-10 loan with ₦75,000 left, the ₦120,000 above would have paid ₦45,000. Claims already paid need checking |
| C7 | Loans above the claim: the claim cannot be approved. Old: the amount goes negative, `ClaimtypeController.cs:24-59` | Claim ₦110,000, loans ₦150,000: −₦40,000. Refused, paid as nil, or still owed? |
| C8 | One claim of a type at a time; a discharge claim only if there is none of any kind. `W/Controllers/ClaimRegisterController.cs:166-169` | Can a second dependant claim of ₦150,000 be made for another dependant? |
| C9 | Uploaded claims wait for approval. `W/Services/ClaimProcessUpload.cs:99-115` gives them no status | A row of ₦60,000 appears under Waiting for Approval |
| C10 | Nine columns: rank, service number, account name, bank, account number, amount, remark, batch, type; the file's amount is the claim. `W/Controllers/ClaimTypeController.cs:247-440` (the sample offered there does not fit) | - |
| C11 | An upload does not create a member. `ClaimProcessUpload.cs:59-75` | A NAVIP row for an unknown number is listed as a mistake |
| C12 | Each date is the day the rank was given; order R/Adm, V/Adm, Adm; a rank's premium is **a stand-in**: months held × that rank's monthly amount now (`npf_calculate_navip` is missing). `CalculateNavip.vue:352-368` | Warrant Officer since 01/07/2020: 77 months × ₦2,500 = ₦192,500; all ranks ₦468,000 |
| C13 | The set of amounts in force in the claim's month. The old code takes the first row whatever its date, `ClaimTypeRepository.cs:68-119` | A claim dated 22/12/2026 takes the amounts from 01/2026. If a new table started in 01/2027 at ₦330,000, would an earlier discharge claimed then get it? |
| C14 | Placement, interest, maturity and dividends post to the ledger once a second person approves. The old register posts nothing, `W/Services/InvestRegisterServices.cs:21-32` | Voucher MM-1105: ₦1,000,000 debits 1210-0001, credits the bank |
| C15 | Interest and due date are typed; simple interest on 365 days is shown beside for comparison only. No computation exists, `CreateInvestment.vue` | ₦2,000,000 at 10.75% for 180 days: ₦106,027.40 (365-day year) or ₦107,500 (360-day) |
| C16 | At maturity: take back, or roll over with the interest added or paid to the bank. Nothing records it in the old code | MM-2606 rolled with interest: new deposit ₦2,106,027.40; without: ₦2,000,000 and ₦106,027.40 to the bank |
| C17 | Company, units, cost and dividends; no price or market value. `W/Controllers/Api/ReferenceTable/InvestRegisterController.cs:128-182` | 5,000 units for ₦500,000 |
| C18 | Fund rates dropped: nothing reads them, `PFfundRateController.cs:40-84` | What would a 6% rate be applied to? |
| C19 | Not carried: second claim upload, the NAVIP download without a page. Carried in another form: outstanding and list of investments, stock print | - |

### Others that touch this package

| No. | What the demo does | Example |
| --- | --- | --- |
| M5 | The 10% is shown as a fixed rule; it should be a setting | ₦30,000 on ₦300,000; at 12% it would be ₦36,000 |
| M7 | Beneficiary shares may add up to less than 100% (your decision); a death claim needs exactly 100% to be paid | A claim of ₦120,000 with shares of 90% in all leaves ₦12,000 with no one |
| A6 | Balance sheet grouped by line: assets, liabilities, accumulated fund and surplus. A signed sample would settle it | NAVIP, December 2026: total assets ₦13,279,199.25 against ₦11,324,000 |
| A7 | One surplus and deficit page, by month or year to date | NAVIP: December ₦66,850.25; 2026 to date ₦511,699.25 |
| A8 | One fund or all funds together | All funds: total assets ₦23,480,818.27 |
| A9 | Statements are signed Prepared By, Checked By, Approved By | - |
| F6 | The Loans Officer or the Accountant enters loans; the Accountant enters claims, NAVIP records and investments; the Approving Officer approves; the Auditor only looks. A NAVIP record moves no money and needs no approval | - |

### New questions

| No. | Question | Example |
| --- | --- | --- |
| N1 | The old claim screens read the amount by rank from the table that its contribution screens call the monthly amounts (`NpfContributionController.cs:48-107`). Are claim amounts and monthly contributions really one table? The demo keeps two | If one: a Warrant Officer's NAVIP claim is ₦2,500 + 10% = ₦2,750, not ₦330,000 |
| N2 | A claim in one fund deducting a loan of another: the demo moves the money between the two funds' banks, so that each fund balances. Is that how the books should read? | NAVIP claim of ₦330,000 with a welfare loan of ₦210,000: NAVIP bank pays ₦210,000 to the Welfare bank and ₦120,000 to the member |
| N3 | Where a beneficiary's share does not divide to the kobo, the demo rounds down and gives the remainder to the first named | ₦111,666.67 at 40%, 30%, 30%: ₦44,666.67, ₦33,500, ₦33,500 |
| N4 | The year before needs month-end balances from the old books. Can they be had for every month, or only year ends? | December 2025 column |

## Checks run

On a 4-core cloud machine, on this branch:

```
$ npm run demo:build
Wrote docs/design/demo.html (1482 KB)

$ node docs/design/check-data.js
check-data: 4857 checks on 49 members, 153 documents, 54 payroll months
  NVP: trial balance ₦13,380,202.25 debit, ₦13,380,202.25 credit, 57 accounts
  DPF: trial balance ₦5,723,995.52 debit, ₦5,723,995.52 credit, 45 accounts
  WLF: trial balance ₦4,635,500.00 debit, ₦4,635,500.00 credit, 14 accounts
  CRF: trial balance ₦0.00 debit, ₦0.00 credit, 0 accounts
check-data: every figure agrees

$ npm run check
check: 480 files, no problems

$ NODE_ENV=development npm run printouts:render
(22 of 22 printed "ok")

$ NODE_PATH=$(npm root -g) node docs/design/walkthrough.js all
walkthrough all: 24 of 24 runs passed, 604 seconds
```

14,359 checks, none failed. That was four runs at a time: the longest run took 189 seconds (loans as
Administrator; 95 seconds alone), flows 42 and 49 seconds, pages 107.

**The walkthrough was rebuilt.** As first split, each run drove up to four tabs, and starting thirteen or five
of them together took them past five minutes. Now a run is one tab (one part of the system, one person, one
width), and `all` starts as many as the machine has cores. Starting all 24 at once by hand was not tried and
would probably pass five minutes on a 4-core machine.

`main` moved while this was built (My Profile). Merging it into a throwaway copy was clean, and there the demo
built, `check-data.js`, `npm run check`, and the `flows`, `flows-benefits` and `pages` runs passed. The
`buttons` and `states` runs were not repeated on the merged copy.

Looked at by eye: the new pages at 1440 and 390 px, light and dark, a sample of dialogs, the previews, and page
one of the new PDFs. That found wrapped figures on two printouts and a squeezed notice on the phone; all three
are fixed.

## What was not checked

- Nothing was compared with the running old system or its database; every old rule comes from `docs/legacy/`.
- The formulas themselves: they are the old code's rules, waiting for answers.
- A real upload file: uploads are chosen from made-up files.
- Excel, CPO and PDF downloads are buttons that say what they would give. The PDFs were rendered from the
  templates with `npm run printouts:render`.
- Printed pages were looked at as page one only, and not on paper.
- Browsers other than Chromium, a real phone, a screen reader.
- Lists longer than the demo's (paging past 25) in the new modules.

## For the packages that build these

- The demo's sums (`demo/06-benefit-sums.js`) are for the design only; in the app they belong on the server, in
  `src/shared/`, with each waiting rule in one place.
- New permissions in the demo: Loans (register, payments, repayments, types, reports), Claims (register,
  payments, types, reports), NAVIP, Investments, Statements; approve added to beneficiaries and Refresh From
  Payroll.
- WP3 (School) follows the same shape: a `demo/NN-school.js`, its printouts, and its reports added to the
  Reports page, which already has its place.
