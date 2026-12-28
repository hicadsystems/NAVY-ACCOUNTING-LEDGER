# System administration: sign-in, fund choice, users, roles, menus, audit, messages, home pages

`W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`. Everything here is from reading the code; nothing was run. Table and column lists are in `sql/tables.md` (area `system-admin.md`). This area calls one stored procedure, `sr_getSchoolCount` (SQL not in the repository).

| Kind | Controller | File | Server check | What it is |
|---|---|---|---|---|
| MVC | AuditTrail | `W/Controllers/AuditTrailController.cs` | session fund only | despite the name, an account history printout (section 9.2) |
| MVC | Authentication | `W/Controllers/AuthenticationController.cs` | none | sign-in, sign-out, forgotten password |
| MVC | Base | `W/Controllers/BaseController.cs` | none | parent of Authentication, Home, Menu, Role, User |
| MVC | Demo | `W/Controllers/DemoController.cs` | session fund only | developer test of PDF printing |
| MVC | Home | `W/Controllers/HomeController.cs` | none | home page, school home, a second password reset |
| MVC | Menu | `W/Controllers/MenuController.cs` | none | menu entries |
| MVC | Role | `W/Controllers/RoleController.cs` | `[Authorize(Roles = "Administrator")]` | roles and their menus |
| MVC | User | `W/Controllers/UserController.cs` | none | user accounts |
| API | AccountController | `W/Controllers/Api/AccountController.cs` | none | sign-in by JSON; nothing calls it |
| API | DashBoardWidgetController | `W/Controllers/Api/DashBoard/DashBoardWidgetController.cs` | none | home page figures |

## 0. The worst findings

1. **User administration is open to anyone, without signing in.** `UserController` has no check at all (`W/Controllers/UserController.cs:16`) and there is no global one (`W/Startup.cs:146-152`). Anyone who can reach the server can create a user holding the Administrator role (`:63-85`, also by GET), change any user's e-mail, user name and roles (`:38-61`), switch a user off or on (`:107-125`) and read a user record **including the password hash, security stamp and reset code** (`:87-105`).
2. **Account takeover without signing in**, two ways: the above; or ask `/Home/ForgotPassword` to send a reset (`W/Controllers/HomeController.cs:86-117`), read the code from `/user/{id}`, post it with a new password to `/Home/ResetPassword` (`:199-229`). The second needs the reset mail to go out, because the code is saved after sending (`:102-106`).
3. **A deactivated user can still sign in.** `User.IsActive` is stored but never read at sign-in (`W/Services/AuthenticationService.cs:22-47`), although the failure message says "account inactive". Deactivating a role or a menu has no effect either (sections 7 and 8).
4. **Signing out does not clear the session** (`W/Controllers/AuthenticationController.cs:180-184`, `W/Services/AuthenticationService.cs:49-52`), and the check on 31 controllers only tests the session (section 1). Those pages stay open after sign-out.
5. **With more than one fund, sign-in looks the fund up by the wrong field** (section 2.3).
6. **There is no audit trail** (section 9).

## 1. Server-side authorisation, whole system

| Mechanism | Count | Where | What it really does |
|---|---|---|---|
| `[Authorize]` | 1 | `W/Controllers/RoleController.cs:15` (class) | signed in and in the role named `Administrator` |
| `[AllowAnonymous]` | 3 | `W/Controllers/AuthenticationController.cs:88, 138, 151` | nothing: there is nothing to exempt from |
| Global filters | 1 | `W/Startup.cs:150` (`ModelStateFilter`) | input validation only; **no** `AuthorizeFilter`, no policy, no `AddAuthorization` |
| `[SessionTimeout]` | 31 MVC controllers | `W/AuditService/SessionExpire.cs:7-19` | redirects to sign-out when the session has no `fundtypedescription` |
| `[ValidateAntiForgeryToken]` | 29 actions in 12 MVC controllers | per action | forged-request check only; no global one |
| Role tests in actions (`IsInRole`) | 0 | | |
| Role tests in views | 3 | `W/Views/Home/Index.cshtml:29, 47, 85` | hides widgets unless session `roleid` is 1; the APIs behind them are open |

