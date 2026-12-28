# Legacy map: School module (Students Welfare Scheme)

The old system calls this module "STUDENTS WELFARE" / "NIGERIAN NAVY STUDENTS WELFARE SCHEME" (`W/Views/Shared/_SchoolLayout.cshtml:50,209`).

**How to read.** `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/` of the old repository. Line numbers are of the file cited. This is a reading of the code: nothing was run. **UNCONFIRMED** means the rule sits in a stored procedure whose SQL is not available. *Inference* marks what is read from names or shape, not from a rule in code. Column lists for every `sr_` table are in `docs/legacy/sql/tables.md` ("Area: school.md").

A bare file name stands for: `.vue` under `W/wwwroot/Vue/components/`; controllers under `W/Controllers/` (the `*ApiController` ones under `W/Controllers/Api/StudentInsurance/`); services under `W/Services/`; repositories under `C/Repositories/`; printout views under `W/Views/`.

## 0. Controllers in this area

### MVC

| File (`W/Controllers/`) | What it serves | Section |
|---|---|---|
| `SRClaimRecordController.cs` | Initiate claim, claim upload, reimbursement upload, school reimbursement, claim status, claim payment report | 13 |
| `SRParentRecordController.cs` | Parent and guardian pages | 7 |
| `SRPaymentRecordController.cs` | Payment schedule, payment upload, discrepancy, payment update, defaulters, school summary | 11, 12, 14 |
| `SRSchoolFeeController.cs` | School fee table and its printout | 9 |
| `SRSchoolRecordController.cs` | Schools | 8 |
| `SRSchoolReportController.cs` | Nominal roll, student financial record | 14 |
| `SRSesssionController.cs` (three s) | Term and session migration | 10 |
| `SRStudentRecordController.cs` | Students, student upload, student list printout | 6 |
| `HomeController.cs` (action `SchoolHome` only) | School home page | 5 |

### API

| File (`W/Controllers/Api/StudentInsurance/`) | Route | Section |
|---|---|---|
| `ClaimRecordApiController.cs` | `api/StudentClaim` | 13 |
| `GuardianRecordApiController.cs` | `api/GuardianRecord` | 7 |
| `ParentRecordApiController.cs` | `api/ParentRecord` | 7 |
| `PaymentRecordApiController.cs` | `api/Payment` | 11, 12 |
| `SchoolFeeApiController.cs` | `api/SchoolFee` | 9 |
| `SchoolRecordApiController.cs` | `api/SchoolRecord` | 8 |
| `StudenRecordApiController.cs` (spelled without the t) | `api/StudentRecord` | 6 |

The class and state/LGA drop-downs come from `W/Controllers/Api/ReferenceTable/StaticTablesController.cs:23-42` (`api/statictable`).

## 1. What the module does

The cycle the pages make up:

1. Set up schools (classes have no screen), school fees, parents, guardians and students.
2. Each term, print a **payment schedule** (proposal) of active students with a fixed charge per student: 500 primary, 1,000 secondary.
3. Upload what was actually paid per student. A **discrepancy** list shows the differences. Each is removed into the **defaulter** list, and when none is left the officer runs **Payment Update**.
4. Put a student **on claim** with a fixed sum (200,000 primary, 400,000 secondary in the upload path).
5. Deduct school fees from claims, either per school with a voucher number or by upload.
6. At the end of a term or session, run the **migration** procedures.

*Inference:* this is an insurance scheme. The termly charge is a premium and the claim sum is the benefit from which school fees are drawn. Evidence: the report heading "WELFARE SCHOOLS INSURANCE SCHEME" and column "No of Students On Insurance" (`W/Views/SRPaymentRecord/FilterStudentWithSchool.cshtml:24,33`), the API folder name `StudentInsurance`, and the "Claim Amount" / "School Fee" pair (`W/Views/SRClaimRecord/ClaimReportpdf.cshtml:33-34`). What makes a student eligible for a claim is nowhere in the code.

No C# in this module holds a fund code or an account code, or writes a journal or ledger table. Anything that reaches the accounts does so inside a procedure (section 15).

## 2. Access and authorisation

**There is none.** No `[Authorize]` on any of the eight `SR*` controllers, the seven API controllers, `HomeController` or `BaseController`. `W/Startup.cs:193` adds authentication only; the single global filter checks model validity (`W/Startup.cs:146-151`, `W/Filters/ModelStateFilter.cs:16-21`). Every school page, upload, delete, migration and posting step is open to an unsigned visitor. `User.Identity.Name`, passed to procedures as the user, is then null.

Anti-forgery tokens are checked only on the do-nothing stub actions; no upload, payment update or migration action has `[ValidateAntiForgeryToken]`. No step has a second-person approval.

## 3. Menu and reachability

The school screens have their own hard-coded side menu (unlike the rest of the system, whose menus are in the database): `W/Views/Shared/_SchoolLayout.cshtml`. Every school screen uses this layout.

| Group (line) | Item (line) | Target | Section |
|---|---|---|---|
| Student Records (64) | New Student (68) | `SRStudentRecord/Create` | 6 |
| | New Student Upload (71) | `SRStudentRecord/studentupload` | 6 |
| | Existing Students (74) | `SRStudentRecord/ViewStudent` | 6 |
| | Former Students (77) | `SRStudentRecord/OldStudent` | 6 |
| | Student on Claim (80) | `SRClaimRecord/ClaimPayment` | 13 |
| Payment Processing (87) | Print Payment Schedule (91) | `SRPaymentRecord/Index` | 11 |
| | Payment Upload (94) | `SRPaymentRecord/PaymentProposalupload` | 11 |
| | Print Discrepancy Report (97) | `SRPaymentRecord/ViewDiscrepancyReport` | 11 |
| | Payment Update (100) | `SRPaymentRecord/UpdatePaymentProposal` | 11 |
| Claim Processing (106) | Initiate Claim (110) | `SRClaimRecord/InitiateClaim` | 13 |
| | Cliam Upload (113) | `SRClaimRecord/CliamUpload` | 13 |
| | Claim Payment Proposal (117) | `SRClaimRecord/ClaimPayment` (same page as "Student on Claim") | 13 |
| | Reimbursement Upload (121) | `SRClaimRecord/CliamReinUpload` | 13 |
| | Claim School Reimbursement (124) | `SRClaimRecord/ClaimReimbursment` | 13 |
| | Claim Status (127) | `SRClaimRecord/ClaimSummary` | 13 |
| UTILITY (133) | Initiate Term (137) | `SRSesssion/term` | 10 |
| | New session processing (140) | `SRSesssion/session` | 10 |
| | Defaulter for the year (143) | `SRPaymentRecord/Index3` | 12 |
| Static Table (149) | School (153) | `SRSchoolRecord/Index` | 8 |
| | School Fee (157) | `SRSchoolFee/Create` | 9 |
| | Parent (161) | `SRParentRecord/Index` (**no such action: broken link**) | 7 |
| | Guardian (165) | `SRParentRecord/Index2` | 7 |
| Reports (171) | Nominal Role (175) | `SRSchoolReport/NominalRoll` | 14 |
| | Students Fin Record (178) | `SRSchoolReport/ClaimPaySummary` | 14 |
| | School summary Reports (182) | `SRPaymentRecord/Index2` | 14 |
| | Back To Main Page (190) | `Home/Index` | |

