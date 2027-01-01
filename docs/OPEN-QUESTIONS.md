# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The books begin the day after the funds are credited (owner, 01/01/2027). Still to come: which month, and the accounts office's trial balance as it stands at the close of the day the money comes in. The old books stop in 2024 and cannot give it (`docs/legacy/old-books.md`) | WP11 |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |
| Q25 | A member is deducted more than their loans come to and takes no other loan. Is the money given back, and how? Until answered it stays in credit on the loan account. Recommended: a refund a second person approves, from the fund's bank | Nothing |
| Q26 | Separate books for each fund need its own bank money, and the old system never divided the banks. Does each bank account belong to one fund in practice? If some are shared, the accounts office says how much of each is whose on the first day | WP11 |
| Q27 | What do the old parental-status words stand for: NCO, MDCO, MBCO, A/SOL, Navy, D, CB, CD, Army? About 500 students. Each answer is one line in `scripts/import/parental-status.js`, and must come first: a later load does not change students already in. Without it they come in as Not Given, and no school fee is paid from their claim until it is filled in | The load of the old records that is kept |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
