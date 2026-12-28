# Tables and columns of the old database

Built from the EF model: the entities (`C/Entities`), the context (`W/Data/ApplicationDbContext.cs`), the model snapshot (`W/Migrations/ApplicationDbContextModelSnapshot.cs`) and the migrations. Definitions only; no data was read. `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`.

**The live database may differ.** The procedures were written outside EF and there is no database script yet. Treat this file as what the code expects, not as proof of what the server holds.

**How to read it.** "SQL type" is the type the snapshot states; where it states none, the EF Core SQL Server default for the C# type is shown with `*` (`nvarchar(max)*`, or `nvarchar(450)*` for a key or indexed string; `decimal(18,2)*`; `datetime2*`). "Req" means not null. A C# `int`, `bool`, `decimal` or `DateTime` without `?` is not null even when the snapshot does not say so. "Line" is the line of the property in the entity file.

## 1. Money columns

| Table | Columns | Type | Note |
|---|---|---|---|
| `Npf_ClaimRegisters` | `AmountDue`, `TotalContribution`, `amountPaid`, `amountReceived`, `interest`, `loan` | money | migrations leave some of these `decimal(18,2)`; see section 3 |
| `pf_InvestRegisters` | `Amount`, `maturedamt` | money |  |
| `pf_LoanRegisters` | `Amount` | money |  |
| `loanPerRank` | `amount01` to `amount22` (22 columns) | money |  |
| `npf_Contributions` | `amount01` to `amount22` (22 columns) | money |  |
| `npf_Histories` | `cramt`, `dbamt`, `netamt` | money |  |
| `npf_Ledgers` | `adbbalance`, `balpl`, `crbalance`, `opbalance` | money |  |
| `npf_navip` | `surval` | money |  |
| `npf_contrdisc` | `amountpay`, `amtdiscr`, `amtvar`, `extamt`, `prvamt` | money |  |
| `pf_loandisc` | `extpay`, `interest`, `loandiscr`, `loanpay`, `loanvar`, `principal`, `prvloan` | money |  |
| `sr_ClaimRecord` | `Amount` | money |  |
| `sr_ClaimRecord` | `AmountToDate` | decimal(18,2)* | no `money` mapping in the context |
| `sr_ClassRecord` | `Schoolfee` | money |  |
| `sr_Defaulter` | `Amount` | decimal(18,2)* | no `money` mapping in the context |
| `sr_PaymentRecord` | `Amount` | money |  |
| `sr_SchoolFeeTB` | `Amount` | decimal(18,2)* | no `money` mapping in the context |
| `sr_StudentRecord` | `ClaimAmount` | money |  |
| `sr_StudentRecordHist` | `ClaimAmount` | decimal(18,2)* | no `money` mapping in the context |

Every amount the code holds is a C# `decimal` or a SQL type the code does not show, but **rates, units and proportions are text**: `Pf_loanType.Interest`, `pf_InvestRegisters.interest` and `unit`, `pf_FundRates.Interest` and `Rate`, `Beneficiaries.Proportion` are `string` (entity lines in section 2). `npf_loantypereview.Interestrate` is an `int`. `money` holds four decimal places; the new system uses `DECIMAL(19,2)` (`docs/PLAN.md` section 4 rule 7), so the import must detect any third or fourth decimal and report it, never round silently.

## 2. Tables

### Area: accounts.md

#### `ac_accounttypes`
entity `C/Entities/ac_accounttypes.cs:16`; snapshot line 788; created in `20200225202058_DatabasesRecreations.cs:12`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `ac_type` | string | nvarchar(max)* |  | 20 |
| `ac_typedesc` | string | nvarchar(max)* |  | 21 |

#### `company`
entity `C/Entities/Company.cs:8`; snapshot line 1360; created in `20200225202058_DatabasesRecreations.cs:76`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `code` | string | nvarchar(max)* |  | 12 |
| `description` | string | nvarchar(max)* |  | 13 |

#### `mainacts`
entity `C/Entities/npf_mainact.cs:16`; snapshot line 1228; created in `20200225202058_DatabasesRecreations.cs:117`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `createdby` | string | nvarchar(max)* |  | 26 |
| `datecreated` | DateTime? | datetime2* |  | 25 |
| `description` | string | nvarchar(max)* |  | 21 |
| `maincode` | string | nvarchar(max)* |  | 20 |
| `npf_balsheet_bl_code` | string | nvarchar(max)* |  | 22 |
| `shortname` | string | nvarchar(max)* |  | 24 |
| `subtype` | string | nvarchar(max)* |  | 23 |

#### `npf_Balsheets`
entity `C/Entities/npf_balsheet.cs:16`; snapshot line 962; created in `20200225202058_DatabasesRecreations.cs:151`.  
Key: Id. Indexes: unique (bl_code).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `bl_code` | string | nvarchar(450)* |  | 20 |
| `bl_desc` | string | nvarchar(max)* |  | 21 |
| `createdby` | string | nvarchar(max)* |  | 23 |
| `datecreated` | DateTime? | datetime2* |  | 22 |

#### `npf_Charts`
entity `C/Entities/npf_chart.cs:16`; snapshot line 985; created in `20200225202058_DatabasesRecreations.cs:167`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `acctcode` | string | nvarchar(max)* |  | 20 |
| `balSheetCode` | string | nvarchar(max)* |  | 28 |
| `createdby` | string | nvarchar(max)* |  | 30 |
| `datecreated` | DateTime? | datetime2* |  | 29 |
| `description` | string | nvarchar(max)* |  | 21 |
| `ispersonel` | bool | bit* | yes | 26 |
| `mainAccountCode` | string | nvarchar(max)* |  | 22 |
| `subtype` | string | nvarchar(max)* |  | 24 |

#### `npf_Histories`
entity `C/Entities/npf_history.cs:16`; snapshot line 1140; created in `20200225202058_DatabasesRecreations.cs:225`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `acctcode` | string | nvarchar(max)* |  | 21 |
| `batchNo` | string | nvarchar(max)* |  | 23 |
| `cramt` | decimal | money | yes | 29 |
| `createdby` | string | nvarchar(max)* |  | 33 |
| `datecreated` | DateTime? | datetime2* |  | 32 |
| `dbamt` | decimal | money | yes | 28 |
| `docdate` | DateTime? | datetime2* |  | 25 |
| `docno` | string | nvarchar(max)* |  | 22 |
| `doctype` | string | nvarchar(max)* |  | 27 |
| `fundcode` | string | nvarchar(max)* |  | 20 |
| `netamt` | decimal? | money |  | 30 |
| `period` | string | nvarchar(max)* |  | 26 |
| `refno` | string | nvarchar(max)* |  | 24 |
| `remarks` | string | nvarchar(max)* |  | 31 |

