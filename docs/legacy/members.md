# Legacy map: members and beneficiaries

Read from the old source tree (read only). `W/` = `NavyAccountWeb/`, `C/` = `NavyAccountCore/`. Stored procedure SQL is not
in the repository. Menus are held in the database, so "no link in the code" does not mean "not on the menu".

## Controllers covered by this area

| Kind | Controller | File | Described in |
| --- | --- | --- | --- |
| MVC | Person | `W/Controllers/PersonController.cs` | this file, 3.1 to 3.5 |
| MVC | Beneficiary | `W/Controllers/BeneficiaryController.cs` | this file, 3.6 |
| MVC | Rank | `W/Controllers/RankController.cs` | this file, 3.7 |
| MVC | Relationship | `W/Controllers/RelationshipController.cs` | this file, 3.8 |
| MVC | ContrDisc | `W/Controllers/ContrDiscController.cs` | `contributions.md` |
| MVC | NpfContribution | `W/Controllers/NpfContributionController.cs` | `contributions.md` |
| API | PersonAPI | `W/Controllers/Api/ReferenceTable/PersonController.cs` | this file |
| API | Beneficiary | `W/Controllers/Api/ReferenceTable/BeneficiaryController.cs` | this file, 3.6 |
| API | Rank | `W/Controllers/Api/ReferenceTable/RankController.cs` | this file, 3.7 |
| API | Bank | `W/Controllers/Api/ReferenceTable/BankController.cs` | this file, 3.9 |
| API | NpfContribution | `W/Controllers/Api/ReferenceTable/NpfContributionController.cs` | `contributions.md` |
| API | StaticTables | `W/Controllers/Api/ReferenceTable/StaticTablesController.cs` | `static-tables.md` |

## 1. Access and shared behaviour

- MVC controllers carry only `[SessionTimeout]`, which checks that the session holds a fund description and otherwise
  sends the browser to log-out (`W/AuditService/SessionExpire.cs:9-18`). There is **no role check**.
- The API controllers in this area carry **no attribute at all**: no sign-in, no session check, no role
  (e.g. `W/Controllers/Api/ReferenceTable/PersonController.cs:11`). The member register can be read, created and changed
  without signing in.
- No POST action in the Person controllers validates the antiforgery token, although some views emit one.
- The one global filter returns 400 on an invalid model (`W/Startup.cs:150`). `UseAuthorization` is commented out
  (`W/Startup.cs:195`).
- A member is not tied to a fund: the register is shared by all funds.

## 2. Tables

| Table | Entity | Holds | Notes |
| --- | --- | --- | --- |
| `person` | `C/Entities/Person.cs` | one row per member | key `PersonID`; `SVC_NO` text (`:26`), no length limit and no unique index in the model; `rank` int, required (`:82`); `GSMNumber` (`:65`); many personnel columns that no screen here writes |
| `Beneficiaries` | `C/Entities/Beneficiary.cs` | next of kin | `PersonID`, names, `RelationshipId` (**text** in the entity), `Proportion` (**text**), phones, address, `NextofkinType`, `IsActive` |
| `ranks` | `C/Entities/Rank.cs` | `Id`, `Description` | ids are used as positions in amount tables (see `contributions.md`) |
| `relationships` | `C/Entities/Relationship.cs` | `Id`, `Description` | no code reads it |
| `py_Banks` | `C/Entities/py_bank.cs` | banks and branches | `person.bank` points at `Id` |

Columns of the reference tables are listed in `static-tables.md`.

## 3. Pages

### 3.1 Active personnel (`Person/ViewPerson`)

Chain: `PersonController.ViewPerson` (`W/Controllers/PersonController.cs:38-43`) → `W/Views/Person/ViewPerson.cshtml`
(heading "Personels", breadcrumb link to Create Personnel at `:9`) → `W/wwwroot/Vue/components/Person/ListPersonComponent.vue`
→ `api/PersonAPI` → `PersonRepo` → `person` inner-joined to `ranks`.

- Columns: Service Number, Full Name, Rank, Gender, Account No, Edit (`W/wwwroot/Vue/components/Person/ListPersonComponent.vue:21-27`). "Full Name" prints
  first and middle names only; **the surname is left out** (`:34`).
