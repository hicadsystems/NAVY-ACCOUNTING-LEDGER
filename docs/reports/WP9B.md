# WP9B: money held pays the next charge, and a claim used up

Branch `school-held`, from `main` of 01/01/2027, last merged with `main` at `b8d9a02`, with loans. No pull request. Migrations `20270101_230000` and `20270101_230100`.

## What was done against the brief

| Brief | Done |
|---|---|
| The rule | When a term or a session is approved, what is held of each student charged pays that charge, up to the charge; the rest stays held for the one after. An old charge nobody paid stays owed in full. Money of nobody known, of one who left and of one on claim is not touched |
| The posting | In the term's own document: Money Held is debited and each school's Premiums Due credited. Money held on an older account is taken from that account |
| Seen before the approval | The page says how many students, how much, and what is left to pay. If any of it changed meanwhile, the approval is refused |
| Undoing it | The term's reversal puts the money back as held, for the same students, to the kobo. An upload whose held money paid a later charge is not reversed before that term is: the page names it |
| Where it shows | The schedule, the discrepancy report, the upload, the student's page, Students Fin Record, the Overview, on paper and in Excel. A file is set against what is left to pay |
| Brought in | `bring-in.js` has `held`, for WP11; `toOpen()` and `school:check` count it |
| A claim used up | The fee that takes the last of a claim makes the student Active in the same transaction, with a line of history that says why. They are charged from the next term. The approver sees who, before the approval |
| One claim ever | The used-up claim stays on record with its history, under No Longer on Claim. A second claim is refused, and the answer says why |
| The fee reversed | The student is On Claim again. If a term charged them since, the reversal is refused and names the term |
| Only an On Claim student changes | One who left stays Inactive. Taken back, or put back by the reversal of a session, they are On Claim only while something is left. The same for a claim brought in |
| Claims used up before | The migration makes those students Active, each with a line of history; the way back restores them |

**By hand**, through the routes, with the figures at the top of each file:

| File | Cases |
|---|---|
| `tests/db/school-held.test.js` (13) | Over, short, matched and of nobody; held above one charge and above two; kobo; two accounts; a leaver; one on claim; a new session; approved twice at once; reversed and approved again; all undone |
| `tests/db/school-claim-used.test.js` (8) | Exactly nil; in the middle of a fee; a kobo left; reversed before and after a new term; a leaver, taken back before and after the reversal; a new session and its reversal; brought in with nothing left; no second claim |
| `tests/db/school-held-migration.test.js`, `school-claim-used-migration.test.js` (2 each) | Up, down and up again on a database that already has such records |

## Working choices

Each can be changed if the owner says otherwise.

| | Choice |
|---|---|
| Whose money it is | A row is a student's when the student is known, by the number or by a person's match, even if nothing was owed then |
| Which is used first | The oldest: brought in, then by upload and row |
| The schedule | Leaves out a student whose whole charge money held paid, and says how many and how much. Its Excel can be sent back as the payment file |
| Received in All | Counts what money held paid. From Money Held says how much of it that is |
| An upload's reversal that waits | Stops a new term, as before, so the same money is never given back and used |
| All money held on one page | There is none. The upload and the student show it |
| A claim rejected, or reversed before any fee | Was never used, so the student may be given another, as before. Only a claim that stands, or is used up, is the one claim |
| A student charged by a later term who has left since | The fee that used up the claim is still not reversed: the charge stands |

Nothing was left out as an unknown rule. Still open from WP9: giving money held back to a parent or a school has no rule, so no page does it.

## What the migrations do to an existing database

- **230000** adds two tables (`school_held_uses`, `school_held_brought`) and three columns at zero. No row, charge or posting is changed. What is held already pays the first term approved after it. The way back is refused once money held
  was used or brought in, and then changes nothing.
- **230100** makes Active each student who is On Claim with nothing left of the claim, with a line of history and one in the audit trail. No claim, charge or posting is changed. **They are charged from the next term**, so its total may
  be higher than expected. The way back puts On Claim every Active student with a used-up claim, those the program changed since too.