#### `npf_Ledgers`
entity `C/Entities/npf_ledger.cs:17`; snapshot line 1182; created in `20200225202058_DatabasesRecreations.cs:249`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 20 |
| `acctcode` | string | nvarchar(max)* |  | 22 |
| `adbbalance` | decimal | money | yes | 24 |
| `balpl` | decimal | money | yes | 26 |
| `crbalance` | decimal | money | yes | 25 |
| `createdby` | string | nvarchar(max)* |  | 27 |
| `datecreated` | DateTime? | datetime2* |  | 28 |
| `fundcode` | string | nvarchar(max)* |  | 21 |
| `opbalance` | decimal | money | yes | 23 |

#### `npffundType`
entity `C/Entities/npf_fundType.cs:16`; snapshot line 1099; created in `20200225202058_DatabasesRecreations.cs:269`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `Code` | string | nvarchar(max)* |  | 20 |
| `Description` | string | nvarchar(max)* |  | 21 |
| `createdby` | string | nvarchar(max)* |  | 33 |
| `datecreated` | DateTime? | datetime2* |  | 34 |
| `fundacct` | string | nvarchar(max)* |  | 27 |
| `incomeacct` | string | nvarchar(max)* |  | 26 |
| `interestacct` | string | nvarchar(max)* |  | 25 |
| `jvno` | int | int* | yes | 30 |
| `paymentno` | int | int* | yes | 29 |
| `processingMonth` | int | int* | yes | 24 |
| `processingYear` | int | int* | yes | 23 |
| `profitacct` | string | nvarchar(max)* |  | 32 |
| `receiptno` | int | int* | yes | 28 |
| `startDate` | DateTime? | datetime2* |  | 22 |
| `trusteeacct` | string | nvarchar(max)* |  | 31 |

#### `pf_Funds`
entity `C/Entities/Pf_fund.cs:16`; snapshot line 537; created in `20200225202058_DatabasesRecreations.cs:300`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `Code` | string | nvarchar(max)* |  | 20 |
| `Description` | string | nvarchar(max)* |  | 21 |
| `createdby` | string | nvarchar(max)* |  | 32 |
| `datecreated` | DateTime? | datetime2* |  | 33 |
| `fundacct` | string | nvarchar(max)* |  | 27 |
| `incomeacct` | string | nvarchar(max)* |  | 26 |
| `interestacct` | string | nvarchar(max)* |  | 25 |
| `jvno` | int | int* | yes | 29 |
| `processingMonth` | int | int* | yes | 24 |
| `processingYear` | int | int* | yes | 23 |
| `profitacct` | string | nvarchar(max)* |  | 31 |
| `receiptno` | int | int* | yes | 28 |
| `startDate` | DateTime? | datetime2* |  | 22 |
| `trusteeacct` | string | nvarchar(max)* |  | 30 |

#### `sub_Types`
entity `C/Entities/sub_type.cs:16`; snapshot line 1341; created in `20200225202058_DatabasesRecreations.cs:463`.  
Key: Id. Indexes: unique (subtype).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `subtype` | string | nvarchar(450)* |  | 20 |
| `subtypedesc` | string | nvarchar(max)* |  | 21 |

### Area: claims-navip.md

#### `Npf_ClaimRegisters`
entity `C/Entities/Npf_ClaimRegister.cs:8`; snapshot line 242; created in `20200306161711_addNpf_ClaimRegister.cs:12` (as `claimRegisters`).  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 12 |
| `AmountDue` | decimal | money | yes | 32 |
| `BatchNo` | string | nvarchar(max)* |  | 38 |
| `Beneficiary` | string | nvarchar(max)* |  | 31 |
| `FundTypeID` | string | nvarchar(max)* |  | 15 |
| `PersonID` | int | int* | yes | 14 |
| `Remark` | string | nvarchar(60)* |  | 30 |
| `TotalContribution` | decimal | money | yes | 25 |
| `acctno` | string | nvarchar(max)* |  | 40 |
| `amountPaid` | decimal | money | yes | 36 |
| `amountReceived` | decimal | money | yes | 37 |
| `appdate` | DateTime | datetime2* | yes | 19 |
| `bank` | int | int* | yes | 39 |
| `chequeno` | string | nvarchar(20)* |  | 35 |
| `interest` | decimal | money | yes | 26 |
| `loan` | decimal | money | yes | 27 |
| `status` | string | nvarchar(12)* |  | 22 |
| `statusdate` | DateTime | datetime2* | yes | 23 |
| `svcno` | string | nvarchar(12)* |  | 18 |
| `title` | int | int* | yes | 41 |

#### `npf_navip`
entity `C/Entities/npf_navip.cs:8`; snapshot line 1253; created in `20200725200436_Navtablecreation5.cs:34`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `Batch` | string | nvarchar(30)* |  | 13 |
| `acctno` | int | int* | yes | 25 |
| `bank` | int | int* | yes | 24 |
| `beneficiary` | string | nvarchar(max)* |  | 23 |
| `calcdate1` | DateTime | date | yes | 21 |
| `caldate2` | DateTime | datetime2* | yes | 22 |
| `createdby` | string | nvarchar(max)* |  | 28 |
| `datecreated` | DateTime | datetime2* | yes | 27 |
| `rank` | int | int* | yes | 16 |
| `reviewdate1` | DateTime | date | yes | 17 |
| `reviewdate2` | DateTime | date | yes | 18 |
| `smonth` | int | int* | yes | 20 |
| `surval` | decimal | money | yes | 19 |
| `svcno` | string | nvarchar(30)* |  | 15 |
| `title` | int | int* | yes | 26 |

#### `npf_NavipContribution`
entity `C/Entities/npf_NavipContribution.cs:8`; snapshot line 886; created in `20200724152959_Navtablecreation.cs:12`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 10 |
| `Batch` | string | nvarchar(30)* |  | 14 |
| `PersonID` | int | int* | yes | 15 |
| `acctno` | string | nvarchar(max)* |  | 61 |
| `bank` | int | int* | yes | 60 |
| `beneficiary` | string | nvarchar(max)* |  | 62 |
| `createdby` | string | nvarchar(max)* |  | 66 |
| `datecreated` | DateTime? | datetime2* |  | 65 |
| `prmdate01` | DateTime? | datetime2* |  | 16 |
| `prmdate02` | DateTime? | datetime2* |  | 18 |
| `prmdate03` | DateTime? | datetime2* |  | 20 |
| `prmdate04` | DateTime? | datetime2* |  | 22 |
| `prmdate05` | DateTime? | datetime2* |  | 24 |
| `prmdate06` | DateTime? | datetime2* |  | 26 |
| `prmdate07` | DateTime? | datetime2* |  | 28 |
| `prmdate08` | DateTime? | datetime2* |  | 30 |
| `prmdate09` | DateTime? | datetime2* |  | 32 |
| `prmdate10` | DateTime? | datetime2* |  | 34 |
| `prmdate11` | DateTime? | datetime2* |  | 36 |
| `prmdate12` | DateTime? | datetime2* |  | 38 |
| `prmdate13` | DateTime? | datetime2* |  | 40 |
| `prmdate14` | DateTime? | datetime2* |  | 42 |
| `prmdate15` | DateTime? | datetime2* |  | 44 |
| `prmdate16` | DateTime? | datetime2* |  | 46 |
| `prmdate17` | DateTime? | datetime2* |  | 48 |
| `prmdate18` | DateTime? | datetime2* |  | 50 |
| `prmdate19` | DateTime? | datetime2* |  | 52 |
| `prmdate20` | DateTime? | datetime2* |  | 54 |
| `prmdate21` | DateTime? | datetime2* |  | 56 |
| `prmdate22` | DateTime? | datetime2* |  | 58 |
| `remark` | string | nvarchar(max)* |  | 59 |
| `svcno` | string | nvarchar(max)* |  | 12 |
| `title` | int | int* | yes | 63 |

