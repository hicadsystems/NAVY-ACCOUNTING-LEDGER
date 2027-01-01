---
title: Static Table
summary: Keep the lists that other screens pick from: ranks, states, local governments, relationships and banks.
order: 100
module: tables
---

The **Static Table** pages hold the lists the other screens choose from. Each table has its own tab under **Static Table**: **Rank**, **States**, **Local Government**, **Relationship** and **Bank**. Every tab works the same way. You may open only the tabs your role allows, and use only the buttons it allows.

## How Every Table Works {#tables-engine needs="tables.states view"}

Each tab is a searchable list, 25 rows to a page. Press a row, or **Edit** at the end of it, to open it. If you may not change the table, the button reads **View**. Every change is kept in the Audit Trail.

![A static table](shot:tables-states-list)

### Find a value {#tables-find-value}

1. Open **Static Table** in the sidebar and press the tab you need.
2. Type words in the search box. The list narrows as you type.
3. Press **Print List** to open the list as a PDF. It follows your search.

### Add a value {#tables-add-value needs="tables.states add"}

1. Open the tab.
2. Press the add button at the top right. It is named for the table, for example **Add State**, or **Create Relationship**.
3. Fill in the fields. A field that may stay empty says **(Optional)**.
4. Choose the **Status**: **Active** or **Inactive**.
5. Press **Save**.

Every name is unique, and so is every code. A name or code that is already used is refused. Two states may each have a local government of the same name.

![The Add Local Government dialog](shot:tables-add-local-government)

### Edit a value {#tables-edit-value needs="tables.states edit"}

1. Press **Edit** at the end of the row.
2. Change the fields.
3. Press **Save**.

### Delete a value {#tables-delete-value needs="tables.states edit, tables.states delete"}

1. Press **Edit** at the end of the row.
2. Press **Delete**.
3. Confirm.

A value that records use cannot be deleted. The dialog says where it is in use, for example **In use: 3 local governments**. Choose **Inactive** in **Status** instead. An inactive value leaves the dropdown lists, and the records that hold it still show it.

![A state that is in use](shot:tables-state-in-use)

> **Important:** Never delete a value to hide it. Make it **Inactive**. Deleting is for a value added by mistake that nothing uses.

## What Each Table Holds {#tables-contents needs="tables.states view"}

| Tab | What it holds |
|---|---|
| {needs="tables.rank view"} [Rank](#tables/rank) | The rank, a **Code** of up to ten letters such as `LTCDR`, and an **Order**, a whole number from 1 to 999. The lowest comes first. **Amount May Be Blank** is Yes for **Contract** and **Retired**: on Pay Per-Rank they may have no amount |
| {needs="tables.states view"} [States](#tables/states) | The state and a **Code** of up to five letters |
| {needs="tables.local-government view"} [Local Government](#tables/local-government) | The local government, its **State**, and a **Code** which may stay empty |
| {needs="tables.relationship view"} [Relationship](#tables/relationship) | The relationship and a **Code** which may stay empty |
| {needs="tables.bank view"} [Bank](#tables/bank) | The bank, the **Code** payroll uses for it, and the **Branch**. Without the code, a member's record shows payroll's code in place of the bank's name |

```shot tables-states-list
open: #tables/states
as: admin
crop: #app-main
height: 520
marks:
  1: searchbox | Find a value
  2: button "Print List" | The list as a PDF
  3: button "Add State" | Add a value
```

```shot tables-add-local-government
open: #tables/local-government
as: admin
do:
  - click: button "Add Local Government"
  - wait: button "Save"
crop: modal
marks:
  1: button "Save" | Save the value
```

```shot tables-state-in-use
open: #tables/states
as: admin
do:
  - click: css #app-main tbody tr, #app-main div.space-y-2 > button
  - wait: button "Save"
crop: modal
marks:
  1: button "Delete" | Refused while the state is in use
```
