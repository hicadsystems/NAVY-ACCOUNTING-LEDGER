# WP4B: the owner's answers put into what is built

Branch `answers`, from the latest `origin/main`. Migration block `16`. WP9A (school) and WP10 (investments) work beside you in new modules: touch neither, and keep changes to shared files small.

## Read first (binding)

`docs/PLAN.md` (3, 4, 8, 10); `CONVENTIONS.md` whole; `docs/decisions/Answers.md` whole; `docs/reports/WP4.md` (working choices), `WP5.md`, `WP6.md`, `WP10A.md`.

## Do

1. **A2:** a receipt or a payment always has at least one of the fund's bank accounts in its lines; without one it can be neither sent nor approved, by the server and in words on the form. Anything else is a journal. Documents already posted are left alone.
2. **IPPIS total optional (P2 to P4):** an IPPIS month may be sent without the schedule's total. The page says "Not entered" and, in one sentence, that people an import skipped show only against the schedule. When it is entered, the gap shows as now. Our own total of each code is on By Pay Code and on paper.
3. **Pay codes (Q2, P2):** read `py_elementtype.ipis` when it is there and show which codes come through IPPIS. For a code nobody has matched, propose "contribution" for `PR` and "loan repayment" for `PL`, "not for the ledger" for `BP`, `BT`, `PT`, `FP`: a proposal only, chosen and approved by people as now.
4. **Ranks (M3, M9):** the rank table holds the 22: the 20 Navy ranks in order, 21 Contract, 22 Retired. Take the names and order from the old code (`docs/legacy`, WP0's lists); where it does not name one, say so in the report. Pay Per-Rank takes an optional amount for Contract and Retired; blank means none is due. The sentence that says they wait for an answer goes. A member who has left stays not due.
5. **Printouts (A9):** "NIGERIAN NAVY", "DIRECTORATE OF NON-PROFIT FUNDS", then the fund's name, on every printout, from one place; statements Prepared, Checked, Approved; vouchers Entered, Approved, Received. (M4) Pay Per-Rank prints its month for every fund.
6. **Excel (C10), the owner's rule.** Look at the upload templates of the present systems as `src/shared/excel.js` builds them, and make it the one designed form for all: the navy header band, required columns marked, column widths that fit, text format where Excel would spoil a number, lists to choose from where a column has fixed values, a Guidance sheet (each column, what is accepted, an example row that is clearly an example), and the lookup values on a sheet of their own. Exports: title, fund, period or filter, who and when, the header band, frozen header, amounts right-aligned, totals where the page has them. Uploads still read a file whose header is on row 1, and refuse others in words; keep `readUpload` working for every template it wrote before. Apply it to every export and template there is, and write the rule in `CONVENTIONS.md` for the packages to come. Push this part **first**, by itself, and tell the administrator in your final message its commit: the others use it.
7. **M7:** the beneficiaries page says in plain words that shares under 100% may be saved and that no claim is paid until they make 100%.
8. Any other answer in `Answers.md` that what is built does not follow yet: do it, or name it in the report with the reason. A3, A8, Y7, N3 and M2 are to be checked, not assumed.

Every working choice in the code or the guide that is now answered loses its "waiting" wording.

## Tests and finish

Tests for each point, by hand figures where money moves. All walkthroughs pass; a failure is traced, never just run again; an expectation changes only where an answer changes it, and the report lists each. Guide pages and pictures brought up to date. `docs/reports/WP4B.md`: each answer, where it is now, checks with output, what was not verified. Commit and push often. One message to the administrator when done or truly blocked, then stop.