- List: `GET api/PersonAPI/getAllPersons?pageno=` (`W/Controllers/Api/ReferenceTable/PersonController.cs:23-31`), 10 rows. Members with a leaving
  date are excluded, and so are members whose rank id has no row in `ranks` (`C/Repositories/PersonRepo.cs:33-35`). There is no
  `ORDER BY`, so page contents are not stable (`:33-54`).
- **Paging is off by one page**: line 28 decrements with a post-decrement whose old value is assigned straight back, so page
  *n* skips *n*×10 rows. The first load (`pageno` 0) shows rows 1-10; clicking page "1" shows rows 11-20.
- Search box: `getAllPersonsByServiceNoLimited/{svcno}` (`:83-101` of the same controller), shows
  "FirstName LastName MiddleName_SVCNO" (`:97`); no minimum length, no row limit, includes leavers.
- **Choosing a search result breaks the table**: it calls `getPersonByID2/{id}`, which returns one object
  `{responseCode, pn}` (`W/Controllers/Api/ReferenceTable/PersonController.cs:64-80`), and assigns it to the list the table loops over
  (`W/wwwroot/Vue/components/Person/ListPersonComponent.vue:108-112`).
- Edit opens `Person/CreatePerson?id=PersonID` (`W/wwwroot/Vue/components/Person/ListPersonComponent.vue:39`).
- `getAllPersonsold` (`W/Controllers/Api/ReferenceTable/PersonController.cs:33-42`, leavers, paged, but counted with the active count) has no
  caller.

### 3.2 In-active personnel (`Person/InActivePerson`)

`W/Controllers/PersonController.cs:45-50` → `InActivePerson.cshtml` → `ListInactivePersonComponent.vue` →
`GET api/PersonAPI/getAllInactivePersons` (`W/Controllers/Api/ReferenceTable/PersonController.cs:44-49`). "Inactive" means `dateleft` is filled.
All rows, not paged. Same columns and the same missing surname (`W/wwwroot/Vue/components/Person/ListInactivePersonComponent.vue:21`). No link to this page in
views or Vue.

### 3.3 Add and edit personnel (`Person/CreatePerson?id=`)

`W/Controllers/PersonController.cs:25-37` (`id` 0 or absent = new) → `W/Views/Person/CreatePerson.cshtml:36` →
`W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue` → `api/PersonAPI/createPerson` or `updatePerson` → table `person`.

| Field (label) | Column | Lines in the component | Rule in code |
| --- | --- | --- | --- |
| Service No | `SVC_NO` | 31-34 | `required`; disabled on edit; no pattern, no length |
| Rank | `rank` | 35-40 | list from `api/Rank/getAllRanks` |
| Date Of Birth | `BirthDate` | 41-44 | none |
| SurName, FirstName, MiddleName | `LastName`, `FirstName`, `MiddleName` | 49-62 | none |
| Sex | `Sex` | 67-72, list at 184-187 | M or F |
| Address | `homeaddress` | 73-76 | none |
| PhoneNumber | `GSMNumber` | 77-80 | none |
| Email | `email` | 84-87 | none |
| Bank Name | `bank` | 88-93 | list from `api/Bank/getAllBanks` |
| Account Number | `accountno` | 94-97 | none |
| DateJoined | `dateemployed` | 102-105 | none |
| Date Left | `dateleft` | 107-110 | filling it makes the member inactive |

The form has `novalidate` (`:18`), so no `required` is enforced by the browser.

Create (`W/Controllers/Api/ReferenceTable/PersonController.cs:105-176`): rejects an empty service number (`:111`); rejects a duplicate, looking
up the **trimmed** number (`:115`) but **saving the untrimmed** one; sets `CreatedDate` (`:119`), not `CreatedBy`; binds the whole
`Person` from the request body, so any column can be set by the caller. Beneficiary code is commented out (`:123` onwards).

Edit load (`W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:260-280`) uses `getPersonByID` (`W/Controllers/Api/ReferenceTable/PersonController.cs:58-63`) →
`PersonRepo.getPersonById` (`C/Repositories/PersonRepo.cs:166-192`):

- The query returns no bank and no phone, yet the form reads `bankname` and `gSMNumber` (`W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:275-276`).
- It casts `BirthDate` to a non-null date (`C/Repositories/PersonRepo.cs:177`); a member with no birth date (every uploaded one) is likely to
  fail to load (inference: not run).

