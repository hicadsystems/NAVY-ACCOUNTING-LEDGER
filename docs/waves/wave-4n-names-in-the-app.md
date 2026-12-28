# WP4N: the approved names, menu, tabs and sign-in page in the app

Branch `app-names`, from the latest `origin/main`. No migration unless a stored label needs one (block `15`). WP5 (`members`) works
beside you on the server side only, in `src/modules/payroll-source` and `src/modules/members`: leave those to it. You have `public/`,
`nav.js`, the guide, the printouts and the labels of the modules already built.

## Why

The owner approved the demo on 28/12/2026: our design with the old system's names and order, so that its users find their way at once.
The accounting core (WP4) was built before that. Make the app match the demo. **Nothing about money, rules, routes or privilege ids
changes: only names, order, fields and columns, and the three pieces in sections 2 and 3.**

## Read first (binding)

`docs/PLAN.md` sections 3, 8 and 10; `CONVENTIONS.md`; `docs/reports/WP3B.md` whole (every old page, its new name and place);
`docs/reports/WP3.md`, first section (the School lines of the menu); the approved demo, `docs/design/demo.html`, and its sources
(`demo-src.html` for `MENU` and the sign-in canvas; `30-` to `35-` and `77-old-names.js` in `docs/design/demo/`);
`docs/legacy/screens.md`.

## 1. Names and order

- `nav.js` holds names, order and grouping in one list, as the demo's `MENU`: Document Processing (Document Enquiry, Chart of
  Account, Account History, Trial Balance, Fund Type); Period Processing, one line of the menu (Open Balance, Month End Processing,
  Year End Processing); Static Table; System Administration. **Modules not built yet stay out**, but their place in the order is
  written there for the packages that add them.
- Page titles, buttons, dialog titles, list tabs, fields and columns of the built screens as in the demo: old fields first, in the old
  order. The names of screens in Manage Roles, the audit trail's words, the dashboard, printouts and their file names follow.
- Search Screens finds each built page and job by its old name and its old misspellings, and opens the right tab or dialog.
- The User Guide's chapters use the new names.

## 2. The menu and the tabs

- The side menu keeps its scroll position from page to page and shows the open line: an Administrator's menu will be longer than
  the screen once every module is in.
- A page's own tabs (`js/ui/tabs.js`) bring the open tab to the middle of a row that overflows, as `js/shell/module-tabs.js` does.
  The owner asked for this. Nothing else about the tab strips changes.

## 3. The sign-in page

The waves in `js/sections/login-canvas.js` give way to the demo's sea chart, **very faint** as approved (the same strengths): depth
lines, compass and courses are drawn once and stand still; only the three small ships move, slowly. The sun by day and the stars by
night stay. Colours are `--login-*` tokens; remove the wave tokens nothing uses. Still for reduced motion. Text contrast on the page is
measured again and stays 4.5:1 or better. Every page that shares the canvas (forgotten password, two-step, first password) is checked.

## 4. Checks

- Every unit test, every walkthrough and `npm run check` pass. A test that looks for a renamed label is changed to the new name; no
  test is loosened or removed.
- A walkthrough part of its own: the menu's names and order, each old name in Search Screens, a tab off the edge brought to the
  middle at 390 px, the menu's scroll kept, the sign-in page in light and dark at 1440 and 390 px.
- Search the whole repository for the old labels (Opening Balances, Month-End, Funds, Documents and so on as screen names) and list
  what is left on purpose.
- Screenshots looked at beside the demo's, light and dark, 1440 and 390 px.

## Finish

`docs/reports/WP4N.md`: what changed, checks with output, what differs from the demo and why, not checked. Commit and push often. One
message to the administrator when done or truly blocked, then stop.
