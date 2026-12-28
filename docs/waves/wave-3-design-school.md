# WP3: design of the School module

Branch `design-school`, from the latest `origin/main`. The demo only: you own `docs/design/` and `docs/reports/WP3.md`. WP4
is running beside you in `src/`, `public/`, `scripts/`, `tests/`, `README.md` and `CONVENTIONS.md`: touch none of them. The
owner reviews the demo; merging it is the approval. WP9 builds from it.

## Read first (binding)

`docs/PLAN.md` whole (sections 4 and 10); `docs/OPEN-QUESTIONS.md` (Q12, Q15); `docs/legacy/school.md` whole, the school
procedures in `docs/legacy/sql/procedures.md`, `differences.md` 3 and 4.7 (S1 to S17), `terminology.md`;
`docs/design/README.md`, `docs/reports/WP2A.md`, `docs/reports/WP2B.md`; and the demo source, which you extend. Its look, its
names and its one set of books are approved: keep them.

## Design

**The owner's rule: the school follows the working flow of the old code.** Every page, upload and printout of the old
module gets a place, or is named in the report with the reason. The "Soon" mark on School goes.

1. **School home:** students, on claim, this term's charge due and received, defaulters, what waits for approval; schools
   from the table, never a fixed list.
2. **Students:** current and former; new and edit with every old field (all changes kept in a history; a status changes only
   with its date and reason); upload with every mistake listed before anything is saved; the student's page with payments,
   claim, fees paid from it and history.
3. **Parents and guardians, linked to members** (the owner's decision): a parent who is a member is picked from the member
   register, and their details come from payroll and cannot be edited; a civilian parent is entered here. The member's page
   shows their children in the school, and payroll's `children` list beside them to pick from. The old records hold names only:
   design the page that proposes a match for each old parent and lets a person confirm it. No match is ever made by itself.
4. **Schools, classes, fees:** set-up with the type (primary, secondary) required; fees by session, term, category, parent's
   status, day or boarding; the fixed termly charge and claim sum as settings with the date they take effect.
5. **The term's payments:** payment schedule (all schools, one school; print and Excel in the layout the upload takes);
   payment upload; discrepancies (missing, short, over, unknown student); each settled by an action with a reason; defaulters,
   who can pay later; the update as a posting that a second person approves.
6. **Claims:** put a student on claim; claim upload; fees deducted per school with a voucher, or by upload; what is left of
   each claim; claim status; reports. Never more than what is left. Approval by a second person posts at once.
7. **Terms and sessions:** a preview of exactly what will move (promotions, leavers, new charges), checks that stop it, a
   second person, and no way to run it twice.
8. **Reports and printouts** in `docs/design/printouts/`: payment schedule, discrepancy, defaulters, claim payment report,
   claim summary, nominal roll, student financial record, school fees, school summary; added to the one Reports page.

School Officer (demo user `school`) enters, the Approving Officer approves, the Auditor only looks. Whoever entered cannot
approve; nobody approves what concerns their own child. Confirm It Is You before approving, posting, reversing and moving a
term. Nothing is deleted once used.

## Rules nobody has confirmed

Do not settle S1 to S17 or Q12 by guessing. Show the old code's rule as the working value, say on the screen "Waiting for an
answer" with its number, and list it in the report with the old file and line and an example in naira. No fund or account is
named anywhere in the old school code: use made-up demo accounts and mark each posting as waiting for Q12.

## Figures

The school posts into the same demo journal. `check-data.js` proves: the trial balance still agrees; charges due less
received equals what is owed, per school and in all; each claim's sum less fees paid equals what is left, and agrees with the
ledger. Made-up people only.

Also correct a slip in the present data: in the NAVIP record of NN/9014 the first rank starts (01/02/2006) before the
member joined (01/06/2007). Make `check-data.js` refuse this for every record.

## Check

`npm run demo:build`, `check-data.js`, `npm run check`, the printouts, and the walkthrough: add the school as runs of its own,
each about two minutes, well inside 5 minutes on a busy machine; then `all` once at the end. Every page light and dark, 1440
and 390 px. Look at the screenshots.

## Finish

Commit and push often. `docs/reports/WP3.md`: old pages against new, the questions with examples, what was not checked, the
ten screens to look at first. One message to the administrator, then stop.