## Tests rewritten to the new rules

All in `tests/db/school-money.test.js`, where the old rules were stated. None was removed or loosened.

| Test | Before | Now, by hand |
|---|---|---|
| A month that is closed takes nothing | Ojo owes 7,000.00, held 2,100.25 | O2's 600.25 and O3's 500.00 pay: 5,899.75 and 1,000.00 |
| Before a new session | First Term charges 5, 5,400.00; Ojo 11,800.00, Kuje 3,300.00, premiums 20,600.00 | K2's claim ended in the Third Term, so 6 and 6,000.00; 10,699.75, 3,900.00 and 21,200.00 |
| What the pages, the paper and Excel say | K2 and O4 On Claim with 0.00 left; net assets -698,400.00 | Both Active, nobody on claim; -697,800.00. O2 paid 600.25 of the Third Term |
| The check names a difference | Kuje 3,300.00 | 3,900.00 |

## Checks run

On this machine (4 cores, MySQL 8), on the code of `0c5514b`, after the last merge of `main`:

    npm test                 pass 139, fail 0
    npm run test:db          tests 382, pass 379, fail 0, skipped 3   (run in two halves; the 3 are backup tests that need a MariaDB client)
    npm run check            1384 files, no problems (FORBIDDEN_WORDS was not set, so no names were checked)
    npm run guide:check      13 chapters, 60 sections, 168 tasks, 102 pictures, none to take again
    school:check             no differences    (the demo's books: 17 schools, 5 claims, 550.00 held)
    ledger:check             63 entries, 182 lines, 139 balances: no differences
    loans:check              10 loan accounts: no differences

Every walk-through, each with its own database and server, none over five minutes:

| | Passed | Failed | | Passed | Failed |
|---|---|---|---|---|---|
| School's money | 67 | 0 | Access | 222 | 0 |
| School | 59 | 0 | Security | 259 | 0 |
| Ledger | 142 | 0 | Static Tables | 863 | 0 |
| Loans | 84 | 0 | System Administration | 326 | 0 |
| Members | 86 | 0 | Names | 299 | 0 |
| Payroll | 89 | 0 | Statements | 101 | 0 |
| Investments | 65 | 0 | Demo | 56 | 0 |
| Profile | 179 | 0 | Installable | all | 0 |

**Speed**, 5,000 students (`npm run test:speed:school-money`): a term with 5,000 charged is approved and posted in 0.2 s; one with money held of all, 4,700 charged, in 0.4 s; a new session, 3,918 charged, in 0.6 s. Every page is within one second.

## Not checked

- Real old records: everything was run on invented ones. How many claims are used up in the Navy's data is not known here.
- A browser other than Chromium, and paper from a real printer.
- Any live or test server of the Navy: nothing was put on one.
- `npm run css:build` adds one class (`.px-6`) that `main` already lacks in `output.css`. It is not of this package, so it was left.

## What the next package should know

- **WP11** brings money held in with `bringIn.held`, one row a student and account, and the opening balance of the held account must include it. A claim brought in with nothing left leaves the student Active.
- **On Claim means something is left.** Ask what is left of a claim, never only whether one stands (`CONVENTIONS.md`, School).
- What is still to be paid of a charge is the charge less what was paid of it, money held included.

## Between the administrators

**01/01/2027 01:39 UTC, from the WP9B session: ready.** The code is `0c5514b`; only this report came after it. Checks as above. To know or decide:

1. Students whose claim is used up are charged from the next term once the migration has run. Tell the school before its next Initiate Term.
2. A claim reversed before any fee was paid from it still leaves room for another. If "one claim ever" is meant to cover that too, say so: it is a small change. (Needs an answer only if so.)
3. The last merge clashed only in guide pictures. They were taken again from the merged program.

**01/01/2027, overall: merged.** Checked again on `1a0a53b`: every test, the checks and all 16 walk-throughs pass. On 2: it stays as it is. A claim reversed before anything was paid from it was never used, so it does not count as the one claim.
