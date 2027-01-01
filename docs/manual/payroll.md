---
title: Payroll
summary: Take a month in from payroll, check it, have it approved and posted, and put it right when payroll changes it.
order: 45
module: payroll
---

**Payroll** brings each month's deductions from payroll into the books. Payroll is only read: nothing here changes it. Its pages are **Months** and **Pay Codes**.

A class has one month. Some of its amounts come from IPPIS and the others from the Navy. Payroll itself says which, for each pay code:

- **From IPPIS** is **Yes**: the amount IPPIS has is the one that counts.
- Anything else: the amount the Navy has is the one that counts.

If payroll also has the deduction in the other place, that line is not posted. It is listed under **Left Out** with the reason, so nothing is posted twice and nothing is lost.

One month can post to several funds, so these pages do not depend on the fund in the top bar.

A month goes through these steps:

1. Payroll publishes it.
2. One person takes it in and checks it. Nothing is posted yet.
3. That person sends it for approval.
4. A second person approves it, and every fund of the month is posted at once.

## Months {#payroll-months screen=payroll.months}

The page has one box for each class, for the month you choose. A box says how the month stands, what is in it for the ledger, and how much of that comes from the Navy and how much from IPPIS.

![The months of payroll](shot:payroll-months-page)

| Status | What it means |
|---|---|
| No status | Nobody has looked at payroll for this month yet. Press **Look at Payroll** |
| **Not Published** | Payroll has not published the month for this class |
| **Not Ready** | Payroll published it, and it cannot be read yet. The line below says why |
| **Ready to Take In** | It can be taken in |
| **Being Checked** | It was taken in. Nothing is posted |
| **Waiting for Approval** | A second person must approve it |
| **Posted** | It is in the books |
| **Changed by Payroll** or **Withdrawn by Payroll** | Payroll changed it after it was taken in. Open it to see the difference |

Payroll is looked at every day. The line under the boxes says when it was last looked at.

### Print where the months stand {#payroll-print-months}

Choose the month and press **Print List**. It has every class, how its month stands, and what comes from the Navy and from IPPIS.

### Take a month in {#payroll-take-in needs="payroll.months add"}

