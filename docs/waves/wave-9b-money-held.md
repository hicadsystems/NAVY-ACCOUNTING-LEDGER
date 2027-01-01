# WP9B: money held pays the student's next charge

Branch `school-held`, from the latest `origin/main`. Migration block `23` (`20270101_23NNNN_...sql`). WP7 (loans) is finishing beside you: leave loans, `payroll*`, `contributions`, `ledger`, `books` and `periods` alone, and merge `origin/main` before the last run.

## The owner (01/01/2027)

Asked what becomes of money held when a parent pays too much or too little, the owner agreed: it goes towards the student's next charge. Asked about what is left of a leaver's claim, the owner agreed: it stays where it is, as in the old system.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/reports/WP9.md`; `docs/waves/wave-9-school-payments.md`; `src/modules/school/` (`terms`, `payments`, `accounts`, `money.rules`, `check`, `bring-in`, `papers`); `tests/db/school-money.test.js`.

## The rule

- When Initiate Term or New Session Processing is approved, each student charged who has money held has it put to the new charge: up to the charge, and what is above it stays held for the one after.
- It is part of the term's own document, so that the charge and this are posted together or not at all: debit Money Held (the account each amount was posted to, `held_account_id`, which may not be the one chosen now), credit Premiums Due of the student's school.
- The page that shows what will be posted before the approval shows it too: how many students, how much. If it changed meanwhile the approval is refused, as now.
- The money of a student is what was held from that student's own rows, short or over, a matched row included. Money held from a row nobody matched belongs to no student: it stays held, and the pages keep listing it.
- An old charge recorded as a defaulter's stays owed in full, as now: the money that came short goes to the next charge, as the owner was told. It is paid by a later payment, as now.
- A student who is not charged (on claim, left, no charge for the level) keeps the money held.
- What is owed after it is what the Payment Schedule asks for, what an upload expects, and what a later payment may be. A charge paid whole this way is not missing from a school's file.

## Undoing

- A term reversed puts the money back as held, for the same students, to the kobo. This use of it is not "something done in the term", so it does not stop the reversal.
- An upload whose held money was used is not reversed while the term that used it stands: the refusal names that term.

## Build

1. Which upload row paid how much of which charge, in a table of its own, so that every kobo can be followed both ways. Nothing already posted is changed; money held before this goes to the first term approved after it.
2. The student's page (Payments) shows what is held and what it paid. Payments Held, wherever it is listed, shows used and left. The schedule and the discrepancy report, on paper and in Excel, agree with the pages.
3. `school:check` also compares what is held by student and by no one with the account, and every use with its charge.
4. `bring-in.js`: money held of a student as it stands, posting nothing, for WP11.
5. The demo seed, the School chapter of the guide and its pictures.

## A claim used up (owner, 01/01/2027: "Yes")

Asked whether a student goes back to Active and starts paying again once their claim is used up, the owner agreed. The old database has the step (`sr_MigrateclaimToRegular`), and nothing in the old application ran it.

- When the approval of a school fee takes the last of a claim, the student becomes Active in the same transaction, with an event that says why. They are charged from the next term that is initiated, not for the one already running.
- The claim stays on record as used up, with its history. One claim a student, ever: they cannot claim again.
- Reversing that fee puts the student back On Claim. If the student was charged by a term since, the reversal is refused and names that term.
- Only an On Claim student changes: one who left stays Inactive, and one taken back is On Claim only while something is left. Look at every place that sets On Claim from a granted claim, `putBack` in `terms.repo.js` among them.
- Students whose claim was used up before this become Active by the migration, each with its event; the way back restores them.
- By hand: a claim ending exactly at nil, one ending in the middle of a fee, the fee reversed before and after a new term, a leaver, a new session, a claim brought in with nothing left.

## Tests and finish

By hand, to the kobo: over in one term and the next charge less by it; short, then the same; more held than one charge, used over two terms; held from two uploads and from two accounts; an unmatched row; a student who left, and one on claim; a new session; the term reversed and approved again; the upload refused and then reversed after the term is;
two people approving at once; the amount changed after the page was shown. The trial balance, `ledger:check` and `school:check` agree after each. 5,000 students still charged in seconds. The school-money walkthrough grown, within 5 minutes. `npm test`, `test:db`, `check`, `guide:check` and every walkthrough, in parts side by side.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP9B.md`: done, checks with output, working choices, what the migrations do to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step. One message to the
administrator when done or truly blocked, then stop.