`[SessionTimeout]` is not authentication: it does not ask who is signed in. It is satisfied by a session left after sign-out, or one whose 30-minute sign-in cookie has lapsed while the 60-minute session lives (section 3).

**Controllers with it (31):** AuditTrail, BalanceSheet, Beneficiary, CaptureFinancial, ClaimRegister, ClaimType, ContrDisc, Demo, FundType, InvestRegisterMvc, InvestmentRegister, LoanDisc, LoanPerRank, LoanPosition, LoanRegister, LoanRepayment, LoanSchedule, LoanType, MainAccount, MonthEndProcessing, Navips, NpfContribution, Person, Rank, Relationship, Stocks, Subsidiary, SuplusReport, TrialBalanceUpload, TrialbalanceReport, ViewPFFundRate.

**MVC controllers with no check of any kind (14 files, 13 excluding Base):** Authentication, BalsheetReport, Base, Home, Menu, SRClaimRecord, SRParentRecord, SRPaymentRecord, SRSchoolFee, SRSchoolRecord, SRSchoolReport, SRSesssion, SRStudentRecord, User. That is all of School, and BalsheetReport.

**API controllers: none of the 36 has any check** (35 are compiled; `Api/ReferenceTable/LoanDiscController.cs` is excluded, `W/NavyAccountWeb.csproj:21`):
- `Api/`: AccountController; `Claim/`: ClaimRegisterController, ClaimtypeController; `DashBoard/`: DashBoardWidgetController
- `ReferenceTable/`: BalanceSheet, Bank, Beneficiary, ChartofAccount, FundTypeCode, FundType, InvestRegister, LoanDisc, LoanPerRank, LoanStatus, LoanType, LoanTypeReview, Loandiscprocess, MainAccount, NpfContribution, PFfundRate, Person, Rank, StaticTables, Stock, SubType
- `StudentInsurance/`: ClaimRecordApi, GuardianRecordApi, ParentRecordApi, PaymentRecordApi, SchoolFeeApi, SchoolRecordApi, StudenRecordApi
- `Transaction/`: AccountHistory, FinancialDoc, LoanRegister, Navip

So every posting, approval, reversal and upload API can be called without signing in. Many pass `User.Identity.Name` to a procedure as `@globaluser` (for example `W/Controllers/Api/Transaction/FinancialDocController.cs:44`); for an anonymous caller it is null, and whether the call then fails depends on the procedure (UNCONFIRMED). That is not a control.

Pages that use the main layout would probably fail while drawing for an anonymous caller, because the menu reads the roles of an empty user (`W/Views/Shared/_Layout.cshtml:12`, `_Menu.cshtml:10`; inference, not run). The action has already run by then, and JSON, redirects, downloads and `Layout = null` pages are unaffected.

## 2. Sign-in and fund choice

### 2.1 Chain
`GET /` -> `HomeController.Index` (`W/Controllers/HomeController.cs:44-74`): no user, so view `Home/Login` -> Vue `LoginComponent` -> `GET api/FundTypeCode/getAllFundTypeCodes` (open; returns whole fund rows, `W/Controllers/Api/ReferenceTable/FundTypeCodeController.cs:19-26`) -> form to `AuthenticationController.Login` (`W/Controllers/AuthenticationController.cs:46-84`) -> `AuthenticationService.SignInUserAsync` -> ASP.NET Identity tables; `npffundType`.

### 2.2 Fields and rules

| Field | Rule | Evidence |
|---|---|---|
| UserName | required | `W/wwwroot/Vue/components/LoginComponent.vue:6`; `W/ViewModels/LoginViewModel.cs:10-11` |
| Password | required | `LoginComponent.vue:12` |
| Fund (`fundtype`) | hidden when there is one fund, else a list | `LoginComponent.vue:15-25, 64-73` |
| Remember me | no name, ignored; the cookie is always persistent | `LoginComponent.vue:29-30`; `W/Services/AuthenticationService.cs:39` |

