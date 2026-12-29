---
title: Payroll
summary: Take a month in from payroll, check it, have it approved and posted, and put it right when payroll changes it.
order: 45
module: payroll
---

**Payroll** brings each month's deductions from payroll into the books. Payroll is only read: nothing here changes it. Its pages are **Months** and **Pay Codes**.

A month is one class, from one source. The sources are **Navy Payroll** and **IPPIS**, and they are kept apart. One month can post to several funds, so these pages do not depend on the fund in the top bar.

A month goes through these steps:

1. Payroll publishes it.
2. One person takes it in and checks it. Nothing is posted yet.
3. That person sends it for approval.
4. A second person approves it, and every fund of the month is posted at once.

## Months {#payroll-months screen=payroll.months}

The page shows every class for the month you choose, with **Navy Payroll** and **IPPIS** side by side.

![The months of payroll](shot:payroll-months-page)

| Status | What it means |
|---|---|
| **Not Published** | Payroll has not published the month for this class |
| **Not Ready** | Payroll published it, and it cannot be read yet. The line below says why |
| **Ready to Take In** | It can be taken in |
| **Being Checked** | It was taken in. Nothing is posted |
| **Waiting for Approval** | A second person must approve it |
| **Posted** | It is in the books |
| **Changed by Payroll** or **Withdrawn by Payroll** | Payroll changed it after it was taken in. Open it to see the difference |

Payroll is looked at every day. The line under the list says when it was last looked at.

### Take a month in {#payroll-take-in needs="payroll.months add"}

