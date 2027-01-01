# WP11A: the old chart, loan set-up and school records

Branch `data-import`, from `main` of 01/01/2027 (`ccbf4cd`), last merged with `main` at `26e1f2a`, with WP9B. No pull request. Migration `20270101_250000`.

It was built and tested on made-up rows alone. **The real old records have not been read by it.**

## What was done against the brief

| Brief | Done |
|---|---|
| `import:read` | Reads 20 old tables by named columns into a folder (0700, each file 0600). A folder inside the repository, also through a link, or one others can open is refused. So is a database that could still be written to. Members' accounts, balances and passwords are never read |
| `import:try` | The whole load in one transaction, taken back. Counts on the screen, an Excel list in the folder with each row, its result and why |
| `import:load` | The whole load tried first, then kept, one transaction for each step. Run twice, it adds nothing. The person named with `--as` is in the audit trail, with *Brought in from the old system* |
| Entered differently here | The load keeps nothing and lists every difference, first in the list |
| Nothing of a person on the screen | Counts only. An error shows its code; its own words go to `problem.txt` in the folder |
| Banks, ranks, states, local governments | Matched by code, then name. Only missing ones are added; a difference is listed, never written over |
| The chart | Without members' accounts. The fund of each main account from `funds.xlsx`, kept for the balances that come later. One set of books or separate ones |
| Loan types, rates and limits | Each waits for a second person. The review's rate, oldest first; where the type itself says another percentage, that is listed |
| Schools, classes and fees | By the pages' own rules |
| Students, parents and guardians | By the upload's rules. The registration number is kept. A parent whose service number is in the register is linked; the others are under To Link; nobody is linked by a guess |
| Claims | Through `bring-in.js`, posting nothing. Something left: On Claim. Nothing left: Active, the claim used up. The old status is not believed |
| Left out on purpose | Old payments, defaulters, earlier sessions, users, roles, menus, members, balances, postings, loans, contributions: counted in the list, with why |
| Room for later | A later part is one more file in `scripts/import/steps/` and a line in `STEPS` |
| Runbook | `docs/runbooks/old-records.md`. The restore, the setting to read only and the reading were run as written, on a made-up backup in a container with no way out; the try, the load and the three checks on the same made-up rows |

**Where a module had no function that works inside a transaction**, a small one was put beside the page's own, and the page uses the same rules:

| Module | Added |
|---|---|
| `tables.service` | `add`, `every` |
| `chart.service` | `addLine`, `addMain`, `addAccount`; the two last take a number that is given |
| `loans.setup` | `putType`, `putRate`, `putLimits`; the page shows where an item is from |
| `school/setup.service` | `addSchool`, `addFee` |
| `school/people.service` | `enter` |
| `school/bring-in.students.js`, `students.repo` | `students`, `charged`; `leaveMany` |
| `shared/audit.js` | An actor may have an `origin`, put on each of their audit rows |

**One new dependency, for development alone:** `mssql`, the SQL Server driver, for `import:read`. The server never installs it (`npm ci --omit=dev`).

## What the accounts office has to know

1. **Some accounts cannot come in by themselves.** An account under a main account that also has members' accounts is refused, because members' accounts are made by the program there. They are listed for the accounts office.
2. **Two with one number are both refused.** Somebody has to say which is right.
3. **The load is run several times.** Loan types, then rates, then limits can only follow what was approved before. The runbook gives the order.
4. **School fees are used at once.** The page has no second person for them, so the load has none either.
5. **Claims before the first term.** A student charged before the claim comes in is refused, and listed.
6. **`school:check` names each claim with something left** until the opening balances hold the same under Claim Balances.

## Working choices

Each can be changed if the owner says otherwise.