- Look-up is by user name (`AuthenticationService.cs:24`). Lock-out on failure is off (`:39`, last argument). No attempt limit anywhere.
- Unknown user: "Account Not Found"; wrong password: "Password incorrect or account inactive" (`:29, 46`), so user names can be discovered.
- On failure the browser is sent back to the `Referer` with the message in `TempData` (`AuthenticationController.cs:52-56`), shown at `W/Views/Home/Login.cshtml:53`.
- `Login` has no verb attribute and no anti-forgery check (`AuthenticationController.cs:46`), so user name and password are accepted from a query string.
- The global filter answers a missing field with a bare 400 before the action runs (section 12).

### 2.3 How the fund is chosen (fault)
The list posts the fund's **row id** (`LoginComponent.vue:20`; the built bundle `W/wwwroot/dist/app.js` does the same). The server looks the fund up by **code** equal to that number (`AuthenticationController.cs:60`). With one fund the hidden field posts the code (`LoginComponent.vue:72`), which is right. With several funds the right one is chosen only if `Code` equals `Id` in `npffundType` (data, UNCONFIRMED). If no code matches, `getfundtypecode.Id` throws (`:61`) after the user is already signed in (`:50`), leaving a signed-in user with no fund, or with the previous one. If another fund's code matches, that fund is chosen silently.

### 2.4 How it is kept and used
Kept only in the server session, set once at sign-in (`AuthenticationController.cs:68-73`):

