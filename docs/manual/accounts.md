---
title: Document and Period Processing
summary: Capture, approve and reverse receipts, payments and journals, read the books, and close the month.
order: 20
module: accounts
---

**Document Processing** and **Period Processing** hold the books of each fund. You always work in one fund, named in the top bar. See [Change the fund](#getting-started-change-fund).

Document Processing has five pages: **Document Enquiry**, **Chart of Account**, **Account History**, **Trial Balance** and **Fund Type**. Period Processing is its own line of the menu, with **Open Balance**, **Month End Processing** and **Year End Processing**.

Three rules hold on every page:

- **Two people.** Whoever enters something cannot approve it.
- **Nothing posted is changed or deleted.** A mistake is put right by a reversal, and both stay in the books.
- **Only the open month can be posted to.** A closed month stays closed.

## Document Enquiry {#accounts-documents screen=accounts.documents}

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

1. Open [Document Enquiry](#accounts/documents).
2. Press a tab, such as **Waiting for Approval**, to see one state only.
3. Choose a **Month**. Clear it to see all months.
4. Choose a **Document Type** to see only receipts, payments or journals.
5. Type a document number, a reference, words of the narration or an account code in the search box.
6. Press the document to open it.

### Enter a receipt, a payment or a journal {#accounts-enter-document needs="accounts.documents add"}

1. Open [Document Enquiry](#accounts/documents) and press **Receipt**, **Payment** or **Journal**. **Document Capture** opens.
2. Type the **Reference No**, such as the bank advice or voucher number. Check the **Document Date**: it must be in the open month.
3. Type the **Narration**, which says what it is for. The **Document No** is given when the document is saved.
4. In the first line, type an account number or name in **Account Code** and press the account.
5. Type the amount in **Debit Amount (₦)** or in **Credit Amount (₦)**, never both.
6. Do the same for the other lines. Press **Add Item** for one more.
7. Look at **Difference** under the lines. It must be ₦0.00.
8. Press **Send for Approval**. To go on later, press **Save as Draft** instead.

![Entering a payment](shot:accounts-payment-form)

A receipt debits the bank account. A payment credits it. Each always has a bank account of the fund in one of its lines: without one it can be saved as a draft, and neither sent nor approved. A journal moves amounts between accounts; use it whenever no money moved at the bank.

The fund's bank accounts are the **Bank Account** on Fund Type, and those under a main account of the sub type Bank.

 While something is missing, the words under the totals say what it is.

### Print the list of documents {#accounts-print-documents}

1. Open [Document Enquiry](#accounts/documents) and choose the tab, the month and the type. Search if you need to.
2. Press **Print List**. It has every document of that list, not only the page you see. See [Previewing and Printing](#getting-started-pdf-preview).

To print one document as a voucher, open it and print it there.

### Correct a draft or a rejected document {#accounts-edit-document needs="accounts.documents edit"}

1. Open the document. If it was rejected, the reason is shown at the top.
2. Press **Edit** and make the change.
3. Press **Send for Approval**.

{needs="accounts.documents delete"} To give up a document that was never posted, open it and press **Discard**. Its number is not used again.

### Approve or reject a document {#accounts-approve-document needs="accounts.documents approve"}

1. Open [Document Enquiry](#accounts/documents) and press **Waiting for Approval**.
2. Press the document and read every line. Compare it with the paper.
3. Press **Approve and Post**. To send it back, press **Reject** and give the reason.
4. If **Confirm It Is You** opens, give your password. The document is then in the books.

![Approving a payment](shot:accounts-approve-document)

You cannot approve what you entered or changed. The button is off and the page says who may do it.

### Reverse a posted document {#accounts-reverse-document needs="accounts.documents add"}

A posted document is never edited. Reverse it, then enter it again correctly.

1. Open the posted document and press **Document Reversal**. **Receipt Number** shows the number you are reversing.
2. Give the **Date of the Reversal**. It must be in the open month.
3. Give the **Reason**.
4. Press **Send Reversal for Approval**. A second person approves it like any other document.

![Reversing a document](shot:accounts-reverse-document)

A document can be reversed once, and a reversal is not itself reversed.

### Print a voucher {#accounts-print-voucher}

1. Open the document.
2. Press **Print Voucher**. The voucher opens in the preview. See [Previewing and Printing](#getting-started-pdf-preview).

## Chart of Account {#accounts-chart screen=accounts.chart}

The Chart of Account lists every account. One chart serves every fund; the balances beside the accounts are those of the fund you work in. Its tabs are **Chart of Account**, **Main Account**, **Member Accounts** and **Balance Sheet**.

![The Chart of Account](shot:accounts-chart-list)

An account belongs to a main account, and a main account falls on a line of the balance sheet, which the **Balance Sheet** tab lists. The first digit of a code is its class: 1 Assets, 2 Liabilities, 3 Capital and Reserves, 4 Income, 5 Expenses.

### Add an account {#accounts-add-account needs="accounts.chart add"}

1. Open [Chart of Account](#accounts/chart) and press **Create Chart of Account**.
2. Choose the **Main Account**. The code it will have is shown.
3. Type the **Description** and press **Save**.

The system gives the code and it never changes. The **Main Account** and **Balance Sheet** tabs have **Create Main Account** and **Create Balance Sheet** and work the same way.

### Change or remove an account {#accounts-edit-account needs="accounts.chart edit"}

1. Press the account, then **Edit**.
2. Change the **Description**. To stop its use, choose **Inactive** in **Status**.
3. Press **Save**.

{needs="accounts.chart delete"} An account nothing was ever posted to can be deleted with **Delete**. Any other account is refused: make it **Inactive**.

**Member Accounts** lists each member's own account in the fund: what they have saved in a fund with contributions, or what they still owe in a fund that lends. The number is the fund's main account and the service number. These accounts are opened with the member and are only listed here. Press one to see its postings.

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
2. Choose **Main Ledger**, **Subsidiary Ledger** or **Specific Main Ledger** in **Indicator**.
3. Choose the month in **Period**. The balances are those at the end of it. A December whose year is closed is there twice: as it stands, and **before Closing**.
4. Press a main account to see the accounts under it. {needs="accounts.history view"} Press an account to see its history.
5. Press **Download Excel** or **Print** to take it away.

A main account can have a debit and a credit at once: accounts under it that are in debit are added apart from those in credit.

> **Important:** If the page says **Differ by** and an amount, tell the administrator at once. Do not close the month.

## Open Balance {#accounts-opening screen=accounts.opening}

The open balance is what a fund's books start from. It is loaded once, from an Excel file, before anything else is posted.

![The open balance waiting for approval, or loaded](shot:accounts-opening-page)

### Load the open balance {#accounts-load-opening needs="accounts.opening add"}

1. Open [Open Balance](#accounts/opening) and press **Download Template**. Its Guidance sheet says what each column takes, with an example; its Lists sheet has the fund's accounts.
2. On the first sheet, from row 5, give each account its row: the account number, typed or chosen from the list, and its balance under **Debit** or **Credit**. The two totals must be equal. A member's account is the main account and the service number, such as `2110-NN/1234`; it is opened if the member has none.
3. Press **Open Balance Upload** and choose the file.
4. Read **Check Result**. If it lists mistakes, nothing was saved: correct the file and press **Upload Again**.
5. Press **Send for Approval**.

### Complete an open balance that came from payroll's history {#accounts-complete-opening needs="accounts.opening add"}

Some funds start from members' balances and loans that the administrator worked out from payroll's history. They wait on this page like an uploaded file. Nothing is in the books until they are approved.

![An open balance worked out from payroll's history](shot:accounts-opening-payroll)

**What They Are Made Of** says how much is members' contributions, how much is owed on loans, and how much was deducted from numbers with no member. It cannot know the fund's banks, its investments or what else is owed, so you add those:

1. Press **Add Account**.
2. Choose the **Account**, then **Debit** if the fund has the money or is owed it, or **Credit** if the fund owes it.
3. Give the **Amount**, as it stood the day before the books begin, and press **Add Account**.
4. Do the same for every other account. **Fund's Own Balance** is worked out again each time, so the two sides are always equal.
5. To correct an amount, press **Take Out** on its line and add it again.

Compare the fund's own balance with the old books before you ask for approval. Whoever added an account, or took one out, cannot approve.

### Approve the open balance {#accounts-approve-opening needs="accounts.opening approve"}

1. Open [Open Balance](#accounts/opening) and read the lines and totals.
2. Press **Approve and Load**. To send them back, press **Reject** and give the reason.
3. If **Confirm It Is You** opens, give your password.

If someone adds an account while you read, the page asks you to load it again: you always approve what you saw. Loans that came with the members' balances enter the [loan register](#loans) at the same moment.

An open balance that is waiting stops the month from being closed.

> **Important:** It loads once. A mistake found afterwards is put right with a journal.

## Month End Processing {#accounts-month-end screen=accounts.monthend}

Month End Processing closes the open month and opens the next. Closing posts nothing. Each fund closes its own months, one after the other. December closes with its year, on [Year End Processing](#accounts-year-end): here it only shows its checks.

![Month End Processing](shot:accounts-month-end-page)

Six checks must be done first: the month has begun, no open balance waiting for approval, no document waiting for approval, no draft or rejected document in the month, a trial balance that agrees, and balances that agree with the journal. The page works out this month's balances again; sending and approving work out every month's.

### Send a month for closing {#accounts-send-month needs="accounts.monthend add"}

1. Open [Month End Processing](#accounts/month-end).
2. Clear every check that is not done.
3. Press the button that sends the month for closing, at the top right, then **Send**.

A month can be closed before its last day. The page and the confirmation then say that it has not ended: nothing more dated in it can be posted once it is closed.

### Approve and close a month {#accounts-close-month needs="accounts.monthend approve"}

1. Open [Month End Processing](#accounts/month-end) and read the checks.
2. Press **Approve and Close Month**. To leave the month open, press **Reject** and give the reason.
3. If **Confirm It Is You** opens, give your password. The next month opens.

> **Important:** A closed month is not opened again. A correction goes into the open month.

## Year End Processing {#accounts-year-end screen=accounts.yearend}

Year End Processing closes a year of the fund, with its December, and opens January. It takes every income and expense account to nil and puts the difference, the surplus or the deficit, in the fund's **Surplus Account**, the one named on [Fund Type](#accounts-funds). One document does it, dated the last day of the year. Every other balance goes on as it is. Each fund closes its own year.

![Year End Processing](shot:accounts-year-end-page)

At any time of the year the page shows the income, the expenses and the surplus or deficit so far. Under **Before the Year Is Closed** is what still stands in the way: a month before December not closed, anything December itself still needs, and a **Surplus Account** that is not set or cannot be used. **What Will Be Posted** lists the document line by line before anyone sends it.

![What will be posted, account by account](shot:accounts-year-end-posting)

If nothing stands on the income and expense accounts, the page says **Nothing to Post**: the year closes with no document.

### Send a year for closing {#accounts-send-year needs="accounts.yearend add"}

1. Close every month from January to November on [Month End Processing](#accounts/month-end).
2. Open [Year End Processing](#accounts/year-end) and clear every check that is not done.
3. Read **What Will Be Posted**.
4. Press **Update Year**, then **Send**.

A year can be closed before its last day. The page and the confirmation then say that it has not ended: nothing more dated in it can be posted once it is closed.

### Approve and close a year {#accounts-close-year needs="accounts.yearend approve"}

1. Open [Year End Processing](#accounts/year-end). Read the checks and **What Will Be Posted**.
2. Press **Approve and Close Year**. To leave the year open, press **Reject** and give the reason.
3. If **Confirm It Is You** opens, give your password. The document is posted, December is closed and January opens, all at once.

If the page says that the figures have changed since you opened it, nothing was closed. Read them again and approve again.

> **Important:** A closed year is not opened again, and the document that closed it is never edited or reversed. A correction goes into the open month.

### See and print a closed year {#accounts-closed-year}

1. Open [Year End Processing](#accounts/year-end). **Closed Years** is at the foot of the page.
2. Press the year to see what was taken to nil, where the surplus or deficit went, and who closed and approved it.
3. {needs="accounts.documents view"} Press **Open Document** for the document itself.
4. Press **Print What Was Closed** for a PDF to sign and file.

![A closed year](shot:accounts-closed-year)

### Read the reports after a year is closed {#accounts-after-year}

- The [Surplus & Deficit Report](#reports-surplus) of the year still shows its income and expenses. The document that closed the year is left out of it.
- The [Balance Sheet Report](#reports-balance-sheet) shows the surplus in the accumulated fund, and **Closed** beside the line for the year.
- The [Trial Balance](#accounts-trial) of December has no income or expense account left with a balance. To see it as it was, choose **December 2026, before Closing** in **Period**.

## Fund Type {#accounts-funds screen=accounts.funds}

Each fund keeps its own books and its own open month. This page lists them, with its start date, processing month and year, and the accounts each fund uses.

![A fund](shot:accounts-fund-record)

### Add a fund {#accounts-add-fund needs="accounts.funds add"}

The fund's accounts must be in the Chart of Account first.

1. Open [Fund Type](#accounts/funds) and press **Create Fund Type**.
2. Type a **Code** of three letters. It never changes.
3. Type the **Description** and choose the **Processing Month and Year**, the first open month. It cannot be changed afterwards.
4. Choose the fund's accounts. Give the members' contribution account, the members' loan account, or both. A fund with no members' accounts, such as a school's, has neither.
5. For a fund that takes contributions, choose **Who Is Due**: **Every active member**, or **Those payroll sends**, each from the first month payroll sends a contribution for them.
6. Choose how its **Contributions Are Collected**: **Every Month** or **Once a Year**. For once a year, choose the month it is **Usually Expected From**.
7. Press **Save**.

### Say that a fund is collected once a year {#accounts-fund-yearly needs="accounts.funds edit"}

1. Press the fund, then **Edit**.
2. Under **Contributions Are Collected**, choose **Once a Year**.
3. Choose the month it is **Usually Expected From**, such as June. It is not a fixed month: the fund is collected in whichever month the money comes in. From this month on, a year with no collection yet says so.
4. Choose the year it starts **From the Year**. The years before it stay as they were.
5. Press **Save**.

See [A fund collected once a year](#contributions-once-a-year).

### Record an interest rate {#accounts-add-rate needs="accounts.funds edit"}

1. Press the fund, then **Add Rate**.
2. Choose the month it starts in **From**, type what it is in **Interest**, and the **Rate % a Year**.
3. Press **Save**.

```shot accounts-documents-list
open: #accounts/documents
as: accountant
crop: #app-main
marks:
  1: button "Journal" | Receipt, Payment and Journal each start a new document
  2: searchbox | Find a document
sources:
  - public/js/sections/accounts-common.js
```

```shot accounts-payment-form
open: #accounts/documents
as: accountant
do:
  - click: button "Payment"
  - wait: button "Send for Approval"
  - fill: label "Reference No *" = VCH-1222
  - fill: label "Narration *" = Stationery for the office
  - fill: label "Account Code, Line 1" = 5020-0001
  - click: css [role=option]:has-text("5020-0001")
  - fill: label "Debit Amount, Line 1" = 48500.00
  - fill: label "Account Code, Line 2" = 1010-0001
  - click: css [role=option]:has-text("1010-0001")
  - fill: label "Credit Amount, Line 2" = 48500.00
crop: modal
marks:
  1: button "Add Item" | One more line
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
  - wait: button "Document Reversal"
  - click: button "Document Reversal"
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
  2: button "Create Chart of Account" | Add an account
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

```shot accounts-opening-payroll
open: #accounts/opening
as: accountant
fund: Comfort Fund
crop: #app-main
height: 860
marks:
  1: button "Add Account" | Add a bank, an investment or something else owed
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

```shot accounts-year-end-posting
open: #accounts/year-end
as: accountant
device: desktop
do:
  - scroll: css [data-year-posting]
crop: [data-year-posting]
```

```shot accounts-closed-year
open: #accounts/year-end
as: accountant
session: own
do:
  - desktop click: css #fund-box button
  - phone click: button "Change Fund"
  - click: text "Sports Fund"
  - wait: text "Now working in Sports Fund"
  - go: #accounts/year-end
  - click: css #app-main tbody tr:has-text("12,500.50"), #app-main button:has-text("12,500.50")
crop: modal
marks:
  1: button "Print What Was Closed" | A PDF to sign and file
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
