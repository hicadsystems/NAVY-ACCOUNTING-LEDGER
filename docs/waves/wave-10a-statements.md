# WP10A: balance sheet, surplus and deficit, and the Reports page

Branch `statements`, from the latest `origin/main`. Migration block `10`, only if one is needed. The first part of WP10: investments and Close the Year wait for
answers (C14, A5) and are **not** in it. WP6 (`payroll-link`) works beside you in `src/modules/payroll*`, `contributions` and `members`: leave those to it.
**This package only reads the books. It posts nothing and changes no money rule.**

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md`; the header of `src/modules/ledger/ledger.api.js` and `src/modules/books`; `docs/legacy/accounts.md`, its balance
sheet and surplus parts, with the faults not to copy; `docs/reports/WP2B.md` (balance sheet, surplus, A6 to A8) and `WP3B.md`; the approved demo (`docs/design/demo.html`,
source `76-reports.js`; templates `balance-sheet.hbs`, `surplus-deficit.hbs` in `docs/design/printouts/`).

## 1. Balance Sheet Report

- As at the end of a month, for one fund or all funds together, beside the same month a year before. Grouped by balance sheet line: assets, liabilities, accumulated fund, and the surplus of the
  year so far as its own line (it is not posted until the year is closed).
- **It must balance to the kobo**, and the page says so; if it ever does not, it says by how much, in red, and still shows. Its surplus is the Surplus & Deficit Report's; its totals are the trial balance's.
- Each figure opens the accounts behind it, and each account its history. A main account with no line, or a line with nothing, is shown in words, never left out.
- A column for a time before the books start says so instead of showing noughts.
- Members' accounts come as one figure for their main account, with the members behind it 25 a page.

## 2. Surplus & Deficit Report

Income and expenses (classes 4 and 5) by month or for the year so far, one fund or all, beside the same time a year before; surplus or deficit named in words. Figures open as above.

## 3. Reports

The page that lists every report of the system, as in the demo, with search. Only reports whose page is built are listed, each opening on the right tab; each package that adds one adds its line in one list, with a comment at the place of those to come. A person sees only what they may open.

## 4. Printouts and Excel

Both statements, from the approved templates: A4, the fund's name, "as at", who printed it and when, a negative in brackets, signature lines Prepared, Checked, Approved. Excel amounts as text, as the trial balance does. The heading and signatures are kept in one place (A9 is not answered).

## 5. Rules

- All sums in the database in exact decimals or in kobo by the money helper; every read of one statement at one moment. Reading goes through `ledger.api.js`; add a function there if one is missing, reading only.
- Privilege screen `reports.statements` (view); all funds together only for those who may work in every fund shown.
- Menu: Reports, at the place `nav.js` keeps under Period and Reports. Old names in Search Screens (Balance Sheet Report, Surplus & Deficit Report, with their old spellings).
- Working choices A6, A7, A8 and A9: the demo's, each in one place, listed in the report.

## 6. Tests

- Figures by hand: several funds and months, an overdrawn asset, a loss, an account that changed sign, a reversal in a later month, opening balances, members' accounts, a year before with nothing, the first month of a year.
- For every fund and month of the demo books: assets equal liabilities and funds; the surplus agrees between the two statements and with the trial balance.
- 200,000 lines and 30,000 member accounts: each page under a second. Show timings.
- Every route refused without its privilege, and for a fund the person may not see. A walkthrough of its own, light and dark, 1440 and 390 px, well inside 5 minutes, five times under load. All earlier ones pass; a failure is traced, never just run again.

## Finish

A guide chapter with pictures, `docs/reports/WP10A.md` (done, checks with output, working choices, not verified). Commit and push often. One message to the administrator when done or truly blocked, then stop.