### Area: contributions.md

#### `npf_contrdisc`
entity `C/Entities/npf_contrdisc.cs:8`; snapshot line 1392; created in `20200308100144_createContributionDiscTable.cs:12`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `amountpay` | decimal | money | yes | 13 |
| `amtdiscr` | decimal | money | yes | 17 |
| `amtvar` | decimal | money | yes | 16 |
| `contract` | string | nvarchar(max)* |  | 18 |
| `createdby` | string | nvarchar(max)* |  | 26 |
| `datecreated` | DateTime | datetime2* | yes | 25 |
| `extamt` | decimal | money | yes | 15 |
| `fundcode` | string | nvarchar(max)* |  | 12 |
| `groupcode` | string | nvarchar(max)* |  | 24 |
| `incomeact` | string | nvarchar(max)* |  | 22 |
| `intract` | string | nvarchar(max)* |  | 20 |
| `liabilityact` | string | nvarchar(max)* |  | 23 |
| `period` | string | nvarchar(max)* |  | 19 |
| `prvamt` | decimal | money | yes | 14 |
| `trusteeact` | string | nvarchar(max)* |  | 21 |

#### `npf_Contributions`
entity `C/Entities/npf_contribution.cs:7`; snapshot line 1012; created in `20200225202058_DatabasesRecreations.cs:187`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 10 |
| `Createdby` | string | nvarchar(max)* |  | 36 |
| `Datecreated` | DateTime | datetime2* | yes | 37 |
| `amount01` | decimal | money | yes | 14 |
| `amount02` | decimal | money | yes | 15 |
| `amount03` | decimal | money | yes | 16 |
| `amount04` | decimal | money | yes | 17 |
| `amount05` | decimal | money | yes | 18 |
| `amount06` | decimal | money | yes | 19 |
| `amount07` | decimal | money | yes | 20 |
| `amount08` | decimal | money | yes | 21 |
| `amount09` | decimal | money | yes | 22 |
| `amount10` | decimal | money | yes | 23 |
| `amount11` | decimal | money | yes | 24 |
| `amount12` | decimal | money | yes | 25 |
| `amount13` | decimal | money | yes | 26 |
| `amount14` | decimal | money | yes | 27 |
| `amount15` | decimal | money | yes | 28 |
| `amount16` | decimal | money | yes | 29 |
| `amount17` | decimal | money | yes | 30 |
| `amount18` | decimal | money | yes | 31 |
| `amount19` | decimal | money | yes | 32 |
| `amount20` | decimal | money | yes | 33 |
| `amount21` | decimal | money | yes | 34 |
| `amount22` | decimal | money | yes | 35 |
| `fundtype` | string | nvarchar(max)* |  | 11 |
| `reviewDate` | DateTime? | datetime2* |  | 12 |
| `reviewDate2` | DateTime? | datetime2* |  | 13 |

#### `pf_FundRates`
entity `C/Entities/Pf_fundRate.cs:16`; snapshot line 576; created in `20200225202058_DatabasesRecreations.cs:282`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `FundCode` | string | nvarchar(max)* |  | 20 |
| `Interest` | string | nvarchar(max)* |  | 22 |
| `Period` | string | nvarchar(max)* |  | 21 |
| `Rate` | string | nvarchar(max)* |  | 23 |
| `createdby` | string | nvarchar(max)* |  | 25 |
| `datecreated` | DateTime? | datetime2* |  | 24 |

### Area: investments.md

#### `pf_InvestRegisters`
entity `C/Entities/Pf_InvestRegister.cs:16`; snapshot line 434; created in `20200225202058_DatabasesRecreations.cs:323`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `Amount` | decimal? | money |  | 26 |
| `Date` | DateTime? | datetime2* |  | 27 |
| `Description` | string | nvarchar(max)* |  | 25 |
| `DueDate` | DateTime? | datetime2* |  | 28 |
| `InvestmentType` | string | nvarchar(max)* |  | 31 |
| `IssuanceBankId` | int? | int* |  | 22 |
| `Maturingdate` | DateTime? | datetime2* |  | 29 |
| `Tenure` | string | nvarchar(max)* |  | 30 |
| `Voucher` | string | nvarchar(max)* |  | 24 |
| `chequeno` | string | nvarchar(max)* |  | 34 |
| `closecode` | string | nvarchar(max)* |  | 32 |
| `company` | string | nvarchar(max)* |  | 20 |
| `createdby` | string | nvarchar(max)* |  | 39 |
| `datecreated` | DateTime? | datetime2* |  | 38 |
| `interest` | string | nvarchar(max)* |  | 33 |
| `maturedamt` | decimal? | money |  | 37 |
| `receivingBankId` | int? | int* |  | 23 |
| `unit` | string | nvarchar(max)* |  | 21 |

### Area: loans.md

#### `loanPerRank`
entity `C/Entities/loanPerRank.cs:7`; snapshot line 803; created in `20200307193452_CreatedLoanPerRank.cs:16`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 10 |
| `Createdby` | string | nvarchar(max)* |  | 34 |
| `Datecreated` | DateTime | datetime2* | yes | 35 |
| `amount01` | decimal | money | yes | 12 |
| `amount02` | decimal | money | yes | 13 |
| `amount03` | decimal | money | yes | 14 |
| `amount04` | decimal | money | yes | 15 |
| `amount05` | decimal | money | yes | 16 |
| `amount06` | decimal | money | yes | 17 |
| `amount07` | decimal | money | yes | 18 |
| `amount08` | decimal | money | yes | 19 |
| `amount09` | decimal | money | yes | 20 |
| `amount10` | decimal | money | yes | 21 |
| `amount11` | decimal | money | yes | 22 |
| `amount12` | decimal | money | yes | 23 |
| `amount13` | decimal | money | yes | 24 |
| `amount14` | decimal | money | yes | 25 |
| `amount15` | decimal | money | yes | 26 |
| `amount16` | decimal | money | yes | 27 |
| `amount17` | decimal | money | yes | 28 |
| `amount18` | decimal | money | yes | 29 |
| `amount19` | decimal | money | yes | 30 |
| `amount20` | decimal | money | yes | 31 |
| `amount21` | decimal | money | yes | 32 |
| `amount22` | decimal | money | yes | 33 |
| `loantype` | string | nvarchar(max)* |  | 11 |

