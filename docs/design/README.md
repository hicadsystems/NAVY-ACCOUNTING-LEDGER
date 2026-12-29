# NAVY ACCOUNTING LEDGER: design reference

How the screens look and behave. The running app (`public/`) is the reference; the layout demo here
shows the same screens with made-up data and no server.

| File | What it is |
|---|---|
| `demo-src.html` | The demo's shell: sign in, menu, tabs, dialogs, Static Tables, System Administration |
| `demo/` | The rest of the demo. Files numbered below 10 are its made-up data and sums; the others are screens |
| `build-demo.js` | Builds `demo.html`: the app's compiled Tailwind, icon sprite, crests, dropdowns, money and period helpers and printout templates, inlined |
| `demo.html` | The built demo: one file that opens from disk. Do not edit it by hand |
| `components.md` | The component kit in `public/js/ui/` |
| `printouts/` | Templates still being designed, sample data, rendered PDFs and the scripts that make them |
| `check-data.js` | Proves the demo's figures agree with each other: `node docs/design/check-data.js` |
| `walkthrough.js` | Opens every page, state and button of the demo; see below |
| `load-data.js` | Loads the demo's data and sums in Node, for the check and the samples |

## The layout demo

`npm run demo:build`, then open `docs/design/demo.html` in a browser. Rebuild it after changing the
demo's source, `public/css/input.css`, `tailwind.config.js`, the icon sprite or `choices.js`.

The user name picks who you are (`admin`, `accountant`, `approver`, `auditor`, `loans`, `school`) and any
password signs in. The lock screen's password is `Ledger@123`. It locks after 15 idle minutes;
`demo.html?idle=20` locks after 20 seconds. "Phone Preview" (top bar) shows the current page at 390 px.
"Demo Controls" changes who is signed in, and shows every page empty, loading, failed or refused. The
address also takes `?user=approver`, `?fund=DPF` and `?state=empty`. Nothing is saved; reloading puts the
made-up books back.

