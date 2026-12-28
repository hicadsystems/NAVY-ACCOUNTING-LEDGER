# WP5: members, beneficiaries, contributions

Branch `members`, from the latest `origin/main`. Migration block `05`. WP3 works in `docs/design/` beside you: do not touch
that folder. The payroll link (WP6) follows and takes in the monthly money; you build what it credits.

**Names (the owner, 28/12/2026).** The app uses the old system's names in our design; the approved demo and `docs/reports/WP3B.md` have
them. The module is **Personnel**: Active Personnel, In-Active Personnel, Refresh From Payroll. The other is **Contribution**: Contribution
Generated, Discrepancy, Pay Per-Rank. Old fields and columns come first, in the old order. Routes and privilege ids stay.

**Order of work.** WP4N (`app-names`) is changing `public/`, `nav.js`, the guide and the printouts now. Until the administrator tells you
it is on `main`, build only the server side: section 1's reader, copy, refresh and settling, the beneficiaries and contributions
services, their routes and tests. Then merge `origin/main` and build the pages.

## Read first (binding)

`docs/PLAN.md` whole (sections 3, 4, 5 and 10); `CONVENTIONS.md` whole, "Posting" above all; `docs/reports/WP4.md` and the
header of `src/modules/ledger/ledger.api.js`; `docs/legacy/members.md`, `contributions.md`, `payroll.md` (2.2, 3.6, 3.7, 8,
12, 14), `differences.md` 3 and 4.3; `docs/OPEN-QUESTIONS.md` (Q15); the approved demo (`docs/design/demo.html`, sources
`40-members.js`, `50-contributions.js`, `45-profile.js`) and `docs/reports/WP2A.md`; `docs/reports/WP1P.md`.

## 1. The member register: a read-only copy of payroll

- **Nobody edits a member here, the Administrator included.** No route, screen or upload adds, changes or removes one.
- A member has an internal id; accounts, users, students, loans and claims point at it, never at a service number. The ledger's
  `accounts.member_id` gets its foreign key. Service numbers are matched with space `/` `-` `.` `_` and case ignored, shown as
  payroll writes them, and former numbers are kept.
- **The reader (`src/modules/payroll-source`)** is the only code that opens the payroll connection. Its own settings in `.env`,
  its own read-only login, its own small pool, a time limit. It runs `SELECT` with **named columns** from one list kept in one
  file; never `SELECT *`. `password`, `token`, `reset_hash`, `reset_expires_at` and `password_changed_at` may never be named:
  `npm run check` refuses them, and refuses any other file that opens the connection. A script prints the exact `GRANT`
  (columns named) for the server's owner to run. **Never connect to a real payroll database.**
- What is known of its tables, from payroll's code (types are not known; Q15):
  - `hr_employees`: `Empl_ID`, `Surname`, `OtherName`, `Title`, `gradelevel`, `gradetype`, `payrollclass`, `bankcode`,
    `BankACNumber`, `location`, `command`, `branch`, `Status`, `DateLeft`, `exittype`; and, sent online or not is unknown:
    `Sex`, `Birthdate`, `DateEmpl`, `datepmted`, `email`, `gsm_number`, `StateofOrigin`.
  - `children` (`child_id`, `Empl_ID`, `dateofbirth`, `chactive`), `nextofkin` (`Empl_ID`, `FirstName`, `LastName`, `RShipcode`,
    `MobileNumber`, `NextofkinType`, `IsActive`), `spouse` (`Empl_ID`, `marrieddate`, `spactive`): the other column names, the
    names of children and spouses among them, are not known.
  - Photos seem to be files in a folder of payroll's website, not in the database.
  The reader finds out which listed columns and tables exist, takes those, and says on the refresh page which are missing. A
  missing one shows "Not sent by payroll"; it never stops the refresh and never blanks what an earlier refresh brought.
- **Refresh**, daily and on demand: added, changed, left, returned, renumbered. All or nothing, one at a time, idempotent; with
  a fault or an empty answer the last good copy stays and the page says so. **A refresh that would mark more than a set share of
  members as gone stops and asks** (default 5%, a setting). Refuse to read while payroll is applying a package (`sync_runs`).
- **A number that disappears without a clear successor** is listed. One person proposes who it is now, another approves
  (PLAN section 10). It is never guessed. Settling joins the histories by keeping the older member's id.
- For development and tests: a script makes a made-up payroll database of the shape above, with the awkward cases (a changed
  number, a leaver, a duplicate under two spellings, a missing table, bad dates). No real name or number.

## 2. Pages, as in the approved demo

- Members: search, Active and Left, 25 a page; the member's record: details, family, accounts, statement, contributions,
  documents, beneficiaries, user account, former numbers; tabs of modules not built yet stay out. Statement printout.
- **The money of a member** comes from the ledger by `ledger.api.js` only. Chart and pickers show member accounts by name and
  number (`ledger.accounts.js` says where). A document on the approver's own member account is refused: the check WP4 left idle.
- **Beneficiaries:** the one thing entered here. Shares to two decimals, not above 100% in all; a change replaces the approved
  set only when a second person approves; payroll's next of kin beside them to pick from; history kept; nobody enters or approves
  their own.
- **Users link to a member** (optional, one account each): by the Administrator, with name and photo following as WP1P left ready;
  My Profile shows the linked record.
- **Opening balances** now take member accounts (WP4 refuses them), by service number, all mistakes listed first.

## 3. Contributions

- Amounts by rank, fund and starting month, approved by a second person, never overwritten: a past month keeps its amount.
- What is due from each member for a month, worked out from the rank payroll gives; what was received (empty until WP6), and the
  short, over and missed list built on it. Printouts of the demo.
- Give WP6 one function that credits a member's contribution account in a posting. Post nothing yourself except in tests.
- Not known: M1 to M6. The demo's working choice, marked in one place and listed in the report. Invent nothing.

## 4. Tests

- Real MySQL, two databases, the payroll login with only its named-column grant: prove that it cannot read `password` and cannot
  write. Every refresh case above; a refresh cut off in the middle; two at once; 30,000 members in about a minute, and searches
  under a second (show timings).
- Every route refused without its privilege; **a test that no route can change a member**, read from the app's own route list.
- Settling, beneficiaries, own-account refusal, opening balances with members, figures by hand. `ledger:check` clean at the end.
- A walkthrough of its own, light and dark, 1440 and 390 px, well inside 5 minutes on a busy machine; run it five times with the
  CPU loaded. All earlier ones still pass. Backup and restore with MariaDB's client still passes. Migrations down and up.

## Finish

Conventions, guide chapters, the runbook for the payroll login, `docs/reports/WP5.md` (done, checks with output, working choices,
what waits for a real login, not verified). Commit and push often. One message to the administrator when done or truly blocked,
then stop.
