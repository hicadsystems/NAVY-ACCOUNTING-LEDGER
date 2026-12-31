# WP9: school terms, payments and claims, with their postings

Branch `school-payments`, from `main` of 31/12/2026. No pull request. Migrations `20261231_220000` to `220400`. Unlike the old system, **the school now
posts to the ledger**, as the owner decided ("Post them.", 31/12/2026).

## What was done against the brief

| Brief | Done |
|---|---|
| The five postings | Each is one balanced document of kind School (`SW` numbers), in the school's fund and its open month, with its own source key, made when a second person approves. What will be posted is shown before the approval; if it changed meanwhile, the approval is refused |
| Fund and accounts on a screen | School Administration, Accounts: the fund and six accounts, a second person approves. Nothing is named in code. Until then nothing that posts can be approved, and the page says why |
| Balances from the ledger | Each school has an account under Premiums Due and each student on claim one under Claim Balances, opened by the posting. The Overview shows whether the school's records agree; `npm run school:check` names every difference |
| 1. Pages | Payment Processing (Print Payment Schedule, Payment Upload, Print Discrepancy Report, Payment Update, Defaulter for the Year), Student Claims (Claim Payment Proposal, Claim School Reimbursement, Claim Status), Initiate Term, New Session Processing, Accounts. The Overview, the student's page (Payments, Claim), Student Records (Student on Claim), School Reports (Students Fin Record), the dashboard, the menu, Reports and the old names in Search Screens |
| 2. Uploads | Payment Upload, Claim Upload, Reimbursement Upload: read whole before anything is saved, each fault with its row, the same file never twice |
| 3. Paper, Excel, privileges | Every list on paper and in Excel. `school.payments`, `school.claims`, `school.terms`: the School Officer enters, the Approving Officer approves, the Auditor looks |
| 4. On Claim | Set when a claim is approved, taken away when it is reversed |
| 5. For WP11 | `src/modules/school/bring-in.js`: `term`, `charges` (each with what was paid of it, and the defaulter) and `claim` (with what was used of it) as they stand, posting nothing; `toOpen()` lists what the opening balances must hold for `school:check` to agree |
| 6. Demo and guide | `npm run demo:school-money`; the School chapter rewritten for the new pages, with pictures |

**Rules by hand** are in `tests/db/school-money.test.js` (20 tests, one after the other, through the routes) and `tests/unit/school-money.test.js`:

| Asked for | There |
|---|---|
| A term for two levels; the amount changed between two terms | 500 and 1,000, then 600 and 1,200 |
| Short, over, late and unknown payments; kobo | One file with each; 7,600.25 received |
| A claim paid over three terms to exactly nil | 400,000.00 less 150,000.50, 150,000.50 and 99,999.00 |
| One that runs out in the middle of a fee | 200,000 less 120,000, then 80,000 of a fee of 120,000 |
| A leaver; a new session with the last class leaving | 80,000 stays with the one who left; Primary 6 and SS 3 leave as Graduated |
| Approved twice at once, and by two people at once | Posted once |
| A closed month; accounts not set | Refused, with the reason |
| Each reversed | All of it, last to first: every account back at 0.00, every student back in the class and status before |
| Trial balance, balance sheet, `ledger:check`, `school:check` | After every step |
| Every route without its privilege | `tests/db/guards.test.js`; whoever entered it is refused each time |

## Left out: rules nobody has given

1. **What becomes of money held.** It is posted to Money Held and listed. Applying it to a later charge, or giving it back, is not in the table of postings, so no page does it.
2. **A leaver's balance.** It stays, and the pages show it. A person can: leave it; pay a school fee still owed for the student by Reimbursement Upload; take the student back, who is on claim again.
   There is no refund and no writing back to the scheme.
3. **A claim used up.** The student stays On Claim and is not charged; the page says "Used Up". The old system had a step that returned such students to Active (`sr_MigrateclaimToRegular`). Whether to
   keep it is the owner's to say.
4. **A student enrolled after the term began** is charged from the next term.
5. **The bank running short** stops nothing: a fee is posted even if the bank account goes into credit.

## Fund Type asks for more than a school fund has

To open the books of a fund, Fund Type wants a main account of the members' contributions or loans, a trustee account, and income, interest, surplus and bank accounts. A school fund has no members' money. The demo
gives it an empty main account, "School Fund, No Members' Accounts", only to pass. **Smallest change:** let a fund have neither a contribution nor a loan main account, in the one check of Fund Type. It belongs to the
ledger, so it was not made here. Which fund the school really uses is for the Navy to choose on the screen.

## Working choices

