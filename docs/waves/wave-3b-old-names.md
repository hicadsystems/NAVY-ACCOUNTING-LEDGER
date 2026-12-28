# WP3B: the old system's names and order in the demo

Branch `design-old-names`, from the latest `origin/main`. Only `docs/design/` and `docs/reports/WP3B.md` change. WP3 (school) works
beside you: leave `42-school.js`, the school data, sums and printouts, and the School entry of the menu to it.

## What the owner asked (28/12/2026)

A person who used the old system must find their way in the new one at once. **Our design stays**: the side menu, the tab strips, the
lists, the dialogs, colours and spacing. No menu that drops down, no separate School menu. **What changes is naming and order.**

Read `docs/legacy/screens.md` and its pictures, the page of `docs/legacy/` for each module, `docs/PLAN.md` section 3,
`docs/design/README.md` and `components.md`.

## 1. Menu and tabs

| Now | Becomes |
| --- | --- |
| Accounts | Document Processing: Document Enquiry (now Documents), Chart of Account, Account History, Trial Balance, Fund Type (now Funds) |
| Month-End, Year-End, Opening Balances (tabs of Accounts) | A module of their own, **Period Processing**: Open Balance, Month End Processing, Year End Processing |
| Members | Personnel: Active Personnel, In-Active Personnel (the list's own tabs), Refresh From Payroll |
| Contributions | Contribution; its Rates tab is Pay Per-Rank |
| Loans, Claims | Loan Processing, Claim Processing; tabs by the old page names (Loan Type, Loan Per Rank, Loan Repayment, and so on) |
| NAVIP, Investments, Reports, Static Tables | The old headings: Navip, Investment Register, Reports, Static Table |

Order: Dashboard, Document Processing, Personnel, Contribution, Payroll, Loan Processing, Claim Processing, Navip, Investment
Register, School, Period Processing, Reports, Static Table, System Administration. The old menu's own order is not known (it is in
the old database), so keep names, order and grouping in **one list**, easy to change when it comes, and say so in the report.

Payroll and Refresh From Payroll are new and keep their names. The person is "Personnel" on menus, headings and buttons; the sentence
may still say "member" where it means a member of a fund. Routes and privilege ids stay as they are: only labels move.

## 2. Jobs keep their old names

Every old job has a visible place with its old name: the button, dialog title or list tab where it is now done. Document Capture is
the title of the receipt, payment and journal dialogs; Document Reversal the title of the reversal; Loan Application the button and
dialog; Approve Loan, Batch Approval, Loan Enquiry, Loan Reversal, Claim Application, Claim Approval, Claim Reversal likewise. A job
the owner agreed not to carry stays out. **Search Screens finds each page and job by its old name**, with the usual spelling mistakes of
the old system too, and opens it on the right tab or dialog.

## 3. Fields and columns

In each form and list, the old fields come first, with the old names in the old order; fields that are new follow. Same for columns.
Correct spelling and capitals (Receipt, Personnel, Due Date, Surname), and write out what is not a word (Service Number, not Svc). An
old field that is gone (payroll holds it now, or the ledger works it out) is listed in the report with the reason. Printouts keep
the headings of the old printouts.

## 4. Checks

A table in the report: every old page of `screens.md` except School, where its job is now, its name there, and any difference left,
with the reason. The walkthroughs check the menu, the order, and that each old name finds its page in Search Screens. All other
walkthroughs pass; `check-data.js` and `npm run check` are clean; light and dark, 1440 and 390 px, with no label cut off on a phone.

One message to the administrator when done or truly blocked, then stop.
