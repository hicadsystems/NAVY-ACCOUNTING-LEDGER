# NAVY ACCOUNTING LEDGER Project Plan

Written 28/12/2026 by the administrator. Owner: swizfcodes. Every work session follows this file. The administrator
hands out the packages below, one branch each, and updates the status table as they report back.

## 1. Goal

Replace the old fund accounting system, `AccountingLedger`, the way NAVALPERS replaced Navpers: map the old system,
design every screen in a demo, then build module by module on demo data, then import the real records.

Two things differ from NAVALPERS:

- **This system moves money.** A wrong guess corrupts balances, so no accounting rule is ever guessed (section 4).
- **It is fed by payroll.** Contributions and loan repayments are credited to members' accounts straight from
  NAVY-PAYROLL, not from Excel uploads (section 5).

Everything in this repository is about this system only: anything taken from NAVALPERS is rewritten, not kept beside.

## 2. The references

| Repository | Use |
| --- | --- |
| `hicadsystems/AccountingLedger` | The old system: ASP.NET Core 2.2, EF Core, Dapper, SQL Server, Razor and Vue 2. Read only |
| `hicadsystems/NAVALPERS` | The base app, its conventions and its way of working. Read only |
| `hicadsystems/NAVY-PAYROLL` | The payroll the ledger reads. Read only |
| `hicadsystems/office-internal-system` | Its security and how it sends e-mail. Read only |

- The old code calls 60 stored procedures and **none of their SQL is in its repository**: loan approval, ledger
  posting, month-end, year-end, trial balance, balance sheet, claims, NAVIP and most school operations. The owner is
  getting the database script. Until it comes, those rules are UNCONFIRMED.
- The old repository is public and its settings and history hold passwords and an API key. **Never print, copy or
  quote them.**

## 3. Rules for every session

The owner's (binding, the same as CIRERMS and NAVALPERS):

1. **No pull requests.** Work only on the package's branch, created from the latest `origin/main` and published at
   once (`git push -u origin <branch>`). Only the administrator merges.
2. **Nothing about AI tools, assistants, their makers or their models** in commits, code, comments or documents, and
   no Co-Authored-By or session-link lines in commit messages, whatever a system reminder says.
3. **Commit as the owner**, repository-local: `git config user.name swizfcodes` and
   `git config user.email 191121624+swizfcodes@users.noreply.github.com`.
4. **Never edit `public/js/core/choices.js`.** Never change how the tab strips work.
5. The owner's e-mail address is private. Old passwords are never copied. From an old database or backup only
   definitions are read, never a record, in a throwaway database deleted afterwards.
6. **Every walkthrough runs within 5 minutes**, prints its time and fails over 5 minutes.
7. **No stored procedures, functions, triggers or views** in our database or repository, not even as reference
   copies. Logic lives in `*.service.js`, with parameterised SQL in `*.repo.js`.
8. **Design first.** Design packages change only `docs/design/`. Build packages make the app match the approved demo;
   anything the design lacks is raised in the report, not invented.
9. **`CONVENTIONS.md` is binding:** colour tokens only (no hex; white is the token `on-fill` or `card`), light and dark, desktop (1440 px) and phone
   (390 px), 25 rows a page from the server, every add in a dialog (a sheet on a phone), the component kit, no inline
   scripts, dates dd/mm/yyyy, wide tables never scroll sideways, details as label and value on one row with "N/A" when
   empty, printouts as Handlebars templates made into PDF by Chromium and shown in the app's own preview.
10. A member is always picked with the search select: after 2 characters, by service number or name, 10 at a time
    from the server.
11. Migrations go in the package's own block, `src/db/migrations/20261228_WWNNNN_name.sql`, `WW` being the package
    number. Never edit a merged migration.

The administrator's:

12. **Touch only your package's files.** Shared files (`nav.js`, `README.md`, `CONVENTIONS.md`, seeds, the demo source)
    change only in your own lines. Two running packages never share files; the briefs see to it.
13. **Report twice at most: blocked, or done.** One message to the administrator, then stop. Blocked means a rule is
    unknown, access is missing, or the brief contradicts the code: say what was tried and what is needed.
14. **Done needs proof:** the commands run and their real output, screenshots looked at, and
    `docs/reports/<package>.md`. Anything not checked is named as not checked. A failing test is reported, never
    skipped, loosened or deleted.
