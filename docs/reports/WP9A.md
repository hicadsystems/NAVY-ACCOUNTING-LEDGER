# WP9A: the school's records

Branch `school-records`, from `main` of 29/12/2026. No pull request. Migrations `20261228_090000` and `20261228_090100`, seeds `007_school.sql`
(the 17 schools) and `008_demo_school.sql` (demo grants). **Nothing here posts, charges or shows a balance.** `main` with the owner's answers
(`a2d43ff`) is merged in.

## What was done against the brief

| Brief | Done |
|---|---|
| 1. School Administration | School, Class, School Fee, Amounts. A school added is chosen for a student at once. The class has a level and an order, and no fee. A fee is by session, term, level, parental status, day or boarding. New amounts start from a later month and a second person approves them with Confirm It Is You; 500 / 1,000 and 200,000 / 400,000 are in force. No tab for terms or Accounts |
| 2. Student Records | Existing Students, Former Students, Parent, Guardian, To Link. Registration number unique however it is written; age worked out from the date of birth; a member's child from payroll or typed; a civilian parent; a guardian only while no parent is recorded. Every change is in the student's history, nothing is deleted. The member's page has a School tab, and each page opens the other |
| 3. Student upload | The old columns, a designed template with lists, a check of every row before any is saved, faults by row. The same file again adds nothing, and so does the same file sent by two people at once |
| 4. To Link | People with the old surname are proposed, those with another name in common first. A person chooses; nothing is linked by itself |
| 5. Overview, School Reports | Counts by school, level and parental status; Nominal Roll, student list, schools, fees and School Summary on paper; all but the student list in Excel |
| 6. Menu and names | School in the menu, on the phone's bar where there is room, the old names in Search Screens, three lines in Reports, the demo's roles and privilege names (`school.home`, `school.students`, `school.parents`, `school.setup`, `school.reports`) |
| 7. Places for WP9 | Below |

**Changed in shared places:** `members.settle.js` (two records of one member joined: the students follow), `tables.config.js` (states and relationships in use by the School),
the lists of modules, roles and reports that earlier walk-throughs expect, and pictures of other chapters whose menu or code changed, taken again.

## Working choices, until the Navy answers

| | Choice |
|---|---|
| Parental status | A member of payroll class 1 counts as commissioned, every other member as a rating; a civilian parent is a civilian. It is read from the member, never kept. With no parent, a person says it |
| Session | Starts in September. Offered: this one, the next, and any that has fees |
| Amounts | They start from a later month, and cannot be approved once that month has begun. The first ones stand from January 2026, entered by nobody ("The old system") |
| A child from payroll | Payroll's date of birth, read live. When payroll sends no name, the names are typed |
| Date of birth | Needed in the form. An upload may give an age only: it is kept with its day and grows. Ages 2 to 30 are taken |
| Upload | `DateOfBirth` is an extra column that may be empty. The old columns have no day or boarding, so each student starts as Day. At most 10,000 rows |
| Guardian | Taken off the student when a parent is linked; the history says who it was |
| One person enough | A school, class, fee, student and link need no second person; only amounts do |
| Levels | A school with students, and any class, keeps its level |
| Joining two member records | Refused when the same child is on both: one of the students is put right first |
| School Summary | Strength, Students in the Scheme, Day and Boarding, and Left in Excel. The strengths are added up only when every school of the level has one |
| Own children | The School's people may enter their own child. The approver's own-child rule belongs to charges and claims |
| Heading of the printouts | The scheme's name stands where a fund's would, until WP9 says whose fund the school is |
| Size | 8,000 students in one printout, 60,000 in one workbook |

**Unknown and left empty:** the addresses and strengths of the 17 schools. Correcting one of those schools asks for its address.

## Checks run

