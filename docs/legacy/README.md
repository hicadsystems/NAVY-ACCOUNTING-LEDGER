# The map of the old system

What the old fund accounting system (`hicadsystems/AccountingLedger`) does, page by page, so that the new ledger can be designed and built without guessing. It was read from source at commit `3e267cd` (24/04/2025). The payroll side was read from `hicadsystems/NAVY-PAYROLL` at `a88f73b`.

**Nothing was run.** No database, backup, settings file or uploaded record was opened. Behaviour is read from the code; where it depends on a stored procedure or on data, it is marked **UNCONFIRMED**.

Start with [differences.md](differences.md): what to keep, rename, change and add, what the map found that changes the plan, and the questions for the owner.

## 1. Files

| File | What is in it |
|---|---|
| [accounts.md](accounts.md) | Funds, balance sheet lines, main accounts, chart, receipts, payments, journals, opening balances, month-end, year-end, trial balance, balance sheet, surplus and deficit |
| [members.md](members.md) | Members, service numbers, beneficiaries, uploads |
| [contributions.md](contributions.md) | Contribution rates, the monthly run and its posting |
| [loans.md](loans.md) | Loan types, limits, applications, approval, repayment, reversal, reports |
| [claims-navip.md](claims-navip.md) | Claims and NAVIP |
| [investments.md](investments.md) | Investments, stocks, fund rates |
| [school.md](school.md) | Students Welfare Scheme: students, parents, schools, fees, payments, claims, defaulters, terms and sessions |
| [static-tables.md](static-tables.md) | Reference tables and which have a screen |
| [system-admin.md](system-admin.md) | Sign-in, fund choice, users, roles, menus, audit, messages, home pages |
| [payroll.md](payroll.md) | What the ledger reads from NAVY-PAYROLL |
| [payroll-codes.md](payroll-codes.md) | Payroll's deduction and loan codes, and which are proposed for the ledger |
| [payroll-old-and-new.md](payroll-old-and-new.md) | The old payroll's procedures beside NAVY-PAYROLL's: put aside until before it goes live |
| [sql/tables.md](sql/tables.md) | Every table and column, money columns, disagreements |
| [sql/procedures.md](sql/procedures.md) | The 60 stored procedures the code calls |
| [import-map.md](import-map.md) | Old tables for the later import |
| [terminology.md](terminology.md) | Old words and the words to use |
| [differences.md](differences.md) | Keep, rename, change, add; questions |

## 2. How the old system is built

| Part | What it is |
|---|---|
| Projects | `NavyAccountWeb` (web application) and `NavyAccountCore` (entities, repositories, unit of work) |
| Framework | ASP.NET Core 2.2 (`W/NavyAccountWeb.csproj:4`), ASP.NET Identity for accounts |
| Database | SQL Server, through Entity Framework Core and Dapper, with direct `SqlCommand` calls to stored procedures |
| Pages | Razor views; most forms and lists are Vue 2 components inside them, calling JSON API controllers with axios |
| Vue | Components are registered by file name (`W/wwwroot/Vue/app.js:16-23`); the bundle is built by Laravel Mix into `wwwroot/dist` |
| Routing | `{controller=Home}/{action=Index}` (`W/Startup.cs:206-209`); API controllers declare their own routes |
| Printouts | Razor views turned into PDF by wkhtmltopdf; spreadsheets by EPPlus |
| Menus | Held in the database and built from the signed-in user's roles (`W/Views/Shared/_Menu.cshtml:10-18`). The school pages have a menu fixed in code (`W/Views/Shared/_SchoolLayout.cshtml`) |
| Fund | Chosen at sign-in and kept in the session with its processing year and month (`W/Controllers/AuthenticationController.cs:60-73`) |
| Logic | Partly in C# services, and in 60 stored procedures whose SQL is **not in the repository** |

Because menus are data, the page lists in the area files come from the controllers and views. A page that nothing links to in the code is said to be unlinked; it may still be on a menu in the live database.

## 3. How to trace a page

1. The address is `/{Controller}/{Action}`: open `W/Controllers/{Controller}Controller.cs`.
2. The view is `W/Views/{Controller}/{Action}.cshtml`, unless the action names another.
3. A tag such as `<create-loan-register-component>` in the view is the Vue file of that name under `W/wwwroot/Vue/components/`.
4. The component's `axios` calls lead to `W/Controllers/Api/...`.
5. From there follow the service (`W/Services`) or repository (`C/Repositories`) to a table (`W/Data/ApplicationDbContext.cs`) or to a procedure ([sql/procedures.md](sql/procedures.md)).

## 4. How code is cited

| Prefix | Means |
|---|---|
| `W/` | `NavyAccountWeb/` in AccountingLedger |
| `C/` | `NavyAccountCore/` in AccountingLedger |
| `P:` | NAVY-PAYROLL |
| `P:manifest:` | `package/shared/manifest.js` inside `P:vendor/navy-payslip-sync-0.1.4.tgz` |
| `Vue/` | `W/wwwroot/Vue/components/` |

`path:line` is a file and line or line range. Where a file defines shorter names (school, loans), they are given at its top or beside the table. A file named without a folder is the one cited in full earlier in the same file.

## 5. Controllers

The old code has 82 controller classes in 82 files: 46 in `W/Controllers/` (including `BaseController.cs`) and 36 under `W/Controllers/Api/`. Each area file lists the ones it covers. One API file, `W/Controllers/Api/ReferenceTable/LoanDiscController.cs`, is left out of the build (`W/NavyAccountWeb.csproj:21`).

## 6. Faults that run through the whole system

Area files list their own. These are everywhere, and none is to be copied.

| Fault | Example |
|---|---|
| No permission check: user administration and the API answer anyone. The only `[Authorize]` is on role pages, and authorisation is switched off in start-up | `W/Controllers/UserController.cs:16`; `W/Controllers/RoleController.cs:15`; `W/Startup.cs:195` |
| The pages' only guard checks that a fund name is in the session | `W/AuditService/SessionExpire.cs:9-18` |
| Money moves with no transaction, line by line | `W/Controllers/Api/Transaction/FinancialDocController.cs:55-146` |
| No second person approves anything | the same |
| A GET request changes or deletes data | `W/Controllers/Api/Transaction/FinancialDocController.cs:161-181`; `W/Controllers/ContrDiscController.cs:299-305` |
| Database work is started and not awaited | `W/Controllers/ContrDiscController.cs:111-112` |
| Amounts are added up as floating point in the browser | `W/wwwroot/Vue/components/CaptureFinancialDocument/CaptureFinancialDocumentComponent.vue:199-211` |
| Periods are text built from year and month without a leading zero | `W/Controllers/ContrDiscController.cs:151` |
| No audit trail: the audit code is left out of the build | `W/NavyAccountWeb.csproj:19-20` |
| Two fund tables, one edited and one used at sign-in | `W/Controllers/AuthenticationController.cs:60-73` |
| Uploads save what they can, and some create members without saying so | `W/Services/ProcesUpload.cs:42-58` |

## 7. Secrets in the old repository

The old repository is public. Its settings files (`W/appsettings.json`, and a stray `W/appsettings.Development.json~Stashed changes`) and its history hold passwords and an API key (PLAN section 2). The settings files were not opened for this map and no value is copied anywhere in these documents. There is also a commented-out seed account at `W/Seeder.cs:160` and a sender address written into `W/Controllers/HomeController.cs:137`. **Whoever runs the old system should treat those secrets as known and change them.**