| | Choice |
|---|---|
| Accounts in use | Once something stands posted, the fund, Premiums Due and Claim Balances stay. The other four may change, for later postings |
| Who may approve | Not whoever entered, sent or settled any part of it, nor the parent of a student in it |
| A term | Charges the amount of the month its date falls in, at the student's level. Students on claim are not charged, and move up a class at a new session |
| Before the next term | Every upload is posted or set aside, every charge is paid or recorded as a defaulter, no claim or fee waits, and the fees of the new term are entered |
| Reversing a term | Only while nothing was done in it. The classes and status before are put back |
| One file a school and term | One is open at a time. More may follow once it is posted; a past term with something owed can still be paid |
| Reversing an upload | Only when no later payment touched the same charges |
| Record as Defaulters | Takes effect at once, by one person with a reason: no money moves |
| Correct | Changes the amount of a row, or its number, only with a reason, for a file typed wrongly |
| Claim sum | The amount in force in the month it is entered, by the level of the school. Every claim of a file is approved on its own |
| Fees from claims | Once a student and term. One who left is not offered by school |
| Bank account of the fund's trustee, income of the scheme's own | Not touched: only the six chosen accounts are posted to |
| Limit | 9,999 students on claim, ever, under one main account |

A journal typed by hand against one of the school's accounts is still possible in Document Processing, and `school:check` names it. Refusing it there belongs to the ledger.

## What the migrations do to an existing database

They add eleven tables and change no record. `documents.kind` and `school_student_events.kind` gain values (`school`; `promoted`, `claim`). `school_desk` gets its one row, the lock of the school's money. DOWN takes all of it away, and
fails while a school document or such an event exists, so nothing posted is lost by it. `migrate:up`, `down` and `up` again were run. The three new privileges reach the demo's roles by the seed; a live database gives them to its own roles in Manage Roles.

**Changed in shared places:** the document kind and its number prefix in the ledger; the kind's name in Documents, where a School document says it is reversed from the School; the dashboard's waiting list; `accounts-common.js`,
`nav.js`, `core/reports.js` and `old-names.js`, own lines only. **Merged with Close the Year:** both add a kind of document, and each adds it to the kinds already there, so either may run first. **Tests rewritten:** the lists named under Checks; `school-walkthrough.js` opens the School tab by name, since Initiate Term is now the first tab, and also reads the Accounts tab.

## Checks run

On this machine (4 cores, MySQL 8.0.46), on the final code, after the merge of `main` (`eeec2a0`, with Close the Year):

    npm test                 pass 125, fail 0
    npm run test:db          tests 329, pass 326, fail 0, skipped 3   (backup tests that need a MariaDB client, not on this machine)
    npm run check            1268 files, no problems
    npm run guide:check      12 chapters, 54 sections, 151 tasks, 89 pictures, none to take again
    school:check             no differences    (the demo's books: 17 schools, 5 claims)
    ledger:check             57 entries, 157 lines, 123 balances: no differences
    migrations               the five of this package down and up again

The walk-throughs, three side by side, each on its own database and port, seconds with the start:

    school-money   59 passed, 0 failed    46 s     (new)
    school         59 passed, 0 failed    32 s
    access        222 passed, 0 failed    87 s
    demo           56 passed, 0 failed    54 s
    installable    PASSED                 33 s
    investments    65 passed, 0 failed    38 s
    ledger        143 passed, 0 failed    56 s
    members        86 passed, 0 failed    48 s
    names         231 passed, 0 failed   159 s
    payroll        85 passed, 1 failed    51 s     (see below)
    profile       179 passed, 0 failed    56 s
    security      259 passed, 0 failed   171 s
    statements     93 passed, 0 failed    30 s
    static-tables 863 passed, 0 failed    68 s
    system-admin  326 passed, 0 failed    79 s

**Payroll failed once here, and passes most times.** After the merge one lane waited for "approved and posted" and it never came. Run three more times side by side: two passed whole (88 checks), one failed at the same step in another lane.
It is the fault `docs/reports/WP10Y.md` found and traced: two lanes of that walk-through post contributions of one fund at the same time, and the server rightly refuses the page that is out of date. I did not record the
server's answer myself. Neither payroll nor its walk-through is this package's to change, so both were left alone.

**Speed**, `npm run test:speed:school-money`, 5,000 students beside 30,000 members: a term charged and posted in 0.2 s, a new session in 0.4 s, every page under 0.05 s, the whole schedule 4.8 s on paper and 0.4 s in Excel.

**Failures met and traced.** `access`, `system-admin`, `statements` and `demo` failed only where they list the privileges, screens, reports and pages with a dialog: the School's new ones are now named there exactly. In `demo` the three
School pages are listed as opening no dialog on a fresh database (no term, no claim, and School Administration now opens on a form); the two school walk-throughs open those dialogs. `school-money` failed once
because two of its lanes were offered the same next voucher number and the program refused the second: one lane now types its own.

## Not verified

- Anything against real records: how schools fill their files, what they send, the real balances of claims.
- The six accounts and the fund with the Navy. The demo's are made up.
- The paper was read on screen, never printed. Excel files were read back by tests, not opened in Excel.
- Phones: 390 px in Chromium only.
- Forbidden names in commits: `FORBIDDEN_WORDS` is not set on this machine, so that part of `npm run check` checked nothing.
- The speed on the live server and its disk.