#### `loanStatus`
entity `C/Entities/LoanStatus.cs:8`; snapshot line 175; created in `20200225202058_DatabasesRecreations.cs:104`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `Description` | string | nvarchar(max)* |  | 13 |

#### `npf_loanstatus`
entity `C/Entities/npf_loanstatus.cs:7`; snapshot line 1213; created in `20201216202914_loanstatustable.cs:42`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 9 |
| `code` | string | nvarchar(max)* |  | 10 |
| `description` | string | nvarchar(max)* |  | 11 |

#### `npf_loantypereview`
entity `C/Entities/npf_LoanTypeReview.cs:8`; snapshot line 1375; created in `20201009150549_addloantypetypereview.cs:22`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `Interestrate` | int | int* | yes | 14 |
| `LoanType` | string | nvarchar(max)* |  | 12 |
| `ReviewDate` | DateTime | datetime2* | yes | 13 |

#### `pf_loandisc`
entity `C/Entities/pf_loandisc.cs:8`; snapshot line 1438; created in `20200227092325_Addpf_LoandsscAndUpdatepf_fund.cs:49`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `batchno` | string | nvarchar(max)* |  | 14 |
| `createdby` | string | nvarchar(max)* |  | 31 |
| `datecreated` | DateTime | datetime2* | yes | 30 |
| `extpay` | decimal | money | yes | 20 |
| `fundcode` | string | nvarchar(max)* |  | 13 |
| `groupcode` | string | nvarchar(max)* |  | 29 |
| `incomeact` | string | nvarchar(max)* |  | 27 |
| `interest` | decimal | money | yes | 17 |
| `intract` | string | nvarchar(max)* |  | 25 |
| `liabilityact` | string | nvarchar(max)* |  | 28 |
| `loanact` | string | nvarchar(max)* |  | 23 |
| `loanappno` | string | nvarchar(max)* |  | 12 |
| `loandiscr` | decimal | money | yes | 22 |
| `loanpay` | decimal | money | yes | 18 |
| `loantype` | string | nvarchar(max)* |  | 15 |
| `loanvar` | decimal | money | yes | 21 |
| `period` | string | nvarchar(max)* |  | 24 |
| `principal` | decimal | money | yes | 16 |
| `prvloan` | decimal | money | yes | 19 |
| `trusteeact` | string | nvarchar(max)* |  | 26 |

#### `pf_LoanRegisters`
entity `C/Entities/Pf_LoanRegister.cs:16`; snapshot line 483; created in `20200225202058_DatabasesRecreations.cs:352`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `Amount` | decimal? | money |  | 24 |
| `ApproveDate` | DateTime | datetime2* | yes | 23 |
| `BankID` | string | nvarchar(max)* |  | 26 |
| `ChequeNo` | string | nvarchar(max)* |  | 27 |
| `EffectiveDate` | DateTime | datetime2* | yes | 28 |
| `ExpDate` | DateTime? | datetime2* |  | 30 |
| `FundTypeID` | int? | int* |  | 22 |
| `LoanAppNo` | string | nvarchar(max)* |  | 34 |
| `LoanStatus` | string | nvarchar(max)* |  | 37 |
| `LoanTypeID` | int? | int* |  | 21 |
| `PersonID` | int? | int* |  | 20 |
| `Status` | string | nvarchar(max)* |  | 29 |
| `StatusAndStatusDate` | string | nvarchar(max)* |  | 33 |
| `Tenure` | string | nvarchar(max)* |  | 25 |
| `VoucherNo` | string | nvarchar(max)* |  | 31 |
| `batchNo` | string | nvarchar(max)* |  | 35 |
| `createdby` | string | nvarchar(max)* |  | 40 |
| `datecreated` | DateTime? | datetime2* |  | 39 |
| `loanAccount` | string | nvarchar(max)* |  | 38 |
| `loancount` | int | int* | yes | 36 |
| `remarks` | string | nvarchar(max)* |  | 32 |

#### `Pf_loanType`
entity `C/Entities/Pf_loanType.cs:16`; snapshot line 599; created in `20200225202058_DatabasesRecreations.cs:379`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `Code` | string | nvarchar(max)* |  | 20 |
| `Description` | string | nvarchar(max)* |  | 21 |
| `FundTypeID` | int? | int* |  | 24 |
| `Interest` | string | nvarchar(max)* |  | 23 |
| `Tenure` | string | nvarchar(max)* |  | 22 |
| `createdby` | string | nvarchar(max)* |  | 31 |
| `datecreated` | DateTime? | datetime2* |  | 30 |
| `incomeacct` | string | nvarchar(max)* |  | 27 |
| `interestacct` | string | nvarchar(max)* |  | 26 |
| `liabilityacct` | string | nvarchar(max)* |  | 25 |
| `loanacct` | string | nvarchar(max)* |  | 28 |
| `trusteeacct` | string | nvarchar(max)* |  | 29 |

### Area: members.md

#### `Beneficiaries`
entity `C/Entities/Beneficiary.cs:16`; snapshot line 108; created in `20200225202058_DatabasesRecreations.cs:721`.  
Key: Id. Indexes: (PersonID); (RelationshipId1).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `CreatedBy` | string | nvarchar(max)* |  | 34 |
| `CreatedDate` | DateTime? | datetime2* |  | 33 |
| `EmailAddress` | string | nvarchar(max)* |  | 29 |
| `FirstName` | string | nvarchar(max)* |  | 21 |
| `FullAddress` | string | nvarchar(max)* |  | 25 |
| `HomeNumber` | string | nvarchar(max)* |  | 27 |
| `IsActive` | bool? | bit* |  | 32 |
| `LastName` | string | nvarchar(max)* |  | 22 |
| `MobileNumber` | string | nvarchar(max)* |  | 26 |
| `ModifiedBy` | string | nvarchar(max)* |  | 36 |
| `ModifiedDate` | DateTime? | datetime2* |  | 35 |
| `NextofkinType` | string | nvarchar(max)* |  | 31 |
| `PersonID` | int | int* | yes | 20 |
| `PlaceOfWork` | string | nvarchar(max)* |  | 30 |
| `Proportion` | string | nvarchar(max)* |  | 28 |
| `RelationshipId` | string | nvarchar(max)* |  | 23 |
| `RelationshipId1` | int? | int* |  | shadow |
| `dateofbirth` | DateTime? | datetime2* |  | 24 |

