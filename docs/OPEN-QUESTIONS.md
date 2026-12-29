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
| Q19 | Which system worked out the published months: the old office payroll or NAVY-PAYROLL? In the exported `sp_calculate_01_complete_optimized` a yearly amount (indicator P, X or none) grows every month, since last month's `amtthismth` is added and nothing clears it. Real payslips the owner showed, one a year from June 2022 to June 2026, do not grow: the same amounts stand for years. So those months were right; if NAVY-PAYROLL did not work them out, its procedure is put right before it does, and none of its months is posted until then | Go-live of WP6 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