It has: Sign In, the lock, the shell and the Dashboard; Accounts (documents, chart, account history, trial
balance, opening balances, month-end, year-end, funds); Members (read from payroll: the record, the family,
everything linked to it, and Refresh From Payroll); Contributions; the Payroll link; Loans; Claims; NAVIP;
Investments; Reports, with the balance sheet and the surplus or deficit; School; My Profile; the Static
Tables; System Administration. The User Guide is not in it (the app's own guide is at `#guide`).

School keeps the old system's menu: the side menu's "School" opens its home, its tabs are Student Records,
Payment Processing, Claim Processing, Utility, Static Table and Reports, each old job keeps its old name, and
Search Screens finds it by that name.

A screen that designs a step whose rule is not yet known says "Waiting for an answer" on it. The lists are in
`docs/reports/WP2A.md`, `docs/reports/WP2B.md` and `docs/reports/WP3.md`.

When a screen changes in the app, or a module is added, change the demo with it. Then:

    npm run demo:build
    node docs/design/check-data.js
    NODE_PATH=$(npm root -g) node docs/design/walkthrough.js <run>

The walkthrough uses the Playwright installed on the machine. It is split into runs, listed by giving no name:
`pages`, `states-desktop`, `states-phone`, `flows`, `flows-benefits`, for the school `school-pages`,
`school-menu`, `flows-school` and `flows-school-claims`, and the `buttons-...` runs, one for each
part of the system, person and width. `walkthrough.js all` runs every one, as many at a time as the machine has
cores. Each run drives one browser tab and must finish within five minutes. `SHOTS=<dir>` with `pages` saves a
picture of every page at both widths, light and dark.

## The old system's names

Menu names, tab names and their order follow the old system, so that a person who used it finds their way.
They are one list, `MENU` in `demo-src.html`; change it there when the old menu's own order is known. Forms
and lists keep the old field and column names in the old order, with new ones after them.
`demo/77-old-names.js` lists the old pages and jobs with the tab or dialog each one opens, and the old
spellings; Search Screens finds them by it. The walkthrough run `old-names` checks the menu, the tabs and
each name. What is where, and what differs, is in `docs/reports/WP3B.md`.

## Layouts

- **Phone** (760 px and below, Tailwind `phone:`): a header (crest or back arrow, short title, search,
  account), the module's screens as chips, a bottom bar (Home, Tables, Users, Audit, More), lists as cards,
  dialogs as bottom sheets, filters in a "Filter" sheet, controls at least 44 px tall.
- **Desktop** (761 px and up, `desk:`): the sidebar (15 rem, folds to icons), the top bar with search,
  the module's screens as tabs, lists as tables, dialogs centred.
- **Wide** (1280 px and up): a list that uses `listRecordView` shows the record beside it.

Use CSS for looks; `isPhone()` / `isWide()` only where the markup itself differs. The sidebar, tabs,
bottom bar, More sheet and search are drawn from `public/js/core/nav.js` and show only what the person
may open.

## Look

- Colours are tokens in `public/css/input.css`, light and dark. Use the token classes (`bg-card`,
  `text-muted-foreground`, `text-brand`, `bg-success-soft` ...), never a colour value; `npm run check`
  rejects a hex value or white in `public/`.
- Dark mode follows the device until the person picks one (`ledger-theme` in local storage).
- Radii: `rounded-ctl` fields and buttons, `rounded-card` panels, `rounded-dialog` dialogs.
- Icons come from one sprite (`public/assets/icons.svg`, `npm run icons:build`); they are decorative, so
  the button around one names the action.
- Screens use the device's font (the `sans` list in `tailwind.config.js`); the printouts carry Inter and
  Libre Baskerville in `src/templates/printouts/fonts/`.

## Behaviour

- Lists page at 25 on the server.
- Dates show as dd/mm/yyyy, times in Nigerian time. An amount arrives as text and is only shown
  (`core/money.js`); no sum is made in the browser.
- A field that may stay empty is marked "(Optional)".
- An empty value in a record shows "N/A", in a table "-".
- Delete, Deactivate and Reset Password ask first. A table entry in use cannot be deleted; it is made
  Inactive. Accounts are never deleted.
- A one-time password is shown once.
- Headings, buttons and empty-state titles are in Title Case; the words are plain.
- Keyboard: Ctrl K (Cmd K) searches the screens, Ctrl H opens the User Guide's small panel on desktop,
  Esc closes the top dialog.
- The session locks after the idle time (`SESSION_IDLE_MINUTES`, 15 by default) or from the account menu;
  the page underneath is kept.

## Printouts

PDFs are made by the server: Handlebars templates in `src/templates/printouts/` (partials `head`,
`header`, `facts`, `datatable`, `signatures`, `footer`; styles `printout.css`), rendered by
`renderPdf(name, data)` in `src/shared/printouts/`. A4, the crest, the heading (NIGERIAN NAVY, DIRECTORATE OF NON-PROFIT FUNDS, the fund: from
`src/shared/organisation.js`) and the title on page 1, the table's header
row on every page, and a footer on every page: "RESTRICTED — Nigerian Navy, NAVY ACCOUNTING LEDGER |
Generated by: … | date and time" with "Page X of Y". The app shows a printout with `openPdfPreview`.

To see one without the database or the app:

    npm run printouts:render

It fills each `printouts/<name>.sample.json` into the template of the same name and prints where the PDF
went (the system's temp folder, or `PRINTOUTS_OUT`). A new printout gets its template in
`src/templates/printouts/` and a sample here.

While a printout is only designed, its template stays in `docs/design/printouts/`; the package that builds
the screen moves it to `src/templates/printouts/`. The samples of those are written from the demo's books:

    node docs/design/printouts/make-samples.js
    PRINTOUTS_OUT=docs/design/printouts/pdf npm run printouts:render
