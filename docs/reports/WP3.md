# WP3: design demo of the School module

Branch `design-school`, from the latest `origin/main`. Only `docs/design/` and this report changed. No pull
request. No new dependency.

Open `docs/design/demo.html` in a browser. The user name picks the person: `school` (School Officer) enters,
`approver` (Approving Officer) approves, `auditor` only looks, `admin` does all; any password. All people,
amounts and accounts are made up, and nothing is saved.

**Most school rules are not confirmed.** Where one is used, the screen says "Waiting for an answer" with its
number (S1 to S17 of `docs/legacy/differences.md`, and Q12), and the question is below with the old code's place
and an example.

## After the owner's review, 28/12/2026

The school's pages are lines of the side menu, under its School heading, instead of a line of tabs: **Overview**
(the old "School" home), **Student Records**, **Payment Processing**, **Student Claims** (the old Claim Processing,
shortened), **School Administration** and **School Reports**. The owner also agreed where the old Utility and Static
Table go:

| Page | Tabs |
| --- | --- |
| Student Records | Existing Students, Former Students, Student on Claim, Parent, Guardian, To Link |
| Payment Processing | Print Payment Schedule, Payment Upload, Print Discrepancy Report, Payment Update, Defaulter for the Year |
| School Administration (`school/admin`) | Initiate Term, New Session Processing, School, School Fee, Class, Amounts, Accounts |

A tab shows only with its permission: Parent, Guardian and To Link ask for `school.parents`, Defaulter for the Year for
`school.payments`, the two term tabs for `school.terms`, the rest for `school.setup`. Search Screens still finds Claim
Processing, Utility and Static Table. Where this report below says otherwise (Utility, Static Table, `school/terms`,
`school/setup`), this table counts.

A page's own tabs now move as the module's tabs do: the one that is opened comes to the middle of a row that
overflows (the owner asked for it). The app's `js/ui/tabs.js` only brings it to the nearest edge, so it needs the same
line as `js/shell/module-tabs.js`.

The app's own menu (`nav.js`) must keep its scroll position, since an Administrator's menu is now longer than a
900 px screen.

## The ten screens to look at first

Each address is added after `demo.html`.

| No. | Screen | Address | What to judge |
| --- | --- | --- | --- |
| 1 | School home | `?user=school#school` | The figures, the schools by level, what waits |
| 2 | A student's page | `?user=school#school/students/1` | The old fields first; payments, claim with fees paid from it, history |
| 3 | Linking old parents | `?user=school#school/setup`, then the To Link tab | A match is proposed; a person confirms it |
| 4 | Print Payment Schedule | `?user=school#school/payments` | All schools or one; export to PDF and Excel |
| 5 | Settling an upload | `?user=school#school/payments/4` | Missing, short, over and unknown, each with an action and a reason (S5) |
| 6 | Approving a Payment Update | `?user=approver#school/payments/3` | The posting shown before it is made |
| 7 | A claim | `?user=approver#school/claims/4` | What is left of it and what has been paid from it |
| 8 | Claim School Reimbursement | `?user=school#school/claims`, then that tab and its button | A school and a voucher number, the old columns, what each claim can still pay (S3, S4) |
| 9 | Utility | `?user=school#school/terms` | Initiate Term: what will move and the checks that stop it (S7) |
| 10 | Accounts | `?user=approver#school/setup`, then the Accounts tab | Which accounts each step would move (Q12) |

A child of a member shows on the member's page too: `?user=school#members/1`, School tab.

## What was done

