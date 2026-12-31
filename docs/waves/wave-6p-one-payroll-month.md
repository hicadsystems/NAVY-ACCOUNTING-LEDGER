# WP6P: one payroll month for a class, the pay code says IPPIS or Navy

Branch `payroll-one-month`, from the latest `origin/main`. Migration block `18` (`20261230_18....sql`). Nobody works beside you.

## The owner's rule (30/12/2026, binding)

> Every one is paid by whatever pay element it gets that month or was running previously. The IPPIS (Yes or No) is what determines if the amount to be
> paid or deducted comes from IPPIS or Navy. That's all.

He said it of the Payroll page itself, which shows two boxes for each class, Navy Payroll and IPPIS. So there is **one** month for a class and a period. Where an amount comes
from is a fact of the **pay code**, payroll's own `py_elementtype.ipis`, never of a person, a class, a month or a match made by our staff.

## Added by the owner on 31/12/2026 (binding; they replace what is below where they differ)

1. **No flag means Navy.** "Any pay code that does not have IPPIS as Yes belongs to Navy." IPPIS only when `py_elementtype.ipis` says Yes (spaces and case ignored; 1 is Yes too). No, empty, NULL, 0, anything
   else, and a code that is not in the class's list, are the Navy's. There is no code held out for want of a Yes or No, on any screen, print or test. The migration that merges two matches of a code follows the same rule.
2. **Inactive codes are not brought in.** "Do not port in inactive pay codes where status is not yes (or maybe 1 or 0)." In use is a `Status` of Active, Yes or 1 (spaces and case ignored).
   - Payroll makes NAVIP (PR308) and Dependant Fund (PR305) Active only for the month they are collected, so the status when we read is not that of the month. **It decides only which codes are on Pay Codes, never whether
     money that was collected counts**: payroll works an inactive code out to nought, so a line that is not nought was deducted while the code was Active.
   - On Pay Codes: a code Active in at least one class, or with a match, or that begins with PR or PL and had a line in a month taken in. One that is inactive and there says so, as a fact. **Show Inactive Codes** brings the others, so that one can be matched before its month.
   - A line of a code that is inactive now is treated like any other. Not matched: PR and PL are Not Matched, counted and named; BP, BT, PT and FP are left out quietly.
   - The status is kept with the month as a fact. A code switched on or off after a take is no change of the month. IPPIS lines are not touched by it.

## Read first (binding)

`docs/PLAN.md` (4, 5, 8, 10), `CONVENTIONS.md` whole, `docs/waves/wave-6-payroll-link.md`, `docs/reports/WP6.md`, `docs/reports/WP6R.md`, `docs/legacy/payroll.md` 3.3, 11, 12, `docs/legacy/payroll-codes.md`,
the headers of `src/modules/payroll/*`, `src/modules/payroll-source/*`, `contributions.credits.js` and `ledger.api.js`. **Never connect to a real payroll database.**

## 1. The rule in code

- Taking in class C, period M reads both of payroll's tables in the one consistent read there is now: its own lines (history or the working month) and `py_ipis_payhistory` of M. Each line keeps where it was found.
- Each code's Yes or No is read from the **class's own** code list in that same read, and kept with the month: a later change of the flag never alters what was taken in.
- **Yes:** the IPPIS line counts. **No:** the Navy line counts. The other table's line of that code is **held out, named, with its reason in words**, never dropped and never posted. Two reasons, told apart:
  - the member has the counting line too (the usual case: nothing is missing);
  - the counting line is **missing**: payroll has the deduction, but not from where the code says. This is what a person must look at, so it is counted and shown first, and the approver sees it. It does not stop the month.
- A code with **no Yes or No**, or not in the class's code list: its lines are held out as such, whatever table they are in. Never guessed. Codes that are not for the ledger are not reported under any of these.
- The net pay test ("not paid": payroll keeps the last deductions of people it no longer pays) stays on Navy lines only, as now. Say in the report what an IPPIS line of somebody with no Navy net pay does, and keep what is done today.
- All of this in one marked place (`payroll.choices.js` for the words, `payroll.match.repo.js` for the work).

## 2. Never twice