15. **No session** starts other sessions, merges, pushes to `main`, writes to another repository, or touches the live
    server or the payroll database.
16. No new dependency without saying why in the report. Exact versions.

## 4. Money rules

Binding on every package. A change to any of them needs the owner.

1. **One way in.** Only the posting engine (`src/modules/ledger`) writes journal entries or balances. Every other
   module calls it.
2. **Every posting balances:** total debit equals total credit, checked on the server, within one fund.
3. **All or nothing.** A posting, its balances, its audit row and the source record's status change in one database
   transaction.
4. **Never twice.** Each posting carries a unique source key (for example fund, payroll source, class, period), enforced
   by a unique index.
5. **Never edited, never deleted.** A mistake is reversed by a linked opposite entry. An entry is reversed once.
6. **Closed periods stay closed.** Nothing posts to a closed month. A correction goes to the open month.
7. **Exact amounts.** `DECIMAL(19,2)` in the database, strings in JSON, integer kobo (`BigInt`) for arithmetic, one
   shared money helper. No floating point, no `parseFloat` or `Number` on an amount. NAVALPERS's
   `decimalNumbers: true` in `src/db/index.js` is **turned off**. Any rounding is written down where it happens.
8. **Two people.** Whoever enters a transaction cannot approve it. The server checks it.
9. **Balances can be rebuilt.** A check recomputes every balance from the journal and must find no difference.
10. **Periods are one type everywhere:** a year and a month, stored as `YYYYMM`.
11. **Every money rule has an automated test** with figures worked out by hand in the test.
12. **Nothing guessed.** An unconfirmed accounting rule is a blocker or a named setting, never an invention.

## 5. The payroll link

- The ledger runs online, on the server the online payroll uses, with **its own database** and a **read-only** login to
  payroll's six class databases. It never writes there.
- Payroll keeps deductions in two places, its own and those imported from **IPPIS**. Each has a service number, a period, a pay
  code and an amount. A class has **one month**, and payroll's word for IPPIS on each pay code says which of the two amounts counts: IPPIS's when it
  says Yes, and the Navy's in every other case. Where IPPIS has nothing for a person, what the Navy calculated counts (the owner, 30 and 31/12/2026 and 02/01/2027).
- **Pay codes are set up on a screen,** not in code: accounts staff match each payroll code to a fund and to a
  contribution or a loan type. A code with no match is shown, never silently dropped.
- Codes that are not in use in payroll are left out of that screen, unless matched or met with money. Payroll switches some off after the month
  they are collected, so a code's status never decides whether money counts (31/12/2026).
- Only months payroll has **published** are taken, never a half-loaded one.
- Take in, match to members, compare with payroll's own totals, list what is unmatched, short or over, then an officer
  approves and everything posts at once. The approval step is the administrator's proposal; the owner may drop it.
- Payroll skips a person it cannot find when it imports an IPPIS file, so the total IPPIS paid is entered and compared,
  and the gap shown.
- To confirm on the server: that the published monthly figures really reach it.
- **Members come from payroll and nobody edits them here** (the owner): no add, edit, upload, leaving or change of number
  on any screen, for any role, the Administrator included. Payroll's central database holds each person (`hr_employees`),
  with a photo, and their `children`, `spouse` and `nextofkin`, all by service number. The ledger keeps its own read-only
  copy, refreshed by a daily job and on demand, and shows when it was last refreshed. A mistake is corrected in payroll.
- A member has an internal id here, and every account, loan, claim, student and user points at that id. When payroll
  changes a service number the copy follows it and keeps the former number. A number that disappears without a clear
  successor is listed for a person to settle, never guessed.
- `hr_employees` also holds passwords and reset codes. The payroll login is granted **named columns only**, never the
  whole table.

## 6. Scope

Accounts (funds, chart of accounts, receipts, payments, journals, month-end, year-end, trial balance, balance sheet,
surplus and deficit), Members and beneficiaries, Contributions, Payroll link, Loans, Claims, NAVIP, Investments,
**School** (students, parents and guardians, schools, fees, payments, claims, defaulters, terms and sessions; required
by the owner), Static Tables, Reports, System Administration (users, roles, audit trail).

## 7. Packages

