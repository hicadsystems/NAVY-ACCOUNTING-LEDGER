# WP7B: giving back loan money above what is owed

Branch `loan-refund`, from `main`. Migration block `27` (`20270101_27NNNN_`). Report `docs/reports/WP7B.md`.

A member can be deducted more than their loans come to. The sum stands in credit on the member's loan account, and their next loan takes it up
(WP7). The owner decided on 01/01/2027: where no other loan takes it, **it is refunded, and a second person approves**. The old system had nothing
for this, so the page is ours; keep it small.

## What it does

- **Where:** Loans, beside Loan Repayment, in the words and manner of the pages there. It lists the members of the fund with money in credit: number,
  name, the sum, since when. It can be searched and printed, and a refund is started from a row.
- **How much:** all that is in credit, or a part. Never more than stands in credit less what already waits to be refunded, looked at again under the
  lock when it is approved.
- **Not** while the member owes on a loan in that fund, or has one that is entered or approved and not yet paid out: that loan takes the money up.
  The page says which.
- **Posting,** on approval alone, in the fund's open month: debit the member's loan account, credit the fund's bank account. Through `documents`, as the
  other loan payments do. Who entered it cannot approve it, and nobody approves one of their own.
- **Before approval** the person sees the lines, the bank balance after, and the member's account after: nil, or what is left.
- **Reject** with a reason. **Reverse** through a second person: the money is in credit again. It is refused, with the reason, when a closed month or a
  later loan makes it impossible, as for the other loan documents; it is reversed from here and not from Documents.
- A payroll month or a repayment that put the money there cannot be reversed while a refund of it stands; say what to reverse first.
- It is on the member's loan statement, on the member's record where loans are, in the audit trail, and it has the payment voucher the other loan
  payments have.
- Permissions: those of loan payments, to enter and to approve. No new ones unless the module cannot do without.
- `npm run loans:check` counts refunds, and finds one that does not agree with its document.
- Joining two members, and the close of the year, go on working with a refund standing and with one waiting.

What `loans.api.js` gives to others keeps its shape: claims (WP8) are being built on it by another administrator at the same time. `inCredit` is
what is in credit after refunds. Say in the report whether a claim can be paid while a refund waits, and why that is safe.

## Tests

By hand on made-up members, in `tests/db` and in the loans walkthrough: a whole refund, a part, two at once for the same money, one while a loan is
entered, approved and owing, the same person entering and approving, a reversal, a later loan after a refund, a month reversed under a refund, the
month closed between entering and approving. Kobo to kobo. The guide has the task, with its pictures.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. The report: done, checks with output, working choices, what the
migration does to an existing database, not verified. A money rule that is unknown is named and left out, not invented. Commit and push after each step.
One message to the administrator when done or truly blocked, then stop.
