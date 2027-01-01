# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The real chart of accounts, fund types and loan types, and trial balances to compare with. The owner allows the rows of the old backup to be read, in confidence (31/12/2026); no row, name or amount of a person goes into this repository. The backup is the latest copy as far as the owner knows | WP11 |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q8 | Member balances may be wrong in the old system (F3, F4): which is the truth, the balance table or the history | WP11 |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |
| Q22 | School: what becomes of money held (paid above the charge, or short): put to a later charge, or given back? The old system has neither | Nothing; it stays held |
| Q23 | School: is what is left of a leaver's claim ever given back to the scheme? The old system leaves it | Nothing; it stays set aside |
| Q24 | School: does a student whose claim is used up become Active and pay the termly charge again? The old database has a procedure for it (`sr_MigrateclaimToRegular`) that nothing in the old application calls | Nothing; the student stays On Claim |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