| Pkg | Branch | Scope | Needs merged first |
| --- | --- | --- | --- |
| WP0 | `legacy-map` | `docs/legacy/`: every page, table, upload, report and rule of the old system; keep, rename, change, add | plan |
| WP1 | `base-app` | NAVALPERS copied and stripped to its shared parts, renamed, running | plan |
| WP1S | `security-mail` | Two-step sign-in, lockout, confirmation before sensitive actions, request and header protection, encrypted backups, e-mail and daily jobs, from `office-internal-system`. Migration block `02` | WP1 |
| WP2A | `design-accounts` | Demo: shell, accounts, members, contributions, payroll link | WP0, WP1 |
| WP1P | `user-profile` | My Profile: photo, own contact details, sign-in security, the linked member. Migration block `14` | WP2A |
| WP2B | `design-loans-claims` | Demo: loans, claims, NAVIP, investments, reports | WP2A |
| WP3 | `design-school` | Demo: School | WP2B |
| WP4 | `ledger-core` | Funds, chart, posting engine, receipts, payments, journals, periods, trial balance. **Built alone** | WP1S, WP2A; the database script to finish |
| WP4N | `app-names` | The approved names, order, menu, tab movement and sign-in page in the app. Migration block `15` | WP3, WP3B, WP4 |
| WP5 | `members` | Members, beneficiaries, contributions | WP4 |
| WP6 | `payroll-link` | Section 5 | WP5 |
| WP7 | `loans` | Application, eligibility, approval, repayment, reversal | WP6 |
| WP8 | `claims-navip` | Claims, NAVIP | WP7 |
| WP4B | `answers` | The owner's answers of 29/12/2026 put into what is built. Migration block `16` | WP6 |
| WP6R | `payroll-rehearsal` | NAVY-PAYROLL itself run here with made-up people, joined to the ledger. Migration block `17` | WP6, WP4B |
| WP6P | `payroll-one-month` | One payroll month for a class; the pay code's own Yes or No says IPPIS or Navy. Migration block `18` | WP6R |
| WP6C | `contributions-yearly` | A fund is collected every month or once a year; once a year, in the month its money comes in. Migration block `19` | WP6P |
| WP9A | `school-records` | Schools, classes, fees, parents, guardians, students, nominal roll: nothing that posts | WP3, WP5 |
| WP9 | `school-payments` | Terms, charges, payments, claims and their postings. Migration block `22` | WP9A |
| WP9B | `school-held` | Money held pays the student's next charge; a claim used up makes the student Active again. Migration block `23` | WP9 |
| WP10A | `statements` | Balance sheet, surplus and deficit, the Reports page. Reads only | WP5 |
| WP10 | `investments` | Investments. Close the Year follows when A5 is answered | WP10A |
| WP10Y | `close-the-year` | Close the Year. Migration block `21` | WP10 |
| WP11 | `data-import` | The old records, matched to the old trial balance to the kobo | WP5 to WP10; the database |
| WP12 | `parallel-run` | Both systems side by side for one full month at least | WP11 |
| WP13 | `guide` | User guide and technical handbook | WP10 |

At most three sessions run at once. WP9 and WP10 can run beside WP5 to WP8.

**Two administrators** (owner, 01/01/2027). The overall administrator keeps WP7, WP9B and WP11, checks every branch and alone merges into `main`. The second administrator runs WP8, WP12 and WP13: writes their briefs, has them built and checks them, then hands over the branch
with its report. Migration blocks: WP8 `24`, WP11 `25`, WP12 and WP13 `26`. Each keeps to the files of its own packages.

## 8. Merging

The administrator checks each branch (`docs/ADMIN.md`) and merges it. **These wait for the owner's go-ahead:**

- a design demo (merging it is the approval);
- a money rule that is unknown, disputed or different from the old system's;
- a change to sections 3 to 6, or a feature of the old system dropped;
- anything that touches payroll, the live server, real records or a password;
- a failing check, or a loss of something already merged.

## 9. Status

