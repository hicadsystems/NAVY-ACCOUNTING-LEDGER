---
title: School
summary: Keep the students of the school scheme, their parents and guardians, the schools, classes, fees and amounts.
order: 80
module: school
---

**School** keeps the records of the Welfare Schools Insurance Scheme: every student, who the parent is, and the schools, classes and fees the scheme works with. It holds no payment and no balance.

## Overview {#school-overview screen=school.home}

The page counts the students of today: in all, by level, by school and by parental status. **Parents to Link** counts the students whose parent nobody has linked yet. **Waiting for Approval** lists new amounts that wait for a second person.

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
4. Press the student to open the record. **History** lists every change, with who made it and when.

![A student's record](shot:school-student-page)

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

## School Administration {#school-admin screen=school.setup}

**School**, **Class** and **School Fee** are used as soon as they are saved. **Amounts** wait for a second person.

![The schools](shot:school-admin-schools)

### Add or change a school {#school-admin-school needs="school.setup add"}

1. Open [School Administration](#school/admin) and press **Add New School**.
2. Enter the code, name, address, state, city and level.
3. Press **Save**. The school can be chosen for a student at once.

To change a school, press it in the list. A school with students keeps its level. **Stop Using** keeps the school and its students, and offers it to no new student.

### Keep the classes {#school-admin-class needs="school.setup edit"}

1. Open [School Administration](#school/admin) and press **Class**.
2. Press **Edit** beside the class, or **New Class**.
3. Enter the name and the order. The order says which class comes next at a new session.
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

**Nominal Roll** lists the students, chosen by school, class, status and parental status, in the order you want. **School Summary Reports** counts them for each school. **N/A** under **Strength** means that nobody has entered how many attend the school.

![The Nominal Roll](shot:school-reports-roll)

### Print or export a report {#school-print-report}

1. Open [School Reports](#school/reports) and press the report.
2. For the roll, choose the filters and the order. The paper and the workbook have the same ones.
3. Press **Print** for the preview, or **Export to Excel**.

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

```shot school-admin-schools
open: #school/admin
as: school
crop: #app-main
height: 640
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
