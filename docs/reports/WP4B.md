# WP4B: the owner's answers put into what is built

Branch `answers`, from `main` of 29/12/2026 (`adb0e2b`). No pull request, `main` not touched. Two migrations:
`20261228_160000_add_payroll_code_ippis.sql` and `20261228_160100_add_rank_amount_optional.sql`.

| Commit | Holds |
| --- | --- |
| `fbda3f6` | The designed Excel form (C10), first and by itself, for the other packages |
| `e9856d8` | Receipts and payments have a bank account (A2) |
| `8be7000` | IPPIS total optional, pay codes from payroll (P2 to P4, Q2) |
| `2560041` | Ranks, printouts, shares, dashboard (M3, M4, M7, M9, A9, Y7) |
| `045aa7a` | Guide text and pictures, tests for A3 |

## Each answer, and where it is now

| No. | Now |
| --- | --- |
| A2 | `documents.service.js`: a receipt or payment without a bank account of the fund is neither sent nor approved. The form and the document say so in words. A journal needs none, and what is posted is left alone |
| P2, P3, P4 | An IPPIS month is sent and approved without the schedule's total: "Not entered", with one sentence on the people an import skipped. An empty total takes one out again. When it is there, the gap shows as before. Our own total of each code is on By Pay Code and on the Payroll Posting Summary |
| Q2, P2 | `py_elementtype.ipis` is read when it is there; Pay Codes shows Yes, No or N/A. An unmatched `PR` code proposes a contribution, `PL` a loan repayment, `BP`, `BT`, `PT` and `FP` not for the ledger. A person still chooses and another approves |
| M3, M9 | 22 ranks. A new setting of a rank, Amount May Be Blank, is on for Contract and Retired: blank on Pay Per-Rank means none due. The waiting sentence is gone. A member who has left is not due |
| A9 | The heading and the signatures are in one file, `src/shared/organisation.js`, and on every printout. Balance sheet and surplus: Prepared, Checked, Approved. Vouchers: Entered, Approved, Received |
| M4 | Pay Per-Rank prints its month for every fund |
| C10 | `src/shared/excel.js`: one form for every template and one for every export; the rule is in `CONVENTIONS.md`, Excel |
| M7 | The Beneficiaries tab and the guide say that shares under 100% may be saved and that no claim is paid until they make 100% |
| Y7 | **Was not followed.** Anyone who could open Document Enquiry saw the surplus and the loans on the Dashboard. Now the server gives them only to whoever may see the Balance Sheet and the Surplus and Deficit (`reports.statements`). A surplus is a plus, a deficit a minus |
| A3 | Was followed, without a test. A receipt and a journal to a member's account are now tested: offered on the form, a second person needed, the balance by hand |
| A8 | Followed by the balance sheet and the surplus and deficit: one fund or all. The Trial Balance stays one fund's, see below |
| M2 | Followed: amounts have a start month, a closed month is refused, a past month keeps its amounts (`contributions.test.js`) |
| N3 | Nothing divides a share yet. The order beneficiaries are named in is kept (`beneficiaries.position`), so claims (WP8) can give the remainder to the first |
| A1, Q4, P1, P5, M1, M8, F6, F8, P7, Y6, WP4 | Were followed already. Comments that called A1, Q4, P1 and P5 working choices no longer do |

## Not done, and why

| No. | Why |
| --- | --- |
| A8, Trial Balance | It is the proof of one fund's own books and shows that fund's accounts and members. The owner's answer was read as the two statements. If all funds are wanted there too, it is a small package of its own |
| M9, banks and relationships | "The Administrator keeps" them. Who may is set on Manage Roles; the demo's Accountant may too. Take it off that role if the owner wants it strictly |
| A6 | The real groupings come with the old data; the sheet already groups by the lines of the chart |
| F7 | Which account a payroll month debits waits for the script; unchanged |
| A4, A5, A7, A10, A11 | Not answered. A4 and A7 stay working choices, and the code says they wait |
| N4, Y4, Q11, Q3, Q15 | Matters of the import and of the server |
| Loans, claims, investments, school | Belong to their own packages |

## Choices to know about

- **A bank account of the fund (A2)** is the one named on Fund Type, or an account whose main account has the sub type Bank. An NHQ
  trustee account whose main account is of another sub type does not count.
- **Rank names.** The old code names 17 of the 20. **Midshipman, Acting Sub-Lieutenant and Admiral of the Fleet are the usual names,
  not found in the old code.** The order numbers are ours, not the old ids. The seed adds what is missing only: a database seeded
  earlier gains the four new rows and keeps its old order numbers.
