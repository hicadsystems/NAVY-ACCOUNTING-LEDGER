# WP4: the accounting core

Branch `ledger-core`, from the latest `origin/main`. Funds, chart of accounts, the posting engine, receipts, payments and
journals, account history, trial balance, periods and month-end, opening balances. Every later module posts through what you
build, so correctness comes before everything else, speed of delivery included. No other build package runs beside you;
WP2B works in `docs/design/` only: do not touch that folder. Migration block `04`.

## Read first (binding)

`docs/PLAN.md` whole (section 4 is the heart of this package; section 10); `CONVENTIONS.md` whole; `docs/legacy/accounts.md`,
`docs/legacy/sql/tables.md`, `differences.md` 3.1 and 4.2; the approved demo (`docs/design/demo.html`, sources `00-data.js`,
`05-books.js`, `30-` to `35-`), `docs/reports/WP1S.md`; `src/shared/money.js`, `period.js`, `middleware/auth.js`.

## 1. The engine (`src/modules/ledger`)

- One function posts, one reverses. Nothing else in the code base inserts into the journal or changes a balance;
  `scripts/check.js` gains a rule that fails if any file outside the module does.
- They take the caller's open transaction, so a module's own record, its posting, balances and audit row commit or roll back
  together.
- **Checks on the server:** at least two lines; each line has a debit or a credit, not both, above zero; debits equal credits
  exactly; every account exists, is active, postable and of that fund; the period is open; who approved is not who entered.
- **Source key:** every posting carries one, unique by index. Reversal frees the key in the same transaction, so a reversed
  payroll month can be taken again (approved by the owner), while two live postings with one key stay impossible. A second
  call with a live key posts nothing and says which entry holds it.
- **Reversal:** a linked opposite entry in the open month, with a reason, once only, approved by a second person. A reversal is
  not itself reversed.
- **At the same moment:** posting and month-end cannot pass each other (lock the period row); two postings to one account
  both count; locks are taken in one fixed order so they do not deadlock, and a deadlock is retried a set number of times.
  Double clicks and repeated requests post once.
- **Balances:** movements per account and period, kept with the posting. `ledger:check` recomputes them from the journal, per
  fund, names every difference and repairs nothing by itself; it also runs as a daily job that mails the Administrator.
- Journal rows have no update or delete anywhere in the code. The rule in `check.js` covers this too.
- Amounts: `DECIMAL(19,2)`, strings, `BigInt` kobo through `money.js`. Sums the database makes are of `DECIMAL` columns.
- Later modules call a small documented interface (`ledger.api.js`): post, reverse, open an account for a member, balance,
  history. A member account carries a member id (no foreign key until WP5) and is found by it, never by a service number.

## 2. The pages, as in the approved demo

- **Fund:** chosen on the sign-in page and changed from the top bar; kept in the session on the server. Every query is
  filtered by the session's fund; a fund id in a request is never trusted. A signed-in person may work in every fund.
- **Funds** with their accounts, trustee and profit account included. **Chart:** main accounts (class from the first digit,
  sub type, balance sheet line), accounts (next serial allocated by the server), balance sheet lines, member accounts (list
  only). In use: no delete, deactivate instead.
- **Documents:** receipt, payment, journal; draft, sent, rejected with a reason, posted, reversed; search, 25 a page; the
  running difference; Approve and Post is one step with Confirm It Is You. Whoever entered or last changed it cannot approve.
  A document with a line on the approver's own member account is refused: build the check with the member id, idle until WP5.
- **Account history, trial balance** (three views, any period, Excel and PDF), **month-end** as the checklist with a second
  person, closing in order, no reopening; **opening balances** by upload: every mistake listed before anything is saved, debits
  equal credits, second person, once per fund, posted through the engine as an entry like any other.
- **Year-end:** the page as in the demo, with Close the Year disabled: its entries are unknown (A5).
- **Dashboard** figures of the demo that need only this package. Printouts from the approved templates.
- Privileges for each screen and action, approve included; the demo roles updated. My Profile and Users stay as they are.

## 3. What is not known

Funds, codes and accounts come from the database script, which has not arrived. **They are data, set up on the screens; none is
written in the code or in a migration.** Made-up ones go in the development seed only. Where the demo made a working choice
(A1 numbering starts again each year, A2, A3, A4) follow it, keep it in one place or a setting, and list it in the report. Do
not invent an accounting rule: stop and report blocked if the engine cannot be right without one.

## 4. Tests

- Money rules 1 to 10, each with figures worked by hand in the test and the arithmetic written beside it.
- **Against a real MySQL**, many at once: fifty postings to one account; posting while the month closes; the same source key
  from ten callers; the same document approved twice; a failure in the middle leaves nothing. Balances agree with the
  journal after each.
- A random run (seed printed): thousands of postings and reversals, then `ledger:check` finds nothing and every trial balance
  balances. It finishes in about a minute.
- Every route refuses without its privilege, for the wrong fund and for a locked session.
- A walkthrough for the pages, light and dark, 1440 and 390 px, with its own database and port; split it so each run stays
  well inside 5 minutes on a busy machine. All earlier walkthroughs still pass. Migrations down and up.
- With 200,000 journal lines, history, trial balance and the documents list answer in under a second: show the timings and
  the query plans.

## Finish

`CONVENTIONS.md` (how a module posts), guide chapters, `docs/reports/WP4.md`: what was done, checks with real output, working
choices, what waits for the database script, what was not verified. Commit and push often. One message to the administrator
when done or truly blocked, then stop.