| Brief | Done |
| --- | --- |
| 1. School home | Students, on claim, this term's charge due and received, defaulters, what waits; schools from the table. The "Soon" mark is gone |
| 2. Students | Current and former; new and edit with every old field and a history; status changes only with a date and a reason; upload that lists every mistake before anything is saved; the student's page |
| 3. Parents and guardians | A member is picked from the register and their details cannot be edited; a civilian is entered; the member's School tab shows their children in the school and payroll's other children to pick from; old names are matched only by a person |
| 4. Schools, classes, fees | Level required; fees by session, term, category, parent status, day or boarding; the termly charge and claim sum as dated settings that a second person approves |
| 5. The term's payments | Schedule, upload, discrepancies, actions with reasons, defaulters, late payment, posting approved by a second person, reversal |
| 6. Claims | Put on claim, claim upload, fee deductions by school with a voucher or by upload, what is left, claim status; never more than what is left; approval posts at once |
| 7. Terms and sessions | A preview of what will move, checks that stop it, a second person, no second run |
| 8. Printouts | 10 templates in `docs/design/printouts/` with samples; added to the Reports page. The nominal roll, discrepancy and student list columns are in the old order |

Whoever entered an upload, claim, deduction, term move or amount cannot approve it, and nobody approves what
concerns their own child. Confirm It Is You comes before approving, posting, reversing and moving a term. Nothing
is deleted once used.

The school posts into the same demo journal. `check-data.js` now also proves that the trial balance of the school
fund agrees, that charges due less payments received is what is owed (per school and in all), that each claim's
sum less the fees paid is what is left and agrees with that student's ledger account, and that all of it still
holds after approving everything that waits and reversing it.

**One slip corrected.** The NAVIP record of NN/9014 started its first rank (01/02/2006) before the member
joined (01/06/2007). It now starts on the date of joining, and `check-data.js` refuses such a date on every
record. This changes two figures quoted in `WP2B.md`: the schedule's premiums are ₦452,000 (not ₦468,000) and
its total ₦506,240 (not ₦524,160).

## The old menu's names and order (the owner's addition)

The school was asked, part way through, to follow the old menu's names and order with our design unchanged.

- School stays one entry of the side menu. It opens the school's home, which is not a tab.
- The tabs are **Student Records, Payment Processing, Claim Processing, Utility, Static Table, Reports**.
- Each old job keeps its old name on the list tab, button or dialog title where it is now done.
- In forms and lists the old fields and columns come first, with the old names in the old order, spelling
  corrected; new ones follow.
- Search Screens finds each job by its old name and opens its tab, and its dialog for someone who may use it.
  It also finds the old spellings "Cliam Upload", "Cliam Reimbursment", "Nominal Role" and "Migreate", and
  "Old Student List".
- `walkthrough.js school-menu` checks the order of the tabs and every name in the table below, at both widths.

The old screens are those of `docs/legacy/screens.md`; the old repository was not opened for this package.

| Old menu | Old job | Where it is now |
| --- | --- | --- |
| Student Records | New Student | Student Records, button New Student |
| | New Student Upload | Student Records, button New Student Upload |
| | Existing Students (and its printout) | Student Records, tab Existing Students; Print List |
| | Former Students | Student Records, tab Former Students |
| | Student on Claim | Student Records, tab Student on Claim |
| Payment Processing | Print Payment Schedule | Payment Processing, tab Print Payment Schedule; Export to PDF, Export to Excel |
| | Payment Upload | Payment Processing, tab Payment Upload, button Payment Upload |
| | Print Discrepancy Report | Payment Processing, tab Print Discrepancy Report; Export to PDF, Export to Excel |
| | Payment Update | Payment Processing, tab Payment Update; button Payment Update on the upload, then a second person approves |
| Claim Processing | Initiate Claim | Claim Processing, tab Claim Payment Proposal, button Initiate Claim |
| | Claim Upload | The same tab, button Claim Upload (S13) |
| | Claim Payment Proposal | Claim Processing, tab Claim Payment Proposal; Export to PDF, Export to Excel |
| | Reimbursement Upload | Claim Processing, tab Claim School Reimbursement, button Reimbursement Upload (S3) |
| | Claim School Reimbursement | The same tab, button Claim School Reimbursement: school and voucher number (S3) |
| | Claim Status (and claim summary printout) | Claim Processing, tab Claim Status; Export to PDF |
| Utility | Initiate Term | Utility, tab Initiate Term |
| | New Session Processing | Utility, tab New Session Processing |
| | Defaulter for the Year | Utility, tab Defaulter for the Year, filtered by Period; Export to PDF, Export to Excel |
| Static Table | School | Static Table, tab School |
| | School Fee | Static Table, tab School Fee |
| | Parent | Static Table, tab Parent |
| | Guardian | Static Table, tab Guardian |
| Reports | Nominal Roll | Reports, tab Nominal Roll |
| | Students Fin Record | Reports, tab Students Fin Record; also a button on the student's page |
| | School Summary Reports | Reports, tab School Summary Reports; also a button on the school's home |

