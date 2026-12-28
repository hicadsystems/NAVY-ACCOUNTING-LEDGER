# WP2A: design of accounts, members, contributions and the payroll link

Branch `design-accounts`. The demo only: you own `docs/design/` and `docs/reports/WP2A.md`. WP1S is running beside you in
`src/`, `public/`, `README.md` and `CONVENTIONS.md`: touch none of them. The owner reviews the demo; merging it is the
approval. WP2B (loans, claims, NAVIP, investments, reports) follows on your work, then WP3 (School).

## Read first (binding)

- `docs/PLAN.md`, whole; `CONVENTIONS.md`, the frontend and money chapters; `docs/OPEN-QUESTIONS.md`.
- `docs/legacy/`: `differences.md` (sections 2, 3.1 to 3.3, 4), `accounts.md`, `members.md`, `contributions.md`,
  `payroll.md`, `static-tables.md`, `terminology.md`.
- `docs/design/README.md` and the present demo source. In `https://github.com/hicadsystems/NAVALPERS` (public, read
  only), `docs/design/` shows the depth and finish expected.

## Design

The look is the base app's: do not redesign it. The tab strips stay as they are. Every page of the old system in this
scope gets a place, or is named in the report with the reason.

1. **Shell:** the menu for the whole system (Accounts, Members, Contributions, Payroll, Loans, Claims, NAVIP, Investments,
   School, Reports, Static Tables, System Administration), later modules shown as coming; the fund and its open month
   always in view in the top bar, and changing the fund; a dashboard with figures from the demo's own data.
2. **Accounts:** funds; the chart of accounts (main accounts, accounts, member accounts as prefix and service number,
   balance sheet lines); receipts, payments and journals as documents of many lines, with the running difference between
   debit and credit, saved as draft, sent for approval, approved, rejected with a reason, posted, and reversed (never
   edited); an account's history; trial balance; month-end as a checklist that says what still blocks closing;
   year-end; opening balances with a check before anything is loaded.
3. **Members:** the register, a member's record with their accounts, contributions, loans and claims in one place,
   beneficiaries, a statement of account.
4. **Contributions:** amounts by rank with the month each takes effect, expected against received, discrepancies.
5. **Payroll link** (`docs/PLAN.md` section 5): pay code setup with codes not yet matched standing out; the months
   available, per class and source (Navy payroll, IPPIS); taking a month in; matching; unmatched, short and over lists;
   the IPPIS total entered and the gap shown; approval by a second person; the posting it will make, account by account,
   before it is made; a month withdrawn or corrected by payroll after posting.
6. **Static Tables:** Bank added, and what the pages above need.
7. **Printouts** in `docs/design/printouts/`: receipt, payment and journal vouchers, trial balance, account history, member
   statement, payroll posting summary, discrepancy list.

Show for every page: empty, loading, error and not-allowed states, dialogs, confirmations and the result of an upload.
Confirm It Is You (WP1S, as in `office-internal-system`) appears before approving, posting, reversing and closing.
The person who entered a document sees why they cannot approve it.

## Rules

- **Nothing invented about accounting.** Where the old rule is unknown, design the step, mark it in the report as waiting,
  and put a neutral line on the screen, not a made-up rule.
- Demo figures are made up but true to each other: every document balances, the trial balance is the sum of the postings,
  a member's statement agrees with their ledger. Write a check in `docs/design/` that proves it and run it.
- Made-up people and service numbers. Amounts right-aligned, in naira and kobo, debit and credit in their own columns.
- NPF is Non-Profit Funds.

## Check

`npm run demo:build`; every route at 1440 and 390 px, light and dark, no browser errors, no sideways scrolling, within
5 minutes; `npm run check`; look at the screenshots yourself and fix what looks wrong.

## Finish

Push, write `docs/reports/WP2A.md` with the old pages against the new, what waits for an answer, and the ten screens the
owner should look at first. One message to the administrator, then stop.
