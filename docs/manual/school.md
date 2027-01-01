---
title: School
summary: Keep the students, charge a term, take in what the schools pay, and pay school fees from students' claims.
order: 80
module: school
---

**School** runs the Welfare Schools Insurance Scheme. Each active student is charged once a term. The school collects the charge and sends it with a list. When a parent or sponsor dies, the student is put **on claim**: a sum is set aside, and the student's school fees are paid from it term by term.

Every step that moves money is entered by one person and approved by another, and is posted to the ledger when it is approved.

## Overview {#school-overview screen=school.home}

The boxes at the top count the students, those on claim and the defaulters, and say what the present term charged, what was received and what waits for a second person. Press a box to open its list. Under them each school has its own line.

**Waiting for Approval** names everything of the school that waits, and who entered it. Press one to open it. **Parents to Link** counts the students whose parent nobody has linked yet. A line says that the school agrees with the ledger; if it does not, each difference is named at the top.

![The School Overview](shot:school-overview-page)

## Student Records {#school-students screen=school.students}

The page has five tabs:

| Tab | What it lists |
|---|---|
| **Existing Students** | Every student in the scheme now |
| **Former Students** | Those who left, with the reason and the day |
| {needs="school.parents view"} **Parent** | The members and civilians who have a student |
| {needs="school.parents view"} **Guardian** | Who stands for a student that has no parent recorded |
| **To Link** | Students with an old parent name, or none, and no parent linked |

![Existing Students](shot:school-students-list)

### Find a student {#school-find-student}

