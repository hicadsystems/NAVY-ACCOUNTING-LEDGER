# WP4N: the approved names, menu, tabs and sign-in page in the app

Branch `app-names`, from `main`. No pull request. No migration, no new dependency. Routes, privilege ids, rules and
money are unchanged. `public/js/core/choices.js` is not touched.

## What changed

**Names and order** (as the design demo's `MENU`)

- The menu: Dashboard, Document Processing, Period Processing, Static Table, System Administration, under the
  demo's headings. `public/js/core/nav.js` holds names, order and grouping in one list, with a comment at the place
  of each module not built yet.
- Period Processing is a module of its own: Open Balance, Month End Processing, Year End Processing. Addresses and
  privilege ids are as before (`#accounts/opening` and the rest).
- Page titles, buttons, dialog titles, list tabs, fields and columns of the built screens. Old fields come first, in
  the old order.
- The screen names in Manage Roles, the audit trail's words, the dashboard, the printouts, their file names and the
  template for opening balances. The chart list's server answer now carries the main account, balance sheet and sub
  type, for the new columns.
- The User Guide's words, and its pictures retaken.
- **Search Screens** finds each built page and job by its old name and old misspellings (`public/js/shell/old-names.js`),
  and opens the right tab or dialog. A job a role may not do is not offered to it.

**Menu and tabs**

- The side menu keeps its scroll place from page to page and shows the open line.
- A page's own tabs bring the open one to the middle of a row that overflows.

**Sign-in page**

- The waves are gone. In their place is the demo's sea chart at the approved strengths: depth lines, compass and
  courses stand still; three small ships move slowly. Sun, moon glow and stars stay. Reduced motion: nothing moves.
- The `--login-wave-*` and `--login-crest` tokens are removed.

**A fault found and fixed**: Create Chart of Account, Create Main Account and Create Fund Type chosen in Search
Screens failed to open (the form was asked for before the page had finished setting up). The new walk-through
covers it.

## Checks

On the final code. `tests/e2e/names-walkthrough.js` is new: the menu's names and order, the names in Manage Roles,
the printouts' file names, every old name in Search Screens, tabs at 390 px, the menu's scroll, and the sign-in
page's five views at 1440 and 390 px, light and dark.

```
npm test            tests 58, pass 58, fail 0, skipped 0
npm run test:db     tests 75, pass 72, fail 0, skipped 3
npm run check       check: 779 files, no problems
npm run guide:check 6 chapters, 31 sections, 67 tasks, 41 pictures

names               158 passed, 0 failed     128.5 s
ledger               88 passed, 0 failed      28.1 s
demo                 56 passed, 0 failed      28 s
static-tables       713 passed, 0 failed      43.3 s
system-admin        326 passed, 0 failed      62.9 s
access              222 passed, 0 failed      78.6 s
profile             175 passed, 0 failed      46.5 s
security            259 passed, 0 failed     137.9 s
installable         PASSED                    27 s
```

The 3 skipped database tests are in `tests/db/backup.test.js`: this machine has no MariaDB client.

Sign-in text contrast, lowest over every view that shares the canvas (sign in, forgotten password, two-step code,
first password, authenticator), with the ships at 16 places: light 4.70:1, dark 5.12:1. Stars of one pixel are left
out of the measurement.

Screenshots of the app and the demo were looked at side by side: the main pages (light and dark, 1440 and 390 px
between them), the dialogs Document Capture, Create Chart of Account, Create Fund Type and Create Relationship, the
sign-in page and its later steps. Five printouts were rendered and looked at.

### Changes to existing walk-throughs

They look for the new names. No test is skipped or removed. Where the new names changed what a check can ask:

- **demo**: the check that a role without rights is offered no System Administration page now allows one line,
  "Reports · Audit Trail" (the account history, which that role may open), and no other "Audit Trail".
- **access**: the bottom bar is now exactly Home, Documents, Tables, More.
- **static-tables**: the search for a table's page types "static table <tab>".

## What differs from the demo, and why

- **Sign-in chart**: it is kept clear under the heading and the footer line, and a ship fades as it passes under
  them. The demo does not do this; without it the text there measured between 3.3:1 and 4.2:1.
- **Modules not built** (Personnel, Contribution, Payroll, Loan and Claim Processing, Navip, Investment Register,
  School, Reports) are not in the menu. So the phone's bottom bar is Home, Documents, Tables, More, and Member
  Accounts has no Rank column.
- Typing "Audit Trail" in Search Screens lists "Reports · Audit Trail" (account history) before System
  Administration's Audit Trail, as the demo does.
- Kept from the app where the demo has less: the Status column of Main Account, the columns of the open balance
  template, and the extra fields of the built screens.
- "Opening balances" stays in toasts, the reject dialog and the empty state, and "Month-end" in the toasts and the
  reject dialog: the demo words them so.
- My Profile still says "E-mail": the demo has no profile screen. Manage Users says "Email".

## Old names left in the repository on purpose

- `public/js/shell/old-names.js` and the walk-throughs: they are what Search Screens must find.
- "Opening Balances" as the document type of that document, as the demo shows it.
- Ordinary words, not screen names: "No Funds", "No Balance Sheet Lines", "All Documents", "No Documents", "Funds"
  as the label of the fund switcher's list, and comments about funds, documents and the static tables.
- Test files that name their own test workbooks' sheet "Opening Balances", and the labels in
  `tests/speed/ledger-speed.js`.
- Migrations and seeds (comments), `docs/design/`, `docs/legacy/` and earlier reports.

## Noticed, not changed

- At 390 px a document's card reads "number · date · amount" as in the demo, and the amount can be cut off.
- The demo's Document Enquiry shows its Month and Document Type filters in a labelled panel; the app keeps its
  toolbar (on a phone, a Filter button). Layout was not part of this package.

## Not checked

- Browsers other than Chromium, real phones, and a screen reader.
- `FORBIDDEN_WORDS` is not set on this machine, so `npm run check` checked no names.
- Printouts beyond the five looked at (chart of account, fund type, account history, trial balance, journal
  voucher).
