# WP5: members from payroll, beneficiaries, contributions

Branch `members`, with `main` of 29/12/2026 merged in. No pull request. Migration block `20261228_05` (five files).
`docs/design/` was not changed. Only made-up payroll databases were ever connected, and every person in them is invented.

## What was done against the brief

| Brief | Done |
| --- | --- |
| Reading payroll | `src/modules/payroll-source`: one list of tables and columns, one file that opens the connection, a read-only transaction at one moment of the data. `npm run payroll:grants` prints the login's SQL. `npm run check` has a rule for all of it |
| The read-only copy | `members`, the numbers and ranks each had before, family, payroll's classes. No route changes a member |
| Refresh | Every day with the nightly jobs, or asked for. All or nothing, one at a time. Says what it added, changed, marked left or returned, renumbered and could not place, what payroll did not send, and what needs a look. Stops and asks above a set share (5%) |
| Settling | A number that is gone, or two that look like one person: one person answers, another approves. Two records become one: accounts, contributions, beneficiaries, user and former numbers. Money moves by a journal through the ledger |
| Beneficiaries | Entered whole, in force when a second person approves, the ones before kept. Payroll's next of kin beside them to pick from |
| Contributions | Amounts by rank from a month on (two people), what was due against what came, discrepancies, and `contributions.credits.js` for the payroll link to call |
| Who is due (Q16, answered 29/12/2026) | Each fund says it, on Fund Type, **Who Is Due**: every active member (what a new fund has) or those payroll sends, each from the first month a contribution of theirs stands. The demo's Dependant Fund is the second kind. Audited |
| What hangs on a member | A user account linked to one (administrators only), nobody approving about themselves, opening balances by service number (`2110-NN/1234`), members' names on the chart, in the pickers, the documents and the trial balance |
| Pages | Personnel (Active, In-Active, All), the member's record with its tabs, Refresh From Payroll with settling and the run that stopped to ask; Contribution Generated, Discrepancy, Pay Per-Rank; Bank among the Static Tables; the member on Manage Users and My Profile. Old names are found by Search Screens, and the phone's bar is the demo's. A field payroll has no column for says "Not sent by payroll" |
| Printouts | A member's statement, a month's contributions, the discrepancy report, the amounts of a set. The register has none: neither the brief nor the demo has one |
| Finish | Guide chapters Personnel and Contribution, additions to four others, all pictures taken again where the app changed; `CONVENTIONS.md`, `docs/runbooks/payroll-login.md`, `docs/development`, this report |

For development: `npm run demo:members`, after `demo:books`, gives 62 invented members, amounts, contributions and beneficiaries.

**Waits on M1:** Contribution Upload. It has no page, no route and no privilege.

## Checks run

On this machine (4 cores, MySQL 8.0.46 in memory), on the code as it is on the branch:

    npm test                       # tests 74, pass 74, fail 0
    npm run test:db                # tests 132, pass 132, fail 0
                                     (backup and restore with MySQL's and MariaDB's clients among them)
    npm run check                  no problems
    npm run guide:check            8 chapters, 37 sections, 86 tasks, 52 pictures, none to take again
    npm run ledger:check           37 entries, 96 lines, 76 balances: no differences   (demo books with members)
    migrate up, down, up           same schema, 1109 lines, only `migrations` left after down

| Asked for | Proved in |
| --- | --- |
| The login cannot read `password` and cannot write | `members-refresh.test.js`: each sign-in column, `SELECT *`, a condition on `password`, pay, insert, update, delete, create, drop: all refused by MySQL |
| Every refresh case | `members-refresh.test.js`, `members-compare.test.js` (without a database) |
| Cut off in the middle | The refreshing process is killed while MySQL holds it half way through writing: the register is the same, byte for byte, and the next refresh runs |
| Two at once; the same payroll twice | One runs and the others are told; nothing at all is changed |
| No route changes a member | `members-guard.test.js`: every route of the app that is not a GET, called as an administrator with a whole member in the body |
| Every route refused without its privilege | `guards.test.js`, also a route that needs two |
| Settling, with figures by hand | `settle.test.js`. It also fails when a new table points at members and the joining does not know it |
| Who is due | `contributions-due.test.js`, figures by hand: never sent, sent then stopped, first month reversed, two records joined, and the same month in a fund of everyone |
| Beneficiaries, contributions, own records, opening balances, printouts | `beneficiaries.test.js`, `contributions.test.js`, `member-links.test.js` |

### 30,000 members (`npm run test:speed:members`)

    Refresh, 30000 new members                              2.8 s
    Refresh, nothing changed                                1.0 s
    Refresh, every member changed in two fields             2.5 s
    Crediting the 4285 members of a class, in one posting   0.4 s
    Contributions of a month 177 ms; discrepancies 214 ms
    The same in a fund of those payroll sends, after five years of months: 535 to 975 ms
    Every other page under 130 ms
    A month on paper: refused above 8,000 members (0.2 s); 8,000 members 12.2 s

The slowest is the first of the pages of a fund of those payroll sends, close to the second allowed: whether each member was
ever sent is asked of all the months. The first version took 10 to 16 s; it now has a key of its own.

### This package's own walkthrough

`tests/e2e/members-walkthrough.js`, light and dark, 1440 and 390 px. It was run twelve times in a row on the final code with at
least 8 busy loops on 4 cores: 83 passed and 0 failed each time, in 44 to 61 s. On a free machine it takes 40 s.

Before that, two of ten such runs failed. Neither was run again and left: both causes are under "Found by the tests".

