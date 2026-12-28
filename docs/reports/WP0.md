# WP0: the map of the old system

Branch `legacy-map`. Last commit of the map: `fb8cc10`; this note is the commit after it. No pull request.

## What was done against the brief

Every file the brief names is in `docs/legacy/`. Start with `docs/legacy/differences.md`.

| Brief | File |
|---|---|
| How the old system is built, how to trace a page, system-wide faults, file list | `README.md` |
| One file per area | `accounts.md`, `members.md`, `contributions.md`, `loans.md`, `claims-navip.md`, `investments.md`, `school.md`, `static-tables.md`, `system-admin.md`, `payroll.md` |
| Tables and columns | `sql/tables.md` |
| Procedures | `sql/procedures.md` |
| Later import | `import-map.md` |
| Words | `terminology.md` |
| Keep, rename, change, add, and questions | `differences.md`: 286 items (74 keep, 34 rename, 129 change, 49 add) and 99 questions |

Nothing was run: the old system was not built or started, and no database was used.

## What the administrator should know first

1. **The old system answers without sign-in and its code is public.** User administration and every API controller have no permission check (`W/Controllers/UserController.cs:16`, `W/Startup.cs:146-152`, `:195`). It moves money until the change-over. Whether the live copy can be reached from outside was not checked. This should go to the owner now.
2. **Old balances cannot be imported as they stand.** A loan application sets the member's loan account balance to zero; the opening balance upload empties the ledger first. WP11 must rebuild from history.
3. **Plan section 5 asks for more than payroll publishes.** Only net pay and staff count totals exist, none per pay code; a skipped IPPIS person is only counted; `"1,234.50"` is stored as 1.
4. **The unique source key in plan section 4 needs a line-level part too:** a member moved between payroll classes can have the same line in two class databases.
5. **There are two fund tables** in the old system and only one has a screen.

## Checks, with their results

**Controllers, counted both ways.** A script listed the `.cs` files under `NavyAccountWeb/Controllers` and looked for each in an area file (not in the README or the merged files).

| | In the code | In an area file | Missing |
|---|--:|--:|--:|
| MVC | 46 | 46 | 0 |
| API | 36 | 36 | 0 |

Six school API files are listed by file name under their folder. No area file names a controller file that does not exist. 82 controller classes are declared, matching 46 + 36.

**Procedures: 60 in the code, 60 with a section.** Counted twice. (a) A script removed comments from every `.cs` file except migrations and the Dapper wrapper and collected the names passed to `SqlCommand`, `ExecuteSqlCommand`, `FromSql`, the wrapper's methods and `Query`/`Execute`: 60 names, 79 call sites. (b) A search for string literals starting `npf_`, `sp_`, `sr_`, `DropNPF`, `getpropose` or `deleteloan`: 60 names, all with a section. All 79 call sites fall inside a line range cited in their section.

**`grep -riE 'password|pwd|api[_-]?key' docs/legacy`:** 50 lines (system-admin 30, differences 10, import-map 4, terminology 3, tables 2, README 1). All were read: field names, screen labels, settings key names and descriptions of faults. No value. A search for e-mail addresses found none. The old settings files were not opened.

**Ten statements drawn at random** (fixed seed, from 992 lines that cite a full path), each cited line opened:

| # | Statement at | Cited | Result |
|--:|---|---|---|
| 1 | `static-tables.md:82` | `C/Repositories/ClaimTypeRepository.cs:48`, `PersonRepo.cs:199`, `ClaimProcessUpload.cs:40` | holds |
| 2 | `investments.md:22` | `W/AuditService/SessionExpire.cs:9-18`, `W/Startup.cs:146-152`, the three API controllers | holds |
| 3 | `members.md:160` | `W/Controllers/BeneficiaryController.cs:11-20` and its view | holds |
| 4 | `payroll.md:120` | `P:services/file-update/masterFileUpdate.js:56-62`, `monthendProcessing.js:240-251` | holds (marked there as inference) |
| 5 | `accounts.md:349` | `W/Controllers/SuplusReportController.cs:28-40` | lines right, but the chain read as if it worked; the next line says it breaks. **Reworded** |
| 6 | `school.md:335` | `SRPaymentRecordController.cs:223-246`, `UpdatePaymentProposal.cshtml:32-37` | holds |
| 7 | `loans.md:75` | `W/Views/LoanType/GetAllLoanType.cshtml:45`, `ReviewLoanType.cshtml:45` | holds |
| 8 | `terminology.md:16` | `CreateUpdateSchoolFee.vue:10-11` | holds |
| 9 | `sql/tables.md:1080` | `W/Migrations/20200727111859_Navtablecreation9.cs:55`, model snapshot | holds |
| 10 | `contributions.md:30` | `W/Data/ApplicationDbContext.cs:182-228` | holds |

**Branch.** Every commit is by swizfcodes, with a one-line message. Only `docs/legacy/` and `docs/reports/WP0.md` differ from where the branch left `main`.

## What was not checked

- Everything a stored procedure does: **UNCONFIRMED** until the script is read.
- The citations as a whole. Ten were drawn at random and a number of the heavier findings were confirmed in the source; the rest were not opened a second time.
- Behaviour that depends on the framework, on data or on the database, since nothing was run.
- Which pages are on the live menu: menus are in the database.
- Whether the built bundle in `wwwroot/dist` matches the Vue sources.
- Whether published payroll figures reach the online server.
- The sample workbooks were used for headings and layout only; no script checked that no cell of a row appears in the documents.
- The S, M and L sizes are judgements, not measurements.

## Questions for the owner

The first ten are in `differences.md` section 4.1 (F1 to F10): whether to restrict the old system now; the old menu and role rows; whether balances are known to be wrong; whether the opening balance upload is still used; the funds and which fund table is right; who enters and approves; what is posted for contributions; the shapes of a service number; how the school scheme works and which accounts it moves; which payroll calculates pay today. The rest are by module in section 4.

## For the next packages

- `main` moved while this ran (NPF, question Q6, package WP1S). The text takes them into account; the branch was not merged with `main`.
- **WP2 and WP3 (demo):** take pages from the area files. Items under "Waiting for the owner" in `differences.md` are not dropped.
- **WP4:** the old posting is one procedure call per line with no transaction; none of its rules is known yet.
- **WP6:** read `payroll.md` section 12 and restate the comparison of totals.
- **WP11:** `import-map.md` section 1 lists what to decide before any load.
