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
| Q19 | Do yearly amounts (indicator P, X or none) grow every month in the live payroll? In the exported `sp_calculate_01_complete_optimized` last month's `amtthismth` is added to a twelfth of the yearly amount, and nothing in the export or the app clears it. Two payslips in a row of one member with an unchanged yearly deduction answer it. If they grow, it is put right in payroll first | Go-live of WP6 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
