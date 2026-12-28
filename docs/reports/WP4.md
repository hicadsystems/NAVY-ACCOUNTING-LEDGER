# WP4: the accounting core

Branch `ledger-core`, from `main`. No pull request. Migration block `20261228_04`. Nothing in `docs/design/` was changed.

## What was done against the brief

| Brief | Done |
| --- | --- |
| 1. Engine | `src/modules/ledger`: post, reverse, numbers, member accounts, balances, history, trial balance. One way in, held by a new rule of `npm run check`. `npm run ledger:check` works out every balance again from the journal; it also runs every night and writes to the administrators when it finds a difference |
| 2. Pages | Documents, Chart of Accounts, Account History, Trial Balance, Opening Balances, Month-End, Year-End (figures only), Funds and the Dashboard, as in the approved demo. The fund is chosen at sign-in and in the top bar and kept on the server. Vouchers, history, trial balance, chart and funds print; the trial balance also goes to Excel |
| 3. What is not known | Funds, codes and accounts are data entered on screens. Made-up ones are in the development seed only. The working choices are listed below |
| 4. Tests | Below, with their output |
| Finish | `CONVENTIONS.md` (Posting), the guide's Accounts and Dashboard chapters with 48 pictures, Getting Started brought up to date, `docs/development` |

To see it with something in it: `npm run migrate:fresh`, `npm run demo:books`, `npm start`; sign in as `accountant` (enters) and
`approver` (approves), and choose NAVIP.

## Put right after the review of 5825f67

A database migrated at that commit must be made again (`npm run migrate:fresh`): the unmerged files of block 04 were changed.

| Found | Cause and change | Proved by |
| --- | --- | --- |
| 1. A backup could not be restored | MariaDB's `mysqldump` writes the values of generated columns and MySQL refuses them. The runs reported before used MySQL's client only, so they did not see it. The three columns are now ordinary ones with the same unique keys, and a `CHECK` ties each to its status, so "only one" is still the database's own rule. New rule `generated` in `npm run check` and in `CONVENTIONS.md` | `backup.test.js`: a full database dumped and loaded by each pair of MySQL's (8.0.46) and MariaDB's (10.11.14) clients, compared row for row, then `ledger:check`. It failed before with the same error 3105. The profile walkthrough passes with either client |
| 2. The account box | On a phone a form rises for a quarter of a second. A list opened during that time was laid where the box was at that moment and only moved again on a scroll or a resize, so it stayed below the screen: open, marked and out of reach. It now follows the box while it is open. The 150 ms timer did not cause it, but had faults of its own, also changed: it closed the list when the box had the focus again, and a slow press on a match could lose the list in browsers that do not focus a pressed button | With the CPU loaded: 6 of 124 tries failed before (all on the phone), 0 of 72 after. A walkthrough step slows the motion down: it fails every time on the old box. The whole walkthrough ten times, six with the CPU loaded: 86 of 86 each time |
| 3. A month that has not begun could be closed | Sending and approving are refused before the month's first day, by the date in Nigeria on the server. A month that has begun and not ended can be closed: the page and both confirmations say so | `documents.test.js`, `period.test.js`, the walkthrough |
| 4. Opening balances waiting | They are a check that stops the close, at sending and at approving. Sending a file holds the month open, so a file cannot slip in while it is closed | `documents.test.js` |
| 5. The Dashboard | It no longer works the balances out: it shows the last nightly check of the fund and its time (new table `ledger_checks`). 879 ms before, **105 ms** now with 200,000 lines. Month-End keeps its live check | `nightly.test.js`, `npm run test:speed` |

The review's failure of the account box was described as the list going away; here it stayed open but off the screen. No case of
it closing by itself was seen in the traces.

## Money rules and their tests

The figures are worked out by hand in the tests.

| Rule | Proved in |
| --- | --- |
| 1 One way in | `ledger-rule.test.js`; the check runs over the whole of `src/` and `scripts/` |
| 2 Balances, within one fund | `engine.test.js` (five tests), refused by one kobo as by a million |
| 3 All or nothing | `engine.test.js` (three), `documents.test.js` (a failure in the middle of approving) |
| 4 Never twice | `engine.test.js` (two), `concurrency.test.js` (ten callers, one key), `documents.test.js` (two approvers at the same moment) |
| 5 Never edited, reversed once | `engine.test.js` (two), `ledger-rule.test.js`, `concurrency.test.js` (ten reversals at once) |
| 6 Closed months | `engine.test.js` (two), `concurrency.test.js` (a posting against a close), `documents.test.js` |
| 7 Exact amounts | `engine.test.js` (the largest amount the columns hold), `money.test.js` |
| 8 Two people | `engine.test.js`, `documents.test.js` (who entered, who last changed, own member account) |
| 9 Rebuilt | `engine.test.js`, `random.test.js`, and at the end of every database test |
| 10 `YYYYMM` | `engine.test.js`, `period.test.js` |

