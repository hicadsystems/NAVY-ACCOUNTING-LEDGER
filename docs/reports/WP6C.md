# WP6C: contributions collected once a year

Branch `contributions-yearly`, from `main` of 31/12/2026 (`6b0c38d`, with WP6P on it). No pull request, `main` not touched. Migration block `19`, one file:
`20261231_190000_funds_collected_once_a_year.sql`. No old migration was changed. No real payroll database was ever connected.

**A fund is collected Every Month or Once a Year, and once a year means in whichever month the money comes in, each class and each fund by itself.** Until the money comes nobody is due or missing. When it comes, the
whole year is added up against the amount of the rank. Whoever is collected from in two months of a year is shown first, and to the person who approves before anything is posted. Nothing payroll deducted is held out or refused.

**Before this goes live, the owner should know three things:**

1. **A person must change the two funds.** The migration leaves every fund as Every Month. NAVIP and the Dependant Fund are made Once a Year on Fund Type, usually from June, before the first month with a contribution is sent (`docs/runbooks/payroll-login.md`, step 9).
2. **How a few people's lines are told from a class's collection is our choice, not the Navy's** (below, first of the working choices).
3. **The yearly amounts must be approved before the month of the collection is closed.** A set of amounts cannot begin in a closed month; that rule is older and was not changed. A June with no amounts in force shows everybody collected from as Over.

## Done

| Brief | What was done |
| --- | --- |
| 1 Fund Type | **Contributions Are Collected**: Every Month or Once a Year; **Usually Expected From**; **From the Year**. The years offered are that of the open month and the five after it. A change is in the audit trail |
| 2 Found, not set | The month of a class's collection is worked out from what the ledger holds each time it is asked, and stored nowhere. A month without one says so in place of an empty table. A reversed June is no collection any more, by itself |
| 3 For the year | Every month of the year counts, those before the collection too. The rank and the amount are those of the month the class was collected in. The state is seen in that month; every month shows what came in it, beside what came in the year |
| 4 Collected twice | Over the payroll month's page, with **See Them**; the page opens on the tab **Collected Twice**; again in Confirm It Is You; on the Payroll Posting Summary and in Excel; and first on Contribution Generated and Discrepancy. **The server refuses an approval that does not send the number the person saw** (409 `COLLECTED_ALREADY`), so nobody can approve it without having had it on their screen, not even when another month was posted a moment before. It is asked for only when a contribution is being posted: a supplement with loans alone never stops for it |
| 5 No collection yet | One plain line on the fund's pages, the Dashboard and Month End Processing, from the usual month on. No names. After a year with none, the next year says so until its own usual month. One before the usual month is posted, with a note |
| 6 Arrears | **Is It Arrears?** on the match of a contribution code, proposed from the name (ARREARS, ARRS), approved with the match. They are posted with the rest, in one document, and kept in a batch of their own, so no sum takes them in unasked |
| 6 A stray line | Below, first of the working choices |
| 7 The month before | The collection before, whichever year that was. A year is never compared with a month |
| 8 Those payroll sends | Due from the first year a contribution of theirs stands in |
| 9 Migration | Below |
| 10 Everywhere | Payroll month, approver, discrepancies, the member's record, printouts, Excel, Dashboard, Month End Processing, demo, guide with 18 pictures taken again, runbook, conventions |

There are no reminders of contributions in the app: nothing sends a message about them. The Dashboard's line is what there is.

## What else took contributions to be monthly

- **Pay Per-Rank** said "Each Month" and "the monthly amount", on the page and in the member's record. It says Each Year for such a fund. Its printout's column "Monthly Contributor 2026" is "Yearly Contributor 2026".
- **The Discrepancy report's "Last Month"** is the year of the collection before.
- **Who is due among "those payroll sends"** was asked by month.
- **`npm run demo:members`** made its payroll from the list of who is due. Before a collection nobody is, so it now works from the active members and their amounts.
- **Contributions of a class whose IPPIS part comes late** were "Not Taken Yet" for the month. In a year they are so in the month of the collection alone.
- **The joining of two records** adds the receipts of a posting up. Arrears are kept apart there too, and two records of one person with June on one and July on the other become Collected Twice.
- **The unique key of what came**: one batch for a posting. Now one, and one for its arrears.

## What the migration does to a database that is in use

| There now | After |
| --- | --- |
| A fund | Every Month, as it was. Nothing is said of it until a person does |
| A match of a pay code, PR317 and PR315 too | Not arrears. If they are matched already, match them again as arrears; months already posted keep what they were posted as |
| What came for each member | As it was, none of it arrears |
| The index on what came for each member | One more, `(batch_id, member_id, amount)`. A year is added up from it alone; the months of a fund of every month are read faster by it too |