| Session key | From `npffundType` | Used by (examples) |
|---|---|---|
| `fundtypedescription` | `Description` | top bar (`W/Views/Shared/_Header.cshtml:78`); the `[SessionTimeout]` test |
| `fundtypecode` | `Code` | the fund filter in many MVC and API actions and some views (the most used key) |
| `fundtypeid` | `Id` | loans, claims, contributions, person, trial balance upload, dashboard |
| `processingYear`, `processingMonth` | same names | discrepancy and repayment screens (`W/Controllers/LoanDiscController.cs:288, 315`; `ContrDiscController.cs:336`; `TrialbalanceReportController.cs:171`) |
| `roleid` | (user's last role; set on the home page, `HomeController.cs:61-66`) | dashboard |

Consequences to know:
- There is no control to change fund. The user signs in again.
- The session is shared by all tabs of a browser, so signing in again for another fund changes the fund that already-open pages post to (follows from the mechanism; not run).
- Some pages copy the fund into the page and send it back to open APIs, so the server trusts the browser (`W/Views/Home/Index.cshtml:39, 57, 71, 84, 88`).
- The period is copied at sign-in and goes stale after a month-end run until the next sign-in.
- The period text is built by joining year and month with **no leading zero** (`LoanDiscController.cs:288, 315`; `ContrDiscController.cs:336`), so January 2025 reads `20251`. Stored periods may be in this form (see the import notes).

## 3. Session and cookie

| Item | Value | Evidence |
|---|---|---|
| Sign-in cookie | HttpOnly; 30 minutes; persistent; sliding renewal by library default; login path `/` | `W/Startup.cs:138-143`; `AuthenticationService.cs:39` |
| Session | 60 minutes idle; store is the library default (in process, UNCONFIRMED) | `Startup.cs:154-157, 194` |
| Cookie consent | configured, never switched on (no `UseCookiePolicy`) | `Startup.cs:39-44` |
| HTTPS | redirect and HSTS commented out | `Startup.cs:178, 181` |

## 4. Sign-out
`GET /Authentication/LogOut` (header link, `W/Views/Shared/_Header.cshtml:218`; school layout `_SchoolLayout.cshtml:222`) -> `Logout` (`AuthenticationController.cs:180-184`) -> `SignOutAsync` -> `Home/Index`. It does not call `Session.Clear`. It is also where `[SessionTimeout]` sends the user.

## 5. Forgotten and reset password (two separate flows, both live)

There is no "change my password" page and no way for an administrator to set a password: editing a user does not change it (`W/Controllers/UserController.cs:38-61`).

### 5.1 `Authentication` flow (the one the sign-in page links, `LoginComponent.vue:32`)
| Step | Behaviour | Evidence (`AuthenticationController.cs`) |
|---|---|---|
| Ask | e-mail address; unknown and known addresses get the same confirmation page | `:87-127` |
| Token | Identity reset token, 3 hours (`Startup.cs:68-71`); link built from the request's own scheme and host | `:102-104` |
| Send | Termii "email OTP" service, the whole text passed as the `code` field; the reply is ignored (section 10) | `:106-117` |
| Failure | the error is swallowed into a page message | `:119-124` |
| Reset | `GET ResetPassword?userId&code`, then POST with anti-forgery; new password 6 to 100 characters, confirmed | `:137-178`; `W/Models/ResetPasswordDataModel.cs:17-25` |
| Unknown user id | returns view `ResetPasswordConfirmation`, which does not exist | `:161-164` |
| Success | to `Home/Index` | `:167-170` |

The form carries only `Code`; `UserId` comes back through the query string (`W/Views/Authentication/ResetPassword.cshtml:52, 77`). Whether the e-mail actually arrives in usable form is UNCONFIRMED (depends on the Termii template).

### 5.2 `Home` flow (not linked from any page, but open)
| Step | Behaviour | Evidence (`HomeController.cs`) |
|---|---|---|
| Ask | "Email ID"; answers "Account not found" or "link has been sent", so addresses can be tested; no anti-forgery | `:86-117` |
| Code | a GUID, stored in plain text in `AspNetUsers.ResetPasswordCode`, **no expiry** | `:101-106` |
| Send | SMTP, host written in the code, sender address written in the code, link base from `ServerSettings:CentralServerAddress`; HTML sent as plain text | `:120-163` |
| Open link | `ResetPassword(id)` does not await the look-up, so **any** id shows the form | `:174-197` |
| Save | finds the user by the code, writes a password hash made by hand (PBKDF2-SHA1, 1,000 rounds), clears the code | `:199-229, 237-254` |

This path skips the password rules and does not change the security stamp, so existing sign-ins stay valid.

Password rules elsewhere: Identity requires only 4 characters with no other rule (`Startup.cs:56-64`); the Add User form requires 6 to 50 (`W/ViewModels/Users/UserViewModel.cs:25-29`).

## 6. Users (`/User/Index`)

Chain: `UserController` -> view `User/Index` (DataTables and a Bootstrap dialog; script in `W/Views/Shared/_Footer.cshtml`, about lines 175-250) -> `UserService` -> `UserManager`, `UserRoles` repository -> `AspNetUsers`, `AspNetUserRoles`, `AspNetRoles`. No API controller, no Vue component. Role check: **none**.

List (`UserController.cs:29-36`): every user, paged in the browser. Columns Full Name, Email Address, Status, and Activate or Deactivate (`W/Views/User/Index.cshtml:35-38, 48-65`).

| Dialog field | Rule | Saved to |
|---|---|---|
| Email | required, e-mail form, unique (`Startup.cs:63`) | `Email` |
| Username | required | `UserName` |
| First Name, Last Name | required | `FirstName`, `LastName` |
| Password, Confirm Pasword (sic) | required, 6 to 50, must match | `PasswordHash` (create only) |
| Active | **ignored**: create always sets true (`UserController.cs:73`), edit never touches it | |
| Roles | one choice from active roles (the control is single select) | `AspNetUserRoles` |

- A user is not tied to a member, service number or rank.
- Create (`UserController.cs:63-85`; `W/Services/UserService.cs:25-49`): the account is saved, then the role in a second save. The failure message is `result.Errors.ToString()`, which is a type name.
- Edit (`UserController.cs:38-61`; `UserService.cs:75-92`): removes all the user's roles, adds the chosen ones and **saves before** the user record is validated, so roles change even when the update fails. The dialog fills the password boxes with a fixed dummy string to get past validation (`_Footer.cshtml:197-198`).
- Activate or Deactivate is a GET link (`UserController.cs:107-125`). No guard against switching off yourself or the last administrator, and it does not stop sign-in (finding 3).
- No delete.
- Success and error messages are put in `TempData`, but no view on these three pages shows them, so failures are silent.
- `GET /user/{id}` returns the whole `User` object as JSON (`:87-105`); no property of the Identity user is excluded (`C/Entities/User.cs:7-22`).
- `BaseController` has two public methods, `GetCurrentUser` and `RefererUrl` (`W/Controllers/BaseController.cs:22-36`), which MVC treats as actions on the child controllers; `GetCurrentUser` would return the signed-in user's record, hash included (inference from MVC conventions, not run).

## 7. Roles (`/Role/Index`)

Chain: `RoleController` -> view `Role/Index` (script `_Footer.cshtml`, about lines 125-170) -> `RoleService` -> `RoleManager`, `RoleMenus` repository -> `AspNetRoles`, `RoleMenus`, `Menus`. The only controller with a role check.

List columns: Name, Status, Activate or Deactivate. Dialog: Name (required), Description (required), Menus (multi-select of **all** menus, inactive ones too), Active.

- A role is a named set of menu entries. **It grants nothing else**: apart from the word `Administrator` on this controller, no page or action tests a role. A user with no menu for a page can still open its address.
- Create (`RoleController.cs:62-83`, POST with anti-forgery): role saved, then menus. With no menu chosen the role is created but "Unable to create" is set (`W/Services/RoleService.cs:40-51`). The placeholder option "Select Menus" has value 0 and can be chosen (`W/Views/Role/Index.cshtml:106`).
- Edit (`RoleController.cs:40-60`; `RoleService.cs:88-100`): removes all the role's menus, adds the chosen ones, saves, then saves the role. No verb attribute, so it accepts GET. The Active box is ignored on edit. Renaming the role `Administrator` would lock everyone out of this page.
- Toggle status (`:86-104`): GET. `IsActive` only removes the role from the Add User list (`RoleService.cs:29-32`); users who hold it keep their menus and rights.
- No delete.

## 8. Menus and menu groups

### 8.1 Tables

| Table | Columns | Notes |
|---|---|---|
| `MenuGroups` | `Id`, `Name`, `Description`, `CreatedOn`, `UpdatedOn` | no page to maintain it |
| `Menus` | `Id`, `Name`, `Code` (unique), `Controller`, `Action`, `Description`, `MenuGroupId` (may be empty), `IsActive`, `CreatedOn`, `UpdatedOn` | `C/Entities/Menu.cs:8-30`; `W/Data/ApplicationDbContext.cs:84-86` |
| `RoleMenus` | `Id`, `MenuId`, `RoleId`, `IsActive`, `CreatedOn`, `UpdatedOn` | `C/Entities/RoleMenu.cs` |

### 8.2 How the sidebar is drawn
`W/Views/Shared/_Layout.cshtml:11-20` loads the current user with roles, role menus, menus and groups (`C/Repositories/UserRepository.cs:31-40`) on every page, and passes it through `_Header.cshtml:62` to `_Menu.cshtml`:
1. collect the menu rows of all the user's roles (`_Menu.cshtml:7-14`);
2. group them by menu group (`:16-19`);
3. entries with no group are drawn as top-level links `/Controller/Action` (`:27-37`); each group is a collapsible heading with its links (`:39-53`).

No sort order (whatever the database returns), no removal of duplicates across roles, and **no `IsActive` test** on menu, role menu, role or user (the lines for it are commented out, `:46-47`). The sidebar also shows the user name and an empty "Role:" (`_Header.cshtml:55-57`).

### 8.3 Menu page (`/Menu/Index`)
Role check: none. Columns Name, Status, Activate or Deactivate. There is no Add (the button is hidden, `W/Views/Menu/Index.cshtml:17-21`, and there is no action), so rows are put into the database directly.
- Edit dialog: Name, Code, Description, Controller and Action (read-only in the browser only), Menus Group. All of Name, Code, Description, Controller, Action are required (`W/ViewModels/Menus/MenuViewModel.cs:13-26`).
- `Update` (`W/Controllers/MenuController.cs:45-76`, any verb, no anti-forgery check) builds a new object and saves all its columns: `IsActive` is forced true and `CreatedOn`, `UpdatedOn` are lost (default dates).
- `ToggleStatus` (`:79-97`) is a GET; it changes a flag nothing reads.

### 8.4 Seeded entries
**Nothing is seeded.** The call is commented out (`W/Startup.cs:186-190`), the whole body of `Seeder.SeedData` is commented out (`W/Seeder.cs:19-35`) and no migration inserts rows. The commented code is from another system: groups "Admin" and "Reports" (`Seeder.cs:103-104`); entries Access Control, User Management, Employee, Summary Report, Status Report, Period Management (`:114-128`); roles Administrator, Field Officer, Supervisor (`:85-87`). Most of those controllers do not exist. The real menu list is in the old database only (UNCONFIRMED).

### 8.5 A second, fixed menu for School
Views using `W/Views/Shared/_SchoolLayout.cshtml` do not use the database menu. Its links are written in the file (`:55-195`), with no role check: New Student, New Student Upload, Existing Students, Former Students, Student on Claim; Print Payment Schedule, Payment Upload, Print Discrepancy Report, Payment Update; Initiate Claim, Cliam Upload (sic), Claim Payment Proposal, Reimbursement Upload, Claim School Reimbursement, Claim Status; Initiate Term, New session processing, Defaulter for the year; School, School Fee, Parent, Guardian; Nominal Role (sic), Students Fin Record, School summary Reports; Back To Main Page; a "Log Out" link with no target (`:193`; the working one is at `:222`).

## 9. Audit trail

### 9.1 What is audited: nothing
- There is no audit table, no audit service and no logging call in the controllers or services.
- `W/AuditService/AuditAttribute.cs` and `AuthorizeActionFilterAttribute.cs` are old .NET Framework code from another system and are **excluded from the build** (`W/NavyAccountWeb.csproj:19-20`); no action uses them.
- Sign-in, failed sign-in, sign-out, password reset, user, role and menu changes leave no record beyond `UpdatedOn` on some rows.
- Some business tables hold `createdby` and `datecreated` (the latest writer at best), and `@globaluser` is passed to many procedures; whether any procedure keeps a history is UNCONFIRMED.

### 9.2 The "Audit Trail" page is an account history printout (`/AuditTrail/Index`)
Chain: `AuditTrailController` (`W/Controllers/AuditTrailController.cs:29-56`) -> view `AuditTrail/Index` -> `AuditTrailservice` -> `C/Repositories/AuditRailRepository.cs` -> tables `npf_Histories`, `npf_Charts` -> view `AuditTrail/AuditReport` -> PDF by Wkhtmltopdf. Check: session fund only.

Input: Account (every chart account, all funds) and Year (first four characters of every history period; the whole history is loaded to build the list, `AuditRailRepository.cs:125-147`).

Logic:
1. opening row = history row for the account whose document number is `Open` + session fund code + last two digits of the year + `00` (`AuditTrailController.cs:48`; `AuditRailRepository.cs:60-78`); if none, amount 0 and period "0";
2. rows = that account's history with period greater than the opening row's period, skipping document numbers starting `Open` or `Mend` (`AuditRailRepository.cs:19-46`), ordered by document date;
3. columns Date, Document No, Remark, Amount (`netamt`), Balance.

Header: "RETRICTED" (sic), "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND", "NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS", "Audit Trail for <account> (<name>) produced on <now>", "Opening Balance as at Jan 1, <year> = <amount>". No totals, no signatures. Writes nothing.

Faults, do not copy:

| Fault | Evidence |
|---|---|
| Balance column starts at 0, not at the opening balance | `W/Views/AuditTrail/AuditReport.cshtml:5, 33, 39` |
| Heading shows the fund's current processing year, not the year chosen | `AuditTrailController.cs:45, 53`; `AuditReport.cshtml:17` |
| No upper limit: later years are included | `AuditRailRepository.cs:21-24` |
| Transaction rows are not filtered by fund (only the opening row is) | `AuditRailRepository.cs:21-24` |
| Fails on an empty `netamt`, an unknown account or a short period | `AuditRailRepository.cs:29, 73, 125-147, 169-173` |

## 10. E-mail and SMS

**Only the two password resets send anything. No SMS is sent anywhere.** No message is logged or retried.

| Code | Service | Settings (key names only) | Called by |
|---|---|---|---|
| `MailService.SendEmailTermii` (`W/Services/MailService.cs:142-159`) | Termii e-mail OTP | `termiiemail:url` (read, unused), `apikey`, `emailconfigid` | `AuthenticationController.cs:117` |
| `HomeController.SendVerificationLinkEmail` (`HomeController.cs:120-172`) | SMTP (host in the code) | `mailConfig:host`, `port`, `username`, `password`, `from`, `enableSSL`; `ServerSettings:CentralServerAddress` | `HomeController.cs:102` |
| `MailService.SendEmail` (`:21-37`) | Elastic Email | `mailconfig:SenderEmail`, `Apikey`, `hostmails` | nothing |
| `MailService.sendsms`, `sendemail` (`:40-106`) | an HTTP SMS and e-mail gateway | `smx:url`, `apikey`, `SenderName`, `emailserver`, `emailsubject` | nothing |
| `MailService.sendsmsTermii` (`:108-140`) | Termii SMS | `termiiemail:apikey`, `senderid` | nothing |
| `EmailSenderService` (`W/Services/EmailSenderService.cs`) | SMTP | `SmtpSettings` (never configured) | nothing; copies `to` into Cc and Bcc (`:84-97`) |

## 11. Home pages and dashboard

| Address | Content | Linked from | Evidence |
|---|---|---|---|
| `/` or `/Home/Index` | sign-in page, or the dashboard | redirects and breadcrumbs | `HomeController.cs:44-74` |
| `/Home/SchoolHome` | student count per school | nothing in code (database menu only, UNCONFIRMED) | `:29-42` |
| `/Home/Privacy` | template text | nothing | `:76-79` |
| `/Home/AccessControl` | no view exists: fails | only the commented seed | `:256-259` |
| `/Home/Error` | error page | the exception handler | `:231-235`; `Startup.cs:176` |

**School home:** procedure `sr_getSchoolCount` (no parameters) through `W/Services/SchoolRecordService.cs:39-54`; the view reads `Schoolname` and `SchoolCount` and picks out 17 school names written into the page (`W/Views/Home/SchoolHome.cshtml:57-367`); a missing or renamed school makes the page fail.

**Dashboard widgets** (`W/Views/Home/Index.cshtml`; Vue components in `W/wwwroot/Vue/components/DashBoardWidget`):

| Title | Shown to | API | Computation |
|---|---|---|---|
| Surplus/Deficit | `roleid` 1 | `GET api/DashBoardWidget/getSurplus_Loss/{fund code}` (`DashBoardWidgetController.cs:28-40`) | sum of `opbalance + adbbalance - crbalance` over the fund's `npf_Ledgers` rows whose account starts with the same 4 characters as the fund's `profitacct` (`W/Services/LedgerService.cs:24-39`) |
| Current Surplus/Deficit | `roleid` 1 | `.../getSurplus_LossC/{fund code}` (`:42-59`) | the same sum over accounts starting `4` or `5`, times -1 (`C/Repositories/LedgerRepository.cs:32-46`) |
| Pending Applications | everyone | `.../getLoanAppCountByStatus/{fund id}` (`:61-71`) | count of the fund's loan rows with numeric status below 8 (`C/Repositories/LoanRegisterRepository.cs:474-499`) |
| Approved Applications | everyone | `GET api/LoanRegister/getLoanAppCountByStatus2/{fund id}` (`W/Controllers/Api/Transaction/LoanRegisterController.cs:409-418`; loans area) | count of rows with status "8" that join to a person, fund, loan type and status (`LoanRegisterRepository.cs:256-263`) |
| Total Sum of Loan Figures | `roleid` 1 | `.../getLoanSum/{fund id}` (`DashBoardWidgetController.cs:73-86`) | sum of `Amount` over the same approved rows |

None is limited by period. The two surplus figures use **opposite signs** (the first is debit-positive, the second is reversed). `roleid` 1 is a fixed number (`Index.cshtml:29, 47, 85`), unrelated to the role name the Role page tests. All five APIs are open and take the fund from the address. Amounts are `decimal`. Nothing writes.

**Demo** (`/Demo/Index`, button "print pdf", not linked): renders a file at a developer's own disk path with IronPdf, saves it on the server and tries to open it there (`W/Controllers/DemoController.cs:19-52`). A leftover.

**API `AccountController`:** `POST api/Account` signs in using `EmailAddress` as the user name and sets the cookie, with no fund (`W/Controllers/Api/AccountController.cs:37-48`); GET, PUT and DELETE are template stubs. No view or script calls it.

## 12. Filters, Areas/Identity, Seeder, Startup

- **`ModelStateFilter`** (`W/Filters/ModelStateFilter.cs:9-38`), global: any binding or validation error returns HTTP 400 with the model state as JSON, on pages as well as APIs, before the action. So the friendly validation branches in the actions never run (for example `AuthenticationController.cs:155-158`, `HomeController.cs:223-226`). Only the synchronous method is used; the class does not declare the asynchronous interface.
- **`SessionTimeoutAttribute`**: section 1. It lives in `AuditService/SessionExpire.cs`.
- **`Areas/Identity`**: only `Pages/_ViewStart.cshtml`. `_LoginPartial.cshtml` links to Identity pages (Register, Login, Manage) but nothing includes it. Whether the library's own Identity pages answer under `/Identity/` was not checked (UNCONFIRMED; the default UI is not registered, `Startup.cs:56-66`).
- **Seeder**: inert (section 8.4).
- **Startup**: one SQL Server database, connection name `DefaultConnection`, for Identity and ledger tables (`Startup.cs:47-50`; Dapper uses the same, `W/Services/Dapperr.cs:21`). One route `{controller=Home}/{action=Index}` with no id segment (`:204-209`), plus attribute routes. Error page outside Development (`:170-179`).

## 13. Secrets and fixed values

No `appsettings` file was opened. In `.cs` files:
- `W/Seeder.cs:160`: a commented-out seed account with its password written in clear (the account at `:147-153`).
- `W/Controllers/HomeController.cs:137`: a personal-looking sender e-mail address written in the code (host at `:136`). Credentials there come from configuration (`:144-149`).
- `W/Controllers/DemoController.cs:43`: a developer's disk path.

## 14. Pages and endpoints nothing links to

Checked in views, Vue sources and scripts. Database menu rows cannot be checked.

| Page or endpoint | Note |
|---|---|
| `/User/Index`, `/Role/Index`, `/Menu/Index`, `/AuditTrail/Index`, `/Demo/Index`, `/Home/SchoolHome` | reachable only by a database menu row (UNCONFIRMED) or by typing the address |
| `/Home/ForgotPassword`, `/Home/ResetPassword` | only the e-mail sent by that flow links to the second |
| `/Home/Privacy`, `/Home/AccessControl`, `api/Account` | nothing |

## 15. Old faults the new system must not copy

| Fault | Evidence |
|---|---|
| No authorisation by default; user and menu administration open | section 1; `UserController.cs:16`; `MenuController.cs:10` |
| Password hash and reset code returned as JSON | `UserController.cs:87-105` |
| Menus used as the only access control | section 7 |
| Inactive user can sign in; inactive role or menu still works | `AuthenticationService.cs:22-47`; `_Menu.cshtml:46-47` |
| Data changed on GET; almost no anti-forgery checks | `UserController.cs:38, 63, 107`; `RoleController.cs:40, 86`; `MenuController.cs:45, 79` |
| Session outlives sign-out; fund kept only in a shared session | `AuthenticationController.cs:68-73, 180-184` |
| Fund looked up by code with a row id posted | `LoginComponent.vue:20`; `AuthenticationController.cs:60` |
| Fund and period taken from the browser or from a stale session | `W/Views/Home/Index.cshtml:39-88`; section 2.4 |
| No lock-out or attempt limit; user names revealed; 4-character passwords | `AuthenticationService.cs:29, 39`; `Startup.cs:58` |
| Second reset path: no expiry, code in clear, hand-made hash | `HomeController.cs:86-254` |
| Edits saved in two steps without a transaction | `UserService.cs:25-49, 75-92`; `RoleService.cs:40-51, 88-100` |
| No audit trail | section 9.1 |
| Errors rethrown or swallowed; messages never shown | `AuthenticationController.cs:79-83, 119-124`; section 6 |
| Fixed role number, school names, sender and paths in code | `Index.cshtml:29`; `SchoolHome.cshtml`; `HomeController.cs:136-137`; `DemoController.cs:43` |
