# WP12: the parallel run

Branch `parallel-run`, from `main` at `e64f712`. Run by the second administrator; checked again and merged by the overall administrator.
Migration block `26`: none is needed, and none is written. **This is a plan only. Nothing in it is run until the owner has said yes to it**,
because it works on real records, on the live server, with the accounts office's own people.

No session builds anything for WP12. If the run shows that something is missing in the ledger, it goes back to the package it belongs to.

## 1. What has changed since the package was named

`docs/PLAN.md` section 7 says: both systems side by side for one full month at least. But the old system has been out of use since May 2025
(owner, 28/12/2026), it stopped in 2024 because of its faults (owner, 31/12/2026), and its books end in July 2024, with about two and a half
years missing and no contribution, claim, investment or income ever posted (`docs/legacy/old-books.md`). The old program cannot be run
beside the new one for a month: it has nothing of today to compare.

So this plan runs the new ledger beside **what the accounts office keeps today: a cash book** (owner, 01/01/2027), and checks both against
the three things that do not depend on either side:

1. **The banks:** each bank account's statement for the month.
2. **The payroll:** what payroll deducted, code by code, class by class, as payroll itself prints it.
3. **The paper:** every voucher, loan form, claim form, certificate and school schedule of the month.

Where the ledger works something out (a loan's interest, a NAVIP payout, a discharge), it is checked against the old system's rule worked by
hand, as written in `docs/legacy/` and `docs/PLAN.md` section 10. The owner agreed to all of this, and to the four other decisions of section 11,
on 01/01/2027 (`docs/PLAN.md` section 10).

**A cash book holds receipts and payments, and only those.** There is no trial balance, balance sheet or loan ledger behind it (owner,
01/01/2027). So the opening figures are built (section 2, line 5), and the month end is checked account by account from what does exist
(section 5, D). Section 5, E says how a line of the cash book is given its fund, and section 5, F what a journal is checked against, since
journals never pass through a cash book.

## 2. What must be true before the first day

Nothing starts until every line below is true and the overall administrator has said so in `docs/reports/WP12.md`.

| | Before day one | Whose |
|---|---|---|
| 1 | Q1 answered: the books begin the day after January 2027's money is credited (owner, 01/01/2027). Still to come: that day, and the opening figures built from payroll's history, the certificates and the office's list of what else is owed | owner, accounts office |
| 2 | Every fund in the run has its bank balance entered by the accounts office itself, on Open Balance or as a journal (debit the bank, credit the fund's own balance), and approved by a second person (Q26, owner, 01/01/2027). These are the office's own figures, entered as given; the run checks the banks from there on (section 5, B) | accounts office |
| 3 | Q27 answered. **True since 01/01/2027** (`docs/PLAN.md` section 10): Navy, D and Army stay Not Given for the schools to fill in | owner |
| 4 | WP11 loaded on the live server: the chart, loan set-up, school, members, loans, investments and the opening balances, each step approved by a second person. The load's Excel list has no refused row that nobody has dealt with | overall administrator, accounts office |
| 5 | The opening balances of each fund, to the kobo, each equal to its own source: members' contributions and loans to payroll's history as WP11 brings it in; investments to the certificates; anything else owed to or by a fund to the office's signed list; each bank to the figure the office entered (line 2). Each fund's own balance (capital and surplus) is what is left. The head of accounts checks the ledger's opening Trial Balance against these and signs it (owner, 01/01/2027) | accounts office |
| 6 | `ledger:check`, `loans:check`, `school:check`, `investments:check` and `claims:check` end with no difference | the owner's team |
| 7 | WP8 (claims and NAVIP) is on `main` and on the server, so a claim of the month is paid in both. **On `main` since 01/01/2027**; on the server with the rest | overall administrator, the owner's team |
| 8 | Q3 is seen: a month published by Payslip Sync has reached the online server | owner |
| 9 | The payroll month of the run was worked out by the old payroll, not by NAVY-PAYROLL (Q19) | owner |
| 10 | The grants of `docs/runbooks/payroll-login.md` are in place, and the ledger reads the published months | the owner's team |
| 11 | Every person of the accounts office who enters, approves or looks has an account, a role, two-step sign-in, and has practised on a practice ledger (`docs/runbooks/old-records.md`, Practise first) | owner |
| 12 | A backup of the ledger is taken once the opening balances are approved, encrypted, and a restore of it has been tried (`docs/runbooks/keys-mail-and-backups.md`) | the owner's team |
| 13 | The guide's chapters for the pages of the month are current (`npm run guide:check`) | second administrator |

## 3. The month

The first whole calendar month that begins after the opening balances are approved, and whose payroll of all six classes was worked out by the
old payroll and published. Not December: December closes with its year, and Close the Year is checked apart (section 10). Agreed by the owner
(decision 2). The books begin after January 2027's money is credited, so **the earliest is February 2027**, if the opening balances are approved
before it begins; otherwise the next whole month.

NAVIP and the Dependant Fund are collected once a year, usually in June. If that month is not in the run, the first collection month after it is
checked in the same way, for the payroll part alone (section 5, C), even after the run is signed off.

## 4. Who does what, and in which order

The ledger's roles stay as they are: the Accountant, Loans Officer or School Officer enters, the Approving Officer approves, the Auditor only
looks (`docs/PLAN.md` section 10, 28/12/2026). The administrators enter nothing and see no real record.

**Day one**

1. The backup of line 12 exists.
2. The accounts office prints, from the ledger, the opening Trial Balance of each fund, and the head of accounts signs it beside the workings of
   section 2, line 5.

**Each working day**

1. Every receipt and payment of the day is written in the cash book first, as the accounts office does now. The cash book stays the books of record
   until the run is signed off. A journal is written on a journal voucher (section 5, F).
2. The same voucher is entered in the ledger the same day, by the person whose role it is, and approved by a second person. A loan goes through
   Loans, a claim through Claims, a school payment through School, an investment through Investments: never as a journal that does their work.
3. The voucher number (and the cash book's page and line) is written in the ledger document's reference, so each side finds the other.
4. A cash book line whose fund is not plain is given its fund before it is entered in the ledger (section 5, E).

**Each Friday**, and on the last working day of the month

The Auditor sets the two side by side (section 5, A, B and F) and writes every difference in the log (section 6). The owner's team runs the
five checks of line 6 on the server and sends the results to the accounts office: counts and the exit code only.

**When payroll publishes the month**

1. The Accountant takes in the month for each class on Payroll Months, and matches what is new on Pay Codes, with a second person.
2. Before it is approved, it is set beside payroll's own printout (section 5, C).
3. Approved by a second person. Only then are loan repayments and contributions in members' accounts.

**At the end of the month**

1. The bank statements of the month are in.
2. Section 5 is done whole, and every difference in the log has a cause.
3. **The month is closed only then**, on Month End Processing, by one person and approved by another. A closed month cannot be opened again, so
   anything found after the close is put right in the next month (section 6).
4. The Trial Balance, Balance Sheet Report and Surplus & Deficit Report are printed and signed with the workings of section 5, D.

## 5. What is compared, to the kobo

Each line is the new side and the other side. "Equal" means equal to the kobo; there is no tolerance. Nothing here needs new code: every new-side
report prints and exports to Excel already.

**A. Each entry (weekly and at month end)**

| What | New side | Other side |
|---|---|---|
| Receipts and payments | Document Enquiry, Excel, by fund and date: count and total of each kind | The cash book, line by line, each line given its fund (E) |
| Journals | Document Enquiry, journals only | The signed journal vouchers and the paper behind them (F) |
| One account's movements | Audit Trail (Account History) between two months | For a bank account, the cash book's column for that bank. For any other, the month's vouchers of that account added up by hand |
| Loans granted | Loan Register and Batch List: principal, interest, monthly repayment, months | The signed loan forms. Interest is charged once on the whole amount (LN2), half-up to the kobo (LN4) |
| Claims paid | Claim Report By Date, and each claim's printout | The claim form, and the amount worked by hand: NAVIP as the schedule's sum plus 12% half-up, once; the Dependant Fund by the amount per dependant; a discharge as the member's contributions less what is owed on loans, open loans settled through Loans (`docs/PLAN.md` section 10; `docs/legacy/claims-navip.md`) |
| Where a claim is charged | The document's lines | The member's own contribution account to nil, and the rest to Claims Paid to Members (section 10, 01/01/2027) |
| Investments | Investment Register and Stock List | The certificates and the bank's advice |
| School | Print Payment Schedule, Print Discrepancy Report, Claim Payment Proposal | The school's schedule, its payment advice and the claim forms |

**B. The banks (weekly and at month end)**

| New side | Other side |
|---|---|
| Audit Trail of each bank account: the balance on each day the statement has a balance | The bank statement |

A deposit or cheque that is in one and not yet the other is written in the log as timing, with its date on each side, and must be gone from the
log by the next statement.

**C. The payroll month (when it is published)**

| New side | Other side |
|---|---|
| Payroll Posting Summary: each class, each fund, each code, Navy and IPPIS apart | Payroll's own deduction schedule for each code, printed from payroll by the payroll office, not by the ledger |
| Contribution Generated and Discrepancy: short, over, missing, collected twice | The same schedule, member by member, for every line the Discrepancy report names |
| Loan Repayment: due and received for the month | The schedules of the loan codes (PL306, PL318, PL322; PL311, PL312, PL319) |
| The total of IPPIS codes | The IPPIS schedule, where there is one |

The codes for the ledger are the owner's (30/12/2026): PR308 and PR317 NAVIP; PR305 and PR315 Dependant Fund; the six PL codes above. A line
payroll has and the ledger holds out is not a difference if the Payroll Months page names it with its reason; it is written in the log all the same.

**D. The month end**

There is no office trial balance to set beside the ledger's. Each account on the ledger's Trial Balance of each fund is checked from what does
exist, and a working sheet shows each:

| Accounts | Checked against |
|---|---|
| Each bank account | The cash book's closing balance for that bank, and the bank statement's, with the timing items of the log between them. A bank shared by funds is checked over all of them together (E) |
| Members' contributions, NAVIP and the Dependant Fund | The opening balance, plus payroll's schedules of the month for those codes, less the claims paid (A) |
| Members' loans | The opening balance, plus the loans granted (their forms) and the refunds paid (their approved refund papers), less payroll's schedules of the loan codes and the loans settled by claims; Loan Position, Receivable List and `loans:check`. A member whom the Navy's payroll still deducts PL311 from, with no car loan held, stands in credit by what came: counted and added up by itself, and no refund of it is entered until the office has said what it is (`docs/PLAN.md` section 10) |
| Investments | The certificates and the bank's advice of what was placed, earned and matured |
| School accounts | The school's schedules and payment advice; `school:check` |
| Every other account | The opening balance, plus the month's vouchers and journal vouchers of that account, added up by hand |
| Each fund's own balance (capital and surplus) | What is left once all the above are equal; the Trial Balance must still balance, and `ledger:check` end with no difference |
| The five checks of section 2, line 6 | No difference |

The Balance Sheet Report and Surplus & Deficit Report are then checked to add up from that Trial Balance, line by line.

**E. Giving a cash book line its fund**

The ledger keeps each fund's books apart; the cash book may not. Before a line is compared, and before it is entered in the ledger, it is given
its fund, in this order:

1. **By its bank account**, when the account is one fund's alone, as the accounts office set it up (section 2, line 2).
2. **By its paper**, when the bank is shared: a loan form names its loan type, a claim form its claim type, a school schedule the school scheme,
   a certificate its investment, a payroll schedule its pay code (the owner's list of 30/12/2026). The fund of each is the one set up in the
   ledger for it.
3. **By the accounts office in writing**, when neither says: the person who wrote the line names the fund on the voucher and signs it. Nothing
   is entered in the ledger until then. It is never guessed.

The fund goes in a column of the cash book, or in the log against its page and line, so the Auditor sees it. The cash book's total for each
bank is also compared with the total of that bank account over all funds, which needs no fund at all.

**F. Journals**

Journals never pass through a cash book, so each one needs a journal voucher: written, numbered, signed by who made it, with the reason and the
paper behind it. It is written before the journal is entered in the ledger, and its number goes in the ledger's reference. The Auditor checks each
journal of the week in Document Enquiry against it, line by line, and against the paper:

| A journal for | Its paper |
|---|---|
| A fund's bank balance entered after the first day (section 2, line 2) | The office's signed figure for that bank and fund |
| Moving money between two bank accounts | Both bank statements |
| Bank charges and interest | The bank statement |
| Investment interest, maturity or dividend not paid through a bank yet | The certificate, the bank's advice or the company's notice |
| A mistake put right | The first document and the log's row that found it |
| Anything else | What the journal voucher names; with none, it is not entered |

What the ledger posts by itself (payroll months, loans, claims, school terms) is not a journal and is checked in A and C.

## 6. A difference, and how it is traced

Every difference goes in one log, an Excel file the accounts office keeps **outside this repository**, since it holds people and amounts. One row each:
the date found, fund, account, amount on each side, where it was found (A to D), its cause, how it was put right, who checked it and when.

A difference is traced from the top down: the account on the Trial Balance, then its Audit Trail between the two months, then the document, then its
lines, then what it came from (the voucher, payroll's line, the form). It is one of five causes:

| Cause | What is done |
|---|---|
| Entered wrongly in the ledger | Reversed and entered again, by the page it came from. Never deleted |
| Entered wrongly in the cash book, or given the wrong fund | Put right there, or on the voucher; the ledger is not changed |
| Timing | Kept in the log with both dates until it clears |
| A rule of the ledger that differs from what the accounts office does | Written in `docs/reports/WP12.md` without the person's name or amount, and taken to the owner. The ledger is not changed until the owner has said which rule stands (`docs/PLAN.md` section 8) |
| A fault of the ledger | Written in `docs/reports/WP12.md` with the page and steps, no person's data. The package's administrator puts it right on a branch, the overall administrator merges and deploys it, and what it posted is reversed and entered again |

In `docs/reports/WP12.md` only counts and kinds are written: how many differences of each cause, in which report, and the faults. No name,
service number or amount of a person.

## 7. How it ends

The run passes when, for the whole month:

1. Every comparison of section 5 is equal, or each difference in the log has a cause that is not a fault of the ledger and is cleared or explained.
2. The four checks end with no difference after the month is closed.
3. The month was closed on Month End Processing by two people.
4. No fault of the ledger touched money, or one did and the run went on for another whole month after it was put right (decision 3).

Then the head of the accounts office and the Auditor sign the month-end comparison, and the owner says whether the ledger becomes the books of
record from the next month. Until the owner says it, the accounts office keeps its cash book as well (decision 4).

If it does not pass, the run goes on for the next month, in the same way, with the log carried over.

## 8. If the run is stopped

The ledger holds real entries, and none is ever deleted. To go back to the opening day, the backup of section 2, line 12 is restored, and the WP11
load and the days since are run again. Who may decide that: the owner alone.

## 9. What the administrators do

- The second administrator keeps this plan and `docs/reports/WP12.md`, reads every entry there, and takes to the owner what only the owner decides.
- The overall administrator says in the report when each line of section 2 that is theirs is true, merges a fix, and has it deployed.
- The owner's team runs the live server: its backups, its restores and the five checks.
- Neither enters anything, sees a real record, or connects to payroll or the live server's database.

## 10. What this run does not cover

- Close the Year: checked apart at the first December, in the same way as section 5, D.
- The yearly NAVIP and Dependant Fund collection, unless the month is the collection month (section 3).
- A month worked out by NAVY-PAYROLL: none is posted until Q19 is closed.

## 11. The owner's decisions

All five in `docs/reports/WP12.md`, under *For the owner*, agreed as recommended on 01/01/2027 (`docs/PLAN.md` section 10).
