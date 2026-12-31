---
title: Contribution
summary: See what each member should give, every month or once a year, and what came, find what does not agree, and set the amount of each rank.
order: 40
module: contributions
---

**Contribution** compares two things for the fund you work in: what each member should give, which depends on the rank, and what payroll brought. A fund is collected **every month** or **once a year**. Its pages are **Contribution Generated**, **Discrepancy** and **Pay Per-Rank**.

Contributions come from payroll. They are not typed or uploaded here. If the fund takes no contributions, the pages say so: choose another fund in the top bar.

Each fund says who is due in it, and a line under the page's title tells you which:

- **Every active member** is due.
- **Those payroll sends** are due from the first month payroll sends a contribution for them, or from the first year in a fund collected once a year. A member payroll never sent is not listed. One it sent and then stopped is **Missing**. Until payroll sends the first contribution, the list is empty.

The fund's own settings are **Who Is Due** and **Contributions Are Collected** on [Fund Type](#accounts/funds).

## A fund collected once a year {#contributions-once-a-year}

NAVIP and the Dependant Fund are collected once a year. The month is not fixed and nobody sets it: each class is collected in the month its money comes in, each fund by itself.

- **Before the money comes**, nobody is due and nobody is missing. The page says that the fund has not been collected yet in the year. From the month it usually comes from, the Dashboard says so too.
- **In the month it comes**, everyone of the class who is due is compared with the amount of their rank in that month. All the months of the year count, so a member left out in June and deducted in July is put right by July.
- **After it**, nobody is due again until the next year. What still comes from a member who had not paid says **Counts for the Year**.
- **Whoever is collected from in two months of the year** is shown first, on the payroll month and here. The money is not held out: payroll deducted it. What is wrong is put right in payroll.
- **Arrears** are posted and shown. They are not set against the amount, and never make a month the collection.

If only a few of a class have something in a month, that is not taken for the collection of the class. The page says how many, and nobody else is said to be missing.

## Contribution Generated {#contributions-monthly screen=contributions.monthly}

The page lists every member who should give for the month, with what was expected, what came and the difference.

![The contributions of a month](shot:contributions-monthly-page)

| Status | What it means |
|---|---|
| **Matched** | What came is what was expected |
| **Short** | Less came than was expected |
| **Over** | More came than was expected |
| **Missing** | The member's class was taken in, and nothing came for this member |
| **Not Taken Yet** | Payroll has not brought the member's class for this month |

A fund collected once a year has these too:

| Status | What it means |
|---|---|
| **Collected Twice** | Something came from the member in this month and in another month of the year |
| **Counts for the Year** | The class was collected in another month, and this counts for it |
| **On Its Own** | Something came, and the class is not collected yet |
| **Arrears** | Only arrears came from the member in this month |

Its list shows what came in the month beside what came in the whole year. The whole year is what is compared with the amount.

The figures at the top count only the classes payroll has brought. A line above the list says how many members were left out because their rank has no amount.

### Look at a month {#contributions-see-month}

1. Open [Contribution Generated](#contributions/monthly) and choose the **Month**.
2. Press a tab, such as **Missing**, to see one status only.
3. {needs="members.register view"} Press a member to see all their months.

### Print the list {#contributions-print-month}

1. Choose the month and the status you want on paper.
2. Press **Print List**. For what does not agree alone, press **Print Discrepancy Report**.

A list longer than 8,000 members is not printed in one piece. Choose a status first.

## Discrepancy {#contributions-discrepancy screen=contributions.monthly}

This page lists only what needs a look: what is short, over or missing, and what matches but is not the same as the month before. In a fund collected once a year, that is the collection before. It lists whoever was collected from twice first. **What Is Different** says why each one is there.

![The discrepancies of a month](shot:contributions-discrepancy-page)

### Work through the discrepancies {#contributions-check-discrepancies}

1. Open [Discrepancy](#contributions/discrepancies) and choose the **Month**.
2. Read **What Is Different**. **Less than the amount for the rank** often means a promotion that payroll has not followed yet.
3. Press **Print List** to take the list to payroll. A mistake is corrected there.

## Pay Per-Rank {#contributions-rates screen=contributions.rates}

This page holds the amount each rank gives the fund, each month or each year. Amounts are entered as a whole list, for a month and all the months after it. Approved amounts are never changed, so a past month always keeps the amounts it had.

![The amounts of each rank](shot:contributions-rates-page)

### Enter new amounts {#contributions-add-rates needs="contributions.rates add"}

1. Open [Pay Per-Rank](#contributions/rates) and press **Create Pay Per-Rank**. The form starts with the amounts in force.
2. Choose the month in **Takes Effect From**. It cannot be a closed month. In a fund collected once a year, the amounts of the month the class is collected in apply. Enter them before that month is closed.
3. Change the amounts. Every rank needs one, above zero. **Contract** and **Retired** are optional: left blank, none is due from them. A member who has left is never due.
4. Press **Send for Approval**.

![New amounts for each rank](shot:contributions-rates-form)

Only one list can wait at a time. While one waits, **Create Pay Per-Rank** is not shown.

### Approve new amounts {#contributions-approve-rates needs="contributions.rates approve"}

1. Press **See Them**. Each new amount stands beside the one before it.
2. Compare them with the paper that orders the change.
3. Press **Approve** and confirm who you are. To send them back, press **Reject** and give the reason.

You cannot approve amounts you entered.

### Print the amounts {#contributions-print-rates}

1. Press **Print** for the amounts in force. While none are in force, it prints those waiting for approval, and the paper says **NOT YET APPROVED**.
2. For others, press them under **All Sets of Amounts**, then press **Print**.

```shot contributions-monthly-page
open: #contributions/monthly
as: accountant
crop: #app-main
height: 860
marks:
  1: tab "Matched" | One status only
```

```shot contributions-discrepancy-page
open: #contributions/discrepancies
as: accountant
crop: #app-main
marks:
  1: button "Print List" | The report as a PDF
```

```shot contributions-rates-page
open: #contributions/rates
as: approver
crop: #app-main
height: 640
marks:
  1: button "See Them" | The new amounts beside the old
  2: button "Reject" | Send them back with a reason
  3: button "Approve" | They take effect from their month
```

```shot contributions-rates-form
open: #contributions/rates
as: accountant
session: own
do:
  - desktop click: css #fund-box button
  - phone click: button "Change Fund"
  - click: text "Dependant Fund"
  - wait: text "Now working in Dependant Fund"
  - go: #contributions/rates
  - click: button "Create Pay Per-Rank"
  - wait: button "Send for Approval"
crop: modal
marks:
  1: button "Send for Approval" | A second person approves them
```
