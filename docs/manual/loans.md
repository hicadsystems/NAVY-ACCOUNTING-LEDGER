---
title: Loan Processing
summary: Enter and approve loan applications, pay them, follow what comes back from payroll and at the counter, refund what was deducted above it, and print the loan reports.
order: 50
module: loans
---

A loan goes through the same steps every time. One person enters the **application**. Another approves it. The approved loans are then **paid** together by one cheque, which a second person approves as well. From the next month payroll deducts an instalment, until nothing is owed.

Approving an application moves no money. The member is charged when the **payment** is approved: the whole amount and its interest are posted to their loan account at that moment.

The interest is charged once, on the whole amount. A loan of 100,000.00 at 12% is repaid with 112,000.00, whatever the number of months. A loan takes the rate in force on its **Effective Date**, and keeps it for life.

What a member owes is always the balance of their loan account in the ledger. The register works out the rest from it.

Nobody can approve what they entered, or a loan of their own.

## Loan Register {#loans-register screen=loans.register}

The page shows the applications and the loans of the fund in the top bar. Choose **All Funds** under **Fund** to see them together, if you may work in every fund.

![The Loan Register](shot:loans-register-page)

The figures at the top are what waits for approval, what is approved and not paid, and what is still owed. A line above them says whether the register agrees with the ledger's loan accounts. If it says in red **The register does not agree with the ledger**, it names the member and both amounts. Tell the administrator.

| Tab | What it lists |
|---|---|
| **Approve Loan** | Applications a second person must decide, and those approved and not paid yet |
| **Loan Register Progressing** | Loans that were paid and are still owed |
| **Repaid** | Loans with nothing left to pay |
| **Rejected or Reversed** | Applications that were refused, and loans whose payment was reversed |
| **Loan Enquiry** | All of them |

### Enter an application {#loans-enter-application needs="loans.register add"}

