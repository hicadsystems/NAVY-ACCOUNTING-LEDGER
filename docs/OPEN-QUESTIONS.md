# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The chart of accounts, fund types, loan types and their accounts, and trial balances for one closed month and the month before. They are in the old backup; the owner says whether these rows may be read. The procedures and tables came on 31/12/2026 | Real accounts in WP4, WP11 |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q8 | Member balances may be wrong in the old system (F3, F4): which is the truth, the balance table or the history | WP11 |
| Q12 | School: the old system posts nothing to the ledger for terms, payments or claims. Does the new one stay the same, or post school payments | WP9 |
| Q18 | Which account of a fund does a payroll month debit: its bank account (as built) or its trustee account, as the old procedures do for contributions and loans | Go-live of WP6, WP7 |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |
| Q20 | NAVIP pays months in a rank times that rank's amount. The amounts are now entered for a year: is a month then a twelfth of it | WP8 |
| Q21 | Is a paid claim taken off the member's own contribution balance? The old system debits the trustee account and leaves the member's balance | WP8 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
