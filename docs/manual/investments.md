---
title: Investment Register
summary: Place deposits, buy shares, enter what they bring in, take deposits back or roll them over, and have each approved and posted.
order: 60
module: investments
---

The **Investment Register** holds the deposits of each fund with the banks (**Money Market**) and its shares (**Capital Market**). Its pages are **Investment Register** and **Stock List**.

Everything here takes two people. One person enters it from the bank's paper. Another person approves it, and it is posted to the ledger at that moment. Until then nothing is posted, and nobody can approve what they entered.

## Investment Register {#investments-register screen=investments.register}

The page shows the investments of the fund in the top bar. Choose **All Funds** under **Fund** to see them together, if you may work in every fund.

![The Investment Register](shot:investments-register-page)

The figures at the top are what is on deposit, what the shares cost, what falls due within 30 days, and the interest and dividends of the year. The line above them says whether the register agrees with the ledger's investment accounts. If it says in red **The register does not agree with the ledger**, it names the account and both amounts. Tell the administrator.

| Tab | What it lists |
|---|---|
| **Outstanding Investment** | Everything that is still held |
| **Due Soon** | Deposits that fall due within 30 days, and those past their due date |
| **Waiting for Approval** | What a second person must approve |
| **Closed** | Deposits that were taken back or rolled over |
| **All** | All of them, with those rejected or reversed |