**Nothing in the code links to:**

- `Home/SchoolHome`, the module's home page. *Inference:* the database menu points to it.
- `SRParentRecord/ViewPaarent` (`W/Controllers/SRParentRecordController.cs:13-16`): it looks for `ViewPaarent.cshtml`, which does not exist; the view file is `ViewParent.cshtml`. So the parent page cannot be opened at all.
- `SRParentRecord/Create` (renders `create-update-parent`), and `SRSchoolFee/Index` (no view).
- `SRSchoolFee/SchoolFeeByPdfExcel` (`W/Controllers/SRSchoolFeeController.cs:38`): the button opens `SRSchoolFee/SchoolFeeByExcel`, which does not exist (`W/wwwroot/Vue/components/SchoolFee/ViewSchoolFee.vue:87-89`).
- `SRPaymentRecord/PrintDescrepancyReportAsExcel` (`W/Controllers/SRPaymentRecordController.cs:256-275`): the only caller is a Vue method that no button calls (`W/wwwroot/Vue/components/PaymentProposal/PaymentProposalDiscrepancy.vue:113-115`).
- `Details`/`Create`/`Edit`/`Delete` scaffold stubs in the `SR*` controllers (they change nothing).
- `W/Views/SRClaimRecord/Create.cshtml:25` (component `claim-paymanet-report` does not exist, no action) and the empty `Views/SRClaimRecord/Index.cshtml`.
- Vue: `StudentClaim/ClaimHistory.vue` (calls a route that does not exist), `StudentRecord/ViewStudentOnClaim.vue` (empty file), `StudentRecord/CreateOrUpdateNewStudent.vue` (commented out, `W/Views/SRStudentRecord/Create.cshtml:29`).

"Print" buttons that print the wrong module (the fund type report, `FundType/printfund2`): `W/Views/SRStudentRecord/ViewStudent.cshtml:14`, `OldStudent.cshtml:12`, `W/Views/SRClaimRecord/InitiateClaim.cshtml:12`, `W/Views/SRParentRecord/Index2.cshtml:32`, `ViewParent.cshtml:32`.

## 4. Data

