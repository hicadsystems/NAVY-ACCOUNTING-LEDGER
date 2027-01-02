# NAVY ACCOUNTING LEDGER: Conventions

The Nigerian Navy's fund accounting system: a Node/Express API and a plain JavaScript single-page app over its own
MySQL database. These rules are binding on every package. The plan, the packages and the decisions are in
`docs/PLAN.md`; its sections 3 (rules for every session) and 4 (money) come before anything written here.

## Decisions

| Topic | Decision |
|---|---|
| Stack | HTML, Tailwind CSS v3 and plain JavaScript (SPA); Node.js 20 or later (CommonJS) with Express 4 |
| Libraries | `mysql2` (parameterised SQL, no ORM), `bcryptjs` and `jsonwebtoken` (sign-in), `helmet`, `multer` (uploads), `exceljs` (Excel and CSV), `handlebars` with `puppeteer-core` and `@sparticuz/chromium` (printouts), `nodemailer` (mail), `otplib` and `qrcode` (two-step sign-in), `express-rate-limit`, `dotenv`. Exact versions in `package.json`; a new dependency is explained in the package's report |
| Database | MySQL 8. Its own database, shared with nothing. All SQL stays in `*.repo.js`. No stored procedures, functions, triggers or views: logic is code in `*.service.js` |
| Money | See *Money* below: exact, in kobo, never a JavaScript number |
| Organisation | Module first: one folder per menu |
| Sign-in | A staff account in `users` (user name, full name, e-mail, phone, role, active). A password, then a code from an authenticator app (every account). The session is an HttpOnly, `SameSite=Strict` cookie, `navy_ledger_session`, naming a `user_sessions` row, so it can be signed out, locked and refused. No bearer tokens |
| Access | One role per user; a role holds privileges, each one action (view, add, edit, delete, approve) on one screen id, checked on every route |
| Look | The old system's colours: navy sidebar, blue buttons and accents, white cards on a pale blue page; light and dark, Nigerian Navy crest, Lucide icons. `docs/design/demo.html` is the approved layout; a new screen is designed there first |

## Folder layout

```
src/
  server.js, app.js          start-up; express: security, /api, the static app
  config/index.js            .env read into one frozen object
  db/                        index.js (pool, query, transaction), migrator.js, migrations/, seeds/
  middleware/                auth.js (session, confirmation), protect.js (proxy, headers, request header),
                             access.js (privileges), error.js, upload.js (documents, Excel)
  shared/                    money.js, period.js, audit.js, password.js, excel.js, dates.js, initials.js, errors.js,
                             settings/ (values the business may change), crypto/, mail/, jobs/, backup/,
                             printouts/ (Handlebars to PDF)
  templates/printouts/       the printout templates, partials, printout.css, helpers.js, fonts
  modules/                   one folder each. payroll-source reads payroll; members, contributions; school; ledger, documents, chart ...
public/
  index.html                 sign in and forgot password
  app.html                   the shell: rail, top bar, module tabs, phone header, page, bottom bar
  js/core/                   api, router, nav (the navigation catalogue), access, money, dates, lookups, icons, theme
  js/shell/                  rail, module tabs, phone header and bottom bar, search, session, lock, guide panel
  js/ui/                     the component kit (docs/design/components.md)
  js/sections/               one file per screen
  css/                       input.css (the design tokens) and the built output.css
docs/                        PLAN.md, waves/, reports/, design/, manual/ (the User Guide), development/, runbooks/
scripts/                     check.js, checks/, build-icons.js, cron/, backup/, admin-*.js, key-generate.js,
                             dev/ (sign-in for walkthroughs), guide/ (the guide's pictures), docs-book/, import/ (the old books)
storage/                     uploaded documents, development mail, the key file and backups (not in Git)
tests/                       unit/ (npm test), e2e/ (walkthroughs in a browser), import/ (needs a SQL Server)
```

## Money

PLAN section 4. A change to any of these rules needs the owner.

1. **One way in.** Only the posting engine (`src/modules/ledger`) writes journal entries or balances. Every other
   module calls it.
2. **Every posting balances:** total debit equals total credit, checked on the server, within one fund.
3. **All or nothing.** A posting, its balances, its audit row and the source record's status change in one database
   transaction.
4. **Never twice.** Each posting carries a unique source key (for example fund, payroll source, class, period),
   enforced by a unique index.
