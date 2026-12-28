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

    npm test                 # tests 56, pass 56, fail 0
    npm run test:db          # tests 67, pass 67, fail 0, 29 s
                             SEED=696327: 4002 entries (543 reversals, 157 sent twice), 20008 lines, 282 balances
    npm run check            check: 602 files, no problems
    npm run guide:check      6 chapters, 31 sections, 67 tasks, 41 pictures
    npm run ledger:check     34 entries, 74 lines, 57 balances: no differences   (the demo books)
    migrate up, down, up     same schema after up, down, up

| Walkthrough | Result | Time |
| --- | --- | --- |
| `ledger` (new) | 75 passed, 0 failed | 39 s |
| `security` | 259 passed, 0 failed | 178 s |
| `access` | 222 passed, 0 failed | 100 s |
| `system-admin` | 326 passed, 0 failed | 85 s |
| `static-tables` | 697 passed, 0 failed | 59 s |
| `profile` | 175 passed, 0 failed | 56 s |
| `installable` | 136 checks, passed | 31 s |
| `demo` | 56 passed, 0 failed | 28 s |

The earlier seven ran at the same time as each other, before one label on Month-End and its test were changed; everything
else ran after. `access`, `system-admin` and `demo` had expectations of an app without accounting (the list of screens, the
empty Dashboard): only those lines were brought up to date, nothing was loosened. `security` connects to the machine's own
address as well, so it needs `HOST=0.0.0.0`.

The new walkthrough covers desktop and phone, light and dark. The screens and dialogs were also looked at in pictures, and
so were the guide's.

### 200,000 journal lines

One fund, 100,000 entries and documents, 2,000 accounts, the bank account on every entry (100,000 rows of history).
`npm run test:speed`, on this machine (4 cores, MySQL 8.0 in memory), through the real routes:

    100000 entries, 200000 lines, 24012 balances, ledger:check finds no difference (14.3 s)
    page                                    slowest of 5    middle
    Account history, first page                 245 ms      126 ms
    Account history, last page                  249 ms      214 ms
    Account history, one month                   16 ms       13 ms
    Trial balance, main accounts                 29 ms       28 ms
    Trial balance, all accounts                  35 ms       29 ms
    Trial balance, last page                     34 ms       29 ms
    Documents, the open month                    13 ms       12 ms
    Documents, all months                        34 ms       33 ms
    Documents, all months, last page            170 ms      164 ms
    Documents, search in all months             327 ms      311 ms
    Documents, search by account                250 ms      240 ms
    Chart of Accounts                             9 ms        7 ms
    Dashboard                                   879 ms      860 ms
    Month-End, with its checks                  777 ms      760 ms
    One posting                                   9 ms (mean of 20)
    Every page answered in under a second. Total time: 29.5 s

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

**Found by this test and changed.** The Dashboard and Month-End took over three seconds, because each opening of the page
worked out the whole journal again. The pages now work out the open month only (new index `idx_journal_lines_month`).
**Sending and approving a close still go over every month**; a test puts a fault in an earlier month that the trial
balance cannot see and shows both refused. The time of those two still grows with the books, and
the Dashboard and Month-End are the nearest to the limit: at several times this volume in one fund they would pass a second.

## Working choices, for the owner to confirm

They follow the approved demo. None is confirmed by the accounts department.

**The open questions** (`docs/legacy/differences.md` 4.2)

- **A1** Numbers start again each year, for each fund and kind (`P20260001`). A discarded document's number is not used again,
  so there are gaps and never duplicates.
- **A2** A receipt or payment is not made to include a bank account.
- **A3** Member accounts can be chosen in a document.
- **A4** Closing a month posts nothing. Four checks stop it: documents waiting, drafts and rejected ones, a trial balance
  that differs, balances that differ from the journal. A closed month cannot be opened again.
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

One early run of the new walkthrough failed at "Balance sheet line W10 saved."; the cause was not found and it has not come
back in any later run.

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
