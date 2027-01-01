# WP8: claims and NAVIP

Branch `claims-navip`, from the latest `origin/main`. Migration block `24` (`20270101_24NNNN_...sql`, today's date when you write it). Run by the second administrator; the overall administrator checks
the branch again and merges it. **Start only when `docs/PLAN.md` section 9 on `main` says WP7 (loans) is merged**: you take loans from it. Merge `origin/main` before the last run.

Leave alone: `loans` (call it only through `loans.api.js`), `payroll*`, `payroll-source`, `contributions` (Pay Per-Rank is built there and stays there), `members` (beneficiaries included: read them, never write them), `ledger`, `books`, `periods`, `school`, `investments`. WP9B and WP11
are the overall administrator's and may run beside you. In the shared files (`nav.js`, `core/reports.js`, `old-names.js`, `accounts-common.js`, the dashboard, the guide) change only your own lines.

## The owner's words

- 31/12/2026: "A paid claim comes off the member's own contribution account. The old system left the balance there."
- 31/12/2026: NAVIP's amount for a rank is **for each month**. Payroll collects twelve of them at once, in the collection month (usually June). For the payout a month counts as a twelfth of the yearly amount, split where the amount changed.
- 31/12/2026: the Dependant Fund row of the old amounts table is what is **paid for each dependant**, not a contribution. Two tables (N1).
- M7: a member may name beneficiaries with shares under 100%, but **no death claim is paid until the shares make 100%**. N3: a share that does not divide to the kobo leaves the remainder to the first person named.
- C7: loans above the claim: it is not approved until someone settles the loan. C8: one claim for each dependant in the Dependant Fund; one only for NAVIP and for Discharge. C13: the amounts in force in the claim's month. N2: a claim in one fund
  that pays off a loan in another moves the money between the two funds' banks, so that each fund balances.
- C10: the nine columns the old upload really reads, in a properly designed .xlsx template, and every Excel export with the same care. C11: an upload makes no member. C19: the second claim upload and the NAVIP download page are not carried.
- C2 to C5 (`docs/decisions/Answers.md`): the recommendation of the questions document holds where the procedures do not say otherwise. C3: the 10% the discharge screen shows is not paid. C5: a loan is settled at its ledger balance, not the whole interest again.

## Waiting for the owner (asked 01/01/2027; this brief is updated with the answers before you start)

1. **The debit of a NAVIP or Dependant Fund payment.** It comes off the member's contribution account in the claim's fund. What a NAVIP or dependant payment comes to is not that balance: where the two differ, the owner says where the difference goes. Build it as
   one named setting of the claims module with no default. Until the answer is in this brief, a NAVIP or Dependant Fund payment cannot be approved, and the page says why. Discharge is not affected: it pays the balances themselves.
2. **What is added to a NAVIP payment.** The old NAVIP schedule added 12% to the procedure's total; the old claim screen added 10% to a rank amount, on a path that never reached NAVIP. Build both as dated settings (C4), each applied only where this brief says,
   once the answer is in.

## Read first (binding)

`docs/PLAN.md` (3, 4, 7, 8, 10); `docs/ADMIN.md`; `CONVENTIONS.md` whole; `docs/decisions/Answers.md`; `docs/legacy/claims-navip.md` whole, with its faults; `docs/legacy/differences.md` 3.5 and 4 (C1 to C19, M7, N1 to N4); `docs/legacy/sql/what-the-procedures-say.md`;
`npf_calculate_navip`, `npf_update_claim` and `npf_update_claimReversal` in `docs/legacy/ledger-structure/navyaccount.sql`; `docs/reports/WP2B.md` (Claims and NAVIP), `WP3B.md` for the old names and field order, `WP7.md`; the headers of `ledger.api.js`, `documents.service.js`,
`loans.api.js`, `beneficiaries.service.js`, `contributions.rules.js`; the approved demo (`docs/design/demo.html`, sources `01-benefits.js`, `06-benefit-sums.js`, `08-benefit-print.js`, `72-claims.js`, `74-navip.js`; the claim and NAVIP printouts);
`src/modules/investments` and `src/modules/school` for how a module of this kind is built; `src/modules/school/bring-in.js`.

## The rules

**Claim types** (C1): NAVIP, Dependant Fund and Discharge. A type says which calculation it uses, chosen from a list when it is set up, and which fund it belongs to. Never a code, a description or a fund written in the program. Changes to a type or its amounts take a second person.

**NAVIP** (what `npf_calculate_navip` does, with its faults taken out):
- A member's NAVIP record holds the date each rank was given, beneficiary, bank and account. One record a member; a change updates it, with its history. Every one of the 22 ranks of the rank table can be entered, in its order (R/Adm, V/Adm, Adm, C12).
  Dates are in order and not in the future. It moves no money and needs no approval (F6).
- The old procedure refuses a first date that is not the employment date. The members' copy holds no employment date: do not add a payroll column for it. Say so in the report.
- The payout is, for each rank held, the months in that rank times the monthly NAVIP amount for that rank in force, **split at every change of the amount** (the old procedure counts wrongly after the second change: name any case where the two differ). A month is counted
  as the old procedure does, by calendar months between the two dates. The last rank ends on the member's date left; with no date left, the calculation is not made and says why.
- The monthly amounts are those of Pay Per-Rank for the NAVIP fund, with the month each takes effect. A yearly collection is twelve of them: a test shows the two agree.
- The working is shown on screen and on paper before anything is saved as a claim: rank, from, to, months, amount, total.

**Dependant Fund** (N1): a table of its own, the amount paid for one dependant by rank, with the month it takes effect, set on Claim Type. A claim is that amount for the member's rank in the claim's month (C13), one claim for each dependant named on it (C8). No addition,
no loan taken off. Beneficiary, bank and account are saved on the claim.

**Discharge**: the member's balance on every contribution account of every fund that has one, from the ledger, less the member's own loans still owed, at their ledger balance. The 10% the old screen shows is shown and not paid (C3). Only if the member has no claim of any kind.

**Loans** (C5, C6, C7, N2): only this member's own loans still owed, one by one, at the ledger balance, through `loans.api.js` (what a member owes, loan by loan; settling a loan out of a claim inside your transaction). Loans above the claim: it cannot be approved. A loan in
another fund: the claim's fund pays that fund's bank, and that fund's bank pays the loan, each fund's document balancing by itself, as the demo shows. If `loans.api.js` does not give what you need, write it in the report and under "Between the administrators"; never change `loans`.

**Death of the member**: paid to the member's approved beneficiaries by their shares, rounded down, the remainder to the first named (N3). Refused until the approved shares make exactly 100%.

**Steps and postings** (as the approved demo):
- Entered (Claim Application), approved by a second person (Claim Application Approval), then paid: one cheque or schedule pays the claims ticked, each from its own fund, and a second person's approval of the payment posts it at once. Reject with a reason while waiting. Nobody approves
  what they entered, nor anything about themselves (`OWN_RECORD`). By claim id, never by member and type.
- Paying posts, in each fund, one balanced document of a new kind added to those already in the column (the way of `20261231_220000_add_school_documents.sql`), in the open month, with its own source key: **debit the member's contribution account** (discharge: each balance whole;
  NAVIP and Dependant Fund: waits for question 1); credit the fund's bank with what goes to the member or the beneficiaries; a loan settled as above. The claim's status and the documents change in one transaction or neither.