### Walkthroughs of the earlier packages

| Walkthrough | Result | Time |
| --- | --- | --- |
| `access` | 222 passed, 0 failed | 93 s |
| `system-admin` | 326 passed, 0 failed | 77 s |
| `static-tables` | 862 passed, 0 failed | 88 s |
| `security` | 259 passed, 0 failed | 146 s |
| `ledger` | 90 passed, 0 failed | 58 s |
| `profile` | 179 passed, 0 failed | 54 s |
| `names` | 193 passed, 0 failed | 158 s |
| `demo` | 56 passed, 0 failed | 65 s |
| `installable` | passed | 32 s |

Up to four ran at a time, before the last change, which touches only the state of a refresh and its page. Expectations were changed only where this package changes what they describe: what the demo roles
hold, the screens in the roles grid, the modules and tabs counted, the ranks below Midshipman, the second group of Settings, Bank
among the tables, the member's panel on My Profile. In the older database tests, invented member ids are now real rows, and a
member's account is named by the service number. Nothing was loosened.

### Found by the tests and put right

- **A refresh begun the moment another ended was refused** as "still running": the first one answered just before it let go of its
  lock. After the change: a test of 25 in a row.
- **The family of a member who was gone** was compared again on the next refresh and reported as changed.
- **`npm run demo:books` had stopped working** with the own-record check on opening balances.
- **A settled question was not drawn**, and a refresh that ended at once said nothing.
- **A fund without contributions** gave the browser an error on the contribution pages; they now say so.
- **A reading that ended well could be shown as "Failed"** when the page asked in the very moment it ended: its row was read as
  running and the lock was then free. The page also stopped following it. Seen in about one of twelve walkthroughs under load,
  traced to that answer, and now a test that fails on the old code.
- **The page could tell an older reading's ending as the new one's**, when it was refused or the server was away. Found by reading.
- **Two races of the walkthrough itself**: it counted the lines of a tab before they were drawn, and its own reads of the server
  met a closed connection (next paragraph).
- **Opening balances did not say why** a person whose own account is among them cannot approve them; only the server refused.

**Seen, not changed here** (`src/server.js` is not this package's): Node closes a connection idle for 5 seconds, and a request that
arrives while the server is held up at that moment is answered with a reset. It was reproduced by pausing the server. A browser
asks again by itself. A reverse proxy that keeps connections to the app open may answer 502; setting `server.keepAliveTimeout`
above the proxy's own idle time removes it. The older walkthroughs can meet it too, under heavy load.

## Working choices, for the owner to confirm

The contribution ones are together in `contributions.rules.js`. Answered since the first half: a member's rank is payroll's
`Title` (Q17), and who is due in the Dependant Fund (Q16).

- A title that is not in the Rank table is listed by the refresh, and that member has no amount due. Eight ranks below Midshipman
  were added to the starting Rank table.
- **A changed number is taken by itself** only when exactly one new number has the same surname, other names, bank and
  account number, no different date of birth, and no record here yet. Anything less is asked.
- **A member gone from payroll** stays active here until the question is answered. Answered "nobody", they are marked as left.
- **Two beneficiary sets in force** when records are joined: the one approved later stays.
- **M1** Contributions come by the payroll link only. **M2** An amount applies from its month; a past month keeps its own.
  **M3** Whoever is due is due the amount of the rank; no amounts for contract or retired. **M4** Nothing special for fund "10".
  **M5** No 10 per cent. **M6** No interest. **M7** A beneficiary has a name, relationship and share; phone, address and bank
  are optional; the shares may be under 100 per cent and never over.
- The month a member joins or leaves is due whole.
- In a fund of those payroll sends, one whose first contribution stands stays due every month while active, however long ago it was.
- A member's Documents show every fund, not only the one being worked in.
- The demo's Paid Through column and filter are left out of Personnel: no column of payroll is known to say it.
- Discrepancy has the privilege of Contribution Generated: it shows the same figures.
- A list of more than 8,000 members is not printed in one piece.

## What payroll does not send, as far as is known

Phone number and spouses may be missing (the made-up payroll leaves both out, to prove it). A member's photo and address, the
names of children and spouses, and who is paid through which office are in no column we know of.

## Waits for a real login

No definition of payroll's tables has been seen (Q15). The table and column names come from `docs/legacy/payroll.md`. On the
first real refresh look at: what was not sent, how dates are written, whether every `Title` is in the Rank table, whether
`sync_runs` marks a package being applied, and how many numbers it cannot place.

## Not verified

- Anything against a real payroll. Payroll over TLS: the settings are there and were not tried.
- MariaDB as payroll's server (only its client programs were used).
- The speed on the live server and its disk.
- The nightly run by a real scheduler.
- A member's photo: nothing sends one, so accounts show their own picture or initials as before.
- The pages on a real phone: a phone was emulated in the browser.

## For the next package

- **The payroll link** calls `credits(tx, actor, { fundId, period, classCode, sourceKey, items })` and posts the lines it gives with the
  same source key, in one transaction: see `takeIn` in `contributions.test.js`. Reversing that posting frees the month.
- In a fund of those payroll sends, what the link brings is also what makes a member due. Until it brings something the pages list nobody.
- A document of the kind `payroll` cannot be reversed from the Documents page (`NOT_FROM_HERE`): the link needs its own way.
- `open('name', { payroll: true })` of `tests/db/harness.js` gives a test a made-up payroll beside its database.
- The guide accepts a section for a privilege that has no page of its own (`members.beneficiaries`), not only for menu screens.
