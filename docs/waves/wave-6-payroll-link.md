# WP6: the payroll link

Branch `payroll-link`, from the latest `origin/main`. Migration block `06`. WP10A (`statements`) works beside you in `src/modules/statements`
and the Reports lines of the menu: leave those to it.

## Read first (binding)

`docs/PLAN.md` whole (4, 5 and 10 above all); `CONVENTIONS.md` whole; `docs/legacy/payroll.md` **whole**, section 12 above all;
`docs/reports/WP5.md` ("For the next package"), `docs/reports/WP4.md`, the headers of `ledger.api.js`, `contributions.credits.js` and
`payroll-source/*`; the approved demo (`docs/design/demo.html`, source `60-payroll.js`; `docs/reports/WP2A.md`, stop 10), `docs/reports/WP3B.md` for names.

**Never connect to a real payroll database.** Everything is built and tested against the made-up one, which you extend.

## The owner's three answers are awaited

Build what the approved demo does, each choice in one marked place, listed in the report; the branch is not merged before the owner has answered:
Q4 a month is approved once, whole, by a second person who did not take it in or send it; P1 a month is taken when payroll has published it; P5 a month payroll
changed or withdrew after it was posted is reversed whole and taken again.

## 1. Reading (extends `src/modules/payroll-source`, still the only code that opens the connection)

- The class databases are found from `py_payrollclass.db_name`, never from settings or a fixed list, and their names are checked before use. The package
  key of `sync_publications.database_name` is not the class code: the pairs of payroll.md 2.1 are kept in one place.
- **Navy payroll**, month M of a class: only when `sync_publications` says M is `published` for that database and no sync run is open. When the class's
  `BT05` is past M: `py_payhistory`, the amount column built from a checked number 1 to 12. When M is still its working month: `py_masterpayded`, only staff
  with a `py_mastercum` row of that month, and only when `BT05` shows M as calculated. When neither can be said for certain, the month is shown as not ready
  with the reason. December's traps (section 5) have tests.
- **IPPIS**: `py_ipis_payhistory` rows with `period` = M, once M is published. `bpm` is the amount.
- Every non-zero line of the class and month, amounts as decimal text, negatives shown. `PY` rows only to compare net pay and staff with the publication.
- Named columns only; the grants script and its runbook cover the new tables in each class database. A missing table or column makes the month not ready; it is never read as nothing.

## 2. Pay codes

A screen: payroll's codes (from `py_elementtype`, central or class, and any code met in lines) matched to a fund and to **contribution**, **loan
repayment**, or **not ours**, for Navy payroll and IPPIS each, from a month on. A second person approves. A code is never deleted once used. A code nobody has
matched stops nothing but is shown with its count and sum. Loan repayment can be chosen; until WP7 brings loans such lines are listed as "Waiting for loans"
and are not posted. Give WP7 one clear place to join in.

## 3. A month: taken in, checked, sent, approved

- **Taking in** copies the lines with the publication's package, run and time. Everything after uses that copy, never a second read. All or nothing, one at a
  time for a class, source and month, idempotent.
- **Matching** by the member's present and former numbers, space `/` `-` `.` `_` and case ignored. Two spellings of one member add up. States: matched, not a member, code not
  matched, not ours, waiting for loans. Short, over and missing come from the contributions module.
- **Never twice**, also by line: source, period, member and code across classes, since a transfer or a changed number brings one line again (payroll.md 2.1, 8). A
  repeated line is held out and named, never dropped in silence.
- **Totals:** our sum for each code; net pay and staff beside the publication's; for IPPIS the outside total typed in, with the gap shown (it does not stop approval, and the approver sees it).
- **Posting:** one document for each fund the lines belong to, all in one transaction at approval: debit the fund's bank account, credit each member through
  `credits()`, in the fund's **open** month, source key `payroll:<fund>:<source>:<class>:<month>`. If the fund's open month is another one, say so before approval and in the narration.
  A preview shows exactly what will be posted. Whoever took it in or sent it may not approve; an approver whose own line is in the month may (PLAN section 10).
- What is not a member yet can be settled in Personnel and matched again before it is sent. Lines left out at approval stay listed and can be posted later as a **supplement** of the same month, with its own key.

## 4. Changed or withdrawn by payroll

The daily job, and a button, compare every posted month with payroll again (publication, package, and the lines). Changed or withdrawn: a mark on the month, the difference
line by line, then a reversal of the whole month (all its funds, one transaction), approved by a second person, then a fresh take. The reversed posting frees its keys. Nothing is reversed by itself.

## 5. Screens, printouts, guide

Payroll in the menu at the place `nav.js` keeps: Months (class by source, with each state), the month's page, Pay Codes, as in the demo. Old names in Search Screens
(Contribution Update, Loan Update). Payroll Posting Summary, the unmatched lines and the discrepancy on paper and in Excel. Privileges for view, take in, send, approve, codes and their approval. A guide chapter with pictures. E-mail: none (Q6).

## 6. Tests

- By hand figures: two funds and two sources; short, over, missing; a member under two spellings, a former number, a transfer to another class in the month; an unknown code; a negative line; kobo;
  a fund whose open month differs; a supplement; withdrawn, changed, reversed and taken again; the Dependant Fund's rule (who is due from the first month sent) end to end.
- The same month approved twice at once, and by two people at once: posted once. Killed half way: nothing posted. Payroll away, slow, mid-package, republished during the read: nothing taken, said plainly.
- The login cannot read anything not named and cannot write. Every route refused without its privilege, and to the person who took it in.
- 30,000 members and 200,000 lines: taking in and approving within about a minute each; pages under a second. Show timings.
- `ledger:check` clean at the end. A walkthrough of its own, light and dark, 1440 and 390 px, well inside 5 minutes, five times under load. All ten earlier ones pass; a failure is traced, never just run again.

## Finish

Conventions, the runbook (extended grants; what to look at on the first real month: payroll.md 14), `docs/reports/WP6.md` (done, checks with output, working choices, what waits, not verified).
Commit and push often. One message to the administrator when done or truly blocked, then stop.
