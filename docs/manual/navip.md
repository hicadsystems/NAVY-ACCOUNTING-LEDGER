---
title: Navip
summary: Keep each member's Navip record of ranks and dates, see what the schedule comes to, and print the Navip reports.
order: 57
module: navip
---

A member's **Navip record** holds the date each rank was given, and whom the schedule is paid to. There is one record for each member. A change updates it, and what it was before is kept in its history.

The schedule is worked out from the record: for each rank, the months it was held, by calendar months, times the amount on **Pay Per-Rank** of the NAVIP fund for that rank and month. The last rank ends on the date the member left. The sum of the premiums is the **Premiums**, and the **Addition** on [Claim Type](#claims/types) is added once. A member who has not left is not worked out, and the list says why.

The NAVIP claim itself is entered on [Claim Application](#claims).

## Navip {#navip-records screen=navip.records}

The list of records, with what each comes to.

![Navip](shot:navip-list-page)

Choose a batch under **Batch**, or type a name or service number in the search box.

### Enter or change a member's record {#navip-change-record needs="navip.records edit"}

1. Open [Navip](#navip) and press the member. To start a record for a member who has none, press **Create Navip Record** and choose the member.
2. Press **Change Dates**.
3. Enter the **Batch**, the **Beneficiary**, the **Bank** and the **Account Number**.
4. Enter the date each rank was given, from the lowest rank held to the member's present rank.
5. Press **Save**.

![A member's Navip record](shot:navip-record-page)

The dates must follow the ranks in order. No date may be after today, the present rank must have its date, and no rank above it may have one. Each mistake is shown beside its rank.

### Print a member's schedule {#navip-print-record}

On the member's record, press **Print**. The paper shows each rank, its months and its premium, the addition and the total.

## Navip Report {#navip-report screen=navip.reports}

The payment schedule of a batch, or of the records entered between two dates, with the premiums, the addition and the total.

![Navip Report](shot:navip-report-page)

1. Open [Navip Report](#navip/schedule).
2. Under **By Batch**, choose the batch. Under **Claim Report By Date**, enter the two dates.
3. Press **Print** or **Excel**.

A record that cannot be worked out is counted at the top and left out of the totals.

## Pay Per-Rank {#navip-amounts screen=navip.records}

The amounts of the NAVIP fund by rank, a month at a time. They are set on [Pay Per-Rank](#contributions/rates) of Contribution, in the NAVIP fund. When the fund is collected once a year, the amount is the year's, and a month counts as a twelfth of it.

### See the amounts in force {#navip-see-amounts}

1. Open [Pay Per-Rank](#navip/amounts) under **Navip**.
2. Choose the set in **Effective Month**. Each rank shows **A Year** and **A Month** when the fund is collected once a year, or the amount of a month otherwise.
3. {needs="contributions.rates view"} To change them, press **Change in Pay Per-Rank** at the top right. [Pay Per-Rank](#contributions/rates) of Contribution opens in the NAVIP fund, where the new amounts are entered and a second person approves them.

![Navip Pay Per-Rank](shot:navip-amounts-page)

```shot navip-list-page
open: #navip
as: approver
```

```shot navip-record-page
open: #navip/8
as: accountant
```

```shot navip-report-page
open: #navip/schedule
as: auditor
```

```shot navip-amounts-page
open: #navip/amounts
as: approver
```
