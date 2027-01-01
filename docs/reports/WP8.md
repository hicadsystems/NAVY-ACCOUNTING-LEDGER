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