No job of the old menu is gone.

New, after the old ones: Static Table tabs To Link (old parent names waiting for a person), Class, Charge and
Claim Sum, and Accounts; a late payment by a defaulter (S6); approval, rejection and reversal by a second person.

Differences from the old forms and lists:

| Where | Difference | Why |
| --- | --- | --- |
| Student form | Parent Name is picked from the member register, or entered for a civilian | The owner's decision on parents |
| | Parental Status is shown, not chosen | It follows from the parent |
| | Status is shown; it changes only with Change Status | A date and a reason are kept |
| | Age is filled from payroll for a child picked from there | Payroll holds the date of birth (S16) |
| | Day or Boarding is new | The fee table needs it |
| Parental Status values | Ratings, Officers, Civilians, not RATING, OFFICER, CIVILIAN | The names of payroll's classes; the repository's name check refuses the old singular word. The student upload takes either form |
| Guardian and Parent form | Surname, Other Names, Address, Phone Number, Email, Type of Account as before; Relationship is new | - |
| Claim School Reimbursement | School Type is said once above the list, and To Pay and a note follow School Fee | One school at a time |
| Removing a row from the discrepancy list | An action with a reason on the upload | Nothing disappears without a trace |
| Tabs on a phone | The tab strips scroll sideways, as everywhere in the app; a tab near the end opened from Search Screens can be partly off the screen | The tab strips are not to be changed |

Not carried, with the reason:

| Old item | Reason |
| --- | --- |
| Delete on a school, fee, claim, payment or parent | Nothing is deleted once used: a school is made inactive, a posting is reversed |
| The payment API with no caller (`Add`, `Update`, `Delete` of a payment) | No page used it; payments come in by upload |
| The fee column on classes | Nothing reads it (S13) |
| Scaffold pages that change nothing, empty views, the print buttons that printed fund types | Nothing to carry |

## Rules nobody has confirmed

The demo shows the old rule as the working value. Files are in the old repository.