| | Choice |
|---|---|
| What a claim is | The old procedures write two kinds of row in `sr_ClaimRecord`: the claim itself, and each fee taken from it (with a voucher, or an amount to date). `ClaimAmount` of the student is what is left. The claim is what is left and what was used, together. Where the row as granted says another amount, the claim is refused |
| The claim's reason | The old books have none of ours, so it is Other, with *Brought in from the old system, where it is of (date)* |
| On Claim in the old books, with no claim | Active, and listed |
| A rank | Its number above 22 is a title, not a rank: left out. A missing rank whose code is longer than ours allows is refused |
| A state or local government | The name is surer than its code. A local government is matched inside its state only |
| A main account's kind | By the name of its old sub type, then its number. Account types and sub types are fixed here, so they are only listed |
| A main account given another fund later | The fund file is read again and the new fund kept |
| A loan type's fund | That of its loan account. It waits until that fund is set up |
| A rank with no old limit | Entered as nil, and listed, for the second person to see |
| Something rejected by the second person | Not entered again by the next load |
| A school here at another level | Stops the load. Another address, phone or e-mail is listed only |
| A school without an address | Refused by the page's rule, and its students wait for it |
| A class that is not here | Refused: its place in the order is not known |
| A student's class | By the class number of the old record, which the old program moves up, not by its text |
| A student without a date of birth | The age is kept, as of the day of the load |
| Whether a student has left | By the exit date. Marked as left with neither a day nor a reason: refused |
| The same registration number twice | Both refused |
| A guardian without a phone | Not brought in; the page asks for one |
| Current session and term | Not brought in. The first term is begun on the page |

## Rules that are not known, named and left out

- Pay codes of the loan types: the old books have none. The second person gives them.
- A fee of one school or one class: a fee here is the same in every school.
- A rate with no review behind it: the day it starts is not known.

## What the migration does to an existing database

It adds one table, `old_records`, which says which record here each old one is. Nothing else is changed. The way back drops the table: the records that came in stay, but the next load would have to match them again by number and name, and would not know what a person changed since.

## Checks

Run on 01/01/2027 on this branch with `main` at `26e1f2a` in it, side by side.

    npm run check            no problems
    npm run guide:check      13 chapters, 60 sections, 168 tasks, 102 pictures; the two of Loan Type taken again
    npm test                 tests 143, pass 143, fail 0
    npm run test:db          tests 393, pass 393, fail 0, skipped 0   (MySQL 8.0, with the MySQL and the MariaDB backup clients)
    npm run test:import      tests 3, pass 3, skipped 0                (SQL Server 2022; without one: skipped 3, and it says why)
    walkthroughs             16 of 16 pass

Seconds of each walkthrough, four at a time: access 110 s, demo 54 s, installable 36 s, investments 47 s, ledger 53 s, loans 72 s, members 49 s, names 146 s, payroll 62 s, profile 61 s, school 27 s, school-money 69 s, security 194 s, statements 32 s, static-tables 52 s, system-admin 93 s.

`npm run test:speed:import`, 15,000 students beside 30,000 members; the limit is five minutes:

    tried             2837 ms
    loaded            3795 ms
    loaded again      1218 ms

`ledger:check`, `loans:check` and `school:check` find no difference after the load. With claims in, `school:check` names each until the opening balances hold them, and then agrees (tested).

| File | Cases, by hand on made-up rows |
|---|---|
| `tests/db/old-books.test.js` (7) | A folder in the repository or open to others; each step added, there already, differing and refused; tried, loaded, loaded again; corrected by a person in between; approvals and the runs after them; the chart to several funds; a claim with something left, used up, of one who left, and of one charged since; a parent in the register and one not; nothing of a person on the screen |
| `tests/db/old-books-differs.test.js` (4) | Seven things entered differently stop the load and are listed, then put right; a step that fails in the try and in the middle of the load; one set of books; a fund given later; a folder that is not whole; two loads at once |
| `tests/import/read.test.js` (3) | A sign-in that can write refused; every value read as it stands; no member's account and no password in any file; files for that person alone; the fund file kept |
| `tests/unit/old-books-tidy.test.js` (4) | Spaces, dates nobody gave, amounts to the kobo |

The walkthroughs first stopped on this machine, because the encryption key that `.env` names had not been made here. With `npm run key:generate` they ran; nothing in the code was changed for it.

## Not verified

- **The real old records.** What is refused there, and how much, is known after the first `import:try`.
- **The real backup.** The runbook's restore was done with a small made-up backup of the same structure. The size and the time of the real one are not known.
- Windows with WSL: the runbook was run on Linux alone.
