# How Money Moves

What each business module keeps, when it posts to the ledger and how it is checked. The rules themselves are binding in
[CONVENTIONS.md](../../CONVENTIONS.md#money) and section 4 of `docs/PLAN.md`; this page is the map. Each file named here
holds the detail in its own header.

## The posting engine

`src/modules/ledger` is the only code that reads or writes the journal, the balances and the source keys. Every other
module calls `ledger.api.js` (its header lists every call), and `npm run check` refuses a ledger table named anywhere
else.

- **One posting is one document** of one fund: at least two lines, debits equal to credits, every account active and
  of that fund, the date in the fund's open month.
- **A second person posts it.** A module keeps its own record (a loan, a claim, a term) and posts when another person
  approves it, inside one transaction with that record's change and its audit row. Whoever entered or last changed it
  cannot approve it.
- **A source key** (`<module>:<what it is>`) makes every posting unique across the whole ledger. A second posting with the
  same key posts nothing and names the one that stands.
- **A mistake is reversed**, never edited or deleted: `ledger.reverse` posts the opposite entry, linked to it, once. The
  source key is free again from that moment.
- **Money is text and kobo.** Amounts arrive from MySQL as decimal text and are worked out in `BigInt` kobo by
  `src/shared/money.js`. No JavaScript number ever holds an amount.

A document's kind gives it its number series and its name on Document Enquiry: receipt, payment, journal, opening,
payroll, investment, closing, school and claim (`documents.service.js` `KINDS`).

## Who posts what

| Module | What posts, on approval | Source key | A mistake is reversed on |
|---|---|---|---|
| `documents` | A receipt, payment or journal typed on Document Processing | `document:<id>` | Document Enquiry |
| `opening` | A fund's opening balances, from a file or worked out from payroll's history by the load of the old records with what the accounts office adds (`opening.history.js`), once, dated the first day of the open month | `opening:<fund>` | Not reversed: it loads once, and a mistake found afterwards is put right with a journal |
| `payroll` | A payroll month: one document for each fund, the trustee account debited, members' contribution and loan accounts credited (`contributions.credits.js`, `payroll.loans.js`) | `payroll:<fund>:<class>:<month>[:s<n>]` | The month's page, whole |
| `loans` | A batch of loans paid out (the loan accounts debited with amount and interest; the bank and interest account credited); a counter repayment; a refund of money in credit | `loan-payment:<id>`, `loan-repayment:<id>`, `loan-refund:<id>` | Loan Processing |
| `claims` | A paid claim: for each fund its money comes from, one document (see below) | `claim:<claim>:<fund code>`; a loan of another fund `claim-loan:...` | Claim Application Approval, whole |
| `investments` | A placing, interest, a maturity, a dividend, a share bought (`linesOf` of `investments.rules.js`) | `investment:<id>:<event>` | Investment Register, last to first |
| `school` | A term's charges, a school's payment file, a claim granted, a fee paid from a claim, each through `accounts.post` | `school:term:<id>`, `school:upload:<id>`, `school:claim:<id>`, `school:deduction:<id>` | The School's own pages |
| `periods` | Closing a year: income and expenses to the fund's Surplus Account, dated 31 December. Closing a month posts nothing | `year-end:<fund>:<year>` | Year End Processing |
| `members` | Settling two records of one person: the newer record's accounts go to the older; where both have an account in a fund, a journal moves the balance across and the emptied account is closed (`members.settle.js`) | `settle:<id>:<account>` | Document Enquiry, like any journal |

**A claim** (`claims.payments.js`) is charged as the owner decided on 31/12/2026 and 01/01/2027:

- NAVIP and Dependant Fund: the member's contribution account in the claim's fund is debited up to its balance; what is
  paid above that goes to the fund's cost account, Claims Paid to Members. A larger balance stays on the account.
- Discharge: each of the member's contribution accounts is debited with its whole balance.
- The member's own loans are settled through `loans.api.js` `settle` in the same transaction. A loan of another fund is
  paid to that fund's bank, and loans posts that fund's receipt itself.
- The fund's bank for claims, chosen on Claim Type, is credited with what is paid out.

**NAVIP records** (`claims.navip.js`) move no money: the schedule is worked out from the dates of each rank and Pay
Per-Rank (`claims.rules.js`), and only a claim pays it.

## Reading without posting

| Module | What it reads |
|---|---|
| `books` | One account's history and the trial balance |
| `reports` | The balance sheet and the surplus and deficit; the Reports page is a list kept by the browser (`public/js/core/reports.js`) |
| `dashboard` | The fund's figures, what waits for a second person, month-end and the latest postings |
| `contributions` | What each member was due against what came (`contributions.rules.js`) |
| `members`, `payroll-source` | The read-only copy of payroll's members, refreshed from payroll (`members.refresh.js`, `payroll.reader.js`) |

## Each register agrees with the ledger

A module that keeps its own figures beside the ledger has a check that compares the two, account by account. Each prints
what differs and exits 1 when something does. Run them against the database in `.env`:

| Command | Compares |
|---|---|
| `npm run ledger:check` | Every balance worked out again from the journal, fund by fund. It also runs every day as a job |
| `npm run loans:check` | The loan register with the members' loan accounts |
| `npm run investments:check` | The Investment Register with the fund's investment accounts |
| `npm run school:check` | The schools' and students' figures with their accounts under Premiums Due and Claim Balances |
| `npm run claims:check` | The paid claims with what they posted |

A journal typed by hand on an account that a register keeps shows as a difference in its check: those accounts belong
to their register.

## The daily jobs

The host's cron runs `npm run cron:daily` once a day (`scripts/cron/daily.js`). Each module adds its job in
`src/modules/<module>/<module>.jobs.js`; a job runs once a day, however often cron calls it
([Keys, Mail and Backups](../runbooks/keys-mail-and-backups.md#the-nightly-jobs)).

| Job | What it does |
|---|---|
| `members.refresh` | Reads the members from payroll. Does nothing until the payroll connection is set up |
| `payroll.compare` | Compares every month that stands, this month and the one before, with payroll. Takes in and posts nothing |
| `ledger.check` | `ledger:check` over every fund; a difference is written to every active administrator, and the Dashboard shows it |

`npm run cron:backup` makes the encrypted backup on its own schedule.

## What stood before the program

The old records (WP11, `docs/runbooks/old-records.md`) come in through one function for each module that posts nothing,
since their money is in the opening balances already: `loans.api.js` `bringIn` and, for the loans behind a fund's opening balances at their
approval, `bringInAll`; `investments.work.js` `bringIn`,
`src/modules/school/bring-in.js` and `src/modules/claims/bring-in.js`. What came in is marked in `old_records` and
shows as brought in wherever the page says who entered it.

## Made-up books for development

The demo seeds go through the same services as the screens, each entered by one demo account and approved by another, so
every figure is the engine's own. Run them on a fresh development database, in this order:

```bash
npm run migrate:fresh
npm run demo:books          # four funds, opening balances, July to December 2026, December open
npm run demo:members        # a made-up payroll, members, Pay Per-Rank, pay codes, December's payroll months
npm run demo:investments    # the Investment Register, agreeing with the books
npm run demo:loans          # loan types, old loans brought in, a batch paid, some waiting
npm run demo:school         # schools, fees and students
npm run demo:school-money   # a School Scheme Fund, a term started, payments, claims
npm run demo:year-end       # a Sports Fund whose 2026 is ready to be closed
npm run demo:claims         # claim types, NAVIP records, claims paid, waiting and approved
npm run demo:opening        # a Comfort Fund whose opening balances, out of payroll's history, wait
```

Each refuses a database that is not for development, or one that has what it would make already.

## Where to read further

- `docs/PLAN.md` sections 4 (the money rules) and 10 (the owner's decisions, with dates).
- `docs/decisions/Answers.md`: every answered question and what it changed.
- `docs/reports/WPn.md`: what each package built, its working choices and what it did not test.
- [Testing and Checks](testing.md): the database tests work each money rule out by hand.