| Pkg | State |
| --- | --- |
| WP0 | On `main`, 28/12/2026: 286 items in `docs/legacy/differences.md` |
| WP1 | On `main`, 28/12/2026 |
| WP1S | On `main`, 28/12/2026. A route that changes an account or a role asks `modules/access/access.rules`. The payroll connection (WP6) needs TLS or the same public-key decision as `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` |
| WP2A | On `main`, 28/12/2026, approved by the owner |
| WP1P | On `main`, 28/12/2026. The linked member's panel and photo come with WP5 (`src/shared/account-photo.js`) |
| WP2B | On `main`, 28/12/2026; approved by the owner. The formulas marked "Waiting for an answer" go to the accounts office |
| WP4 | On `main`, 28/12/2026. Year-end (A5) and the real funds and chart wait for the database script; working choices A1 to A4 wait to be confirmed |
| WP3 | On `main`, 28/12/2026; approved by the owner. Funds, accounts and postings (Q12) wait for the database script |
| WP3B | On `main`, 28/12/2026; approved by the owner |
| WP4N | On `main`, 29/12/2026 |
| WP5 | On `main`, 29/12/2026. No contribution upload (M1); no real payroll has been read yet |
| WP6 | On `main`, 29/12/2026; Q4, P1 and P5 agreed by the owner. No real payroll has been read yet, and money goes to the fund's NHQ trustee account since 31/12/2026 |
| WP10A | On `main`, 29/12/2026. A6 to A9 and the separate line for earlier years not yet closed wait to be confirmed. Close the Year (WP10) must keep its own entries out of the Surplus & Deficit Report of the year it closes |
| WP4B | On `main`, 29/12/2026 |
| WP6R | On `main`, 29/12/2026: two months of six classes of the real payroll app, every posting and balance equal to payroll's (docs/reports/WP6R.md). Months worked out by the old payroll may be posted; none by NAVY-PAYROLL until Q19 is closed |
| WP6P | On `main` 31/12/2026: `docs/reports/WP6P.md` |
| WP6C | On `main` 31/12/2026: `docs/reports/WP6C.md` |
| WP9A | On `main`, 29/12/2026. The owner confirmed parental status from the payroll class and the session from September; uploaded students start as Day until told otherwise |
| WP10 | On `main`, 29/12/2026, without Close the Year (A5). Nothing can be placed until a fund's four investment accounts are chosen and approved; old deposits and shares come in with WP11 (`bringIn`) |
| WP7 | On `main` 01/01/2027: `docs/reports/WP7.md`. Nothing can be lent until a fund's loan types, rates and limits are approved. Money above what a member owes stays in credit for their next loan; it is given back on Loan Refund (WP7B) |
| WP7B | On `main` 01/01/2027: `docs/reports/WP7B.md`. Money above what a member owes is refunded by cheque, entered by one person and approved by another |
| WP10Y | On `main` 31/12/2026: `docs/reports/WP10Y.md`. A closed year cannot be opened again from a page (A4) |
| WP8 | Merged 01/01/2027: claims, their approval and payment, claim types, NAVIP records and schedule, the reports (`docs/reports/WP8.md`) |
| WP9 | On `main` 31/12/2026: `docs/reports/WP9.md`. A fund may have no members' account. |
| WP9B | On `main` 01/01/2027: `docs/reports/WP9B.md`. Students whose claim was used up before are charged from the next term: tell the school before its next Initiate Term |
| WP11 | Under way since 01/01/2027: the old books are read (`docs/legacy/old-books.md`); Q1 and Q26 wait for the owner and the accounts office. The set-up and school records (WP11A) are on `main` since 01/01/2027: `docs/reports/WP11A.md`. Loaded into a practice ledger from the real records: 12,696 of 12,712 students, 16 without a name refused, a second load added nothing. The old words for a parental status are answered (section 10). Balances, members and loans come next Members' balances and loans out of payroll's history (WP11B) are on `main` since 01/01/2027 and were tried on the real files: `docs/reports/WP11B.md` |
| WP12 | The plan is agreed and on `main` (`docs/waves/wave-12-parallel-run.md`). The run waits for its section 2: the opening figures, the banks, the server. February 2027 at the earliest |
| WP13 | On `main` 01/01/2027: `docs/reports/WP13.md`. The guide, its pictures and the technical handbook are of that day |

## 10. Decisions