1. Open [Months](#payroll/months) and choose the **Month**.
2. If the class is not **Ready to Take In** and payroll has just published it, press **Look at Payroll**.
3. Press the box of the class.
4. Read what will be taken in, and press **Take In**. A large class takes up to a minute.

![Taking a month in](shot:payroll-take-in)

The month opens when it is in. If payroll cannot be read, a message says why and nothing is taken in. Try again later.

A month can be taken in only once. If someone took it in already, that one opens.

### When there are no IPPIS lines yet {#payroll-no-ippis needs="payroll.months add"}

If some of a class's pay codes come from IPPIS and payroll has no IPPIS line for the month, the box says **No IPPIS lines yet**, and you are told before the month is taken in.

1. To wait for them, press **Wait**. Nothing is taken in.
2. To go on, press **Take In Without IPPIS**. What comes from IPPIS is added later: see [Add lines that came later](#payroll-supplement).

## One Month {#payroll-one-month screen=payroll.months}

Press a month to open it. The figures at the top say how many lines came, what will be posted or was, and what is left out. They also say how much comes from the Navy and how much from IPPIS. **From Payroll** compares the net pay and the number of staff with what payroll published.

![A month that is posted](shot:payroll-month-page)

| Tab | What it lists |
|---|---|
| **Matched** | Lines that belong to a member and to a fund |
| **Unmatched** | Lines whose service number no member has |
| **Short**, **Over**, **Missing** | Members who gave less, more or nothing, against [Pay Per-Rank](#contributions/rates) |
| **Collected Twice** | In a fund collected once a year: members something came from in this month and in another month of the year |
| **Not Due** | In a fund collected once a year: members something came from who are not due in this month, each with why |
| **Unknown Codes** | Pay codes nobody has matched to a fund |
| **Left Out** | Other lines that are not posted, each with why |
| **By Pay Code** | What the lines of each pay code come to. **Print Summary** has it too |
| **Posting** | What will be posted in each fund, or was |

Each line says whether it is from the **Navy** or **IPPIS**. To see one of them only, choose it under **From**.

Only matched lines are posted. The others stop nothing: they are shown, and they are counted.

### Check a month {#payroll-check-month needs="payroll.months add"}

1. Open **Unknown Codes**. If there are any, match them on [Pay Codes](#payroll/codes), then come back and press **Match Again**.
2. Open **Unmatched**. A number may belong to a member the ledger has not read yet. Read the members on [Refresh From Payroll](#members/refresh), then press **Match Again**.
3. Open **Short**, **Over** and **Missing**. What payroll took is what is posted. A mistake is corrected in payroll.
4. If a note says that lines are missing where payroll says they come from, press **See Them**. The Navy has the deduction and IPPIS does not, or the other way round. Ask payroll which is right. Nothing is posted for them until payroll is corrected and the month is taken in again.
5. Open **Posting** and read what each fund will be posted. The money goes into the fund's **NHQ Trustee Account** on Fund Type, and each member is credited: a contribution on the contribution account, a loan repayment on the loan account. The bank account does not move until the money is transferred to it by a journal.

To start again, press **Discard**. Nothing was posted, and the month can be taken in again.

### When members are collected from twice in a year {#payroll-collected-twice}

NAVIP and the Dependant Fund are collected [once a year](#contributions-once-a-year). If payroll leaves the pay code active, the same members are deducted again the next month. The month then says so at its top, such as **1,204 members have been collected from already in June 2027**, and opens on **Collected Twice**.

1. Read who they are, and the other month of each.
2. Ask payroll whether the second deduction is right. If it is not, press **Discard** or **Reject**, and take the month in again when payroll has corrected it.
3. If the money was really deducted, go on. It is not held out: it is posted to each member's account.

The person who approves is told again before anything is posted.

### When more is deducted than a member owes {#payroll-above-owed}

A month with loan repayments says at its top when payroll deducted more for loans than the members owe, with the fund, the amount and how many members. Nothing stops the month, and no money is left out.

1. Press **See Them** in the note. Each member is listed with what was deducted and what is owed.
2. Ask payroll to end the deduction if the loan is repaid.
3. If the money was really deducted, go on. It is posted, and what is above stands in credit on the member's loan account. It goes to their next loan, or is given back with [Loan Refund](#loans/refunds).

The person who approves is told the amount again before anything is posted.

### Enter the IPPIS total {#payroll-ippis-total needs="payroll.months add"}

The total on the schedule IPPIS sends may be entered, to compare it with the IPPIS lines of the month. It is asked for only when the month has IPPIS lines. It is optional: a month without it says **Not entered** and can still be sent. People an IPPIS import skipped show only against the schedule, so enter it when you have it.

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

### Add lines that came later {#payroll-supplement needs="payroll.months edit"}

Lines can still be posted after the month was: when a pay code or a member becomes known, or when the IPPIS lines come late.

1. {needs="payroll.months add"} Open the month. If a pay code or a member is known now, press **Match Again**.
2. {needs="payroll.months add"} If payroll has new lines, press **Compare With Payroll**, then **Take In the New Lines**. The button is there only when nothing that was posted has changed.
3. Under **Lines to Post Now**, press **Send Supplement for Approval**.

A second person approves the supplement: not the one who took the new lines in or sent them. What was posted before does not change.

### See what payroll changed {#payroll-changed-month}

Every posted month is compared with payroll each day. When it differs, the month says **Changed by Payroll** and lists each line as it was taken in and as payroll has it now. It says so too when payroll changed whether a pay code comes from IPPIS, and the amount now comes from the other place.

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

A month is not reversed while loan money it brought stands refunded. The message names the refund: reverse it on [Loan Refund](#loans-reverse-refund) first.

Months posted before 30 December 2026 were two for each class, one from the Navy and one from IPPIS. They stay as they were posted. To take such a month in again, reverse each of them first.

### Print a month {#payroll-print-month}

1. Open the month and press **Print Summary** for the Payroll Posting Summary.
2. For every line in Excel, press **Download Excel**.
3. For the unmatched lines alone, open **Unmatched** and press **Print** or **Excel**. For the discrepancy, do the same under **Short**, **Over** or **Missing**.

## Pay Codes {#payroll-codes screen=payroll.codes}

Each deduction in payroll has a pay code. This page says what each code is to the ledger: a contribution to a fund, a loan repayment to a fund, or not for the ledger. A code is matched once, whether its amounts come from the Navy or from IPPIS.

![The pay codes](shot:payroll-codes-page)

**From IPPIS** is payroll's own word. With **Yes** the amount is taken from IPPIS. Every other code comes from the Navy. **By Class** means the classes do not all say the same: press the code to see each class. It is changed in payroll, not here.

Payroll has many codes that are not in use. The page leaves them out, unless one is matched or a month taken in has money for it. Such a code says **Inactive in payroll now**. That is no fault: payroll makes some codes, such as NAVIP, active only for the month they are collected. What was collected is posted whatever the code says now.

A code nobody has matched stops nothing. Its lines are left out, and the page shows how many there are and what they come to.

A loan repayment is posted to the member's loan account when the month is approved, and [Loan Repayment](#loans/repayments) shows it. Lines of a month that was taken in before loans were in the ledger wait under **Left Out** as **Waiting for Loans**. Press **Match Again** on that month, and they can be posted as [a supplement](#payroll-supplement).

### Print the pay codes {#payroll-print-codes}

Choose the tab, and search if you need to, then press **Print List**. It has every code of that list. The inactive ones are on it only while the page shows them.

### Match a pay code {#payroll-match-code needs="payroll.codes edit"}

1. Open [Pay Codes](#payroll/codes) and press the code. To match one before the month it is collected in, press **Show Inactive Codes** first if it is not listed.
2. Under **Belongs To**, press **Match**. To match it differently from a later month, press **Change**.
3. Choose **What Is It?** and the **Fund**. For a code nobody has matched, one is proposed from its first two letters: a contribution for PR, a loan repayment for PL, not for the ledger for BP, BT, PT and FP. Choose another when it is something else: not every PR code belongs to a fund. For a contribution, say whether it is arrears. That is proposed from the name, such as **NAVIP ARREARS**. Only a fund that takes contributions can be chosen for a contribution, and only one that gives loans for a loan repayment.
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
  - click: css [data-class="1"]
  - wait: button "Take In"
crop: modal
marks:
  1: button "Take In" | Reads the month. Nothing is posted
```

```shot payroll-month-page
open: #payroll/months
as: accountant
do:
  - click: css [data-class="4"]
  - wait: heading "RATE B, December 2026"
crop: #app-main
height: 900
sources:
  - public/js/sections/payroll-month.js
```

```shot payroll-month-waiting
open: #payroll/months
as: approver
do:
  - click: css [data-class="2"]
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
  - click: css [data-class="5"]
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
  - click: button "Match"
  - wait: button "Send for Approval"
crop: modal
marks:
  1: button "Send for Approval" | A second person approves it
```
