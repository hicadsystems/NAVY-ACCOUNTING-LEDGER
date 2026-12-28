# WP2B: design of loans, claims, NAVIP, investments and reports

Branch `design-loans-claims`, from the latest `origin/main`. The demo only: you own `docs/design/` and
`docs/reports/WP2B.md`. WP1P is running beside you in `src/`, `public/`, `README.md` and `CONVENTIONS.md`: touch none of
them. The owner reviews the demo; merging it is the approval. WP3 (School) follows on your work.

## Read first (binding)

- `docs/PLAN.md`, whole (section 4, and section 10 for what the owner has decided); `CONVENTIONS.md`, the frontend and money
  chapters; `docs/OPEN-QUESTIONS.md`.
- `docs/legacy/`: `loans.md`, `claims-navip.md`, `investments.md`, the balance sheet and surplus parts of `accounts.md`,
  `differences.md` (sections 2, 3 and 4.5, 4.6), `terminology.md`.
- `docs/design/README.md`, `docs/reports/WP2A.md`, and the demo source, which you extend. Keep its look, its names and its
  one set of books: the layout and colours are approved.

## Design

Every page, printout and upload of the old system in this scope gets a place, or is named in the report with the reason.
The "Soon" marks of these modules go. The member's page tabs Loans, Claims and NAVIP open the real pages.

1. **Loans:** loan types and their rate with the date it takes effect; limits by rank; applications, single and in a batch
   by upload (with the list of mistakes before anything is saved); the eligibility tests shown one by one; status through
   its life; approval; payment (cheque or batch) as a posting; the repayment schedule; repayments arriving from the
   payroll link, each against its loan; short, over and missed; early repayment and top-up only if the old code has them;
   reversal; enquiry; receivables, summary, position and batch reports. **A new application never touches a balance.**
2. **Claims:** types; the discharge calculation shown step by step so a person can follow every figure; claim by rank;
   deduction of the member's own outstanding loans, listed one by one (never another member's: the old fault); upload;
   approval; payment; batch; reversal; reports. To whom a death claim is paid uses the member's approved beneficiaries.
3. **Beneficiaries** (the owner's decision): entered in the ledger, shares adding up to no more than 100%, approved by a
   second person, with payroll's next of kin beside them to pick from. Bring the member's tab in line.
4. **NAVIP:** dates per rank, amounts and their effective dates, the schedule and its working shown, the claim.
5. **Investments:** register, placement, interest, maturity, roll-over or withdrawal, shares; what is due soon.
6. **Reports:** balance sheet, surplus and deficit, by month and year, against the year before, each figure opening the
   accounts behind it; one place that lists every report of the system.
7. **Settling a service number** now needs a second person (PLAN section 10): change the demo's Refresh From Payroll.
8. **Printouts** in `docs/design/printouts/`: loan application and approval, schedule, batch list, receivables; claim
   voucher and calculation; NAVIP schedule; investment register; balance sheet; surplus and deficit.

Whoever entered a loan or claim cannot approve it, and nobody approves their own. Approval of a payment posts it at once.
Confirm It Is You appears before approving, paying and reversing.

## Rules nobody has confirmed

Most formulas are uncertain (LN1 to LN16, C1 to C19). **Do not settle one by guessing.** Show the old code's rule as the
working value, say on the screen that it waits for an answer, and list it in the report with the old code's file and line
and a worked example in naira, so the owner's accountants can answer by looking at a figure. Where the old code has
several answers, show the one its live page uses and name the others.

## Figures

The demo's books grow, they are not replaced: loans, claims and investments post into the same journal, the trial balance
still agrees, loan balances agree with the ledger, the balance sheet balances, and the surplus agrees with it. Extend
`check-data.js` to prove each. Made-up people only. NPF is Non-Profit Funds.

## Check

`npm run demo:build`, `check-data.js`, `npm run check`. The demo walkthrough: every run within 5 minutes **on a busy
machine**, so split it into runs of about two minutes each that can go side by side (the present `buttons` run takes 229
seconds alone and went over 300 beside others). Every page, light and dark, 1440 and 390 px. Look at the screenshots.

## Finish

Commit and push often. `docs/reports/WP2B.md`: old pages against new, the questions with worked examples, what was not
checked, and the ten screens to look at first. One message to the administrator, then stop.