Update (`W/Controllers/Api/ReferenceTable/PersonController.cs:180-305`): finds the row by posted service number (`:190`) and copies only
`dateleft`, `FirstName`, `LastName`, `MiddleName`, `bank`, `dateemployed`, `email`, `Sex`, `GSMNumber`, `homeaddress`
(`:196-205`). Consequences:

- **Changes to rank, birth date and account number are silently dropped.**
- **Bank and phone are blanked on every edit**, because the form never loaded them and posts nothing for them.
- No `ModifiedBy`/`ModifiedDate`; no history of what changed. The reply says "Created Successfully" (`:304`).

`CreateNewPersonRecordComponent.vue` is an older copy that no view uses.

### 3.4 Personnel upload (`Person/PersonUpload`)

`W/Controllers/PersonController.cs:52-57` (GET), `:58-276` (POST) → `W/Services/PersonUpload.cs`.

- **The page is broken**: the form posts to `Person/PersonnelUpload` (`W/Views/Person/PersonUpload.cshtml:23`), which does not
  exist. The "Download Sample" link points to `uploads/PersonnelSample.xlsx` (`:22`), which is not in `wwwroot/uploads`. The POST
  action is reachable only by a direct request.
- Accepts `.xlsx` only (`W/Controllers/PersonController.cs:71-76`), worksheet `Sheet1` (`:89`).
- Columns in order (`:91-102`): `SVC_NO`, `RANK`, `SURNAME`, `OTHERNAME`, `SEX`, `EMAIL`, `HOMEADDRESS`, `BIRTHDATE`,
  `DATEEMPLOYED`, `PHONENUMBER`, `BANK`, `ACCOUNTNUMBER`. Only the first four headings are checked (`:104-107`).
- Each row: cells trimmed; rows with a blank in columns 1-10 go to an error list (`:187-196`). `BIRTHDATE` and `DATEEMPLOYED` are
  converted with `Convert.ToDateTime` (`:210-211`, `:231-232`), so a blank or bad date stops the whole upload.
- Save (`W/Services/PersonUpload.cs:29-46`): a row whose service number already exists is **skipped silently** (`:31-32`);
  otherwise the rank is found by exact description (`:34`) and only rank, service number, surname, first name, `CreatedBy` and
  `CreatedDate` are saved (`:35-43`). **Sex, e-mail, address, both dates, phone, bank and account number are demanded and then
  thrown away.** An unknown rank crashes (`:37`). Each row is committed on its own (`:44`), so a failure leaves part of the file
  loaded.
- Result: message "Uploaded Successfully" (`W/Controllers/PersonController.cs:243`), rows in error returned as
  `PersonErrorList-<timestamp>.xlsx` (`:248-264`); any exception sets "Fail To Uplaod" (sic) and rethrows (`:269-273`).

### 3.5 Change of service number (`Person/UploadChangeSvc`)

`W/Controllers/PersonController.cs:277-282` (GET), `:283-414` (POST) → `W/Views/Person/UploadChangeSvc.cshtml` →
`W/Services/ChangeUpload.cs`. No link to the page in views or Vue.

- Sample `wwwroot/uploads/ChangeSvcSample.xlsx` (link at view `:22`): sheet `Sheet1`, columns `OLDSVC_NO`, `NEWSVC_NO`, `RANK`.
- Sheet `Sheet1` (`W/Controllers/PersonController.cs:314`), headings checked (`:316-323`), all three values required per row (`:353-365`),
  bad rows returned as a workbook (`:386-402`).
- **It never works.** `W/Services/ChangeUpload.cs:31-39` looks up the old number and then acts only `if (getPersonId == null)`:
  when the member is found, nothing happens; when the member is not found, it writes to the null result and crashes. The page
  still says success for a file of existing members (`W/Controllers/PersonController.cs:381`).
- Even if the test were right it would change only `person.SVC_NO` and `rank`. Nothing re-keys the account codes that contain
  the service number (`npf_Charts.acctcode`, ledger and history rows, loan and contribution rows) or the `svcno` columns of
  claims and NAVIP.

### 3.6 Beneficiaries

There is **no working screen**.