**The way back** adds the arrears of a posting to its one batch, so that what came still adds up to what was posted; what each fund said of its years, and which matches were arrears, is lost. Up, down and up again was tested on a database with rows.

## Checks

| Check | Result |
| --- | --- |
| `npm test` | 118 passed, 0 failed (`main`: 111) |
| `npm run test:db` | 286 tests: 283 passed, 0 failed, 3 not run for want of MariaDB's client (`main`: 254, 251 passed, the same 3 not run) |
| `npm run check` | 1176 files, no problems |
| `npm run guide:check` | 12 chapters, 51 sections, 129 tasks, 80 pictures, none out of date |
| `npm run ledger:check` | no differences |
| `node docs/design/check-data.js` | every figure agrees |
| `docs/design/walkthrough.js`, all 37 runs | 36 passed together; the last by itself, see below. `flows` has the new checks and was run again at the end: 103 passed |

**One demo run timed out first, and why.** `buttons-loans-admin` stopped at its limit of 300 seconds when all 37 runs went together with other work beside them. Run at the same moment on `main` and on this branch, and nothing else, it took 137 and 138 seconds, 1123 checks passed in each. So it was the busy machine; nothing was changed for it.

**The fourteen walkthroughs**, three at a time, each on a database and port of its own, light and dark, 1440 and 390 px:

| Walkthrough | Passed | Failed | Seconds |
| --- | --- | --- | --- |
| access | 222 | 0 | 98 |
| system-admin | 326 | 0 | 92 |
| static-tables | 863 | 0 | 78 |
| ledger | 92 | 0 | 54 |
| installable | all | 0 | 32 |
| members | 86 | 0 | 58 |
| statements | 89 | 0 | 31 |
| payroll | 88 | 0 | 61 |
| investments | 65 | 0 | 59 |
| school | 59 | 0 | 54 |
| demo | 56 | 0 | 55 |
| security | 259 | 0 | 181 |
| profile | 179 | 0 | 57 |
| names | 231 | 0 | 169 |

### Speed: 30,000 members, five years, 200,000 lines of payroll

Every page is under a second and nothing is slower than `main` by a tenth. `main` and this branch were run one after the other on the same machine. A page of payroll is the slowest of five calls.

| A fund of every month | `main` | Now |
| --- | --- | --- |
| Taking in 200,000 lines | 19.7 s | 18.3 s |
| Approving, 60,000 credits | 15.9 s | 15.6 s |
| Reversing | 3.2 s | 3.3 s |
| The payroll month's page, being checked | 0.29 s | 0.27 s |
| Short, Over, Missing | 0.63 to 0.70 s | 0.48 to 0.51 s |
| Summary on paper | 0.74 s | 0.77 s |
| Every line in Excel | 14.5 s | 14.6 s |
| Contribution Generated, and a search in it (100 calls each, the middle one) | 0.18 and 0.15 s | 0.17 and 0.15 s |
| Discrepancy (the same) | 0.20 s | 0.18 s |

`main` has nothing to set the next table against. The second column is the case where the pay codes were not switched off after June, so that everybody came in all twelve months of the last year.

| A fund of once a year, five years | Once a year | Not switched off |
| --- | --- | --- |
| The month of the collection | 0.68 to 0.93 s | 0.73 to 0.88 s |
| Discrepancy | 0.69 to 0.90 s | 0.74 to 0.87 s |
| Another month | 0.29 to 0.35 s | 0.45 to 0.77 s |
| One member | 0.14 to 0.15 s | 0.22 to 0.24 s |
| Dashboard | 0.05 to 0.06 s | 0.11 to 0.12 s |

| 30,000 members collected from a second time, in both funds (`--yearly`) | |
| --- | --- |
| The payroll month's page, with the warning | 0.83 s |
| Collected Twice, and a search in it | 0.95 and 0.77 s |
| Approving, 60,000 credits | 9.2 s |
| Summary on paper | 1.2 s |

- **The first version of the yearly pages was too slow**: 4 to 5 seconds, and in one database MySQL set every member against every rank and did not come to an end in 44 seconds. The speed test found it. The query was written again and an index was added; what it answers was compared before and after on the same rows, and is the same.
- **These are the figures of a quiet machine, and the yearly ones have little to spare.** In the runs before the last, single calls came to 1.0 and 1.2 seconds. On the last code none did, in one full run of each script.
- **One call of a page says little.** A single call of Contribution Generated took 150 to 230 ms on this branch, against 150 on `main`. Called again and again on one database, both versions take 145 or 180 ms, whichever way the machine shares out the three queries. That is why the table has the middle of 100 calls.
- **Not reckoned with:** five whole years in which everybody was collected from in all twelve months of a fund of once a year. It took 1.2 to 1.8 seconds before the last improvements and was not measured after them.