`guards.test.js` reads the list of accounting routes from the app itself and shows each refused without its privilege, in a
locked session, signed out, and for a fund that is not the session's.

## Checks run

Run on this machine:

    npm test                 # tests 58, pass 58, fail 0
    npm run test:db          # tests 75, pass 75, fail 0, 21 s (with both clients, none skipped)
                             SEED=26899: 4002 entries (517 reversals, 170 sent twice), 20084 lines, 282 balances
    npm run check            check: 606 files, no problems
    npm run guide:check      6 chapters, 31 sections, 67 tasks, 41 pictures
    npm run ledger:check     34 entries, 74 lines, 57 balances: no differences   (the demo books)
    migrate up, down, up     same schema after up, down, up

| Walkthrough | Result | Time |
| --- | --- | --- |
| `ledger` (new) | 86 passed, 0 failed | 30 s |
| `security` | 259 passed, 0 failed | 174 s |
| `access` | 222 passed, 0 failed | 92 s |
| `system-admin` | 326 passed, 0 failed | 84 s |
| `static-tables` | 697 passed, 0 failed | 61 s |
| `profile`, MariaDB's client, then MySQL's | 175 passed, 0 failed, both times | 46 s |
| `installable` | 136 checks, passed | 33 s |
| `demo` | 56 passed, 0 failed | 40 s |

All of it ran on the code as it is on the branch. Security, static tables, system-admin, access, demo and installable ran up
to three at a time. `access`, `system-admin` and `demo` had expectations of an app without accounting (the list of screens, the
empty Dashboard): only those lines were brought up to date, nothing was loosened. `security` connects to the machine's own
address as well, so it needs `HOST=0.0.0.0`.

The new walkthrough covers desktop and phone, light and dark. The screens and dialogs were also looked at in pictures, and
so were the guide's.

### 200,000 journal lines

One fund, 100,000 entries and documents, 2,000 accounts, the bank account on every entry (100,000 rows of history).
`npm run test:speed`, on this machine (4 cores, MySQL 8.0 in memory), through the real routes:

    100000 entries, 200000 lines, 24012 balances, ledger:check finds no difference (14.4 s)
    page                                    slowest of 5    middle
    Account history, first page                 204 ms      171 ms
    Account history, last page                  276 ms      242 ms
    Account history, one month                   17 ms       16 ms
    Trial balance, main accounts                 31 ms       27 ms
    Trial balance, all accounts                  29 ms       28 ms
    Trial balance, last page                     29 ms       28 ms
    Documents, the open month                    20 ms       12 ms
    Documents, all months                        54 ms       34 ms
    Documents, all months, last page            147 ms      142 ms
    Documents, search in all months             298 ms      287 ms
    Documents, search by account                246 ms      224 ms
    Chart of Accounts                            10 ms        7 ms
    Dashboard                                   105 ms       92 ms
    Month-End, with its checks                  800 ms      769 ms
    One posting                                  11 ms (mean of 20)
    Every page answered in under a second. Total time: 25.8 s

How MySQL answers the three the brief names (`npm run test:speed -- --plans` prints all of them):

| Query | Plan |
| --- | --- |
| History, rows of a page | range on `idx_journal_lines_history`, index only; then 25 lines and 25 entries by primary key |
| History, brought forward | range on the primary key of `account_balances` (whole months), so it does not grow with the lines |
| History, balance before the last page | range on `idx_journal_lines_history`, index only, up to that page: the slowest part |
| Trial balance | the primary key of `account_balances` for the fund (24,000 rows), then accounts by primary key. The journal is not read |
| Documents, a month | `idx_documents_month` to count, `idx_documents_list` backwards for the 25 rows, no sort |
| Documents, all months | `idx_documents_list` backwards; the last page walks the whole index |
| Documents, search | every document of the fund is read (words may be anywhere in the text); accounts by `idx_document_lines_account` |

