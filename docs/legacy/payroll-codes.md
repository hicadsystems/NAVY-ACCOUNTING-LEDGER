# Payroll's deduction codes

From the owner's export of 30/12/2026 (`py_elementtype` in the central database of NAVY-PAYROLL, which is not in use yet; the old payroll works out the
months). Only deductions (`PR`) and loans (`PL`); places kept empty in the table are left out. No person is in it.

The owner says the codes are correct (30/12/2026). **The last column follows from their names.** Nothing matches a code by itself: accounts staff match each one on **Pay Codes**, and a second
person approves the month. The old ledger's printouts name the portfolios: NAVIP, Dependant Fund, Car Refurbishing Loan and Welfare Loan.

- NAVIP and Dependant Fund are amounts by rank, so what payroll takes can be compared with **Pay Per-Rank**.
- The first Welfare Loan and the first Car Refurbishing Loan are marked as deducted through IPPIS; NAVIP and Dependant Fund are not.
- `PR305` and `PR308` stand as Inactive in this export. A real payslip of June 2026 has NAVIP on it, so this copy's status is not what the old payroll does. NAVY-PAYROLL
  sets an inactive code to nought (`docs/legacy/payroll-structure/hicaddata.sql`, step 4 of `py_updatepayroll_05_optimized` and "Apply inactive status" of
  `sp_calculate_01_complete_optimized`; only the word Inactive, an empty Status is worked out): with these two as they are, it would take neither. The owner says they are
  made Active for the month they are collected and Inactive after it (31/12/2026).
- The `accchart` table in the same export is the chart of an insurance business (premiums, brokers, reinsurance), not that of these funds. It is not used.

