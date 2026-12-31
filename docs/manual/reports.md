---
title: Reports
summary: Find any report in one place, and read, print and check the balance sheet and the surplus or deficit of a fund.
order: 90
module: reports
---

**Reports** lists every report of the system. Two of them are the statements of a fund: the **Balance Sheet Report** and the **Surplus & Deficit Report**. They only read the books. Nothing you press on them changes an amount.

## Reports {#reports-list}

The page shows the reports your role may open, in groups. A report you do not see is one your role may not open.

![Every report in one place](shot:reports-list-page)

### Find a report {#reports-find}

1. Open [Reports](#reports).
2. Type a part of its name in **Search reports**, or what it shows, such as **vouchers**.
3. Press the report. Its page opens on the right tab.

You can also press `Ctrl` and `K` on any page and type the report's name. The names of the old system are found too.

## Balance Sheet Report {#reports-balance-sheet screen=reports.statements}

What the fund owns and owes at the end of a month, beside the same month a year before. The lines are the balance sheet lines of the chart, in three parts: **Assets**, **Liabilities**, and **Accumulated Fund and Surplus**.

![The balance sheet of a fund](shot:reports-balance-sheet-page)

| What you read | What it means |
|---|---|
| An amount in brackets | It is on the other side. A bank account in brackets is overdrawn |
| **Surplus / (Deficit) for the Year** | Income less expenses from January to the month. It is not in the accumulated fund until the year is closed; then the line says **Closed**, and the surplus is counted in the accumulated fund |
| **Surplus / (Deficit) of Earlier Years, Not Yet Closed** | The same for the years before, while they are not closed. The line shows only when there is one |
| **Nothing** | Nothing was ever posted there |
| **Not started** | The books of the fund start after that month, so there is nothing to compare with |

The line under the table says whether the sheet balances. If it says in red **The balance sheet does not balance**, it also says by how much. Do not sign it, and tell the administrator.

### Read the balance sheet {#reports-read-sheet needs="reports.statements view"}

1. Open [Balance Sheet Report](#reports/balance-sheet).
2. Choose the **Period**. The sheet is as at the end of that month.
3. Choose the **Fund**. Another fund becomes the one you work in. **All Funds Together** adds up every fund, and is offered only to a person who may work in all of them.
4. Read the lines under the table. They say which funds had not started, and which are still in an earlier month.

### See what makes a figure {#reports-see-accounts needs="reports.statements view"}

1. Press a line that has an arrow. The accounts behind it open, with the same two columns, and their total is the figure.
2. {needs="accounts.history view"} Press **History** to see every posting on an account. For all funds together, the history opens in the account's own fund.
3. Members' accounts are one row. Press **Members** to see the members behind it, 25 on a page.

![The accounts behind a figure](shot:reports-accounts-dialog)

## Surplus & Deficit Report {#reports-surplus screen=reports.statements}

The income and the expenses of a fund, and which is the larger. **Surplus** means that more came in than was spent. **Deficit** means that more was spent, and the amount is in brackets.

![Income, expenses and the surplus](shot:reports-surplus-page)

### Read the surplus or deficit {#reports-read-surplus needs="reports.statements view"}

1. Open [Surplus & Deficit Report](#reports/surplus).
2. In **Show**, choose **Year to Date** for January to the month, or **One Month** for the month alone.
3. Choose the **Period** and the **Fund**.
4. Press a line to see the accounts behind it.

For the year to date, the surplus is the same as **Surplus / (Deficit) for the Year** on the balance sheet of that month.

A year that is closed still shows its income and expenses here, whenever you open or print it: the document that closed it is left out.

### Print a statement or take it to Excel {#reports-print needs="reports.statements view"}

1. Choose the month and the fund as you want them on paper.
2. Press **Print**. The paper has lines to sign: **Prepared By**, **Checked By** and **Approved By**.
3. For a spreadsheet, press **Download Excel**. The file says which fund and month it is, who made it and when. Amounts are written as text, so that no kobo is lost.

A month that is still open can change until it is closed. Print the statement to be signed after [Month End Processing](#accounts/month-end).

```shot reports-list-page
open: #reports
as: admin
marks:
  1: searchbox | Finds a report by its name or by what it shows
  2: link "Balance Sheet Report Assets, liabilities and funds, against the year before" | A report: press it to open its page
```

```shot reports-balance-sheet-page
open: #reports/balance-sheet
as: accountant
marks:
  1: css .custom-dropdown-wrapper[name="upTo"] | The month the sheet is for
  2: css .custom-dropdown-wrapper[name="fund"] | One fund, or all of them together
  3: button "Print" | The sheet on paper, to be signed
```

```shot reports-accounts-dialog
open: #reports/balance-sheet
as: accountant
crop: modal
do:
  click: css [data-line="surplus"]
  wait: text "NAVIP · the accounts that make the figure"
sources:
  public/js/sections/reports-accounts.js
```

```shot reports-surplus-page
open: #reports/surplus
as: accountant
marks:
  1: css .custom-dropdown-wrapper[name="mode"] | The year so far, or one month
  2: css .custom-dropdown-wrapper[name="upTo"] | The month, or the last month of the year so far
```