**Found by this test and changed.** Month-End took over three seconds, because each opening of the page worked out the whole
journal again. It now works out the open month only (new index `idx_journal_lines_month`), and the Dashboard nothing.
**Sending and approving a close still go over every month**; a test puts a fault in an earlier month that the trial
balance cannot see and shows both refused. The time of those two still grows with the books, and Month-End is the nearest to
the limit: on a slower machine, or at more than this volume in one month, it would pass a second.

## Working choices, for the owner to confirm

They follow the approved demo. None is confirmed by the accounts department.

**The open questions** (`docs/legacy/differences.md` 4.2)

- **A1** Numbers start again each year, for each fund and kind (`P20260001`). A discarded document's number is not used again,
  so there are gaps and never duplicates.
- **A2** A receipt or payment is not made to include a bank account.
- **A3** Member accounts can be chosen in a document.
- **A4** Closing a month posts nothing. Six checks stop it: a month that has not begun, opening balances waiting,
  documents waiting, drafts and rejected ones, a trial balance that differs, balances that differ from the journal. A month
  that has begun can be closed before it ends, with a warning. A closed month cannot be opened again.
- **A5** Not known, so **Close the Year** is off and has no route. The surplus shown is classes 4 and 5 of the year.

**Funds and chart**

- One chart for all funds. A control main account serves one fund and one kind of member account, holds no ordinary accounts,
  and cannot be changed once member accounts exist.
- A fund's bank and trustee accounts are its own: another fund cannot post to them, and one another fund has posted to
  cannot be named.
- An account that is used is made inactive, never deleted; one that a fund names stays active. A document on an inactive
  account cannot be reversed until the account is active again.
- The server gives the codes: a new main account is the highest in its class plus ten.
- The first open month is chosen from 24 months back to one ahead, once. Every fund is active for now.
- Interest rates are kept as a record. Nothing calculates with them.

**Documents, opening balances, reports**

- A reversal is dated in the open month and not before its original. A rejected one is discarded, not edited.
- At most 200 lines in a document and 20,000 rows in an opening file.
- Opening balances load once, in whatever month is open.
- The trial balance by main account does not net: accounts in debit and in credit are added apart.
- Approving, reversing, loading and closing ask **Confirm It Is You**.
- A person with no last fund starts in the first by name. Any signed-in person may work in any fund.

**Security, to be aware of:** the sign-in page lists the names of the funds to anyone who opens it, as the demo does.

## What waits for the database script

The real funds, chart, codes, balance sheet lines, control accounts and rates; the signed samples of the printouts (A6, A9);
the opening balances themselves. Nothing real was seen or used.

## Not checked

- Nobody from the accounts department has seen the screens or confirmed a choice above.
- No real data, and no comparison with the old system's figures.
- The speed on the live server and its disk; MySQL here kept its files in memory.
- Browsers other than Chromium, and a real phone.
- Reading with a screen reader. Names and keyboard use were looked at only where a walkthrough uses them.
- Member accounts in use: they are empty until the members package, so the demo books hold no contributions or member loans.
- The nightly job was run by hand (`npm run cron:daily`), with sound books and with a fault put in: it named the account, the
  month and both figures in its e-mail. It was not run by a scheduler, and the e-mail was written to a file, not sent.

The very first full run of the new walkthrough failed at "Balance sheet line W10 saved." The account box does not explain it:
that page and its form have none. The cause was not found. It has not come back, in the ten runs above or in five of that
lane alone with the CPU overloaded.

## Seen in others' files, not changed

- `public/js/shell/confirm-identity.js`: Enter in the password box does nothing; the button must be pressed.
- `static-table.js`, `admin-roles.js`, `admin-users.js`: the red text meant for some outline buttons (`text-destructive`) does not
  show.

## For the next package

- `CONVENTIONS.md`, Posting, and the header of `src/modules/ledger/ledger.api.js` say how to post. Post when a second person
  approves, in one transaction with your own row, with a source key.
- Open a member's account with `ledger.openMemberAccount`. Member names in the chart come with the members package: the
  places to change are in `src/modules/ledger/ledger.accounts.js`.
- Payroll's own month-end checks join the list in `src/modules/periods/periods.service.js`.
- `tests/db/harness.js` gives a test a database of its own with two funds and a small chart.
