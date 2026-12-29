# WP9A: the school's records

Branch `school-records`, from the latest `origin/main`. Migration block `09`. WP4B and WP10 work beside you: leave `src/modules/ledger`, `documents`, `payroll*`, `contributions` and investments alone. **Nothing in this package posts or shows a balance.** Terms, charges, payments, claims and their postings are WP9, after the database script.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/decisions/Answers.md` whole; `docs/legacy/school.md` whole, with its faults not to copy; `docs/reports/WP3.md` whole ("After the owner's review" counts over the rest); the approved demo (`docs/design/demo.html`; sources `02-school.js`, `42` to `49`), `docs/reports/WP3B.md` and `WP3.md` for the old names and order; `docs/reports/WP5.md` and `src/modules/members` for children and members.

## Build

1. **School Administration** (`school/admin`): School (the 17 loaded; one added is usable at once, S11), Class (with its level and order; no fee, S13), School Fee (session, term, level, day or boarding, parent's status), Amounts (the termly charge and the claim sum by level, from a month on, a second person approves: 500 / 1,000 and 200,000 / 400,000 stand until told otherwise, S1). The term tabs and Accounts come with WP9: no tab for them yet.
2. **Student Records:** Existing Students, Former Students, Parent, Guardian, To Link. Registration number unique; date of birth, with the age worked out (S16); day or boarding; class and school; a member as parent from the register, choosing one of the member's children from payroll or typing one, or a civilian parent; a guardian only when no parent is recorded (S9). A parent's status comes from the member's class. Leaving, coming back, changing class or school keep their history; nothing used is deleted (S15). What comes from payroll is never edited here. The member's page gets its Children in School, both ways.
3. **Student upload:** the old columns, an .xlsx template by the owner's Excel rule (WP4B writes it into `src/shared/excel.js`; merge `origin/answers`' first commit or `main` when it is there, and do not write a second style). Every row is checked before any is saved, faults are named by row, the same file twice adds nothing twice. `RATING` and `Ratings` are the same.
4. **To Link:** old parent names wait here for a person to choose the member or the civilian parent; nothing is guessed.
5. **Overview** and **School Reports** as far as the records reach: counts by school, level and status; Nominal Roll, the student list, the fees, on paper (the approved templates) and in Excel. A figure that needs WP9 is left out, not shown as nought.
6. Menu lines under School at the place and in the names `nav.js` keeps; the phone's bar; old names in Search Screens; lines in `core/reports.js`; roles: the School Officer enters, others look, as the demo has it; privileges with `school.records`, `school.parents`, `school.setup`, `school.reports` or the demo's names where they differ.
7. Leave WP9 clear places to join: the student's status "on claim", the charge of a term, and the keys WP3's notes list. A claim's reason (Q12) is: the parent or sponsor has died, or another in writing.

## Tests and finish

Rules by hand; two people at once on one registration number; the upload with every kind of fault; a member's child linked twice refused; every route refused without its privilege; 5,000 students with pages under a second. A walkthrough of its own, light and dark, 1440 and 390 px, well inside 5 minutes, five times under load; all earlier ones pass, and a failure is traced, never just run again. A guide chapter with pictures. `docs/reports/WP9A.md`: done, checks with output, working choices, notes for WP9, not verified. Commit and push often. One message to the administrator when done or truly blocked, then stop.
