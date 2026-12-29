# WP10: investments

Branch `investments`, from the latest `origin/main`. Migration block `10`. WP4B and WP9A work beside you: leave `payroll*`, `contributions`, school and `src/shared/excel.js` alone. **Close the Year is not in this package** (A5 waits for the database script).

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/decisions/Answers.md` whole; the headers of `ledger.api.js` and `documents.service.js` (createPosted, createReversal); `docs/legacy/investments.md` whole, with its faults; `docs/reports/WP2B.md` (Investments, C14 to C17), `WP3B.md` for the old names and field order; the approved demo (`docs/design/demo.html`, source `75-investments.js`, sums in `06-benefit-sums.js`; template `investment-register.hbs`); `docs/reports/WP4.md`, `WP10A.md`.

## The owner's answers

- **C14** placing, interest, maturity and dividends post to the ledger once a second person approves.
- **C15** interest, due date and what came are typed from the bank's paper; simple interest on 365 days is shown beside, for comparison, and never posted by itself. (The old system works nothing out; checked.)
- **C16** at maturity the money is taken back or rolled over, with or without the interest; in part too.
- **C17** shares: company, units, cost and dividends; no price and no market value.

## Build

1. **Investment Register** (Money Market and Capital Market in one list, the tabs of the demo: Running, Due Soon, Closed, All) and **Stock List**, with an investment's own page: what was placed, everything that happened to it, its documents.
2. **Actions,** each entered by one person and approved by another, never one's own: placing; interest received; maturity (taken back, rolled over, in part); buying shares; dividend; selling or giving up shares, if the demo has it. A mistake is reversed by an opposite entry, whole, in the order last to first; nothing posted is edited or deleted. What the demo or the answers do not settle (a loss on shares sold, tax held back) is not invented: name it, and leave it out or as a blocker.
3. **Postings** go through the one engine, balanced within the fund, in its open month, each with its own source key. The accounts (investments, interest, dividend) are chosen for each fund on a screen, with a second person's approval, and nothing can be placed until they are set; the bank account is one of the fund's. No account code is written in code.
4. The register always agrees with the ledger's investment accounts: a check like `ledger:check`, on the page and as a script, naming any difference.
5. **Due soon:** within 30 days, on the register and the Dashboard, for those who may see investments.
6. Printouts: Investment Register by fund and the shares list, on paper and in Excel, with totals; what is filtered on the screen is what prints. The voucher of each posting is the documents module's.
7. Menu under Benefits at the place `nav.js` keeps, old names in Search Screens, lines in `core/reports.js`, privileges as the demo has them (the Accountant enters, the Approving Officer approves, the Auditor looks).

## Tests and finish

Figures by hand: placing and maturity in different months and years, part taken back, rolled over with and without interest, several interests, shares bought twice, dividend, each reversed; approved twice at once and by two people at once: posted once; a closed month; a fund with no account set; kobo. The trial balance, balance sheet and `ledger:check` agree after all of it. Every route refused without its privilege and to whoever entered it. 5,000 investments with pages under a second. A walkthrough of its own, light and dark, 1440 and 390 px, well inside 5 minutes, five times under load; all earlier ones pass, and a failure is traced, never just run again. A guide chapter with pictures. `docs/reports/WP10.md`: done, checks with output, working choices, not verified. Commit and push often. One message to the administrator when done or truly blocked, then stop.
