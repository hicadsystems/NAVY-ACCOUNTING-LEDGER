# WP11A: the old chart, loan set-up and school records

Branch `data-import`, from the latest `origin/main`. Migration block `25` (`20270101_25NNNN_...sql`), only if something must be kept to
know a record came from the old books. WP9B (money held, `school-held`) is finishing beside you: do not change `src/modules/school`
beyond what an import must call, and merge `origin/main` before the last run.

This is the part of WP11 that waits for no answer. **No balance, no loan, no contribution and no posting is brought in here**: they wait
for Q1, Q8 and Q26 (`docs/OPEN-QUESTIONS.md`). Build so that they can be added as further steps.

## You will not have the real records

They are confidential and stay with the administrator, who runs the tool on them. You build against made-up rows in a database of the
same structure: `docs/legacy/ledger-structure/navyaccount.sql` in a throwaway SQL Server container (`mcr.microsoft.com/mssql/server:2022-latest`).
Give the made-up rows every fault named in `docs/legacy/old-books.md` and `docs/legacy/differences.md`. If no container can be run, say so at once.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/legacy/old-books.md`; `docs/legacy/school.md`, `static-tables.md` and
`accounts.md`; `docs/legacy/differences.md` (section 1, and every line that names import or WP11); `src/modules/school/bring-in.js`; the modules
of accounts, static tables, funds and loan types; `docs/reports/WP9A.md`, `WP7.md`.

## Three commands, each safe to run again

1. `npm run import:read`: reads the restored old database, read only, into a folder given by the person who runs it, outside the repository,
   readable by them alone. It refuses a folder inside the repository. The SQL Server driver is a development dependency.
2. `npm run import:try`: does the whole load on the ledger's database and takes it back. Prints counts only. Writes an Excel list into the
   same folder: what would be added, what is there already, what is refused, each row with its reason in plain words.
3. `npm run import:load`: the same, kept. One transaction for each step; a step that fails leaves nothing. Run twice, it adds nothing the
   second time. It says who ran it in the audit trail. It refuses a database where somebody already entered something that differs, and lists it.

No name, service number or amount is ever printed on the screen or written to a log.

## What comes in

| Step | From | Rule |
|---|---|---|
| Banks, ranks, states, local governments | `py_Banks`, `ranks`, `sr_state`, `sr_lga` | Matched to what the seeds have, by code and then name; only what is missing is added. A difference is listed, not overwritten |
| Chart | `mainacts`, `npf_Balsheets`, `ac_accounttypes`, `sub_Types`, `npf_Charts` | Only accounts that are not a member's. Which fund a main account goes to is a file the person fills in (`import:read` writes it with every main account and an empty fund): one set of books or separate ones must both work. Empty: that account is listed and left out. Two with the same number in a fund are refused |
| Loan types, rates, limits | `Pf_loanType`, `npf_loantypereview`, `loanPerRank` | Entered as waiting; a second person approves on the pages, as always. The review's rate is used; the type's own percentage that differs is listed |
| Schools, classes, fees | `sr_SchoolRecord`, `sr_ClassRecord`, `sr_SchoolFeeTB`, `sr_SchoolRecordControl` | By the pages' own rules; money set-ups wait for a second person |
| Students, parents, guardians | `sr_StudentRecord`, `sr_ParentRecord`, `sr_GuardianRecord` | By the rules the student upload has. The registration number is kept. Nobody is linked to a member by a guess: a parent whose service number is in the register is linked, the rest go to To Link |
| Claims of students | `ClaimAmount`, `ClaimDate`, `sr_ClaimRecord` | Through `bring-in.js`, posting nothing. Something left: On Claim. Nothing left: Active, claim used up. The old status is not believed |

Old payments of 2022/2023, defaulters, old users, roles and menus are not brought in: count them in the list and say why. Anything else you
find that has no rule is named in the report and left out.

## How

- Loads go through the modules' own functions and their checks, never straight into their tables. Where a module has none for it, add one
  there beside the page's own, small, and say so in the report.
- A record brought in says so wherever its history is shown: "Brought in from the old system".
- Dates of 0001-01-01 are no date. Spaces and letter case in numbers and names are tidied the way the uploads do it.
- 15,000 students load within five minutes; the try as well.
- `docs/runbooks/old-records.md`: restoring the backup in a container with no way out to a network, the three commands, the fund file, what to look at in the
  list, the second person's approvals, deleting the restore and the folder afterwards. Plain words.

## Tests and finish

By hand on the made-up rows: every step added, found already there, different, and refused; run twice; a failure in the middle; a folder in
the repository; the chart to one fund and to five; a claim with something left, used up, and of a student who left; a parent in the register and one not;
nothing of a person on the screen or in a log. Tests that need SQL Server are kept apart (`npm run test:import`) and skip, saying so,
where there is none; the load is tested in `test:db` from files. Afterwards `school:check`, `ledger:check` and `loans:check` agree.
`npm test`, `test:db`, `check`, `guide:check` and every walkthrough, in parts side by side.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP11A.md`, begun now and not at
the end: done, checks with output, working choices, what the migrations do to an existing database, not verified. A rule that is unknown is
named and left out, not invented. Commit and push after each step. One message to the administrator when done or truly blocked, then stop.