| Date | Decision | By |
| --- | --- | --- |
| 28/12/2026 | New repository `NAVY-ACCOUNTING-LEDGER`; the old one is the reference only | owner |
| 28/12/2026 | The School module is in | owner |
| 28/12/2026 | Accounts are credited straight from NAVY-PAYROLL; some deductions come from IPPIS | owner |
| 28/12/2026 | Online, on the server the online payroll uses | owner |
| 28/12/2026 | CIRERMS's and NAVALPERS's rules apply here | owner |
| 28/12/2026 | At most three sessions; the administrator checks and merges, and brings critical matters to the owner | owner |
| 28/12/2026 | NPF stands for Non-Profit Funds; printouts and screens use that. Confirmed after being shown that the old system says Non-Public Fund | owner |
| 28/12/2026 | The owner will provide the old database's script (Q1) | owner |
| 28/12/2026 | Security and e-mail are taken from `office-internal-system` | owner |
| 28/12/2026 | The old system is not reachable from outside, and has been out of use since May 2025 | owner |
| 28/12/2026 | School follows the working flow of the old code | owner |
| 28/12/2026 | Until told otherwise: the Accountant, Loans Officer or School Officer enters, the Approving Officer approves, the Auditor only views | administrator |
| 28/12/2026 | Same stack as NAVALPERS: Node 20, Express, MySQL 8, Tailwind, plain JavaScript modules | administrator |
| 28/12/2026 | A user account may be linked to the member it belongs to; it still works without one (replaces: users are not tied to a member) | owner |
| 28/12/2026 | Members are loaded from payroll and their details cannot be edited here by anyone | owner |
| 28/12/2026 | Members link to users, to their children in the school, and to everything the old system kept by person | owner |
| 28/12/2026 | The layout of the accounts demo is approved | owner |
| 28/12/2026 | The colours are the old system's navy, blue and white, not NAVALPERS's teal | owner |
| 28/12/2026 | Approval posts at once; there is no separate posting step | owner |
| 28/12/2026 | The fund is chosen at sign-in, as in the old system, and can also be changed from the top bar | administrator |
| 28/12/2026 | The accounts demo, second round, is approved | owner |
| 28/12/2026 | Beneficiaries and their shares are entered in the ledger and approved by a second person: the one thing about a member that is entered here. Payroll's next of kin is shown beside them, read-only | owner |
| 28/12/2026 | An approver may approve a whole payroll month, or its reversal, that includes their own contribution; never a single payment, loan, claim or other document of their own | owner |
| 28/12/2026 | Settling a service number that changed needs a second person, since it joins two people's money histories. The Administrator and the Accountant may refresh and propose; an Approving Officer or an Administrator other than the proposer approves | administrator |
| 28/12/2026 | Members payroll no longer knows come in with the old records (WP11), marked as not in payroll; nobody types one in | administrator |
| 28/12/2026 | Rank and class names shown are payroll's own once its lists are seen; the usual full names until then | administrator |
| 28/12/2026 | A linked account whose member has no payroll photo may upload its own | administrator |
| 28/12/2026 | Loans, claims, NAVIP, investments and reports demo approved. Not carried from the old system: editing or deleting a loan application, changing a status by hand, the approval upload, the month-to-month variance list, fund rates | owner |
| 28/12/2026 | Once the school demo is done, the administrator gathers every open question and every decision still to make, each with a recommendation, in one document: what the old stored procedures can answer, what they cannot and who can (`docs/OPEN-QUESTIONS.md`, `docs/legacy/differences.md` 4, the WP reports) | owner |
| 28/12/2026 | Our design stays, with the old system's names, order of fields and order of the menu. Period Processing is one line of the menu | owner |
| 28/12/2026 | The sign-in page has a very faint sea chart in place of the waves; the sun and the stars stay | owner |
| 28/12/2026 | The school's pages are lines of the side menu: Overview, Student Records (with Parent, Guardian, To Link), Payment Processing (with Defaulter for the Year), Student Claims, School Administration, School Reports. This replaces the line of tabs | owner |
| 28/12/2026 | A page's own tabs bring the open one to the middle of a row that overflows, as the module's tabs do | owner |
| 28/12/2026 | The joined demo is approved | owner |
| 29/12/2026 | Who is in the Dependant Fund depends on what comes from payroll (Q16). Built as: each fund says who is due in it, every active member or only those payroll has sent a contribution for; the Dependant Fund is the second kind, and a member is due in it from the first month payroll sends one | owner; how it is built, administrator |
| 29/12/2026 | A member's rank is payroll's `Title` (Q17) | owner |
| 29/12/2026 | The owner answered the questions document; every answer and what it changes is in `docs/decisions/Answers.md`, which counts over older documents. Among them: a payroll month is approved once, whole, by a second person (Q4), taken when published (P1), and reversed whole and taken again when payroll changes it (P5) | owner |
| 29/12/2026 | Every upload has a designed .xlsx template, as CIRERMS and NAVALPERS have, and every Excel export the same care | owner |
| 29/12/2026 | Investments post to the ledger: placing, interest, maturity and dividends, once approved | owner |
| 29/12/2026 | Payroll is tried by running NAVY-PAYROLL itself here with made-up people, from the owner's export of its structure (no records) | owner |
| 29/12/2026 | The 22 ranks are payroll's own list: Trainee, OS, SM, AB, LS, PO, WO, MWO, Cadet, NWO, Midshipman, S/Lt, Lt, Lt/Cdr, Cdr, Capt, Cdre, R/Adm, V/Adm, Adm, Contract, Retired. There is no Acting Sub-Lieutenant (WP6R puts it right) | owner; the list read in payroll's code |
| 29/12/2026 | A member's branch is the description of their unit in payroll (`ac_costcentre.unitdesc`), found by their location code | owner |
| 29/12/2026 | School: a member of payroll class 1 pays the first rate and every other member the ratings' rate; the session starts in September | owner |
| 29/12/2026 | Shares are not sold here, since the old system has no such action: they are bought and pay dividends | owner |
| 30/12/2026 | Every published month so far was worked out by the old payroll; NAVY-PAYROLL is not in use yet. What a member is deducted in a month is the Navy's decision: the ledger records what payroll deducted, and a month without a deduction is no fault of it | owner |
| 30/12/2026 | The pay codes sent are correct as they stand. They go to the funds their names say: PR308 and PR317 NAVIP; PR305 and PR315 Dependant Fund; PL306, PL318 and PL322 Welfare Loan; PL311, PL312 and PL319 Car Refurbishing Loan; no other is for the ledger. Accounts staff still match them on Pay Codes | owner for the codes; the matching by their names, administrator |
| 30/12/2026 | Nobody is "paid through" the navy or IPPIS. A person has whatever pay codes they have that month, and payroll's Yes or No for IPPIS on each code says where its amount comes from. Paid Through is gone from the member's record, the statement and the demo | owner |
| 30/12/2026 | Upload templates have the heading of NAVY-PAYROLL's templates; the rows to fill stay as they were | owner |
| 30/12/2026 | A class has one payroll month, not one from the navy and one from IPPIS. Payroll's Yes or No for IPPIS on the pay code decides which of payroll's amounts counts; the other is held out and named. Each code is matched once | owner |
| 31/12/2026 | A pay code that does not have IPPIS as Yes belongs to the Navy: only Yes (or 1) is IPPIS, and No, empty and anything else is the Navy | owner |
| 31/12/2026 | Pay codes that are not in use in payroll are not brought into Pay Codes: in use is a Status of Active, Yes or 1, in at least one class. NAVIP and Dependant Fund are made Active only for the month they are collected, so the status decides only what the page lists, never whether money that was collected counts | owner for the codes left out; the rest follows from what the owner said of NAVIP, administrator |
| 31/12/2026 | NAVIP and Dependant Fund are collected once a year. The month is the one the money comes in, usually June (so back to 2021) and possibly another; both may come, or one. Nobody is missing in a month without a collection | owner |
| 31/12/2026 | Changing the fund is said over the whole page and then opens the dashboard, as Navy Payroll does with a class. When something on the page is unfinished (typed and not saved, still being saved, a file being prepared), it is said first. A form over the page that was typed in is not closed by Esc or a press beside it unasked | owner |
| 31/12/2026 | The question about what is unfinished is also asked when a person goes to another page, goes back or signs out, and by the browser when the tab is closed | owner |
| 31/12/2026 | Reports has one Trial Balance. Trial Balance Report and Main Trial Balance Report were the same page on another Indicator, so their cards are gone; Search Screens still finds both names | owner |
| 31/12/2026 | Document Enquiry, Personnel, Payroll Months and Pay Codes print the list on the page, every row of it. Pay Per-Rank always has Print: what is in force, else what waits for approval, which the paper says is not yet approved | owner; what is printed before approval follows from it |
| 31/12/2026 | Download App shows in the account menu only when the browser offers to install, as before. The app's manifest now has an id of its own: it had the same one as CIRERMS and NAVPERS, so on one address a browser could take it for them | owner |
| 31/12/2026 | A payroll month debits the fund's NHQ trustee account, as the old system did, for contributions and loan repayments. It went to the bank account before; months posted then stay as posted. Moving the money to the bank is a journal | owner |
| 31/12/2026 | A paid claim comes off the member's own contribution account. The old system left the balance there | owner |
| 31/12/2026 | NAVIP's amount for a rank is for each month, and payroll collects twelve of them at once, in the collection month: a yearly deduction is twelve times the monthly amount in force. The two agree; for the payout a month counts as a twelfth of the yearly amount | found in the old rates and the payroll, administrator; asked by the owner |
| 31/12/2026 | In the old amounts table the NAVIP row is a contribution for each month, and the Dependant Fund row is what is paid for a dependant (`GetAmountPerDependent`), not a contribution. They are kept as two tables here (N1) | found in the old code, administrator |
| 31/12/2026 | Loan interest is charged once on the whole amount, whatever the number of months: the old repayment list agrees with it (LN2) | found in the old records, administrator |
| 31/12/2026 | The old backup's rows may be read, in confidence. Nothing of a person is written down here, and every restore is deleted after use | owner |
| 31/12/2026 | School terms, payments and claims post to the ledger, though the old system never did (Q12) | owner |
| 31/12/2026 | What the school posts is what the approved demo shows, a claim being a cost when it is granted; the fund and accounts are chosen on a screen (S2, S3) | administrator, from the owner's answer above |
| 31/12/2026 | The old backup is taken as the latest copy. The old system stopped in 2024 because of its faults (the month is not known), was worked on until April 2025, and was to start again in May 2025 but never really did. So its entries of 2024 are the last real ones | owner |
| 01/01/2027 | School money held, paid above or below the charge, goes towards the student's next charge | owner |
| 01/01/2027 | What is left of a leaver's claim stays where it is, as in the old system | owner |
| 01/01/2027 | A student whose claim is used up becomes Active again and is charged from the next term; still one claim ever | owner |
| 01/01/2027 | A second administrator takes WP8, WP12 and WP13; the first stays the overall administrator and keeps WP7, WP9B and WP11 | owner |
| 01/01/2027 | The two administrators talk through the report of the wave being worked on (`docs/ADMIN.md`) | owner |
| 01/01/2027 | Where a NAVIP or Dependant Fund payment is charged: to the member's own contribution account until it is at nil, and what is paid above that to the fund's cost account, Claims Paid to Members. Where the account holds more than the payment, the rest stays on it. Approval of these payments is not held back for an answer | the first part owner, 31/12/2026; the cost account from the approved demo; the two put together, administrator |
| 01/01/2027 | A NAVIP payout is the schedule's sum (months in each rank at the amount then in force) plus 12%, as the old NAVIP schedule (`NavipRepository.cs:124-130`), kept as a dated setting a second person approves. The old claim screen's 10% (`ClaimTypeRepository.cs:170-172`) is not carried: it was put on one month's amount for the rank, not on the schedule. This replaces "keep both" for C4 | administrator, from the rule that we do as the old code does |
| 01/01/2027 | The new books begin the day after the funds are credited | owner |
| 01/01/2027 | What each member has in NAVIP and the Dependant Fund, and owes on loans, is worked out from the payroll's history; what cannot be named to a person is kept in one sum (Q8) | owner |
| 01/01/2027 | Loan money above what a member owes, which no other loan takes up, is refunded from the fund's bank; a second person approves (Q25) | owner |
| 01/01/2027 | The old parental-status words: NCO and A/SOL are Ratings, MDCO and MBCO Officers, CD and CB Civilians (B: boarding). Navy, D and Army stay Not Given for the schools to fill in (Q27) | owner |
| 01/01/2027 | The books begin the day after January 2027's money is credited (Q1) | owner |
| 01/01/2027 | The parallel run (WP12), all five as recommended: beside the accounts office's own records, the bank statements, payroll's printouts and the paper; the first whole month after the opening balances are approved, its payroll worked out by the old payroll, not December; a fault that touched money is put right, reversed and entered again, and one more whole month is run; the head of accounts and the Auditor sign, and the owner alone says when the ledger becomes the books of record; on the live server, with a backup before the first day | owner |
| 01/01/2027 | The accounts office keeps a cash book today. The owner's team runs the live server, its backups and its checks | owner |
| 01/01/2027 | There is no trial balance. The opening figures are built: members and loans from payroll's history, investments from the certificates, what else is owed from the office's list, and each fund's own balance is what is left; the head of accounts checks and signs (Q1) | owner |
| 01/01/2027 | Bank balances on the first day are the accounts office's own figures. They are entered as given and not checked by us; they go on from there in the ledger (Q26) | owner |
| 01/01/2027 | Nobody on the project collects bank balances. The accounts office enters each fund's own on the day it starts, in the app: on Open Balance, or later as a journal (debit the bank, credit the fund's own balance), approved by a second person. Nothing waits for it, and a fund may start without it; payments do wait, since a bank cannot pay more than it holds. This replaces the bank sheet (Q26) | owner |
| 01/01/2027 | A loan once repaid stays repaid: money that repaid it does not move to a loan paid out later, whatever type its pay code names. The later loan takes up only what stood in credit | Owner |
| 01/01/2027 | PL311 on the Navy's own payroll is the car loan, as its name says, like PL311 through IPPIS (Q29). Its amounts since May 2023 fall every month and no loan amount is held, so no loan is made up for them: what comes is a repayment of the car loan, and a member with no car loan stands in credit until the office decides | Owner; the handling, administrator |
| 01/01/2027 | What is owed on an old loan is worked out as the old system did: 24 months for both types (`Pf_loanType.Tenure`), interest once on the whole (welfare 12%, car 6%), so what is owed is 24 less the months deducted, times the monthly amount. Checked against the old register: most of its loans since August 2022 are in payroll's history at exactly that amount | Owner: "follow what old did"; the check, administrator |
| 01/01/2027 | Contributions are brought in as payroll deducted them. The 2026 Dependant Fund was not taken from Rate C; nothing is added for it | Owner |
| 01/01/2027 | The school's pages are lines of the side menu, as the approved demo has them. The app had them as a row of tabs; put right, and `tests/unit/menu-as-approved.test.js` now compares the whole menu with the demo | Owner |
| 01/01/2027 | Car loans are at 4% until the end of 2022 and at 6% from 01/01/2023, which is what payroll deducted, not the 2010 of the old books. Deductions of the Navy's payroll that no loan can be told from are counted and make no loan (`docs/reports/WP11B.md`) | The deductions themselves |
| 01/01/2027 | The contributions of everybody are brought in, those who left included, and the accounts office marks who was paid already before anybody approves (`settled.xlsx`, `docs/runbooks/old-records.md` step E) | Owner |
| 01/01/2027 | A loan whose deductions stopped before the end is still owed. The accounts office looks the list through, and marks what is owed no more in the same file | Owner |
| 01/01/2027 | What IPPIS has counts for IPPIS’s codes; where it has nothing, what the Navy’s payroll worked out counts. A month neither has is not counted as deducted | Owner |
| 02/01/2027 | People of payroll class Z are not for the ledger: they are not read from payroll, nor is a month of that class. Those already here are taken off at the next refresh; whoever has money or records here is kept as no longer in payroll | Owner |
| 02/01/2027 | The menu follows the fund in view: a module the fund has no use for is not in it. Somebody whose work is the school alone always has the school's pages | Owner |
| 02/01/2027 | The banner at the bottom shows only when the server itself does not answer, not when the computer has no internet | Owner |
| 02/01/2027 | A pay code belongs to IPPIS or to the Navy and has no other version, and a person has one amount of it. For a code of IPPIS that is what IPPIS has; where IPPIS has nothing for somebody, what the Navy calculated. For any other code it is the Navy's. What the other side has beside that is not kept, held out or shown. The same amount from the other side later is no change. This replaces “the other is held out and named” of 30/12/2026, and is the rule the old history was read by (01/01/2027) | Owner |