## Tests

**New**, every figure by hand:

- `tests/unit/contributions-year.test.js` (7): from which year, which month is a collection, what is said, the names of arrears.
- `tests/db/contributions-year.test.js` (19): every case of the brief. Both funds in June; June and August; a year with one of them; March; two classes in two months; left out in June and deducted in July; everybody again in July; a stray line; arrears before and
  after; joined or left before, in and after; a promotion; moved to another class; a year against another; a reversed June; a late IPPIS part; a fund changed from 2027 on, with the past as it was; the record of a member; two records of one.
- `tests/db/payroll-year.test.js` (10): the same through payroll, with two people: Fund Type, Pay Codes, a stray line, June posted in the ledger's July, the second collection refused until it is seen, paper and Excel, arrears, reversal and a fresh take, two approvals at one moment.
- `tests/db/collections-migration.test.js` (3).

**A fund of every month is as it was**: `contributions.test.js`, `contributions-due.test.js` and `payroll.test.js` were not touched, and pass.

**Rewritten, because they said the old rule:**

| File | What changed |
| --- | --- |
| `tests/db/payroll-old-months.test.js`, `tests/db/harness.js` | The database of before is made up to the migrations of block 18, which the test is about, and not up to the last one there is |
| `tests/e2e/members-walkthrough.js` | The demo's two funds are of once a year: columns, states and notes. Its count of rows read the last page again and again; it now stops at the number the list gives |
| `tests/e2e/payroll-walkthrough.js` | The arrears box on a pay code; a new run of a year with a second collection |
| `docs/design/walkthrough.js` | A second collection, a month without one, and arrears are walked |
| `tests/speed/members-speed.js`, `tests/speed/payroll-speed.js` | Five years of a fund of once a year; `--yearly`, a whole class collected from a second time. The limits are the same |

None was skipped or loosened.

## Working choices

Together at the head of `contributions.rules.js` (Y1 to Y8), the safest where the brief left it open:

1. **A stray line and a collection.** A month is a class's collection when it brings something from at least **one in ten** of those of the class who are due, and from at least **two people** (one is enough where only one is due).
   A month with less than a tenth of what the fullest month of the year brought is none either. Otherwise the lines are posted, count for their own members' year, and are shown: "1 member of Trainees had something in March 2027, out of 412 who are due. That is not taken for the class's collection, so nobody else is said to be missing."
   The line is drawn low on purpose. Taken for a collection when it is none, the whole class is named Missing and a person sees it at once; the other way, a real collection that brought very little would pass with one note. Two numbers in one place, `ONE_IN` and `A_FEW`.
2. **Collected Twice counts everybody with something in two months**, also those who still come to no more than the amount. How many those are is said beside it. A class that was short as a whole in June and made good in July must not pass in silence.
3. **Whoever was collected from with one class and is in another now** belongs to the collection they were in.
4. **The amount and the rank are those of the collection's month**, also for somebody whose money comes in a later one.
5. **The collection before is the last year with one**, so a year without is passed over and the years are named.
6. **From the Year begins with the year of the open month.** A year that is over cannot be named: it stays as it was looked at then.
7. **Arrears are apart in a fund of every month too**, once a match says so. Nothing changes until one does.
8. **A person whose arrears or contribution comes to nought or less** in a month has the two put together, so that nothing below zero is kept. What is posted for them is the same.
9. **A line of the year is no check that stops Month End Processing.** It is said there and nothing more.
10. **A month stays "On Its Own" when the class has no collection in the year yet**, and becomes "Counts for the Year" by itself when there is one.

## Not verified

- **What payroll's name for PR317 and PR315 is.** The proposal rests on ARREARS or ARRS in it. A person says it, and a second approves.
- **A real June.** How many of a class really come in the first month, and whether a class's IPPIS part comes a month later, is not known; the one in ten has room for it.
- **The payroll rehearsal** with the payroll app itself was not run again: nothing that reads payroll was changed.
- **MariaDB.** The work was done on MySQL 8.0; three tests of `backup.test.js` that need MariaDB's own client were not run here, as on `main`.
- Printouts were read by the tests as text and looked at in the demo, not on a printer.
- The handbook in `docs/handbook/` (Word and PDF) was not built again, as in WP6P.

## For the next package

- Ask `howIn` how a fund collects in a month. `contributions.service.js` answers for both kinds with the same shape, and `meta.year` is null for a fund of every month.
- Claims of NAVIP (WP8) that need "how many contributions" must count collections, not months.
- The old system's years (WP11) come in as contributions of their June; nothing here has to be told that they were yearly but Fund Type, from the first of those years on. A year that is over cannot be named on the screen, so the import has to write `fund_collections` itself.
