# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The old database's schema script with its procedures, the chart of accounts, fund types and loan types, and trial balances for one closed month and the month before | Finishing WP4 and later |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q8 | Member balances may be wrong in the old system (F3, F4): which is the truth, the balance table or the history | WP11 |
| Q12 | School: which fund and which accounts move at each step. What puts a student on claim is answered | Posting in WP9 |
| Q18 | Which account of a fund does a payroll month debit: its bank account (as built) or its NHQ trustee account (F7) | Go-live of WP6 |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |
| Q20 | Which pay codes are the ledger's? Proposed: PR308 and PR317 NAVIP; PR305 and PR315 Dependant Fund; PL306, PL318 and PL322 Welfare Loan; PL311, PL312 and PL319 Car Refurbishing Loan; no other (docs/legacy/payroll-codes.md) | Go-live of WP6 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
