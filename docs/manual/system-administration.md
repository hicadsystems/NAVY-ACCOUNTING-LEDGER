---
title: System Administration
summary: Manage accounts, roles and their privileges, reset passwords, read the Audit Trail and see the settings.
order: 120
module: admin
---

System Administration is for the people who look after who may use NAVY ACCOUNTING LEDGER and what they may do. It has five pages: **Manage Users**, **Manage Roles**, **Manage Password**, **Audit Trail** and **Settings**.

Every person who signs in has one **account**, with a user name, a full name and one **role**. A role is a set of **privileges**. A privilege is one action (**View**, **Add**, **Edit**, **Delete** or **Approve**) on one screen. The server checks the privileges on every request, and the screens hide what a person may not use.

Nobody can reach beyond their own role. Unless you are an administrator, an account or a role that holds a privilege you lack is yours to read but not to change: the buttons are not shown, and that role is not among the ones you can give.

## Manage Users {#admin-users screen=admin.users}

The page lists the accounts with the user name, the name, the role and the status. Search by user name, name or email, and filter by role and by status.

![Manage Users](shot:admin-users-list)

### Add a user {#admin-add-account needs="admin.users add"}

1. Open [Manage Users](#admin/users).
2. Press **Add User**.
3. Type the **Email** if you have it. It is optional. Forgot Password sends its code to this address.
4. Type the **User Name**. It is what the person types to sign in: 3 to 50 letters, digits, dots, hyphens or underscores. It cannot be changed later.
5. Type the **Full Name**. If the person is a member, choose them in **Personnel** instead: the name is then the member's.
6. Choose the **Role**. The list has the roles you may give. Type the **Phone** if you have it.
7. Press **Add User**.
8. Read the one-time password. It is shown once. Give it to the person, then press **I Have Noted It**.

The person chooses their own password at the first sign-in, then sets up two-step sign-in with an authenticator app on their phone. Only an administrator may add an administrator.

> **Important:** The one-time password is shown only once and is kept nowhere. Write it down only to give it to the person.

![The Add User dialog](shot:admin-add-account-dialog)

### Edit an account {#admin-edit-account needs="admin.users edit"}

1. Press the account in the list.
2. Press **Edit**.
3. Change the email, the name, the **Role** or the phone.
4. Press **Save**.

### Link an account to a member {#admin-link-member needs="admin.users edit"}

A member who also signs in here should have their account linked to their record. The account then takes the member's name and follows it when payroll changes it, and the system keeps the person from approving anything about their own record. Only an administrator links an account.

1. Press the account, then **Edit**.
2. Type the service number or name in **Personnel** and press the member.
3. Press **Save**. To undo it later, press **Take Off** and then **Save**.

A member has one account at most.

### What you may not change {#admin-account-limits needs="admin.users edit"}

You cannot change the role of your own account. The last active administrator cannot be moved to another role. Only an administrator may change an administrator's account, or give that role. An account whose role holds a privilege yours lacks cannot be changed by you either, its email address included: you see it without its buttons.

### Deactivate or reactivate an account {#admin-deactivate-account needs="admin.users edit"}

1. Press the account.
2. Press **Deactivate**. The box says the person's sessions end now and they cannot sign in until the account is reactivated.
3. Press **Deactivate** again to confirm.
4. To bring the account back, press the account and press **Reactivate**, then confirm.

Nothing is deleted. You cannot deactivate your own account, or the last active administrator.

![An account](shot:admin-account-dialog)

### Reset a password from the account {#admin-reset-from-account needs="admin.users edit, admin.password edit"}

1. Press the account.
2. Press **Reset Password**.
3. Press **Reset Password** again to confirm. A one-time password is made and shown once. Two-step sign-in stays on: the person still needs their code.

### Unlock a locked account {#admin-unlock-account needs="admin.users edit"}

An account locks for a while after too many wrong passwords or codes. The list and the account show **Locked**, and the account shows **Locked Until**.

1. Press the account.
2. Press **Unlock**. The person may sign in at once.

### Reset two-step sign-in {#admin-reset-two-step needs="admin.password edit"}

Do this when someone has lost their phone and their recovery codes, or changed phones without moving the app. Make sure you know who is asking.

1. Press the account.
2. Press **Reset 2FA**, then **Reset 2FA** again to confirm.
3. If **Confirm It Is You** opens, type your password, or choose **2FA Code** and type the code from your app. Press **Confirm**.
4. The person is signed out everywhere. At their next sign-in they set up two-step sign-in again.

You cannot reset your own: ask another administrator.

Resetting a password, unlocking and resetting two-step sign-in are not offered for an account whose role holds a privilege yours lacks.

## Manage Roles {#admin-roles screen=admin.roles}

The page lists the roles with their description, the number of users and the access. The **Administrator** role holds every privilege and is shown as **Full Access**.

![Manage Roles](shot:admin-roles-list)

### Read a role {#admin-read-role}

1. Open [Manage Roles](#admin/roles).
2. Press a role. The privilege grid opens. The screens are grouped under their module, with only the actions each screen has.
3. A pressed button is a privilege the role holds.

![A role's privileges](shot:admin-role-grid)

### Add a role {#admin-add-role needs="admin.roles add"}

You can give a role only the privileges your own role holds: the others are faded and cannot be pressed.

1. Press **Add Role**.
2. Type the **Name**. A **Description** is optional.
3. Press the privileges the role needs. Press **Select All** at a module to take all of its privileges.
4. Press **Add Role**.

### Change or delete a role {#admin-edit-role needs="admin.roles edit"}

1. Press the role.
2. Press privileges to turn them on or off. **Clear** turns off a module's.
3. Press **Save**. The change applies from the users' next request. Nobody is signed out.
4. {needs="admin.roles delete"} To remove a role no one uses, press the role, press **Delete** and confirm.

The **Administrator** role cannot be edited or deleted. A role that holds a privilege yours lacks opens to read only. A role that still has users cannot be deleted.

> **Tip:** Give a role only what its people need. A person who may not open a screen never sees its menu, tab or buttons, and the server refuses the request.

## Manage Password {#admin-password screen=admin.password}

Use this page when someone cannot sign in because they forgot their password.

![Manage Password](shot:admin-password-page)

### Reset a password {#admin-reset-password needs="admin.password edit"}

1. Open [Manage Password](#admin/password).
2. Type the person's **User Name** and press **Find**.
3. Check that the name shown is the right person.
4. Press **Reset Password** and confirm.
5. Read the one-time password. It is shown once. Give it to the person.

A one-time password is made and kept nowhere. The person's sessions end now. At the next sign-in they choose their own password before anything else opens, and two-step sign-in is still asked. You cannot reset your own password here: use **Change Password** in the account menu.

The account found here also has **Unlock** when it is locked and **Reset 2FA**: see [Unlock a locked account](#admin-unlock-account) and [Reset two-step sign-in](#admin-reset-two-step).

## Audit Trail {#admin-audit screen=admin.audit}

The Audit Trail records actions and saved changes: who, when, what, which table and record, and what changed field by field. It also records sign in, refused sign-ins, account lockouts, sign out, lock and unlock. It lists the newest first, 25 to a page. Nothing in it can be edited or deleted here.

![The Audit Trail](shot:admin-audit-page)

### Search the Audit Trail {#admin-search-audit}

1. Open [Audit Trail](#admin/audit).
2. Choose an **Action** or a **Table**.
3. Type a user name in **Performed By**, or a part of a record's key in **Record Key**.
4. Type dates in **From** and **To**, as dd/mm/yyyy.
5. Press **Search**. Press **Reset** to clear the filters.
6. Press a row to see the entry: who, the time, the table and record, the address, and **What Changed** with the **Before** and **After** of each field.

![An audit entry](shot:admin-audit-entry)

## Settings {#admin-settings screen=admin.settings}

Settings lists the values the business may change without a change to the system. **Sign-In Security** holds how many wrong tries lock an account, for how many minutes, and how long **Confirm It Is You** lasts.

![Settings](shot:admin-settings-page)

### Change a setting {#admin-change-setting needs="admin.settings edit"}

1. Open [Settings](#admin/settings).
2. Press **Edit** on the card.
3. Type the new numbers. Each box says what it may hold.
4. Press **Save**, then **Change**. It applies at once and is kept in the Audit Trail.

```shot admin-users-list
open: #admin/users
as: admin
crop: #app-main
height: 520
marks:
  1: button "Add User" | Add a user
```

```shot admin-add-account-dialog
open: #admin/users
as: admin
do:
  - click: button "Add User"
  - wait: label "Full Name *"
crop: modal
```

```shot admin-account-dialog
open: #admin/users
as: admin
do:
  - click: text "Chinedu Okeke"
  - wait: button "Edit"
crop: modal
marks:
  1: button "Deactivate" | Stop the account signing in
  2: button "Reset Password" | A new one-time password
  3: button "Edit" | Change it
  4: button "Reset 2FA" | Set up two-step sign-in again
```

```shot admin-roles-list
open: #admin/roles
as: admin
crop: #app-main
height: 520
marks:
  1: button "Add Role" | Add a role
```

```shot admin-role-grid
open: #admin/roles
as: admin
do:
  - click: text "Accountant"
  - wait: button "Save"
crop: modal
```

```shot admin-password-page
open: #admin/password
as: admin
do:
  - fill: label "User Name" = accountant
  - click: button "Find"
  - wait: button "Reset Password"
crop: #app-main
marks:
  1: button "Find" | Find the account
  2: button "Reset Password" | Make a one-time password
```

```shot admin-audit-page
open: #admin/audit
as: admin
crop: #app-main
height: 560
```

```shot admin-audit-entry
open: #admin/audit
as: admin
do:
  - click: css #app-main tbody tr, #app-main div.space-y-2 > button
  - wait: heading "What Changed"
crop: modal
```

```shot admin-settings-page
open: #admin/settings
as: admin
crop: #app-main
height: 440
```
