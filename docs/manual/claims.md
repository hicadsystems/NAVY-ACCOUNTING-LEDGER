---
title: Claim Processing
summary: Enter and approve claims on the funds, pay them by cheque, reverse a payment, and print the claim reports.
order: 55
module: claims
---

A claim goes through the same steps every time. One person enters the **claim**. Another approves it. Approved claims are then **paid** by one cheque or bank schedule, which a second person approves as well. Approving the payment posts it at once.

There are three kinds of claim:

| Claim | What it comes to |
|---|---|
| **NAVIP Claim** | The member's Navip schedule: the premiums of each rank for the months it was held, with the addition on [Claim Type](#claims/types). The member's own loans still owed are taken off |
| **Dependant Fund Claim** | The amount for one dependant at the member's rank, in the month of the claim. One claim for each dependant. Nothing is taken off |
| **Discharge Claim** | The member's balance on every contribution account of every fund, less the member's own loans still owed. Only when the member has no other claim |

A NAVIP or Dependant Fund claim is charged to the member's own contribution account in the claim's fund until that account is at nil. What is paid above that is charged to **Claims Paid to Members**.

A claim on the **Death of the member** is paid to the member's approved beneficiaries, by their shares. It cannot be approved until the approved shares make exactly 100%.

Nobody can approve what they entered, or a claim of their own.

## Claim Application {#claims-register screen=claims.register}

The page lists the claims of every fund.

![Claim Application](shot:claims-register-page)

The figures at the top are what waits for approval, what is approved and not paid, and what was paid this year.

| Tab | What it lists |
|---|---|
| **Claim Approval** | Claims a second person must decide, those approved and not paid yet, and those in a payment that waits |
| **Paid** | Claims that were paid |
| **Rejected or Reversed** | Claims that were refused, and claims whose payment was reversed |
| **All** | All of them |

### Enter a claim {#claims-enter-claim needs="claims.register add"}