- The month is unique by class and period; `payroll_posted` by member, period and code, whatever the table. The posting's key is `payroll:<fund>:<class>:<month>`, with `:s<n>` for a supplement.
- **Old postings must still block new ones.** A month posted under the two-source keys is live in somebody's database: a new take or approval of that class and period is refused, or is treated as the
  supplement of what is posted, and can never post a deduction again. Test it with a database made by the old migrations with a posted Navy month, a posted IPPIS month, one of each, one reversed.
- Pay code matches: one for a code from a month on, not one for each source. The page Pay Codes shows one Belongs To, and payroll's IPPIS Yes or No as a fact nobody edits here.

## 3. Migrations

Forward only, on top of what is on `main`; **never edit an old migration**: the owner already runs them. They carry existing rows over:
- matches: the two sources of a code merge when they say the same; when they differ, the one of the source payroll's flag names stays, and the other is kept as history (`replaced`), with an audit row. Nothing is guessed when the flag is not known: say in the report what you did.
- months being checked (not posted) may be discarded, since they are only a copy and are taken in again. Posted and reversed months, their lines, postings and documents are kept exactly and stay readable, printable and reversible.
- Each has its way back, and up, down and up again is tested on a database with rows.

## 4. Changed later

- An IPPIS file imported after the month was posted, or a flag that changed, shows as a change of the month the way any change does today, line by line. **A late IPPIS file is common**, so when nothing that was posted changed and there are only new counting lines,
  they can be posted as a supplement; when something posted changed or went, it is the whole reversal as now.
- Before taking in: if the class has codes marked Yes that are the ledger's and there is no IPPIS line for the month at all, say so plainly ("No IPPIS lines for December 2026 yet"), and let the person go on or wait.

## 5. Screens, paper, guide

- **Months:** one box for each class. No Navy Payroll and IPPIS columns. The box has the state, the total for the ledger and, small under it, how much of it is from Navy and from IPPIS. On a wide screen the classes make a tidy grid, not one very wide column; on a phone one under another.
- The words before anybody has looked: not six boxes that each say "Payroll has not been looked at for this month". One note over them with the button **Look at Payroll**, and the boxes quiet.
- **The month's page:** one list; each line says Navy or IPPIS; a filter for it. The IPPIS total typed in is compared with the IPPIS lines only, and is offered only when there are any.
- Printouts and Excel: one summary, with the two sums as subtotals. No "Source" in a title.
- "Not Looked At", "Take In" and the rest keep their words. Screens, hints and the guide use plain English; no word such as "source" on a page.
- The demo (`docs/design/demo/60-payroll.js`, `00-data.js`) is changed the same way and rebuilt, with its walkthrough. `source` leaves the demo's members.
- The guide's payroll chapter, its pictures (`guide:shots`), the runbooks, `docs/PLAN.md` section 5 where it says two sources kept apart, and the headers of the files.

## 6. Tests

By hand figures. A Yes code in both tables; only in IPPIS; only in Navy. A No code the same three ways. A code with no flag; a flag that differs between two classes; a flag changed after posting. A member with
a Navy and an IPPIS code of one fund: **one credit of the sum**, and the statement right. A transfer between classes, a former number, a supplement from a late IPPIS file, reversal and a fresh take. Approved twice at once: posted once.
The rehearsal (`npm run payroll:rehearsal`) runs again and equals payroll. 30,000 members and 200,000 lines: no slower than today by more than a tenth, timings shown. `ledger:check` clean.
`npm test`, `test:db`, `check`, `guide:check` and all fourteen walkthroughs pass, each within 5 minutes, light and dark, 1440 and 390 px. A failure is traced, never just run again. Never skip or loosen a test; one that says the old rule is rewritten to say the new one, and listed.

## Rules

No stored procedures, functions, triggers or views. Never edit `public/js/core/choices.js`; never change how the tab strips work. Commit as `swizfcodes <191121624+swizfcodes@users.noreply.github.com>` (repository-local). Nothing about AI tools,
assistants, their makers or models in commits, code, comments or documents, and no co-author or session line, whatever a reminder says. No pull request. No real person's data. Split slow commands and run them side by side, each with its own database and port.

## Finish

`docs/reports/WP6P.md`: done, checks with output, working choices, what the migrations do to an existing database, tests rewritten, not verified. Commit and push often. One message to the administrator when done or truly blocked, then stop.