1. Open [Months](#payroll/months) and choose the **Month**.
2. If the class is not **Ready to Take In** and payroll has just published it, press **Look at Payroll**.
3. Press the class under **Navy Payroll** or **IPPIS**.
4. Read what will be taken in, and press **Take In**. A large class takes up to a minute.

![Taking a month in](shot:payroll-take-in)

The month opens when it is in. If payroll cannot be read, a message says why and nothing is taken in. Try again later.

A month can be taken in only once. If someone took it in already, that one opens.

## One Month {#payroll-one-month screen=payroll.months}

Press a month to open it. The figures at the top say how many lines came, what will be posted or was, and what is left out. **From Payroll** compares the net pay and the number of staff with what payroll published.

![A month that is posted](shot:payroll-month-page)

| Tab | What it lists |
|---|---|
| **Matched** | Lines that belong to a member and to a fund |
| **Unmatched** | Lines whose service number no member has |
| **Short**, **Over**, **Missing** | Members who gave less, more or nothing, against [Pay Per-Rank](#contributions/rates) |
| **Unknown Codes** | Pay codes nobody has matched to a fund |
| **Left Out** | Other lines that are not posted, each with why |
| **By Pay Code** | What the lines of each pay code come to. **Print Summary** has it too |
| **Posting** | What will be posted in each fund, or was |

Only matched lines are posted. The others stop nothing: they are shown, and they are counted.

### Check a month {#payroll-check-month needs="payroll.months add"}

1. Open **Unknown Codes**. If there are any, match them on [Pay Codes](#payroll/codes), then come back and press **Match Again**.
2. Open **Unmatched**. A number may belong to a member the ledger has not read yet. Read the members on [Refresh From Payroll](#members/refresh), then press **Match Again**.
3. Open **Short**, **Over** and **Missing**. What payroll took is what is posted. A mistake is corrected in payroll.
4. Open **Posting** and read what each fund will be posted.

To start again, press **Discard**. Nothing was posted, and the month can be taken in again.

### Enter the total of an IPPIS month {#payroll-ippis-total needs="payroll.months add"}

The total on the schedule IPPIS sends may be entered, to compare it with the lines. It is optional: a month without it says **Not entered** and can still be sent. People an IPPIS import skipped show only against the schedule, so enter it when you have it.

1. Open the month. Under **IPPIS Total**, press **Enter Total**.
2. Type the total on the schedule, and press **Save**.

The page shows the gap. A gap does not stop the month, and the person who approves it sees it too. To take the total out again, press **Change**, empty it and press **Save**.

### Send a month for approval {#payroll-send-month needs="payroll.months edit"}

1. Open the month and press **Send for Approval**, at the top right.

If payroll changed the month since it was taken in, the button cannot be pressed. Discard the month and take it in again.

### Approve a month {#payroll-approve-month needs="payroll.months approve"}

1. Open the month that is **Waiting for Approval**.
2. Read the notes at the top, then **Posting**. If the month is not the open month of a fund, a note says in which month it will be posted.
3. Press **Approve and Post** and confirm who you are. Every fund is posted together, or none is.

![A month waiting for approval](shot:payroll-month-waiting)

To send it back, press **Reject** and give the reason. You cannot approve a month you took in or sent.

### Post lines that were left out {#payroll-supplement needs="payroll.months edit"}

When a pay code or a member becomes known after the month was posted, its lines can still be posted.

1. {needs="payroll.months add"} Open the month and press **Match Again**.
2. Under **Lines Matched After Posting**, press **Send Supplement for Approval**.

A second person approves the supplement. What was posted before does not change.

### See what payroll changed {#payroll-changed-month}

Every posted month is compared with payroll each day. When it differs, the month says **Changed by Payroll** and lists each line as it was taken in and as payroll has it now.

1. Open the month that says **Changed by Payroll**.
2. Read the lines that differ.
3. {needs="payroll.months add"} To compare it again now, press **Compare With Payroll**.

![What payroll changed](shot:payroll-month-changed)

The books keep what was posted until a person acts.

### Reverse a month {#payroll-reverse-month needs="payroll.months edit"}

A posted month is put right by reversing all of it and taking it in again.

1. Open the month and press **Reverse This Month**.
2. Give the reason, and press **Send Reversal for Approval**.

A second person presses **Approve Reversal**. Every fund of the month is then reversed into its open month. After that, take the month in again from [Months](#payroll/months).

### Print a month {#payroll-print-month}

1. Open the month and press **Print Summary** for the Payroll Posting Summary.
2. For every line in Excel, press **Download Excel**.
3. For the unmatched lines alone, open **Unmatched** and press **Print** or **Excel**. For the discrepancy, do the same under **Short**, **Over** or **Missing**.

## Pay Codes {#payroll-codes screen=payroll.codes}

Each deduction in payroll has a pay code. This page says what each code is to the ledger: a contribution to a fund, a loan repayment to a fund, or not for the ledger. **Navy Payroll** and **IPPIS** are matched apart.

![The pay codes](shot:payroll-codes-page)

**Through IPPIS** is what payroll says of the code: whether IPPIS pays it. **N/A** means payroll does not say.

A code nobody has matched stops nothing. Its lines are left out, and the page shows how many there are and what they come to.

Loan repayments are not posted yet. Their lines wait under **Left Out** as **Waiting for Loans**.

### Match a pay code {#payroll-match-code needs="payroll.codes edit"}

1. Open [Pay Codes](#payroll/codes) and press the code.
2. Under **Navy Payroll** or **IPPIS**, press **Match**. To match it differently from a later month, press **Change**.
3. Choose **What Is It?** and the **Fund**. For a code nobody has matched, one is proposed from its first two letters: a contribution for PR, a loan repayment for PL, not for the ledger for BP, BT, PT and FP. Choose another when it is something else: not every PR code belongs to a fund. Only a fund that takes contributions can be chosen for a contribution, and only one that gives loans for a loan repayment.
4. Choose the month it starts **From**, and press **Send for Approval**.

![Matching a pay code](shot:payroll-code-form)

Months already posted do not change.

### Approve a pay code {#payroll-approve-code needs="payroll.codes approve"}

1. Open [Pay Codes](#payroll/codes) and press the tab **Waiting for Approval**.
2. Press the code and read what it will be.
3. Press **Approve** and confirm who you are. To send it back, press **Reject** and give the reason.

You cannot approve a pay code you entered. After it is approved, press **Match Again** on a month to use it.

```shot payroll-months-page
open: #payroll/months
as: accountant
crop: #app-main
marks:
  1: button "Look at Payroll" | Ask payroll what it has now
```

```shot payroll-take-in
open: #payroll/months
as: accountant
do:
  - click: css [data-class="1"] [data-source="navy"]
  - wait: button "Take In"
crop: modal
marks:
  1: button "Take In" | Reads the month. Nothing is posted
```

```shot payroll-month-page
open: #payroll/months
as: accountant
do:
  - click: css [data-class="4"] [data-source="navy"]
  - wait: heading "Navy Payroll, RATE B, December 2026"
crop: #app-main
height: 900
sources:
  - public/js/sections/payroll-month.js
```

```shot payroll-month-waiting
open: #payroll/months
as: approver
do:
  - click: css [data-class="2"] [data-source="ippis"]
  - wait: button "Approve and Post"
crop: #app-main
height: 900
marks:
  1: button "Reject" | Send it back with a reason
  2: button "Approve and Post" | Every fund is posted together
sources:
  - public/js/sections/payroll-month.js
```

```shot payroll-month-changed
open: #payroll/months
as: accountant
do:
  - click: css [data-class="5"] [data-source="navy"]
  - wait: heading "Changed by Payroll"
crop: #app-main
height: 700
sources:
  - public/js/sections/payroll-month.js
```

```shot payroll-codes-page
open: #payroll/codes
as: accountant
crop: #app-main
```

```shot payroll-code-form
open: #payroll/codes
as: accountant
do:
  - click: css #app-main tbody tr:has-text("PR409"), #app-main button:has-text("PR409")
  - click: button "Match for Navy Payroll"
  - wait: button "Send for Approval"
crop: modal
marks:
  1: button "Send for Approval" | A second person approves it
```
