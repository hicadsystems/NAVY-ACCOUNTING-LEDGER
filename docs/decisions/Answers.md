# The owner's answers, 29/12/2026

From `Questions-and-Decisions.docx`, which now holds them. "Agreed" means the recommendation in that document is the rule. Where a
rule here and an older document differ, this one counts.

## Agreed as recommended

F6/Y1, A1, A2, A3, WP4 (fund names on the sign-in page), M1, M2, M4, M8/LN12/C11, F8, Q4, P1, P5, P7, LN5, LN7, LN8, LN10, C7, C8, C13, N2, C14, C15,
C16, C17, S9, S10, S16, S17, WP3 (both), A9/LN14/S12, A8, Q6/Y5, Y4, Y6, Y7, Q11, N4.

## Answered with something added

| No. | Answer | What it changes |
| --- | --- | --- |
| M3, LN13, M9 | Ranks 1 to 20 are the Navy's, 21 is Contract, 22 is Retired or whoever has an exit type. Our own rank table may be kept: the same 22 | The rank table holds the 22, payroll's own list in its order (Trainee first, Cadet ninth; `docs/PLAN.md`, 29/12/2026). Contract and Retired may have an amount; a blank one means none is due |
| Q2 | `PR` codes are contributions and deductions, `PL` codes are loans | Proposed on Pay Codes from the first two letters; a person still chooses the fund and a second one approves, since not every `PR` code is a fund's |
| P2, P3, P4, Q9 | Which codes come through IPPIS is told by `py_elementtype` (its `ipis` column). Totals, IPPIS's too, are worked out from the payroll data after the sync | Our own total for each code is the comparison. The total on the IPPIS schedule becomes optional: a month may be sent without it. It stays because payroll does not keep the people an IPPIS import skipped, and only an outside figure shows them |
| Q3, F10 | The sync exporter does it (Payslip Sync) | Built that way. That a month has really arrived is still to be seen on the server |
| Q15 | The online payroll holds photos, birth dates, phones, rank, children, spouse and next of kin | Built. Table and column names are still to be seen |
| C1 | NAVIP and the Dependant Fund, as the old code has them: claim types 10 and 20. NAVIP's accounts look like 1001, 1002, 1010, the Dependant Fund's like 2001, 2010, 2020 | The old claim screens use 10 and 20 (`ClaimtypeController.cs:32`, `:39`). The account codes are in no code of the old system: they come with the chart of accounts. In the old form a main account's first digit is its class (1 assets, 2 liabilities), so the codes are not taken as belonging to a fund |
| C10 | The present claim layout, as a properly designed .xlsx template. **Every upload has a designed template, as in the Navy's other systems (PLAN.md section 10), and every Excel export the same care** | A rule for every package: `CONVENTIONS.md`, Excel |
| C15 | Agreed, after checking the old system | Checked: nothing is worked out there; interest, maturity date and matured amount are typed (`docs/legacy/investments.md`) |
| Q12 | A student goes on claim for a written reason, **and also when the parent or sponsor has died** | The reason is chosen: the parent or sponsor has died, or another reason in writing. A second person approves both |
| S11 | More schools can be added, and one added can be used at once | As the static tables work |
| A6 | There are many more groupings than the five; the old data will show them | The balance sheet already groups by the lines set up in Chart of Account; the real lines come with the data |
| Menu photo | Not needed: ours stays | |
| N3 | No remark: the recommendation stands (the first person named takes the remainder) | |

## Asked back

The administrator explains these to the owner; until told otherwise the recommendation stands.

| No. | In plain words |
| --- | --- |
| A10, M11 | The old page `Rank/CreateRank` runs month-end though its name says ranks. Nobody knows whether that happened. Not carried over; odd balances are looked into at import |
| A11 | The sub type is a list in the old database with no page of its own; two screens each hold their own copy and disagree about 3 and 5. The real list comes with the data |
| M7 | A member names beneficiaries with a share each, say 60% and 30%. That may be saved, but no death claim is paid until the shares make 100% |
| P6 | Each pay code in payroll carries an account number of payroll's own books. We do not use it |
| LN15 | The page changes a loan's status by hand, by its number. A status now follows what really happened, so it is dropped |
| C1 | "Formula on a screen": the claim type says which calculation it uses (NAVIP, Dependant Fund or Discharge), chosen from a list when the type is set up |
| C19 | The second claim upload has no page and would save every claim twice; the NAVIP Excel page fails when opened. The Excel buttons do their work |
| S13 | The old class table has a fee column that nothing reads. The fee is the one on School Fee |

## The database script

It came on 31/12/2026. What it says is in `docs/legacy/sql/what-the-procedures-say.md`; the owner's answers that followed (trustee account, claims, NAVIP) are in `docs/PLAN.md` section 10. For LN2 to LN4, LN16, C2 to C5 and A5
the recommendation in the document of questions holds where the procedures do not say otherwise. S2 and S3 too, since the owner answered Q12 on 31/12/2026: the school posts.
