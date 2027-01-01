# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The day January 2027's money is credited; the books begin the day after. There is no trial balance, and the opening figures are built (`docs/PLAN.md` section 10). Waits for payroll's history files, the certificates and the office's list of what else is owed | WP11 |
| Q28 | A fund with two loan types: money whose pay code names one type, and which repaid an older loan of the other because there was none of its own, moves to a loan of its own type paid out later, and the older loan owes again. The member's total stays right. Recommended: what is once used to repay a loan stays there (`docs/reports/WP7B.md`) | WP7 |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