| No. | Question | What the demo does | Old code | Example |
| --- | --- | --- | --- | --- |
| Q12 | Which fund, which accounts, what puts a student on claim | A made-up "School Scheme Fund" and made-up accounts; a premium is owed from the day the term starts; the reason for a claim is written in | No C# names a fund or account (`docs/legacy/school.md` section 15) | First Term 2026/2027: ₦53,000 is raised as due when the term starts, ₦32,000 received, ₦21,000 owed |
| S1 | Are 500 / 1,000 a term and 200,000 / 400,000 a claim current; do parent status or boarding change them | Those figures, as dated settings, by level only | `W/Services/PaymentRecordService.cs:134-141`; `W/Services/ClaimRecordUpload.cs:49-52` | A secondary student is charged ₦1,000 a term; a secondary claim is ₦400,000 |
| S2 | Is a claim a cost when granted, or as each term's fee is paid | When granted: the whole sum is set aside for the student | `API/ClaimRecordApiController.cs:135-146` (`sr_initiateclaim`) | A claim of ₦400,000 is a ₦400,000 cost at once; the other way it would be ₦45,000 in the term that fee is paid |
| S3 | What is the difference between the two reimbursement pages, and which way does the money go | Both pay school fees out of the claim | `Vue/StudentClaim/ClaimReimbursment.vue:129-143`; `W/Controllers/SRClaimRecordController.cs:203-337` | Voucher SWS-PV-0001, NNSS Ojo: ₦45,000 and ₦110,000 leave two claims and the bank, ₦155,000 |
| S4 | What happens when a claim runs out or the student leaves; can a child claim twice | Only what is left is taken; a leaver's balance stays on their account; one claim a student | `W/Services/ClaimRecordUpload.cs:45-46`; `API/ClaimRecordApiController.cs:130-133` | ₦12,000 is left on a ₦400,000 claim and the term's fee is ₦140,000: ₦12,000 is taken |
| S5 | A part payment, an extra, a late payment | Short: defaulter for the whole charge, the money held apart. Over: the charge is paid, the extra held. Late: taken against what is owed | `API/PaymentRecordApiController.cs:149-158`; `W/Services/PaymentRecordService.cs:199-232` | ₦350 paid of ₦500: the student still owes ₦500 and ₦350 is held. ₦600 paid: ₦500 applied, ₦100 held |
| S6 | Can a debt be excused; does owing affect a claim | It can be paid later; nothing is excused and no claim is refused for it | `W/Controllers/SRPaymentRecordController.cs:80-150` (list only) | A student missing from the school's list owes ₦500 until it is paid |
| S7 | Term names, session format, what a new term and session move | First, Second, Third Term; `2026/2027`; a new term charges every active student; a new session also moves classes up and makes the last class leave | `W/Controllers/SRSesssionController.cs:27-56`; `W/Services/SessionService.cs:18-31` | Second Term 2026/2027 would raise 69 charges, ₦52,000 |
| S8 | Should parents link to members | Answered by the owner: yes. A civilian parent is entered | `Vue/StudentRecord/AddOrUpdateRecord.vue:45-63` | - |
| S9 | Is a guardian required; is it a different list from parents | Required on the form, as the old form; its own list. Uploaded students have none | `Vue/StudentRecord/AddOrUpdateRecord.vue:61-63`; `Vue/ParentRecord/ViewGuardian.vue:9,88-108` | - |
| S10 | How are parents and guardians entered today | On the new pages; old names are offered for matching | `Vue/ParentRecord/CreateUpdateParent.vue:44,130,170`; `API/ParentRecordApiController.cs:110-112` | "Mr. Ogbu" waits in Static Table, To Link, for a person to choose |
| S11 | Is the list of 17 schools complete | Those 17, as rows that can be added to | `W/Views/Home/SchoolHome.cshtml:38-367` | 8 secondary, 9 primary |
| S12 | Signature lines on the lists, and whose | None | `W/Views/SRPaymentRecord/`, `W/Views/SRClaimRecord/` (none has any) | - |
| S13 | Is the claim upload still used; is the class fee used | The upload is kept, checked before anything is saved; the class fee is not carried | `W/Controllers/SRClaimRecordController.cs:99-141` | - |
| S14 | Provide the discrepancy Excel and a list of every claim status | The Excel is provided; no export of every claim status | `W/Controllers/SRPaymentRecordController.cs:256-275` | - |
| S15 | May records be deleted | No: `docs/PLAN.md` already says postings are reversed, and the brief that nothing used is deleted | `API/SchoolRecordApiController.cs:121-132` | - |
| S16 | Date of birth instead of a typed age | The age is typed, as the old form; a payroll child's date of birth gives it | `Vue/StudentRecord/AddOrUpdateRecord.vue:84-85` | - |
| S17 | The official name of the scheme | "Welfare Schools Insurance Scheme" | `W/Views/Shared/_SchoolLayout.cshtml:209`; `W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:23-24` | - |

## Choices made in this design, for the owner to see

They are not old rules; say if any is wrong.

