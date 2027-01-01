# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`**, with the owner's answers of 29/12/2026; what each changes is in
`docs/decisions/Answers.md`.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The day the new books begin, and a trial balance of that day from the accounts office. The old books stop in 2024 and cannot give it (`docs/legacy/old-books.md`); they do give the chart, loan types, rates and limits | WP11 |
| Q3 | Has a month published by Payslip Sync really reached the online server? The owner says the sync exporter does it; to be seen on the server | Go-live of WP6 |
| Q8 | Where each member's loan, NAVIP and Dependant Fund balance comes from: the old books have none for the two funds and out-of-date ones for loans. Recommended: worked out from the payroll's history, with what cannot be named kept in one sum | WP11, and what WP8 charges a payment to |
| Q19 | Before NAVY-PAYROLL works out real pay: its yearly amounts (indicator P, X or none) grow every month. The owner says every month so far was worked out by the old payroll, and NAVY-PAYROLL is not in use yet; real payslips do not grow, so those months may be posted. The old update and calculation procedures (seen 30/12/2026) also start from `amtthismth`, and neither its month-end nor its extract procedure clears it, so the old desktop program most likely does. NAVY-PAYROLL has to clear it itself. All differences between the two are in docs/legacy/payroll-old-and-new.md; the owner comes back to them. Until it is put right there, no month worked out by NAVY-PAYROLL is posted | The day NAVY-PAYROLL takes over |
| Q25 | A member is deducted more than their loans come to and takes no other loan. Is the money given back, and how? Until answered it stays in credit on the loan account. Recommended: a refund a second person approves, from the fund's bank | Nothing |
| Q26 | The old books are one set for everything. Separate books for NAVIP, Dependant Fund, Welfare Loan, Car Refurbishing Loan and School, as built? Then the accounts office says how the shared bank balances are divided. Recommended: separate | WP11 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