5. **Never edited, never deleted.** A mistake is reversed by a linked opposite entry. An entry is reversed once.
6. **Closed periods stay closed.** Nothing posts to a closed month. A correction goes to the open month.
7. **Exact amounts.** `DECIMAL(19,2)` in the database, strings in JSON, integer kobo (`BigInt`) for arithmetic, one
   shared money helper. No floating point, no `parseFloat` or `Number` on an amount. `decimalNumbers` is off in
   `src/db/index.js`, so a DECIMAL column arrives as text. Any rounding is written down where it happens.
8. **Two people.** Whoever enters a transaction cannot approve it. The server checks it.
9. **Balances can be rebuilt.** A check recomputes every balance from the journal and must find no difference.
10. **Periods are one type everywhere:** a year and a month, stored as `YYYYMM`.
11. **Every money rule has an automated test** with figures worked out by hand in the test.
12. **Nothing guessed.** An unconfirmed accounting rule is a blocker or a named setting, never an invention.

**The server helper** is `src/shared/money.js`: `parse` (text to kobo; refuses numbers, exponents and more than two
decimals), `toDecimal` (kobo to the database and JSON), `format` (`₦1,250.00`), `add`, `subtract`, `compare`,
`multiply(kobo, rate, rounding)` and `split(kobo, parts)`. Read an amount from a row with `money.parse(row.amount)`,
write it with `money.toDecimal(kobo)`, and send it in JSON as that string.

**Rounding.** `multiply` has no default: every call names `half-up` (a half kobo away from zero), `half-even` (to the
even kobo), `down` (toward zero) or `up` (away from zero), with a comment saying whose rule it is. A negative amount
rounds as the mirror of the positive one, so a reversal cancels its posting exactly. `split` gives equal parts that
add back to the whole, the odd kobo going one each to the first parts. Which rounding a business rule uses is the
accounts' decision, never a developer's (rule 12).

**The screens** show an amount with `formatMoney(text)` from `public/js/core/money.js` and send what the person typed
as text. No arithmetic on amounts happens in the browser.

**Periods** go through `src/shared/period.js`: `parse('202612')`, `next`, `previous`, `compare`, `label`
(`December 2026`). A period column is `CHAR(6)`.

## Posting

**One way into the books.** A module posts through `src/modules/ledger/ledger.api.js` and nothing else; `npm run check`
refuses the journal, balance and source key tables named anywhere outside `src/modules/ledger`. The header of that file
holds every call and what it refuses.

A module keeps its own record (a loan, a claim, a batch) and posts at the moment a second person approves it:

```js
await ledger.transaction(async (tx) => {
  const loan = await repo.lock(id, tx.connection);              // 1. your row first, FOR UPDATE
  if (loan.status !== 'waiting') throw conflict('It is no longer waiting for approval.');
  const at = { fundId: loan.fund_id, kind: 'payment', date };
  const done = await ledger.post(tx, req.actor, {               // 2. req.actor is who approves
    ...at, number: await ledger.nextNumber(tx, at), reference, narration,
    sourceKey: `loan:${loan.id}`,                               // it can never post twice
    enteredBy: loan.entered_by, changedBy: loan.changed_by,     // neither may approve
    lines: [{ accountId, debit: '250000.00' }, { accountId: bankId, credit: '250000.00' }],
  });
  if (!done.posted) throw conflict(`Already posted as ${done.number}.`);
  await repo.markPosted(loan.id, done.entryId, tx.connection);  // 3. your row, in the same transaction
});
```

- **Lock in this order:** your own row, then what the engine locks (open month, number, accounts, balances). `transaction`
  runs the work again when MySQL breaks a deadlock, so the work changes only the database: mail and files come after.
- **Which accounts** come from the fund (`funds`: bank, trustee, income, interest, surplus; control mains for
  members), never from a code written in a program.
- **Undo** with `ledger.reverse`, approved by a second person like anything else. The source key is free from then on.
- **A member's account** is `ledger.openMemberAccount(tx, actor, { fundId, memberId, type })`.
- **Read** balances, history and the trial balance through the same file. A balance is debits less credits.
- **The fund** of a request is `req.fund`, set by `requireFund` from the session. Never take a fund from the browser.
- **Closing a year** (`periods.year.js`) posts the one document of kind `closing`, and so does what reverses one; nothing else is of that kind. Anything that
  sums what a year earned or spent leaves that kind out (`withoutClosings`, `resultsAt`, `incomeAndExpenses`); a balance has it in. Income and expense are the accounts whose
  **main account's** code begins with 4 or 5 (`RESULT_CLASSES`). December is closed only with its year.
