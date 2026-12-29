# WP5: members from payroll, beneficiaries, contributions

Branch `members`, from `main`. No pull request. Migration block `20261228_05`. **The server side only**, as asked: nothing in
`public/`, the guide, the printouts or `docs/design/` was changed. Only made-up payroll databases were ever connected.

## What was done against the brief

| Brief | Done |
| --- | --- |
| Reading payroll | `src/modules/payroll-source`: one list of tables and columns, one file that opens the connection, a read-only transaction at one moment of the data. `npm run payroll:grants` prints the login's SQL. `npm run check` has a rule for all of it |
| The read-only copy | `members`, the numbers and ranks each had before, family, payroll's classes. No route changes a member |
| Refresh | Every day with the nightly jobs, or asked for. All or nothing, one at a time. Says what it added, changed, marked left or returned, renumbered and could not place, what payroll did not send, and what needs a look. Stops and asks above a set share (5%) |
| Settling | A number that is gone, or two that look like one person: one person answers, another approves. Two records become one: accounts, contributions, beneficiaries, user and former numbers. Money moves by a journal through the ledger |
| Beneficiaries | Entered whole, in force when a second person approves, the ones before kept. Payroll's next of kin beside them to pick from |
| Contributions | Amounts by rank from a month on (two people), what was due against what came, discrepancies, and `contributions.credits.js` for the payroll link to call |
| What hangs on a member | A user account linked to one (administrators only), nobody approving about themselves, opening balances by service number (`2110-NN/1234`), members' names on the chart, in the pickers, the documents and the trial balance, My Profile |
| Finish | `CONVENTIONS.md` (Members and payroll), `docs/runbooks/payroll-login.md`, `docs/development`, this report |

**Waits for the pages stage:** every page, the member list and statement printouts with their routes, the Bank tab in the
menu, the guide's chapters and this package's own walkthrough (five times under load).

**Waits on M1:** Contribution Upload. It has no route and no privilege.

## Checks run

On this machine (4 cores, MySQL 8.0.46 in memory), on the code as it is on the branch:

    npm test                       # tests 74, pass 74, fail 0
    npm run test:db                # tests 123, pass 123, fail 0, skipped 0, 20 s
                                     (backup and restore with MySQL's and MariaDB's clients among them)
    npm run check                  no problems
    npm run ledger:check           34 entries, 74 lines, 57 balances: no differences   (demo books)
    migrate up, down, up           same schema, 1108 lines, only `migrations` left after down
    npm run cron:daily             60 people: 60 added ...; with a wrong password the job fails and nothing is changed

| Asked for | Proved in |
| --- | --- |
| The login cannot read `password` and cannot write | `members-refresh.test.js`: each sign-in column, `SELECT *`, a condition on `password`, pay, insert, update, delete, create, drop: all refused by MySQL |
| Every refresh case | `members-refresh.test.js` (15 tests), `members-compare.test.js` (12, without a database) |
| Cut off in the middle | The refreshing process is killed while MySQL holds it half way through writing: the register is the same, byte for byte, and the next refresh runs |
| Two at once; the same payroll twice | One runs and the others are told; nothing at all is changed |
| No route changes a member | `members-guard.test.js`: every route of the app that is not a GET, called as an administrator with a whole member in the body |
| Every route refused without its privilege | `guards.test.js`, now also a route that needs two |
| Settling, with figures by hand | `settle.test.js`. It also fails when a new table points at members and the joining does not know it |
| Beneficiaries, contributions, own records, opening balances | `beneficiaries.test.js`, `contributions.test.js`, `member-links.test.js` |

### 30,000 members (`npm run test:speed:members`)

    Refresh, 30000 new members                              2.9 s
    Refresh, nothing changed                                1.0 s
    Refresh, every member changed in two fields             2.6 s
    Crediting the 4285 members of a class, in one posting   0.4 s
    Register: first page 45 ms, last page 129 ms, by number 78 ms, by name 36 ms, nobody found 88 ms
    Member picker 27 ms; one member 9 ms; their statement 12 ms
    Contributions of a month 455 ms; discrepancies 436 ms