1. Open [Loan Register](#loans) and press **Loan Application**, at the top right.
2. Fill in the form from the member's paper.
3. Press **Check the Application**. The interest, the instalment and each test appear under the form.
4. Read the tests, then press **Send for Approval**.

![An application that was checked](shot:loans-application-form)

| Field | What to enter | Needed |
|---|---|---|
| **Service Number** | Type the number or the name, and choose the member | Yes |
| **Loan Type** | Only types with an approved rate can be chosen | Yes |
| **Tenure (Months)** | The months of the loan type are filled in | Yes |
| **Amount** | What the member asks for, without the interest | Yes |
| **Effective Date** | The rate in force on this date applies | Yes |
| **Batch No** | The batch it will be paid with | No |
| **Remarks** | What helps to find it again | No |

The system tests every application:

| Test | It passes when |
|---|---|
| **The member is in service** | Payroll has the member as serving |
| **Months are the loan type's months** | The months are those of the loan type |
| **Amount is within the limit for the rank** | The amount is not above the limit on [Loan Type](#loans/types) for the member's rank |
| **Not already in the same batch** | The member has no other loan in that batch |
| **Loans still owed** | This only tells you what the member owes on other loans. It stops nothing |

An application that does not pass can still be sent. The button then says **Send as Not Passed**, and whoever approves it must write down why.

### Approve or reject an application {#loans-approve-application needs="loans.register approve"}

1. Open [Loan Register](#loans). Under **Approve Loan**, press the loan.
2. Read what it comes to, and the tests. They are worked out again each time the page opens.
3. Press **Approve Loan** and confirm who you are.
4. If it does not pass a test, write down why it is approved all the same, and press **Go On**. Your reason stays on the loan and on its paper.

![An application waiting for approval](shot:loans-waiting-page)

To refuse it, press **Reject** and give the reason. A loan that was approved can still be rejected until it is paid.

### Load many applications from Excel {#loans-upload-applications needs="loans.register add"}

1. Open [Loan Register](#loans) and press **Loan Application Upload**.
2. Press **Download Template**, and write one application on each row.
3. Choose the file. Every mistake is named with its row, and nothing is saved while there is one.
4. Read the list, and press the button that says how many applications are saved.

A person who is not in the register is named as a mistake. The upload adds no members: read them on [Refresh From Payroll](#members/refresh) first.

## One Loan {#loans-one screen=loans.register}

Press a loan to open it. A member's loans are also on the **Loans** tab of their [record](#members-read-record).

![A loan that is being repaid](shot:loans-record-page)

| Tab | What it shows |
|---|---|
| **Loan Application** | What was asked, what it comes to, what is still owed, and the tests as they stood |
| **Loan Schedule** | The plan: every month, what is deducted and what is left. The last month takes the odd kobo |
| **Loan Repayment** | The money received, each with its document, and month by month what was due and what came |
| **History** | Who did what and when, and every posting |

What was missed or came short in a month is not added to the next one. The months missed are due again after the last one.

### Stop a loan, or start it again {#loans-stop-start needs="loans.register add"}

Nothing is due while a loan is stopped. The balance stays owed.

1. Open the loan and press **Stop or Retire**. For a loan that is stopped, the button says **Reactivate or Retire**.
2. Under **What Happens**, choose **Stop**, **Reactivate** or **Retired**, and the month it starts from.
3. Give the reason and press **Send for Approval**.

{needs="loans.register approve"} The second person opens the loan and presses the button that begins with **Approve**, or **Reject**.

Stopping a loan here does not stop the deduction in payroll. Tell payroll as well. What payroll deducts all the same is still posted.

## Batch Approval {#loans-payments screen=loans.payments}

Approved loans are paid here. One payment is one cheque, for one loan or for a whole batch.

![Approved loans and their payments](shot:loans-payments-page)

### Pay approved loans {#loans-pay needs="loans.payments add"}

1. Open [Batch Approval](#loans/payments) and press **Batch Approval**, at the top right.
2. Tick the loans, or press the batch to tick all of its loans.
3. Enter the **Batch No** when more than one loan is paid, then the **Cheque No** of 6 digits and the **Cheque Date**.
4. Choose the **Bank**, and press **Send for Approval**.

![Paying a batch of loans](shot:loans-payment-form)

The payment opens. Press **File for CPO** for the Excel file that goes with the payment, and **Batch List** for the paper to sign.

### Approve a payment {#loans-approve-payment needs="loans.payments approve"}

1. Open [Batch Approval](#loans/payments). Under **Waiting for Approval**, press the payment.
2. Compare the loans and the total with the cheque.
3. Read **What Approval Posts**. Each member is charged the amount and its interest, the bank pays the amount, and the interest goes to the fund's interest account.
4. Press **Approve and Post** and confirm who you are.

![A payment waiting for approval](shot:loans-payment-waiting)

A payment cannot be approved while the bank account holds less than it pays. To refuse it, press **Reject**: the loans stay approved and can be paid again.

The first deduction is due in the month after the cheque.

### Reverse a payment {#loans-reverse-payment needs="loans.payments add"}

A payment is reversed whole, and only while nothing was repaid on any of its loans.

1. Open the payment and press **Reverse**.
2. Give the reason, and press **Ask for the Reversal**.

{needs="loans.payments approve"} The second person opens it and presses **Approve the Reversal**. The opposite is posted beside the payment, and the members owe nothing on those loans any more.

A loan's documents cannot be reversed on [Document Enquiry](#accounts/documents): the register and the ledger would no longer agree.

## Loan Repayment {#loans-repayments screen=loans.repayments}

What came in a month against each loan, from payroll and at the counter. Choose the month under **Period**.

![What came in a month](shot:loans-repayments-page)

| Status | What it means |
|---|---|
| **Matched** | What came is what was due |
| **Short** | Less came than was due |
| **Missed** | The member's payroll month is posted and nothing came |
| **Over** | More came than was due |
| **Not Taken Yet** | The payroll month of the member's class is not posted, so nobody knows yet |

**Loan Discrepancy** lists the short, the missed and the over together.

### What payroll deducts {#loans-from-payroll}

There is nothing to enter. When a second person approves a [payroll month](#payroll/months), the loan deductions of that month are posted to the members' loan accounts.

- What was really deducted is posted, whatever was due.
- A member with more than one loan repays the oldest first. If the pay code belongs to one loan type, the money goes to the loan of that type first.
- When more is deducted than the member owes, the payroll month says so before it is approved. The money is posted and stands in credit on the member's loan account. It goes to their next loan, or is given back with [Loan Refund](#loans/refunds).

### Record money paid outside payroll {#loans-record-repayment needs="loans.repayments add"}

1. Open [Loan Repayment](#loans/repayments) and press **Record a Repayment**, at the top right.
2. Choose the member's loan. What is owed appears under it.
3. Enter the **Amount**, the **Date Received** and the **Teller or Receipt No**.
4. Choose the account under **Received Into**, and press **Send for Approval**.

![Money received at the counter](shot:loans-repayment-form)

More than is owed is not taken. For many members on one deposit, press **Loan Repayment Upload** and use the template: the service number and the amount. The file is one deposit into one bank account.

### Approve or reverse a repayment {#loans-approve-repayment needs="loans.repayments view"}

1. Open [Loan Repayment](#loans/repayments) and press **Outside Payroll**.
2. Press the repayment, and compare it with the teller or the receipt.
3. {needs="loans.repayments approve"} Press **Approve and Post** and confirm who you are, or press **Reject** and give the reason.
4. {needs="loans.repayments add"} To put right one that is posted, press **Reverse** and give the reason. It is reversed whole, once a second person approves.

What payroll deducted is reversed with its [payroll month](#payroll-reverse-month), not here.

If money of that month or repayment was refunded since, it cannot be reversed. The message names the refund: reverse it on [Loan Refund](#loans/refunds) first.

## Loan Refund {#loans-refunds screen=loans.payments}

Money deducted above what a member owed is given back here, by cheque. **In Credit** lists every member of the fund with such money: how much, since when, and how much of it already waits to be refunded. The other tabs list the refunds.

![Members with money in credit](shot:loans-refunds-page)

Nothing is refunded while the member owes on a loan of that fund, or has one that is entered or approved and not paid yet. That loan takes the money up, and the page says which one it is.

**Print List** and **Download Excel** give the members in credit that the page shows.

### Refund money in credit {#loans-refund needs="loans.payments add"}

1. Open [Loan Refund](#loans/refunds). Under **In Credit**, find the member and press the row.
2. Enter the **Amount**. All that can be refunded is filled in; enter less to give back a part.
3. Enter the **Cheque No** of 6 digits and the **Cheque Date**, and choose the **Bank**.
4. Press **Send for Approval**.

![Refunding a member](shot:loans-refund-form)

Nothing is posted yet. What waits cannot be refunded a second time.

### Approve a refund {#loans-approve-refund needs="loans.payments approve"}

1. Open [Loan Refund](#loans/refunds) and press **Waiting for Approval**, then the refund.
2. Compare the name and the amount with the cheque.
3. Read **What Approval Posts**. The member's loan account is debited and the bank credited. Under it are the bank balance after the refund, and what is left on the member's loan account.
4. Press **Approve and Post** and confirm who you are, or press **Reject** and give the reason.

![A refund waiting for approval](shot:loans-refund-waiting)

The system looks again at what is in credit when you approve. If it changed, the page shows the new figures and you decide again. Once the refund is posted, press **Payment Voucher** for the paper to sign.

### Reverse a refund {#loans-reverse-refund needs="loans.payments add"}

1. On [Loan Refund](#loans/refunds), open the refund under **Posted** and press **Reverse**.
2. Give the reason, and press **Ask for the Reversal**.

{needs="loans.payments approve"} The second person opens it and presses **Approve the Reversal**. The money then stands in credit again.

A refund is not reversed while the member owes on a loan that was paid out after it: that loan would take the money. Record what the member brings back as a [repayment](#loans-record-repayment) of that loan.

## Loan Type {#loans-types screen=loans.types}

What may be borrowed, at what rate, and how much by rank. Every change on this page takes a second person. Until then the old one is in force.

What was brought in from the old system waits here too, and says so beside **Where It Is From**. A loan type from there has no pay codes yet.

![The loan types](shot:loans-types-page)

### Create a loan type {#loans-create-type needs="loans.types add"}

A fund can give loans once its members' loan account and its interest account are chosen on [Fund Type](#accounts/funds).

1. Open [Loan Type](#loans/types) and press **Create Loan Type**.
2. Enter the **Code**, the **Description**, the **Fund Type** and the **Tenure (Months)**.
3. Under **Pay Codes**, name the payroll codes that deduct for this type, if it has codes of its own.
4. Press **Send for Approval**.

Then give it a rate and its limits. Nobody can apply before it has a rate.

### Change the rate {#loans-review-type needs="loans.types add"}

1. Open **Review Loan Type** and press **Review Loan Type**, at the top right.
2. Choose the **Loan Type**, and enter the **Interest (Per Cent)** and the **Review Date**.
3. Press **Send for Approval**.

![The rates of each loan type](shot:loans-rates-page)

A loan whose **Effective Date** is on or after that date takes the new rate. Loans already paid keep theirs.

### Change what each rank may borrow {#loans-change-limits needs="loans.types edit"}

1. Open **Loan Per Rank** and press **Change Loan Per Rank**.
2. Choose the **Loan Type**, and enter the most each rank may borrow. Enter 0 for a rank that may not borrow.
3. Press **Send for Approval**.

An application of a rank with no limit does not pass its test.

### Approve a change {#loans-approve-type needs="loans.types approve"}

1. Open [Loan Type](#loans/types). What waits is at the top of its tab, with what is in force now beside it.
2. Press **Approve** and confirm who you are, or press **Reject** and give the reason.

## Loan Reports {#loans-reports screen=loans.reports}

![The Receivable List](shot:loans-reports-page)

| Report | What it lists |
|---|---|
| **Receivable List** | Every loan with its principal and interest, the months paid, and what is owed |
| **Loan Summary** | Each batch, with what should have come by now and what came |
| **Behind** | Loans whose money covers fewer months than are due |
| **Loan Position** | The balance of every member's loan account, as the ledger has it |
| **Loan Register** | The applications and loans, by date and by status |
| **Batch List** | The loans of one batch, the highest rank first |

### Print a loan report {#loans-print-report}

1. Open [Loan Reports](#loans/reports) and press the report.
2. Choose the fund, the loan type and the batch. What you see is what prints.
3. Press **Print** for paper, or **Excel**.

```shot loans-register-page
open: #loans
as: loans
fund: Welfare Loan Fund
crop: #app-main
marks:
  1: button "Loan Application" | Enter one application
  2: button "Loan Application Upload" | Load many from an Excel file
sources:
  - public/js/sections/loans-common.js
```

```shot loans-application-form
open: #loans
as: loans
fund: Welfare Loan Fund
do:
  - click: button "Loan Application"
  - fill: css input[name="memberId"] = 90030
  - click: css [role=option]:has-text("90030")
  - click: css .custom-dropdown-wrapper[name="typeId"] input:not(.custom-dropdown-hidden)
  - click: css [role=listbox]:not(.hidden) [role=option]:has-text("Welfare Loan")
  - fill: css input[name="amount"] = 100000.00
  - click: button "Check the Application"
  - wait: button "Send for Approval"
crop: modal
sources:
  - public/js/sections/loans-forms.js
```

```shot loans-waiting-page
open: #loans
as: approver
fund: Welfare Loan Fund
do:
  - click: css #app-main tbody tr:has-text("90022"), #app-main button:has-text("90022")
  - wait: button "Approve Loan"
crop: #app-main
sources:
  - public/js/sections/loans-record.js
```

```shot loans-record-page
open: #loans?tab=progressing
as: loans
fund: Welfare Loan Fund
do:
  - click: css #app-main tbody tr:has-text("90002"), #app-main button:has-text("90002")
  - wait: button "Record a Repayment"
crop: #app-main
sources:
  - public/js/sections/loans-record.js
```

```shot loans-payments-page
open: #loans/payments
as: loans
fund: Welfare Loan Fund
crop: #app-main
```

```shot loans-payment-form
open: #loans/payments
as: loans
fund: Welfare Loan Fund
do:
  - click: button "Batch Approval"
  - click: button "Tick All"
crop: modal
```

```shot loans-payment-waiting
open: #loans/payments
as: approver
fund: Welfare Loan Fund
do:
  - click: css #app-main tbody tr:has-text("000474"), #app-main button:has-text("000474")
  - wait: button "Approve and Post"
crop: modal
sources:
  - public/js/sections/loans-posted.js
```

```shot loans-repayments-page
open: #loans/repayments
as: loans
fund: Welfare Loan Fund
crop: #app-main
```

```shot loans-repayment-form
open: #loans/repayments
as: loans
fund: Welfare Loan Fund
do:
  - click: button "Record a Repayment"
  - wait: button "Send for Approval"
crop: modal
```

```shot loans-refunds-page
open: #loans/refunds
as: accountant
fund: Welfare Loan Fund
crop: #app-main
```

```shot loans-refund-form
open: #loans/refunds
as: accountant
fund: Welfare Loan Fund
do:
  - click: css #app-main tbody tr:has-text("90015"), #app-main button:has-text("90015")
  - fill: css input[name="chequeNumber"] = 000476
crop: modal
```

```shot loans-refund-waiting
open: #loans/refunds?tab=waiting
as: approver
fund: Welfare Loan Fund
do:
  - click: css #app-main tbody tr:has-text("000475"), #app-main button:has-text("000475")
  - wait: button "Approve and Post"
crop: modal
sources:
  - public/js/sections/loans-posted.js
```

```shot loans-types-page
open: #loans/types
as: accountant
fund: Welfare Loan Fund
crop: #app-main
marks:
  1: button "Create Loan Type" | Add a loan type
```

```shot loans-rates-page
open: #loans/types
as: approver
fund: Welfare Loan Fund
do:
  - click: css #app-main [role=tab]:has-text("Review Loan Type")
crop: #app-main
```

```shot loans-reports-page
open: #loans/reports
as: loans
fund: Welfare Loan Fund
crop: #app-main
```