| Table | Holds | Written by (C#) | Written by procedures (UNCONFIRMED) |
|---|---|---|---|
| `sr_StudentRecord` | Current students; `Reg_Number` is the business key | New/edit form, upload, claim upload (`ClaimAmount`, `ClaimDate`) | claims, migrations (likely) |
| `sr_StudentRecordHist` | Same shape | no C# reads or writes it | migrations (likely, *inference*) |
| `sr_ParentRecord`, `sr_GuardianRecord` | Parents, guardians | their API | |
| `sr_SchoolRecord` | Schools, with `SchoolType` and `SchoolCount` | school API | `SchoolCount` is never set by C# |
| `sr_ClassRecord` | Classes, with `SchoolType` and `Schoolfee` | nothing | |
| `sr_SchoolFeeTB` | Fee per session, term, category, parent status, day/boarding | fee API | |
| `sr_SchoolRecordControl` | Current session (`Period`) and `term` | nothing | migrations (likely) |
| `sr_ClaimRecord` | Claims | claim upload | `sr_initiateclaim`, others |
| `sr_PaymentRecord` | Payments | only an API with no caller | `sp_UpdatePaymentProposal` (likely) |
| `sr_Defaulter` | Defaulters | nothing | `sr_AddToDefaulter` |
| `sr_state`, `sr_lga` | States, local government areas | nothing | |
| unknown | The uploaded proposal / discrepancy work table | nothing | `sr_UpdatePaymentProposal`, `sp_RemoveFromDiscrepancy` |

Students are joined to claims, payments and defaulters by the text `Reg_Number`, to schools and classes by `SchoolId`, `ClassId`, to parents and guardians by `Parentid`, `Guardianid`. There is no link from a parent or student to a member (service number) record. `sr_ClaimTable` is an entity class with no table (`C/Entities/sr_ClaimTable.cs:8`).

### Value sets (and their clashes)

| Field | Values and where set |
|---|---|
| Student `Status` | Form: `ACTIVE`, `ONCLAIM`, `INACTIVE` (`W/wwwroot/Vue/components/StudentRecord/AddOrUpdateRecord.vue:220-224`). Upload: `Active` (`W/Services/StudentUpload.cs:56`). Unused form: `Active`, `On Claim`, `Inactive` (`CreateOrUpdateNewStudent.vue:216-218`). Queries: `ACTIVE`, `INACTIVE` in memory, case-sensitive (`W/Services/StudentRecordService.cs:60,112`); `Inactive`, `InActive`, `Active` in database queries (`C/Repositories/StudentRecordRepository.cs:124,153,197,242,246,255`) |
| Student `ParentalStatus` | `RATING`, `OFFICER`, `CIVILIAN` (`AddOrUpdateRecord.vue:233-237`); upload takes any text |
| Fee `ParentStatus` | `Rating`, `Officer`, `Civilian` (`W/wwwroot/Vue/components/SchoolFee/CreateUpdateSchoolFee.vue:85-89`) |
| Fee `ClassCategory` | `Primary`, `Secondary` (`CreateUpdateSchoolFee.vue:81-84`) |
| Fee `Type` | `Day`, `Boarding` (`CreateUpdateSchoolFee.vue:90-94`) |
| School / class `SchoolType` | compared as `PRIMARY`, `SECONDARY` (`W/Services/PaymentRecordService.cs:134,139`); `Primary`, `Secondary` in the claim upload (`W/Services/ClaimRecordUpload.cs:49,51`) |
| Exit reason | Graduated, Suspended, Expelled, Death, Absconded (`AddOrUpdateRecord.vue:225-232`) |
| Sex | `M`, `F` |
| Parent "Type of Account" (`Workclass`) | `Military`, `Civilian` (`W/wwwroot/Vue/components/ParentRecord/CreateUpdateParent.vue:107-111`) |

## 5. School home page

Chain: `W/Controllers/HomeController.cs:29-42` → `GetAllSchoolCount` (`W/Services/SchoolRecordService.cs:39-54`) → `sr_getSchoolCount` → `W/Views/Home/SchoolHome.cshtml`.

Shows one tile per school with its `SchoolCount`, under "SECONDARY SCHOOLS" (line 38; 8 tiles, counts at lines 60-183) and "PRIMARY SCHOOLS" (line 201; 9 tiles, lines 220-367). **All 17 school names are hard-coded**, looked up with `FirstOrDefault()`: NNSS Ojo, Abeokuta, Port Harcourt, Calabar, Ogbomoso, Imeri, Okura, Kuje; NNPS Ojo, Mobil Road, Okokomaiko, Calabar, Onne, Borikiri, Pathfinder, Oghara, Kuje. A renamed or missing school crashes the page; a new school never appears.

## 6. Students

### 6.1 Existing Students (`SRStudentRecord/ViewStudent`)

Chain: `W/Controllers/SRStudentRecordController.cs:41` → `view-active-student` (`W/wwwroot/Vue/components/StudentRecord/ViewActiveStudent.vue`) → `GET api/StudentRecord/getAllSTudents/{schoolid}?pageno=` (`StudenRecordApiController.cs:38-48`) → `StudentRecordService.GetStudentList` (`W/Services/StudentRecordService.cs:55-62`) → `sr_GetAllStudent`.

- School drop-down, then a student search (`getAllStudentByNameLimited`), then the table: Registration Number, Full Name (surname, first, middle), Parent Name, Gender, Age, Class, School, Edit (`ViewActiveStudent.vue:36-55`).
- The procedure returns **all** students; C# keeps `SchoolId` = chosen and `Status.Trim()=="ACTIVE"`, then takes 10 (`StudentRecordService.cs:59-60`). A null status throws. Students stored as `Active` by the upload are hidden unless the procedure changes the case.
- Faults: "Parent Name" binds `parentStatus`, which is not a property, so it is blank (`ViewActiveStudent.vue:50`). Paging is off by one page: `pageno--` in the expression leaves the value unchanged, so page 1 shows rows 11 to 20 (`StudenRecordApiController.cs:43-44`). The total counts students of all schools whose status is not `Inactive` (`StudenRecordApiController.cs:46`; `C/Repositories/StudentRecordRepository.cs:240-243`). The first request sends school `null` and is refused (`ViewActiveStudent.vue:114-115`). The search replaces the list with an object, not a list, so the table shows wrong rows (`:146-152`).
- Search matches surname, first name, or registration number with `/` removed (`StudentRecordRepository.cs:175-193`); the label is "First Surname Middle_RegNo" (`StudenRecordApiController.cs:97-112`).
- "Print" → `SRStudentRecord/StudentRecordReport/{SchoolId}` (section 14).

### 6.2 Former Students (`OldStudent`)

`view-old-student` (`ViewOldStudent.vue`) → `getAllInactivestudents?pageno=` → `StudentRecordService.cs:107-113` (`sr_GetAllStudent`, `Status.Trim()=="INACTIVE"`). Same columns, plus Parent Name bound correctly. Same paging fault (`StudenRecordApiController.cs:59-68`). Name search uses `getAllOldStudentByNameLimited` (database status `InActive`, no registration number returned: `StudentRecordRepository.cs:194-210`) then `getOldStudentByID` (inner joins school, guardian, parent, class: students without a parent or guardian, such as uploaded ones, cannot be opened: `:117-145`). Case differences in database queries depend on the server collation (UNCONFIRMED).

### 6.3 New and edit student (`Create?id=`)

Chain: `SRStudentRecordController.cs:53-64` → `W/Views/SRStudentRecord/Create.cshtml:28` → `AddOrUpdateRecord.vue` → `api/StudentRecord` → EF → `sr_StudentRecord`.

| Field | Control, rule | Line in `AddOrUpdateRecord.vue` |
|---|---|---|
| Reg Number | free text, required, locked on edit | 10-11 |
| SurName, FirstName, MiddleName | required (middle name too) | 16-25 |
| Parent Name | full drop-down of all parents, required | 45-47 |
| Parental Status | RATING / OFFICER / CIVILIAN, required | 55-57 |
| Guardian Name | full drop-down, required | 61-63 |
| Age | free text, required (no date of birth is kept) | 84-85 |
| Sex | required | 88-90 |
| Email, PhoneNumber | free text | 94-105 |
| Class | all classes, required; reloads the school list | 106-108, 287-292 |
| School | required; sets `SchoolCode` = the school's `SchoolType` | 112-114, 293-298 |
| Class Category | free text | 123-125 |
| Status | ACTIVE / ONCLAIM / INACTIVE, required | 127-129 |
| Enrolment Date | date picker | 133-134 |
| Exit date, Exit Reason | edit only | 137-145 |

- Create: `POST CreateStudent` (`StudenRecordApiController.cs:170-190`). Only rule: registration number not already used (`:176-178`). No creator or date stored (`:180-181`).
- Edit: loads `GetStudentById2/{id}` (the projection has no enrolment date, `StudentRecordRepository.cs:211-238`), saves with `PUT Update` (`StudenRecordApiController.cs:235-278`). Found by registration number. **Status, exit date and reason are saved only if an exit date is given** (`:261-266`); otherwise a status change is silently dropped. Enrolment date is never updated. No history of changes.
- Success is returned as `respnseCode` (`StudenRecordApiController.cs:269`), so the form does not clear after an update.
- The client only checks that the registration number is filled (`AddOrUpdateRecord.vue:306-317`).
- `DELETE Delete/{id}` (`StudenRecordApiController.cs:281-292`) hard-deletes; no page calls it. `GetAll`, `GetRecordbyCode/{code}` and `getStudentNorminalRoll2` have no caller.

### 6.4 Student upload (`studentupload`)

`W/Views/SRStudentRecord/studentupload.cshtml:26-31` posts `formFile` to `StudentBatchUpload` (`SRStudentRecordController.cs:105-308`); rows are saved by `W/Services/StudentUpload.cs:29-60`.

Sample `uploads/StudentUploadSample.xlsx`: only `Sheet1` is read (`SRStudentRecordController.cs:132`); the file also has `Sheet2`, `Sheet3`.

| Col | Header | Required | Stored as |
|---|---|---|---|
| A | `Reg_Number` | yes | `Reg_Number` |
| B | `Surname` | yes | `Surname` |
| C | `FirstName` | yes | `FirstName` |
| D | `MiddleName` | no | `MiddleName` |
| E | `Sex` | yes | `Sex` (not checked) |
| F | `Age` | yes | `Age` |
| G | `ClassCategory` | yes | `ClassCategory` |
| H | `ParentalStatus` | yes | `ParentalStatus` |
| I | `SchoolCode` | no check | the school **name**, matched to `Schoolname` |
| J | `CommencementDate` | no check | parsed with the server's culture |
| K | `Class` | no check | matched to `ClassName` |
| L | `PhoneNumber` | no | |
| M | `Email` | no | |

Checks, in order:

1. File present, extension `.xlsx` (`SRStudentRecordController.cs:108-121`). Failure returns a view that does not exist (`StudentBatchUpload`), so the user gets an error page.
2. Only headers A, B, I are checked (`SRStudentRecordController.cs:149-152`).
3. A row missing any required cell goes to an error workbook `StudentErrorList-<time>.xlsx` (`SRStudentRecordController.cs:234-259`, `SRStudentRecordController.cs:291-306`). `Convert.ToInt32(age)` runs on that row too (`SRStudentRecordController.cs:249`), so a blank or non-numeric age stops the whole upload.
4. A registration number that already exists is skipped with no message (`StudentUpload.cs:34-35`).
5. Unknown school or class, or a blank or bad date, throws (`StudentUpload.cs:49,50,53`). Rows before it stay saved: each row is its own save (`StudentUpload.cs:60`), no transaction.
6. `Status` = `Active`; no parent, guardian, `SchoolCode`, creator or date (`StudentUpload.cs:41-59`).

The message is always "Uploaded Successfully" (`SRStudentRecordController.cs:286`).

## 7. Parents and guardians

| Page | Chain | State |
|---|---|---|
| Parent | `SRParentRecord/ViewPaarent` → `ViewParent.cshtml` (`create-update-parent`, `view-parent`) | unreachable (section 3) |
| Guardian | `SRParentRecord/Index2` → `W/Views/SRParentRecord/Index2.cshtml` (`create-update-guardian`, `view-guardian`) | reachable |

**Form** (`CreateUpdateParent.vue`, `CreateUpdateGuardian.vue`): SurName (required), Other Name, Address, Phone Number (required), Email, Type of Account (Military / Civilian, required), lines 10-45.

Faults that, as written, stop parents and guardians being entered through the screens (not run):

- The account-type options print `wk.text` while the loop variable is `wc` (`CreateUpdateParent.vue:44`, `CreateUpdateGuardian.vue:44`). That throws while the form is drawn, so the form should not appear. The built bundle `wwwroot/dist/app.js` contains the same expression.
- The duplicate check is by `Reg_Number`, which the form never sends (`ParentRecordApiController.cs:110-112`; guardian file likewise). *Inference* from how EF treats a null comparison: after the first record with a null number, every further add answers "Already Exist".
- Debug `alert` boxes (`CreateUpdateParent.vue:137,155`).
- Edit can never save: the form compares `'update'` but holds `'Update'` (`CreateUpdateParent.vue:130,170`), the URL lacks the id (`CreateUpdateParent.vue:171`), and neither list has an Edit button.

**Lists** (`ViewParent.vue`, `ViewGuardian.vue`): Full Name, Adress, Phone Number, Email, Work Class (blank: binds `workClass`, the data says `workclass`, line 36), an empty "Update" column; search by name; 10 a page with the same paging fault (`ParentRecordApiController.cs:29-30`). **The guardian list calls the parent API** (`ViewGuardian.vue:9,88,98,108`), so the guardian page lists parents.

**API** (both, `api/ParentRecord` and `api/GuardianRecord`, same code but for the names): list page, search by surname or other names (`C/Repositories/ParentGuardianRecordRepository.cs:42-58`), `GetAll` (id and "Surname OtherNames", sorted descending, `:60-68`), get by id, `Add` (stamps creator and date, `ParentRecordApiController.cs:104-124`), `Update/{id}` (registration number, names, phone, status, reason, status date, address; not email or work class, `:127-149`), `DeleteRecord/{id}` hard delete (`:161-171`, no caller, no check for linked students).

## 8. Schools, classes, states

### 8.1 Schools (`SRSchoolRecord/Index`)

`create-update-school-record` + `view-school-record` → `api/SchoolRecord` → EF → `sr_SchoolRecord`.

| Form field (`W/wwwroot/Vue/components/SchoolRecord/CreateUpdateSchoolRecord.vue`) | Note |
|---|---|
| School Code (10-11) | required |
| School Name (16-17) | free text |
| School Address (22-23) | bound to `schoolAdress` (misspelt), so **the address typed is not saved** |
| School State (30-33) | from `getallstate`; stores the state code |
| School City (39-41) | LGA drop-down of the state; stores the LGA code. `SchoolLGA` is never set |
| School Count (46-51) | commented out |

- There is **no School Type field**, so schools added here have none. The payment schedule calls `SchoolType.ToUpper()` and would crash if the procedure returns null for such a school (`PaymentRecordService.cs:134`).
- `POST AddSchool` (`SchoolRecordApiController.cs:69-88`): the duplicate check compares existing **codes** with the new **name** (`:75`; `SchoolRecordService.cs:31-34`), so duplicates get in.
- Edit never saves (`'update'` against `'Update'`, lines 101, 139; URL `UpdateSchool` does not exist). The API's `Update/{id}` (`SchoolRecordApiController.cs:91-118`) has no caller.
- List: Code, Name, Address, City, State, Edit, Delete (`ViewSchoolRecord.vue:16-33`). Delete is a **GET** (`SchoolRecordApiController.cs:121-132`), no confirmation, hard delete, no check for students.
- Other reads: `GetschoolById`, `GetschoolByClass/{classid}` (`sr_GetSchoolByClass`), `GetschoolByName/{school}` (`sr_GetSchoolByName`), `GetAll`.

### 8.2 Classes

`sr_ClassRecord` (`ClassName`, `SchoolType`, `Schoolfee`). **No screen, no API to add or change, no seed.** Only read by `GET api/statictable/getallclass` and joins. `Schoolfee` is used by no C#. *Inference:* rows were typed into the database.

### 8.3 States and LGAs

`sr_state`, `sr_lga`: read only (`StaticTablesController.cs:23-36`); no maintenance.

## 9. School fees (`SRSchoolFee/Create`)

`create-update-school-fee` + `view-school-fee` → `api/SchoolFee` → EF → `sr_SchoolFeeTB`.

- Form (`CreateUpdateSchoolFee.vue:10-45`): School Session (free text, required), Term (free text), School Fee (free text amount), Class Category, Parental Status, Type. School and class are not asked (columns `School`, `Class` stay empty).
- `POST AddSchoolFee` (`SchoolFeeApiController.cs:55-74`): **no duplicate check** (commented out, `:61-63`); stamps creator and date.
- Edit never saves (`'update'` against `'Update'`; URL `UpdateSchoolFee` does not exist). API `Update/{id}` (`SchoolFeeApiController.cs:77-95`) would change all but term.
- List: School Session, School Type (really Day/Boarding), Parent Status, Category, Amount, Edit, Delete (`ViewSchoolFee.vue:16-33`). Delete is a GET (`SchoolFeeApiController.cs:106-116`), hard.
- Export PDF: current session from `sr_GetSession`, rows of that `Period` (`SRSchoolFeeController.cs:31-36`; `C/Repositories/SchoolFeeRepository.cs:46-62`). Export Excel is broken (section 3).
- The fee table is read by no C# calculation. *Inference:* procedures use it to work out the "School Fee" shown on claims.
- `Amount` is `decimal(18,2)` by default, `money` elsewhere.

## 10. Terms and sessions

`SRSesssion/term` and `SRSesssion/session` show Current Session (`Period`) and Current Term read-only from `sr_GetSession` (`W/Services/SessionService.cs:32-38`; `W/Views/SRSesssion/term.cshtml:41-50`), with one button each.

| Button | Action | Procedure |
|---|---|---|
| "Migreate To New Term" | `MigrateToTerm` POST (`W/Controllers/SRSesssionController.cs:42-56`) | `sr_MigrateToNewTerm`, no parameters, no user (`SessionService.cs:27-31`) |
| "Migreate To New Session" | `MigrateToSession` POST (`SRSesssionController.cs:27-41`) | `sr_MigrateToNewSession(@scCreatedBy)` (`SessionService.cs:18-25`) |

No confirmation, no preview, no check that the previous term is settled, nothing to stop two runs, no undo. What moves (next session and term values, class promotion, history rows, defaulters, fee carry-over, claims) is **UNCONFIRMED**. The page fails if the control table is empty (`Model.FirstOrDefault().Period`). Session text looks like `YYYY/YYYY`: the defaulter routes rebuild it that way (`SRPaymentRecordController.cs:107`).

## 11. Payments

### 11.1 Print Payment Schedule (`SRPaymentRecord/Index`)

`print-payment-proposal` (`W/wwwroot/Vue/components/PaymentProposal/PrintPaymentProposal.vue`): optional school, Export PDF or Excel (`:103-117`).

| Choice | Action (`SRPaymentRecordController.cs`) | Procedure |
|---|---|---|
| All, PDF / Excel | `:41-54` / `:56-78` | `sr_GetActiveStudentPaymentProposalRecord` |
| One school, PDF / Excel | `:176-193` / `:152-174` | `sr_GetActiveStudentPaymentProposalRecordBySchool(@school` = name in capitals`)` |

**Computation** (`W/Services/PaymentRecordService.cs:129-149`): the amount from the procedure is **overwritten** with 500 when `SchoolType` is PRIMARY and 1,000 when SECONDARY. Other types keep the procedure's amount. Which students qualify, the session and term: UNCONFIRMED.

The all-schools PDF is wrong: for every school it prints **every** student, with the city, type and amount of that school's first row, and a running total that is never reset (`W/Views/SRPaymentRecord/PaymentProposal.cshtml:38-59`). The by-school PDF is right.

### 11.2 Payment Upload (`PaymentProposalupload`)

`W/Views/SRPaymentRecord/PaymentProposalupload.cshtml:20-26` → `SRPaymentRecordController.cs:284-418`.

Sample `uploads/PaymentProposal.xlsx`, `Sheet1`: A `REG_NUMBER`, B `SCHOOLNAME`, C `AMOUNT` (all three headers checked, `:315-324`). The Excel export of the schedule has a different layout, so it cannot be uploaded as it is.

- A row with any blank cell goes to `paymentproposal-<time>.xlsx` (`:354-365`, `:391-407`).
- Each other row: `decimal.Parse` then `sr_UpdatePaymentProposal(@Req_Number, @amount, @schoolname)`, one call per row (`:377-387`; `PaymentRecordService.cs:157-165`). A bad number stops the run, leaving earlier rows applied.
- No batch, no user, no period or term, no check for repeated rows, unknown students or a second upload of the same file (unless the procedure does; UNCONFIRMED). Message "Uploaded Successfully".
- *Inference:* it writes the paid amount into a shared work table that the discrepancy procedures compare with the schedule.

### 11.3 Discrepancy (`ViewDiscrepancyReport`)

`payment-proposal-discrepancy` → `GET api/Payment/GetDescrepancyRecord?pageno=` (`PaymentRecordApiController.cs:68-77`) → `sr_GetStudentDescrePancyReport`.

- Columns: Registration Number, Full Name, School name, School city, School type, Amount, "Trash" button (`PaymentProposalDiscrepancy.vue:18-36`). What makes a row a discrepancy (missing, short, over) is UNCONFIRMED.
- Paging is computed and thrown away: the whole list is returned (`PaymentRecordService.cs:52-61`); the page reads `totalcount` but gets `totalCount`.
- Search: `FilterPaymentProposal/{value}` (`sp_GetPaymentProposalByValue`), label "Surname_RegNo" (`PaymentRecordService.cs:102-117`), then `GetPaymentProposalByReqNum/{label}`, which takes the part after the first `_` (`:92-96`; `sp_getPaymentproposalByregNum`). A registration number containing `/` breaks the route.
- **Trash** → `DELETE api/Payment/DeletePaymentRecord?reqnum=` (`PaymentRecordApiController.cs:149-158`), no confirmation:
  1. `AddRecordToDefaulter` (`PaymentRecordService.cs:199-232`): read the row (`sp_getPaymentproposalByregNum`), replace its amount with the fixed 500 / 1,000 (the full charge, whatever was paid), call `sr_AddToDefaulter`.
  2. `sp_RemoveFromDiscrepancy(@Req_Number)` (`PaymentRecordService.cs:186-192`).
  Two separate calls, no transaction.

So a discrepancy can only be cleared by making the student a defaulter for the full charge; there is no accept, correct or waive.

### 11.4 Payment Update (`UpdatePaymentProposal`)

`SRPaymentRecordController.cs:223-227`: reads `sr_GetStudentCountUnderDescrepancy`. If above 0 the page only raises "You need to treat all the descrepancy before you can update" (`W/Views/SRPaymentRecord/UpdatePaymentProposal.cshtml:32-37`). Otherwise an "Update" button posts `UpdatePayment` (`SRPaymentRecordController.cs:229-246`): count checked again, then `sp_UpdatePaymentProposal(@username)`, message "Uploaded Successfully".

This is the step that turns the upload into records. What it writes (payments, ledger, work table clearing) is **UNCONFIRMED**. No amount total, bank, receipt or voucher number, date or second person is asked for.

### 11.5 Payment history and the unused payment API

`getPaymentSummary/{studentid}` → `sr_GetPaymentSummary` (`PaymentRecordApiController.cs:160-165`), shown on the student financial record (14). `Add`, `Update/{id}`, `Delete/{id}` (`:95-180`) write `sr_PaymentRecord` directly, with no caller: `Add` allows one payment per registration number ever (`:101`); `Update` overwrites the amount; `Delete` removes the row although the table has `DeletedBy` / `DeletedDate`. `GetAllPaymentProposal`, `GetAllProposalBySchoolName`, `GetRecordbyCode`, `GetStudentUnderDescrepancyCount` also have no caller.

## 12. Defaulters (`SRPaymentRecord/Index3`)

`payment-defaulter-report` (`PaymentDefaulterReport.vue`): a "Period" drop-down from `GetDistinctPeriod` (`PaymentRecordApiController.cs:35-44`, `sp_GetDefaulter`), PDF or Excel. The `/` is removed for the URL (`PaymentDefaulterReport.vue:97-116`) and put back as first four + `/` + last four (`SRPaymentRecordController.cs:107,144`).

| Choice | Output |
|---|---|
| One period, PDF (`SRPaymentRecordController.cs:140-150`) | `DefaultersReport2.cshtml`: Reg number, Full Name, School name, Period, Term, Amount. No total |
| All, PDF (`SRPaymentRecordController.cs:128-138`) | `DefaultersReport.cshtml`: **wrong**. Under each period heading it lists all rows; name column blank; period, term and amount copied from the group's first row (`DefaultersReport.cshtml:38-55`) |
| Excel, one (`SRPaymentRecordController.cs:104-126`) or all (`SRPaymentRecordController.cs:80-102`) | every `DefaulterModel` column, ordered by term |

No screen settles, pays off, waives or removes a defaulter. `sr_Defaulter.Remarks` is never set from C#.

## 13. Claims

### 13.1 Initiate Claim (`InitiateClaim`)

`initiate-student-claim` (`W/wwwroot/Vue/components/StudentClaim/InitiateStudentClaim.vue`):

1. Search a student; `GET api/StudentClaim/GetStudentClaim/{id}` (`ClaimRecordApiController.cs:38-61`) returns name, registration number and the amount from `sr_GetClaimValue(@studentid)` (how it is worked out: UNCONFIRMED). All three boxes are read-only. An unknown student throws.
2. "submit" → `POST UpdateCLaim` (`:124-158`): refused if **any** claim already exists for the registration number (`:130-133`); else `sr_initiateclaim(@globaluser, @regno, @amount)` (`:135-146`).

Faults: the amount comes back from the browser and is not checked (`:142`); the connection is opened without waiting (`:144`); success and error use `respnseCode` (`:150,157`), so the page does not clear; a debug alert (`InitiateStudentClaim.vue:143`). No reason, date of the event, document, voucher or approval.

### 13.2 Claim upload (`CliamUpload`)

`SRClaimRecordController.cs:72-197` → `ClaimRecordUpload.processUploadInThread` (`W/Services/ClaimRecordUpload.cs:37-84`).

The code expects `Sheet1`: A `Reg_Number`, B `Class`, C `School`, D session, E term (`SRClaimRecordController.cs:99-103,137-141`). Only A1 is checked (`SRClaimRecordController.cs:109-112`). **The sample shipped with the page, `uploads/SchoolClaimUploadSample.xlsx`, has only A to C**, so reading D1 throws (`SRClaimRecordController.cs:102`); blank D or E cells in data rows also throw (`SRClaimRecordController.cs:140-141`).

Per row:

1. Student found by registration number **and** no claim yet (`ClaimRecordUpload.cs:44-46`); otherwise the run stops with "Student Record Not Found or Student alrady on claim" and earlier rows stay (`:75`).
2. Amount: **200,000 if `student.SchoolCode` is `Primary`, 400,000 if `Secondary`, else 0** (`:48-52`). The form stores the school's `SchoolType` in `SchoolCode`, and the upload path stores none; the comparison is case-sensitive while the payment code uses capitals. *Inference:* many claims would be saved as 0.
3. Insert `sr_ClaimRecord` (registration number, amount, `Period` = column D, `Term` = E, now, user) (`:54-65`), then set the student's `ClaimAmount`, `ClaimDate` (`:67-69`). Two saves, no transaction. `SchoolId`, `ClassId` are not set; columns B and C are ignored; status is not changed; nothing is posted by C#.

Rows with a blank column A are returned as `ClaimErrorList-<time>.xlsx` (`SRClaimRecordController.cs:145-156,180-195`).

A second, unused amount rule with the same two sums plus "10%" sits in `C/Repositories/ClaimRecordRepository.cs:29-43`.

### 13.3 Claim payment proposal / Student on Claim (`ClaimPayment`)

`claim-payment-report` (`ClaimPaymentReport.vue`): school or all; PDF `SRClaimRecord/CLaimPaymentByPdf/{school|NULL}` (`SRClaimRecordController.cs:340-378`), Excel (`:380-417`). `NULL` → `sr_GetClaimRecord`; a name → `sr_GetClaimRecordBySchool(@school)`.

PDF (`W/Views/SRClaimRecord/ClaimReportpdf.cshtml`): grouped by school; S/N, Reg Number, Full Name (surname only), Sex, Age, School Name, School Type, Class, Claim Amount, School Fee; totals of the last two per group. Faults: school name, type and **class** are taken from the group's first row (lines 58-60); the claim total is never reset between schools while the fee total is (lines 67, 74); a null amount crashes (lines 61-62).

### 13.4 Claim School Reimbursement (`ClaimReimbursment`) — the step that names the ledger

`claim-reimbursment` (`ClaimReimbursment.vue`): School drop-down, Voucher Number, "Update" button, and the list of students on claim from `GET GetStudentsOnClaim` (`getproposeclaim`): Registration Number, Full Name, Parent Name, Sex, Age, School Name, School Type, Class, Amount, School Fee, Delete (lines 36-61).

"Update" → `GET api/StudentClaim/UpdateLedgerBySchool/{school|NULL}/{VoucherNumber}` (`ClaimReimbursment.vue:129-143`; `ClaimRecordApiController.cs:86-99`) → `sr_UpdateClaimLedger(@schoolname, @globaluser, @refno)` (`W/Services/ClaimRecordService.cs:119-127`).

- **What it debits and credits is UNCONFIRMED.** *Inference:* it takes this term's school fee off each listed student's claim.
- State changes on a GET; no confirmation, preview total or approval; an empty voucher number matches no route; a `/` in it breaks the route; `NULL` is sent as text for "all schools"; nothing stops the same voucher or term being run twice (unless the procedure does).
- The row "Delete" button cannot work: it passes `sch.id` where no `sch` exists (line 61) and calls a route that does not exist (line 146).
- `GET UpdateLedger` (`ClaimRecordApiController.cs:80-85`) runs the same procedure with no parameters (`ClaimRecordService.cs:113-118`); no page calls it. `getCliamBySchool/{school}` is reachable only from a commented-out Search button.

### 13.5 Reimbursement Upload (`CliamReinUpload`)

**The page cannot upload:** the form posts to `CliamRenUpload` (`W/Views/SRClaimRecord/CliamReinUpload.cshtml:27`); the action is `CliamReinUpload`.

The action (`SRClaimRecordController.cs:203-337`) expects `Sheet1`: A `Reg_Number`, B `Class`, C `School`, D `Amount`, E `Remark` (as in `uploads/SchoolClaimPaymentUploadSample.xlsx`). Only A1 is checked (`:239-242`); amount blank = 0, otherwise `decimal.Parse` (`:279`). For each row with a known student: `sr_UpdateClaimRein(@reg_num, @school, @classs, @amount, @refno = remark, @globaluser)` (`ClaimRecordUpload.cs:86-110`; `ClaimRecordService.cs:129-142`). Stops at the first unknown student, earlier rows applied; any exception is swallowed and shown as "Error"; success "Claim Deduction Uploaded". Effect UNCONFIRMED.

### 13.6 Claim Status (`ClaimSummary`)

`claim-status` (`ClaimStatus.vue`): search a student → `GET getclaimsummary/{id}` → `sr_GetClaimSummary(@id)`. Table: School Name, Class, Session, Term, Claim Amount, Total Claim Todate. PDF `SRClaimRecord/CLaimSummaryByPdf/{studentid}` (`SRClaimRecordController.cs:45-50`; `ClaimSummarypdf.cshtml`): Reg number, Full Name, School Name, Class, Trans Date, Voucher Number, Session, Term, Claim Amount, total; null date or amount crashes. A student with no claim raises a script error.

### 13.7 Other claim API

`GetAll` throws "not implemented" (`ClaimRecordService.cs:36-39`). `Add` inserts any claim sent to it (`ClaimRecordApiController.cs:102-122`). `GetClaimStatus` (`sr_GetClaimReport`, one row per registration number) has no caller. `Delete/{id}` hard-deletes and leaves the student's `ClaimAmount` (`:178-189`).

## 14. Reports

### 14.1 Nominal roll (`SRSchoolReport/NominalRoll`)

`student-nominal-role` (`W/wwwroot/Vue/components/SchoolReports/StudentNominalRole.vue`). Filters: School, Class, Status, Parential Status, Sort By (School, Class, ParentialStatus, Status). "Show", "Export to Pdf", "Export to Excel" (`:52-65`). Data: `sr_GetStudentNominalRoll` (all students), filtered and sorted in memory, `0` = all (`StudentRecordService.cs:120-152`; sort is by id for school and class). Status and parental status compare exactly, case included.

- School and Class start undefined (the data says `SchoolId`/`ClassId`, the boxes use `schoolId`/`classId`, `StudentNominalRole.vue:9,16,144-145`), so unless both are picked the request is refused.
- Screen columns: Registration Number, Full Name, "Parent Name" (shows parental status, `StudentNominalRole.vue:87`), Gender, Age, School Name, School Type (shows `schoolCode`), Class. The opening list uses `getAllSTudent2s`; its pager calls a route that does not exist (`StudentNominalRole.vue:202`).
- PDF (`W/Views/SRSchoolreport/NominalRollInpdf.cshtml:25-58`): Reg number, Full Name, Sex, Age, School Name, Class, Parent Name, Parent Status, Term, Session; no count; headed "Claim Summary Report". Excel: every `StudentRecordVM` property. Actions: `SRSchoolReportController.cs:47-98`.

### 14.2 Students Fin Record (`ClaimPaySummary`)

`claim-and-payment-report` (`ClaimAndPaymentReport.vue`): search a student → claim summary table (as 13.6) and `payment-summary` (School Name, Class, Session, Amount). PDF `SRSchoolReport/CLaimAndPaymentSummaryByPdf/{studentid}` (`SRSchoolReportController.cs:104-126`; `ClaimAndPaymentSummarypdf.cshtml`): "CLAIM HISTORY" (as 13.6) and "PAYMENT HISTORY" (Reg number, Full Name, School Name, Class, Trans Date, Session, Amount), each with a total; no balance. The screen takes the student id from the first claim row, so a student who has payments but no claim shows nothing (`ClaimAndPaymentReport.vue:105-111`).

### 14.3 School summary (`SRPaymentRecord/Index2`, also the buttons on the school list)

`sr_FilterSchoolByStudent` → PDF `FilterStudentWithSchool.cshtml` / Excel (`SRPaymentRecordController.cs:195-221`). Heading "ANALYSIS OF NIGERIAN NAVY WELFARE SCHOOLS INSURANCE SCHEME FOR {session} ACADEMIC SESSION" (session from the first row; crashes if empty, line 24). Two tables, NNSS (`schoolType` = `SECONDARY`) and NNPS (`PRIMARY`): SN, School, Strength (`SchoolCount`), No of Students On Insurance (`ClaimCount`), totals (lines 27-87).

### 14.4 Student list by school

`SRStudentRecordController.cs:331-348` → `sr_GetAllStudentBySchool(@schoolId)` → `StudentRecordReport.cshtml`: Reg number, Full Name, School Name, Class Name, Sex, Parent, Phone Number. Wrongly headed "Payment Proposal" (lines 12, 18).

### 14.5 All printouts

PDFs are HTML views turned into PDF by wkhtmltopdf (`W/Startup.cs:73`). All carry "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND", "SCHOOL WALFARE SCHEME" (sic; the claim report spells it right), "RETRICTED" (sic) top and bottom, and a produced-on time. **None has signature, "prepared by" or approval lines.**

| Printout | View (`W/Views/`) | Section |
|---|---|---|
| Payment schedule, all / by school | `SRPaymentRecord/PaymentProposal.cshtml`, `PaymentProposalBySchool.cshtml` (S/N, Reg number, surname only, School name, city, type, Amount, total) | 11.1 |
| Defaulters, all / one period | `SRPaymentRecord/DefaultersReport.cshtml`, `DefaultersReport2.cshtml` | 12 |
| School summary | `SRPaymentRecord/FilterStudentWithSchool.cshtml` | 14.3 |
| Claim payment report | `SRClaimRecord/ClaimReportpdf.cshtml` | 13.3 |
| Claim summary | `SRClaimRecord/ClaimSummarypdf.cshtml` | 13.6 |
| Claim and payment summary | `SRSchoolreport/ClaimAndPaymentSummarypdf.cshtml` | 14.2 |
| Nominal roll | `SRSchoolreport/NominalRollInpdf.cshtml` | 14.1 |
| Student list | `SRStudentRecord/StudentRecordReport.cshtml` | 14.4 |
| School fee table (Session, Term, Parent Status, Type, Category, Amount) | `SRSchoolFee/SchoolFeePDF.cshtml` | 9 |

Excel exports dump every property of the row class in declaration order:

| Export | Columns |
|---|---|
| Payment schedule, discrepancy | `Req_Number, Surname, Schoolname, SchoolCity, SchoolType, Amount, Period, Term` |
| Defaulters | `Reg_Number, Surname, FirstName, MiddleName, SchoolName, Period, Term, Amount` |
| Claim payment | `Reg_Number, Surname, Sex, Age, ParentName, ClassName, Schoolname, SchoolType, ClaimAmount, FeeAmount, Period` |
| School summary | `schoolName, schoolType, SchoolCount, ClaimCount, session` |
| Nominal roll | all of `StudentRecordVM` (`C/Models/StudentRecordVM.cs:10-35`) |

## 15. Status flow and what posts to the ledger

| Step | State change seen in C# | Money effect | Posting |
|---|---|---|---|
| Student added / uploaded | `Status` = chosen / `Active` | none | none |
| Student leaves (edit with exit date) | `Status`, `ExitDate`, `ExitReason` | none | none |
| Payment upload | work table | records paid amounts | inside `sr_UpdatePaymentProposal`, UNCONFIRMED |
| Trash a discrepancy | row to `sr_Defaulter`, out of work table | defaulter for 500 / 1,000 | inside `sr_AddToDefaulter`, `sp_RemoveFromDiscrepancy`, UNCONFIRMED |
| Payment Update | unseen | premium received (*inference*) | inside `sp_UpdatePaymentProposal`, UNCONFIRMED |
| Initiate claim | claim created | claim sum | inside `sr_initiateclaim`, UNCONFIRMED |
| Claim upload | `sr_ClaimRecord`, student `ClaimAmount`/`ClaimDate` | 200,000 / 400,000 / 0 | none in C# |
| Claim School Reimbursement | unseen | fees paid to a school against a voucher (*inference*) | inside `sr_UpdateClaimLedger`, UNCONFIRMED |
| Reimbursement upload | unseen | deduction from a claim (*inference*) | inside `sr_UpdateClaimRein`, UNCONFIRMED |
| New term / session | unseen | unknown | inside `sr_MigrateToNewTerm` / `sr_MigrateToNewSession`, UNCONFIRMED |

The word "ledger" in `sr_UpdateClaimLedger` may mean the general ledger or a per-student claim ledger. The script will tell.

## 16. Old faults not to copy

| Fault | Evidence |
|---|---|
| No authorisation on any page or API | section 2 |
| Data changed on GET | `SchoolRecordApiController.cs:121-122`; `SchoolFeeApiController.cs:106-107`; `ClaimRecordApiController.cs:80-99` |
| No transactions; batches half applied | `StudentUpload.cs:60`; `ClaimRecordUpload.cs:65-75`; `SRPaymentRecordController.cs:377-387`; `PaymentRecordApiController.cs:154-155`; `W/Services/Dapperr.cs:27-50` |
| Charges and claim sums hard-coded | `PaymentRecordService.cs:134-141,207-214`; `ClaimRecordUpload.cs:49-52` |
| Claim amount taken from the browser | `ClaimRecordApiController.cs:142` |
| No approval, no second person, on anything that moves money | sections 11, 13 |
| Saves not awaited; result ignored | `ClaimRecordService.cs:30-34`; `PaymentRecordService.cs:41-45`; `SchoolRecordService.cs:55-59`; `StudentRecordService.cs:31-35` |
| Hard delete of money and master records, delete columns unused | `ClaimRecordApiController.cs:178-189`; `PaymentRecordApiController.cs:168-179`; sections 6 to 9 |
| Uploads with no batch record, user, duplicate guard or full header check | sections 6.4, 11.2, 13.2, 13.5 |
| Shared work table for the proposal (*inference*) | section 11.2 |
| Errors swallowed or turned into "Error" | `ClaimRecordUpload.cs:105-108` |
| Success reported under a misspelt field, so screens do not react | `StudenRecordApiController.cs:269`; `SchoolRecordApiController.cs:82`; `ClaimRecordApiController.cs:150` |
| Full tables loaded then filtered in memory | `StudentRecordService.cs:59-60,124-149` |
| Hard-coded school names | `W/Views/Home/SchoolHome.cshtml:60-367` |
| Wrong totals and repeated rows on printouts | sections 11.1, 12, 13.3 |
| One claim per student ever, enforced only in code | `ClaimRecordUpload.cs:45-46`; `ClaimRecordApiController.cs:130-133` |
| No foreign keys or unique keys behind registration numbers | `docs/legacy/sql/tables.md` |

## 17. Not verified

- Nothing was run; screen faults are from reading the code. The deployed bundle may differ from the Vue sources.
- All procedure bodies, the proposal work table, database collation, and whatever rows exist in `sr_ClassRecord`, `sr_SchoolRecordControl`, `sr_state`, `sr_lga`.
- Whether the database menu links to any school page.
