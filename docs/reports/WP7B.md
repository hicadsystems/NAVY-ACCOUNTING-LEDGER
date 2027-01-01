# WP7B: loan money above what was owed, refunded

Branch `loan-refund`, with `main` of 01/01/2027 (`950dc6f`) merged in. No pull request. Migration `20270101_270000`.

**Result:** built and tested against the brief. Nothing was tried on real records.

## What was done against the brief

| Brief | Done |
|---|---|
| Where | Loan Refund, beside Loan Repayment. **In Credit** lists the members: number, name, sum, since when, what already waits. Searched, on paper and in Excel. A refund starts from the row |
| How much | All or a part, never above what is in credit less what waits. Asked when it is entered, and again under the member's lock when it is approved |
| Not with a loan | Refused while the member owes in that fund, or has a loan entered, approved, or waiting for its payment. The page names the loan |
| Posting | On approval alone, a payment in the open month: debit the member's loan account, credit the fund's bank. Source key `loan-refund:<id>` |
| Two people | Whoever entered cannot approve, and nobody approves their own |
| Before approval | The lines, the bank balance after, and the member's account after: nil, or what is left in credit |
| Reject, reverse | With a reason. A reversal takes a second person, from this page and not from Documents. Refused while the member owes on a loan paid out since. A refund of a closed month is reversed in the open one, as other loan documents are; with no month open it is refused |
| What put the money there | A payroll month or a repayment is not reversed while a refund of it stands. The message names the refund and its document |
| Elsewhere | The member's statement; the Loans tab of their record; the audit trail; the dashboard of whoever approves; the payment voucher |
| Permissions | `loans.payments` view, add, approve. None new |
| `loans:check` | Counts refunds. Names one whose document or whose receipts do not agree with it |
| Joining, year end | Both go on with a refund standing and one waiting |
| Guide | A section with four tasks and three pictures; 56 older pictures taken again, because the menu has a new line |

## Can a claim be paid while a refund waits

**Yes.** `loans.api.js` is unchanged, and `inCredit` is what is in credit after the refunds that are posted. A refund that waits has taken nothing, so it is still in that sum.

It is safe because the two never take the same money. `settle` takes only what a loan owes and never touches money in credit. Approving a refund holds the same row of the member as a claim does, and looks again: if a loan took the money, or less is there, it is refused.

If a claim pays a member their `inCredit`, or counts on it, **WP8 must know that a waiting refund may pay the same sum**. `loans.api.js` has nothing that pays money in credit out, so a claim cannot do so today.

## Figures by hand

In `tests/db/loans-refunds.test.js`, `loans-payroll.test.js` and `tests/unit/loans-rule.test.js`. After each case `ledger:check` and the loans check agree.

| Case | Figures |
|---|---|
| The whole | 1,100.00 owed, 1,350.55 deducted: 250.55 in credit, refunded, 0.00 left. Bank 999,000.00, then 998,749.45 |
| A part | 100.05 of 250.55: 150.50 left. With 100.00 waiting, 50.51 is refused and 50.50 taken |
| Two at once | Three entered together for 200.00 each: one is taken. Two people approve it together: posted once |
| A loan on its way | Entered, approved, waiting for payment, owed: refused each time. Paid out, a loan of 220.00 leaves 30.55 in credit, and the 50.00 that waited is refused |
| A later loan | After a refund it owes all of its 1,100.00. The refund is reversed only once that is repaid |
| A reversal | 250.55 in credit again, the cheque number free, refunded once more |
| A month under a refund | 666.67 refunded: the month is refused when its reversal is asked for, and when it is approved |
| Oldest first | Money of two months, the older refunded: the younger month may still be reversed |
| Month closed in between | The person is shown the new month, then it posts on its first day with the cheque's date in the narration |

## Working choices

| | Choice |
|---|---|
| Paid by | Cheque of 6 digits, as loan payments are. One cheque number for payments and refunds of a bank account |
| One refund, one member | No batches and no upload |
| Which money goes back | The oldest in credit first. Needed to say which month a refund stands on |
| An earlier receipt | Also not reversed if, without it, the member would still have owed when the refund was paid |
| "Since" | The date of the oldest money still in credit. For payroll that is the last day of its month |
| The bank is short | Refused, as for loan payments |
| Joined records | Refunds go to the record that stays |

## What the migration does to an existing database

It adds two empty tables, `loan_refunds` and `loan_refund_parts`. No table or record that is there is changed, and nobody is refunded by it. Money already in credit appears on the page at once. The way back drops both; documents posted stay, and the loans check then names each difference.

## Changed outside loans

- **Payroll:** asking to reverse a month now looks for refunds too, so the first person is told and not only the second.
- **Documents:** the refusal and the note on a document name Loan Refund.
- **Tests of others that counted on the old state:** the key list in `settle.test.js`, the address list in `loans.test.js`, and two migration tests (`loans-migration`, `old-books-blank`) that took their own migration for the newest. Each still checks all it did.
- **`demo:loans`** has three more members, each deducted above what they owed.

## Checks run

4 cores, MySQL 8, 01/01/2027. Each file and each walkthrough on a database and a port of its own, side by side.

    npm test                 144 pass, 0 fail
    tests/db, 44 files       418 tests: 415 pass, 0 fail, 3 skipped (they need a MariaDB client)
    npm run check            no problems
    npm run guide:check      13 chapters, 61 sections, 172 tasks, 105 pictures, none to take again
    loans:check              13 loan account(s), 0 refund(s): no differences    (the demo's books: its refund waits)
    ledger:check             64 entries, 189 lines, 143 balances: no differences
    test:speed:loans         5,000 loans: every page under a second. The refund page is not among those it measures

The first four ran after `main` was merged in. That merge changed no code of the app, so the rest, which ran before it, were not repeated. In the first whole run of `tests/db` one test failed, `old-books-blank`, which took its own migration for the newest. It was put right, and the whole run was made again.

    loans          97 passed, 0 failed    57 s    (new lane: refund)
    names         301 passed, 0 failed   194 s
    payroll        89 passed, 0 failed    50 s
    ledger        142 passed, 0 failed    59 s
    members        86 passed, 0 failed    53 s
    investments    65 passed, 0 failed    49 s
    statements    101 passed, 0 failed    28 s
    school         59 passed, 0 failed    40 s
    school-money   67 passed, 0 failed    63 s
    security      259 passed, 0 failed   199 s
    profile       179 passed, 0 failed    62 s
    access        222 passed, 0 failed   108 s
    system-admin  326 passed, 0 failed    98 s
    static-tables 863 passed, 0 failed    86 s
    demo           56 passed, 0 failed    41 s
    installable    PASSED                 32 s

## Not verified, and left as found

- Anything against real records or the real payroll; the rehearsal with copies of the payroll program.
- Paper was read by tests, never printed. Chromium only.
- `FORBIDDEN_WORDS` is not set here, so `npm run check` checked no names in commits. Of the speed tests only the loans one was run.
- **After two records are joined, a loan document posted on the record that went cannot be reversed**: its account is closed. That was so for payments and repayments, and is so for refunds.
- **Loans of two types (WP7, not changed):** money whose pay code names a type, and which repaid an older loan of another type, moves to a loan of the named type paid out later. The older loan then owes again. The member's total stays right. Worth a decision.
- No rule was given for a charge on a refund, a time limit, or money in credit of a member who left or died. None was invented: such a member is refunded like any other.
