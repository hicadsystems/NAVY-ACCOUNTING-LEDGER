# Open questions

A question that has been answered moves to `docs/PLAN.md` section 10.

**All open questions and decisions, with a recommendation for each and who can answer, are in
`docs/decisions/Questions-and-Decisions.docx`** (28/12/2026). When one is answered, change it there too.

| No. | Question | Holds up |
| --- | --- | --- |
| Q1 | The old database's schema script with its procedures, the chart of accounts, fund types and loan types, and trial balances for one closed month and the month before | Finishing WP4 and later |
| Q2 | Which pay codes are contributions and loan repayments, for Navy payroll and for IPPIS | Go-live of WP6, not its build |
| Q3 | Do published monthly payroll figures reach the online server today | Go-live of WP6 |
| Q4 | Should payroll postings need an officer's approval (proposed: yes) | WP6 |
| Q6 | Should members get e-mails (loan approved, claim paid, statement), or staff only | E-mails in WP5 to WP9 |
| Q8 | Member balances may be wrong in the old system (F3, F4): which is the truth, the balance table or the history | WP11 |
| Q9 | Payroll publishes net pay and staff count only, so section 5's comparison with "payroll's own totals" cannot be per deduction. Proposed: total the lines read per code, and compare IPPIS with an outside figure entered by staff | WP6 |
| Q10 | Proposed for money rule 4: the source key also covers each payroll line, since a class transfer can repeat one | WP4 |
| Q11 | The old system stopped completely in May 2025; the owner is not sure any records were kept since. To find out from the accounts office before go-live. Proposed: load the balances at the stop, recover later contributions and loan repayments from payroll where it has them, and enter the rest from bank statements and paper | WP11; the opening balances |
| Q12 | School: the pages show the steps, but no code names the fund or the accounts, or says what puts a student on claim. The owner does not know; look in the database script first, then ask the school desk | Posting in WP9, not its design |
| Q15 | Does the online payroll database hold a member's photo, gender, birth date, phone, e-mail, address, rank, and the `children`, `spouse` and `nextofkin` tables with rows? The monthly package sends only name, title, grade, bank, class, location and date left. To look at once a read-only login exists | WP5; what a member's page can show |
| Q16 | Is every member in the Dependant Fund, or only some, and where is that written? Working choice of WP5: every active member is due in every fund that has contribution amounts | Go-live of WP5 and WP6 |
| Q17 | Is payroll's `Title` the member's rank? Working choice of WP5: yes; the contribution amounts depend on it | Go-live of WP5 and WP6 |

The module questions are in `docs/legacy/differences.md` section 4; F1 to F10 come first. The database script may answer
many of them.
