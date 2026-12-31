# What the old procedures really do

Read on 31/12/2026 from the old ledger's own backup. The definitions are in `docs/legacy/ledger-structure/navyaccount.sql`:
74 procedures, 2 views, 61 tables, no rows. Where this file and an inference elsewhere in `docs/legacy` differ, this file is right.

**Not in the backup**, though the old code calls them: `npf_remove_loan`, `sr_GetAllStudentBySchool`, `sr_GetClaimValue`,
`sr_GetSchoolFeeByName`. None is a posting by its name and callers.

## What is posted

| Step | Debit | Credit | Procedure |
| --- | --- | --- | --- |
| Loan approved | The member's loan account: principal and the whole interest | The bank: principal. The loan type's interest account: the whole interest | `npf_approve_loan`, `npf_Batch_approval_loan` |
| Loan repaid through payroll | The loan type's **trustee account**: what was received | The member's loan account: what was received | `npf_update_loancontr` |
| Repayment reversed | The loan account | The loan account again (see faults) | `npf_update_loanReversal` |
| Contribution | The fund's **trustee account** | The member's contribution account: the expected amount, not the received one | `npf_update_contr2` |
| Claim paid | The fund's **trustee account**: the whole contribution | The bank: contribution less loan. Each open loan: its balance, and the loan is closed | `npf_update_claim` |
| December closed | - | - | `npf_Monthend_Processing`: every balance is carried to the opening balance, the month becomes 0. Other months only move on |
| Year closed | Every account starting 4 or higher goes to nil | The total goes to the fund type's profit account; opening lines are written | `npf_Yearend_Processing` |
| School: terms, payments, claims | Nothing | Nothing | No `sr_` or `sp_` procedure touches the ledger |

## How amounts are worked out

- **Loan instalment**: amount / tenure, plus that times the interest percentage. The percentage is the latest review whose year
  is not after the year the loan took effect. A loan is due while its status is 9, instalments counted are fewer than the tenure,
  and it is not STOP or RTD. STOP pauses, REACTIVATE goes on, RTD counts every instalment as paid.
- **NAVIP**: for each rank held, the months in that rank times the amount for the rank in force then, split where the amounts
  were reviewed. The total is the amount due. It uses the same table as the contribution amounts, **as an amount for each month**.
- **School claim**: each term the fee, or what is left of the claim when that is less, is taken off the student's claim.
- **New session**: after term 3 only. Students move up a class, the last class leaves as Graduated, the fees are copied.

## Faults, not to be carried over

1. **Approvals and claims post nothing.** The four posting procedures were given a tenth value (the batch) in 2020 and 2022, and
   20 calls still give nine. Tried on 31/12/2026 with a made-up loan in an empty database: `npf_approve_loan` and
   `npf_Batch_approval_loan` set the loan to approved and wrote no ledger line; `npf_update_claim` was rolled back. Document
   reversal, claim reversal and `npf_update_contr2` have the same fault. The old application's own direct calls do give ten.
2. **Approval counts as instalments paid.** Every credit adds one to the loan's instalment count. When approval does post, a loan
   starts at 2 (tried), so the last instalments are never asked for.
3. A balance is updated by account alone, not by fund and account: one account used in two funds moves in both.
4. The repayment reversal debits and credits the same account when the loan account is the usual one.
5. A claim never touches the member's own contribution account, so it keeps its balance after the member is paid.
6. A contribution is posted as expected, whatever was received.

For WP11: the old loan register and the old ledger can disagree because of 1, and the instalment counts because of 2.