#### `Country`
entity `C/Entities/Country.cs:6`; snapshot line 159; created in `20200225202058_DatabasesRecreations.cs:90`.  
Key: Code.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Code` | string | nvarchar(450)* |  | 13 |
| `Id` | int | int* | yes | 8 |
| `Name` | string | nvarchar(max)* |  | 10 |

#### `person`
entity `C/Entities/Person.cs:16`; snapshot line 301; created in `20200225202058_DatabasesRecreations.cs:614`.  
Key: PersonID. Indexes: (Rank1Id).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `PersonID` | int | int* | yes | 25 |
| `BirthDate` | DateTime? | datetime2* |  | 41 |
| `Birthplace` | string | nvarchar(max)* |  | 67 |
| `BloodGroupid` | int? | int* |  | 69 |
| `Commandid` | int? | int* |  | shadow |
| `CreatedBy` | string | nvarchar(max)* |  | 84 |
| `CreatedDate` | DateTime? | datetime2* |  | 83 |
| `Departmentid` | int? | int* |  | 46 |
| `ExitReason` | string | nvarchar(max)* |  | 75 |
| `ExitTypeid` | int? | int* |  | 42 |
| `Factory` | string | nvarchar(max)* |  | 39 |
| `FileName` | string | nvarchar(max)* |  | 52 |
| `FingerPrint` | byte[] | byte[]* |  | 60 |
| `FirstName` | string | nvarchar(max)* |  | 27 |
| `GSMNumber` | string | nvarchar(max)* |  | 65 |
| `IdentificationId` | int? | int* |  | 56 |
| `IdentifyNumber` | string | nvarchar(max)* |  | 62 |
| `IdentityExpiryDate` | DateTime? | datetime2* |  | 63 |
| `IdentityType` | string | nvarchar(max)* |  | 61 |
| `Initials` | string | nvarchar(max)* |  | 30 |
| `IsActive` | bool? | bit* |  | 76 |
| `LastName` | string | nvarchar(max)* |  | 29 |
| `LiveStatus` | bool? | bit* |  | 55 |
| `LocalGovernmentareaId` | int? | int* |  | 58 |
| `MaidenName` | string | nvarchar(max)* |  | 47 |
| `MaritalStatusId` | int? | int* |  | shadow |
| `MiddleName` | string | nvarchar(max)* |  | 28 |
| `ModifiedBy` | string | nvarchar(max)* |  | 54 |
| `ModifiedDate` | DateTime? | datetime2* |  | 53 |
| `NOKFileName` | string | nvarchar(max)* |  | 80 |
| `Nationality` | string | nvarchar(max)* |  | 49 |
| `Payrollclass` | int? | int* |  | 40 |
| `PhotoPath` | string | nvarchar(max)* |  | 51 |
| `Rank1Id` | int? | int* |  | shadow |
| `ReligionId` | int? | int* |  | 64 |
| `SVC_NO` | string | nvarchar(max)* |  | 26 |
| `Sex` | string | nvarchar(max)* |  | 32 |
| `SortId` | int? | int* |  | 81 |
| `SpecialisationAreaId` | int? | int* |  | 78 |
| `StateId` | int? | int* |  | 77 |
| `Title` | string | nvarchar(max)* |  | 31 |
| `accountno` | string | nvarchar(max)* |  | 37 |
| `bank` | int? | int* |  | 36 |
| `bankbranch` | string | nvarchar(max)* |  | 38 |
| `branchid` | int? | int* |  | 44 |
| `commissiondate` | DateTime? | datetime2* |  | 73 |
| `commissionid` | int? | int* |  | 72 |
| `commissiontypeid` | int? | int* |  | 71 |
| `countryid` | int? | int* |  | 57 |
| `dateemployed` | DateTime? | datetime2* |  | 35 |
| `dateleft` | DateTime? | datetime2* |  | 43 |
| `email` | string | nvarchar(max)* |  | 33 |
| `entrymodeid` | int? | int* |  | 70 |
| `geozoneid` | int? | int* |  | 59 |
| `homeaddress` | string | nvarchar(max)* |  | 34 |
| `hubbies` | string | nvarchar(max)* |  | 79 |
| `rank` | int | int* | yes | 82 |
| `religiondenominationid` | int? | int* |  | 68 |
| `senioritydate` | DateTime? | datetime2* |  | 74 |
| `staffbranchid` | int? | int* |  | 45 |
| `tribeId` | int? | int* |  | 66 |

#### `py_Banks`
entity `C/Entities/py_bank.cs:16`; snapshot line 1300; created in `20200225202058_DatabasesRecreations.cs:403`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 19 |
| `CompanyAcctNo` | string | nvarchar(max)* |  | 25 |
| `ContactMgrAccountant` | string | nvarchar(max)* |  | 26 |
| `address` | string | nvarchar(max)* |  | 24 |
| `bankcode` | string | nvarchar(max)* |  | 20 |
| `bankname` | string | nvarchar(max)* |  | 22 |
| `branchcode` | string | nvarchar(max)* |  | 21 |
| `branchname` | string | nvarchar(max)* |  | 23 |
| `cbn_branch` | string | nvarchar(max)* |  | 34 |
| `cbn_code` | string | nvarchar(max)* |  | 33 |
| `contact` | string | nvarchar(max)* |  | 30 |
| `createdby` | string | nvarchar(max)* |  | 31 |
| `datecreated` | DateTime? | datetime2* |  | 32 |
| `email` | string | nvarchar(max)* |  | 29 |
| `remarks` | string | nvarchar(max)* |  | 27 |
| `telephone` | string | nvarchar(max)* |  | 28 |

#### `ranks`
entity `C/Entities/Rank.cs:16`; snapshot line 634; created in `20200225202058_DatabasesRecreations.cs:430`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 25 |
| `Description` | string | nvarchar(max)* |  | 26 |

#### `relationships`
entity `C/Entities/Relationship.cs:16`; snapshot line 647; created in `20200225202058_DatabasesRecreations.cs:443`.  
Key: Id. Indexes: unique (Relationship1Id).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 25 |
| `Description` | string | nvarchar(max)* |  | 26 |
| `Relationship1Id` | int? | int* |  | shadow |

### Area: school.md

#### `sr_ClaimRecord`
entity `C/Entities/sr_ClaimRecord.cs:8`; snapshot line 1496; created in `20220920090825_studentrecordtables.cs:20`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Amount` | decimal | money | yes | 19 |
| `AmountToDate` | decimal | decimal(18,2)* | yes | 20 |
| `ClassId` | int? | int* |  | 17 |
| `CreatedBy` | string | nvarchar(max)* |  | 23 |
| `CreatedDate` | DateTime? | datetime2* |  | 24 |
| `DeletedBy` | string | nvarchar(max)* |  | 21 |
| `DeletedDate` | DateTime? | datetime2* |  | 22 |
| `Period` | string | nvarchar(max)* |  | 14 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `SchoolId` | int? | int* |  | 16 |
| `Term` | string | nvarchar(max)* |  | 15 |
| `Transdate` | DateTime? | datetime2* |  | 18 |
| `VoucherNumber` | string | nvarchar(max)* |  | 13 |

