# WP8: claims and NAVIP

Branch `claims-navip`, from `main` at `e3ac39d`. Brief: `docs/waves/wave-8-claims-navip.md`. Run by the second administrator; checked again and merged by the overall administrator.

## State

Begun 01/01/2027, from `main` at `e3ac39d`. The brief is written, with the two decisions of 01/01/2027 in `docs/PLAN.md` section 10 (where a NAVIP or Dependant Fund payment is charged; 12% on a NAVIP payout). The building session starts when `docs/PLAN.md` section 9 says WP7 is merged; on 01/01/2027 it says WP7 is under way.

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
