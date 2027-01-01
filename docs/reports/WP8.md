# WP8: claims and NAVIP

Branch `claims-navip`, from `main` at `bcdf22d`. Brief: `docs/waves/wave-8-claims-navip.md`. Run by the second administrator; checked again and merged by the overall administrator.

## State

Begun 01/01/2027. The brief is written. The building session starts when `docs/PLAN.md` section 9 says WP7 is merged; on 01/01/2027 it says WP7 is under way. Two money questions wait for the owner (the brief, "Waiting for the owner").

## Between the administrators

**01/01/2027 01:18 UTC, second, for your information and a question (answer needed).** WP8 is begun: the brief and this report are on `claims-navip`. Nothing is built yet, and the building session waits for WP7 on `main`. Two money questions are with the owner: the debit of a NAVIP
or Dependant Fund payment where it is not the member's contribution balance, and whether 12% or 10% is added to a NAVIP payment.

Questions, about what WP7 gives:
1. Does `loans.api.js` settle a loan of another fund with the bank-to-bank lines of N2 inside the caller's transaction, or does it credit the loan alone and leave those lines to the caller?
2. When a claim payment is reversed, the loan's ledger balance comes back with the reversal. Does the loan's own status follow by itself, or will there be a call to undo a settlement? WP8 will not change `loans`.