#### `sr_ClassRecord`
entity `C/Entities/sr_ClassRecord.cs:8`; snapshot line 1534; created in `20220922152150_schoolupdate.cs:33`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `ClassName` | string | nvarchar(max)* |  | 12 |
| `SchoolType` | string | nvarchar(max)* |  | 13 |
| `Schoolfee` | decimal | money | yes | 14 |

#### `sr_Defaulter`
entity `C/Entities/sr_Defaulter.cs:8`; snapshot line 1552; created in `20221018123159_add-sr_defaulter.cs:54`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `Amount` | decimal | decimal(18,2)* | yes | 19 |
| `CreatedBy` | string | nvarchar(max)* |  | 21 |
| `DateCreated` | DateTime | datetime2* | yes | 22 |
| `FirstName` | string | nvarchar(max)* |  | 14 |
| `MiddleName` | string | nvarchar(max)* |  | 15 |
| `Period` | string | nvarchar(max)* |  | 17 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `Remarks` | string | nvarchar(max)* |  | 20 |
| `SchoolName` | string | nvarchar(max)* |  | 16 |
| `Surname` | string | nvarchar(max)* |  | 13 |
| `Term` | string | nvarchar(max)* |  | 18 |

#### `sr_GuardianRecord`
entity `C/Entities/sr_GuardianRecord.cs:8`; snapshot line 1585; created in `20220920090825_studentrecordtables.cs:40`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Address` | string | nvarchar(max)* |  | 15 |
| `CreatedBy` | string | nvarchar(max)* |  | 22 |
| `CreatedDate` | DateTime | datetime2* | yes | 23 |
| `Email` | string | nvarchar(max)* |  | 18 |
| `OtherNames` | string | nvarchar(max)* |  | 14 |
| `PhoneNumber` | string | nvarchar(max)* |  | 17 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `Status` | string | nvarchar(max)* |  | 19 |
| `StatusDate` | string | nvarchar(max)* |  | 21 |
| `StatusReason` | string | nvarchar(max)* |  | 20 |
| `Surname` | string | nvarchar(max)* |  | 13 |
| `Workclass` | string | nvarchar(max)* |  | 16 |

#### `sr_lga`
entity `C/Entities/sr_lga.cs:8`; snapshot line 1881; created in `20220926120429_addstateandlga.cs:11`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `code` | string | nvarchar(max)* |  | 12 |
| `description` | string | nvarchar(max)* |  | 13 |
| `statecode` | string | nvarchar(max)* |  | 14 |
| `stateid` | int | int* | yes | 15 |

#### `sr_ParentRecord`
entity `C/Entities/sr_ParentRecord.cs:8`; snapshot line 1620; created in `20220920090825_studentrecordtables.cs:64`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Address` | string | nvarchar(max)* |  | 15 |
| `CreatedBy` | string | nvarchar(max)* |  | 22 |
| `CreatedDate` | DateTime | datetime2* | yes | 23 |
| `Email` | string | nvarchar(max)* |  | 18 |
| `OtherNames` | string | nvarchar(max)* |  | 14 |
| `PhoneNumber` | string | nvarchar(max)* |  | 17 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `Status` | string | nvarchar(max)* |  | 19 |
| `StatusDate` | string | nvarchar(max)* |  | 21 |
| `StatusReason` | string | nvarchar(max)* |  | 20 |
| `Surname` | string | nvarchar(max)* |  | 13 |
| `Workclass` | string | nvarchar(max)* |  | 16 |

#### `sr_PaymentRecord`
entity `C/Entities/sr_PaymentRecord.cs:8`; snapshot line 1655; created in `20220920090825_studentrecordtables.cs:88`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Amount` | decimal | money | yes | 16 |
| `CreatedBy` | string | nvarchar(max)* |  | 19 |
| `CreatedDate` | DateTime | datetime2* | yes | 20 |
| `DeletedBy` | string | nvarchar(max)* |  | 17 |
| `DeletedDate` | DateTime? | datetime2* |  | 18 |
| `Period` | string | nvarchar(max)* |  | 13 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `Term` | string | nvarchar(max)* |  | 14 |
| `Transdate` | DateTime? | datetime2* |  | 15 |

#### `sr_SchoolFeeTB`
entity `C/Entities/sr_SchoolFeeTB.cs:8`; snapshot line 1685; created in `20221007160323_addschoolfee.cs:40`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Amount` | decimal | decimal(18,2)* | yes | 19 |
| `Class` | string | nvarchar(max)* |  | 15 |
| `ClassCategory` | string | nvarchar(max)* |  | 14 |
| `CreatedBy` | string | nvarchar(max)* |  | 20 |
| `CreatedDate` | DateTime? | datetime2* |  | 21 |
| `ParentStatus` | string | nvarchar(max)* |  | 18 |
| `Period` | string | nvarchar(max)* |  | 12 |
| `School` | string | nvarchar(max)* |  | 16 |
| `Type` | string | nvarchar(max)* |  | 17 |
| `term` | string | nvarchar(max)* |  | 13 |

#### `sr_SchoolRecord`
entity `C/Entities/sr_SchoolRecord.cs:8`; snapshot line 1716; created in `20220920090825_studentrecordtables.cs:108`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `CreatedBy` | string | nvarchar(max)* |  | 21 |
| `CreatedDate` | DateTime | datetime2* | yes | 22 |
| `SchoolAddress` | string | nvarchar(max)* |  | 14 |
| `SchoolCity` | string | nvarchar(max)* |  | 17 |
| `SchoolCode` | string | nvarchar(max)* |  | 12 |
| `SchoolCount` | int | int* | yes | 15 |
| `SchoolLGA` | string | nvarchar(max)* |  | 18 |
| `SchoolState` | string | nvarchar(max)* |  | 19 |
| `SchoolType` | string | nvarchar(max)* |  | 20 |
| `Schoolname` | string | nvarchar(max)* |  | 13 |