The [Dashboard](#dashboard) shows the deposits that fall due as well.

### Set the accounts of a fund {#investments-set-accounts needs="investments.register edit"}

Nothing can be placed for a fund until its four accounts are set and approved.

1. Open [Investment Register](#investments) and press **Accounts**, at the top right.
2. Press **Set the Accounts**, or **Change** when they were set before.
3. Choose the accounts for deposits, shares, interest and dividends.
4. Press **Send for Approval**.

![The accounts of a fund](shot:investments-accounts-dialog)

{needs="investments.register approve"} The second person presses **Accounts**, reads them, and presses **Approve** or **Reject**.

What was posted before stays on the account it is on.

### Place a deposit {#investments-place-deposit needs="investments.register add"}

1. Open [Investment Register](#investments) and press **Money Market**, at the top right.
2. Fill in the form from the bank's paper.
3. Press **Send for Approval**.

![Placing a deposit](shot:investments-deposit-form)

| Field | What to enter | Needed |
|---|---|---|
| **Date** | The date the money was placed. It cannot be in a month that is not open yet | Yes |
| **Deposit Bank** | The bank the money is placed with | Yes |
| **Voucher** | Its number. It is used once in the register | Yes |
| **Amount** | What is placed. It cannot be more than the bank account holds | Yes |
| **Due Date** | The date on the bank's paper | Yes |
| **Interest Rate, Per Cent a Year** | The rate on the bank's paper, for example 12.25 | Yes |
| **Cheque No**, **Remarks** | What helps to find it again | No |
| **Paid From** | The fund's bank account the money leaves | Yes |

Under the form is what simple interest on a year of 365 days comes to. It is only for comparison with the bank's paper. It is never posted.

### Buy shares {#investments-buy-shares needs="investments.register add"}

1. If the company is not in the [Stock List](#investments/shares) yet, create it there first.
2. Open [Investment Register](#investments) and press **Capital Market**, at the top right.
3. Choose the **Company**, and enter the **Unit** (how many shares) and the **Amount** (what they cost in all).
4. Choose the bank account under **Paid From**, and press **Send for Approval**.

Shares are kept at what they cost. No price or market value is kept.

### Approve what was entered {#investments-approve needs="investments.register approve"}

1. Open [Investment Register](#investments). Under **Waiting for Approval**, press the line.
2. Read **What Was Entered** against the bank's paper, then **What Will Be Posted**.
3. Press **Approve and Post**, and once more in the question that opens.

![An investment waiting for approval](shot:investments-waiting-page)

To refuse it, press **Reject** and give the reason. What is rejected is entered again.

When the paper has a date in a month that is closed, a note says so: it is posted on the first day of the open month, and the narration says the paper's date.

### Print the register {#investments-print}

1. Choose the tab, the dates, the type and the fund. What you see is what prints.
2. Press **Register** for paper, or **Download Excel**.

Each fund has its own total of what stands and of what came in.

## One Investment {#investments-one screen=investments.register}

Press an investment to open it. The page shows what was placed, what became of it, and **All That Happened**, with the document of each posting.

![A deposit](shot:investments-record-page)

### Enter interest or a dividend {#investments-interest needs="investments.register add"}

1. Open the investment and press **Interest Received** for a deposit, or **Dividend Received** for shares.
2. Enter the date, the number of the bank's advice, and what came.
3. Choose the bank account it came into, and press **Send for Approval**.

### Take a deposit back {#investments-take-back needs="investments.register add"}

1. Open the deposit and press **Take Back**.
2. Enter the date and the number of the bank's advice.
3. Under **Taken Back** is all that stands. To take back a part, enter that part: the rest stays on deposit.
4. Enter the interest that came with it, if any.
5. Press **Send for Approval**.

### Roll a deposit over {#investments-roll-over needs="investments.register add"}

A deposit that is rolled over is closed, and a new one runs in its place.

1. Open the deposit and press **Roll Over**.
2. Enter the date, and under **Advice or Reference** the number of the new paper. It becomes the voucher of the new deposit.
3. Under **Rolled Over**, enter less than all that stands if a part comes back to the bank.
4. Enter the interest, and choose **Add It to the New Deposit** or **Pay It into the Bank**.
5. Enter the new due date and the new rate, and press **Send for Approval**.

![Rolling a deposit over](shot:investments-roll-form)

### Reverse a mistake {#investments-reverse needs="investments.register edit"}

What is posted is never edited or deleted. The opposite is posted beside it, whole. The last entry is reversed first.

1. Open the investment and press **Reverse the Last Entry**.
2. Give the reason, and press **Ask for the Reversal**.

{needs="investments.register approve"} The second person opens it and presses **Approve the Reversal**.

An investment's documents cannot be reversed on [Document Enquiry](#accounts/documents): the register and the ledger would no longer agree.

## Stock List {#investments-stocks screen=investments.register}

The companies whose shares are bought, with the units held of each and what they cost.

![The Stock List](shot:investments-stocks-page)

### Add a company {#investments-add-stock needs="investments.register add"}

1. Open [Stock List](#investments/shares) and press **Create Stock**.
2. Enter a **Code** of at most 10 letters and digits, and the **Description**, which is the company's name.
3. Press **Save**.

### Change a company {#investments-edit-stock needs="investments.register edit"}

1. Open [Stock List](#investments/shares) and press the company.
2. Change its description, or make it **Inactive** so that no more of its shares are bought. What is held of it stays.
3. Press **Save**.

```shot investments-register-page
open: #investments
as: accountant
crop: #app-main
```

```shot investments-accounts-dialog
open: #investments
as: accountant
do:
  - click: button "Accounts"
  - wait: button "Change"
crop: modal
```

```shot investments-deposit-form
open: #investments
as: accountant
do:
  - click: button "Money Market"
  - wait: button "Send for Approval"
crop: modal
marks:
  1: button "Send for Approval" | A second person approves it
```

```shot investments-waiting-page
open: #investments
as: approver
do:
  - click: css [data-waiting] button:has-text("MM-1223")
  - wait: button "Approve and Post"
crop: #app-main
height: 900
marks:
  1: button "Reject" | Refuse it with a reason
  2: button "Approve and Post" | It is posted at once
sources:
  - public/js/sections/investments-record.js
```

```shot investments-record-page
open: #investments
as: accountant
do:
  - click: css #app-main tbody tr:has-text("MM-1105"), #app-main button:has-text("MM-1105")
  - wait: button "Roll Over"
crop: #app-main
sources:
  - public/js/sections/investments-record.js
```

```shot investments-roll-form
open: #investments
as: accountant
do:
  - click: css #app-main tbody tr:has-text("MM-1105"), #app-main button:has-text("MM-1105")
  - click: button "Roll Over"
  - wait: button "Send for Approval"
crop: modal
sources:
  - public/js/sections/investments-forms.js
```

```shot investments-stocks-page
open: #investments/shares
as: accountant
crop: #app-main
marks:
  1: button "Create Stock" | Add a company
```