- The server works out every amount again at each step. What will be posted is shown before the approval; if it changed meanwhile, the approval is refused.
- **Reversal** of a paid claim: the opposite entry, whole, approved by a second person, with a reason; the loans are owed again. Nothing is deleted. A reversed claim may be entered again.

**Upload** (C9 to C11): the nine columns (rank, service number, account name, bank, account number, amount, remark, batch, type), the designed template. Read whole before anything is saved, each fault with its row; the same file or batch twice is refused; an unknown member is a fault, never
made. Each row becomes a claim waiting for approval, with its amount worked out by the server; where the file's amount differs, the row shows both.

**If the old code doesn't do it, don't add it.** Not carried: the second upload, the NAVIP download page, changing a claim's date. Old names and the order of fields stay.

## Build

1. The pages of the approved demo, in the menu's place that `nav.js` keeps (Claim Processing: Claim Application, Claim Application Approval, Claim Type, Claim Report. Navip: Navip, Navip Report, with Pay Per-Rank where it already is). Old names in Search Screens; privileges as the demo has them.
2. The claim's own page with every figure step by step and what paying it posts; the member's Claims tab; the dashboard's figures.
3. Printouts on paper and in Excel (`core/reports.js`, `src/shared/excel.js`): the calculation, the voucher, one member's claim, the schedule by date and type, the NAVIP schedule by batch and by date (the batch printed only, with totals; correct titles; real rank, never "Civilian"). "RESTRICTED" spelt right.
4. A check on the page and as `npm run claims:check`: every paid claim agrees with its documents, and every settled loan with the loans module, naming any difference.
5. For WP11, `src/modules/claims/bring-in.js`: a claim as it stands (type, member, amounts, beneficiary, status, paid or not) and a NAVIP record with its dates, posting nothing, as `src/modules/school/bring-in.js` does. C6 (old claims paid with other members' loans taken off) is for WP11 to check.
6. The demo seed with made-up people, the guide (Claims and NAVIP chapters) and their pictures.

## Tests and finish

By hand, to the kobo, in the tests:
- NAVIP: AB from 01/03/2021 at ₦2,000 a month, ₦2,500 from January 2023; LS from 01/07/2023 at ₦3,000; left 01/10/2024. AB 22 months × ₦2,000 = ₦44,000 and 6 × ₦2,500 = ₦15,000; LS 15 × ₦3,000 = ₦45,000. Total **₦104,000.00** before any addition. Also three changes of
  amount inside one rank; a yearly collection of ₦30,000 against ₦2,500 a month; no date left.
- Discharge: NAVIP balance ₦96,000 and Dependant Fund balance ₦24,000; a Welfare loan of ₦45,500.50 owed. Due **₦74,499.50**; the 10% shown is ₦12,000 and not paid. NAVIP fund: debit the member's NAVIP account ₦96,000, credit the bank ₦45,500.50 (to Welfare) and ₦50,499.50 (to the member).
  Dependant Fund: debit ₦24,000, credit the bank ₦24,000. Welfare: debit the bank ₦45,500.50, credit the loan ₦45,500.50.
- Death: ₦111,666.67 at 40%, 30%, 30%: **₦44,666.67**, ₦33,500.00, ₦33,500.00. Shares of 90%: refused.
- Two dependant claims of one member; a second NAVIP claim refused; loans above the claim refused; a payment of three claims from two funds; a reversal and the loan owed again; approved twice at once and by two people at once: posted once; the amount changed after the page was
  shown; a closed month; a fund with no account set; the upload with one bad row (nothing saved) and the same file twice.
- Trial balance, `ledger:check`, the loans check and `claims:check` agree after all of it. Every route refused without its privilege and to whoever entered it. 5,000 claims with pages under a second.

A walkthrough `tests/e2e/claims-walkthrough.js` within 5 minutes, on desktop and phone, light and dark. `npm test`, `test:db` (in parts side by side), `check`, `guide:check` and every walkthrough.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. No real person's data. Report `docs/reports/WP8.md` (begun by the administrators: add your sections above "Between the administrators" and never change that section): done, checks with output,
working choices, what the migrations do to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step. One message to `@parent` when done or truly blocked, then stop.
