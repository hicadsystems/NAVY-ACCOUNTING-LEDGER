# WP11A: the old chart, loan set-up and school records

Branch `data-import`, from `main` of 01/01/2027 (`ccbf4cd`), last merged with `main` at `98652ed`, with WP9B. No pull request. Migrations `20270101_250000` and `20270101_250100`.

It was built and tested on made-up rows alone. The administrator then ran the reading and the try on the real old records: both worked, in seconds, and
no student could come in. [What was changed for that](#after-the-first-try-on-the-real-old-records) **has not been tried on the real old records yet.**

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
| `school/setup.service` | `addSchool`, `addFee`, `addClassBefore` |
| `school/people.service` | `enter` |
| `school/bring-in.students.js`, `students.repo` | `students`, `charged`; `leaveMany` |
| `shared/audit.js` | An actor may have an `origin`, put on each of their audit rows |

**One new dependency, for development alone:** `mssql`, the SQL Server driver, for `import:read`. The server never installs it (`npm ci --omit=dev`).

## After the first try on the real old records

The old books leave blank what our upload asks for. Nobody is refused for that any more, and nothing is guessed: what is missing is left blank, shown as
*Not Given*, and listed. **This is for the load alone.** The page for a new student and New Student Upload ask for everything, as before (tested).

| Found | Now |
|---|---|
| No commencement date, or one after today | Blank. The history begins on the day of the load |
| Sex empty or not readable | Blank. A letter typed twice, or with spaces, is read |
| No age, one that is not a number, or one outside 2 to 30 | Blank |
| Parental status misspelt, or `OFF` | Read as what it is |
| Parental status by a word that does not say which of ours | Blank, with the old word in the list. Each word is counted at the head of the list |
| A phone number or an e-mail address that is not valid | Left out, and listed |
| No surname or no first name | Refused, as before |
| Creche, KG, NUR 1, NUR 2 | Added before Primary 1, known by name alone; the later classes move down the order. A child moves up through them to Primary 1. Any other class that is not here is refused, as before |
| A fee of one school or class | Left out, not refused |
| The two that stopped the load were demonstration accounts | The runbook says how to practise on a ledger without the demonstration data. It was done as written, but for the refresh from payroll |

On the pages:

- Every page, list, printout and Excel file says *Not Given*. Two places said *Female* for a student without a sex, and are right now: the list of claims with its Excel file, and the window that pays school fees.
- **Student Records** has a filter: something not given, or the sex, the age, the enrolment date or the parental status alone. **Print List** takes it over.
- Another thing of such a student can be changed without filling in the blanks. What is given cannot be emptied.

### The words the owner is asked about

**Answered on 01/01/2027:** `NCO` and `A/SOL` are Ratings, `MDCO` and `MBCO` Officers, `CD` and `CB` Civilians; the B in `MBCO` and `CB` is a boarder. `Navy`, `D` and `Army` stay
blank and the schools fill them in. What follows is as it was before the answer.

`NCO`, `MDCO`, `MBCO`, `A/SOL`, `Navy`, `D`, `CB`, `CD`, `Army`. They are in one table, `scripts/import/parental-status.js`, and an answer is one line there. A word that is
not in the table is blank too, and is counted at the head of the list, so none is missed. **Answers should come before the load that is kept:** a student who is in is not
changed by a later load, and would be put right on the page.

### What a parental status that is not given does

| Where the program reads it | What happens |
|---|---|
| The charge of a term | Nothing. It is by level, primary or secondary. Who is charged, and how much, is the same |
| A claim, and its amount | Nothing. It is by level too, and the claim comes in like any other |
| The school fee paid from a claim | The fee is by parental status, so none is known and nothing is paid. The remark says why. It is paid once the status is given (tested) |
| The overview | A line *Not Given* beside the three, so the lines still add up to all students |
| The roll | The student is in it, as *Not Given*. Filtered to one parental status, the student is not |
| Linking the parent | A member's payroll class gives the status, a civilian parent makes it Civilians. Either fills the blank |

A child of a member whose payroll class is not known here has no parental status either. That was so before; the list and the remark now say it, and that Personnel has to be
refreshed from payroll.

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
| A class that is not here | Refused: its place in the order is not known. The four classes before Primary 1 are the exception |
| A commencement date after today | Blank, and listed with the date the old books have |
| Left before the commencement date, when both are given | Refused, as the page does |
| A student's class | By the class number of the old record, which the old program moves up, not by its text |
| A student without a date of birth | The age is kept, as of the day of the load |
| Whether a student has left | By the exit date. Marked as left with neither a day nor a reason: refused |
| The same registration number twice | Both refused |
| A guardian without a phone | Not brought in; the page asks for one |
| Current session and term | Not brought in. The first term is begun on the page |

## Rules that are not known, named and left out

- Pay codes of the loan types: the old books have none. The second person gives them.
- A fee of one school or one class: a fee here is the same in every school.
- What nine words of the parental status stand for (above).
- A rate with no review behind it: the day it starts is not known.

## What the migrations do to an existing database

`20270101_250000` adds one table, `old_records`, which says which record here each old one is. Nothing else is changed. The way back drops the table: the records that came in stay, but the next load would have to match them again by number and name, and would not know what a person changed since.

`20270101_250100` lets the sex and the commencement date of a student be empty, and the age together with its day. No row is changed, and what is given is still checked. The way back
is refused, with nothing changed, while a student lacks one of them (tested up, down and up again).

## Checks

Run on 01/01/2027 on this branch with `main` at `98652ed` in it, side by side, after the changes that followed the first try.

    npm run check            no problems
    npm run guide:check      13 chapters, 60 sections, 169 tasks, 102 pictures, none to take again
    npm test                 tests 143, pass 143, fail 0
    npm run test:db          tests 401, pass 401, fail 0, skipped 0   (MySQL 8.0, with the MySQL and the MariaDB backup clients)
    npm run test:import      tests 3, pass 3, skipped 0                (SQL Server 2022; without one: skipped 3, and it says why)
    walkthroughs             16 of 16 pass

Seconds of each walkthrough, four at a time: access 114 s, demo 57 s, installable 36 s, investments 51 s, ledger 53 s, loans 74 s, members 51 s, names 148 s, payroll 65 s, profile 64 s, school 27 s, school-money 71 s, security 198 s, statements 31 s, static-tables 50 s, system-admin 96 s.

`npm run test:speed:import`, 15,000 students beside 30,000 members; the limit is five minutes:

    tried             2571 ms
    loaded            3584 ms
    loaded again      1226 ms

`ledger:check`, `loans:check` and `school:check` find no difference after the load. With claims in, `school:check` names each until the opening balances hold them, and then agrees (tested).

| File | Cases, by hand on made-up rows |
|---|---|
| `tests/db/old-books.test.js` (7) | A folder in the repository or open to others; each step added, there already, differing and refused; tried, loaded, loaded again; corrected by a person in between; approvals and the runs after them; the chart to several funds; a claim with something left, used up, of one who left, and of one charged since; a parent in the register and one not; nothing of a person on the screen |
| `tests/db/old-books-blank.test.js` (8) | Each row of the table above; 12,712 students of that shape tried; the classes and who moves up to which; *Not Given* in every list, page, printout and workbook; the filter; changed with blanks left, filled in, never emptied; the new-student page and the upload as strict as before; a claim of a student with blanks, the charge of a term and the school fee; the migration both ways |
| `tests/db/old-books-differs.test.js` (4) | Seven things entered differently stop the load and are listed, then put right; a step that fails in the try and in the middle of the load; one set of books; a fund given later; a folder that is not whole; two loads at once |
| `tests/import/read.test.js` (3) | A sign-in that can write refused; every value read as it stands; no member's account and no password in any file; files for that person alone; the fund file kept |
| `tests/unit/old-books-tidy.test.js` (4) | Spaces, dates nobody gave, amounts to the kobo |

The walkthroughs first stopped on this machine, because the encryption key that `.env` names had not been made here. With `npm run key:generate` they ran; nothing in the code was changed for it.

## Not verified

- **The real old records with these changes.** They were tried once, before them. What is still refused is known after the next `import:try`.
- **The real backup.** The runbook's restore was done with a small made-up backup of the same structure. The size and the time of the real one are not known.
- Windows with WSL: the runbook was run on Linux alone.

## Tried on the real old records (administrator, 01/01/2027)

`f8837ba`, by the runbook, into a practice ledger without the demonstration data; the restore, the folder and the practice ledger were deleted at
once after. All checks, tests and 16 walkthroughs pass.

- Added: 733 in the lists, 72 in the chart, the four nursery classes, 12,696 students. Every student is in a class of their school's level.
- Refused: 16 students without a surname or first name (the owner has the list), 3 accounts that stand beside members' accounts, a local government
  without a name, and a claim whose amount left the old books do not say.
- Waits: 118 claims for the school's accounts, and the loan types, rates and limits for the funds' loan accounts. **These have not been loaded from
  the real records yet.**
- Not Given: commencement date 12,693, parental status 503, sex 470, age 74.
- The load took ten seconds. A second one added nothing. The three checks found no difference.
