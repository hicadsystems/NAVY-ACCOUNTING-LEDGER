---
title: Personnel
summary: Find a member, read their record, keep their beneficiaries, and refresh the members from payroll.
order: 30
module: members
---

**Personnel** has one record for each person payroll knows, whatever fund they are in. Members are copied from payroll. Nothing on a record is typed here except the beneficiaries: a mistake in a name, a rank or a bank account is corrected in payroll, and the next refresh brings it.

People of payroll class **Z** are not in the ledger and are not listed.

Where payroll does not give a detail, the record says **Not sent by payroll**.

## Personnel {#members-register screen=members.register}

The list opens on **Active Personnel**. **In-Active Personnel** lists those who left, and **All Personnel** lists both. The line under the title says when payroll was last read.

![The list of personnel](shot:members-list)

### Find a member {#members-find}

1. Open [Personnel](#members).
2. Type a name or a service number in the search box. The number is found however it is written: `NN/1234` and `nn 1234` are the same. A number the member had before finds them too.
3. To see one class only, choose it in **All Classes**.
4. Press the member to open the record.

### Print the list of personnel {#members-print-list}

1. Choose the tab and the class, and search if you need to.
2. Press **Print List**. It has everyone in that list, not only the page you see.

A list of more than 8,000 personnel is too long for one printout. Choose a class first.

### Read a member's record {#members-read-record}

The record has a tab for each thing the system holds about the member:

| Tab | What it shows |
|---|---|
| **Personal Details** | What payroll says about the member, the former service numbers, and **Linked Records**, a way to each of the other tabs |
| **Family** | Spouse, children and next of kin, from payroll |
| **Accounts** | The member's accounts in every fund, with the balance of each |
| **Contributions** | Month by month, what was expected and what came. In a fund collected once a year, what the whole year comes to |
| **Documents** | The documents with a line on the member's accounts |
| **Statement** | One account between two months, with the balance after each posting |
| **Beneficiaries** | Who receives what is due to the member |
| {needs="loans.register view"} **Loans** | The member's loans in the funds you work in, what each still owes, and a way to each |
| {needs="school.students view"} **School** | The member's children in the school, and those payroll has who are not in it |

![A member's record](shot:members-record-details)

**Cr** after a balance is money held for the member. **Dr** is money the member owes.

### Print a member's statement {#members-print-statement}

1. Open the member and press **Statement**.
2. Choose the account in **Fund**, and the months in **From** and **To**.
3. Press **Print Statement**. The statement opens in the preview. See [Previewing and Printing](#getting-started-pdf-preview).

![A member's statement](shot:members-record-statement)

## Beneficiaries {#members-beneficiaries screen=members.beneficiaries}

A member may name one beneficiary or several, each with a share in per cent. The shares may have two decimals and may not be more than 100 in all. Shares that make less than 100% may be saved, but no claim is paid until they make 100%. A change counts only when a second person has approved it, and the lists that were in force before are kept.

![A change that waits for approval](shot:members-beneficiaries-tab)

### Add a beneficiary {#members-add-beneficiary needs="members.beneficiaries add"}

1. Open the member and press **Beneficiaries**.
2. Press **Add Beneficiary**. If payroll already has the person, press **Use** beside their name under **From Payroll** instead: the form opens with what payroll knows.
3. Type the **Name** and choose the **Relationship**.
4. Type the **Share %**. The line under it says how much is not given to anyone yet.
5. Type the phone, the address and the bank account if you have them.
6. Press **Send for Approval**.

![Adding a beneficiary](shot:members-add-beneficiary-form)

To add several, send them one after another: they wait together as one change.

### Change or remove a beneficiary {#members-edit-beneficiary needs="members.beneficiaries edit"}

1. Press **Edit** beside the person.
2. Make the change, or press **Remove**.
3. Press **Send for Approval**. The list in force stays until a second person approves.

### Approve a change of beneficiaries {#members-approve-beneficiaries needs="members.beneficiaries approve"}

1. Open the member and press **Beneficiaries**. The change is at the top, in its own box.
2. Compare it with the paper the member signed.
3. Press **Approve**. To send it back, press **Reject** and give the reason.
4. If **Confirm It Is You** opens, give your password.

You cannot approve a change you entered, and nobody enters or approves a change of their own beneficiaries.

### See who was a beneficiary before {#members-earlier-beneficiaries}

1. On the **Beneficiaries** tab, press **Earlier Lists**.
2. Read the lists, the newest first. A change that was rejected is there too, with the reason.

## Refresh From Payroll {#members-refresh screen=members.refresh}

The members are read from payroll every day, and whenever someone asks. Payroll is only read: nothing is ever written to it. The page says what the last reading found, and its tabs list each change.

![What the last reading found](shot:members-refresh-page)

| Words | What they mean |
|---|---|
| **Added** | New in payroll |
| **Changed** | A detail is different. The tab says what it was and what it is now |
| **Left** | Payroll has a date of leaving |
| **Returned** | Left before, and is in service again |
| **Renumbered** | The service number changed, and the name and bank account show it is the same person |
| **Not Found** | No longer in payroll, with no date of leaving |
| **To Settle** | A person must say who a number belongs to |

### Refresh the members now {#members-refresh-now needs="members.refresh add"}

1. Open [Refresh From Payroll](#members/refresh) and press **Refresh Now**.
2. Press **Refresh Now** again. The page follows the reading and says **Members refreshed.** at the end.

If payroll cannot be reached, the page says so and the members stay as they were. Try again later, and tell an administrator if it goes on.

### When the reading stops to ask {#members-refresh-asks needs="members.refresh approve"}

If many members would vanish at once, something may be wrong in payroll. The reading then changes nothing and the page says **The last reading stopped to ask**.

1. Ask payroll whether so many people really left.
2. If it is right, press **Go On With It** and confirm who you are. If it is not, wait until payroll is put right and refresh again.

### Settle a number {#members-settle-number needs="members.refresh add"}

When a service number is gone from payroll and it is not plain why, the system does not guess. The question waits under **To Settle**.

1. Compare the two people shown: the names, the dates of birth and the ranks.
2. Press **Settle**.
3. Choose **The same person** if the number was changed, and check **Who It Is Now**. Choose **Nobody else: they left** if the person left.
4. Type the **Reason** and press **Send for Approval**.

![Settling a number](shot:members-settle-form)

With **The same person**, the member keeps their accounts and history, and the old number is kept as a former one.

### Approve the answer {#members-approve-settle needs="members.refresh approve"}

1. Under **To Settle**, read the answer and the reason.
2. Press **Approve** and confirm who you are, or press **Refuse** and give the reason. Joining two records cannot be undone.

You cannot approve an answer you gave, or one about your own record.

```shot members-list
open: #members
as: accountant
crop: #app-main
height: 640
marks:
  1: searchbox | Find a name or a service number
```

```shot members-record-details
open: #members
as: accountant
do:
  - click: css #app-main tbody tr:has-text("NN/90003"), #app-main button:has-text("NN/90003")
  - wait: text "Linked Records"
crop: #app-main
height: 760
sources:
  - public/js/sections/members-record.js
```

```shot members-record-statement
open: #members
as: accountant
do:
  - click: css #app-main tbody tr:has-text("NN/90003"), #app-main button:has-text("NN/90003")
  - wait: text "Linked Records"
  - click: tab "Statement"
  - wait: button "Print Statement"
crop: #app-main
marks:
  1: button "Print Statement" | The statement as a PDF
sources:
  - public/js/sections/members-record.js
```

```shot members-beneficiaries-tab
open: #members
as: approver
do:
  - click: css #app-main tbody tr:has-text("NN/90003"), #app-main button:has-text("NN/90003")
  - wait: text "Linked Records"
  - click: tab "Beneficiaries"
  - wait: button "Approve"
  - scroll: button "Approve"
crop: #app-main
marks:
  1: button "Reject" | Send it back with a reason
  2: button "Approve" | The change is then in force
sources:
  - public/js/sections/members-record.js
  - public/js/sections/members-beneficiaries.js
```

```shot members-add-beneficiary-form
open: #members
as: accountant
do:
  - click: css #app-main tbody tr:has-text("NN/90017"), #app-main button:has-text("NN/90017")
  - wait: text "Linked Records"
  - click: tab "Beneficiaries"
  - wait: button "Add Beneficiary"
  - click: button "Add Beneficiary"
  - wait: button "Send for Approval"
  - fill: label "Name *" = TANKORI Amina
  - fill: label "Share % *" = 60.00
crop: modal
marks:
  1: button "Send for Approval" | A second person approves it
sources:
  - public/js/sections/members-beneficiaries.js
```

```shot members-refresh-page
open: #members/refresh
as: accountant
crop: #app-main
marks:
  1: button "Refresh Now" | Read payroll now
```

```shot members-settle-form
open: #members/refresh
as: accountant
do:
  - click: button "Settle NN/90013"
  - wait: button "Send for Approval"
  - click: css #overlay-root input[value="same"]
  - fill: css #overlay-root textarea = The number was changed in November
crop: modal
marks:
  1: button "Send for Approval" | A second person approves it
```
