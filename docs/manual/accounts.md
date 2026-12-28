---
title: Accounts
summary: Enter, approve and reverse receipts, payments and journals, read the books, and close the month.
order: 20
module: accounts
---

The Accounts pages hold the books of each fund. You always work in one fund, named in the top bar. See [Change the fund](#getting-started-change-fund).

Three rules hold on every page:

- **Two people.** Whoever enters something cannot approve it.
- **Nothing posted is changed or deleted.** A mistake is put right by a reversal, and both stay in the books.
- **Only the open month can be posted to.** A closed month stays closed.

## Documents {#accounts-documents screen=accounts.documents}

Every receipt, payment and journal of the fund is a document. The page opens on the open month, newest first. A document has a number of its own, such as `P20260012`, and one of these states:

| Status | What it means |
|---|---|
| **Draft** | Saved, not sent. It is not in the books |
| **Waiting for Approval** | Sent. A second person must approve it. It is not in the books |
| **Rejected** | Sent back with a reason. It can be corrected and sent again |
| **Posted** | Approved. It is in the books and cannot be changed |
| **Reversed** | Posted, then cancelled by a second document with the opposite lines |

![The list of documents](shot:accounts-documents-list)

### Find a document {#accounts-find-document}

1. Open [Documents](#accounts/documents).
2. Press a tab, such as **Waiting for Approval**, to see one state only.
3. Choose a **Month**. Clear it to see all months.
4. Choose a **Type** to see only receipts, payments or journals.
5. Type a number, a reference, words of the narration or an account code in the search box.
6. Press the document to open it.

### Enter a receipt, a payment or a journal {#accounts-enter-document needs="accounts.documents add"}

1. Open [Documents](#accounts/documents) and press **Receipt**, **Payment** or **Journal**.
2. Check the **Date**. It must be in the open month.
3. Type the **Reference**, such as the bank advice or voucher number, and the **Narration**, which says what it is for.
4. In the first line, type an account number or name in **Account** and press the account.
5. Type the amount in **Debit** or in **Credit**, never both.
6. Do the same for the other lines. Press **Add Line** for one more.
7. Look at **Difference** under the lines. It must be ₦0.00.
8. Press **Send for Approval**. To go on later, press **Save as Draft** instead.

![Entering a payment](shot:accounts-payment-form)

A receipt debits the bank account. A payment credits it. A journal moves amounts between accounts. While something is missing, the words under the totals say what it is.

### Correct a draft or a rejected document {#accounts-edit-document needs="accounts.documents edit"}

1. Open the document. If it was rejected, the reason is shown at the top.
2. Press **Edit** and make the change.
3. Press **Send for Approval**.

{needs="accounts.documents delete"} To give up a document that was never posted, open it and press **Discard**. Its number is not used again.

### Approve or reject a document {#accounts-approve-document needs="accounts.documents approve"}

1. Open [Documents](#accounts/documents) and press **Waiting for Approval**.
2. Press the document and read every line. Compare it with the paper.
3. Press **Approve and Post**. To send it back, press **Reject** and give the reason.
4. If **Confirm It Is You** opens, give your password. The document is then in the books.

![Approving a payment](shot:accounts-approve-document)

You cannot approve what you entered or changed. The button is off and the page says who may do it.

### Reverse a posted document {#accounts-reverse-document needs="accounts.documents add"}

A posted document is never edited. Reverse it, then enter it again correctly.

1. Open the posted document and press **Reverse**.
2. Give the **Date of the Reversal**. It must be in the open month.
3. Give the **Reason**.
4. Press **Send Reversal for Approval**. A second person approves it like any other document.

![Reversing a document](shot:accounts-reverse-document)

A document can be reversed once, and a reversal is not itself reversed.

### Print a voucher {#accounts-print-voucher}

1. Open the document.
2. Press **Print Voucher**. The voucher opens in the preview. See [Previewing and Printing](#getting-started-pdf-preview).

## Chart of Accounts {#accounts-chart screen=accounts.chart}

The Chart of Accounts lists every account. One chart serves every fund; the balances beside the accounts are those of the fund you work in. Its tabs are **Accounts**, **Main Accounts**, **Member Accounts** and **Balance Sheet Lines**.

![The Chart of Accounts](shot:accounts-chart-list)

An account belongs to a main account, and a main account falls on a line of the balance sheet. The first digit of a code is its class: 1 Assets, 2 Liabilities, 3 Capital and Reserves, 4 Income, 5 Expenses.

### Add an account {#accounts-add-account needs="accounts.chart add"}

1. Open [Chart of Accounts](#accounts/chart) and press **Add Account**.
2. Choose the **Main Account**. The code it will have is shown.
3. Type the **Name** and press **Save**.

The system gives the code and it never changes. **Main Accounts** and **Balance Sheet Lines** have their own add button and work the same way.

### Change or remove an account {#accounts-edit-account needs="accounts.chart edit"}

1. Press the account, then **Edit**.
2. Change the **Name**. To stop its use, choose **Inactive** in **Status**.
3. Press **Save**.

{needs="accounts.chart delete"} An account nothing was ever posted to can be deleted with **Delete**. Any other account is refused: make it **Inactive**.

Member accounts are opened with the member and are only listed here.

## Account History {#accounts-history screen=accounts.history}

Account History shows every posting on one account, the balance brought forward and the balance after each posting. **Dr** after a balance means a debit balance, and **Cr** a credit balance.

![The history of the bank account](shot:accounts-history-page)

### Read an account {#accounts-read-history}

1. Open [Account History](#accounts/history). It opens on the fund's bank account.
2. Type an account number or name in **Account** and press the account.
3. Choose the months in **From** and **To**.
4. {needs="accounts.documents view"} Press a posting to open its document.
5. Press **Print** for a PDF of what is shown.

## Trial Balance {#accounts-trial screen=accounts.trial}

The Trial Balance lists the balances of the fund at the end of a month. Total Debit and Total Credit must be equal, and the page says **Debit and Credit Agree** when they are.

![The Trial Balance](shot:accounts-trial-page)

### Read the Trial Balance {#accounts-read-trial}

1. Open [Trial Balance](#accounts/trial-balance).
2. Choose the month in **At the End Of**.
3. Choose **Main Accounts**, **All Accounts** or **One Main Account** in **Show**.
4. Press a main account to see the accounts under it. {needs="accounts.history view"} Press an account to see its history.
5. Press **Download Excel** or **Print** to take it away.

A main account can have a debit and a credit at once: accounts under it that are in debit are added apart from those in credit.

> **Important:** If the page says **Differ by** and an amount, tell the administrator at once. Do not close the month.

## Opening Balances {#accounts-opening screen=accounts.opening}

Opening balances are what a fund's books start from. They are loaded once, from an Excel file, before anything else is posted.

![Opening balances waiting for approval, or loaded](shot:accounts-opening-page)

### Load the opening balances {#accounts-load-opening needs="accounts.opening add"}

1. Open [Opening Balances](#accounts/opening) and press **Download Template**.
2. Give each account its row: the account number, and its balance under **Debit** or **Credit**. The two totals must be equal.
3. Press **Upload File** and choose the file.
4. Read **Check Result**. If it lists mistakes, nothing was saved: correct the file and press **Upload Again**.
5. Press **Send for Approval**.

### Approve the opening balances {#accounts-approve-opening needs="accounts.opening approve"}

1. Open [Opening Balances](#accounts/opening) and read the lines and totals.
2. Press **Approve and Load**. To send them back, press **Reject** and give the reason.
3. If **Confirm It Is You** opens, give your password.

Opening balances that are waiting stop the month from being closed.

> **Important:** They load once. A mistake found afterwards is put right with a journal.

## Month-End {#accounts-month-end screen=accounts.monthend}

Month-End closes the open month and opens the next. Closing posts nothing. Each fund closes its own months, one after the other.

![Month-End](shot:accounts-month-end-page)

Six checks must be done first: the month has begun, no opening balances waiting for approval, no document waiting for approval, no draft or rejected document in the month, a trial balance that agrees, and balances that agree with the journal. The page works out this month's balances again; sending and approving work out every month's.

### Send a month for closing {#accounts-send-month needs="accounts.monthend add"}

1. Open [Month-End](#accounts/month-end).
2. Clear every check that is not done.
3. Press the button that sends the month for closing, at the top right, then **Send**.

A month can be closed before its last day. The page and the confirmation then say that it has not ended: nothing more dated in it can be posted once it is closed.

### Approve and close a month {#accounts-close-month needs="accounts.monthend approve"}

1. Open [Month-End](#accounts/month-end) and read the checks.
2. Press **Approve and Close Month**. To leave the month open, press **Reject** and give the reason.
3. If **Confirm It Is You** opens, give your password. The next month opens.

> **Important:** A closed month is not opened again. A correction goes into the open month.

## Year-End {#accounts-year-end screen=accounts.yearend}

Year-End shows the income, expenses and surplus of the year so far, and what still stands before the year is closed. A year cannot be closed yet: the entries it makes are still to be confirmed.

![Year-End](shot:accounts-year-end-page)

## Funds {#accounts-funds screen=accounts.funds}

Each fund keeps its own books and its own open month. This page lists them, with the accounts each fund uses.

![A fund](shot:accounts-fund-record)

### Add a fund {#accounts-add-fund needs="accounts.funds add"}

The fund's accounts must be in the Chart of Accounts first.

1. Open [Funds](#accounts/funds) and press **Add Fund**.
2. Type a **Code** of three letters. It never changes.
3. Type the **Name** and choose the **First Open Month**. The month cannot be changed afterwards.
4. Choose the fund's accounts. Give the members' contribution account, or the members' loan account.
5. Press **Save**.

### Record an interest rate {#accounts-add-rate needs="accounts.funds edit"}

1. Press the fund, then **Add Rate**.
2. Choose the month it starts in **From**, type what it is in **Interest**, and the **Rate % a Year**.
3. Press **Save**.

```shot accounts-documents-list
open: #accounts/documents
as: accountant
crop: #app-main
marks:
  1: button "Receipt" | Enter a receipt
  2: button "Payment" | Enter a payment
  3: button "Journal" | Enter a journal
  4: searchbox | Find a document
sources:
  - public/js/sections/accounts-common.js
```

```shot accounts-payment-form
open: #accounts/documents
as: accountant
do:
  - click: button "Payment"
  - wait: button "Send for Approval"
  - fill: label "Voucher or Cheque Reference *" = VCH-1222
  - fill: label "Narration *" = Stationery for the office
  - fill: label "Account, Line 1" = 5020-0001
  - click: css [role=option]:has-text("5020-0001")
  - fill: label "Debit, Line 1" = 48500.00
  - fill: label "Account, Line 2" = 1010-0001
  - click: css [role=option]:has-text("1010-0001")
  - fill: label "Credit, Line 2" = 48500.00
crop: modal
marks:
  1: button "Add Line" | One more line
  2: button "Save as Draft" | Go on later
  3: button "Send for Approval" | Can be pressed once the document balances
```

```shot accounts-approve-document
open: #accounts/documents?status=waiting
as: approver
do:
  - click: css #app-main tbody tr:has-text("Printing of members"), #app-main button:has-text("Printing of members")
  - wait: button "Approve and Post"
crop: modal
marks:
  1: button "Print Voucher" | The voucher as a PDF
  2: button "Reject" | Send it back with a reason
  3: button "Approve and Post" | Put it in the books
```

```shot accounts-reverse-document
open: #accounts/documents?status=posted
as: accountant
do:
  - click: css #app-main tbody tr:has-text("Interest on money"), #app-main button:has-text("Interest on money")
  - wait: button "Reverse"
  - click: button "Reverse"
  - wait: button "Send Reversal for Approval"
crop: modal
marks:
  1: label "Reason *" | Why it is reversed
  2: button "Send Reversal for Approval" | Send it to a second person
```

```shot accounts-chart-list
open: #accounts/chart
as: accountant
crop: #app-main
height: 620
marks:
  1: searchbox | Find an account
  2: button "Add Account" | Add an account
```

```shot accounts-history-page
open: #accounts/history
as: accountant
crop: #app-main
height: 760
marks:
  1: button "Print" | The history as a PDF
```

```shot accounts-trial-page
open: #accounts/trial-balance
as: accountant
crop: #app-main
marks:
  1: button "Download Excel" | The figures in Excel
  2: button "Print" | The Trial Balance as a PDF
```

```shot accounts-opening-page
open: #accounts/opening
as: accountant
crop: #app-main
```

```shot accounts-month-end-page
open: #accounts/month-end
as: accountant
crop: #app-main
```

```shot accounts-year-end-page
open: #accounts/year-end
as: accountant
crop: #app-main
```

```shot accounts-fund-record
open: #accounts/funds
as: admin
do:
  - click: css #app-main tbody tr:has-text("NAVIP"), #app-main button:has-text("NAVIP")
  - wait: button "Edit"
crop: modal
marks:
  1: button "Edit" | Change the fund's accounts
```