On this machine (4 cores, MySQL 8.0.46), on the final code, after the merge of `main` (`a2d43ff`, with WP4B):

    npm test                 tests 101, pass 101, fail 0
    npm run test:db          tests 204, pass 201, fail 0, skipped 3   (the backup tests: no MariaDB client here)
    npm run check            no problems
    npm run guide:check      11 chapters, 47 sections, 115 tasks, 73 pictures, none to take again

The walk-throughs, four side by side, each on its own database and port:

    school         59 passed, 0 failed    28.7 s
    access        222 passed, 0 failed    92.5 s
    demo           56 passed, 0 failed    53 s
    installable    PASSED                 36 s
    ledger         92 passed, 0 failed    42.5 s
    members        85 passed, 0 failed    46.1 s
    names         215 passed, 0 failed   163.2 s
    payroll        59 passed, 0 failed    38.7 s
    profile       179 passed, 0 failed    46.5 s
    security      259 passed, 0 failed   183.1 s
    statements     87 passed, 0 failed    22.1 s
    static-tables 863 passed, 0 failed    70.2 s
    system-admin  326 passed, 0 failed    82.9 s

Before the merge of `main`, `school` also ran five times with the database tests, the speed test and `access` beside it: 59 passed each time,
in 38.1, 31.9, 27.4, 25.3 and 24.6 s.

After these runs only documents changed.

| Asked for | Proved in |
|---|---|
| Rules by hand | `tests/unit/school-rules.test.js`, `tests/db/school.test.js` |
| Two people at once on one registration number; a member's child linked twice; every kind of fault in a file | `tests/db/school.test.js` |
| Every route refused without its privilege; approval confirmed | `tests/db/guards.test.js` |
| 5,000 students, pages under a second | `npm run test:speed:school`: beside 30,000 members, with the walk-throughs running, the slowest page took 55 ms; 5,000 rows checked in 0.3 s and saved in 0.5 s; the whole roll 6.7 s on paper, 0.5 s in Excel |

**Failures met and traced.** On the first run of the earlier walk-throughs `access`, `names`, `statements`, `system-admin` and `demo` failed only where they
list the modules, tabs, roles or reports: the School is new there, and each list now names it exactly. `profile` failed because it was run beside
`members`, and both use port 3040; run apart it passes.

## Notes for WP9

- **Status `on_claim`** is in the table, the lists, the roll and the summary's count; nothing sets it yet. The form for leaving and coming back says so. A student on claim who leaves:
  what becomes of the claim is WP9's to decide, and coming back sets Active.
- **The charge and claim sum of a month:** `setup.repo.js`, `amountFor(kind, period)`, `kind` being `charge` or `claim`. Terms charged and claims granted should copy the amount, so that a later set changes nothing.
- **The fee of a term:** `school_fees`, one row for a session, term, level, parental status and boarding. A group with no fee has no row: say so, never take it as nought.
- **Moving up at a new session:** `school_classes.position` within a level; the last one leaves.
- **Keys still to make, each a unique key:** one claim a student; one charge a student, session and term; one move from a given term; one voucher deduction a claim, session and term.
- **A claim's reason (Q12):** the parent or sponsor has died, or another in writing.
- **Import of the old records:** the parent's name goes into `old_parent_name` as text, the old status into `given_status`, with `RATING` and `Ratings` the same. To Link takes over from there.
- **Places kept by a comment:** `nav.js` (Payment Processing, Student Claims), `core/reports.js` (Students Fin Record and the payment and claim reports), the student's page (payments and claim).
- A new table with a member in it goes into the joining of two member records, as `giveStudents` does.

## Not verified

- Anything against a real payroll or a real old file: names, classes, how the old columns are really filled.
- The choices above with the Navy.
- The PDFs and pictures were made and read on screen, never printed. The Excel files were read back by tests and three were looked at in LibreOffice, never opened in Excel.
- Phones: 390 px in Chromium only.
- Forbidden names in commits: `FORBIDDEN_WORDS` is not set on this machine, so that part of `npm run check` checked nothing.
- The speed on the live server and its disk.