| Code | Description | How the amount is found | Status | Through IPPIS | Goes to |
| --- | --- | --- | --- | --- | --- |
| PR101A | INCOME TAX (CNS) | typed for each person | Inactive | No | not for the ledger |
| PR102 | REG NN COOPERATIVE | fixed amount by rank | Inactive | Yes | not for the ledger |
| PR103 | NN COOPERATIVE | fixed amount by rank | Active | Yes | not for the ledger |
| PR106 | NN COOPERATIVE VOLUNTARY CONTR | typed for each person | Active | Yes | not for the ledger |
| PR108 | REG NN COOP ARREAR | typed for each person | Active | No | not for the ledger |
| PR110 | NN COOPERATIVE ARREARS | typed for each person | Active | No | not for the ledger |
| PR111 | PENSION | a percentage of another code | Inactive | No | not for the ledger |
| PR115 | PENSION | typed for each person | Inactive | No | not for the ledger |
| PR116A | NATIONAL HOUSING FUND ARREARS | typed for each person | Inactive | No | not for the ledger |
| PR120 | POVERTY ALLEVIATION ARREARS | loan | Active | No | not for the ledger |
| PR301 | PAYE TAX | fixed amount by rank | Active | Yes | not for the ledger |
| PR302 | RENT | fixed amount by rank | Active | Yes | not for the ledger |
| PR303 | MESS BILLS | fixed amount by rank | Inactive | No | not for the ledger |
| PR304 | PAYE TAX ARREARS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PR305 | DEPENDANT FUND | fixed amount by rank | Inactive | No | Dependant Fund, contribution |
| PR306 | OVERPAYMENT RECOVERY | typed for each person | Active | Yes | not for the ledger |
| PR307 | ELECTRICITY BILL | fixed amount by rank | Active | No | not for the ledger |
| PR308 | NAVIP | fixed amount by rank | Inactive | No | NAVIP, contribution |
| PR309 | NATIONAL HOUSING FUND | a percentage of another code | Active | Yes | not for the ledger |
| PR310 | REFUSE DISPOSAL DEDUCTION | fixed amount by rank | Inactive | No | not for the ledger |
| PR311 | PAY CUT | typed for each person | Active | Yes | not for the ledger |
| PR312 | RENT ARREARS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PR313 | ELECTRICITY BILL ARREARS DEDUC | typed for each person | Active | No | not for the ledger |
| PR314 | NHF ARREARS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PR315 | DEPENDANT FUND ARRS | typed for each person | Active | No | Dependant Fund, contribution |
| PR316 | MESS BILL ARRS | typed for each person | Active | No | not for the ledger |
| PR317 | NAVIP ARREARS | typed for each person | Active | No | NAVIP, contribution |
| PR318 | RENT SUBSIDY RECOVERY | typed for each person | Active | No | not for the ledger |
| PR319 | NDC ALUMNI SUB | typed for each person | Active | No | not for the ledger |
| PR320 | ESTACODE REFUND | typed for each person | Active | Yes | not for the ledger |
| PR321 | FOREIGN COURSE LIABILTY | typed for each person | Active | No | not for the ledger |
| PR322 | NN MICROFINANCE VOLUNTARY SAV | typed for each person | Active | Yes | not for the ledger |
| PR323 | NN COOPERATIVE MORTGAGE LOAN | typed for each person | Active | Yes | not for the ledger |
| PR901 | ARREARS DEDUCTION | typed for each person | Inactive | No | not for the ledger |
| PR905 | CPS ARREARS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PL301 | PPCF SCHEME | typed for each person | Active | No | not for the ledger |
| PL302 | SALARY ADVANCE | typed for each person | Active | No | not for the ledger |
| PL303 | RENT ADVANCE | not said | Active | No | not for the ledger |
| PL304 | F.G.S.H. LOAN | typed for each person | Active | Yes | not for the ledger |
| PL305 | PRESIDENTIAL MVA | not said | Active | No | not for the ledger |
| PL306 | WELFARE LOAN | typed for each person | Active | Yes | Welfare Loan, loan |
| PL307 | F.G.S.H. (2ND) LOAN | typed for each person | Active | Yes | not for the ledger |
| PL308 | POVERTY ALLEVIATION LOAN | loan | Active | No | not for the ledger |
| PL309 | POST SERVICE HOUSING SCHEME | loan | Inactive | No | not for the ledger |
| PL310 | PPCFS REGISTRATION FEE | typed for each person | Active | No | not for the ledger |
| PL311 | CNS CAR REFURBISHING LOAN | typed for each person | Active | Yes | Car Refurbishing Loan, loan |
| PL312 | CNS 2ND CAR LOAN | loan | Active | No | Car Refurbishing Loan, loan |
| PL313 | F.G.S.H. ARRS DEDUCTION | typed for each person | Active | Yes | not for the ledger |
| PL314 | SALARY ADVANCE ARRS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PL315 | PRESIDENTIAL MVA ARREARS DEDUC | typed for each person | Active | No | not for the ledger |
| PL316 | APPAYE LOAN | loan | Active | No | not for the ledger |
| PL317 | APPAYE LOAN 2ND | typed for each person | Active | No | not for the ledger |
| PL318 | WELFARE LOAN ARREARS DEDUCTION | typed for each person | Active | No | Welfare Loan, loan |
| PL319 | CNS CAR LOAN ARREARS DEDUUCTIO | typed for each person | Active | No | Car Refurbishing Loan, loan |
| PL320 | PPCFS ARREARS DEDUCTION | typed for each person | Active | No | not for the ledger |
| PL321 | APPAYE LOAN ARRS | typed for each person | Active | No | not for the ledger |
| PL322 | 2ND WELFARE LOAN | typed for each person | Active | No | Welfare Loan, loan |
| PL323 | FGSHL BOARD | loan | Active | Yes | not for the ledger |
| PL324 | SUNTRUST SAVING & LOAN ARREARS | typed for each person | Active | Yes | not for the ledger |
| PL325 | CNS OVERPAYMENT RECOVERY | typed for each person | Active | No | not for the ledger |
| PL326 | AQUILA LEASING | loan | Active | No | not for the ledger |
| PL327 | AQUILA DEDUCTION ARREARS | typed for each person | Active | No | not for the ledger |
| PL328 | AQUILA LEASING 2 | loan | Active | No | not for the ledger |
| PL329 | TRUSTBOND MORTGAGE | typed for each person | Active | No | not for the ledger |
| PL330 | NN MICRO FINANCE LOAN | typed for each person | Active | Yes | not for the ledger |
| PL331 | NN COOPERATIVE PERSONAL LOAN | typed for each person | Active | Yes | not for the ledger |
| PL332 | NN COOP PERSONAL LOAN ARRS DED | typed for each person | Active | No | not for the ledger |
| PL333 | NN MICRO FINANCE 2ND LOAN | typed for each person | Active | Yes | not for the ledger |
