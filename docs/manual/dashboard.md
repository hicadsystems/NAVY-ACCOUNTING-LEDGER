---
title: Dashboard
summary: The first page after you sign in, with the figures of the fund you work in.
order: 10
module: dashboard
---

The Dashboard is the first page after you sign in.

## The Dashboard {#dashboard-home-page screen=dashboard.home}

The Dashboard shows the fund you work in: its cash, what it holds for members or has lent them, its surplus this year (a deficit has a minus), and what is waiting for a second person. The surplus and the loans are shown only to people who may see the Balance Sheet and the Surplus and Deficit. Under the figures is what waits for approval, what still stops the month from being closed, and the documents posted last. If the fund is collected once a year and nothing has come yet, a line says so from the month it usually comes from. Someone who works in loans and not in the books sees what is owed on loans, what is approved and not paid, and what waits, in their place. Deposits that fall due within 30 days are listed too, if your role may open the [Investment Register](#investments). The balances are checked against the journal every night: the line under Month End Processing says when that was done last and whether they agreed. Month End Processing checks this month's again when you open it. A person whose role has no accounting page sees **Nothing for Your Role Yet**.

![The Dashboard](shot:dashboard-overview)

### Open the Dashboard {#dashboard-open}

1. On a desktop, press **Dashboard** in the sidebar. You can also press the crest at the top of the sidebar.
2. On a phone, press **Home** at the bottom of the screen.

### Go from a figure to what is behind it {#dashboard-figures needs="accounts.documents view"}

1. {needs="accounts.trial view"} Press **Cash at Bank and Trustee** to open the Trial Balance.
2. {needs="accounts.yearend view"} If it is shown, press **Surplus This Year** to open Year End Processing.
3. Press **Waiting for Approval** to list what needs a second person. When documents and other things wait together, the figure does not open: press them in the list under it.
4. Press a document under the figures to open it.
5. {needs="loans.register view"} Press **Loans to Members** to list the loans that are being repaid.
6. {needs="investments.register view"} Press a deposit under **Deposits Due Within 30 Days** to open it.

If the page says **Open Balance Is Not Loaded**, the fund's books have not been started. See [Open Balance](#accounts/opening).

```shot dashboard-overview
open: #dashboard
as: accountant
crop: #app-main
```