## After the first try on the real old records (01/01/2027)

The reading and the try ran as the runbook says, in seconds. The screen showed nothing of a person. But no student could come in: the old
books leave blank what our upload asks for. The old program never asked for it again, so **a student is not refused for what the old
books do not say. What is missing is left blank, shown as Not Given, and listed. Nothing is guessed or made up.** This is for the
load alone: New Student Upload and the page for a new student ask for everything, as now.

| Found | Do |
|---|---|
| No commencement date: 12,709 of 12,712 | Blank |
| Sex empty or not readable: about 470. `MM`, ` M` and ` F` are readable | Blank; the readable ones are read |
| No age: 69. An age outside our limits, or not a number: a few | Blank |
| Parental status by another word. Plain misspellings of Civilian (`CIVILAIN`, `CIVLIAN`, `CIVILAN`, `CILIVIAN`) and `OFF` for Officer | Read as what they are |
| Parental status by a word that does not say which of ours: `NCO`, `MDCO`, `MBCO`, `A/SOL`, `Navy`, `D`, `CB`, `CD`, `Army` and a few more, about 500 | Blank, with the old word in the list. The owner is asked what they stand for. Keep the words in one table in the code, so an answer is one line |
| A phone number or an e-mail address that is not valid: 4 | The student comes in without it, and it is listed |
| No surname or no first name: 16 | Refused, as now |
| Classes Creche, KG, NUR 1 and NUR 2, of the primary schools, with about 1,220 students | They are added, in the old order, before Primary 1, and by this one rule alone: they are known by name. A child moves up from each to the next, and from NUR 2 to Primary 1. The same classes on the page afterwards, editable as the others |
| 12 school fees of 2022, each of one school or class | Left out, not refused: the fees of today are entered on the page |
| Both things that stopped the load were our own demonstration accounts | Nothing in the code. The runbook says to practise on a ledger without the demonstration data, and how |

Where a blank reaches:

- `school_students` lets sex, age and commencement date be empty (`given_status` already can), by a migration of block `25`. The checks of the table
  still hold for what is given.
- Every page, list, printout and Excel file that shows one of them says Not Given, and none breaks. Look at each use.
- A person who changes another thing of such a student is not made to fill in the blanks first; once given, a value cannot be emptied.
- Student Records can be filtered to those with something not given, so the school can complete them.
- Who is charged, and how much, does not change. Say in the report what a blank parental status does wherever the program reads it.
- A claim of a student with blanks comes in like any other.

Test each row of the table on made-up rows, and the try with 12,700 rows of this shape.