- Every rank in use but Contract and Retired needs an amount. One the Navy does not use can be made inactive.
- Printouts that belong to no one fund (members, static tables, the chart) say "All Funds" in the fund's place.
- The Payroll Posting Summary keeps its lines Taken In, Sent and Approved By beside the voucher signatures. Lists have no signature lines.

## Expectations that changed

| Test | Change | Answer |
| --- | --- | --- |
| `documents.test.js`, a failure in the middle of approving | Uses a journal: its payment had no bank account | A2 |
| `payroll.test.js` | Sending an IPPIS month without a total was refused, now allowed; an empty total was refused, now takes it out | P3 |
| `payroll-walkthrough.js` | "Not sent before the total" became "may be sent, and says Not entered" | P3 |
| `statements.test.js` | The export's heading lines come before its columns, so the row numbers moved; the printed heading is checked whole | C10, A9 |
| `static-tables-walkthrough.js` | The list of ranks, and the new field of Rank | M3 |
| `members-walkthrough.js` | The note on shares is longer | M7 |

## Faults found and put right

- A draft of more than 100 lines opened for editing with its first 100 only; saving it would have lost the rest. Tested.
- The phone picture of a beneficiary change in the guide ringed the app's bottom bar, not Reject and Approve.

## Checks run

On this machine (4 cores, MySQL 8.0.46 in memory):

    npm test                    tests 94, pass 94, fail 0
    tests/db/*.test.js          tests 186, pass 186, fail 0, skipped 0   (20 files, three at a time; MySQL's and MariaDB's clients)
                                SEED=428247: 4002 entries, 20047 lines, 282 balances
    npm run check               1003 files, no problems
    npm run guide:check         10 chapters, 43 sections, 102 tasks, 63 pictures, none to take again
    npm run ledger:check        37 entries, 96 lines, 76 balances: no differences   (demo books and members)
    migrate down, up            the same schema as before
    npm run printouts:render    32 ok, 0 FAIL

| Walkthrough | Result | Time |
| --- | --- | --- |
| `access` | 222 passed, 0 failed | 85 s |
| `system-admin` | 326 passed, 0 failed | 76 s |
| `static-tables` | 863 passed, 0 failed | 66 s |
| `security` | 259 passed, 0 failed | 153 s |
| `ledger` | 92 passed, 0 failed | 36 s |
| `profile` | 179 passed, 0 failed | 54 s |
| `names` | 215 passed, 0 failed | 140 s |
| `demo` | 56 passed, 0 failed | 40 s |
| `installable` | passed | 34 s |
| `members` | 85 passed, 0 failed | 42 s |
| `statements` | 84 passed, 0 failed | 21 s |
| `payroll` | 59 passed, 0 failed | 36 s |

Two failed on their first run, each traced: `static-tables` did not expect the new field of Rank (listed above); `payroll` stopped at
a check written here whose locator matched two elements of one drop-down. The check was corrected, not the app.

Speed, with the limits the scripts hold themselves to:

| Test | Result |
| --- | --- |
| `test:speed` | Every page in under a second; the slowest, Month-End with its checks, 745 ms |
| `test:speed:statements` | Every answer in under a second |
| `test:speed:payroll` | 200,000 lines taken in 21.4 s, approved in 17.7 s (limit a minute); every page in under a second |
| `test:speed:members` | A refresh of 30,000 members in 3.3 s; every page in under a second |

## Not verified

- No real payroll was read. That `py_elementtype` has `ipis`, and how it writes yes and no, is from the owner's words and the made-up
  payroll. A server without the column shows N/A.
- `npm run check` ran without `FORBIDDEN_WORDS`, so no names were checked in commit messages.
- The templates and exports were opened with the program's own reader, not in Excel itself.

## For the next packages

- **Every printout passes `fund:` first in its data** (the fund's name, or `ALL_FUNDS`). `tests/unit/printouts.test.js` fails without it,
  so a printout written before this branch is merged needs that one line.
- Templates and exports use `buildTemplateWorkbook` and `buildExportWorkbook` (`fbda3f6`).
- The lines of `docs/PLAN.md` section 9 on WP4, WP10A and WP4B are the administrator's to change: A1 to A3, A8 and A9 are now confirmed.

## Added by the administrator before the merge

Exports write amounts as Excel numbers (`1,234.50`), not text, so that a column can be added up; one with a third decimal or more than 15
digits stays text. Four tests expected text and were changed. The template and an export were opened in LibreOffice and look as meant.