1. Open [Student Records](#school/students).
2. Type the registration number or a name in the search box.
3. To see one school only, choose it in **All Schools**.
4. To see only those on claim, or only those who are not, choose it in **Active and On Claim**.
5. To see only students with something missing, choose it in **All Details** ([below](#school-not-given)).
6. Press the student to open the record. **Payments** has each term charged and the money held. **History** lists every change, with who made it and when.

![A student's record](shot:school-student-page)

### Complete what is not given {#school-not-given}

The old records leave some things blank: the sex, the age, the enrolment date or the parental status. Such a student shows **Not Given** there, on every page, printout and Excel file.

1. Open [Student Records](#school/students).
2. In **All Details** choose **Something Not Given**, or one thing, such as **Sex Not Given**.
3. To ask one school, choose it in **All Schools** and press **Print List**. The printout has the same students.
4. When the answer is there, open the student, press **Edit**, enter it and press **Save Changes**.

You can correct another thing of such a student and leave the rest as it is. Once something is given it can be corrected, but not emptied.

> **Note:** The **Parental Status** decides the school fee. While it is not given, no school fee is paid from the student's claim, and the remark says so. For a member's child it comes from the member's payroll class.

### Add a student {#school-add-student needs="school.students add"}

1. Open [Student Records](#school/students) and press **New Student**.
2. Say who the parent is. For **A Member**, type the service number or name and choose the member. For **A Civilian**, choose the person, or tick **A new parent, not in the list** and enter them. Choose **Not Known** when nobody can say yet.
3. For a member, choose the child. Payroll's date of birth is filled in and is not typed. When payroll does not have the child, choose **A child payroll does not have**.
4. Enter the registration number, the names, the sex and the date of birth. The age is worked out.
5. Choose the school, then the class. Only the classes of that school's level are offered.
6. Press **Save Student**.

![The form of a new student](shot:school-student-form)

> **Tip:** A guardian is recorded only while no parent is. Choose **Not Known** and the form asks for the guardian.

If the form says **This registration number is already used.**, search for the number: the student is there already. A child of payroll's can be one student only, so a child already in the school cannot be chosen.

### Correct a student {#school-edit-student needs="school.students edit"}

1. Open the student and press **Edit**.
2. Change what is wrong: the class, the school, a name.
3. Press **Save Changes**. The history keeps what it was and what it became.

A field without a * was left blank by the old record and may stay so ([Not Given](#school-not-given)).

The registration number never changes. A member's own details come from payroll and are not changed here.

### Record that a student left, or came back {#school-change-status needs="school.students edit"}

1. Open the student and press **Change Status**.
2. Enter the day and the reason.
3. Press **Change Status**. The student moves to **Former Students**, or back to **Existing Students**. Nothing is deleted.

### Upload many students {#school-upload-students needs="school.students add"}

1. Open [Student Records](#school/students) and press **New Student Upload**.
2. Press **Download Template**. The sheet **Guidance** says what each column takes, and **Lists** has the schools and classes.
3. Fill the first sheet from row 5, one student a row, and save it.
4. Choose the file. Every row is checked and nothing is saved yet.
5. If rows have mistakes, each is named with its row. Correct the file and press **Choose Another File**.
6. When it says **No mistakes. Every row will be saved, or none.**, press the **Save** button.

![An upload with mistakes](shot:school-upload-window)

The same file a second time adds nothing: its registration numbers are used already. The file holds no parent, so the new students wait under **To Link**.

### Link a parent {#school-link-parent needs="school.students edit"}

The old records hold a parent's name only. The system proposes people with that name, and a person decides.

1. Open [Student Records](#school/students) and press **To Link**.
2. Press the student. The window shows what the old record says and who it might be.
3. Choose the right person. If none is right, choose **Another Member**, **A Civilian in the List** or **A Civilian Not in the List**.
4. Press **Link Parent**. If you are not sure, press **Leave for Later**.

![Who the parent is](shot:school-link-window)

> **Important:** **Surname Only** means that nothing but the surname agrees. Ask before you link.

### Keep a civilian parent or guardian {#school-civilians needs="school.parents edit"}

1. Open [Student Records](#school/students) and press **Parent** or **Guardian**.
2. Press the person. A civilian opens in a form; a member opens in Personnel.
3. Change the phone number, address or e-mail and press **Save Changes**.

## Payment Processing {#school-payments screen=school.payments}

The page has a tab for each job, in the order they are done:

| Tab | What it is for |
|---|---|
| **Print Payment Schedule** | Who is to pay for a term, and how much |
| **Payment Upload** | Each school with what is due and what came, and the files taken in |
| **Print Discrepancy Report** | Every row of an open file that differs from the schedule |
| **Payment Update** | The files not posted yet, and what each waits for |
| **Defaulter for the Year** | Who did not pay |

![Payment Upload, with each school's line](shot:school-payments-uploads)

### Print the payment schedule {#school-payments-schedule}

1. Open [Payment Processing](#school/payments).
2. Choose the term, and a school if you want one school only.
3. Press **Export to PDF** for the paper, or **Export to Excel**. A school can fill in the workbook and send it back as its payment file.

**Amount to Pay** is the charge less what money held paid of it. A student whose whole charge was paid by money held is not listed, and a line at the top says how many there are.

### Take in a school's payment file {#school-payments-upload needs="school.payments add"}

One file is of one school and one term.

1. Open [Payment Processing](#school/payments) and press **Payment Upload**, then the button **Payment Upload**.
2. Choose the term and the school. Enter the total on the school's advice if you have it: the rows must add up to it.
3. Choose the file. **Download Template** gives an empty one with the right columns.
4. If a row is wrong, the row and its mistake are named and nothing is saved. Correct the file and press **Choose Another File**.
5. Press **Save Upload**. The upload opens with its differences from the schedule.

The same file is not taken in twice.

### Settle the differences {#school-payments-settle needs="school.payments add"}

Nothing can be posted until every difference is settled. Each choice asks for a reason.

| What | What to choose |
|---|---|
| **Missing**: charged, but not in the file | **Defaulter**: the student owes the whole charge |
| **Short**: less than the charge came | **Defaulter**: the whole of it is owed, and the money that came is held for the next charge. **Correct**: only where the file was typed wrongly |
| **Over**: more than the charge came | **Hold**: the charge is paid and the rest is held for the next charge. **Correct**: only where the file was typed wrongly |
| **Unknown Student**: nobody has the number | **Match**: choose the student it is. **Hold**: the money is held. **Leave Out**: no money came for the row |

1. Open the upload from [Payment Processing](#school/payments), **Payment Update**.
2. Under **Differences**, press the choice beside the row, give the reason and confirm. **Change** takes a choice back.
3. When none is left, press **Payment Update** at the top. The upload goes to a second person.

![Differences of an upload](shot:school-payments-differences)

**Set Aside** keeps the upload on record without posting it. The school's file can then be taken in again.

### Follow the money held {#school-payments-held}

Money that came below or above a charge is held for the student. When the next term or session is approved, it pays the student's new charge, up to the charge. What is above it stays held for the one after. An old charge a student did not pay stays owed in full, and is paid by a late payment.

1. Open the student from [Student Records](#school/students) and press **Payments**.
2. **From Money Held** says how much of each charge was paid this way. **Money Held** lists what came, which charge it paid and what is left.
3. To see it for a whole file, open the upload. **Held**, **Used** and **Left** are beside each difference.

![The money held of a student](shot:school-student-held)

Money of a row nobody matched belongs to no student, so it stays held. So does the money of a student who left, or who is on claim and is not charged.

### Approve a payment {#school-payments-approve needs="school.payments approve"}

1. Open the payment from the [School Overview](#school), or from [Payment Processing](#school/payments), **Payment Update**.
2. Read **The Posting on Approval**: the accounts and the amounts.
3. Press **Approve and Post** and enter your password in **Confirm It Is You**. Or press **Reject** and give the reason.

![A payment that waits](shot:school-payments-waiting)

Whoever entered a payment, or settled a part of it, cannot approve it. Nor can the parent of a student in it.

### Record that a school sent nothing {#school-payments-none needs="school.payments add"}

1. Open [Payment Processing](#school/payments) and press **Payment Upload**.
2. Beside a school marked **Not Received**, press **Record as Defaulters** and give the reason.

No money moves. Each of its students who has not paid is a defaulter, and can still pay later.

### Take in a late payment {#school-payments-late needs="school.payments add"}

1. Open [Payment Processing](#school/payments) and press **Defaulter for the Year**.
2. Press the student. Enter the amount, the date it was paid and the receipt or teller number.
3. Press **Send for Approval**.

A part of the charge can be paid: the rest stays owed.

## Student Claims {#school-claims screen=school.claims}

**Claim Payment Proposal** lists the students on claim, with the claim, what was paid from it and what is left. **Claim School Reimbursement** lists the school fees paid from claims, by voucher. **Claim Status** shows one student's claim.

![The students on claim](shot:school-claims-list)

### Put a student on claim {#school-claims-initiate needs="school.claims add"}

A student has one claim, ever: when it is used up there is no second one. The amount follows the level of the school, primary or secondary.

1. Open [Student Claims](#school/claims) and press **Initiate Claim**.
2. Type the student's number or name and choose the student.
3. Choose why the student is eligible. Give a reason when it is **Another reason**.
4. Press **Send for Approval**.

For many students at once, press **Claim Upload**. One reason is given for the whole file.

### Pay a school's fees from its students' claims {#school-claims-pay needs="school.claims add"}

1. Open [Student Claims](#school/claims) and press **Claim School Reimbursement**, then the button of the same name.
2. Choose the school. Each student on claim there is listed with what is left, the school fee and what will be paid.
3. Check the voucher number and press **Send for Approval**.

A fee is never more than what is left: the remark says when a claim runs out, when the fee of the term is paid already, or when the parental status is not given. **Reimbursement Upload** pays fees from a file, each row its own amount.

![A school's fees paid from claims](shot:school-claims-pay-window)

### Approve a claim or a school fee {#school-claims-approve needs="school.claims approve"}

1. Open what waits from the [School Overview](#school).
2. Read who it is for and **The Posting on Approval**.
3. Press **Approve and Post** and enter your password, or **Reject** with a reason.

When a claim is approved its whole sum is set aside, and the student's status becomes **On Claim**.

When a school fee takes the last of a claim, the student becomes **Active** again at once and is charged from the next term that starts, not for the present one. The page says who, before you approve. The claim stays on record as **Used Up**: on **Claim Payment Proposal**, choose **No Longer on Claim** to see it. A student who has left stays **Inactive**.

### See one student's claim {#school-claims-status}

1. Open [Student Claims](#school/claims) and press **Claim Status**.
2. Type the student's number or name and choose the student.
3. Press **Export to PDF** for the Claim Summary.

## Reverse a mistake {#school-reversal}

Nothing that was posted is changed or deleted. It is reversed whole, by the opposite posting, and the last thing done is reversed first. If something was done after it, the page says what to reverse first. An upload whose held money paid a later charge waits until that term is reversed: the page names the term, and the money is then held again. A school fee that used up a claim is the same: once a term has charged the student, that term is reversed first, and the student is then **On Claim** again.

### Ask for a reversal {#school-reversal-ask needs="school.payments add"}

1. Open the upload, the claim, the voucher or the term.
2. Press **Reverse**, give the reason and press **Send for Approval**.

A second person opens it and presses **Approve Reversal**, or **Refuse the Reversal** with a reason. Until then the posting stands.

## School Administration {#school-admin screen=school.setup}

**Initiate Term** and **New Session Processing** start the next term. **School**, **School Fee** and **Class** are used as soon as they are saved. **Amounts** and **Accounts** wait for a second person.

![The schools](shot:school-admin-schools)

### Choose the fund and the accounts {#school-admin-accounts needs="school.setup edit"}

This is done once, before anything else. Until the accounts are approved, nothing that posts can be approved.

1. Open [School Administration](#school/admin) and press **Accounts**.
2. Press **Set the Accounts** and choose the fund the scheme belongs to.
3. Choose the six accounts. **Premiums Due** and **Claim Balances** are main accounts with nothing under them: the program opens an account under them for each school and each student on claim.
4. Press **Send for Approval**. A second person approves them on the same tab.

![The accounts the school posts to](shot:school-admin-accounts-set)

Once the school has posted, the fund and those two main accounts stay as they are.

### Start a term or a session {#school-admin-term needs="school.terms add"}

A new term charges every active student. A new session also moves each student up a class, and those in the last class leave as **Graduated**.

1. Open [School Administration](#school/admin) and press **Initiate Term**. After the Third Term, press **New Session Processing**.
2. Enter the date the term starts and press the button of the same name. The page shows what will move, what will be charged, and how much of it money held pays.
3. Read the checks. A red one says what must be done first, with a link to where it is done.
4. Press **Send for Approval**.

![The next term, prepared](shot:school-admin-term-preview)

### Approve a term {#school-admin-term-approve needs="school.terms approve"}

1. Open [School Administration](#school/admin) and press the tab the term waits under.
2. Read the charges, the classes and the posting. **From Money Held** is what was held for the students and pays a part of their new charge.
3. Press **Approve and Start** and enter your password.

A term is started once. It can be reversed only while nothing was done in it.

### Add or change a school {#school-admin-school needs="school.setup add"}

1. Open [School Administration](#school/admin), press **School**, then **Add New School**.
2. Enter the code, name, address, state, city and level.
3. Press **Save**. The school can be chosen for a student at once.

To change a school, press it in the list. A school with students keeps its level. **Stop Using** keeps the school and its students, and offers it to no new student.

### Keep the classes {#school-admin-class needs="school.setup edit"}

1. Open [School Administration](#school/admin) and press **Class**.
2. Press **Edit** beside the class, or **New Class**.
3. Enter the name and the order. The order says which class comes next at a new session: from Creche to KG, NUR 1, NUR 2 and Primary 1, for example.
4. Press **Save Changes**.

### Set the school fees of a term {#school-admin-fees needs="school.setup add"}

1. Open [School Administration](#school/admin) and press **School Fee**.
2. Choose the session and the term. A line at the top says how many groups have no fee yet.
3. Press **Add** beside a group, enter the fee and press **Save**.

![School fees of a term](shot:school-admin-fee-list)

### Send new amounts for approval {#school-admin-amounts needs="school.setup add"}

The termly charge and the claim sum have one amount for primary and one for secondary, from a month on.

1. Open [School Administration](#school/admin) and press **Amounts**.
2. Press **New Amounts** and choose what changes and the month it starts.
3. Enter both amounts and press **Send for Approval**.

### Approve or reject amounts {#school-admin-approve needs="school.setup approve"}

1. Open [School Administration](#school/admin) and press **Amounts**.
2. Read the amounts that wait and press **Approve**, or **Reject** with a reason.
3. To approve, enter your password in **Confirm It Is You**.

![Amounts that wait](shot:school-admin-amount-list)

Whoever entered the amounts cannot approve them. Amounts cannot be approved once their first month has begun: reject them, and enter them again from a later month.

## School Reports {#school-reports screen=school.reports}

**Nominal Roll** lists the students, chosen by school, class, status and parental status, in the order you want. **Students Fin Record** shows one student's claim, every term charged and the money held. **School Summary Reports** counts the students of each school. **Printed From Their Own Pages** leads to the lists of payments and claims. **N/A** under **Strength** means that nobody has entered how many attend the school.

![The Nominal Roll](shot:school-reports-roll)

### Print or export a report {#school-print-report}

1. Open [School Reports](#school/reports) and press the report.
2. For the roll, choose the filters and the order. The paper and the workbook have the same ones. For **Students Fin Record**, choose the student.
3. Press **Print** or **Export to PDF** for the preview, or **Export to Excel**.

```shot school-overview-page
open: #school
as: school
crop: #app-main
height: 700
```

```shot school-students-list
open: #school/students
as: school
crop: #app-main
height: 640
marks:
  1: button "New Student" | Adds one student
  2: button "New Student Upload" | Adds many from an Excel file
  3: css #app-main [role="tab"]:has-text("To Link") | Students whose parent nobody has linked yet
```

```shot school-student-page
open: #school/students
as: school
crop: #app-main
do:
  - fill: searchbox = SWS-1021
  - click: css #app-main tbody tr:has-text("SWS-1021"), #app-main button:has-text("SWS-1021")
  - wait: button "Change Status"
```

```shot school-student-held
open: #school/students
as: school
crop: #app-main
do:
  - fill: searchbox = SWS-903
  - click: css #app-main tbody tr:has-text("SWS-903"), #app-main button:has-text("SWS-903")
  - click: tab "Payments"
  - wait: text "Money Held"
```

```shot school-student-form
open: #school/students
as: school
crop: modal
do:
  - click: button "New Student"
  - wait: heading "New Student"
```

```shot school-upload-window
open: #school/students
as: school
crop: modal
do:
  - click: button "New Student Upload"
  - wait: button "Download Template"
```

```shot school-link-window
open: #school/students
as: school
crop: modal
do:
  - click: css #app-main [role="tab"]:has-text("To Link")
  - fill: searchbox = SWS-900
  - click: css #app-main tbody tr:has-text("SWS-900"), #app-main button:has-text("NWOKELU")
  - wait: heading "Who Is the Parent?"
```

```shot school-payments-uploads
open: #school/payments
as: school
crop: #app-main
height: 640
do:
  - click: tab "Payment Upload"
  - wait: text "Not Received"
marks:
  1: button "Payment Upload" | Takes in a school's file
```

```shot school-payments-differences
open: #school/payments
as: school
crop: viewport
do:
  - click: css #app-main [role="tab"]:has-text("Payment Update")
  - click: css #app-main tbody tr:has-text("Being Settled"), #app-main button:has-text("Being Settled")
  - wait: text "Unknown Student"
  - scroll: text "Unknown Student"
```

```shot school-payments-waiting
open: #school/payments
as: approver
crop: viewport
do:
  - click: css #app-main [role="tab"]:has-text("Payment Update")
  - click: css #app-main tbody tr:has-text("Waiting for Approval"), #app-main button:has-text("Waiting for Approval")
  - wait: button "Approve and Post"
  - scroll: text "Waiting for Approval: Payment Update"
marks:
  1: button "Reject" | Sends it back with a reason
  2: button "Approve and Post" | Posts it to the ledger
```

```shot school-claims-list
open: #school/claims
as: school
crop: #app-main
height: 640
```

```shot school-claims-pay-window
open: #school/claims
as: school
crop: modal
do:
  - click: css #app-main [role="tab"]:has-text("Claim School Reimbursement")
  - click: button "Claim School Reimbursement"
  - wait: heading "Claim School Reimbursement · First Term 2026/2027"
  - click: css [role="dialog"] .custom-dropdown-wrapper[name="schoolId"] input:not(.custom-dropdown-hidden)
  - click: css .custom-dropdown-item:has-text("NNSS Ogbomoso")
  - wait: css [role="dialog"]:has-text("Each student on claim in the school")
```

```shot school-admin-accounts-set
open: #school/admin
as: school
crop: #app-main
do:
  - click: tab "Accounts"
  - wait: text "Now in Use"
```

```shot school-admin-term-preview
open: #school/admin
as: school
crop: #app-main
height: 860
do:
  - fill: css #app-main input[name="starts"] = 11/01/2027
  - click: button "Initiate Term"
  - wait: text "Checks Before Second Term 2026/2027"
```

```shot school-admin-schools
open: #school/admin
as: school
crop: #app-main
height: 640
do:
  - click: tab "School"
  - wait: button "Add New School"
marks:
  1: button "Add New School" | A school added is used at once
```

```shot school-admin-fee-list
open: #school/admin
as: school
crop: #app-main
height: 700
do:
  - click: tab "School Fee"
  - wait: button "Add New School Fee"
```

```shot school-admin-amount-list
open: #school/admin
as: approver
crop: #app-main
do:
  - click: tab "Amounts"
  - wait: button "Approve"
marks:
  1: button "Reject" | Sends them back with a reason
  2: button "Approve" | Puts them in force from their month
```

```shot school-reports-roll
open: #school/reports
as: school
crop: #app-main
height: 640
```