#### `sr_SchoolRecordControl`
entity `C/Entities/sr_SchoolRecordControl.cs:8`; snapshot line 1747; created in `20221008113345_addschoolControl.cs:16`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Name` | string | nvarchar(max)* |  | 15 |
| `Period` | string | nvarchar(max)* |  | 12 |
| `SchoolCount` | int | int* | yes | 16 |
| `term` | string | nvarchar(max)* |  | 13 |

#### `sr_state`
entity `C/Entities/sr_state.cs:8`; snapshot line 1900; created in `20220926120429_addstateandlga.cs:27`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `code` | string | nvarchar(max)* |  | 12 |
| `description` | string | nvarchar(max)* |  | 13 |

#### `sr_StudentRecord`
entity `C/Entities/sr_StudentRecord.cs:8`; snapshot line 1766; **no migration creates it**.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Age` | int | int* | yes | 21 |
| `ClaimAmount` | decimal? | money |  | 33 |
| `ClaimDate` | DateTime? | datetime2* |  | 34 |
| `Class` | string | nvarchar(max)* |  | 27 |
| `ClassCategory` | string | nvarchar(max)* |  | 22 |
| `ClassId` | int? | int* |  | 17 |
| `CommencementDate` | DateTime? | datetime2* |  | 26 |
| `Email` | string | nvarchar(max)* |  | 29 |
| `ExitDate` | DateTime? | datetime2* |  | 31 |
| `ExitReason` | string | nvarchar(max)* |  | 32 |
| `FirstName` | string | nvarchar(max)* |  | 14 |
| `Guardianid` | int? | int* |  | 16 |
| `MiddleName` | string | nvarchar(max)* |  | 19 |
| `ParentalStatus` | string | nvarchar(max)* |  | 23 |
| `Parentid` | int? | int* |  | 15 |
| `Period` | string | nvarchar(max)* |  | 25 |
| `PhoneNumber` | string | nvarchar(max)* |  | 28 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `SchoolCode` | string | nvarchar(max)* |  | 24 |
| `SchoolId` | int? | int* |  | 18 |
| `Sex` | string | nvarchar(max)* |  | 20 |
| `Status` | string | nvarchar(max)* |  | 30 |
| `Surname` | string | nvarchar(max)* |  | 13 |

#### `sr_StudentRecordHist`
entity `C/Entities/sr_StudentRecordHist.cs:8`; snapshot line 1824; created in `20221011094258_addStudentHist.cs:62`.  
Key: id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `id` | int | int* | yes | 11 |
| `Age` | int | int* | yes | 21 |
| `ClaimAmount` | decimal | decimal(18,2)* | yes | 33 |
| `ClaimDate` | DateTime | datetime2* | yes | 34 |
| `Class` | string | nvarchar(max)* |  | 27 |
| `ClassCategory` | string | nvarchar(max)* |  | 22 |
| `ClassId` | int | int* | yes | 17 |
| `CommencementDate` | DateTime | datetime2* | yes | 26 |
| `Email` | string | nvarchar(max)* |  | 29 |
| `ExitDate` | DateTime | datetime2* | yes | 31 |
| `ExitReason` | string | nvarchar(max)* |  | 32 |
| `FirstName` | string | nvarchar(max)* |  | 14 |
| `Guardianid` | int | int* | yes | 16 |
| `MiddleName` | string | nvarchar(max)* |  | 19 |
| `ParentalStatus` | string | nvarchar(max)* |  | 23 |
| `Parentid` | int | int* | yes | 15 |
| `Period` | string | nvarchar(max)* |  | 25 |
| `PhoneNumber` | string | nvarchar(max)* |  | 28 |
| `Reg_Number` | string | nvarchar(max)* |  | 12 |
| `SchoolCode` | string | nvarchar(max)* |  | 24 |
| `SchoolId` | int | int* | yes | 18 |
| `Sex` | string | nvarchar(max)* |  | 20 |
| `Status` | string | nvarchar(max)* |  | 30 |
| `Surname` | string | nvarchar(max)* |  | 13 |

### Area: system-admin.md