Contributions of a month are the slowest: they are worked out for every member each time. `npm run test:speed` (200,000 lines)
was run again because accounts now carry members' names: every page is still under a second, Month-End the slowest at 637 ms.

### Walkthroughs of the earlier packages

| Walkthrough | Result | Time |
| --- | --- | --- |
| `access` | 222 passed, 0 failed | 109 s |
| `system-admin` | 326 passed, 0 failed | 93 s |
| `static-tables` | 697 passed, 0 failed | 48 s |
| `security` | 259 passed, 0 failed | 179 s |
| `ledger` | 86 passed, 0 failed | 56 s |
| `profile` | 175 passed, 0 failed | 61 s |
| `demo` | 56 passed, 0 failed | 47 s |
| `installable` | passed | 28 s |

Up to four ran at a time. Expectations changed because this package changes what they describe: what the demo roles hold, the
list of screens in the roles grid, the eight ranks below Midshipman, and the second group of Settings. In the older database
tests, invented member ids are now real rows, and a member's account is named by the service number. Nothing was loosened.

### Found by the tests and put right

- **A refresh begun the moment another ended was refused** as "still running": the first one answered just before it let go of its
  lock. Seen only with the machine busy. After the change: 20 of 20 runs with four at a time, and a test of 25 in a row.
- **The family of a member who was gone** was compared again on the next refresh and reported as changed.
- **`npm run demo:books` had stopped working** with the own-record check on opening balances.

## Working choices, for the owner to confirm

None is confirmed. The contribution ones are together in `contributions.rules.js`.

- **Rank** is taken from payroll's `Title`. A title that is not in the Rank table is listed by the refresh, and that member has no
  amount due. Eight ranks below Midshipman were added to the starting Rank table.
- **A changed number is taken by itself** only when exactly one new number has the same surname, other names, bank and
  account number, no different date of birth, and no record here yet. Anything less is asked.
- **A member gone from payroll** stays active here until the question is answered. Answered "nobody", they are marked as left.
- **Two beneficiary sets in force** when records are joined: the one approved later stays.
- **M1** Contributions come by the payroll link only. **M2** An amount applies from its month; a past month keeps its own.
  **M3** Every active member is due the amount of the rank; no amounts for contract or retired. **M4** Nothing special for fund
  "10". **M5** No 10 per cent. **M6** No interest. **M7** A beneficiary has a name, relationship and share; phone, address and bank
  are optional; the shares may be under 100 per cent and never over.
- **Every active member is due in every fund that has amounts**: payroll's tables, as far as they are described, do not say who is in
  the Dependant Fund.
- The month a member joins or leaves is due whole.
- A member's Documents show every fund, not only the one being worked in.

## What payroll does not send, as far as is known

Phone number and spouses may be missing (the made-up payroll leaves both out, to prove it). A member's photo and address, the
names of children and spouses, and who is paid through which office are in no column we know of. The answers name what was
not sent, so a page can say so instead of showing an empty line.

## Waits for a real login

No definition of payroll's tables has been seen (Q15). The table and column names come from `docs/legacy/payroll.md`. On the
first real refresh look at: what was not sent, how dates are written, whether `Title` is the rank, whether `sync_runs` marks a
package being applied, and how many numbers it cannot place.

## Not verified

- Anything against a real payroll. Payroll over TLS: the settings are there and were not tried.
- MariaDB as payroll's server (only its client programs were used).
- The speed on the live server and its disk.
- The nightly run by a real scheduler.

## For the next package

- **The payroll link** calls `credits(tx, actor, { fundId, period, classCode, sourceKey, items })` and posts the lines it gives with the
  same source key, in one transaction: see `takeIn` in `contributions.test.js`. Reversing that posting frees the month.
- A document of the kind `payroll` cannot be reversed from the Documents page (`NOT_FROM_HERE`): the link needs its own way.
- `open('name', { payroll: true })` of `tests/db/harness.js` gives a test a made-up payroll beside its database.