- **Test it** with `tests/db/harness.js` (a database of its own) against figures worked out by hand, and end with
  `ledger.check()` finding no difference.

## Members and payroll

- **Payroll is the source.** The ledger keeps a read-only copy. No route changes a member, ever: a wrong name is put right in
  payroll. Only `members.refresh.repo.js` writes `members`, `member_numbers`, `member_ranks` and `member_family` (a refresh, and
  the approved settling of a number); `npm run check` and `members-guard.test.js` hold it.
- **Payroll is read** through `src/modules/payroll-source/payroll.reader.js` alone, by the columns of `payroll.columns.js`. A new
  column goes in that list and in `docs/runbooks/payroll-login.md` (the grants are printed again and run). Never `SELECT *`, never a sign-in column.
- **A refresh is all or nothing**, one at a time, and the same payroll twice changes nothing. A column or table that did not come
  changes nothing here. More than the set share gone or left stops it, and a person says whether to go on.
- **A member's id never changes; the service number does.** Point at `members.id` with a declared foreign key, never at a number.
  Match numbers with `src/shared/service-number.js` (`keyOf`: no spaces, `/`, `-`, `.` or `_`, capitals).
- **A new table with a member in it** also goes into the joining of two records (`members.settle.js`); `settle.test.js` fails until
  it does.
- **Nobody approves about themselves.** A user account may belong to a member (`req.user.memberId`). An approval that touches a
  member refuses that member's own account with 403 `OWN_RECORD`, on the server.
- **A member's account** is written main account and service number (`2110-NN/1234`), worked out from the member, never stored.
- **Contributions from payroll** are credited by `contributions.credits.js`, inside the posting's own transaction, with its source
  key. What was due is worked out from the amounts by rank; who is due is the fund's own rule (`funds.contributions_due`), and it and the
  other rules are together in `contributions.rules.js`.
- **How often a fund is collected** is `fund_collections`: a row says every month or once a year, from a year on; no row is every month. Ask `howIn` of
  `contributions.rules.js`, never assume a month. The month of a yearly collection is found from what the ledger holds and is never stored. Arrears stand in a
  batch of their own beside the ordinary one (`contribution_batches.arrears`), with the same source key.
- **A second collection in a year** is never held out. `twiceNow` counts it inside the approval's transaction, and an approval that did not send the count is refused (`COLLECTED_ALREADY`).
- **The School** (`src/modules/school`) keeps the students, the terms, the payments and the claims. Its rules are together in `school.rules.js` and `money.rules.js`. A
  student has a member, a civilian parent, a guardian or nobody, never two of them; the parent's status is read from the member, never
  kept. An old parent name is text until a person links it. The charge and claim sum of a month come from `setup.repo.js` `amountFor`.
- **The School posts** to the fund and the accounts chosen on its Accounts tab and approved by a second person (`accounts.service.js`): never name a
  fund or an account in code. A term, an upload, a claim and a deduction are each one document of kind `school`, posted on approval through
  `accounts.post`, with its own source key; `papers.js` holds what the four share (entered, approved, rejected, reversed). Every one of them begins
  with `accounts.hold`, the one lock of the school's money.
- **Money held pays the student's next charge.** What an upload holds stays in its rows, on the account it was posted to. Each use of it is a row of `school_held_uses`, made and posted with the term
  that made the charge and ended with that term's reversal (`held.repo.js`); what is left is worked out from them, never stored. Who is asked to pay and what a file is set against is the charge less
  what was paid of it, never the charge alone. A row nobody matched is of no student and stays held.
- **On Claim means something is left of the claim.** The deduction that takes the last of it makes the student Active in the same transaction, and its reversal puts
  them back, unless a term has charged them since (`deductions.service.js`). Whatever gives a student a standing from a claim asks what is left, never whether a claim stands.
