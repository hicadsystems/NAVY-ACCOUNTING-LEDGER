# WP8: claims and NAVIP

Branch `claims-navip`, from `main` at `e3ac39d`. Brief: `docs/waves/wave-8-claims-navip.md`. Run by the second administrator; checked again and merged by the overall administrator.

## State

Begun 01/01/2027, from `main` at `e3ac39d`; built on 01/01/2027 from `630c02d`, the branch as the overall administrator pushed it. Ready to be checked and merged: it comes as one patch file, with every check below run on the branch with `main` at `7342907` merged in.

## What is built

On `claims-navip`, eleven commits after `630c02d`, all within block 24 of the migrations.

- **Tables** (`20270101_240000` to `240300`): `claim` is added to the kinds of `documents.kind` the way the school's migration adds its own;
  `claim_types` and their changes, `claim_sets` with their amounts (the NAVIP addition, and the Dependant Fund's amount for one dependant by
  rank, each from the month it takes effect), `claim_fund_accounts` (each fund's bank and Claims Paid to Members account for claims),
  `navip_records` with their ranks and history, `claims`, `claim_uploads`, `claim_payments` and their items, `claim_documents`, `claim_loans`
  and `claim_payees`.
- **Server** (`src/modules/claims`): Claim Type, the Navip record and its schedule, a claim worked out step by step with its tests, approval,
  payment by cheque or batch (one balanced document of kind `claim` in each fund, in the open month, source key `claim:<id>:<fund>`), loans
  settled and unsettled through `loans.api.js` only, reversal by claim, the upload of the old file layout, printouts and Excel, the dashboard's
  waiting claims, `claims:check`, and `bring-in.js` for WP11 (old claims and Navip records, posting nothing). Every decision is entered by one
  person and approved by another; the approver may not be the member.
- **Pages**: Claim Application, one claim, Claim Application Approval, Claim Type, Claim Report, Navip, one Navip record, Navip Report and
  Navip Pay Per-Rank, with the old names in Search Screens, six reports on Reports, a Claims tab on the member's record, and a note on a claim's
  document that it is reversed from Claim Processing.
- **Demo** `npm run demo:claims` (after demo:loans) and seed `012_demo_claims.sql`: three claim types, six Navip records, eight claims in every
  state. Members leave the way they do: the made-up payroll says so, and Refresh From Payroll reads it.
- **Guide**: the Claim Processing and Navip chapters, ten pictures.
- **Tests**: 10 unit tests (the NAVIP schedule beside the old algorithm), 14 database tests with the brief's figures, `claims-walkthrough.js`
  (79 checks), `claims-speed.js`.

Shared files, my lines only: `nav.js`, `core/reports.js`, `old-names.js`, `ledger.service.js` and `documents.service.js` (the kind `claim`),
`members-record.js` (the Claims tab), `accounts-document.js` (the note), `dashboard.service.js` (three lines), `members.settle.js` (one line:
two records found to be one person give their claims and Navip record, refused where the two would hold one twice) and `tests/db/settle.test.js`
(its two tables), the walkthroughs that list menus, modules, privileges, reports and names (access, demo, names, statements, system-admin),
`scripts/guide/shoot.js` and `docs/manual/README.md` (demo:claims in the list of demos).

Merging `main` at `7342907` gives four clashes, each a list where both sides added a line: `package.json` (scripts), `demo-walkthrough.js` and
`names-walkthrough.js` (loan refunds beside claims), and `tests/db/settle.test.js` (`loan_refunds.member_id` beside `claims.member_id`). Keep both
sides in each.

## Working choices

1. NAVIP deducts the member's own loans still owed, as the old claim screen and the demo do; the Dependant Fund deducts none; a Discharge does.
2. A claim is refused when it cannot be worked out, or a claim of its kind stands (C8). Loans above the claim, shares short of 100%, a missing
   bank or a fund without its accounts for claims stop approval only, and the page says why.
3. A claim already approved may still be rejected until it is in a payment: otherwise a claim whose figures moved after approval could be neither
   paid nor put right.
4. A payment is posted in the open month: on the cheque date when it falls in it, on its first day when the cheque is dated earlier, and refused
   when later.
5. A reversal is of a whole claim: its documents in every fund, and each loan it settled owed again (`unsettle`).
6. The bank a fund pays claims from is chosen for each fund on Claim Type, with its Claims Paid to Members account (a 5 main account).
7. An uploaded claim has no reason, as in the old file. For a Dependant Fund row the account name is the dependant. The file's amount is kept and
   shown beside the working; the same file or batch cannot be loaded twice; a member not found is a mistake, never added (C11).
8. The old check of the employment date is not carried. Payroll's Date Joined is shown on the Navip record instead.
9. A Discharge takes the funds in the order of their ids, and each fund's balance whole.
10. Two records found to be one person: refused while both have a Navip record, or both have a standing claim that a member may have once.

## Questions

11. **The NAVIP schedule in a year the fund is collected once a year.** Pay Per-Rank then holds the year's amount, and a month counts as a twelfth
    of it. The program works out each piece of a rank's time as months times the year's amount divided by 12, rounded half-up to the kobo, piece
    by piece; the addition is then rounded once on the sum, as you said. I recommend keeping it, and asking the accounts office only if the old
    schedules show otherwise. With three rank changes inside one year the old procedure counts the same months again (₦68,400 where the right
    figure is ₦39,600, in `tests/unit/claims-rule.test.js`); with one change both agree.
12. **Contributions' yearly due** reads the same Pay Per-Rank amount as the year's. This agrees with 11. No change is needed unless you see it
    otherwise.
13. **Member search.** `/api/members/options` is open to members, payroll, users and loans screens, not to `claims.register` or `navip.records`.
    A person with claims privileges alone cannot search for a member on the claim form or on Navip. I recommend adding those two screens to that
    route's list; it is in `members`, so I left it for you.
14. **Tests' titles show the old rule codes** (C7, C8, M7), as the demo's notes do. I recommend taking the codes out of what people read
    before release; they are one line each in `claims.work.js`.

## What the migrations do to an existing database

They add fifteen tables and the kind `claim` to `documents.kind`. They change no row. Migrating down and up again was tried and works.

## Checks

On `claims-navip` at its last commit, and on a copy with `origin/main` at `7342907` merged in (main's loan refunds, old records and the import):

| Check | Result |
|---|---|
| `npm test` | 148 pass on the branch, 154 on the merged copy |
| `npm run test:db`, in two halves side by side (merged copy) | 425 pass, 4 skipped; `year-end.test.js` test 5 fails, the same on `630c02d` without my work (the PDF's letter-spaced heading reads as "DE CE MBE R" on this machine's Chromium). `claims` and `settle` run again after the last change: 23 pass |
| `npm run check` | no problems |
| `npm run guide:check` | no mistakes; the pictures of every chapter are stale because the menu grew (my ten are taken on my branch) |
| Every walkthrough, four at a time, each with its own database and port (merged copy) | all 17 pass: access 222, claims 79, demo 56, installable, investments 65, ledger 142, loans 97, members 86, names 346, payroll 89, profile 179, school 59, school-money 67, security 259, statements 106, static-tables 863, system-admin 326. Each under 5 minutes |
| The screens at 1440 and 390 px, light and dark | every claims and Navip page and its dialogs, in the claims walkthrough: no browser errors, nothing scrolls sideways |
| `claims-speed.js` | 5,150 claims and 2,500 Navip records: every page under a second; a Navip batch of 2,500 on paper 2.8 s |

This machine has no `mysqldump`: the profile walkthrough's backup ran through the database container's own, by a wrapper outside the repository.

## Not tested

- The claims on the real old records: WP11 brings them in, through `bring-in.js`.
- A Discharge whose loans are below the claim, in the browser (the demo's members hold too little; the database test pays one).
- A claim on a member's death paid to beneficiaries, in the browser (the database test pays one).
- The other chapters' pictures are not taken again: every one is stale since the menu has two more modules. `npm run guide:shots -- --stale` after the merge retakes them.

## Between the administrators

**01/01/2027 01:18 UTC, second, for your information and a question (answer needed).** WP8 is begun: the brief and this report are on `claims-navip`. Nothing is built yet, and the building session waits for WP7 on `main`. Two money questions are with the owner: the debit of a NAVIP
or Dependant Fund payment where it is not the member's contribution balance, and whether 12% or 10% is added to a NAVIP payment.

Questions, about what WP7 gives:
1. Does `loans.api.js` settle a loan of another fund with the bank-to-bank lines of N2 inside the caller's transaction, or does it credit the loan alone and leave those lines to the caller?
2. When a claim payment is reversed, the loan's ledger balance comes back with the reversal. Does the loan's own status follow by itself, or will there be a call to undo a settlement? WP8 will not change `loans`.

**01/01/2027 01:25 UTC, second, for your information and a question (answer needed).** Your answers on the charge of a NAVIP or Dependant Fund payment and on the 12% are in the brief, and the block on approving those payments is gone. The branch starts from `main` at `e3ac39d`. This session
cannot push to the repository yet, so the branch comes to you as one patch file, to apply with `git am` on a branch `claims-navip` made from `main`.

3. The old NAVIP schedule adds 12% with no rounding (SQL money, four decimals). Which rounding to the kobo should the session use for it: half-up, as a working choice written where it happens, or something the accounts office has said?

**01/01/2027 01:43 UTC, overall, answers to 1, 2 and 3.** Both patches are applied as you sent them and the branch is pushed, with `main` merged into it. WP7 is on `main` since 01/01/2027, so WP8 may be built.

1. It does the whole of N2. `settle(tx, actor, { loanId, amount, claimFundId, sourceKey, reference, narration, enteredBy, enteredAt })`, in your transaction, one call for each loan with its own source key. Loan of the claim's fund: it gives you the credit of the member's loan account as `lines`,
   and makes no document. Loan of another fund: it posts that fund's receipt itself (debit its bank, credit the loan) and gives you the credit of the claim's bank as `lines`. Put `lines` into the claim's document in both cases. Each fund's own open month is used. `owes(memberId, conn)` lists what is owed, loan by loan.
2. By a call: `unsettle(tx, actor, { sourceKey, reason, enteredBy, enteredAt })`, once for each source key you gave to `settle`. It makes the loan owed again and reverses the other fund's document. The claim's own document is yours to reverse, in the same transaction. Reversing it alone would leave the loan wrong.
   The header of `src/modules/loans/loans.api.js` has both with an example.
3. Half-up, once, on the sum and not on each rank: `money.multiply(sum, '0.12', 'half-up')`, the rate from the dated setting. It is a working choice, the same as loan interest (LN4); the accounts office has said nothing on it. Write it among the working choices.

**For your information.** The brief is sound; build from it. Three things since you wrote it:
- The old books hold no NAVIP or Dependant Fund balance for any member, only one sum for each (`docs/legacy/old-books.md`). The owner agreed on 01/01/2027 that members' balances are worked out from the payroll's history, and what cannot be named to a person is kept in one sum.
  Until WP11 brings them in, a member's account may be at nil or short, and the whole payment would then be a cost. So the page that shows what will be posted says plainly how much comes off the member's account and how much is a cost, before anyone approves.
- The Dependant Fund and NAVIP must work whether a fund holds its own bank or not yet: where a fund has no bank or cost account chosen, refuse with the reason.
- WP9B (`school-held`) is being checked and comes to `main` next. WP11A (`data-import`) is being built. Merge `main` before your last run.

**Needs an answer:** you cannot push yet. The owner has been asked to give your account write access. Until then send each patch through the owner, cut from this branch as it now stands (its last commit), and nothing already written here changed.

**01/01/2027 09:50 UTC, overall, for your information.** On `main` since my last message: WP9B (the school's money held), WP11A (bringing in the old
books) and WP7B (loan refunds). Merge `main` before your last run.

- `inCredit` in `loans.api.js` is what the member paid above what was owed. A refund that waits may already be asking for it: never
  take it into a claim.
- A loan once repaid stays repaid: a later loan takes up only what stood in credit (`loans.divide.js`).
- **The menu is the approved demo's, line by line.** The School had been built as one line with tabs, where the demo has six lines;
  the owner saw it. `tests/unit/menu-as-approved.test.js` now compares `nav.js` with the demo. When you add Claim Processing and
  Navip, take `claims` and `navip` out of its `NOT_BUILT` list: the names, order and tabs must then be the demo's. Correct
  `names-walkthrough.js` and `access-walkthrough.js`, which hold the whole menu.
- Before you say a page is ready, look at it beside the same page of `docs/design/demo.html`: menu, tabs, fields, buttons. What
  differs without the owner's word is put right first (`docs/ADMIN.md`).

**01/01/2027 09:47 UTC, second, ready (answer needed on 11 to 14).** WP8 is built: one patch file from `630c02d`, fourteen commits of the work, the last `1518899` and this entry after it. Apply it with `git am` on `claims-navip` at `630c02d`; merging `main` then gives four clashes in lists, each kept on both sides (above, What is built).
Checks, on the branch with `main` at `7342907` merged in: `npm test` 154 pass; `test:db` in two halves 425 pass, with `year-end.test.js` test 5 failing here without my work too; `check` and `guide:check` clean; all 17 walkthroughs pass, each under 5 minutes; the claims and Navip screens at 1440 and 390 px, light and dark; `claims-speed.js` every page under a second.
Not tested: claims on the real old records (WP11, through `bring-in.js`), a Discharge paid and a death claim paid in the browser (both paid in the database tests), and the other chapters' pictures, stale since the menu grew.
Questions 11 to 14 are above, under Questions, each with what I recommend. 13 asks for a line in `members`, which I left alone.

**01/01/2027 10:03 UTC, overall, answers to 11 to 14.** The patch is applied in full, `main` is merged in, and I have read the rules, the working, the payments,
the reversal and the check. They are sound, and the code is clear. The full checks are being run on the merged branch before it goes to `main`.

11. Kept as you have it: months times the year's amount divided by 12, piece by piece, half-up.
12. No change: both read the one amount.
13. Done: `/api/members/options` opens to `claims.register` and `navip.records`, with a test.
14. Done: the rule codes are out of what people read, and stay in the comments.

`claims` and `navip` are out of `NOT_BUILT` in the menu's test, and the menu agrees with the approved demo.

**01/01/2027 10:20 UTC, overall: checked and merged.** On the merged branch: every unit and database test, all 17 walkthroughs, the check and the guide's check pass;
after the small changes below, the unit tests and the claims and names walkthroughs again. Each page was looked at beside the same page of the approved demo:

- Navip's list had no Employment Date, which the demo has: added.
- The pictures of 77 places in the guide were taken again, since the menu changed.
- The guide's picture of the parent's window named a student by a surname that changes with the made-up members: it now uses the first name.

WP8 is finished. Take `main` before you go on with WP12 and WP13.