1. Open [Claim Application](#claims) and press **Claim Application**, at the top right.
2. Fill in the form from the member's papers.
3. Press **Work It Out**. Every figure appears under the form, step by step, with the tests and who is paid.
4. Read the tests, then press **Send for Approval**.

![A claim that was worked out](shot:claims-application-form)

| Field | What to enter | Needed |
|---|---|---|
| **Service Number** | Type the number or the name, and choose the member | Yes |
| **Claim Type** | NAVIP Claim, Dependant Fund Claim or Discharge Claim | Yes |
| **Reason** | Leaving the service, Retirement, Death of the member, or Death of a dependant | Yes |
| **Claim Date** | The date on the claim's papers, not after today | Yes |
| **Dependant** | For a Dependant Fund claim, the dependant it is for | Yes, for that claim |
| **Beneficiary**, **Bank**, **Account Number** | Whom the claim is paid to. Left out on the death of the member, when the beneficiaries are paid | For payment |
| **Remarks** | What helps to find it again | No |

A claim is refused when it cannot be worked out, or when a claim of its kind already stands for the member. A claim that does not pass a test can be sent all the same, but it cannot be approved until that is put right.

| Test | It passes when |
|---|---|
| **The claim can be worked out** | Every figure the claim needs is there, such as the Navip record and the date the member left |
| **No claim of this type already** | The member has no other claim of the kind standing. For a Discharge, no claim of any kind |
| **The loans are not above the claim** | The member's loans still owed are not more than the claim |
| **The approved beneficiaries take the whole of it** | On the death of the member, the approved shares make 100% |
| **Where the money goes** | Whoever is paid has a bank and an account number |
| **The accounts of each fund are chosen** | Each fund the claim is paid from has its accounts for claims on [Claim Type](#claims/types) |

### Approve or reject a claim {#claims-approve-claim needs="claims.register approve"}

1. Open [Claim Application](#claims). Under **Claim Approval**, press the claim.
2. Read **How the Amount Is Worked Out** and the **Tests**. They are worked out again each time the page opens.
3. Press **Claim Approval** and confirm who you are.

![A claim waiting for approval](shot:claims-claim-page)

To refuse it, press **Reject** and give the reason. A claim that was approved can still be rejected until it is in a payment.

If the page says **A loan or balance has changed since this was approved**, the claim cannot be paid as it stands. Reject it, and enter it again on today's figures.

### Load many claims from Excel {#claims-upload-claims needs="claims.register add"}

1. Open [Claim Application](#claims) and press **Claim Application Upload**.
2. Press **Download Template**, and write one claim on each row.
3. Choose the file. Every mistake is named with its row, and nothing is saved while there is one.
4. Press the button that saves the claims. Each one waits for approval.

The same file, or the same batch, cannot be loaded twice. Where the amount in the file differs from what the claim works out to, both are shown to whoever approves it.

### Print a claim {#claims-print-claim}

On a claim's page, press **Calculation** for the working, or **Voucher** for the payment voucher. The paper opens to be printed or saved.

## Claim Application Approval {#claims-payments screen=claims.payments}

Approved claims are paid here, one at a time or many by one cheque or bank schedule.

![Claim Application Approval](shot:claims-payments-page)

### Pay approved claims {#claims-pay-claims needs="claims.payments add"}

1. Open [Claim Application Approval](#claims/payments) and press **Claim Application Approval**.
2. Tick the claims to pay.
3. Enter the **Cheque No** and the **Cheque Date**. When more than one claim is ticked, give the **Batch No** too.
4. Press **Send for Approval**.

### Approve a payment {#claims-approve-payment needs="claims.payments approve"}

1. Open [Claim Application Approval](#claims/payments) and press the payment that waits.
2. Read what approval posts in each fund.
3. Press **Approve and Post**, and confirm who you are.

The payment is posted in the open month. A cheque dated in a month that is closed is posted on the first day of the open month. The member's loans still owed are settled by the same approval.

### Reverse a paid claim {#claims-reverse-claim needs="claims.payments add"}

1. Open the claim from [Claim Application](#claims), under **Paid**.
2. Press **Claim Reversal** and write the reason. It waits for a second person.

{needs="claims.payments approve"} A second person opens the claim and presses **Approve the Reversal**. Every document of the claim gets its opposite, and each loan it settled is owed again. The claim can then be entered again.

## Claim Type {#claims-types screen=claims.types}

What can be claimed, and how much.

![Claim Type](shot:claims-types-page)

| Tab | What it holds |
|---|---|
| **Amounts by Rank** | The addition of NAVIP, and the Dependant Fund's amount for one dependant by rank, each from the month it takes effect |
| **Claim Type** | The claim types, the fund each is paid from, and whether loans are taken off |
| **Claim Accounts** | For each fund, the bank it pays claims from and its **Claims Paid to Members** account |

### Change the amounts {#claims-new-amounts needs="claims.types add"}

1. Open [Claim Type](#claims/types) and press **New Amounts**.
2. Choose the claim type and the month the amounts take effect.
3. Enter the addition, or the amount for each rank.
4. Press **Send for Approval**.

{needs="claims.types approve"} A second person approves them under **Amounts by Rank**. The amounts in force before stay as they were, for the months before.

### Set a fund's accounts for claims {#claims-choose-accounts needs="claims.types add"}

1. Open [Claim Type](#claims/types) and the **Claim Accounts** tab.
2. Press **Choose Accounts**, choose the fund, its bank and its **Claims Paid to Members** account.
3. Press **Send for Approval**. A second person approves it.

## Claim Report {#claims-reports screen=claims.reports}

![Claim Report](shot:claims-reports-page)

| Tab | What it shows |
|---|---|
| **Claim Report By Date** | The payment schedule of a claim type between two dates, one row for each person paid, with the total |
| **Claim Report By Personnel** | Every claim of one member |

### Print a claim report {#claims-print-report}

1. Open [Claim Report](#claims/reports).
2. Press **Claim Report By Date** and choose the **Start Date**, the **End Date**, the **Claim Type** and the **Status**. Or press **Claim Report By Personnel** and type two characters of the member's name or service number in **Service Number**.
3. Read the list on the page. {needs="claims.register view"} Press a row to open its claim.
4. Press **Print** for the paper, or **Excel** for a workbook. Both hold what the page shows.

```shot claims-register-page
open: #claims
as: accountant
marks:
  1: button "Claim Application" | Enters a new claim
```

```shot claims-application-form
open: #claims
as: accountant
do:
  click: button "Claim Application"
crop: modal
```

```shot claims-claim-page
open: #claims/4
as: approver
marks:
  1: button "Claim Approval" | Approves it, once the tests pass
```

```shot claims-payments-page
open: #claims/payments
as: approver
```

```shot claims-types-page
open: #claims/types
as: approver
```

```shot claims-reports-page
open: #claims/reports
as: auditor
```