- `W/Controllers/BeneficiaryController.cs:11-20` serves `Beneficiary/Create`, a page holding only the heading "Beneficiary"
  (`W/Views/Beneficiary/Create.cshtml:11`).
- `GET api/Beneficiary/getAllBeneficiaries/{id}` and `POST api/Beneficiary/createBeneficiary`
  (`W/Controllers/Api/ReferenceTable/BeneficiaryController.cs:19-41`) have no caller in views or Vue. The create call does not
  wait for the save and always reports success (`:36-38`); proportions are not validated or totalled.
- The read leaves out the surname and the proportion (`C/Repositories/BeneficiaryRepo.cs:27-42`).
- The add/edit person form once sent up to three beneficiaries; that code is commented out
  (`W/Controllers/Api/ReferenceTable/PersonController.cs:123-169`, `:211-301`).
- Claims and NAVIP keep a beneficiary as free text on their own rows (see those area maps).

### 3.7 Rank

- `Rank/CreateRank` (`W/Controllers/RankController.cs:6-10`) is **not a rank page**: `W/Views/Rank/CreateRank.cshtml:21-31` is a
  "Month End Processing" form whose button, labelled "Loan Upload", posts to `MonthEndProcessing/Index`, which runs procedure
  `npf_Monthend_Processing` (`W/Controllers/MonthEndProcessingController.cs:31-48`; accounts area).
- `GET api/Rank/getAllRanks` (`W/Controllers/Api/ReferenceTable/RankController.cs:19-23`) feeds the person and NAVIP forms.
  `getAllRanks2` (`:25-29`) returns ranks with `Id > 21`, called "titles" (`C/Repositories/RankRepo.cs:24`); no Vue caller.
- **Nothing maintains `ranks`.**

### 3.8 Relationship

`Relationship/CreateRelationship` (`W/Controllers/RelationshipController.cs:6-10`) shows one text box with no form and no
button (`W/Views/Relationship/CreateRelationship.cshtml:19-20`), so it saves nothing. The person component holds its own fixed
list (Wife, Son, Father, Mother, Brother, Sister; `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:188-194`) that the form does not show.

### 3.9 Bank

Only `GET api/Bank/getAllBanks` (`W/Controllers/Api/ReferenceTable/BankController.cs:19-23`). **No page maintains banks.** See
`static-tables.md`.

## 4. Other ways a member is created

| Path | Where | What is saved | Faults |
| --- | --- | --- | --- |
| Loan application upload | `W/Services/ProcesUpload.cs:42-58` (live); `:191-207` is in a method with no caller | rank (by description), service number, surname, other name | unknown rank crashes; no validation |
| Member account in the chart (dead code) | `W/Services/ProcesUpload.cs:209-223` | would make chart row `acctcode` = first 5 characters of the loan account + service number, `ispersonel` | the method (`:186-286`) has no caller; see `loans.md` |
| Claim upload, rows of type "Navip" only | `W/Services/ClaimProcessUpload.cs:39-72` | rank, service number, account name as surname; no `CreatedBy` | unknown rank crashes; match trims the sheet value but the untrimmed value is saved |

## 5. Service number: every rule found

There is **no format rule anywhere**: no pattern, no length check, no normalising function. What the code does assume:

