# WP13: the user guide and the technical handbook

Branch `guide`, from `main` at `df6851c` (WP8 and WP12 merged). Migration block `26`, shared with WP12; WP13 needs no migration. Run by the second administrator; the overall administrator
checks the branch again and merges it. Merge `origin/main` before the last run.

Leave alone: every module's code, screens, templates, seeds and migrations; `choices.js`; how the tab strips work; `docs/design/` (the approved demo); `docs/legacy/`, `docs/decisions/`, `docs/PLAN.md`
and every other package's report and brief. WP11 (old records) is the overall administrator's and runs beside you: `docs/runbooks/old-records.md` and `docs/legacy/old-books.md` are theirs. In the
shared files (`README.md`, `CONVENTIONS.md`, `docs/README.md`) change only lines about the guide and the handbook.

## The owner's words

- PLAN section 7: WP13 is "User guide and technical handbook". The owner's brief to the second administrator (01/01/2027): "The guide already grows with each package (`docs/manual/`, `npm run guide:check`).
  Finish it after WP8, when the screens are settled. The technical handbook is `docs/handbook/`."
- 01/01/2027: "WP12 is merged ... please take the latest main and go on with WP13, the user guide."
- 28/12/2026 (PLAN section 10): our design stays, with the old system's names, order of fields and order of the menu. The guide uses the names as they read on screen.
- "If the old code doesn't do it, don't add it." WP13 adds no feature, no screen and no rule. What the guide finds wrong in a screen is named in the report, not changed.

## Read first (binding)

`docs/PLAN.md` whole; `docs/ADMIN.md`; `CONVENTIONS.md` whole; `docs/manual/README.md` (how a chapter and a picture are written); `docs/handbook/README.md`; every chapter in `docs/manual/`;
`docs/README.md`, `docs/development/` and `docs/runbooks/`; `public/js/core/nav.js` (the menu); the reports of the packages merged since the handbook was last built (WP6C onwards: WP6C, WP6P, WP7,
WP7B, WP8, WP9, WP9A, WP9B, WP10, WP10A, WP10Y, WP11A, WP12) for what each says the guide or the handbook still lacks; the approved demo (`docs/design/demo.html`) for the names.

## What to do

**A. The user guide** (`docs/manual/`)

1. Every page of the menu has its section, with `screen=` where it is one screen's, and every tab of the menu is reached by a link from a step. List in the report any that cannot be.
2. Every name in bold is a name as it reads on the screen, the printout or the message. Find them by script; correct the words, never the screen.
3. Getting Started says where each part of the menu is, in the menu's own order and names, and who does what (who enters and who approves, section 10 of the plan). Plain words only.
4. Where a page depends on the old records (WP11), the guide says they come with the import, and names nothing of a person.
5. Each section compared with the same page of the approved demo: the menu, the tabs, the fields and the buttons. A difference between the app and the demo is reported, not put right here.
6. Every picture current: `npm run guide:shots -- --stale`, then `npm run guide:check` with none to take again. Pictures of made-up people only.
7. The PDF book (Download PDF) made for each set of pictures and looked at.

**B. The technical handbook** (`docs/development/`, `docs/runbooks/`, `docs/handbook/`)

1. The documents describe the system on `main` today: every module in the modules table, the business modules and how each posts to the ledger (through `src/modules/ledger` only), the checks
   (`ledger:check`, `loans:check`, `investments:check`, `school:check`, `claims:check`), the daily jobs, the demo seeds, every walkthrough and test command.
2. Nothing in them that is no longer true (for example "the dashboard shows no figures yet").
3. `npm run docs:book`: the Word file and the PDF rebuilt, named for NAVY ACCOUNTING LEDGER, and the PDF looked at.

## The rules

PLAN section 3 and the owner's standing orders: commit as `swizfcodes <191121624+swizfcodes@users.noreply.github.com>` in the repository only; nothing about AI tools, assistants, their makers or models in
commits, files or documents, and no co-author or session lines; no real person's data (names, service numbers, amounts, payslips, old records) in the text or the pictures; no password, key or
address of the live server; nothing from this private repository anywhere else. Dates dd/mm/yyyy, plain words, no dashes, as `docs/manual/README.md` says.

## Checks by hand

- A reader with each demo role (`admin`, `accountant`, `approver`, `loans`, `school`, `auditor`) receives only the sections of the pages their role opens, and every link in what they receive works.
- Every figure the guide gives as an example agrees with the demo seed that its picture shows.

## Finish

`npm test`, `npm run test:db` (in two halves side by side), `npm run check`, `npm run guide:check`, the stale pictures retaken, and every walkthrough `tests/e2e/*-walkthrough.js` (up to four side by side,
each with its own database and ports, each within 5 minutes). Screens looked at in the guide at 1440 and 390 px, light and dark. `docs/reports/WP13.md`: what was done, the checks with their real output,
what was not tested, anything for the owner. Push after each step. No pull request.