#### `AspNetRoleClaims`
ASP.NET Identity type `IdentityRoleClaim<int>`; snapshot line 22; created in `20200225202058_DatabasesRecreations.cs:477`.  
Key: Id. Indexes: (RoleId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes |  |
| `ClaimType` | string | nvarchar(max)* |  |  |
| `ClaimValue` | string | nvarchar(max)* |  |  |
| `RoleId` | int | int* | yes |  |

#### `AspNetRoles`
entity `C/Entities/Role.cs:8`; snapshot line 666; created in `20200225202058_DatabasesRecreations.cs:26`.  
Key: Id. Indexes: unique (NormalizedName).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | shadow |
| `ConcurrencyStamp` | string | nvarchar(max)* |  | shadow |
| `CreatedOn` | DateTime | datetime2* | yes | 14 |
| `Description` | string | nvarchar(max)* |  | 10 |
| `IsActive` | bool | bit* | yes | 12 |
| `Name` | string | nvarchar(256)* |  | shadow |
| `NormalizedName` | string | nvarchar(256)* |  | shadow |
| `UpdatedOn` | DateTime | datetime2* | yes | 16 |

#### `AspNetUserClaims`
ASP.NET Identity type `IdentityUserClaim<int>`; snapshot line 41; created in `20200225202058_DatabasesRecreations.cs:498`.  
Key: Id. Indexes: (UserId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes |  |
| `ClaimType` | string | nvarchar(max)* |  |  |
| `ClaimValue` | string | nvarchar(max)* |  |  |
| `UserId` | int | int* | yes |  |

#### `AspNetUserLogins`
ASP.NET Identity type `IdentityUserLogin<int>`; snapshot line 60; created in `20200225202058_DatabasesRecreations.cs:519`.  
Key: LoginProvider, ProviderKey. Indexes: (UserId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `LoginProvider` | string | nvarchar(450)* |  |  |
| `ProviderKey` | string | nvarchar(450)* |  |  |
| `ProviderDisplayName` | string | nvarchar(max)* |  |  |
| `UserId` | int | int* | yes |  |

#### `AspNetUserRoles`
ASP.NET Identity type `IdentityUserRole<int>`; snapshot line 77; created in `20200225202058_DatabasesRecreations.cs:539`.  
Key: UserId, RoleId.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `UserId` | int | int* | yes |  |
| `RoleId` | int | int* | yes |  |
| `Discriminator` | string | nvarchar(max)* | yes |  |

#### `AspNetUserRoles` (extra columns of the `UserRole` class, stored in `AspNetUserRoles`)
entity `C/Entities/UserRole.cs:9`; snapshot line 1915; created in `20200225202058_DatabasesRecreations.cs:539`.  
Key: none stated. Indexes: (RoleId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `CreatedOn` | DateTime | datetime2* | yes | 19 |
| `IsActive` | bool | bit* | yes | 17 |
| `UpdatedOn` | DateTime | datetime2* | yes | 21 |

#### `AspNetUsers`
entity `C/Entities/User.cs:7`; snapshot line 724; created in `20200225202058_DatabasesRecreations.cs:45`.  
Key: Id. Indexes: (NormalizedEmail); unique (NormalizedUserName).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | shadow |
| `AccessFailedCount` | int | int* | yes | shadow |
| `ConcurrencyStamp` | string | nvarchar(max)* |  | shadow |
| `CreatedOn` | DateTime | datetime2* | yes | 17 |
| `Email` | string | nvarchar(256)* |  | shadow |
| `EmailConfirmed` | bool | bit* | yes | shadow |
| `FirstName` | string | nvarchar(max)* |  | 9 |
| `IsActive` | bool | bit* | yes | 15 |
| `LastName` | string | nvarchar(max)* |  | 11 |
| `LockoutEnabled` | bool | bit* | yes | shadow |
| `LockoutEnd` | DateTimeOffset? | datetimeoffset* |  | shadow |
| `NormalizedEmail` | string | nvarchar(256)* |  | shadow |
| `NormalizedUserName` | string | nvarchar(256)* |  | shadow |
| `PasswordHash` | string | nvarchar(max)* |  | shadow |
| `PhoneNumber` | string | nvarchar(max)* |  | shadow |
| `PhoneNumberConfirmed` | bool | bit* | yes | shadow |
| `ResetPasswordCode` | string | nvarchar(max)* |  | 13 |
| `SecurityStamp` | string | nvarchar(max)* |  | shadow |
| `TwoFactorEnabled` | bool | bit* | yes | shadow |
| `UpdatedOn` | DateTime | datetime2* | yes | 19 |
| `UserName` | string | nvarchar(256)* |  | shadow |

#### `AspNetUserTokens`
ASP.NET Identity type `IdentityUserToken<int>`; snapshot line 93; created in `20200225202058_DatabasesRecreations.cs:567`.  
Key: UserId, LoginProvider, Name.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `UserId` | int | int* | yes |  |
| `LoginProvider` | string | nvarchar(450)* |  |  |
| `Name` | string | nvarchar(450)* |  |  |
| `Value` | string | nvarchar(max)* |  |  |

#### `MenuGroups`
entity `C/Entities/MenuGroup.cs:7`; snapshot line 223; created in `20200225202058_DatabasesRecreations.cs:135`.  
Key: Id.

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 9 |
| `CreatedOn` | DateTime | datetime2* | yes | 15 |
| `Description` | string | nvarchar(max)* |  | 13 |
| `Name` | string | nvarchar(max)* |  | 11 |
| `UpdatedOn` | DateTime | datetime2* | yes | 17 |

#### `Menus`
entity `C/Entities/Menu.cs:8`; snapshot line 188; created in `20200225202058_DatabasesRecreations.cs:587`.  
Key: Id. Indexes: unique (Code); (MenuGroupId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 11 |
| `Action` | string | nvarchar(max)* |  | 19 |
| `Code` | string | nvarchar(450)* |  | 15 |
| `Controller` | string | nvarchar(max)* |  | 17 |
| `CreatedOn` | DateTime | datetime2* | yes | 28 |
| `Description` | string | nvarchar(max)* |  | 21 |
| `IsActive` | bool | bit* | yes | 26 |
| `MenuGroupId` | int? | int* |  | 24 |
| `Name` | string | nvarchar(max)* |  | 13 |
| `UpdatedOn` | DateTime | datetime2* | yes | 30 |

#### `RoleMenus`
entity `C/Entities/RoleMenu.cs:8`; snapshot line 699; created in `20200225202058_DatabasesRecreations.cs:692`.  
Key: Id. Indexes: (MenuId); (RoleId).

| Column | C# type | SQL type | Req | Line |
|---|---|---|---|---|
| `Id` | int | int* | yes | 10 |
| `CreatedOn` | DateTime | datetime2* | yes | 21 |
| `IsActive` | bool | bit* | yes | 19 |
| `MenuId` | int | int* | yes | 13 |
| `RoleId` | int | int* | yes | 17 |
| `UpdatedOn` | DateTime | datetime2* | yes | 23 |

`shadow` marks a column EF invented from a relationship (no property in the class): `Beneficiaries.RelationshipId1`, `person.Rank1Id`, `person.MaritalStatusId`, `person.Commandid`, `relationships.Relationship1Id` and the Identity columns of `AspNetUsers` and `AspNetRoles` that come from the base class (those are real Identity columns, not inventions).
## 3. Where the entities, the snapshot and the migrations disagree

Check each of these against the real database when the script arrives.

| Table or column | What disagrees | Evidence |
|---|---|---|
| `Npf_ClaimRegisters`: `AmountDue`, `TotalContribution`, `amountPaid`, `amountReceived`, `interest`, `loan` | Context and snapshot say `money`; the migrations leave `decimal(18,2)` | `W/Data/ApplicationDbContext.cs:381-389`; `W/Migrations/20200307161618_update-allclaim.cs:17,35,41,47,53,65` |
| `Npf_ClaimRegisters.acctno` | Snapshot: text. Migration: `int` (a NUBAN account number with a leading zero would lose it) | `W/Migrations/20200727111859_Navtablecreation9.cs:49` |
| `Npf_ClaimRegisters.bank` | Snapshot: `int`. Migration: text | `W/Migrations/20200727111859_Navtablecreation9.cs:55` |
| `npf_NavipContribution.acctno` | Snapshot: text. Migration: `int` | `W/Migrations/20200727111859_Navtablecreation9.cs:9` |
| `npf_loanstatus` | The migration creates `personid` and `batchno`; the entity and snapshot have only `Id`, `code`, `description` | `W/Migrations/20201216202914_loanstatustable.cs:48,50`; `C/Entities/npf_loanstatus.cs:7-12` |
| `sr_StudentRecord` | No migration creates it (the `CreateTable` is commented out); later migrations only add columns. `Reg_Number`, the names, `Sex`, `Class`, `Email`, `PhoneNumber`, `Status`, `ExitReason`, `SchoolCode` and `id` come from nowhere in the migrations | `W/Migrations/20220920090825_studentrecordtables.cs:128-151` |
| `pf_InvestRegisters.StockId`, `TransactionType` | In the entity, in neither the snapshot nor any migration | `C/Entities/Pf_InvestRegister.cs:35-36` |
| `npf_Stocks` | Has a `DbSet` and a repository but no migration and no snapshot entry | `W/Data/ApplicationDbContext.cs:63`; `C/Entities/npf_Stock.cs:16-24` |

## 4. Views, unused classes and leftover tables

- **View `V_TRIALBALANCE`:** mapped as a query (`W/Data/ApplicationDbContext.cs`, `ToView`); its columns are `C/Models/V_TRIALBALANCE.cs`. Its SQL is not in the repository.
- **Entity classes with no table in the model:** `Title`, `COA_FUNDCODE`, `COA_Type`, `COA_MainAccount`, `Organization`, `sr_ClaimTable` (all in `C/Entities`).
- **Tables the migrations create that the current model no longer holds:** `balsheets`, `Genre`, `surplus` (`W/Migrations/20200320213413_changesinInvestementTable.cs:43-81`). They may still exist on the server.
- **Tables read only by procedures** cannot be listed until the database script arrives. Table names that appear only in C# query text are listed in the module files.