| Where | Behaviour |
| --- | --- |
| `C/Entities/Person.cs:26` | free text, not unique |
| Add form, `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:31-34` | required only (not enforced, `:18`) |
| `W/Controllers/Api/ReferenceTable/PersonController.cs:111-121` | not empty; duplicate test on trimmed value; untrimmed value saved |
| `W/Controllers/Api/ReferenceTable/PersonController.cs:186-190` | update finds the member by trimmed value |
| `C/Repositories/PersonRepo.cs:142` | search removes "/" from the **stored** number only, then "contains" |
| `W/Controllers/Api/ReferenceTable/PersonController.cs:97` | pick-list text ends `_<number>` |
| `W/wwwroot/Vue/components/ClaimRegister/CreateClaimComponent.vue:193-194`, `W/wwwroot/Vue/components/ClaimRegister/ClaimReportComponent.vue:130-131` | number recovered by splitting that text on "_" |
| `W/Controllers/PersonController.cs:91`, `:171`, `:316`, `:348-349`; `W/Controllers/ContrDiscController.cs:376`; `W/Controllers/LoanDiscController.cs:362`; `W/Controllers/LoanRegisterController.cs:171`, `:521` | upload cells trimmed, then compared by exact equality |
| `W/Controllers/ClaimRegisterController.cs:50`, `W/Controllers/Api/Claim/ClaimRegisterController.cs:43` | stored value trimmed when read, so stored values may carry spaces |
| `C/Entities/Npf_ClaimRegister.cs:17-18`; `C/Entities/npf_navip.cs:14-15` | claim copy limited to 12 characters, NAVIP copy to 30 |
| `W/Controllers/Api/Transaction/AccountHistoryController.cs:28-38` | if it starts "NN", a "/" is put after "NN" and only 4 characters are kept after it; the 5-character branch (`:33`) tests a zero-length substring and never runs; short values crash; account = first 5 characters of the account code + number |
| `W/wwwroot/Vue/components/AccountHistory/ViewAccountHistoryComponent.vue:86` | removes only the first "/" before calling the above |
| `C/Repositories/LoandiscRepo.cs:79` | assumes the number is exactly the 8 characters after position 5 of the account code |
| `C/Repositories/LedgerRepository.cs:50` | a member's ledger rows are those whose account code **ends with** the number, so a longer number with the same tail matches |
| `W/Services/LedgerService.cs:79`, `:142` | member account = text of the control account before "-" + "-" + number |
| `W/Services/ProcessLoanDiscUpload.cs:201` | contribution account = first 4 characters of the fund account + "-" + number |
| `W/Controllers/Api/ReferenceTable/LoandiscprocessController.cs:46`; also in dead code, `W/Services/ProcesUpload.cs:210-216` | loan account = first 5 characters of the loan account + number |
| `C/Repositories/ClaimTypeRepository.cs:68-73`, `:123-128` | parameters named `svcNo` actually receive `PersonID` |
| `C/Repositories/NavipRepository.cs:31,83,135`; `C/Repositories/ClaimRepository.cs:127,138` | NAVIP and claims join to `person` on the number text |

Account codes therefore take two member forms: `MMMM-<number>` (4-digit main account, hyphen, number) and the "first five
characters" form, which is the same when the fifth character of the control account is "-".

## 6. Printouts

None for members or beneficiaries.

## 7. Pages nothing links to (in views, Vue and js)

`Person/InActivePerson`, `Person/PersonUpload`, `Person/UploadChangeSvc`, `Beneficiary/Create`, `Rank/CreateRank`,
`Relationship/CreateRelationship`. `Person/ViewPerson` is reached only by the redirect after saving
(`W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:235`). `CreatePerson` is linked from the two lists; some school components also build
`CreatePerson?id=` links (e.g. `W/wwwroot/Vue/components/SchoolRecord/PrintSchoolReport.vue:40`), which look like copied code (inference).

## 8. Old faults not to copy

1. No authorisation on any member API; MVC pages check only that a session exists (section 1).
2. Change of service number never works and never re-keys accounts (`W/Services/ChangeUpload.cs:31-39`).
3. Edit drops rank, account number and birth date, and blanks bank and phone (`W/Controllers/Api/ReferenceTable/PersonController.cs:196-205`,
   `W/wwwroot/Vue/components/Person/CreateNewPersonComponent.vue:275-276`).
4. Upload page posts to a missing action; upload discards 8 of 12 columns; skips duplicates silently; commits row by row
   (`W/Views/Person/PersonUpload.cshtml:23`, `W/Services/PersonUpload.cs:31-44`).
5. Paging skips a page; no ordering (`W/Controllers/Api/ReferenceTable/PersonController.cs:28`, `C/Repositories/PersonRepo.cs:33-54`).
6. No service number rule or uniqueness, so duplicates and spelling variants are possible.
7. Members created as a side effect of loan and claim uploads with almost no data (section 4).
8. Surname missing from both lists (`W/wwwroot/Vue/components/Person/ListPersonComponent.vue:34`).
9. Errors swallowed as "Failed" with nothing logged (`W/Controllers/Api/ReferenceTable/PersonController.cs:306-308`).
10. A rank-page address carries a month-end button (`W/Views/Rank/CreateRank.cshtml:21-31`).
