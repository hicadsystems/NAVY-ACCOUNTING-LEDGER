# The old payroll's procedures beside NAVY-PAYROLL's

Written 30/12/2026. **Put aside by the owner, to come back to before NAVY-PAYROLL works out real pay.** Nothing here is work on the ledger, and nothing was changed in
payroll. It is kept here because the NAVY-PAYROLL repository is public.

## What was compared, and how

- **Old:** the SQL Server procedures the owner pasted on 30/12/2026: `py_updatepayroll_00` to `06`, `py_update_payrollfiles`, `py_calc_pay`, `py_calculate_01`, `py_calculate_02`,
  `py_calculate_tax`, `py_py37Monthend`, `py_extractrec`. They are not kept here: some lines name real service numbers.
- **New:** the MySQL procedures in `payroll-structure/hicaddata.sql` (line numbers below, `S:`), with the pages of NAVY-PAYROLL at `a88f73b`.
- Each difference was held against the real pay codes ([payroll-codes.md](payroll-codes.md)).
- **It was read, not run side by side.** Only number 1 was seen to happen, in the rehearsal (`docs/reports/WP6R.md`).
- Not compared, since the old ones were not given: `py_get_value`, save and recall, payslip, pay register, salary history, arrears.

The old payroll worked out every month so far. The steps, their order and most formulas are the same in both.

## Must be put right first

| No | Case | Old | New | Where |
| --- | --- | --- | --- | --- |
| 1 | Last month's amount (`amtthismth`), for the indicators P, X and none | The calculation adds to it too, and none of the procedures given clears it. Real payslips do not grow, so something else does, most likely the desktop program | Never cleared: a yearly amount grows every month | `S:8078`, `S:8256-8273`; month-end `S:6384` |

Codes by rank (`perc` R: NAVIP, Dependant Fund, PAYE) are not touched by it: the rank table's amount takes the place of the calculated one. Loans and fixed terms (L, T) are not either.
Probable cure: month-end sets `amtthismth` to nought once history is written, where it already empties `py_payded` and `py_cumulated`. To be tested by the rehearsal.

## Changes what somebody is paid

| No | Case | Old | New | Where |
| --- | --- | --- | --- | --- |
| 2 | A leaving date in the future | Left out as soon as there is a date | Paid until that month, but `py_get_value` gives no rent subsidy | `S:9069`, `S:6231` |
| 3 | Rent subsidy left empty (NULL), class 1 | Taken as Yes: gets PT306 | Taken as No: no PT306, and PR302 and PR307 are charged | `S:8400-8440` |
| 4 | Contract and retired ranks (21, 22) | Rent codes left as they are | PT306, PR302, PR307, PR310 set to nought | same |
| 5 | A rank with an empty amount in `py_payperrank` | Nought | Keeps the calculated amount | `S:8362-8394` |
| 6 | An entry changed with paid to date at nought | Keeps the running total | Sets it to nought | `S:7192` |
| 7 | PR310 Refuse Disposal | Taken from those without rent subsidy | Nought for everybody. The code is Inactive in the export | `S:8400-8440` |
| 8 | PR305 and PR308 (Dependant Fund, NAVIP) | On real payslips, NAVIP as late as June 2026 | Inactive in the export: nobody would be deducted | the table's data |

## Nothing reaches these yet

| No | Case | Old | New |
| --- | --- | --- | --- |
| 9 | Months paid in advance (`py_header.nomth`) | Pays the extra months | One month for yearly items. No page writes `py_header` |
| 10 | Arrears of somebody who started late | Working days, less 1 or 2 when the month ends on a weekend | Counts one day more and leaves the weekend out: up to 3 days more. No page writes `py_header` |
| 11 | One-off adjustment on a `PL` loan | Added to what is still owed | Taken from it, which looks more right |
| 12 | One-off adjustment entered without the yearly amount | Keeps the yearly amount | Sets it to nought. The page refuses an amount of nought, so it cannot come from there |
| 13 | Yearly pay codes (`payfreq` A) | Not multiplied | Times 12. No code uses it |

## Totals and records only

| No | Case | Old | New |
| --- | --- | --- | --- |
| 14 | Year-to-date figures brought in (`py_updatepayroll_03`) | Kept under the month before | Kept under the current month, which the calculation then writes over: lost |
| 15 | Hours worked to date | Added up | Not added up. Hourly staff only |
| 16 | Rounding | `money`, four decimals at each step | `DECIMAL`, rounded at the end: a kobo may differ |

## Old faults that are gone in the new one

- January's running total of net pay was written under December.
- PT316, PT329 and PT369 (typed, with a standard amount) could take the amount left over from the member before.
- The overtime step reads a cursor that does not exist, and the brought-forward step reads the wrong number of columns after the first row.

## Wrong in both

- `py_exclusivetype` has PT381 (Special Forces Inactive Allowance) as excluding itself, so it is always nought. If anybody should have it, that row goes.
- Month-end copies the last deductions of people who left into every later month. The ledger holds these out (`docs/reports/WP6R.md`).

## When this is taken up again

1. Number 1 first, then 8. The owner decides 2 to 7 with whoever runs payroll: some may be meant.
2. The change is made in NAVY-PAYROLL on a branch, only when the owner asks, and the rehearsal is run again.
3. One real month is worked in both systems, and every member's net pay compared, before the new one takes over.