| Choice | Why |
| --- | --- |
| Students have a day or boarding field, which the old form lacks | The fee table is by day or boarding, so no fee can be picked without it |
| The parent's status (Ratings, Officers, Civilians) comes from the member's class | It is payroll's, so it cannot drift |
| Only Active students are charged when a term starts; students on claim are not | The old schedule lists active students |
| The middle name is optional | The old form requires all three names; not every child has one |
| The student upload has no parent or guardian columns | As the old file; they are linked afterwards |
| "Record as Defaulters" is offered for a school that sends no list at all | Otherwise the term could never be closed |
| The termly charge and claim sum need a second person; school fees do not | The first two change money; a fee row changes nothing until a deduction, which is approved |

## Checks

Run in this container on the branch as it is.

After merging the latest `origin/main`:

```
$ npm run demo:build
Wrote docs/design/demo.html (1710 KB)
$ node docs/design/check-data.js
  SCH: trial balance ₦2,708,950.00 debit, ₦2,708,950.00 credit, 22 accounts
check-data: every figure agrees
$ npm run check
check: 773 files, no problems
$ npm run printouts:render
ok   (every template, the ten of the school among them)
$ node docs/design/walkthrough.js all
walkthrough all: 36 of 36 runs passed, 815 seconds
```

The school's runs, each inside the 5 minutes while four ran side by side:

```
walkthrough school-pages: 828 checks passed, 0 failed, 96 seconds
walkthrough flows-school-claims: 61 checks passed, 0 failed, 21 seconds
walkthrough flows-school: 53 checks passed, 0 failed, 27 seconds
walkthrough school-menu: 66 checks passed, 0 failed, 38 seconds
walkthrough buttons-school-school-phone: 517 checks passed, 0 failed, 63 seconds
walkthrough buttons-school-school: 541 checks passed, 0 failed, 76 seconds
walkthrough buttons-school-approver: 352 checks passed, 0 failed, 51 seconds
walkthrough buttons-school-admin: 568 checks passed, 0 failed, 82 seconds
walkthrough buttons-schoolclaims-school-phone: 670 checks passed, 0 failed, 78 seconds
walkthrough buttons-schoolclaims-school: 670 checks passed, 0 failed, 100 seconds
walkthrough buttons-schoolclaims-approver: 610 checks passed, 0 failed, 82 seconds
walkthrough buttons-schoolclaims-admin: 706 checks passed, 0 failed, 66 seconds
```

`school-pages` opens every page and every list tab at 1440 and 390 px, light and dark, and each page empty,
loading, failed and refused; it fails on a browser error, sideways scrolling or a half-filled value.

Looked at by eye: each tab of the six at 1440 px and a sample at 390 px, the changed dialogs in dark at both
widths, the home, student, upload, claim, matching, member and posting views, and the school printouts.

## Not checked

- The old printouts' headings and column titles were not compared: no old PDF was available.
- The demo is not the app: there is no server, database or posting engine behind it, and nothing is saved.
- Excel downloads and file uploads are stand-ins: the demo names the columns and offers made-up files.
- The printouts were rendered and looked at, not compared with a PDF from the old system, which was not run.
- Only Chromium was used, at 1440 and 390 px; no other browser, real phone, printer or screen reader.
- Real volumes: the demo has 85 students; the old home page suggests schools of hundreds to over a thousand.
- The school procedures' bodies are not available, so what the old system posted, moved or worked out inside them
  is not known.

## Notes for WP9

- `docs/design/demo/09-school-sums.js` is the whole of the sums and postings, and `02-school.js` shows the shape of
  the records. The posting engine must do the same balanced, once-only postings.
- Keys the database needs: registration number; one claim a student (S4); one charge a student, session and term;
  one term move from a given term; one voucher deduction a claim, session and term.
- Keep the old menu's names, order and field order as the table above has them, and accept both `RATING` and
  `Ratings` (and the other two) in the student upload, as the old files have the first.
- The ten school templates move from `docs/design/printouts/` to `src/templates/printouts/` when the screens are
  built.
- Old parent names are imported as text and linked only by a person.
- WP9 cannot finish its postings without Q12.
