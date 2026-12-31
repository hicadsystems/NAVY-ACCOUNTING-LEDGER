# WP7: loans

Branch `loans`, from the latest `origin/main`. Migration block `20` (`20261231_20NNNN_...sql`). WP10Y (Close the Year) works beside you in the ledger, books and periods modules: leave those alone.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/decisions/Answers.md`; `docs/legacy/sql/what-the-procedures-say.md` whole; `docs/legacy/loans.md` whole, with its faults; the loan procedures in `docs/legacy/ledger-structure/navyaccount.sql`;
the headers of `ledger.api.js`, `documents.service.js` (createPosted, createReversal), `payroll.loans.js` and `contributions.credits.js`; `docs/reports/WP2B.md` (Loans, LN1 to LN16), `WP3B.md` for the old names and field order, `WP6.md`, `WP6P.md`; the approved demo
(`docs/design/demo.html`, sources `70-loans.js`, `71-loan-setup.js`; templates `loan-*.hbs`); `docs/waves/wave-10-investments.md` and `src/modules/investments` for how a module of this kind is built.

## The rules

- **Paid out** (one document, when a second person approves): debit the member's loan account with the amount **and the whole interest**; credit the fund's bank with the amount and the interest account with the interest. ₦100,000 at 12%: owes ₦112,000, is paid ₦100,000. The old approvals set the status
  and posted nothing: here the status and the document are one transaction or neither.
- **Interest** is charged once on the whole amount, whatever the months (LN2). The old repayment list agrees.
- **Rate**: the one in force on the loan's effective date, from the dated reviews, fixed for the loan's life (LN3). The old procedures choose by year alone; name in the report any case where the two differ.
- **Instalment**: total divided by months, to the kobo; the last month takes the remainder, so a loan ends at exactly zero (LN4).
- **What is owed is the ledger's balance**, never a count of instalments. The old count started at 2 and ended loans early. A loan is repaid when its balance is nil.
- **Repayment through payroll**: `payroll.loans.js`, set ready. Debit the fund's NHQ trustee account (payroll's own line, built), credit the member. What was really deducted is posted, whatever was due (LN9): a short month is not added to the next, a part payment is not split. Lines waiting in months posted before go
  as a supplement, as its header says. Money above what is owed is shown before approval and never lost: say where it stands.
- **More than one loan of a member in a fund**: say how a deduction is divided (the oldest first, unless the pay code names the type) and show it. The member has one loan account in a fund.
- **Stop, reactivate, retired**: STOP pauses what is due and REACTIVATE goes on. The old RTD counted every instalment as paid without money: do not copy it. The balance stays owed until money or a claim settles it. Each is entered by one person and approved by another.
- **Tests before applying** (service, limit for the rank, what is owed): a failed one may be approved with a clear warning and a written reason (LN6). A loan still owed warns and stops nothing (LN5). The bank must hold the batch, on the server (LN7).
- **Outside payroll**: Record a Repayment and its upload, approved by a second person (LN8), into the bank account chosen.
- **Reversal**: always the opposite entry, whole. A pay-out only while nothing is repaid (LN11). Nothing is deleted.
- **Limits** for the 22 ranks of the rank table, Contract and Retired among them (M3, LN13).
- An upload makes no member (LN12). The file for the CPO stays; the approval upload, the member status page and the month-to-month variance are not carried. If the old code does not do it, it is not added.

## Build

1. The pages of the approved demo: Loan Register, Batch Approval, Loan Repayment, Loan Type (with rate and rank limits), the loan's own page, Reports. Menu where `nav.js` keeps the place; old names in Search Screens; privileges as the demo has them.
2. Changes to a loan type, a rate or a limit take a second person.
3. The register agrees with the ledger's loan accounts: a check on the page and as a script, naming any difference, as investments has.
4. The Loans tab of a member, the dashboard's figures, the printouts on paper and in Excel, `core/reports.js`, uploads with the designed templates (`src/shared/excel.js`).
5. For WP8, two functions in a `loans.api.js` with a header that says how to call them: what a member owes in every fund, loan by loan; and settling a loan out of a claim inside the caller's transaction, whichever fund the loan is in.
6. For WP11, `bringIn`: a loan as it stands (amount, rate, months, balance owed), with no posting of its own.
7. The demo seed with made-up people, the guide (Loans, and the line of payroll that says repayments are not posted yet) and its pictures.

## Tests and finish

By hand figures: pay-out, 24 instalments to exactly zero, a remainder of kobo, a short, an over and a missed month, two loans of one member, a rate reviewed between application and effective date, stopped and started again, a payroll month reversed and taken in again, a supplement for months posted before, counter repayment, each reversal,
approved twice at once and by two people at once: posted once; a closed month; a fund with no account set. Trial balance, `ledger:check` and the loans check agree after all of it. Every route refused without its privilege and to whoever entered it. 5,000 loans with pages under a second. A walkthrough
`tests/e2e/loans-walkthrough.js` within 5 minutes, on desktop and phone, light and dark. `npm test`, `test:db`, `check`, `guide:check` and every walkthrough.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP7.md`: done, checks with output, working choices, what the migrations do to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step. One message to the
administrator when done or truly blocked, then stop.
