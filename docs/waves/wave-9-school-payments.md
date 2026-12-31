# WP9: school terms, payments and claims

Branch `school-payments`, from the latest `origin/main`. Migration block `22` (`20261231_22NNNN_...sql`; `20270101_22NNNN` once the date has turned). WP7 (loans) and WP10Y (Close the Year) work beside you: leave loans, `payroll*`, `contributions`, `ledger`, `books` and `periods` alone. `nav.js`, `core/reports.js`,
the dashboard and the guide are shared with WP7: keep to your own lines, and merge `origin/main` before the last run.

## The owner (31/12/2026)

> Post them.

The old system posted nothing of the school to the ledger; the new one does. That is the one difference from the old rules asked for here.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/decisions/Answers.md`; `docs/legacy/school.md` whole, with its faults not to copy; the `sr_` and `sp_` procedures in `docs/legacy/ledger-structure/navyaccount.sql` and what `docs/legacy/sql/what-the-procedures-say.md` says of them; `docs/reports/WP3.md` whole ("After the owner's
review" counts over the rest) and `WP9A.md` whole, with the notes of both for WP9; the approved demo (`docs/design/demo.html`; sums and postings in `docs/design/demo/09-school-sums.js`, pages `46` to `49`; templates `school-*.hbs`); the headers of `ledger.api.js` and `documents.service.js`; `src/modules/investments` for a module that posts and for the
choosing of its accounts with a second person's approval.

## What is posted

The approved demo's postings, each one document, balanced in the school's fund, in its open month, with its own source key, when a second person approves:

| When | Debit | Credit |
| --- | --- | --- |
| Initiate Term, New Session Processing | Premiums due, the school's own account | Premium income |
| Payment Update | Bank | Premiums due, of the school |
| Money received that no charge takes | Bank | Money held |
| Initiate Claim, Claim Upload | Claims, a cost | The student's claim balance |
| Claim School Reimbursement, Reimbursement Upload | The student's claim balance | Bank |

- **A claim is a cost when it is granted** (S2): the whole sum is set aside for the student, as `sr_initiateclaim` does in the student's record. A fee paid never exceeds what is left (S4).
- Both reimbursement pages pay school fees out of the claim: one by school and voucher, one by file (S3). `sr_UpdateClaimRein` takes any amount, below nought too: here never more than is left.
- **The fund and every account are chosen on a screen** (School Administration, Accounts, as the demo has it), with a second person's approval. No code is written in the program and no fund is assumed. Until they are set and approved nothing that posts can be approved, and the page says why. If Fund Type asks for accounts a
  school fund has no use for, say so in the report with the smallest change, and do not make one up.
- What a student's balance is comes from the ledger or agrees with it to the kobo: a check on the page and as a script (`school:check`), naming any difference.
- S5, S6: short is a defaulter for the whole charge and the money is held; over pays the charge and the rest is held; it can be paid later; nothing is excused, and no claim is refused for it.
- S7: a new term charges every active student; a new session also moves classes up, and the last class leaves. One move from a given term, ever.
- One claim a student. A leaver's balance stays until a person decides; say in the report what you offer them, and invent no refund.
- A mistake is reversed by the opposite entry, whole, last to first. Nothing is deleted.

## Build

1. **Payment Processing** and **Student Claims** with the pages, names and order of the demo, Defaulter for the Year with them; what the Overview, a student's page and School Reports left for this package; every place WP9A kept by a comment.
2. Uploads by the owner's Excel rule (`src/shared/excel.js`): checked whole before anything is saved, faults named by row, the same file twice adds nothing twice.
3. Printouts from the templates and in Excel; privileges `school.payments`, `school.claims`, `school.terms` or the demo's names; the School Officer enters, the Approving Officer approves, the Auditor looks.
4. A status of on claim, set by the claim and taken away by its reversal.
5. For WP11, a way to bring in a charge, a payment and a claim balance as they stand, with no posting of its own.
6. The demo seed with made-up students, the guide and its pictures.

## Tests and finish

By hand figures: a term charged for two levels, a short, an over, a late and an unknown payment, a claim granted and paid over three terms to exactly nil, one that runs out in the middle of a fee, a leaver, a new session with the last class leaving, each reversed, the amount changed between two terms, approved twice at once and by two people
at once: posted once; a closed month; accounts not set; kobo. The trial balance, balance sheet, `ledger:check` and `school:check` agree after all of it. Every route refused without its privilege and to whoever entered it. 5,000 students charged in one move in seconds. The school walkthrough grown, or a second one beside it, each within 5
minutes, desktop and phone, light and dark. `npm test`, `test:db`, `check`, `guide:check` and every walkthrough.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP9.md`: done, checks with output, working choices, what the migrations do to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step. One message to the
administrator when done or truly blocked, then stop.