- **The school agrees with the ledger** (`school:check`, and on the Overview's own figures). Each school has an account under Premiums Due and each student on
  claim one under Claim Balances, opened by the posting. A record that stood before the program comes through `bring-in.js`, which posts nothing.

## The old books

- **`scripts/import` brings them in**, in three commands (`docs/runbooks/old-records.md`). The old database is read in one file (`old.repo.js`), by named columns, as text, and only when it
  cannot be written to; the load reads the folder and never that database. The screen gets counts; what has a name, a number or an amount goes into the folder alone.
- **A step calls the module's own function**, the one the page uses, in the step's transaction (`chart.addMain`, `setup.addSchool`, `loans.setup.putType`), so the page's rules refuse a row in the
  page's words. A later part of the old books is one more file in `scripts/import/steps/` and a line in `STEPS` of `load.js`. A step leaves what heads the list, its sheets and its counts in
  `ctx.heads`, `ctx.sheets` and `ctx.counts` under its title.
- **Payroll's history is read row by row** (`scripts/import/history/`), once, before the first transaction: `read.js` keeps one deduction for a member, a code and a month, `loans.js` and `figures.js` work out
  loans and balances and know nothing of files or tables. What a code is for and which fund it goes to is what Pay Codes and Loan Type say, never a code or a name in the script.
- **Opening balances from payroll's history wait on Open Balance** (`opening.history.js`), in parts: `member`, `unnamed`, `office` and `own`. Only `own`, the fund's own balance, is worked out by the page, again at
  every change. Whoever had a hand in them (`opening_hands`) cannot approve, and an approval names the `version` it was shown. Their loans (`opening_loans`) enter the register in the approval's transaction.
- **`old_records` says which record each old one is** (`src/shared/old-records.js`). What is in it is never added again or compared again, so a person may change or delete what came in. `fund_code` of a main
  account is the fund its balances go to.
- **What the old books do not say is left blank, by the load alone** (`blanks` of the upload's `readRow`): sex, age, enrolment date and parental status may be NULL, and everything that shows one says
  `NOT_GIVEN` of `school.rules.js` (on a page `notGiven()` of `school-common.js`). A form may leave such a blank as it is, and never empties what is given. The words of a parental status are in
  `scripts/import/parental-status.js`.
- **What came in says so:** an actor with `origin` puts it on every audit row, and a page that shows who entered something shows `BROUGHT` when `old_records` has it.

## Payroll months

- **A class has one month**, taken in whole once payroll has published it. An amount comes from IPPIS when payroll says
  Yes for the pay code (`py_elementtype.ipis`, in the class's own list) and from the Navy in every other case. It is kept with the month as it was read (`payroll_month_codes`). It is
  never a fact of a person, a month or a match. Where IPPIS has nothing for a person, the Navy's own amount counts: one amount of a code for a person (`ownLines`). Lines are kept
  here as they were read (`payroll_lines`) and never edited: a wrong line is put right in payroll and the month taken in again.
- **The rules of a month are together in `payroll.choices.js`.** Another answer from the Navy changes that file and nothing beside it.
- **Every line has a state and is counted.** One that cannot be posted is held out with its reason in words. None is guessed at,
  rounded or dropped.
- **A pay code's Status never decides about money**: payroll switches some codes off after the month they are collected. It says only which codes Pay Codes lists.
- **A pay code means nothing until two people have said so**, from a month on, whichever way its amounts come. A change never touches a posted month.
- **Posting is one document for each fund**, bank debited and members credited, with the source key
  `payroll:<fund>:<class>:<month>[:s<supplement>]`. Every fund of a month is posted in one transaction, or none.
- **A posted month is put right only by reversing it whole**, never from the Documents page. Lines that count late go as a supplement.
- **A deduction is posted once**: `payroll_posted` holds the member, the payroll month and the code, whichever table the line was in.
- **Months of before 30/12/2026** were one for the Navy and one for IPPIS (`payroll_months.source`). Those posted stand and can be reversed; nothing new has a source.
- **Loans join in `payroll.loans.js`** and nowhere else. Lines matched before they joined are listed as waiting until the month is matched again.
- **Reading payroll is never inside a ledger transaction**, and what payroll does not have or does not allow is said, never read as nothing.

## Investments

- **Two people for everything**: the fund's four accounts, a placing, what comes in, a maturity, a reversal. Approving posts, in the
  same transaction. Nothing is placed before the fund's accounts are approved, and no account code is in the code.
- **The figures are typed from the bank's paper.** Simple interest is worked out beside them, for comparison; nothing keeps or posts it.
- **What an event posts is in one place**, `linesOf` of `investments.rules.js`, with the source key `investment:<id>:<event>`. An investment keeps the
  ledger account it was placed on when the fund's accounts change.
- **The posting date** is the paper's date in the open month, else the first day of the open month with the paper's date in the narration.
- **A mistake is reversed whole, last to first**, from the register alone: its documents are not reversed on the Documents page.
- **The register agrees with the ledger** (`investments:check`, and on the page). So those accounts are for the register: a journal typed
  on one of them shows as a difference.
- **Deposits already in the opening balances** come in through `bringIn` of `investments.work.js`, which posts nothing.

## Loans

- **What is owed is the ledger's balance** of the member's loan account. The register divides that balance between the member's loans; it never keeps a
  balance of its own that the ledger does not have (`loans:check`, and on the page).
- **Interest is charged once on the whole amount**, at the rate in force on the effective date, and stays for the life of the loan. The instalment is the
  total over the months, to the kobo; the last month takes the rest. All of it is in `loans.rules.js`.
- **Approving an application posts nothing. Approving its payment does**, in the same transaction: the member's loan account is debited with the amount
  and the interest, the bank and the fund's interest account are credited. The source keys are `loan-payment:<id>` and `loan-repayment:<id>`.
- **What came is posted whole**, whatever was due. It goes to the oldest loan first, or to the type its pay code names (`loans.divide.js`). A loan paid out later
  takes up only what stood in credit: what once repaid a loan stays there. What is above
  what is owed stays in credit on the account and is taken up by the next loan. The person who approves has seen it.
- **The order of the locks**: the fund's waiting payments, the payment, the members' standing in the order of their ids, the loans, the ledger.
- **A mistake is reversed whole**, a payment only while nothing is repaid on its loans; never from the Documents page.
- **Money in credit is refunded in `loans.refunds.js`**, all or a part, never while a loan of the member in that fund is owed or on its way. The source key
  is `loan-refund:<id>`. A refund is taken from receipts (`loan_refund_parts`), the oldest first, and they count without it. Before a receipt is reversed,
  `mayGiveBack` refuses while a refund of it stands. In the order of the locks, waiting refunds come after waiting payments and before the members' standing.
- **Other modules use `loans.api.js` alone**: `owes`, `settle` and `unsettle` for claims, `bringIn` for old loans, which posts nothing.

## Backend layering

| File | Does | Never does |
|---|---|---|
| `<module>.routes.js` | Read the request, call the service, send the answer | SQL, business rules |
| `<module>.service.js` | Business rules and validation | Touch `req` or `res`, write SQL |
| `<module>.repo.js` | All the module's SQL, parameterised | Business decisions |

- Placeholders (`?`) always; identifiers such as a sort column come only from an allow list.
- A save touching more than one row or table uses `db.transaction()`.
- Services throw the errors of `shared/errors.js`; `middleware/error.js` turns them into answers.

## API

- Routes are `/api/<module>/<resource>`, for example `GET /api/users`, `POST /api/users/:id/reset-password`.
- Success: `{ "data": ..., "meta": { "page", "pageSize", "total", "totalPages" } }` (`meta` on lists only).
- Error: `{ "error": { "code": "DUPLICATE_USERNAME", "message": "...", "fields": { ... } } }`.
- Lists are paged (25), searched, filtered and sorted on the server.
- Exports and printouts are server endpoints that use the list's own filters.

## Naming

| Thing | Style | Example |
|---|---|---|
| Files and folders | kebab-case | `static-table.js` |
| JavaScript names | camelCase | `findByUsername` |
| Tables and columns | snake_case | `user_sessions.user_id` |
| Reference tables | `ref_` prefix | `ref_rank`, `ref_state` |
| Screen ids | `module.screen` | `admin.users`, `tables.states` |
| Settings | `module.rule` | `loans.max_months` |

The **screen id** is the one name of a screen: its page in `js/core/nav.js`, its menu item and its privilege key.

## Database and migrations

- A table has `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY`, `created_at`, `updated_at` and `created_by`, InnoDB,
  `utf8mb4_unicode_ci`. **Declare a foreign key for every link**: the Static Tables refuse to delete a row in use by
  reading them.
- Amounts are `DECIMAL(19,2) NOT NULL`, rates `DECIMAL` with a stated scale, periods `CHAR(6)`, dates `DATE` or
  `DATETIME`. A missing date is `NULL`. Dates cross the wire as `YYYY-MM-DD` and show as `dd/mm/yyyy`.
- **No generated columns.** MariaDB's `mysqldump`, Debian's default, writes their values and MySQL refuses to load them, so
  the backup cannot be restored. For "only one" (one open month in a fund), use an ordinary nullable column with a unique
  key, written with the status it follows, and a `CHECK` with `<=>` that refuses any other value: see
  `fund_periods.open_fund_id`. `tests/db/backup.test.js` restores a full database with both clients.
- A migration is `src/db/migrations/20261228_WWNNNN_name.sql` with `-- UP` and `-- DOWN` sections, `WW` being the
  package number (WP1 is `01`). A merged migration is never edited: write a new one.
- Commands: `npm run migrate:up`, `migrate:down [batches]`, `migrate:status`, `migrate:make <name>`, `migrate:fresh`
  (refused in production), `npm run seed`. A failed file can be half applied (MySQL commits schema changes at once):
  fix it forward.
- Seeds (`src/db/seeds/`) only add missing rows, so they are safe to run again, and never overwrite a value someone
  changed. `002_demo_roles.sql` and `003_demo_users.sql` are demo data.

## A module registers itself

`src/modules/index.js` mounts every folder with a manifest; nothing else is edited on the server:

```js
module.exports = {
  key: 'loans',                    // the folder name
  label: 'Loans',                  // the module's name in the privilege catalogue
  basePath: '/api/loans',          // where its router is mounted
  routes: './loans.routes',        // its router
  privileges: [                    // screen ids from public/js/core/nav.js, and their actions
    { screen: 'loans.requests', label: 'Loan Requests', actions: ['view', 'add'] },
    { screen: 'loans.approval', label: 'Loan Approval', actions: ['view', 'approve'] },
  ],
};
```

Then, in the app: the module and its tabs in `AREAS` and its pages in `PAGES` of `public/js/core/nav.js` (each page
with `screen`, `action` and `view`: the file in `js/sections/` and the function that draws it), and its icons in
`scripts/build-icons.js`. Grants to roles other than the Administrator are the module's seed. A value the business
may change is a row in `settings` (the seed) and one entry in `src/modules/settings/settings.groups.js`. A number on
the landing page is a route of the dashboard module and a tile in `js/sections/dashboard.js`.

A new module folder is **money code** to `npm run check` until `scripts/check.js` lists it as holding no money.

## Access and audit

- **Every route is guarded** with `requirePrivilege(screen, action)` or `requireAnyPrivilege(...)` after
  `requireAuth`; without the grant the answer is 403 `FORBIDDEN`. The server does not start when a module has an
  unguarded route (only `auth`, `profile` and the guide are `public` to the loader, and guard themselves).
- `requireAuth` reads the session, user, role and privileges on every request: `req.user`, `req.can(screen, action)`
  and `req.actor`, so a change of role applies at once.
- **The screens hide what a person may not do** (`js/core/access.js`, `can(screen, action)`); the server still checks.
- **Every write is audited inside its transaction:** `audit.record(tx, actor, { action, table, recordId, before,
  after })`. Passwords, codes, tokens and hashes are never kept. The trail is read only.
- **Two people** (Money rule 8): an approval route checks on the server that the approver did not enter the record.
- **Only a full-access role makes, edits or resets an administrator.**
- **Nobody reaches beyond their own role** (`modules/access/access.rules`, 403 `BEYOND_OWN_ROLE`): a person who is not
  an administrator gives no privilege their role lacks, edits or deletes no role already holding one, and does not give
  such a role to an account or change an account that has it (edit, deactivate, reactivate, Reset Password, Reset 2FA,
  Unlock). A new route that changes an account or a role asks the same, inside its transaction.
- **Two-step sign-in** is asked of everyone. A new or reset account chooses its password and sets up its authenticator
  before anything else opens; the server refuses every other route until then. A code is accepted once; recovery codes
  are kept as hashes; the secret is encrypted with `src/shared/crypto` (use it for any other value that must be kept
  secret). Wrong passwords and codes lock the account (Settings, Sign-In Security).
- **Confirm It Is You.** A sensitive action takes `requireConfirmed()` after `requirePrivilege`: without a password or
  code given in the last few minutes (a setting) the answer is 403 `REAUTH_REQUIRED`, and `js/core/api.js` asks and
  sends the request again, so the screen does nothing. Approving, posting, reversing and closing a period take it.
- **Changes carry the request header** `X-Requested-With: navy-ledger`, or the server refuses them. `js/core/api.js`
  sends it; a screen never calls `fetch` for an `/api/` change itself.
- **Passwords** go through `src/shared/password.js`: at least 8 characters with a letter and a digit. A new or reset
  account gets a one-time password, shown once, and must choose its own before anything else opens. **Forgot
  Password** e-mails a 6-digit code (10 minutes, once, 5 wrong tries, 3 an hour) and answers the same whether or not
  the account exists; it never turns two-step sign-in off. Accounts are deactivated, never deleted, and the last active Administrator is protected.
- **The session lock** locks after `SESSION_IDLE_MINUTES` without use (default 15) or from the account menu; only the
  password unlocks it, the server answers 423 while locked, and every open tab follows.

- **My Profile** (`modules/profile`) asks no privilege and acts only on the account of the session: no route takes a
  user id, and an open session is named to the browser by a reference, never its id. A page every signed-in person
  may open is `open: true` in `nav.js`; its guide sections go to everyone.
- **A person's picture** is decided by `src/shared/account-photo.js` (`photoUrl(row)`), from the users row. An answer
  that names a person sends it as `photo`; screens draw it with `avatar({ src })` or `byline()` (`js/ui`), initials
  when there is none. A photo is a square JPEG the browser drew, checked again by content on the server
  (`modules/profile/profile.photo.js`) and stripped of all metadata (`profile.jpeg.js`), kept under
  `UPLOAD_DIR/photos` with a random name.

## Static Tables

One engine for Rank, States, Local Government, Relationship and Bank, driven by `src/modules/tables/tables.config.js`; the
privilege of each is `tables.<slug>`. A row nothing uses is deleted; a row in use is refused (409 `IN_USE`) and made
Inactive instead. To add one: its `ref_` migration, an entry in `tables.config.js` and in `TABLES` of `nav.js`, its
seed. A table holding money or a rate is a module's own screen, not a Static Table.

## Screens

- The shell loads each page's section file, which draws the whole page with the kit in `js/ui/`
  (`docs/design/components.md`). All requests go through `js/core/api.js`.
- Two layouts: desktop (761 px and up, checked at 1440) and phone (760 px and below, checked at 390), in light and
  dark.
- **Colour tokens only.** `public/css/input.css` is the only place a colour value lives; markup uses the roles
  (`bg-background`, `text-muted-foreground`, `bg-primary`, `text-on-fill` ...). No hex, no `rgb()`, no palette class.
  **White is a token, never written out:** `on-fill` for text and icons on a coloured fill, `card` for a surface.
  Dark values are tokens too, so markup never says `dark:`. After a change run `npm run css:build`.
  The colours are the old system's navy, blue and white. Every text pair is 4.5:1 or better except white on the old
  blue (4.07:1: buttons, the current menu item, the light end of avatars), which the owner keeps.
- Lists are 25 a page from the server. Every add is a dialog (a bottom sheet on a phone).
- **Only `#page` scrolls.** It and `#shell` are `relative`, so that nothing placed inside a page makes the window itself longer: `scrollIntoView` would then push the whole app out of it.
- **Wide tables never scroll sideways:** show the columns a person scans; the row opens the full record.
- Details are label and value on one row (`facts`), "N/A" when empty.
- **A member is always picked with the search select:** after 2 characters, by service number or name, 10 at a time
  from the server.
- Dates are typed and shown `dd/mm/yyyy`.
- Every `<select>` becomes a searchable dropdown (`js/core/choices.js`, **never edited**). Read one by
  `querySelector('[name="..."]')`, not `form.elements`.
- The tab strips work as they are; do not change how they behave.
- **No inline scripts or handlers.** Icons come from the sprite (`scripts/build-icons.js`, `npm run icons:build`).
- **Installable.** `public/sw.js` caches only the app's own static files, never `/api/`, PDFs or uploads; a new
  version is offered with a Reload button and never reloads by itself. The manifest and the theme colour tags are the
  only places a literal colour is allowed.

## Printouts, Excel and mail

- A printout is a Handlebars template in `src/templates/printouts/` made into PDF by Chromium
  (`renderPdf(template, data, { landscape })`, `src/shared/printouts/`) and shown in the app's preview
  (`openPdfPreview`). Its data begins with `fund`: the heading is the Navy, the directorate, the fund, all from
  `src/shared/organisation.js`, which also says who signs (`signatures('statement' | 'voucher', names)`). Pass `generatedBy`; give amounts to a column or fact of kind `money` as their database text.
  Nothing is fetched from the internet while rendering.
- Excel and CSV go through `src/shared/excel.js`; see *Excel* below. Uploaded files are checked and stored
  by `src/middleware/upload.js` under `UPLOAD_DIR`, outside `public/`, and served only through signed-in routes.
- Mail goes through `src/shared/mail/` only: `mail.send({ to, ...mail.compose({ subject, title, rows }) })`. With no
  `SMTP_HOST`, development writes it to `storage/mail/` and production sends nothing and says so. `send` never throws
  and never logs a body.
- **One layout.** A module gives `compose` a title and rows; it writes no HTML of its own. A message carries no link
  and no secret (the one exception is the Forgot Password code).
- **Money is never held up by mail.** A message about a posting is sent only after its database transaction has
  committed, never inside it, and a failure to send never undoes or repeats a posting.
- **A daily job** is `src/modules/<module>/<module>.jobs.js` calling `jobs.register` (`src/shared/jobs`): it works in
  the transaction it is given, runs once a day, and sends mail only from `afterCommit`. Nothing is scheduled inside the
  server process.

## Excel

The owner's rule (29/12/2026): every upload has a designed `.xlsx` template and every export the same care. One form for all, in
`src/shared/excel.js`; a module never styles a workbook of its own. The same holds for a workbook made by
hand for an office: it is built with these functions, in this design, upload or export (owner, 01/01/2027).

- **A template** is `buildTemplateWorkbook(sheetName, columns, notes, { title, about, examples })`, downloaded from the page that takes
  the file. The sheet to fill has NAVY-PAYROLL's heading (the owner, 30/12/2026): the navy's band, a grey band that says what it is, a gap, the columns on row 4, and rows to fill from row 5. Each column says `header`, `required`, `kind` (`money`, `number`, `date`) or
  `text`, `accepts` (what is accepted, in a sentence), `example` (made up, never a real person) and, where its values are fixed,
  `list: { title, values }`: a list to choose from in every row. The Guidance sheet, its example and the Lists sheet are made from that.
- **An export** is `buildExportWorkbook(sheetName, { title, by, about, columns, rows, totals, notes })`: `about` has the fund first, then
  the period and every filter in force; `by` is `req.user.fullName`; `totals` are the page's own, never added up in the export.
- **Amounts** are handed over as the database's text in a column of kind `money`; an export writes them as Excel numbers (`1,234.50`), so
  a column can be added up. Service numbers, codes and account numbers are `text`. A date a person
  types is kind `date`, which is text too, and is read with `parseTypedDate` (`src/shared/dates.js`).
- **An upload** is read by `readUpload(buffer, columns)` with the template's own columns: the header is found
  in the first 20 rows (row 4 of a template, row 1 of a plain table), and a missing column is refused in words. Every mistake is listed with its row before anything is saved.
- **Sheets of many thousand rows** are written by `buildExportSheets(list)`, in the same design, one row at a time, so the file is never whole in memory.
- `buildListWorkbook` is a bare table for tests and for a file that is read back; it is not an export.

## Checks

- `npm test`: unit tests (Node's runner, `tests/unit/`). `npm run test:db`: the engine and its routes against a real
  MySQL, in databases of their own. `npm run test:speed`: the books with 200,000 lines; `test:speed:members`: 30,000 members; `test:speed:statements`: the statements over both; `test:speed:payroll`: a payroll month of 30,000 members and 200,000 lines; `test:speed:investments`: 5,000 investments; `test:speed:loans`: 5,000 loans. Every money rule has a test.
- `npm run test:import`: the old database read from a real SQL Server, named by `TEST_OLD_DB_*`; it skips, and says so, without one. `test:speed:import`: 15,000 old students. `test:speed:opening`: balances and loans out of 2,000,000 rows of payroll's history.
- `npm run ledger:check`: every balance worked out again from the journal; also every night.
- `npm run check` (`scripts/check.js`) fails on a stored procedure, function, trigger or view; a generated column; `parseFloat`,
  `Number(` or `toFixed` in money code, or `decimalNumbers: true`; a hex or literal white colour in `public/`; an inline
  handler or script; a ledger table named outside `src/modules/ledger`; the payroll connection, or a write to the members' tables, outside its one file; the names of the system this app was made from; a secret in the lines a branch adds
  (`scripts/checks/secrets.js`); and a commit message with a co-author or session line (`scripts/checks/commits.js`).
- Walkthroughs in `tests/e2e/` drive the app in a browser (see each file's header). Each prints its time and fails
  over 5 minutes.
- A screen change also updates the User Guide chapter and its pictures (`npm run guide:shots`, `guide:check`).

A failing test is reported, never skipped, loosened or deleted.
