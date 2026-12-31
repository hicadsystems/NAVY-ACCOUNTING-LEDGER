-- The old ledger's database (NavyAccount, SQL Server): its 61 tables, 74 procedures and 2 views, as they stood in the
-- backup of 31/12/2026. Definitions only: no row was taken. Service numbers and a name in old test lines are masked.
-- For reading. Nothing here is run by this system.

CREATE TABLE [__EFMigrationsHistory] (
  [MigrationId] nvarchar(150) NOT NULL,
  [ProductVersion] nvarchar(32) NOT NULL,
  PRIMARY KEY ([MigrationId])
);

CREATE TABLE [ac_accounttypes] (
  [Id] int IDENTITY NOT NULL,
  [ac_type] nvarchar(max) NULL,
  [ac_typedesc] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [AspNetRoleClaims] (
  [Id] int IDENTITY NOT NULL,
  [RoleId] int NOT NULL,
  [ClaimType] nvarchar(max) NULL,
  [ClaimValue] nvarchar(max) NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id])
);

CREATE TABLE [AspNetRoles] (
  [Id] int IDENTITY NOT NULL,
  [Name] nvarchar(256) NULL,
  [NormalizedName] nvarchar(256) NULL,
  [ConcurrencyStamp] nvarchar(max) NULL,
  [Description] nvarchar(max) NULL,
  [IsActive] bit NOT NULL,
  [CreatedOn] datetime2 NOT NULL,
  [UpdatedOn] datetime2 NOT NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [AspNetUserClaims] (
  [Id] int IDENTITY NOT NULL,
  [UserId] int NOT NULL,
  [ClaimType] nvarchar(max) NULL,
  [ClaimValue] nvarchar(max) NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id])
);

CREATE TABLE [AspNetUserLogins] (
  [LoginProvider] nvarchar(450) NOT NULL,
  [ProviderKey] nvarchar(450) NOT NULL,
  [ProviderDisplayName] nvarchar(max) NULL,
  [UserId] int NOT NULL,
  PRIMARY KEY ([LoginProvider], [ProviderKey]),
  FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id])
);

CREATE TABLE [AspNetUserRoles] (
  [UserId] int NOT NULL,
  [RoleId] int NOT NULL,
  [Discriminator] nvarchar(max) NOT NULL,
  [IsActive] bit NULL,
  [CreatedOn] datetime2 NULL,
  [UpdatedOn] datetime2 NULL,
  PRIMARY KEY ([UserId], [RoleId]),
  FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]),
  FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id])
);

CREATE TABLE [AspNetUsers] (
  [Id] int IDENTITY NOT NULL,
  [UserName] nvarchar(256) NULL,
  [NormalizedUserName] nvarchar(256) NULL,
  [Email] nvarchar(256) NULL,
  [NormalizedEmail] nvarchar(256) NULL,
  [EmailConfirmed] bit NOT NULL,
  [PasswordHash] nvarchar(max) NULL,
  [SecurityStamp] nvarchar(max) NULL,
  [ConcurrencyStamp] nvarchar(max) NULL,
  [PhoneNumber] nvarchar(max) NULL,
  [PhoneNumberConfirmed] bit NOT NULL,
  [TwoFactorEnabled] bit NOT NULL,
  [LockoutEnd] datetimeoffset NULL,
  [LockoutEnabled] bit NOT NULL,
  [AccessFailedCount] int NOT NULL,
  [FirstName] nvarchar(max) NULL,
  [LastName] nvarchar(max) NULL,
  [IsActive] bit NOT NULL,
  [CreatedOn] datetime2 NOT NULL,
  [UpdatedOn] datetime2 NOT NULL,
  [ResetPasswordCode] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [AspNetUserTokens] (
  [UserId] int NOT NULL,
  [LoginProvider] nvarchar(450) NOT NULL,
  [Name] nvarchar(450) NOT NULL,
  [Value] nvarchar(max) NULL,
  PRIMARY KEY ([UserId], [LoginProvider], [Name]),
  FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id])
);

CREATE TABLE [Beneficiaries] (
  [Id] int IDENTITY NOT NULL,
  [PersonID] int NOT NULL,
  [FirstName] nvarchar(max) NULL,
  [LastName] nvarchar(max) NULL,
  [RelationshipId] nvarchar(max) NULL,
  [dateofbirth] datetime2 NULL,
  [FullAddress] nvarchar(max) NULL,
  [MobileNumber] nvarchar(max) NULL,
  [HomeNumber] nvarchar(max) NULL,
  [EmailAddress] nvarchar(max) NULL,
  [PlaceOfWork] nvarchar(max) NULL,
  [NextofkinType] nvarchar(max) NULL,
  [IsActive] bit NULL,
  [CreatedDate] datetime2 NULL,
  [CreatedBy] nvarchar(max) NULL,
  [ModifiedDate] datetime2 NULL,
  [ModifiedBy] nvarchar(max) NULL,
  [RelationshipId1] int NULL,
  [Proportion] nvarchar(max) NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([RelationshipId1]) REFERENCES [relationships] ([Id])
);

CREATE TABLE [company] (
  [Id] int IDENTITY NOT NULL,
  [code] nvarchar(6) NOT NULL,
  [description] nvarchar(max) NULL,
  PRIMARY KEY ([code])
);

CREATE TABLE [Country] (
  [Id] int IDENTITY NOT NULL,
  [Code] nvarchar(5) NOT NULL,
  [Name] nvarchar(max) NULL,
  PRIMARY KEY ([Code])
);

CREATE TABLE [loadperson] (
  [sn] nvarchar(50) NULL,
  [name1] nvarchar(50) NULL,
  [name2] nvarchar(50) NULL,
  [name3] nvarchar(50) NULL,
  [title] nvarchar(50) NULL,
  [birth] nvarchar(50) NULL,
  [bank] nvarchar(50) NULL,
  [bankno] nvarchar(50) NULL,
  [homeadd] nvarchar(max) NULL,
  [email] nvarchar(50) NULL
);

CREATE TABLE [loanPerRank] (
  [Id] int IDENTITY NOT NULL,
  [loantype] nvarchar(10) NOT NULL,
  [amount01] money NOT NULL,
  [amount02] money NOT NULL,
  [amount03] money NOT NULL,
  [amount04] money NOT NULL,
  [amount05] money NOT NULL,
  [amount06] money NOT NULL,
  [amount07] money NOT NULL,
  [amount08] money NOT NULL,
  [amount09] money NOT NULL,
  [amount10] money NOT NULL,
  [amount11] money NOT NULL,
  [amount12] money NOT NULL,
  [amount13] money NOT NULL,
  [amount14] money NOT NULL,
  [amount15] money NOT NULL,
  [amount16] money NOT NULL,
  [amount17] money NOT NULL,
  [amount18] money NOT NULL,
  [amount19] money NOT NULL,
  [amount20] money NOT NULL,
  [amount21] money NOT NULL,
  [amount22] money NOT NULL,
  [Createdby] nvarchar(max) NULL,
  [Datecreated] datetime2 NOT NULL,
  PRIMARY KEY ([loantype])
);

CREATE TABLE [loanStatus] (
  [Id] int IDENTITY NOT NULL,
  [Description] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [mainacts] (
  [Id] int IDENTITY NOT NULL,
  [maincode] nvarchar(15) NOT NULL,
  [description] nvarchar(max) NULL,
  [npf_balsheet_bl_code] nvarchar(max) NULL,
  [subtype] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [shortname] nvarchar(max) NULL,
  PRIMARY KEY ([maincode])
);

CREATE TABLE [MenuGroups] (
  [Id] int IDENTITY NOT NULL,
  [Name] nvarchar(max) NULL,
  [Description] nvarchar(max) NULL,
  [CreatedOn] datetime2 NOT NULL,
  [UpdatedOn] datetime2 NOT NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [Menus] (
  [Id] int IDENTITY NOT NULL,
  [Name] nvarchar(max) NULL,
  [Code] nvarchar(450) NULL,
  [Controller] nvarchar(max) NULL,
  [Action] nvarchar(max) NULL,
  [Description] nvarchar(max) NULL,
  [MenuGroupId] int NULL,
  [IsActive] bit NOT NULL,
  [CreatedOn] datetime2 NOT NULL,
  [UpdatedOn] datetime2 NOT NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([MenuGroupId]) REFERENCES [MenuGroups] ([Id])
);

CREATE TABLE [npf_Balsheets] (
  [Id] int IDENTITY NOT NULL,
  [bl_code] nvarchar(10) NOT NULL,
  [bl_desc] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([bl_code])
);

CREATE TABLE [npf_Charts] (
  [Id] int IDENTITY NOT NULL,
  [acctcode] nvarchar(15) NOT NULL,
  [description] nvarchar(max) NULL,
  [mainAccountCode] nvarchar(max) NULL,
  [subtype] nvarchar(max) NULL,
  [ispersonel] bit NOT NULL,
  [balSheetCode] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([acctcode])
);

CREATE TABLE [Npf_ClaimRegisters] (
  [Id] int IDENTITY NOT NULL,
  [svcno] nvarchar(12) NOT NULL,
  [FundTypeID] nvarchar(5) NOT NULL,
  [Beneficiary] nvarchar(70) NOT NULL,
  [appdate] datetime2 NULL,
  [status] nvarchar(12) NULL,
  [statusdate] datetime2 NULL,
  [TotalContribution] money NOT NULL,
  [interest] money NOT NULL,
  [loan] money NOT NULL,
  [Remark] nvarchar(100) NULL,
  [AmountDue] money NOT NULL,
  [chequeno] nvarchar(20) NULL,
  [amountPaid] money NOT NULL,
  [amountReceived] money NOT NULL,
  [PersonID] int NOT NULL,
  [BatchNo] nvarchar(max) NULL,
  [acctno] nvarchar(50) NULL DEFAULT ((0)),
  [bank] int NULL,
  [title] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([svcno], [FundTypeID], [Beneficiary])
);

CREATE TABLE [npf_contrdisc] (
  [Id] int IDENTITY NOT NULL,
  [fundcode] nvarchar(2) NOT NULL,
  [contract] nvarchar(15) NOT NULL,
  [amountpay] money NOT NULL,
  [prvamt] money NOT NULL,
  [extamt] money NOT NULL,
  [amtvar] money NOT NULL,
  [amtdiscr] money NOT NULL,
  [period] nvarchar(max) NULL,
  [intract] nvarchar(max) NULL,
  [trusteeact] nvarchar(max) NULL,
  [incomeact] nvarchar(max) NULL,
  [liabilityact] nvarchar(max) NULL,
  [groupcode] nvarchar(max) NULL,
  [datecreated] datetime2 NOT NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([fundcode], [contract])
);

CREATE TABLE [npf_Contributions] (
  [Id] int IDENTITY NOT NULL,
  [fundtype] nvarchar(10) NOT NULL,
  [reviewDate] date NULL,
  [reviewDate2] date NULL,
  [amount01] money NOT NULL,
  [amount02] money NOT NULL,
  [amount03] money NOT NULL,
  [amount04] money NOT NULL,
  [amount05] money NOT NULL,
  [amount06] money NOT NULL,
  [amount07] money NOT NULL,
  [amount08] money NOT NULL,
  [amount09] money NOT NULL,
  [amount10] money NOT NULL,
  [amount11] money NOT NULL,
  [amount12] money NOT NULL,
  [amount13] money NOT NULL,
  [amount14] money NOT NULL,
  [amount15] money NOT NULL,
  [amount16] money NOT NULL,
  [amount17] money NOT NULL,
  [amount18] money NOT NULL,
  [amount19] money NOT NULL,
  [amount20] money NOT NULL,
  [amount21] money NOT NULL,
  [amount22] money NOT NULL,
  [Createdby] nvarchar(max) NULL,
  [Datecreated] datetime2 NOT NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [npf_Histories] (
  [Id] int IDENTITY NOT NULL,
  [fundcode] nvarchar(2) NOT NULL,
  [batchNo] nvarchar(50) NOT NULL,
  [docno] nvarchar(20) NOT NULL,
  [acctcode] nvarchar(15) NOT NULL,
  [docdate] datetime NULL,
  [period] nvarchar(max) NULL,
  [doctype] nvarchar(max) NULL,
  [dbamt] money NOT NULL,
  [cramt] money NOT NULL,
  [netamt] money NULL,
  [remarks] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [refno] nvarchar(max) NULL,
  PRIMARY KEY ([Id], [fundcode], [batchNo], [docno], [acctcode])
);

CREATE TABLE [npf_Ledgers] (
  [Id] int IDENTITY NOT NULL,
  [fundcode] nvarchar(2) NOT NULL,
  [acctcode] nvarchar(15) NOT NULL,
  [opbalance] money NOT NULL,
  [adbbalance] money NOT NULL,
  [crbalance] money NOT NULL,
  [balpl] money NOT NULL,
  [createdby] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  PRIMARY KEY ([Id], [fundcode], [acctcode])
);

CREATE TABLE [npf_loanstatus] (
  [Id] int IDENTITY NOT NULL,
  [code] nvarchar(max) NULL,
  [personid] int NOT NULL,
  [description] nvarchar(max) NULL,
  [batchno] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [npf_loantypereview] (
  [Id] int IDENTITY NOT NULL,
  [LoanType] nvarchar(max) NULL,
  [ReviewDate] date NOT NULL,
  [Interestrate] int NOT NULL,
  [EndRiviewDate] date NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [npf_navip] (
  [Id] int IDENTITY NOT NULL,
  [Batch] nvarchar(30) NULL,
  [svcno] nvarchar(30) NULL,
  [rank] int NULL,
  [reviewdate1] date NULL,
  [reviewdate2] date NULL,
  [surval] money NULL,
  [smonth] int NULL,
  [calcdate1] date NULL,
  [caldate2] date NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [acctno] int NOT NULL DEFAULT ((0)),
  [bank] int NOT NULL DEFAULT ((0)),
  [beneficiary] nvarchar(max) NULL,
  [title] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([Id])
);

CREATE TABLE [npf_NavipContribution] (
  [Id] int IDENTITY NOT NULL,
  [svcno] nvarchar(30) NULL,
  [PersonID] int NOT NULL DEFAULT ((0)),
  [Batch] nvarchar(30) NULL,
  [prmdate01] date NULL,
  [prmdate02] date NULL,
  [prmdate03] date NULL,
  [prmdate04] date NULL,
  [prmdate05] date NULL,
  [prmdate06] date NULL,
  [prmdate07] date NULL,
  [prmdate08] date NULL,
  [prmdate09] date NULL,
  [prmdate10] date NULL,
  [prmdate11] date NULL,
  [prmdate12] date NULL,
  [prmdate13] date NULL,
  [prmdate14] date NULL,
  [prmdate15] date NULL,
  [prmdate16] date NULL,
  [prmdate17] date NULL,
  [prmdate18] datetime2 NULL,
  [prmdate19] datetime2 NULL,
  [prmdate20] datetime2 NULL,
  [prmdate21] datetime2 NULL,
  [prmdate22] datetime2 NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [acctno] nvarchar(50) NOT NULL DEFAULT ((0)),
  [bank] int NOT NULL DEFAULT ((0)),
  [remark] nvarchar(max) NULL,
  [beneficiary] nvarchar(100) NULL,
  [title] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([PersonID])
);

CREATE TABLE [npf_Stocks] (
  [Id] int IDENTITY NOT NULL,
  [stockname] nvarchar(max) NULL,
  [description] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [npffundType] (
  [Id] int IDENTITY NOT NULL,
  [Code] nvarchar(2) NOT NULL,
  [trusteeacct] nvarchar(15) NULL,
  [Description] nvarchar(max) NULL,
  [createdby] nvarchar(20) NULL,
  [datecreated] datetime2 NULL,
  [fundacct] nvarchar(15) NULL,
  [incomeacct] nvarchar(15) NULL,
  [interestacct] nvarchar(15) NULL,
  [jvno] int NOT NULL DEFAULT ((0)),
  [processingMonth] int NOT NULL DEFAULT ((0)),
  [processingYear] int NOT NULL DEFAULT ((0)),
  [profitacct] nvarchar(15) NULL,
  [receiptno] int NOT NULL DEFAULT ((0)),
  [startDate] datetime2 NULL,
  [paymentno] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([Code])
);

CREATE TABLE [person] (
  [PersonID] int IDENTITY NOT NULL,
  [SVC_NO] nvarchar(20) NOT NULL,
  [FirstName] nvarchar(max) NULL,
  [MiddleName] nvarchar(max) NULL,
  [LastName] nvarchar(max) NULL,
  [Initials] nvarchar(max) NULL,
  [Title] nvarchar(max) NULL,
  [Sex] nvarchar(max) NULL,
  [email] nvarchar(max) NULL,
  [homeaddress] nvarchar(max) NULL,
  [dateemployed] datetime2 NULL,
  [bank] int NULL,
  [accountno] nvarchar(max) NULL,
  [bankbranch] nvarchar(max) NULL,
  [Factory] nvarchar(max) NULL,
  [Payrollclass] int NULL,
  [BirthDate] datetime2 NULL,
  [ExitTypeid] int NULL,
  [dateleft] datetime2 NULL,
  [branchid] int NULL,
  [staffbranchid] int NULL,
  [Departmentid] int NULL,
  [MaidenName] nvarchar(max) NULL,
  [Command] nvarchar(50) NULL,
  [Nationality] nvarchar(max) NULL,
  [MaritalStatus] nvarchar(50) NULL,
  [PhotoPath] nvarchar(max) NULL,
  [FileName] nvarchar(max) NULL,
  [ModifiedDate] datetime2 NULL,
  [ModifiedBy] nvarchar(max) NULL,
  [LiveStatus] bit NULL,
  [IdentificationId] int NULL,
  [countryid] int NULL,
  [LocalGovernmentareaId] int NULL,
  [geozoneid] int NULL,
  [FingerPrint] varbinary(max) NULL,
  [IdentityType] nvarchar(max) NULL,
  [IdentifyNumber] nvarchar(max) NULL,
  [IdentityExpiryDate] datetime2 NULL,
  [ReligionId] int NULL,
  [GSMNumber] nvarchar(max) NULL,
  [tribeId] int NULL,
  [Birthplace] nvarchar(max) NULL,
  [religiondenominationid] int NULL,
  [BloodGroupid] int NULL,
  [entrymodeid] int NULL,
  [commissiontypeid] int NULL,
  [commissionid] int NULL,
  [commissiondate] datetime2 NULL,
  [senioritydate] datetime2 NULL,
  [ExitReason] nvarchar(max) NULL,
  [IsActive] bit NULL,
  [StateId] int NULL,
  [SpecialisationAreaId] int NULL,
  [hubbies] nvarchar(max) NULL,
  [NOKFileName] nvarchar(max) NULL,
  [SortId] int NULL,
  [rank] int NOT NULL,
  [CreatedDate] datetime2 NULL,
  [CreatedBy] nvarchar(max) NULL,
  [Rank1Id] int NULL,
  PRIMARY KEY ([PersonID]),
  FOREIGN KEY ([Rank1Id]) REFERENCES [ranks] ([Id])
);

CREATE TABLE [pf_FundRates] (
  [Id] int IDENTITY NOT NULL,
  [FundCode] nvarchar(2) NOT NULL,
  [Period] nvarchar(6) NULL,
  [Interest] int NULL,
  [Rate] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([FundCode])
);

CREATE TABLE [pf_Funds] (
  [Id] int IDENTITY NOT NULL,
  [Code] nvarchar(2) NOT NULL,
  [Description] nvarchar(max) NULL,
  [startDate] datetime2 NULL,
  [processingYear] int NOT NULL,
  [processingMonth] int NOT NULL,
  [interestacct] nvarchar(max) NULL,
  [incomeacct] nvarchar(max) NULL,
  [fundacct] nvarchar(max) NULL,
  [trusteeacct] nvarchar(max) NULL,
  [createdby] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [profitacct] nvarchar(max) NULL,
  [jvno] int NOT NULL DEFAULT ((0)),
  [receiptno] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([Code])
);

CREATE TABLE [pf_InvestRegisters] (
  [Id] int IDENTITY NOT NULL,
  [IssuanceBankId] int NULL,
  [receivingBankId] int NULL,
  [Voucher] nvarchar(max) NULL,
  [Description] nvarchar(max) NULL,
  [Amount] money NULL,
  [Date] datetime2 NULL,
  [DueDate] datetime2 NULL,
  [Maturingdate] datetime2 NULL,
  [Tenure] nvarchar(max) NULL,
  [InvestmentType] nvarchar(max) NULL,
  [closecode] nvarchar(max) NULL,
  [interest] nvarchar(max) NULL,
  [chequeno] nvarchar(max) NULL,
  [maturedamt] money NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [company] nvarchar(max) NULL,
  [unit] nvarchar(max) NULL,
  [StockId] int NULL,
  [TransactionType] nvarchar(50) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [pf_loandisc] (
  [Id] int IDENTITY NOT NULL,
  [fundcode] nvarchar(2) NOT NULL,
  [loanact] nvarchar(15) NOT NULL,
  [batchno] nvarchar(100) NOT NULL,
  [loantype] nvarchar(10) NULL,
  [principal] money NOT NULL,
  [interest] money NOT NULL,
  [loanpay] money NOT NULL,
  [prvloan] money NOT NULL,
  [extpay] money NOT NULL,
  [loanvar] money NOT NULL,
  [loandiscr] money NOT NULL,
  [intract] nvarchar(max) NULL,
  [trusteeact] nvarchar(max) NULL,
  [incomeact] nvarchar(max) NULL,
  [liabilityact] nvarchar(max) NULL,
  [groupcode] nvarchar(max) NULL,
  [datecreated] datetime2 NOT NULL,
  [createdby] nvarchar(max) NULL,
  [loanappno] nvarchar(max) NULL,
  [period] nvarchar(max) NULL,
  PRIMARY KEY ([fundcode], [loanact], [batchno])
);

CREATE TABLE [pf_LoanRegisters] (
  [Id] int IDENTITY NOT NULL,
  [PersonID] int NOT NULL,
  [batchNo] nvarchar(50) NOT NULL,
  [LoanTypeID] int NOT NULL,
  [FundTypeID] int NULL,
  [ApproveDate] datetime2 NOT NULL,
  [Amount] money NULL,
  [Tenure] nvarchar(max) NULL,
  [ChequeNo] nvarchar(max) NULL,
  [BankID] nvarchar(max) NULL,
  [EffectiveDate] datetime2 NOT NULL,
  [Status] nvarchar(max) NULL,
  [ExpDate] datetime2 NULL,
  [VoucherNo] nvarchar(max) NULL,
  [remarks] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  [StatusAndStatusDate] nvarchar(max) NULL,
  [LoanAppNo] nvarchar(max) NULL,
  [loanAccount] nvarchar(max) NULL,
  [loancount] int NULL DEFAULT ((0)),
  [loanstatus] nvarchar(50) NULL,
  [Rank] int NULL,
  PRIMARY KEY ([PersonID], [batchNo])
);

CREATE TABLE [Pf_loanType] (
  [Id] int IDENTITY NOT NULL,
  [Code] nvarchar(15) NOT NULL,
  [Description] nvarchar(max) NULL,
  [Tenure] nvarchar(max) NULL,
  [Interest] nvarchar(max) NULL,
  [FundTypeID] int NULL,
  [liabilityacct] nvarchar(15) NULL,
  [interestacct] nvarchar(15) NULL,
  [incomeacct] nvarchar(15) NULL,
  [loanacct] nvarchar(15) NULL,
  [trusteeacct] nvarchar(15) NULL,
  [datecreated] datetime2 NULL,
  [createdby] nvarchar(max) NULL,
  PRIMARY KEY ([Code])
);

CREATE TABLE [py_Banks] (
  [Id] int IDENTITY NOT NULL,
  [bankcode] nvarchar(15) NULL,
  [branchcode] nvarchar(max) NULL,
  [bankname] nvarchar(max) NULL,
  [branchname] nvarchar(max) NULL,
  [address] nvarchar(max) NULL,
  [CompanyAcctNo] nvarchar(max) NULL,
  [ContactMgrAccountant] nvarchar(max) NULL,
  [remarks] nvarchar(max) NULL,
  [telephone] nvarchar(max) NULL,
  [email] nvarchar(max) NULL,
  [contact] nvarchar(max) NULL,
  [createdby] nvarchar(max) NULL,
  [datecreated] datetime2 NULL,
  [cbn_code] nvarchar(max) NULL,
  [cbn_branch] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [ranks] (
  [Id] int IDENTITY NOT NULL,
  [Description] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [relationships] (
  [Id] int IDENTITY NOT NULL,
  [Description] nvarchar(max) NULL,
  [Relationship1Id] int NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([Relationship1Id]) REFERENCES [relationships] ([Id])
);

CREATE TABLE [RoleMenus] (
  [Id] int IDENTITY NOT NULL,
  [MenuId] int NOT NULL,
  [RoleId] int NOT NULL,
  [IsActive] bit NOT NULL,
  [CreatedOn] datetime2 NOT NULL,
  [UpdatedOn] datetime2 NOT NULL,
  PRIMARY KEY ([Id]),
  FOREIGN KEY ([MenuId]) REFERENCES [Menus] ([Id]),
  FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id])
);

CREATE TABLE [sr_ClaimRecord] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(50) NOT NULL,
  [Period] nvarchar(20) NOT NULL,
  [Term] nvarchar(2) NOT NULL,
  [VoucherNumber] nvarchar(max) NULL,
  [Transdate] datetime2 NULL,
  [Amount] money NULL,
  [DeletedBy] nvarchar(max) NULL,
  [DeletedDate] datetime2 NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NULL,
  [AmountToDate] decimal(18,2) NULL DEFAULT ((0.0)),
  [ClassId] int NULL,
  [SchoolId] int NULL,
  PRIMARY KEY ([Reg_Number], [Period], [Term])
);

CREATE TABLE [sr_claimUpdateTB] (
  [surName] nvarchar(100) NULL,
  [FirstName] nvarchar(100) NULL,
  [MiddleName] nvarchar(100) NULL,
  [Amount] money NULL,
  [SchoolType] nvarchar(20) NULL,
  [School] int NULL
);

CREATE TABLE [sr_ClassRecord] (
  [id] int IDENTITY NOT NULL,
  [ClassName] nvarchar(max) NULL,
  [SchoolType] nvarchar(max) NULL,
  [Schoolfee] money NULL DEFAULT ((0.0)),
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_Defaulter] (
  [Id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(max) NULL,
  [Surname] nvarchar(max) NULL,
  [FirstName] nvarchar(max) NULL,
  [MiddleName] nvarchar(max) NULL,
  [Period] nvarchar(max) NULL,
  [Term] nvarchar(max) NULL,
  [Amount] decimal(18,2) NOT NULL,
  [Remarks] nvarchar(max) NULL,
  [CreatedBy] nvarchar(max) NULL,
  [DateCreated] datetime2 NOT NULL,
  [SchoolName] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [sr_GuardianRecord] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(max) NULL,
  [Surname] nvarchar(max) NULL,
  [OtherNames] nvarchar(max) NULL,
  [Address] nvarchar(max) NULL,
  [Workclass] nvarchar(max) NULL,
  [PhoneNumber] nvarchar(max) NULL,
  [Email] nvarchar(max) NULL,
  [Status] nvarchar(max) NULL,
  [StatusReason] nvarchar(max) NULL,
  [StatusDate] nvarchar(max) NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NOT NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_lga] (
  [id] int IDENTITY NOT NULL,
  [code] nvarchar(max) NULL,
  [description] nvarchar(max) NULL,
  [statecode] nvarchar(max) NULL,
  [stateid] int NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_ParentRecord] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(max) NULL,
  [Surname] nvarchar(max) NULL,
  [OtherNames] nvarchar(max) NULL,
  [Address] nvarchar(max) NULL,
  [Workclass] nvarchar(max) NULL,
  [PhoneNumber] nvarchar(max) NULL,
  [Email] nvarchar(max) NULL,
  [Status] nvarchar(max) NULL,
  [StatusReason] nvarchar(max) NULL,
  [StatusDate] nvarchar(max) NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NOT NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_PaymentRecord] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(max) NULL,
  [Period] nvarchar(max) NULL,
  [Transdate] datetime2 NULL,
  [Amount] money NOT NULL,
  [DeletedBy] nvarchar(max) NULL,
  [DeletedDate] datetime2 NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NOT NULL,
  [Term] nvarchar(max) NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_SchoolFeeTB] (
  [id] int IDENTITY NOT NULL,
  [Period] nvarchar(20) NOT NULL,
  [term] nvarchar(2) NOT NULL,
  [School] nvarchar(50) NULL DEFAULT ((0)),
  [Class] nvarchar(50) NULL,
  [ClassCategory] nvarchar(max) NULL,
  [Amount] decimal(18,2) NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NULL,
  [ParentStatus] nvarchar(50) NULL,
  [Type] nvarchar(50) NULL,
  PRIMARY KEY ([id], [Period], [term])
);

CREATE TABLE [sr_SchoolRecord] (
  [id] int IDENTITY NOT NULL,
  [SchoolCode] nvarchar(max) NULL,
  [Schoolname] nvarchar(max) NULL,
  [SchoolAddress] nvarchar(max) NULL,
  [SchoolCity] nvarchar(max) NULL,
  [SchoolLGA] nvarchar(max) NULL,
  [SchoolState] nvarchar(max) NULL,
  [SchoolType] nvarchar(max) NULL,
  [CreatedBy] nvarchar(max) NULL,
  [CreatedDate] datetime2 NOT NULL,
  [SchoolCount] int NOT NULL DEFAULT ((0)),
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_SchoolRecordControl] (
  [id] int IDENTITY NOT NULL,
  [Period] nvarchar(max) NULL,
  [term] nvarchar(max) NULL,
  [Name] nvarchar(max) NULL,
  [SchoolCount] int NOT NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_state] (
  [id] int IDENTITY NOT NULL,
  [code] nvarchar(max) NULL,
  [description] nvarchar(max) NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [sr_StudentRecord] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(50) NOT NULL,
  [Surname] nvarchar(max) NULL,
  [FirstName] nvarchar(max) NULL,
  [MiddleName] nvarchar(max) NULL,
  [Sex] nvarchar(2) NULL,
  [SchoolCode] nvarchar(max) NULL,
  [CommencementDate] datetime2 NULL,
  [Class] nvarchar(max) NULL,
  [PhoneNumber] nvarchar(max) NULL,
  [Email] nvarchar(max) NULL,
  [Status] nvarchar(max) NULL,
  [ExitDate] datetime2 NULL,
  [ExitReason] nvarchar(max) NULL,
  [Age] int NULL DEFAULT ((0)),
  [ClassCategory] nvarchar(max) NULL,
  [ParentalStatus] nvarchar(max) NULL,
  [Guardianid] int NULL,
  [Parentid] int NULL,
  [ClassId] int NULL,
  [SchoolId] int NULL,
  [ClaimAmount] money NULL,
  [ClaimDate] datetime2 NULL,
  [Period] nvarchar(max) NULL,
  PRIMARY KEY ([Reg_Number])
);

CREATE TABLE [sr_StudentRecordHist] (
  [id] int IDENTITY NOT NULL,
  [Reg_Number] nvarchar(50) NOT NULL,
  [Period] nvarchar(20) NOT NULL,
  [Surname] nvarchar(max) NULL,
  [FirstName] nvarchar(max) NULL,
  [Parentid] int NOT NULL,
  [Guardianid] int NOT NULL,
  [ClassId] int NOT NULL,
  [SchoolId] int NOT NULL,
  [MiddleName] nvarchar(max) NULL,
  [Sex] nvarchar(max) NULL,
  [Age] int NULL,
  [ClassCategory] nvarchar(max) NULL,
  [ParentalStatus] nvarchar(max) NULL,
  [SchoolCode] nvarchar(max) NULL,
  [CommencementDate] datetime2 NOT NULL,
  [Class] nvarchar(max) NULL,
  [PhoneNumber] nvarchar(max) NULL,
  [Email] nvarchar(max) NULL,
  [Status] nvarchar(max) NULL,
  [ExitDate] datetime2 NOT NULL,
  [ExitReason] nvarchar(max) NULL,
  [ClaimAmount] decimal(18,2) NULL,
  [ClaimDate] datetime2 NULL,
  PRIMARY KEY ([Reg_Number], [Period])
);

CREATE TABLE [sub_Types] (
  [Id] int IDENTITY NOT NULL,
  [subtype] nvarchar(450) NULL,
  [subtypedesc] nvarchar(max) NULL,
  PRIMARY KEY ([Id])
);

CREATE TABLE [temp_claim] (
  [Reg_Number] nvarchar(50) NULL,
  [Surname] nvarchar(50) NULL,
  [FirstName] nvarchar(50) NULL,
  [MiddleName] nvarchar(50) NULL,
  [Sex] nvarchar(50) NULL,
  [Age] int NULL,
  [ParentName] nvarchar(50) NULL,
  [ClassName] nvarchar(50) NULL,
  [Schoolname] nvarchar(50) NULL,
  [SchoolType] nvarchar(50) NULL,
  [Period] nvarchar(20) NULL,
  [ClaimAmount] money NULL,
  [FeeAmount] money NULL
);

CREATE TABLE [temp_individualbal] (
  [batchno] nvarchar(50) NULL,
  [dbamt] money NULL,
  [cramt] money NULL,
  [refno] nvarchar(30) NULL,
  [totalloan] money NULL,
  [loanbalance] money NULL,
  [ActualAmount] money NULL,
  [interest] money NULL,
  [Loancount] int NULL,
  [InterestOnBalance] money NULL,
  [LedgerFigure] money NULL,
  [loanaccount] nvarchar(30) NULL
);

CREATE TABLE [temp_PaymentProposal] (
  [Req_Number] nvarchar(50) NULL,
  [Surname] nvarchar(50) NULL,
  [FirstName] nvarchar(50) NULL,
  [MiddleName] nvarchar(50) NULL,
  [Schoolname] nvarchar(50) NULL,
  [SchoolCity] nvarchar(50) NULL,
  [SchoolType] nvarchar(50) NULL,
  [Amount] decimal(18,0) NULL,
  [term] nvarchar(5) NULL,
  [Period] nvarchar(20) NULL
);

CREATE TABLE [UPDATEPSTATUS] (
  [SVC] nvarchar(50) NULL,
  [STAT] nvarchar(50) NULL
);


-- ===== balsheet
CREATE VIEW dbo.balsheet
AS
SELECT        dbo.npf_Ledgers.acctcode, dbo.npf_Ledgers.opbalance, dbo.npf_Ledgers.adbbalance, dbo.npf_Ledgers.crbalance, dbo.npf_Charts.description, dbo.npf_Charts.mainAccountCode, dbo.mainacts.description AS MDesc,
                         dbo.npf_Balsheets.bl_desc, dbo.mainacts.maincode, dbo.npf_Balsheets.bl_code
FROM            dbo.npf_Ledgers INNER JOIN
                         dbo.npf_Charts ON dbo.npf_Ledgers.acctcode = dbo.npf_Charts.acctcode INNER JOIN
                         dbo.mainacts ON dbo.npf_Charts.mainAccountCode = dbo.mainacts.maincode INNER JOIN
                         dbo.npf_Balsheets ON dbo.mainacts.npf_balsheet_bl_code = dbo.npf_Balsheets.bl_code

GO

-- ===== deleteloandisc
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE deleteloandisc
	@id int,
	@batchno nvarchar(50)
AS
BEGIN
	delete from pf_loandisc where id=@id and batchno=@batchno
END

GO

-- ===== DropNPFLedger
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[DropNPFLedger]
	-- Add the parameters for the stored procedure here

AS
BEGIN
	delete from npf_Ledgers
	delete from npf_histories
END

GO

-- ===== financialdocumentProcessor
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[financialdocumentProcessor]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@Doctype	nvarchar(10),
@Creditcode  nvarchar(15),
@Creditamt	money,
@transactionType nvarchar(10),
@Docdate	date,
@docRem		nvarchar(60),
@Docno      nvarchar(20),
@Refno      nvarchar(20)

AS
declare  @retcode tinyint

BEGIN

--exec sp_MSreset_transaction
	--1ST LEG
	if(@transactionType = 'db')
	execute @retcode = npf_Update_ledgerCR  @globaluser, @fundcode, @Doctype,@Creditcode, @Creditamt,  @Docdate, @docRem, @Docno, @Refno
	if(@transactionType = 'cr')
	execute @retcode = npf_Update_ledgerDB  @globaluser, @fundcode, @Doctype,@Creditcode, @Creditamt,  @Docdate, @docRem, @Docno, @Refno

  --exec sp_MSget_last_transaction
END

GO

-- ===== GenerateIndividualbalance
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[GenerateIndividualbalance]
AS
 declare @acctcode nvarchar(30), @dbamt money, @cramt money, @refno nvarchar(30),@loamount money,
 @theinterest money,@interest money,@totalamount money,@baln money,@batchno nvarchar(50),@loancount int,
  @mthAmont money,@Totaldeduction money,@loanbalance money,@loanbalanceInt money,@svcno nvarchar(30),
  @ledgerFigure money,@loantypeid int,@loanaccount nvarchar(20)
BEGIN
delete from temp_individualbal

declare rs cursor for
	  --  select distinct refno,batchNo from npf_Histories where refno in (select LoanAppNo from pf_LoanRegisters where loancount<>'24'and loanstatus is null) and batchNo<>'B47_WELFARE LOAN'and batchNo<>'B51_CAR REFURBISHING LOAN'and batchNo<>'B50_CAR REFURBISHING LOAN' and batchNo!=''
    select  loanappno,batchNo from pf_LoanRegisters where  loancount<>'24'and loanstatus is null

    open rs
		fetch next from rs into @refno,@batchno
		while @@fetch_status=0
		begin
		 --set @cramt= (select sum(cramt) from npf_Histories where refno=@refno)
		-- set @dbamt= (select sum(dbamt) from npf_Histories where refno=@refno)
		set @svcno=(select SUBSTRING(loanappno,5,8) from pf_LoanRegisters where LoanAppNo=@refno and batchNo=@batchno)
		set @loanaccount=(select SUBSTRING(loanAccount,0,5) from pf_LoanRegisters where LoanAppNo=@refno and batchNo=@batchno)
		set @loamount=(select amount from pf_LoanRegisters  where LoanAppNo=@refno and batchNo=@batchno)
		set @loancount=(select loancount from pf_LoanRegisters  where LoanAppNo=@refno and batchNo=@batchno)
		set @ledgerFigure=(select opbalance from npf_Ledgers where SUBSTRING(acctcode,6,9)=@svcno)
		set @loantypeid=(select loantypeid from pf_LoanRegisters where LoanAppNo=@refno and batchNo=@batchno)
		 if(@loantypeid=1)
		 begin
		   set @loantypeid=12
		 end
		 else
		 begin
		   set @loantypeid=8
		 end

		 set @interest = round(@loantypeid * @loamount / 100,2)

		 set @totalamount=@loamount+@interest
		 set @mthAmont=@totalamount/24
		 set @Totaldeduction=@mthAmont*@loancount
		 set @loanbalance=@totalamount-@Totaldeduction
		 set @loanbalanceInt=round(12 * @loanbalance / 100,2)
		 set @acctcode=@loanaccount+'-'+@svcno

		 --select * from npf_Ledgers where acctcode='1530-<service number>'
		--select * from pf_LoanRegisters where batchno='B54_CAR REFURBISHING LOAN' and loanaccount!='1530-0001'
		--update pf_LoanRegisters set loanAccount='1530-0001' where batchno='B55_CAR REFURBISHING LOAN' and loanaccount!='1530-0001'

		-- set @baln=@totalamount-@cramt+@dbamt

		 --insert into temp_individualbal(cramt,dbamt,refno,totalloan,loanbalance,batchno)
		 --values(@cramt,@dbamt,@refno,@totalamount,@baln,@batchno)
		-- delete from npf_Ledgers
    	     --update npf_Ledgers set opbalance=-@loanbalance where  SUBSTRING(acctcode,6,9)=@svcno and SUBSTRING(acctcode,0,5)=@loanaccount
			-- insert into npf_Ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,balpl,createdby,datecreated)
			 --values('10',@acctcode,@loanbalance,0,0,0,'HICAD',GETDATE())
			--select * from npf_Histories
			 insert into npf_Histories(fundcode,batchNo,docno,acctcode,docdate,period,doctype,refno,dbamt,cramt,netamt,remarks,createdby,datecreated)
			 values('10','OpenBal2022','OpenBal2022',@acctcode,'2022-01-01','202200','JV',@refno,@loanbalance,0,@loanbalance,'Open Balance for 2022','HICAD',GETDATE())


		--	 insert into temp_individualbal(cramt,refno,Loancount,ActualAmount,interest,totalloan,loanbalance,InterestOnBalance,LedgerFigure,batchno,loanaccount)
		--	 values(@Totaldeduction,@refno,@loancount,@loamount,@interest,@totalamount,@loanbalance,@loanbalanceInt,@ledgerFigure,@batchno,@loanaccount)

		fetch next from rs into @refno,@batchno

		end
		close rs
		deallocate rs

		select * from temp_individualbal
END

GO

-- ===== getproposeclaim
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE getproposeclaim

AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

   select Reg_Number,Surname,Sex,Age,ParentName,ClassName,Schoolname,SchoolType,ClaimAmount,FeeAmount,Period from temp_claim
END

GO

-- ===== npf_approve_loan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_approve_loan]
@globaluser nvarchar(20),
@fundcode nvarchar(2),
@chqno		nvarchar(20),
@bankcode	nvarchar(20),
@applno		nvarchar(50)

AS
declare @svcno	nvarchar(8),@loanamt money,@loantype int, @retcode tinyint,
		@chqdate date
declare @persid integer,@bankid nvarchar(30)
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),@gross money
		,@intramt money, @intract nvarchar(9),@tenure int,@expdate date
BEGIN
	declare lon cursor for
	select personid,amount,loantypeid,bankid, approvedate,Tenure
		from pf_loanregisters where LoanAppNo=@applno
	open lon
	fetch next from lon into @persid,@loanamt,@loantype,@bankid, @chqdate,@tenure
	close lon
	deallocate lon
	set @tenure=isnull(@tenure,0)
	set @loanamt = isnull(@loanamt,0)
	set @svcno = (select svc_no from person where personid = @persid)
	--set @bankcode = (select acctcode from npf_charts where id = @bankid)
	--select @persid,@loanamt,@loantype,@bankid, @chqdate,@tenure
	set @intract = (select interestacct from pf_loantype where Id=@loantype)
	set @intramt = (select interest from pf_loantype where Id=@loantype)
	set @loanact = (select loanacct from pf_loantype where Id=@loantype)
	if len(@loanact)<4  return 6
	set @loanact = left(@loanact,5) + rtrim(@svcno)

	--select @intramt, @intract, @loanamt, @loanact, @svcno
--exec sp_MSreset_transaction
	--1ST LEG
	execute @retcode = npf_Update_ledgerCRLoan  @globaluser, @fundcode, 'LOAN', @bankcode, @loanamt, @chqdate,
	'Loan Approval', @chqno, @applno
	--2ND LEG
	set @intramt = Round(@loanamt * @intramt / 100,2)
	set @gross =@loanamt + @intramt
	execute @retcode = npf_Update_ledgerDBLoan  @globaluser, @fundcode, 'LOAN', @loanact, @gross, @chqdate,
	 'Loan Approval', @chqno, @applno
	--3ND LEG
	execute @retcode = npf_Update_ledgerCRLoan  @globaluser, @fundcode, 'LOAN', @intract, @intramt, @chqdate,
	 'Loan Approval', @chqno, @applno
	 set @expdate=dateadd(MONTH,@tenure,@chqdate)

  update pf_LoanRegisters set Status=9, loanAccount = @loanact, ChequeNo = @chqno,BankID=@bankcode,ExpDate=@expdate where LoanAppNo=@applno

  --exec sp_MSget_last_transaction
END


GO

-- ===== npf_Balance_Sheet
CREATE PROCEDURE [dbo].[npf_Balance_Sheet]
	-- Add the parameters for the stored procedure here
	@fundtype		nvarchar(2),
	@report_type	nvarchar(1)
AS
declare @mcode nvarchar(4), @acctcode nvarchar(20), @openDB money, @openCR money, @dbbalance money, @crbalance money, @amount money,
		@mdesc nvarchar(50), @codedesc nvarchar(50), @svcno nvarchar(15), @sname nvarchar(20), @kount integer, @codedesc1 nvarchar(50)
declare @tdbbalance money, @tcrbalance money, @profit_code nvarchar(15)
BEGIN

CREATE TABLE #npf_Ledgers
	([maincode][nvarchar](4) NULL,
	[maindesc] [nvarchar](50) NULL,
	[acctcode] [nvarchar](15) NULL,
	[codedesc] [nvarchar](50) NULL,
	[opbalance] [money]  NULL,
	[openDB] [money] NULL,
	[openCR] [money] NULL,
	[dbbalance] [money] NULL,
	[crbalance] [money] NULL,
	[amount] [money] NULL)


	declare rs cursor for
	select acctcode, opbalance, adbbalance, crbalance from npf_ledgers where fundcode=@fundtype order by acctcode
	open rs
	fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	set @mcode = left(@acctcode,4)
	while @@fetch_status=0
	begin
		if @mcode <> left(@acctcode,4)
		begin
			set @mdesc = (select description from mainacts where maincode=@mcode)
			set @sname = (select shortname from mainacts where maincode=@mcode)
			if isnull(@sname,'')='' set @sname = (select description from mainacts where maincode=@mcode)

			set @tdbbalance = @tdbbalance - @tcrbalance
			if (@tdbbalance>0)
			begin
				set @tcrbalance=0
			end
			else begin
				set @tcrbalance=0-@tdbbalance
				set @tdbbalance=0
			end

			INSERT INTO [dbo].[#npf_Ledgers]
			   ([maincode],[maindesc],[acctcode],[codedesc],[opbalance],openDB,openCR,[dbbalance],[crbalance],amount)
			 VALUES
			   (@mcode,@mdesc,'N/A','N/A',0,0,0,@tdbbalance,@tcrbalance,0)
			set @mcode = left(@acctcode,4)
			set @tdbbalance = 0
			set @tcrbalance = 0
		end
		set @codedesc = (select description from npf_charts where acctcode=@acctcode)
		if len(@acctcode)>9
		begin
			set @svcno = right(@acctcode,len(@acctcode)-5)
			set @codedesc1 = (select LastName from person where svc_no=@svcno)
--			set @codedesc1 = (select LastName from person where svc_no='<service number>')
			set @codedesc = @sname + ' FOR ' + @codedesc1
		end
		set @openCR = 0
		if @opendb < 0
		begin
			set @openCR = 0 - @openDB
			set @openDB = 0
		end
		set @amount = @openDB - @openCR + @dbbalance - @crbalance
		if @amount > 0
		begin
			set @dbbalance = @amount
			set @crbalance = 0
		end
		else
		begin
			set @dbbalance = 0
			set @crbalance = 0 - @amount
		end
		set @tdbbalance = isnull(@tdbbalance,0) + @dbbalance
		set @tcrbalance = isnull(@tcrbalance,0) + @crbalance

		fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	end
	  set @mdesc = (select description from mainacts where maincode=@mcode)
		INSERT INTO [dbo].[#npf_Ledgers]
           ([maincode],[maindesc],[acctcode],[codedesc],[opbalance],openDB,openCR,[dbbalance],[crbalance],amount)
     VALUES
			   (@mcode,@mdesc,'N/A','N/A',0,0,0,@tdbbalance,@tcrbalance,0)
	CLOSE RS
	DEALLOCATE RS

	declare rs cursor for
	select maincode,  dbbalance, crbalance from #npf_ledgers order by maincode
	open rs
	fetch next from rs into @acctcode,  @dbbalance, @crbalance
	while @@fetch_status=0
	begin
		if @mcode <> left(@acctcode,4)
		begin
			set @mcode = (select npf_balsheet_bl_code from mainacts where maincode=@acctcode)
			set @mdesc = (select bl_desc from npf_Balsheets where bl_code=@mcode)
			update #npf_ledgers set acctcode=@mcode, codedesc=@mdesc where maincode=@acctcode
			set @mcode = @acctcode
		end
		fetch next from rs into @acctcode,  @dbbalance, @crbalance
	end
	CLOSE RS
	DEALLOCATE RS

	if @report_type='1'
	begin
		set @openDB = 0
		set @openCR = 0
		set @opendb = (select sum(dbbalance - crbalance) from #npf_ledgers where substring(maincode,1,1)>'3')
		delete from #npf_ledgers where substring(maincode,1,1)>'3'
		set @profit_code = (select profitacct from npffundtype where code=@fundtype)
		set @openCR = (select  (dbbalance - crbalance) from #npf_ledgers where maincode=substring(@profit_code,1,4))
		set @openCR = isnull(@openCR,0) + isnull(@openDB,0)
		if @openCR > 0
		begin
			update  #npf_ledgers set dbbalance=@openCR, crbalance=0 where maincode=substring(@profit_code,1,4)
		end
		else
		begin
			update  #npf_ledgers set dbbalance=0, crbalance=(0 - @openCR) where maincode=substring(@profit_code,1,4)
		end
--select  substring(@profit_code,1,4)
--select  * from #npf_ledgers where maincode=substring(@profit_code,1,4)
--select  (dbbalance - crbalance) from #npf_ledgers where maincode=substring(@profit_code,1,4)
--select @profit_code , @openCR, @openDB
	end
	else
	begin
		delete from #npf_ledgers where substring(maincode,1,1)<'4'
	end
	select * from #npf_ledgers
END

GO

-- ===== npf_Batch_approval_loan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Batch_approval_loan]
@globaluser nvarchar(20),
@fundcode nvarchar(2),
@chqno		nvarchar(20),
@bankcode	nvarchar(20),
@batchno	nvarchar(50)

AS
declare @svcno	nvarchar(8),@loanamt money,@loantype int, @retcode tinyint,
		@chqdate date, @totalloan money
declare @persid integer,@bankid nvarchar(30), @LoanAppNo nvarchar(30)
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),@gross money
		,@intramt money, @intract nvarchar(9),@tenure int,@expdate date
BEGIN
--select @batchno
	set @totalloan = 0
	--set @kount=(select count(*) from pf_loanregisters where batchno=@batchno and Status=8)
	--select @kount
	--return
	declare lon cursor for
	select personid,amount,loantypeid,bankid, approvedate,Tenure,LoanAppNo
		from pf_loanregisters where batchno=@batchno and Status=8
	open lon
	fetch next from lon into @persid,@loanamt,@loantype,@bankid, @chqdate,@tenure,@LoanAppNo
	while @@FETCH_STATUS=0
	begin
			set @tenure=isnull(@tenure,0)
			set @loanamt = isnull(@loanamt,0)
			set @totalloan = @totalloan + @loanamt
			set @svcno = (select svc_no from person where personid = @persid)
			--set @bankcode = (select acctcode from npf_charts where id = @bankid)
			--select @persid,@loanamt,@loantype,@bankid, @chqdate,@tenure
			set @intract = (select interestacct from pf_loantype where Id=@loantype)
			set @intramt = (select interest from pf_loantype where Id=@loantype)
			set @loanact = (select loanacct from pf_loantype where Id=@loantype)
			if len(@loanact)<4  return 6
			set @loanact = left(@loanact,5) + rtrim(@svcno)

			--select @intramt, @intract, @loanamt, @loanact, @svcno
		--exec sp_MSreset_transaction
			--2ND LEG
			set @intramt = Round(@loanamt * @intramt / 100,2)
			set @gross =@loanamt + @intramt
			execute @retcode = npf_Update_ledgerDBLoan  @globaluser, @fundcode, 'LOAN', @loanact, @gross, @chqdate,
			 'Loan Approval', @chqno, @LoanAppNo
			--3ND LEG
			execute @retcode = npf_Update_ledgerCRLoan  @globaluser, @fundcode, 'LOAN', @intract, @intramt, @chqdate,
			 'Loan Approval', @chqno, @LoanAppNo
			 set @expdate=dateadd(MONTH,@tenure,@chqdate)

			 update pf_LoanRegisters set [Status]=9, loanAccount = @loanact, ChequeNo = @chqno,BankID=@bankcode,ExpDate=@expdate where batchNo=@batchno and LoanAppNo=@LoanAppNo
		     fetch next from lon into @persid,@loanamt,@loantype,@bankid, @chqdate,@tenure,@LoanAppNo
			 --exec sp_MSget_last_transaction

	 end
		--1ST LEG
	    execute @retcode = npf_Update_ledgerCRLoan  @globaluser, @fundcode, 'LOAN', @bankcode, @totalloan, @chqdate,
		'Loan Approval', @chqno, @LoanAppNo
	   close lon
	   deallocate lon
	 END


GO

-- ===== npf_Batch_status_loan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
create PROCEDURE [dbo].[npf_Batch_status_loan]
@globaluser nvarchar(20),
@fundcode nvarchar(2),
@status	nvarchar(20),
@batchno	nvarchar(50)

AS
declare @svcno	nvarchar(8)
BEGIN

 update pf_LoanRegisters set [Status]=@status, StatusAndStatusDate = @status+'-'+getdate() where batchNo=@batchno and [Status]!=@status
end

GO

-- ===== npf_Batch_update_loan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Batch_update_loan]
@globaluser nvarchar(20),
@fundcode nvarchar(2),
@batchno	nvarchar(50),
@status	nvarchar(2),
@message nvarchar(50) out

AS
declare @svcno	nvarchar(8)
BEGIN
begin try
  begin tran
	update pf_LoanRegisters set [Status]=@status where batchNo=@batchno

commit tran
	set @message='Successfully Updated'
end try
begin catch
 rollback tran
 set @message='Transaction RollBack Try Again'
end catch
end

GO

-- ===== npf_calculate_navip
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[npf_calculate_navip]
	@globaluser nvarchar(50),
	@perid int
AS
declare @amount01 money,@amount02 money,@amount03 money,@amount04 money, @amount05 money,@amount06 money,@amount07 money,@amount08 money,
	 @amount09 money, @amount10 money, @amount11 money,@amount12 money, @amount13 money,@amount14 money,@amount15 money,@amount16 money,
	 @amount17 money,@amount18 money,@amount19 money,@rank int,@found nvarchar(3),@surrval money,
      @prmdate date,@prmdate1 date,@prmdate2 date,@smonth int,@tmonth int,@umonth int,@reviewdate date,@reviewdate2 date,
	  @u_grade_amt money,@reviewdate0 nvarchar(15),@reviewdateol date,@hold nvarchar(5),@mm int,@svcno nvarchar(20),@Batch nvarchar(30)
declare @prmdate01 date, @prmdate02 date, @prmdate03 date, @prmdate04 date, @prmdate05 date, @prmdate06 date,
		@prmdate07 date, @prmdate08 date, @prmdate09 date, @prmdate10 date, @prmdate11 date, @prmdate12 date, @prmdate13 date,
		@prmdate14 date, @prmdate15 date, @prmdate16 date, @prmdate17 date, @prmdate18 date, @prmdate19 date,

		@rank01 int, @rank02 int, @rank03 int, @rank04 int, @rank05 int, @rank06 int,
		@rank07 int, @rank08 int, @rank09 int, @rank10 int, @rank11 int, @rank12 int, @rank13 int,@interest int,
		@rank14 int, @rank15 int, @title int, @beneficiary nvarchar(100), @account nvarchar(11), @bank int,@sumamountdue money
Declare @empdate date,@extdate date
BEGIN
    set @svcno=(select svc_no from person where personid=@perid)
	set @empdate =(select dateemployed from person where svc_no=@svcno)
	set @extdate =(select dateleft from person where svc_no=@svcno)
	set @rank01 =(select [rank] from person where svc_no=@svcno)
	--if @rank01>8 set @rank = 9
	--if @rank01<9
	set @rank = 1
	delete from npf_navip where svcno=@svcno
	declare n cursor for
		select prmdate01,prmdate02, prmdate03, prmdate04, prmdate05, prmdate06,
			   prmdate07, prmdate08, prmdate09, prmdate10, prmdate11, prmdate12,
			   prmdate13, prmdate14, prmdate15, prmdate16, prmdate17, prmdate18,
			   Batch,bank,acctno,title,beneficiary
		from npf_NavipContribution where personid=@perid
	open n
	fetch n into @prmdate01,@prmdate02,@prmdate03,@prmdate04,@prmdate05,@prmdate06,@prmdate07,@prmdate08,@prmdate09,
	       @prmdate10,@prmdate11,@prmdate12,@prmdate13,@prmdate14,@prmdate15,@prmdate16,@prmdate17,@prmdate18,@Batch,
		   @bank,@account,@title,@beneficiary
	if @@FETCH_STATUS<>0 return 9
	set @rank=1

	while @rank <= @rank01
	begin
startcalc:
		if @rank = 1 set @prmdate1 = @prmdate01
		if @rank = 1 set @prmdate2 = @prmdate02
		if @rank = 2 set @prmdate1 = @prmdate02
		if @rank = 2 set @prmdate2 = @prmdate03
		if @rank = 3 set @prmdate1 = @prmdate03
		if @rank = 3 set @prmdate2 = @prmdate04
		if @rank = 4 set @prmdate1 = @prmdate04
		if @rank = 4 set @prmdate2 = @prmdate05
		if @rank = 5 set @prmdate1 = @prmdate05
		if @rank = 5 set @prmdate2 = @prmdate06
		if @rank = 6 set @prmdate1 = @prmdate06
		if @rank = 6 set @prmdate2 = @prmdate07
		if @rank = 7 set @prmdate1 = @prmdate07
		if @rank = 7 set @prmdate2 = @prmdate08
		if @rank = 8 set @prmdate1 = @prmdate08
		if @rank = 8 set @prmdate2 = @prmdate09
		if @rank = 9 set @prmdate1 = @prmdate09
		if @rank = 9 set @prmdate2 = @prmdate10
		if @rank = 10 set @prmdate1 = @prmdate10
		if @rank = 10 set @prmdate2 = @prmdate11
		if @rank = 11 set @prmdate1 = @prmdate11
		if @rank = 11 set @prmdate2 = @prmdate12
		if @rank = 12 set @prmdate1 = @prmdate12
		if @rank = 12 set @prmdate2 = @prmdate13
		if @rank = 13 set @prmdate1 = @prmdate13
		if @rank = 13 set @prmdate2 = @prmdate14
		if @rank = 14 set @prmdate1 = @prmdate14
		if @rank = 14 set @prmdate2 = @prmdate15
		if @rank = 15 set @prmdate1 = @prmdate15
		if @rank = 15 set @prmdate2 = @prmdate16
		if @rank = 16 set @prmdate1 = @prmdate16
		if @rank = 16 set @prmdate2 = @prmdate17
		if @rank = 17 set @prmdate1 = @prmdate17
		if @rank = 17 set @prmdate2 = @prmdate18
		if @rank = 18 set @prmdate1 = @prmdate18
		if isnull(@prmdate1,'') = '' goto nextrank
		if @hold=0 and datediff(Day,@prmdate1,@empdate) <> 0
		begin
			select @prmdate1,'Empl=',@empdate, @rank
			close n
			deallocate n
			return 99
		end
		if @rank=@rank01 set @prmdate2 = @extdate

		set @surrval = 0
scalc:
		set @u_grade_amt = 0
		declare c cursor for
		select reviewdate,reviewdate2,amount01,amount02,amount03,amount04,amount05,amount06,
						amount07,amount08,amount09,amount10,amount11,amount12,
						amount13,amount14,amount15,amount16,amount17,amount18
		from npf_Contributions where fundtype='10' order by reviewdate
 		open c
		fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
		@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18
		set @hold=0

		while @@FETCH_STATUS = 0
		begin
		set @reviewdate2 = isnull(@reviewdate2,getdate())
			if @reviewdate > @prmdate2 goto skiprec
--select @prmdate1, @prmdate2,@reviewdate,@reviewdate2, @rank, 'review Record1'
			if @prmdate1 >= @reviewdate2 goto skiprec
--select @prmdate1, @prmdate2,@reviewdate,@reviewdate2, @rank, 'review Record2'
			if @rank = 1 set @u_grade_amt = @amount01
			if @rank = 2 set @u_grade_amt = @amount02
			if @rank = 3 set @u_grade_amt = @amount03
			if @rank = 4 set @u_grade_amt = @amount04
			if @rank = 5 set @u_grade_amt = @amount05
			if @rank = 6 set @u_grade_amt = @amount06
			if @rank = 7 set @u_grade_amt = @amount07
			if @rank = 8 set @u_grade_amt = @amount08
			if @rank = 9 set @u_grade_amt = @amount09
			if @rank = 10 set @u_grade_amt = @amount10
			if @rank = 11 set @u_grade_amt = @amount11
			if @rank = 12 set @u_grade_amt = @amount12
			if @rank = 13 set @u_grade_amt = @amount13
			if @rank = 14 set @u_grade_amt = @amount14
			if @rank = 15 set @u_grade_amt = @amount15
			if @rank = 16 set @u_grade_amt = @amount16
			if @rank = 17 set @u_grade_amt = @amount17
			if @rank = 18 set @u_grade_amt = @amount18

--			set @reviewdate2 = isnull(@reviewdate2,getdate())
			set @smonth = datediff(Month,@prmdate1,@prmdate2)
--			set @umonth = datediff(month,@prmdate1,@reviewdate)
			set @tmonth = datediff(month,@prmdate2,@reviewdate2)
	--select @prmdate1, @prmdate2,@smonth,@reviewdate,@reviewdate2,@tmonth, @rank, @rank01, @u_grade_amt,@hold
		if @hold>0 set @tmonth = -10

			if @tmonth > 1
			begin
				set @hold = @hold+1
				set @surrval =  @smonth * @u_grade_amt
				insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,
				 caldate2,datecreated,createdby,bank,acctno,title,beneficiary)
				   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@prmdate1,@prmdate2,
				   getdate(),@globaluser,@bank,@account,@title,@beneficiary)
		--		select @surrval , @smonth, @umonth, @u_grade_amt,'SINGLE'
			end
			else
			begin
				if @hold=0
				begin
					set @smonth = datediff(Month,@prmdate1,@reviewdate2)
					set @hold = @hold+1
					set @surrval =  @smonth * @u_grade_amt
					insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,caldate2,
					      datecreated,createdby,bank,acctno,title,beneficiary)
					   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@prmdate1,@reviewdate2,
					   getdate(),@globaluser,@bank,@account,@title,@beneficiary)
			--		select @surrval , @smonth, @umonth, @u_grade_amt,'MULTIPLE1'
				end
				else
				begin
					set @smonth = datediff(Month,@reviewdate,@prmdate2)
					set @hold = @hold+1
					set @surrval =  @smonth * @u_grade_amt
					insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,caldate2,
					        datecreated,createdby,bank,acctno,title,beneficiary)
					   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@reviewdate,
					   @prmdate2,getdate(),@globaluser,@bank,@account,@title,@beneficiary)
        		--	select @surrval , @smonth, @umonth, @u_grade_amt,'MULTIPLE2'
				end

			end
skiprec:
			fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
			@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18
--			SELECT 'HOLDING'
		end
		CLOSE C
		DEALLOCATE C
nextrank:
		set @rank = @rank + 1
	end
	CLOSE N
	DEALLOCATE N
	set @sumamountdue=(select sum(surval) from npf_navip where svcno=@svcno)
	set @interest=(select interestacct from pf_Funds where code='10')
	insert into Npf_ClaimRegisters(svcno,PersonID,FundTypeID,Beneficiary,AmountDue,acctno,bank,BatchNo,appdate,interest)
	       values(@svcno,@perid,'10',@beneficiary,@sumamountdue,@account,@bank,@Batch,GETDATE(),@interest)
END


GO

-- ===== npf_calculate_navip2
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[npf_calculate_navip2]
	@globaluser nvarchar(50),
	@svcno nvarchar(30)
AS
declare @amount01 money,@amount02 money,@amount03 money,@amount04 money, @amount05 money,@amount06 money,@amount07 money,@amount08 money,
	 @amount09 money, @amount10 money, @amount11 money,@amount12 money, @amount13 money,@amount14 money,@amount15 money,@amount16 money,
	 @amount17 money,@amount18 money,@amount19 money,@rank int,@found nvarchar(3),@surrval money,
      @prmdate date,@prmdate1 date,@prmdate2 date,@smonth int,@tmonth int,@umonth int,@reviewdate date,@reviewdate2 date,
	  @u_grade_amt money,@reviewdate0 nvarchar(15),@reviewdateol date,@hold nvarchar(5),@mm int
declare @prmdate01 date, @prmdate02 date, @prmdate03 date, @prmdate04 date, @prmdate05 date, @prmdate06 date,
		@prmdate07 date, @prmdate08 date, @prmdate09 date, @prmdate10 date, @prmdate11 date, @prmdate12 date, @prmdate13 date,
		@prmdate14 date, @prmdate15 date, @prmdate16 date, @prmdate17 date, @prmdate18 date, @prmdate19 date,

		@rank01 int, @rank02 int, @rank03 int, @rank04 int, @rank05 int, @rank06 int,
		@rank07 int, @rank08 int, @rank09 int, @rank10 int, @rank11 int, @rank12 int, @rank13 int,
		@rank14 int, @rank15 int, @rank16 int, @rank17 int, @rank18 int, @rank19 int
Declare @empdate date,@extdate date
BEGIN
	set @empdate =(select dateemployed from person where svc_no=@svcno)
	set @extdate =(select dateleft from person where svc_no=@svcno)
	set @rank01 =(select [rank] from person where svc_no=@svcno)
	if @rank01>8 set @rank = 9
	if @rank01<9 set @rank = 1

	declare n cursor for
		select prmdate01,prmdate02, prmdate03, prmdate04, prmdate05, prmdate06,
			   prmdate07, prmdate08, prmdate09, prmdate10, prmdate11, prmdate12,
			   prmdate13, prmdate14, prmdate15, prmdate16, prmdate17, prmdate18
		from npf_NavipContribution where svcno=@svcno
	open n
	fetch n into @prmdate01,@prmdate02,@prmdate03,@prmdate04,@prmdate05,@prmdate06,@prmdate07,@prmdate08,@prmdate09,
	       @prmdate10,@prmdate11,@prmdate12,@prmdate13,@prmdate14,@prmdate15,@prmdate16,@prmdate17,@prmdate18
	if @@FETCH_STATUS<>0 return 9
	--select * from npf_NavipContribution
	--select * from npf_Contributions
	--set @rank=0
	while @rank <= @rank01
	begin
		set @found = 'NO'
startcalc:
		if @rank = 1 set @prmdate1 = @prmdate01
		if @rank = 1 set @prmdate2 = @prmdate02
		if @rank = 2 set @prmdate1 = @prmdate02
		if @rank = 2 set @prmdate2 = @prmdate03
		if @rank = 3 set @prmdate1 = @prmdate03
		if @rank = 3 set @prmdate2 = @prmdate04
		if @rank = 4 set @prmdate1 = @prmdate04
		if @rank = 4 set @prmdate2 = @prmdate05
		if @rank = 5 set @prmdate1 = @prmdate05
		if @rank = 5 set @prmdate2 = @prmdate06
		if @rank = 6 set @prmdate1 = @prmdate06
		if @rank = 6 set @prmdate2 = @prmdate07
		if @rank = 7 set @prmdate1 = @prmdate07
		if @rank = 7 set @prmdate2 = @prmdate08
		if @rank = 8 set @prmdate1 = @prmdate08
		if @rank = 8 set @prmdate2 = @prmdate09
		if @rank = 9 set @prmdate1 = @prmdate09
		if @rank = 9 set @prmdate2 = @prmdate10
		if @rank = 10 set @prmdate1 = @prmdate10
		if @rank = 10 set @prmdate2 = @prmdate11
		if @rank = 11 set @prmdate1 = @prmdate11
		if @rank = 11 set @prmdate2 = @prmdate12
		if @rank = 12 set @prmdate1 = @prmdate12
		if @rank = 12 set @prmdate2 = @prmdate13
		if @rank = 10 set @prmdate1 = @prmdate10
		if @rank = 10 set @prmdate2 = @prmdate11
		if @rank = 11 set @prmdate1 = @prmdate11
		if @rank = 11 set @prmdate2 = @prmdate12
		if @rank = 12 set @prmdate1 = @prmdate12
		if @rank = 12 set @prmdate2 = @prmdate13
		if @rank = 10 set @prmdate1 = @prmdate10
		if @rank = 10 set @prmdate2 = @prmdate11
		if @rank = 11 set @prmdate1 = @prmdate11
		if @rank = 11 set @prmdate2 = @prmdate12
		if @rank = 12 set @prmdate1 = @prmdate12
		if @rank = 12 set @prmdate2 = @prmdate13
		if @rank = 13 set @prmdate1 = @prmdate13
		if @rank = 13 set @prmdate2 = @prmdate14
		if @rank = 14 set @prmdate1 = @prmdate14
		if @rank = 14 set @prmdate2 = @prmdate15
		if @rank = 15 set @prmdate1 = @prmdate15
		if @rank = 15 set @prmdate2 = @prmdate16
		if @rank = 16 set @prmdate1 = @prmdate16
		if @rank = 16 set @prmdate2 = @prmdate17
		if @rank = 17 set @prmdate1 = @prmdate17
		if @rank = 17 set @prmdate2 = @prmdate18
		if @rank = 18 set @prmdate1 = @prmdate18
		if @rank = 1 or @rank=9 set @prmdate1 = @empdate
		if @rank=@rank01 set @prmdate2 = @extdate

		set @surrval = 0
scalc:
		set @u_grade_amt = 0
		set @hold='NO'
		declare c cursor for
		select reviewdate,reviewdate2,amount01,amount02,amount03,amount04,amount05,amount06,
						amount07,amount08,amount09,amount10,amount11,amount12,
						amount13,amount14,amount15,amount16,amount17,amount18
		from npf_Contributions
     	--where fundtype='10' and  (riviewDate<='2001/1/1' or riviewdate <='2006/1/1') order by riviewdate
		where fundtype='10' and (reviewDate<=@prmdate1 or reviewdate <=@prmdate2) order by reviewdate
		open c
		fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
		@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18

		while @@FETCH_STATUS = 0
		begin
			if @rank = 1 set @u_grade_amt = @amount01
			if @rank = 2 set @u_grade_amt = @amount02
			if @rank = 3 set @u_grade_amt = @amount03
			if @rank = 4 set @u_grade_amt = @amount04
			if @rank = 5 set @u_grade_amt = @amount05
			if @rank = 6 set @u_grade_amt = @amount06
			if @rank = 7 set @u_grade_amt = @amount07
			if @rank = 8 set @u_grade_amt = @amount08
			if @rank = 9 set @u_grade_amt = @amount09
			if @rank = 10 set @u_grade_amt = @amount10
			if @rank = 11 set @u_grade_amt = @amount11
			if @rank = 12 set @u_grade_amt = @amount12
			if @rank = 13 set @u_grade_amt = @amount13
			if @rank = 14 set @u_grade_amt = @amount14
			if @rank = 15 set @u_grade_amt = @amount15
			if @rank = 16 set @u_grade_amt = @amount16
			if @rank = 17 set @u_grade_amt = @amount17
			if @rank = 18 set @u_grade_amt = @amount18
			--set @reviewdate2 = isnull(@reviewdate2,getdate())
			set @smonth = datediff(Month,@prmdate1,@prmdate2)
			set @umonth = datediff(month,@prmdate1,@reviewdate)
			set @tmonth = datediff(month,@prmdate2,@reviewdate2)
	select @prmdate1, @prmdate2,@smonth,@reviewdate,@reviewdate2,@tmonth, @rank, @rank01, @u_grade_amt,@hold
			if @hold='YES' set @tmonth = -10

			if @tmonth > 0
			begin
			if(@umonth>0)
				begin
				   set @smonth=@smonth-@umonth
					set @surrval =  @smonth * @u_grade_amt
				end
				else
				begin
			     set @surrval = @surrval + @smonth * @u_grade_amt
				end
				 select @surrval , @smonth, @umonth, @u_grade_amt,'SINGLE'
			end
			else
			begin
			--holdrec:
			--if pdate2 < rdate1 skip
		if @tmonth is not null
		begin
				set @mm = datediff(Month,@prmdate2,@reviewdate)
				if @mm <0
			   begin
					if(@tmonth<0)
					 begin
					   set @smonth=@smonth+@tmonth
						 if(@smonth<0)
						   begin
							goto skiprec
						   end
						   else
						   begin

								set @surrval = @surrval + @smonth * @u_grade_amt
							end
					end
					else
					begin
					  set @surrval = @surrval + @smonth * @u_grade_amt
					 end
					  select @surrval , @smonth, @umonth, @u_grade_amt,@mm,'MULTIPLE01'
					  goto skiprec
				end

				--if @rank >= 13 and @hold='NO'
				--begin
				--	set @hold ='YYY'
				--	goto skiprec
				--end

				--if @hold='NO' or @hold='YYY'
				--begin
				--	set @smonth = datediff(Month,@prmdate1,@reviewdate2)
				--	set @hold = 'YES'
				--end
				--else
				--begin
				--	set @hold='NO'
				--	set @smonth = datediff(Month,@reviewdate,@prmdate2)
				--end

			 begin
			  set @surrval = @surrval + @smonth * @u_grade_amt
			 end
				select @surrval , @smonth, @umonth, @u_grade_amt,@mm,'MULTIPLE'
			end
	end
skiprec:
			fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
			@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18
			SELECT 'HOLDING'
		end
		CLOSE C
		DEALLOCATE C
		set @rank = @rank + 1
	end
	CLOSE N
	DEALLOCATE N
END


--USE [NavyAccount]
--GO
--/****** Object:  StoredProcedure [dbo].[npf_calculate_navip]    Script Date: 7/28/2020 4:23:19 PM ******/
--SET ANSI_NULLS ON
--GO
--SET QUOTED_IDENTIFIER ON
--GO
---- =============================================
---- Author:		<Author,,Name>
---- Create date: <Create Date,,>
---- Description:	<Description,,>
---- =============================================
--ALTER PROCEDURE [dbo].[npf_calculate_navip]
--	@globaluser nvarchar(50),
--	@perid int
--AS
--declare @amount01 money,@amount02 money,@amount03 money,@amount04 money, @amount05 money,@amount06 money,@amount07 money,@amount08 money,
--	 @amount09 money, @amount10 money, @amount11 money,@amount12 money, @amount13 money,@amount14 money,@amount15 money,@amount16 money,
--	 @amount17 money,@amount18 money,@amount19 money,@rank int,@found nvarchar(3),@surrval money,
--      @prmdate date,@prmdate1 date,@prmdate2 date,@smonth int,@tmonth int,@umonth int,@reviewdate date,@reviewdate2 date,
--	  @u_grade_amt money,@reviewdate0 nvarchar(15),@reviewdateol date,@hold nvarchar(5),@mm int,@svcno nvarchar(20),@Batch nvarchar(30)
--declare @prmdate01 date, @prmdate02 date, @prmdate03 date, @prmdate04 date, @prmdate05 date, @prmdate06 date,
--		@prmdate07 date, @prmdate08 date, @prmdate09 date, @prmdate10 date, @prmdate11 date, @prmdate12 date, @prmdate13 date,
--		@prmdate14 date, @prmdate15 date, @prmdate16 date, @prmdate17 date, @prmdate18 date, @prmdate19 date,

--		@rank01 int, @rank02 int, @rank03 int, @rank04 int, @rank05 int, @rank06 int,
--		@rank07 int, @rank08 int, @rank09 int, @rank10 int, @rank11 int, @rank12 int, @rank13 int,
--		@rank14 int, @rank15 int, @title int, @beneficiary nvarchar(100), @account nvarchar, @bank int
--Declare @empdate date,@extdate date
--BEGIN
--    set @svcno=(select svc_no from person where personid=@perid)
--	set @empdate =(select dateemployed from person where svc_no=@svcno)
--	set @extdate =(select dateleft from person where svc_no=@svcno)
--	set @rank01 =(select [rank] from person where svc_no=@svcno)
--	if @rank01>8 set @rank = 9
--	if @rank01<9 set @rank = 1

--	declare n cursor for
--		select prmdate01,prmdate02, prmdate03, prmdate04, prmdate05, prmdate06,
--			   prmdate07, prmdate08, prmdate09, prmdate10, prmdate11, prmdate12,
--			   prmdate13, prmdate14, prmdate15, prmdate16, prmdate17, prmdate18,
--			   Batch,bank,acctno,title,beneficiary
--		from npf_NavipContribution where personid=@perid
--	open n
--	fetch n into @prmdate01,@prmdate02,@prmdate03,@prmdate04,@prmdate05,@prmdate06,@prmdate07,@prmdate08,@prmdate09,
--	       @prmdate10,@prmdate11,@prmdate12,@prmdate13,@prmdate14,@prmdate15,@prmdate16,@prmdate17,@prmdate18,@Batch,
--		   @bank,@account,@title,@beneficiary
--	if @@FETCH_STATUS<>0 return 9
--	--select * from npf_NavipContribution
--	--select * from npf_Contributions
--	--set @rank=0
--	while @rank <= @rank01
--	begin
--		set @found = 'NO'
--startcalc:
--		if @rank = 1 set @prmdate1 = @prmdate01
--		if @rank = 1 set @prmdate2 = @prmdate02
--		if @rank = 2 set @prmdate1 = @prmdate02
--		if @rank = 2 set @prmdate2 = @prmdate03
--		if @rank = 3 set @prmdate1 = @prmdate03
--		if @rank = 3 set @prmdate2 = @prmdate04
--		if @rank = 4 set @prmdate1 = @prmdate04
--		if @rank = 4 set @prmdate2 = @prmdate05
--		if @rank = 5 set @prmdate1 = @prmdate05
--		if @rank = 5 set @prmdate2 = @prmdate06
--		if @rank = 6 set @prmdate1 = @prmdate06
--		if @rank = 6 set @prmdate2 = @prmdate07
--		if @rank = 7 set @prmdate1 = @prmdate07
--		if @rank = 7 set @prmdate2 = @prmdate08
--		if @rank = 8 set @prmdate1 = @prmdate08
--		if @rank = 8 set @prmdate2 = @prmdate09
--		if @rank = 9 set @prmdate1 = @prmdate09
--		if @rank = 9 set @prmdate2 = @prmdate10
--		if @rank = 10 set @prmdate1 = @prmdate10
--		if @rank = 10 set @prmdate2 = @prmdate11
--		if @rank = 11 set @prmdate1 = @prmdate11
--		if @rank = 11 set @prmdate2 = @prmdate12
--		if @rank = 12 set @prmdate1 = @prmdate12
--		if @rank = 12 set @prmdate2 = @prmdate13
--		if @rank = 13 set @prmdate1 = @prmdate13
--		if @rank = 13 set @prmdate2 = @prmdate14
--		if @rank = 14 set @prmdate1 = @prmdate14
--		if @rank = 14 set @prmdate2 = @prmdate15
--		if @rank = 15 set @prmdate1 = @prmdate15
--		if @rank = 15 set @prmdate2 = @prmdate16
--		if @rank = 16 set @prmdate1 = @prmdate16
--		if @rank = 16 set @prmdate2 = @prmdate17
--		if @rank = 17 set @prmdate1 = @prmdate17
--		if @rank = 17 set @prmdate2 = @prmdate18
--		if @rank = 18 set @prmdate1 = @prmdate18
--		if @rank = 1 or @rank=9 set @prmdate1 = @empdate
--		if @rank=@rank01 set @prmdate2 = @extdate

--		set @surrval = 0
--scalc:
--		set @u_grade_amt = 0
--		set @hold=0
--		declare c cursor for
--		select reviewdate,reviewdate2,amount01,amount02,amount03,amount04,amount05,amount06,
--						amount07,amount08,amount09,amount10,amount11,amount12,
--						amount13,amount14,amount15,amount16,amount17,amount18
--		from npf_Contributions where fundtype='10'
-- 		open c
--		fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
--		@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18

--		while @@FETCH_STATUS = 0
--		begin
--		set @reviewdate2 = isnull(@reviewdate2,getdate())
--			if @reviewdate > @prmdate2 goto skiprec
----select @prmdate1, @prmdate2,@reviewdate,@reviewdate2, @rank, 'review Record1'
--			if @prmdate1 > @reviewdate2 goto skiprec
----select @prmdate1, @prmdate2,@reviewdate,@reviewdate2, @rank, 'review Record2'
--			if @rank = 1 set @u_grade_amt = @amount01
--			if @rank = 2 set @u_grade_amt = @amount02
--			if @rank = 3 set @u_grade_amt = @amount03
--			if @rank = 4 set @u_grade_amt = @amount04
--			if @rank = 5 set @u_grade_amt = @amount05
--			if @rank = 6 set @u_grade_amt = @amount06
--			if @rank = 7 set @u_grade_amt = @amount07
--			if @rank = 8 set @u_grade_amt = @amount08
--			if @rank = 9 set @u_grade_amt = @amount09
--			if @rank = 10 set @u_grade_amt = @amount10
--			if @rank = 11 set @u_grade_amt = @amount11
--			if @rank = 12 set @u_grade_amt = @amount12
--			if @rank = 13 set @u_grade_amt = @amount13
--			if @rank = 14 set @u_grade_amt = @amount14
--			if @rank = 15 set @u_grade_amt = @amount15
--			if @rank = 16 set @u_grade_amt = @amount16
--			if @rank = 17 set @u_grade_amt = @amount17
--			if @rank = 18 set @u_grade_amt = @amount18

----			set @reviewdate2 = isnull(@reviewdate2,getdate())
--			set @smonth = datediff(Month,@prmdate1,@prmdate2)
----			set @umonth = datediff(month,@prmdate1,@reviewdate)
--			set @tmonth = datediff(month,@prmdate2,@reviewdate2)
--	--select @prmdate1, @prmdate2,@smonth,@reviewdate,@reviewdate2,@tmonth, @rank, @rank01, @u_grade_amt,@hold
--		if @hold>0 set @tmonth = -10

--			if @tmonth > 0
--			begin
--				set @surrval =  @smonth * @u_grade_amt
--				insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,
--				 caldate2,datecreated,createdby,bank,acctno,title,beneficiary)
--				   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@prmdate1,@prmdate2,
--				   getdate(),@globaluser,@bank,@account,@title,@beneficiary)
----				select @surrval , @smonth, @umonth, @u_grade_amt,'SINGLE'
--			end
--			else
--			begin
--				if @hold=0
--				begin
--					set @smonth = datediff(Month,@prmdate1,@reviewdate2)
--					set @hold = @hold+1
--					set @surrval =  @smonth * @u_grade_amt
--					insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,caldate2,
--					      datecreated,createdby,bank,acctno,title,beneficiary)
--					   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@prmdate1,@reviewdate2,
--					   getdate(),@globaluser,@bank,@account,@title,@beneficiary)
--				end
--				else
--				begin
--					set @smonth = datediff(Month,@reviewdate,@prmdate2)
--					set @hold = @hold+1
--					set @surrval =  @smonth * @u_grade_amt
--					insert into npf_navip(svcno,Batch,rank,reviewdate1,reviewdate2,surval,smonth,calcdate1,caldate2,
--					        datecreated,createdby,bank,acctno,title,beneficiary)
--					   values(@svcno,@Batch,@rank,@reviewdate,@reviewdate2,@surrval,@smonth,@reviewdate,
--					   @prmdate2,getdate(),@globaluser,@bank,@account,@title,@beneficiary)
----					select 'HERE', @smonth,@reviewdate,@prmdate2
--				end
--	--			select @surrval , @smonth, @umonth, @u_grade_amt,'MULTIPLE'
--			end
--skiprec:
--			fetch c into @reviewdate,@reviewdate2,@amount01,@amount02,@amount03,@amount04,@amount05,@amount06,@amount07,@amount08,@amount09,
--			@amount10,@amount11,@amount12,@amount13,@amount14,@amount15,@amount16,@amount17,@amount18
--		--	SELECT 'HOLDING'
--		end
--		CLOSE C
--		DEALLOCATE C
--		set @rank = @rank + 1
--	end
--	CLOSE N
--	DEALLOCATE N
--	select * from npf_navip
--	--select * from person where SVC_NO='<service number>'
--END


GO

-- ===== npf_doc_reversal
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_doc_reversal]
@globaluser nvarchar(20),
@docno		nvarchar(20)
AS
declare @retcode int
declare  @fundcode nvarchar(2),@Creditcode  nvarchar(15),@Docdate date,@Doctype	nvarchar(10),
  @Creditamt	money,@Debitamt	money,@Refno      nvarchar(20),@docnor nvarchar(30),@remark nvarchar(60)
BEGIN

	declare lon cursor for
	select fundcode,acctcode,docdate,doctype,dbamt,cramt,refno
		from npf_Histories where docno=@docno
	open lon
	fetch next from lon into @fundcode,@Creditcode,@Docdate,@Doctype,@Debitamt, @Creditamt,@Refno
	while @@FETCH_STATUS=0
	begin
		set @docnor=@docno +'R'
		set @remark='Reversal of' + @docno
		if(@Debitamt>0)
		begin
		   execute @retcode = npf_Update_ledgerCR  @globaluser, @fundcode, @Doctype, @Creditcode,@Debitamt , @Docdate,
			@remark, @docnor, @Refno
		end
	   if(@Creditamt>0)
		begin
		   execute @retcode = npf_Update_ledgerDB  @globaluser, @fundcode, @Doctype, @Creditcode, @Creditamt, @Docdate,
			@remark, @docnor, @Refno
		end
		fetch next from lon into @fundcode,@Creditcode,@Docdate,@Doctype,@Debitamt, @Creditamt,@Refno
     end
  	close lon
	deallocate lon
END

GO

-- ===== npf_generate_contr_loanrepay
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_generate_contr_loanrepay]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@batchno	nvarchar(100)


AS
declare @wdate1 nvarchar(10),@wdate date, @kount int, @loantypeid int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@amount money, @dbbal money, @crbal money, @diff integer, @expdate date, @ttinterest money,@theinterest money, @interest money, @ttenure integer
declare @loanact nvarchar(15), @loanact1 nvarchar(15), @intract nvarchar(9), @trusteeact nvarchar(9), @incomeact nvarchar(9),
		@liabilityact nvarchar(9),@persid integer, @thismth money, @tenure integer, @svcno nvarchar(10),@applno nvarchar(20)
declare @stp1 money, @stp2 money, @stp3 money, @stp4 money, @stp5 money, @stp6 money, @stp7 money, @stp8 money, @stp9 money, @stp10 money, @stp11 money,
	@stp12 money, @stp13 money, @stp14 money, @stp15 money, @stp16 money, @stp17 money, @stp18 money, @stp19 money, @stp20 money, @stp21 money, @stp22 money
declare @principal money, @fundact nvarchar(15), @profitact nvarchar(9), @rank integer, @contr_act nvarchar(15),@fundTypeId int,@loantype nvarchar(4)
       ,@reviewdate date,@reviewdate2 date,@effectivedate date,@rdate int, @edate int, @loancode nvarchar(10)

BEGIN
--DELETE AND GET READY
   delete from pf_loandisc
-- GET CURRENT PERIOD
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)

	set @fundTypeId = (select Id from npffundType where code=@fundcode)

	declare rs cursor for
	select personid, amount, tenure, expdate, loantypeid,loanappno,batchNo,EffectiveDate from pf_LoanRegisters
	where FundTypeID= 4 and status='9' and Tenure>loancount and isnull(loanstatus,'')!='STOP' and  isnull(loanstatus,'')!='RTD'

	open rs
	fetch next from rs into @persid, @amount, @tenure, @expdate,@loantypeid,@applno,@batchNo,@effectivedate
	while @@fetch_status = 0
	begin
	  set @loancode=(select code from Pf_loanType where Id=@loantypeid)
	  declare intr cursor for
	  select Interestrate,reviewdate from npf_loantypereview where  LoanType=@loancode
	   open intr
	    fetch next from intr into @ttinterest,@reviewdate
		while @@FETCH_STATUS=0
		begin
		 set @rdate=year(@reviewdate) set @edate=year(@effectivedate)
	    -- select @theinterest,@rdate,@edate,@ttinterest, '01'

			  if @rdate>@edate
			  begin
			   -- select @theinterest,@rdate,@edate,@ttinterest, '02'
			     goto skippro
			  end

			  set @theinterest=@ttinterest
			skippro:
			 fetch next from intr into @ttinterest,@reviewdate
	    end
			close intr
			deallocate intr

		declare rt cursor for
		select interest, liabilityacct, tenure, incomeacct,interestacct,loanacct,trusteeacct,Code from pf_loantype where Id= @loantypeid
		open rt
		fetch next from rt into @ttinterest, @liabilityact, @ttenure, @incomeact, @intract, @loanact1, @trusteeact,@loantype
		close rt
		deallocate rt
		if len(@loanact)<4  return 6

		set @expdate=isnull(@expdate,@wdate)
		set @svcno = (select svc_no from person where personid=@persid)
		set @loanact = left(@loanact1,5) + trim(@svcno)
		set @diff = datediff(day,@expdate,@wdate)
			--select @persid, @amount, @wdate, @expdate,@diff,@principal
		--if @diff >= 0 goto fullpay

		set @principal = round(@amount / @tenure,2)
		set @interest = round(@theinterest * @principal / 100,2)

	    --select @loanact,@principal,@interest,@theinterest, '03'

		insert into pf_loandisc (fundcode,loantype,period,principal,interest,loanpay,prvloan,extpay,loanvar,loandiscr,loanact,
			intract,trusteeact,incomeact,liabilityact,groupcode,loanappno,batchno,datecreated)
		values (@fundcode, @loantypeid, @period, round(@principal,2),round(@interest,2),round(@principal + @interest,2), 0, 0,0,0,@loanact,
				@intract,@trusteeact,@incomeact,@liabilityact,@loanact1,@applno,@batchNo,GETDATE())
	fullpay:
		fetch next from rs into @persid, @amount, @tenure, @expdate,@loantypeid,@applno,@batchNo,@effectivedate
      end

	close rs
	deallocate rs



END


GO

-- ===== npf_generate_contribution
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_generate_contribution]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)


AS
declare @wdate1 nvarchar(10),@wdate date, @kount int, @loantypeid int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@amount money, @dbbal money, @crbal money, @diff integer, @expdate date, @ttinterest money, @interest money, @ttenure integer
declare @loanact nvarchar(15), @loanact1 nvarchar(15), @intract nvarchar(9), @trusteeact nvarchar(9), @incomeact nvarchar(9),
		@liabilityact nvarchar(9),@persid integer, @thismth money, @tenure integer, @svcno nvarchar(10),@applno nvarchar(20)
declare @stp1 money, @stp2 money, @stp3 money, @stp4 money, @stp5 money, @stp6 money, @stp7 money, @stp8 money, @stp9 money, @stp10 money, @stp11 money,
	@stp12 money, @stp13 money, @stp14 money, @stp15 money, @stp16 money, @stp17 money, @stp18 money, @stp19 money, @stp20 money, @stp21 money, @stp22 money
declare @principal money, @fundact nvarchar(15), @profitact nvarchar(9), @rank integer, @contr_act nvarchar(15),@fundTypeId int,@fcode nvarchar(4),
        @maincode nvarchar(30),@maincodename nvarchar(30),@fname nvarchar(30),@mname nvarchar(30),@lname nvarchar(30),@svcnoname nvarchar(30),@contrdesc nvarchar(30)

BEGIN

--DELETE AND GET READY
   delete from npf_contrdisc where fundcode=@fundcode
-- GET CURRENT PERIOD
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	if len(@pmonth)=1 set @pmonth='0'+@pmonth
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)

	declare ra cursor for
	select fundacct, incomeacct,interestacct,trusteeacct,profitacct,Code from pf_funds where fundacct is not null
	open ra
	fetch next from ra into @fundact,@incomeact, @intract,@trusteeact, @profitact,@fcode
	while @@FETCH_STATUS=0
	begin
		--if len(@fundact)<5 goto nextfund

		declare offrank cursor for
		select amount01,amount02,amount03,amount04,amount05,amount06,amount07,amount08,amount09,amount10,amount11
				,amount12,amount13,amount14,amount15,amount16,amount17,amount18,amount19,amount20,amount21,amount22
				from npf_contributions where fundtype = @fcode
		open offrank
		fetch next from offrank into @stp1,@stp2,@stp3,@stp4,@stp5,@stp6,@stp7,@stp8,@stp9,@stp10
			,@stp11,@stp12,@stp13,@stp14,@stp15,@stp16,@stp17,@stp18,@stp19,@stp20,@stp21,@stp22

		if @@fetch_status<>0
		begin
		    close offrank
		    deallocate offrank
			goto nextfund
		end
		close offrank
		deallocate offrank

		declare rb cursor for
		select svc_no, [rank] from person where dateleft is null
		open rb
		fetch next from rb into @svcno, @rank
		while @@fetch_status = 0
		begin
			set @contr_act = left(@fundact,5) + @svcno
			if @rank=1 set @thismth = @stp1
			if @rank=2 set @thismth = @stp2
			if @rank=3 set @thismth = @stp3
			if @rank=4 set @thismth = @stp4
			if @rank=5 set @thismth = @stp5
			if @rank=6 set @thismth = @stp6
			if @rank=7 set @thismth = @stp7
			if @rank=8 set @thismth = @stp8
			if @rank=9 set @thismth = @stp9
			if @rank=10 set @thismth = @stp10
			if @rank=11 set @thismth = @stp11
			if @rank=12 set @thismth = @stp12
			if @rank=13 set @thismth = @stp13
			if @rank=14 set @thismth = @stp14
			if @rank=15 set @thismth = @stp15
			if @rank=16 set @thismth = @stp16
			if @rank=17 set @thismth = @stp17
			if @rank=18 set @thismth = @stp18
			if @rank=19 set @thismth = @stp19
			if @rank=20 set @thismth = @stp20
			if @rank=21 set @thismth = @stp21
			if @rank=22 set @thismth = @stp22
			set @thismth = isnull(@thismth,0)

			insert into npf_contrdisc (fundcode,amountpay,prvamt,extamt,amtvar,amtdiscr,contract,period,intract
				,trusteeact,incomeact,liabilityact,groupcode,datecreated,createdby)
			values (@fundcode, @thismth, 0,0, 0, 0,@contr_act,@period,0,@trusteeact,0,0,@fundact,GETDATE(),@globaluser)

	set @kount = (select count(*) from npf_charts where acctcode = @contr_act)
	if @kount = 0
	begin
	 set @maincode=left(@contr_act,4)
	 set @svcno=Substring(@contr_act,6,len(@contr_act)-5)
	 set @maincodename=(select shortname from mainacts where maincode=@maincode)
	 set @fname=(select firstname from person where SVC_NO=@svcno)
	 set @mname=(select MiddleName from person where SVC_NO=@svcno)
	 set @lname=(select LastName from person where SVC_NO=@svcno)
	 set @svcnoname=@fname +' '+@lname


	 set @contrdesc=@maincodename +'-'+@svcnoname
	 --select @maincode,@svcno,@maincodename,@fname,@lname,@svcnoname,@contrdesc
	 --return 77

	  insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	  values             (@contr_act,@contrdesc,left(@contr_act,4),'0','0',current_timestamp,@globaluser,1)

	end

			fetch next from rb into @svcno, @rank
		end
		close rb
		deallocate rb
	nextfund:
		fetch next from ra into @fundact,@incomeact, @intract,@trusteeact, @profitact,@fcode
   end


END
close ra
deallocate ra


GO

-- ===== npf_generate_contribution_updatechart
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
create PROCEDURE [dbo].[npf_generate_contribution_updatechart]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)


AS
declare @wdate1 nvarchar(10),@wdate date, @kount int, @loantypeid int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@amount money, @dbbal money, @crbal money, @diff integer, @expdate date, @ttinterest money, @interest money, @ttenure integer
declare @loanact nvarchar(15), @loanact1 nvarchar(15), @intract nvarchar(9), @trusteeact nvarchar(9), @incomeact nvarchar(9),
		@liabilityact nvarchar(9),@persid integer, @thismth money, @tenure integer, @svcno nvarchar(10),@applno nvarchar(20)
declare @stp1 money, @stp2 money, @stp3 money, @stp4 money, @stp5 money, @stp6 money, @stp7 money, @stp8 money, @stp9 money, @stp10 money, @stp11 money,
	@stp12 money, @stp13 money, @stp14 money, @stp15 money, @stp16 money, @stp17 money, @stp18 money, @stp19 money, @stp20 money, @stp21 money, @stp22 money
declare @principal money, @fundact nvarchar(15), @profitact nvarchar(9), @rank integer, @contr_act nvarchar(15),@fundTypeId int,@fcode nvarchar(4),
        @maincode nvarchar(30),@maincodename nvarchar(30),@fname nvarchar(30),@mname nvarchar(30),@lname nvarchar(30),@svcnoname nvarchar(30),@contrdesc nvarchar(30)

BEGIN

--DELETE AND GET READY
   delete from npf_contrdisc where fundcode=@fundcode
-- GET CURRENT PERIOD
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	if len(@pmonth)=1 set @pmonth='0'+@pmonth
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)

	declare ra cursor for
	select fundacct, incomeacct,interestacct,trusteeacct,profitacct,Code from pf_funds where fundacct is not null
	open ra
	fetch next from ra into @fundact,@incomeact, @intract,@trusteeact, @profitact,@fcode
	while @@FETCH_STATUS=0
	begin
		--if len(@fundact)<5 goto nextfund

		declare offrank cursor for
		select amount01,amount02,amount03,amount04,amount05,amount06,amount07,amount08,amount09,amount10,amount11
				,amount12,amount13,amount14,amount15,amount16,amount17,amount18,amount19,amount20,amount21,amount22
				from npf_contributions where fundtype = @fcode
		open offrank
		fetch next from offrank into @stp1,@stp2,@stp3,@stp4,@stp5,@stp6,@stp7,@stp8,@stp9,@stp10
			,@stp11,@stp12,@stp13,@stp14,@stp15,@stp16,@stp17,@stp18,@stp19,@stp20,@stp21,@stp22

		if @@fetch_status<>0
		begin
		    close offrank
		    deallocate offrank
			goto nextfund
		end
		close offrank
		deallocate offrank

		declare rb cursor for
		select svc_no, [rank] from person where dateleft is null
		open rb
		fetch next from rb into @svcno, @rank
		while @@fetch_status = 0
		begin
			set @contr_act = left(@fundact,5) + @svcno
			if @rank=1 set @thismth = @stp1
			if @rank=2 set @thismth = @stp2
			if @rank=3 set @thismth = @stp3
			if @rank=4 set @thismth = @stp4
			if @rank=5 set @thismth = @stp5
			if @rank=6 set @thismth = @stp6
			if @rank=7 set @thismth = @stp7
			if @rank=8 set @thismth = @stp8
			if @rank=9 set @thismth = @stp9
			if @rank=10 set @thismth = @stp10
			if @rank=11 set @thismth = @stp11
			if @rank=12 set @thismth = @stp12
			if @rank=13 set @thismth = @stp13
			if @rank=14 set @thismth = @stp14
			if @rank=15 set @thismth = @stp15
			if @rank=16 set @thismth = @stp16
			if @rank=17 set @thismth = @stp17
			if @rank=18 set @thismth = @stp18
			if @rank=19 set @thismth = @stp19
			if @rank=20 set @thismth = @stp20
			if @rank=21 set @thismth = @stp21
			if @rank=22 set @thismth = @stp22
			set @thismth = isnull(@thismth,0)

			insert into npf_contrdisc (fundcode,amountpay,prvamt,extamt,amtvar,amtdiscr,contract,period,intract
				,trusteeact,incomeact,liabilityact,groupcode,datecreated,createdby)
			values (@fundcode, @thismth, 0,0, 0, 0,@contr_act,@period,0,@trusteeact,0,0,@fundact,GETDATE(),@globaluser)

	set @kount = (select count(*) from npf_charts where acctcode = @contr_act)
	if @kount = 0
	begin
	 set @maincode=left(@contr_act,4)
	 set @svcno=Substring(@contr_act,6,len(@contr_act)-5)
	 set @maincodename=(select shortname from mainacts where maincode=@maincode)
	 set @fname=(select firstname from person where SVC_NO=@svcno)
	 set @mname=(select MiddleName from person where SVC_NO=@svcno)
	 set @lname=(select LastName from person where SVC_NO=@svcno)
	 set @svcnoname=@fname +' '+@lname


	 set @contrdesc=@maincodename +'-'+@svcnoname
	 --select @maincode,@svcno,@maincodename,@fname,@lname,@svcnoname,@contrdesc
	 --return 77

	  insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	  values             (@contr_act,@contrdesc,left(@contr_act,4),'0','0',current_timestamp,@globaluser,1)

	end

			fetch next from rb into @svcno, @rank
		end
		close rb
		deallocate rb
	nextfund:
		fetch next from ra into @fundact,@incomeact, @intract,@trusteeact, @profitact,@fcode
   end


END
close ra
deallocate ra


GO

-- ===== npf_generate_Discrepancy
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[npf_generate_Discrepancy]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@batchno	nvarchar(60)
AS

BEGIN
	update pf_loandisc set loandiscr=loanpay-extpay where fundcode=@fundcode and batchno=@batchno
end

GO

-- ===== npf_generate_Discrepancy_contr
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[npf_generate_Discrepancy_contr]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
AS

BEGIN
	update npf_contrdisc set amtdiscr=amountpay-extamt where fundcode=@fundcode
end

GO

-- ===== npf_generate_variance
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_generate_variance]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@batchno2	nvarchar(70)
as
declare @period nvarchar(6), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),
		 @pperiod nvarchar(6), @ppyear nvarchar(4), @ppmonth nvarchar(2),@kount int
declare @actcode nvarchar(15), @dbamt money, @cramt money, @netamt money,@batchno nvarchar(60)

BEGIN
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)
	set @ppyear = @pyear
	set @ppmonth = @pmonth - 1
	if @ppmonth < 1
	begin
		set @ppmonth=12
		set @ppyear = @ppyear - 1
	end
	if len(@ppmonth) =1 set @ppmonth = '0' + @ppmonth
	set @pperiod = @ppyear + @ppmonth

	declare his cursor for
	select acctcode, dbamt, cramt, netamt,batchNo from npf_histories where fundcode=@fundcode and period=@pperiod and batchNo=@batchno2
	open his
	fetch next from his into @actcode, @dbamt, @cramt, @netamt,@batchno
	while @@fetch_status=0
	begin

		if len(@actcode)=9 goto nextrec
		set @kount = (select count(*) from pf_loandisc where fundcode=@fundcode and loanact = @actcode and batchno=@batchno2)
		if @kount > 0
		begin
			update pf_loandisc set prvloan = @netamt where fundcode=@fundcode and loanact = @actcode and batchno=@batchno2
		end
		else
		begin
		insert into pf_loandisc (fundcode,batchno,loantype,period,principal,interest,loanpay,prvloan,extpay,loanvar,loandiscr,loanact,
			intract,trusteeact,incomeact,liabilityact,datecreated,createdby)
		values (@fundcode,@batchno, 0, @period, 0, 0,0, @netamt, 0,0,0,@actcode,
				0,0,0,0,GETDATE(),@globaluser)
		end
nextrec:
			fetch next from his into @actcode, @dbamt, @cramt, @netamt,@batchno
	end
	update pf_loandisc set loanvar=loanpay+prvloan where fundcode=@fundcode and batchno=@batchno2
end

GO

-- ===== npf_generate_variance_contr
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_generate_variance_contr]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
as
declare @period nvarchar(6), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),
		 @pperiod nvarchar(6), @ppyear nvarchar(4), @ppmonth nvarchar(2),@kount int, @fundacct nvarchar(15)
declare @actcode nvarchar(15), @dbamt money, @cramt money, @netamt money

BEGIN
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)
	set @ppyear = @pyear
	set @ppmonth = @pmonth - 1
	if @ppmonth < 1
	begin
		set @ppmonth=12
		set @ppyear = @ppyear - 1
	end
	if len(@ppmonth) =1 set @ppmonth = '0' + @ppmonth
	set @pperiod = @ppyear + @ppmonth
	declare fd cursor for
	select fundacct from pf_Funds
	open fd
	fetch next from fd into @fundacct
	while @@FETCH_STATUS=0
	begin
		declare his cursor for
		select acctcode, dbamt, cramt, netamt from npf_histories where fundcode=@fundcode and period=@pperiod and left(acctcode,4)=left(@fundacct,4)
		open his
		fetch next from his into @actcode, @dbamt, @cramt, @netamt
		while @@fetch_status=0
		begin
			set @kount = (select count(*) from npf_contrdisc where fundcode=@fundcode and contract = @actcode)
			if @kount > 0
			begin
				update npf_contrdisc set prvamt = @netamt where fundcode=@fundcode and contract = @actcode
			end
			else
			begin
			insert into npf_contrdisc (fundcode,amountpay,prvamt,extamt,amtvar,amtdiscr,contract,period,intract
					,trusteeact,incomeact,liabilityact,groupcode,datecreated,createdby)
				values (@fundcode, 0, @netamt,0, 0, 0,@actcode,@period,0,0,0,0,0,GETDATE(),@globaluser)

			end
	nextrec:
			fetch next from his into @actcode, @dbamt, @cramt, @netamt
		end
		update npf_contrdisc set amtvar=amountpay-prvamt where fundcode=@fundcode

		fetch next from fd into @fundacct
	end

end

GO

-- ===== npf_main_trialbalance
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create Date,,>
-- Description:	<Creates a temporary file to be used for trial balance production>
-- =============================================
CREATE PROCEDURE [dbo].[npf_main_trialbalance]
	-- Add the parameters for the stored procedure here
	@fundtype		nvarchar(2),
	@report_type	nvarchar(1)
AS
declare @mcode nvarchar(4), @acctcode nvarchar(20), @openDB money, @openCR money, @dbbalance money, @crbalance money, @amount money,
		@mdesc nvarchar(50), @codedesc nvarchar(50), @svcno nvarchar(15), @sname nvarchar(20), @kount integer, @codedesc1 nvarchar(50)
declare @tdbbalance money, @tcrbalance money
BEGIN

CREATE TABLE #npf_Ledgers
	([maincode][nvarchar](4) NULL,
	[maindesc] [nvarchar](50) NULL,
	[acctcode] [nvarchar](15) NULL,
	[codedesc] [nvarchar](50) NULL,
	[opbalance] [money]  NULL,
	[openDB] [money] NULL,
	[openCR] [money] NULL,
	[dbbalance] [money] NULL,
	[crbalance] [money] NULL,
	[amount] [money] NULL)


	declare rs cursor for
	select acctcode, opbalance, adbbalance, crbalance from npf_ledgers where fundcode=@fundtype order by acctcode
	open rs
	fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	set @mcode = left(@acctcode,4)
	while @@fetch_status=0
	begin
		if @mcode <> left(@acctcode,4)
		begin
			set @mdesc = (select description from mainacts where maincode=@mcode)
			set @sname = (select shortname from mainacts where maincode=@mcode)
			if isnull(@sname,'')='' set @sname = (select description from mainacts where maincode=@mcode)
			set @tdbbalance = @tdbbalance - @tcrbalance
			if (@tdbbalance>0)
			begin
				set @tcrbalance=0
			end
			else begin
				set @tcrbalance=0-@tdbbalance
				set @tdbbalance=0
			end
			INSERT INTO [dbo].[#npf_Ledgers]
			   ([maincode],[maindesc],[acctcode],[codedesc],[opbalance],openDB,openCR,[dbbalance],[crbalance],amount)
			 VALUES
			   (@mcode,@mdesc,'N/A','N/A',0,0,0,@tdbbalance,@tcrbalance,0)
			set @mcode = left(@acctcode,4)
			set @tdbbalance = 0
			set @tcrbalance = 0
		end
		set @codedesc = (select description from npf_charts where acctcode=@acctcode)
		if len(@acctcode)>9
		begin
			set @svcno = right(@acctcode,len(@acctcode)-5)
			set @codedesc1 = (select LastName from person where svc_no=@svcno)
--			set @codedesc1 = (select LastName from person where svc_no='<service number>')
			set @codedesc = @sname + ' FOR ' + @codedesc1
		end
		set @openCR = 0
		if @opendb < 0
		begin
			set @openCR = 0 - @openDB
			set @openDB = 0
		end
		set @amount = @openDB - @openCR + @dbbalance - @crbalance
		if @amount > 0
		begin
			set @dbbalance = @amount
			set @crbalance = 0
		end
		else
		begin
			set @dbbalance = 0
			set @crbalance = 0 - @amount
		end
		set @tdbbalance = isnull(@tdbbalance,0) + @dbbalance
		set @tcrbalance = isnull(@tcrbalance,0) + @crbalance

		fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	end
	set @mdesc = (select description from mainacts where maincode=@mcode)
		INSERT INTO [dbo].[#npf_Ledgers]
           ([maincode],[maindesc],[acctcode],[codedesc],[opbalance],openDB,openCR,[dbbalance],[crbalance],amount)
     VALUES
			   (@mcode,@mdesc,'N/A','N/A',0,0,0,@tdbbalance,@tcrbalance,0)
	CLOSE RS
	DEALLOCATE RS
	select * from #npf_ledgers
END

GO

-- ===== npf_Monthend_Processing
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Monthend_Processing]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
AS
declare @acctcode nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@opbal money, @dbbal money, @crbal money
BEGIN
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth

	if(@pmonth<>12) goto endprg

	UPDATE npf_ledgers set opbalance = opbalance + adbbalance - crbalance  where fundcode = @fundcode
	update npf_ledgers set adbbalance = 0, crbalance = 0 where fundcode = @fundcode

	declare rs cursor for
	select acctcode, opbalance from npf_ledgers where fundcode= @fundcode
	open rs
	fetch next from rs into @acctcode, @opbal

	while @@fetch_status = 0
	begin
		if @opbal >= 0
		begin
			set @dbbal = @opbal
			set @crbal = 0
		end
		else
		begin
			set @dbbal = 0
			set @crbal = 0 - @opbal
		end
		insert into npf_histories (fundcode,acctcode,batchNo,docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby)
	values (@fundcode, @acctcode, 'Mend'+@period,'Mend'+@period, current_timestamp, @period, 'CG', @dbbal,@crbal, @dbbal - @crbal, 'Closing Balance',current_timestamp,@globaluser)

		fetch next from rs into @acctcode, @opbal
	end

	close rs
	deallocate rs
endprg:
	set @pmonth = @pmonth + 1
	if @pmonth > 12 set @pmonth = 0
	update npffundType set processingmonth = cast(@pmonth as int)  where code = @fundcode
END


GO

-- ===== npf_rebuild_ledger
-- =============================================>
-- Create date: <Create Date,25/03/2020>
-- Description:	<Description,Rebuild leger from history records>
-- =============================================
CREATE PROCEDURE [dbo].[npf_rebuild_ledger]
@fundcode nvarchar (2)
-- Author:		<Author,Chief
AS
declare @procyear nvarchar(4),@kamt money,@dbamt money, @cramt money, @period nvarchar(6), @acctcode nvarchar(15),@kount integer,@docno nvarchar(20)
BEGIN

	delete from npf_Ledgers where fundcode=@fundcode

	set @procyear = (select processingyear from npffundtype where code=@fundcode)
	declare rec cursor for
	select dbamt, cramt, period,acctcode,docno from npf_histories where fundcode=@fundcode and left(period,4)=@procyear order by period, docdate
	open rec
	fetch next from rec into @dbamt, @cramt, @period, @acctcode, @docno
	while @@FETCH_STATUS=0
	begin
		set @dbamt = isnull(@dbamt,0)
		set @cramt = isnull(@cramt,0)
		set @kount = (select count(*) from npf_ledgers where acctcode=@acctcode)
		if @kount>0
		begin
			if left(@docno,4)='Open'
			begin
				update npf_ledgers set opbalance=opbalance + @dbamt - @cramt, adbbalance=0,crbalance=0 where acctcode=@acctcode
			end
			else
			begin
			  set @kamt=(select adbbalance from npf_Ledgers where acctcode=@acctcode)
			  set @kamt=isnull(@kamt,0)+@dbamt
				update npf_ledgers set adbbalance= @kamt where acctcode=@acctcode
				 set @kamt=(select crbalance from npf_Ledgers where acctcode=@acctcode)
			     set @kamt=isnull(@kamt,0)+@cramt
				update npf_ledgers set crbalance= @cramt where acctcode=@acctcode
			end
		end
		else
		begin
			if left(@docno,4)='Open'
			begin
				insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,balpl)
				values (@fundcode, @acctcode, (@dbamt - @cramt), 0 ,0,0)
			end
			else
			begin

				insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,balpl)
				values (@fundcode, @acctcode, 0, @dbamt , @cramt,0)
			end
		end

		fetch next from rec into @dbamt, @cramt, @period, @acctcode, @docno

	end
	close rec
	deallocate rec
END

GO

-- ===== npf_trial_balance
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create Date,,>
-- Description:	<Creates a temporary file to be used for trial balance production>
-- =============================================
CREATE PROCEDURE [dbo].[npf_trial_balance]
	-- Add the parameters for the stored procedure here
	@fundtype		nvarchar(2),
	@report_type	nvarchar(1)
AS
declare @mcode nvarchar(4), @acctcode nvarchar(20), @openDB money, @openCR money, @dbbalance money, @crbalance money, @amount money,
		@mdesc nvarchar(50), @codedesc nvarchar(50), @svcno nvarchar(15), @sname nvarchar(20), @kount integer, @codedesc1 nvarchar(50)
BEGIN

CREATE TABLE #npf_Ledgers
	([maincode][nvarchar](4) NULL,
	[maindesc] [nvarchar](50) NULL,
	[acctcode] [nvarchar](15) NULL,
	[codedesc] [nvarchar](50) NULL,
	[opbalance] [money]  NULL,
	[openDB] [money] NULL,
	[openCR] [money] NULL,
	[dbbalance] [money] NULL,
	[crbalance] [money] NULL,
	[amount] [money] NULL)

	set @mcode='@'
	declare rs cursor for
	select acctcode, opbalance, adbbalance, crbalance from npf_ledgers where fundcode=@fundtype order by acctcode
	open rs
	fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	while @@fetch_status=0
	begin
		if @mcode <> left(@acctcode,4)
		begin
			set @mcode = left(@acctcode,4)
			set @mdesc = (select description from mainacts where maincode=@mcode)
			set @sname = (select shortname from mainacts where maincode=@mcode)
			if isnull(@sname,'')='' set @sname = (select description from mainacts where maincode=@mcode)
		end
		set @codedesc = (select description from npf_charts where acctcode=@acctcode)
		if len(@acctcode)>9
		begin
			set @svcno = right(@acctcode,len(@acctcode)-5)
			set @codedesc1 = (select LastName from person where svc_no=@svcno)
--			set @codedesc1 = (select LastName from person where svc_no='<service number>')
			set @codedesc = @sname + ' FOR ' + @codedesc1
		end
--SELECT @ACCTCODE , @svcno, @sname, @codedesc1, @codedesc
--if @kount>30
--begin
--	close rs
--	deallocate rs
--	return 88
--end
		set @openCR = 0
		if @opendb < 0
		begin
			set @openCR = 0 - @openDB
			set @openDB = 0
		end
		set @amount = @openDB - @openCR + @dbbalance - @crbalance
		if @amount > 0
		begin
			set @dbbalance = @amount
			set @crbalance = 0
		end
		else
		begin
			set @dbbalance = 0
			set @crbalance = 0 - @amount
		end
		INSERT INTO [dbo].[#npf_Ledgers]
           ([maincode],[maindesc],[acctcode],[codedesc],[opbalance],openDB,openCR,[dbbalance],[crbalance],amount)
     VALUES
           (@mcode,@mdesc,@acctcode,@codedesc,(@openDB - @openCR),@openDB,@openCR,@dbbalance,@crbalance,@amount)

		fetch next from rs into @acctcode, @openDB, @dbbalance, @crbalance
	end
	CLOSE RS
	DEALLOCATE RS
	select * from #npf_ledgers
END

GO

-- ===== npf_update_chartRecord
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_chartRecord]

as
declare @names nvarchar(250), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),@wgroup nvarchar(9)
				,@wgroup1 nvarchar(9),@tprincipal money,@tinterest money,@tloanpay money,@tamtpay money,@retcode tinyint
declare @fundtype nvarchar(2),@amountpay money,@prvamt money,@extamt money,@amtvar money,@amtdiscr money,@contract nvarchar(20),@loanact nvarchar(15),@intract nvarchar(9),@trusteeact nvarchar(30),@incomeact nvarchar(30)
				,@liabilityact nvarchar(9),@totgroup money,@chqno nvarchar(20),@applno nvarchar(20),@docdate date, @personid int

BEGIN

select * from npf_Charts where acctcode='1530-<service number>'
	declare inp cursor for
 --   select substring(loanAccount,0,5),substring(loanAccount,0,6)+substring(loanappno,5,9),PersonID from pf_LoanRegisters
	--where substring(loanAccount,0,6)+substring(loanappno,5,9) not in (select acctcode from npf_Charts )
	select substring(loanact,6,11) , loanact from pf_loandisc where loanact in (select acctcode from npf_Charts)
	open inp
	fetch next from inp into @incomeact,@trusteeact

	while @@fetch_status=0
	begin
		set @names=(select LastName+' '+MiddleName+' '+ FirstName from person where SVC_NO=@incomeact)
		--insert into npf_Charts(acctcode,description,mainAccountCode,subtype,ispersonel,datecreated,createdby)
		--values(@trusteeact,@names,@incomeact,0,1,getdate(),'<name>')

		update npf_Charts set description=@names where acctcode=@trusteeact
		fetch next from inp into @incomeact, @trusteeact
	end

 	close inp
	deallocate inp
end
GO

-- ===== npf_update_claim
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create27/05/2020>
-- Description:	<Description,Update Person,    Register, Claim Register and Ledger tables>
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_claim] (
@globaluser	nvarchar(20),
@claimtype  nvarchar(2),
@fundtype	nvarchar(2),
@bankcode	nvarchar(9),
@persid		integer,
@error nvarchar(200) out
)
AS
DECLARE  @svcno nvarchar(10), @loanos money, @loanpermth int, @loanmthos int, @loanosext money, @loanid int, @docno1 nvarchar(20),
		@fundid int,@claimtypeid int, @expaccount nvarchar(10),@loanperc int, @docno nvarchar (20), @refno nvarchar (20),@var nvarchar
DECLARE @retcode tinyint, @banknet money, @grossclaim  money, @totalloan  money, @loanact nvarchar (15),@alldate date
begin

	set @alldate=GETDATE()
--	set @docno =  CONVERT(nvarchar,getdate())
	SET @svcno = (select SVC_NO from person where personid=@persid)
	--set @fundid = (select Id from npffundtype where code=@fundtype)
	set @claimtypeid = (select id from pf_funds where code=@fundtype)
	set @docno = 'EX' + @svcno+'-'+ @claimtype
	set @docno1 = 'EX'+@svcno+'-'+@claimtype+'-'+CONVERT(nvarchar,@persid)

	declare rs cursor for
	select loantypeid, amount / tenure, LoanAppNo, loanAccount  from pf_LoanRegisters  where personid=@persid and status=9 and FundTypeID=@fundtype
	open rs
	fetch next from rs into @loanid, @loanpermth, @refno, @loanact
begin try
begin transaction
	     while @@fetch_status=0
		 begin
			--amt of loan o/s
				set @loanos = (select opbalance + adbbalance - crbalance from npf_Ledgers where acctcode=@loanact)		--loan os
			--get interest on loan
				set @loanperc = (select interest from Pf_loanType where id = @loanid)
			--adjust loan o/s with interest
				set @loanosext= @loanos - ((@loanos * @loanperc) / 100)
			--get number of o/s months
				if @loanpermth <> 0 set @loanmthos = @loanosext / @loanpermth

				execute @retcode = npf_Update_ledgerCR @globaluser, @claimtype,'JV',@loanact, @loanos, @alldate,'LOAN CLOSURE',@docno, @refno
					update pf_LoanRegisters set status=10, createdby=@globaluser,
						StatusAndStatusDate='LOAN CLOSED ON :'+   CONVERT(nvarchar,getdate())
						 where loantypeid=@loanid and LoanAppNo=@refno and loanaccount=@loanact

    			fetch next from rs into @loanid, @loanpermth, @refno, @loanact
			end
			close rs
			deallocate rs
				update person set isactive=1 where svc_no=@svcno
				set @grossclaim = (select totalcontribution from Npf_ClaimRegisters where svcno =@svcno and fundtypeid=@claimtype)
				set @totalloan =  (select loan from Npf_ClaimRegisters where svcno =@svcno and fundtypeid=@claimtype)
				set @banknet = @grossclaim - @totalloan

				set @expaccount = (select trusteeacct from Pf_funds where Code = @claimtype)
				execute @retcode = npf_Update_ledgerDB @globaluser, @claimtype,'JV',@expaccount, @grossclaim, @alldate,'LOAN CLOSURE',@docno1, @refno
    			execute @retcode = npf_Update_ledgerCR @globaluser, @claimtype,'JV',@bankcode, @banknet, @alldate,'LOAN CLOSURE',@docno, @refno
			    update Npf_ClaimRegisters set status='Approved' where svcno=@svcno and FundTypeID=@claimtype
	  commit transaction
	  set @error='Successfully Updated'
	  end try
		 begin catch
			rollback TRANSACTION
			set @error= 'Transaction Rolled Back'
		 end catch

end
GO

-- ===== npf_update_claimReversal
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create27/05/2020>
-- Description:	<Description,Update Person,    Register, Claim Register and Ledger tables>
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_claimReversal] (
@globaluser	nvarchar(20),
@claimtype  nvarchar(2),
@fundtype	nvarchar(2),
@persid		integer
)
AS
DECLARE  @svcno nvarchar(10), @loanos money, @loanpermth int, @loanmthos int, @loanosext money, @loanid int, @docno1 nvarchar(20),
		@fundid int, @expaccount nvarchar(10),@loanperc int, @docno nvarchar (20), @refno nvarchar (20),@claimdocno nvarchar (20),@var nvarchar,@loancount int,
		@acctcode nvarchar(50),@Doc nvarchar(50), @dbamt money,@cramt money,@netamt money,@crbal money,@docnor nvarchar(50),@docnor1 nvarchar(50),@docnoS nvarchar(50)
DECLARE @retcode tinyint, @banknet money, @grossclaim  money, @totalloan  money, @loanact nvarchar (15),@alldate date,@amtToAddd money,@amt money
BEGIN
    --set @var=CURRENT_TIMESTAMP
	--select @var
	--return 99
	set @alldate=GETDATE()
	--set @docno =  CONVERT(nvarchar,getdate())
	SET @svcno = (select SVC_NO from person where personid=@persid)
	set @docnoS = '%EX' + @svcno+'-'+ @claimtype+'%'
	set @docno = 'EX' + @svcno+'-'+ @claimtype
	set @docnor='R'+@docno
	set @docno1 = 'EX'+@svcno+'-'+@claimtype+'-'+CONVERT(nvarchar,@persid)
	set @docnor1='R'+@docno1
	declare rs cursor for
	select acctcode,dbamt,cramt,netamt,fundcode,docno from npf_Histories where docno like @docnoS and fundcode=@claimtype and left(docno,1)!='R'
	open rs
	fetch next from rs into @acctcode, @dbamt, @cramt, @netamt,@claimtype,@claimdocno
	while @@fetch_status=0
	begin
     set @loanact= (select loanAccount from pf_LoanRegisters where personid=@persid and status=10 and FundTypeID=@fundtype)
	 set @loanid=(select LoanTypeID from pf_LoanRegisters where personid=@persid and status=10 and FundTypeID=@fundtype)
	 set @refno=(select LoanAppNo from pf_LoanRegisters where personid=@persid and status=10 and FundTypeID=@fundtype)
	 set @expaccount = (select trusteeacct from Pf_funds where Code = 10)

	  if(@acctcode=@loanact)
	  begin
        execute @retcode = npf_Update_ledgerDB @globaluser, @claimtype,'JV',@loanact, @cramt, @alldate,'LOAN CLOSURE REVERSAL',@docnor, @refno
	  end
	  else if(@acctcode=@expaccount)
	  begin
        execute @retcode = npf_Update_ledgerCR @globaluser, @claimtype,'JV',@expaccount, @dbamt, @alldate,'LOAN CLOSURE REVERSAL',@docnor1, @refno
	   end
	   else if(@docno=@claimdocno and @acctcode!=@loanact)
	   begin
		  execute @retcode = npf_Update_ledgerDB @globaluser, @claimtype,'JV',@acctcode, @cramt, @alldate,'LOAN CLOSURE REVERSAL',@docnor, @refno
		end
		fetch next from rs into @acctcode, @dbamt, @cramt, @netamt,@claimtype,@claimdocno
	end
	update pf_LoanRegisters set status=9, createdby=@globaluser,
				StatusAndStatusDate='LOAN REVERSE ON :'+   CONVERT(nvarchar,getdate())
				 where loantypeid=@loanid and LoanAppNo=@refno and loanaccount=@loanact

	update person set isactive=1 where svc_no=@svcno

	 update Npf_ClaimRegisters set status='Reversal' where svcno=@svcno and FundTypeID=@claimtype

	close rs
	deallocate rs

END


GO

-- ===== npf_update_contr
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_contr]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
as
declare @period nvarchar(6), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),@wgroup nvarchar(9)
				,@wgroup1 nvarchar(9),@tprincipal money,@tinterest money,@tloanpay money,@tamtpay money,@retcode tinyint
declare @fundtype nvarchar(2),@amountpay money,@prvamt money,@extamt money,@amtvar money,@amtdiscr money,@contract nvarchar(20),@loanact nvarchar(15),@intract nvarchar(9),@trusteeact nvarchar(9),@incomeact nvarchar(9)
				,@liabilityact nvarchar(9),@totgroup money,@chqno nvarchar(20),@applno nvarchar(20),@docdate date

BEGIN
    set @docdate=GETDATE()
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	if len(@pmonth)=1 set @pmonth='0'+@pmonth
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)
	set @wgroup = ''
	set @totgroup = 0
	set @tprincipal = 0
	set @tinterest = 0
	set @tloanpay = 0


	declare inp cursor for
    select fundcode,amountpay,prvamt,extamt,amtvar,amtdiscr,contract,period,intract
	 ,trusteeact,incomeact,liabilityact,groupcode from npf_contrdisc where fundcode>0 order by groupcode
	open inp
	fetch next from inp into @fundtype,@amountpay,@prvamt,@extamt,@amtvar,@amtdiscr,@contract,@period,
							  @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1
	set @tamtpay = 0
	set @wgroup = @wgroup1
	set @chqno ='F'+right(@period,4)+'-'+left(@wgroup1,4)
	--select @chqno,@period,@wgroup1
	while @@fetch_status=0
	begin
		if @wgroup <> @wgroup1
		begin

			execute @retcode = npf_Update_ledgerDB  @globaluser, @fundcode, 'FUND', @trusteeact, @tamtpay,@docdate,
		 'Fund Contribution', @chqno,0

			set @tamtpay = 0
			set @wgroup = @wgroup1
		end
		execute @retcode = npf_Update_ledgerCR  @globaluser, @fundcode, 'FUND', @contract, @amountpay, @docdate,
		'Fund Contribution',@chqno,0

		set @tamtpay = @tamtpay + @amountpay

		select @tamtpay,@wgroup,@amountpay
		return 44
		fetch next from inp into @fundtype,@amountpay,@prvamt,@extamt,@amtvar,@amtdiscr,@contract,@period,
						  @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1
	end

			execute @retcode = npf_Update_ledgerDB  @globaluser, @fundcode, 'FUND', @trusteeact, @tamtpay,@docdate,
		 'Fund Contribution', @chqno,0
 	close inp
	deallocate inp
end

GO

-- ===== npf_update_contr2
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
create PROCEDURE [dbo].[npf_update_contr2]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@funds   nvarchar(15)
as
declare @period nvarchar(6), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),@wgroup nvarchar(9)
				,@wgroup1 nvarchar(9),@tprincipal money,@tinterest money,@tloanpay money,@tamtpay money,@retcode tinyint
declare @fundtype nvarchar(2),@amountpay money,@prvamt money,@extamt money,@amtvar money,@amtdiscr money,@contract nvarchar(20),@loanact nvarchar(15),@intract nvarchar(9),@trusteeact nvarchar(9),@incomeact nvarchar(9)
				,@liabilityact nvarchar(9),@totgroup money,@chqno nvarchar(20),@applno nvarchar(20),@docdate date

BEGIN
    set @docdate=GETDATE()
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	if len(@pmonth)=1 set @pmonth='0'+@pmonth
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)
	set @wgroup = ''
	set @totgroup = 0
	set @tprincipal = 0
	set @tinterest = 0
	set @tloanpay = 0


	declare inp cursor for
    select fundcode,amountpay,prvamt,extamt,amtvar,amtdiscr,contract,period,intract
	 ,trusteeact,incomeact,liabilityact,groupcode from npf_contrdisc where groupcode=@funds
	open inp
	fetch next from inp into @fundtype,@amountpay,@prvamt,@extamt,@amtvar,@amtdiscr,@contract,@period,
							  @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1
	set @tamtpay = 0
	set @wgroup = @wgroup1
	set @chqno = @period+'-'+left(@wgroup1,4)
	--select @chqno,@period,@wgroup1
	while @@fetch_status=0
	begin
		execute @retcode = npf_Update_ledgerCR  @globaluser, @fundcode, 'FUND', @contract, @amountpay, @docdate,
		'Fund Contribution',@chqno,0

		set @tamtpay = @tamtpay + @amountpay
		fetch next from inp into @fundtype,@amountpay,@prvamt,@extamt,@amtvar,@amtdiscr,@contract,@period,
						  @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1
	  end

			execute @retcode = npf_Update_ledgerDB  @globaluser, @fundcode, 'FUND', @trusteeact, @tamtpay,@docdate,
		 'Fund Contribution', @chqno,0
 	close inp
	deallocate inp
end

GO

-- ===== npf_Update_ledgerCR
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Update_ledgerCR]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@Doctype	nvarchar(10),
@Creditcode  nvarchar(15),
@Creditamt	money,
@Docdate	date,
@docRem		nvarchar(60),
@Docno      nvarchar(20),
@Refno      nvarchar(20),
@batchno nvarchar(40)

AS
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6)
BEGIN
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth
    set @batchno=ISNULL(@batchno,'')

	set @kount = (select count(*) from npf_ledgers where fundcode=@fundcode and acctcode=@Creditcode)
	if @kount > 1 return 5
	if @kount = 1 update npf_ledgers set crbalance = isnull(crbalance,0) + isnull(@Creditamt,0) where acctcode = @Creditcode
	if @kount =0
		insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,createdby,datecreated,balpl)
		               values (@fundcode, @Creditcode, 0,      0,       @Creditamt, @globaluser, CURRENT_TIMESTAMP,0)
	insert into npf_histories (fundcode,acctcode,docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby,refno,batchNo)
	values            (@fundcode, @Creditcode, @Docno, @Docdate, @period, @Doctype, 0,@Creditamt, 0 - @Creditamt, @docRem,current_timestamp,@globaluser,@Refno,@batchno)

	set @kount = (select count(*) from npf_charts where acctcode = @Creditcode)
	if @kount = 0
	insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	values             (@Creditcode,'**No Descr',left(@Creditcode,4),'0','0',current_timestamp,@globaluser,1)
END

GO

-- ===== npf_Update_ledgerCRLoan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Update_ledgerCRLoan]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@Doctype	nvarchar(10),
@Creditcode  nvarchar(15),
@Creditamt	money,
@Docdate	date,
@docRem		nvarchar(60),
@Docno      nvarchar(20),
@Refno      nvarchar(20),
@batchno	nvarchar(100)
AS
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2),
@period nvarchar(6),@maincode nvarchar(15),@svcno nvarchar(6),@maincodename nvarchar(30),@svcnoname nvarchar(50)
,@fname nvarchar(30),@mname nvarchar(30),@lname nvarchar(30),@loandesc nvarchar(50)
BEGIN
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth

	 set @kount = (select count(*) from npf_ledgers where fundcode=@fundcode and acctcode=@Creditcode)
	 if @kount > 1 return 5
	 if @kount = 1 update npf_ledgers set crbalance = isnull(crbalance,0) + isnull(@Creditamt,0) where acctcode = @Creditcode
	  if @kount =0
		insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,createdby,datecreated,balpl)
		               values (@fundcode, @Creditcode, 0,      0,       @Creditamt, @globaluser, CURRENT_TIMESTAMP,0)
	insert into npf_histories (fundcode,acctcode, docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby,refno,batchNo)
	values            (@fundcode, @Creditcode, isnull(@Docno,''), @Docdate, @period, @Doctype, 0,@Creditamt, 0 - @Creditamt, @docRem,current_timestamp,@globaluser,@Refno,@batchno)

	set @kount = (select count(*) from npf_charts where acctcode = @Creditcode)
	if @kount = 0
	begin
	 set @maincode=left(@Creditcode,4)
	 set @svcno=Substring(@Creditcode,6,len(@Creditcode)-5)
	 set @maincodename=(select shortname from mainacts where maincode=@maincode)
	 set @fname=(select firstname from person where SVC_NO=@svcno)
	 set @mname=(select MiddleName from person where SVC_NO=@svcno)
	 set @lname=(select LastName from person where SVC_NO=@svcno)
	 set @mname=isnull(@mname,'') set @lname=isnull(@lname,'') set @fname=isnull(@fname,'')
	 set @svcnoname=@fname +' '+@lname+' '+@svcno

	 set @loandesc=@maincodename +'-'+@svcnoname
	 select @loandesc,@maincodename,@svcnoname,@maincode,@svcno,@fname,@lname

	  insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	  values             (@Creditcode,@loandesc,left(@Creditcode,4),'0','0',current_timestamp,@globaluser,1)

	end

	update pf_LoanRegisters set loancount=loancount+1 where LoanAppNo=@Refno
	END

GO

-- ===== npf_Update_ledgerDB
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Update_ledgerDB]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@Doctype	nvarchar(10),
@Debitcode  nvarchar(15),
@Debitamt	money,
@Docdate	date,
@docRem		nvarchar(60),
@Docno      nvarchar(20),
@Refno      nvarchar(20),
@batchno nvarchar(40)

AS
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6)
BEGIN
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth
	set @batchno=ISNULL(@batchno,'')
	set @kount = (select count(*) from npf_ledgers where fundcode=@fundcode and acctcode=@Debitcode)
	if @kount > 1 return 5
	if @kount = 1 update npf_ledgers set adbbalance = isnull(adbbalance,0) + isnull(@Debitamt,0) where acctcode = @Debitcode
	if @kount =0 insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,createdby,datecreated,balpl)
		values (@fundcode, @Debitcode, 0, @Debitamt, 0, @globaluser, CURRENT_TIMESTAMP,0)
	insert into npf_histories (fundcode,acctcode,docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby,refno,batchNo)
	values                 (@fundcode, @Debitcode, @Docno, @Docdate, @period, @Doctype, @Debitamt,0,@Debitamt, @docRem,current_timestamp,@globaluser,@Refno,@batchno)

	set @kount = (select count(*) from npf_charts where acctcode = @Debitcode)
	if @kount = 0
	insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	values (@Debitcode,'**No Descr',left(@Debitcode,4),'0','0',current_timestamp,@globaluser,1)
END

GO

-- ===== npf_Update_ledgerDBLoan
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Update_ledgerDBLoan]
@globaluser nvarchar(20),
@fundcode   nvarchar(2),
@Doctype	nvarchar(10),
@Debitcode  nvarchar(15),
@Debitamt	money,
@Docdate	date,
@docRem		nvarchar(60),
@Docno      nvarchar(20),
@Refno      nvarchar(20),
@batchno	nvarchar(100)

AS
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6)
,@maincode nvarchar(6),@svcno nvarchar(6),@maincodename nvarchar(30),@svcnoname nvarchar(20)
,@fname nvarchar(30),@mname nvarchar(30),@lname nvarchar(30),@loandesc nvarchar(50)
BEGIN
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth

	set @kount = (select count(*) from npf_ledgers where fundcode=@fundcode and acctcode=@Debitcode)
	if @kount > 1 return 5
	if @kount = 1 update npf_ledgers set adbbalance = isnull(adbbalance,0) + isnull(@Debitamt,0) where acctcode = @Debitcode
	if @kount =0 insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,createdby,datecreated,balpl)
		values (@fundcode, @Debitcode, 0, @Debitamt, 0, @globaluser, CURRENT_TIMESTAMP,0)
	insert into npf_histories (fundcode,acctcode,docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby,refno,batchNo)
	values                 (@fundcode, @Debitcode, isnull(@Docno,''), @Docdate, @period, @Doctype, @Debitamt,0,@Debitamt, @docRem,current_timestamp,@globaluser,@Refno,@batchno)

	set @kount = (select count(*) from npf_charts where acctcode = @Debitcode)
	if @kount = 0
	begin
     set @maincode=left(@Debitcode,4)
	 set @svcno=Substring(@Debitcode,6,len(@Debitcode)-5)
	 set @maincodename=(select shortname from mainacts where maincode=@maincode)
	 set @fname=(select firstname from person where SVC_NO=@svcno)
	 set @mname=(select MiddleName from person where SVC_NO=@svcno)
	 set @lname=(select LastName from person where SVC_NO=@svcno)
	 set @mname=isnull(@mname,'') set @lname=isnull(@lname,'') set @fname=isnull(@fname,'')
	 set @svcnoname=@fname +' '+@lname+' '+@svcno

	 set @loandesc=@maincodename +'-'+@svcnoname
	 select @loandesc,@maincodename,@svcnoname,@maincode,@svcno


	  insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	  values (@Debitcode,@loandesc,left(@Debitcode,4),'0','0',current_timestamp,@globaluser,1)
	end
END

GO

-- ===== npf_Update_ledgerPP
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
create PROCEDURE [dbo].[npf_Update_ledgerPP]
AS
declare @loanact nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2),
@period nvarchar(6),@maincode nvarchar(15),@svcno nvarchar(8),@maincodename nvarchar(30),@svcnoname nvarchar(50)
,@fname nvarchar(30),@mname nvarchar(30),@lname nvarchar(30),@loandesc nvarchar(50),@accountcode nvarchar(50)
BEGIN
declare rst cursor for
select LoanAppNo,loanAccount from pf_LoanRegisters
--where Substring(LoanAppNo,4,8) not in (select Substring(acctcode,6,8) from npf_Charts)
open rst
fetch next from rst into @loanact,@accountcode
while @@FETCH_STATUS=0
begin
	 set @maincode=left(@accountcode,4)
	 --set @svcno=right(@loanact,5)
	 set @svcno=Substring(@loanact,5,8)

	 set @maincodename=(select shortname from mainacts where maincode=@maincode)
	 set @fname=(select firstname from person where SVC_NO=@svcno)
	 set @mname=(select MiddleName from person where SVC_NO=@svcno)
	 set @lname=(select LastName from person where SVC_NO=@svcno)
	 set @mname=isnull(@mname,'') set @lname=isnull(@lname,'') set @fname=isnull(@fname,'')
	 set @svcnoname=@fname +' '+@lname+' '+@svcno
	 set @loanact=@maincode+'-'+@svcno

	 set @loandesc=@maincodename +'-'+@svcnoname
	 select @loandesc,@maincodename,@svcnoname,@maincode,@svcno,@fname,@lname ,@loanact
	 --update npf_charts set description=@svcnoname where acctcode=@loanact
	  insert into npf_charts (acctcode, description, mainaccountcode, subtype, balsheetcode, datecreated, createdby,ispersonel)
	  values             (@loanact,@svcnoname,@maincode,'0','0',current_timestamp,'hicad',1)

	  fetch next from rst into @loanact,@accountcode
end
close rst
deallocate rst
END

GO

-- ===== npf_update_loancontr
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_loancontr]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
as
declare @period nvarchar(6), @wdate1 nvarchar(10), @wdate date, @pyear nvarchar(4), @pmonth nvarchar(2),@wgroup nvarchar(9)
				,@wgroup1 nvarchar(9),@tprincipal money,@tinterest money,@tloanpay money,@retcode tinyint,@repay nvarchar(30)
declare @loantype nvarchar(2),@principal money,@interest money,@loanpay money,@prvloan money,@extpay money,@loanvar money
				,@loandiscr money,@loanact nvarchar(15),@intract nvarchar(9),@trusteeact nvarchar(9),@incomeact nvarchar(9),@chqno3 nvarchar(20)
				,@liabilityact nvarchar(9),@totgroup money,@chqno nvarchar(20),@applno nvarchar(20),@docdate date,@chqno2 nvarchar(20),@batchno nvarchar(100)

BEGIN TRANSACTION
    set @docdate=GETDATE()
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth = 0 return 6
	set @pyear = (select processingYear from npffundType where code=@fundcode)
	if len(@pmonth) = 1 set @pmonth = '0' + @pmonth
	set @period = @pyear + @pmonth
	set @wdate1 = @pyear + '/' + @pmonth + '/' + '01'
	set @wdate = cast (@wdate1 as date)
	set @wgroup = ''
	set @totgroup = 0
	set @tprincipal = 0
	set @tinterest = 0
	set @tloanpay = 0
	set @repay='Loan Repayment'+' - '+@period
	declare inp cursor for

	select loantype,principal,interest,loanpay,prvloan,extpay,loanvar,loandiscr,loanact,	intract,
				trusteeact,incomeact,liabilityact,groupcode,loanappno,batchno
			from pf_loandisc where loantype>0 and extpay>0  order by groupcode
	open inp
	fetch next from inp into @loantype,@principal,@interest,@loanpay,@prvloan,@extpay,@loanvar,@loandiscr,
							@loanact, @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1,@applno,@batchno
	set @wgroup = @wgroup1
	set @chqno ='L'+@period+@fundcode+@loantype
	--select @chqno,@period,@fundcode,@loantype,@pyear + @pmonth
	--return 3
	while @@fetch_status=0
	begin
		if @wgroup <> @wgroup1
		begin

			execute @retcode = npf_Update_ledgerDBLoan @globaluser, @fundcode, 'LOAN', @trusteeact, @tloanpay,@docdate,
			@repay, @chqno,@applno,@batchno

			set @totgroup = 0
			set @tprincipal = 0
			set @tinterest = 0
			set @tloanpay = 0
			set @wgroup = @wgroup1
		end
		--set @chqno2=@chqno+left(@loanact,4)
		execute @retcode = npf_Update_ledgerCRLoan  @globaluser, @fundcode, 'LOAN', @loanact, @extpay, @docdate,
		@repay,@chqno,@applno,@batchno
		set @tprincipal = @tprincipal + @principal
		set @tinterest = @tinterest + @interest
		set @tloanpay = @tloanpay + @extpay

		fetch next from inp into @loantype,@principal,@interest,@loanpay,@prvloan,@extpay,@loanvar,@loandiscr,
							@loanact, @intract, @trusteeact,@incomeact,@liabilityact,@wgroup1,@applno,@batchno
	end
	--set @chqno3=@chqno+left(@trusteeact,4)
			execute @retcode = npf_Update_ledgerDBLoan  @globaluser, @fundcode, 'LOAN', @trusteeact, @tloanpay,@docdate,
		   @repay, @chqno,@applno,@batchno
 	close inp
	deallocate inp

COMMIT TRANSACTION

GO

-- ===== npf_update_loanReversal
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create27/05/2020>
-- Description:	<Description,Update Person,    Register, Claim Register and Ledger tables>
-- =============================================
CREATE PROCEDURE [dbo].[npf_update_loanReversal] (
@globaluser	nvarchar(20),
@fundtype	nvarchar(2),
@batchno nvarchar(50),
@loantype  nvarchar(20),
@persid		integer,
@periodH		nvarchar(50),
@docdate date,
@error nvarchar(200) out
)
AS
DECLARE  @svcno nvarchar(10), @loanos money, @loanpermth int, @loanmthos int, @loanosext money, @loanid int, @docno1 nvarchar(20),@loandoc nvarchar(50),@period nvarchar(10),
		@fundid int, @expaccount nvarchar(10),@loanperc int, @docno nvarchar (20), @refno nvarchar (20),@claimdocno nvarchar (20),@var nvarchar,@loancount int,@loanid2 nvarchar(2),
		@acctcode nvarchar(50),@Doc nvarchar(50), @dbamt money,@cramt money,@netamt money,@crbal money,@docnor nvarchar(50),@docnor1 nvarchar(50),@docnoS nvarchar(50)
DECLARE @retcode int, @banknet money, @grossclaim  money, @totalloan  money, @loanact nvarchar (15),@alldate date,@amtToAddd money,@amt money,@mth nvarchar(5),@year nvarchar(5),@prevdocno nvarchar(50)
BEGIN
    --set @var=CURRENT_TIMESTAMP
	--select @var
	--return 99
	set @alldate=GETDATE()
	--set @docno =  CONVERT(nvarchar,getdate())
	set @loanid2=(select LoanTypeID from pf_LoanRegisters where personid=@persid and  batchno=@batchno)
	set @year=year(@docdate) set @mth=month(@docdate)
	if len(@mth) = 1 set @mth = '0' + @mth

	set @period = @year + @mth
	SET @svcno = (select SVC_NO from person where personid=@persid)
	set @docnoS = '%EX' + @svcno+'-'+ @loantype +'%'
	set @docno = 'EX' + @svcno+'-'+ @loantype
	set @docnor='R'+@docno
	--set @docno1 = 'EX'+@svcno+'-'+@loantype+'-'+CONVERT(nvarchar,@persid)
	set @docnor1='R'+@docno1
	set @prevdocno='L'+@period+@fundtype+@loanid2+@loantype
	set @acctcode =@loantype+'-'+@svcno

	select @prevdocno,@batchno,@acctcode

	declare rs cursor for
	select acctcode,dbamt,cramt,netamt,docno from npf_Histories where acctcode=@acctcode and batchNo=@batchno and docno=@periodH and left(docno,1)!='R'
	open rs
	fetch next from rs into @acctcode, @dbamt, @cramt, @netamt,@claimdocno
begin try
begin transaction
	while @@fetch_status=0
	begin

	select @acctcode, @dbamt, @cramt, @netamt,@loantype,@claimdocno

     set @loanact= (select loanAccount from pf_LoanRegisters where personid=@persid and batchno=@batchno)
	 set @loanid=(select LoanTypeID from pf_LoanRegisters where personid=@persid and  batchno=@batchno)
	 set @refno=(select LoanAppNo from pf_LoanRegisters where personid=@persid and  batchno=@batchno)
	 set @expaccount = (select trusteeacct from Pf_funds where Code = 10)
	 set @loandoc='R-'+@claimdocno
	 set @docnor1='EX'+@claimdocno
	 select @acctcode,@loanact,@expaccount


        execute @retcode = npf_Update_ledgerDB @globaluser, @fundtype,'JV',@acctcode, @cramt, @alldate,'LOAN REVERSAL',@loandoc, @refno,@batchno

        execute @retcode = npf_Update_ledgerCR @globaluser, @fundtype,'JV',@loanact, @cramt, @alldate,'LOAN REVERSAL',@docnor1, @refno,@batchno

	 fetch next from rs into @acctcode, @dbamt, @cramt, @netamt,@claimdocno
	end
	update pf_LoanRegisters set status=9, createdby=@globaluser,
				StatusAndStatusDate='LOAN REVERSE ON :'+   CONVERT(nvarchar,getdate()),loancount=loancount-1
				 where loantypeid=@loanid and LoanAppNo=@refno and loanaccount=@loanact

	--update person set isactive=1 where svc_no=@svcno

	 --update Npf_ClaimRegisters set status='Reversal' where svcno=@svcno and FundTypeID=@loantype

	close rs
	deallocate rs
	commit transaction
	  set @error='Successfully Reverse'
	  end try
		 begin catch
			rollback TRANSACTION
			set @error= 'Transaction Rolled Back'
		 end catch

END


GO

-- ===== npf_update_loanStatus
-- =============================================
-- Author:		<Author,,Chief>
-- Create date: <Create27/05/2020>
-- Description:	<Description,Update Person,    Register, Claim Register and Ledger tables>
-- =============================================
create PROCEDURE [dbo].[npf_update_loanStatus] (
@globaluser	nvarchar(20),
@batchno nvarchar(50),
@persid		integer,
@status nvarchar(50)
)
AS
BEGIN
   if(@status='RTD')
   begin
	update pf_LoanRegisters set createdby=@globaluser,
				StatusAndStatusDate='LOAN RTD'+ @status,loanstatus=@status,loancount=Tenure
				 where PersonID=@persid and batchNo=@batchno
	end
   else if(@status='STOP')
   begin
	update pf_LoanRegisters set createdby=@globaluser,
				StatusAndStatusDate='LOAN STOP',loanstatus=@status
				 where PersonID=@persid and batchNo=@batchno
	end
  else if(@status='REACTIVATE')
   begin
	update pf_LoanRegisters set createdby=@globaluser,
				StatusAndStatusDate='LOAN REACTIVATED',loanstatus=@status
				 where PersonID=@persid and batchNo=@batchno
	end

END


GO

-- ===== npf_updateloanregister
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_updateloanregister]


AS
declare @wdate1 nvarchar(10),@wdate date, @kount int, @loantypeid int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@amount money, @dbbal money, @crbal money, @diff integer, @expdate date, @ttinterest money,@theinterest money, @interest money, @ttenure integer
declare @loanact nvarchar(15), @loanact1 nvarchar(15), @intract nvarchar(9), @trusteeact nvarchar(9), @incomeact nvarchar(9),
		@liabilityact nvarchar(9),@persid integer, @thismth money, @tenure integer, @svcno nvarchar(10),@applno nvarchar(20)
declare @stp1 money, @stp2 money, @stp3 money, @stp4 money, @stp5 money, @stp6 money, @stp7 money, @stp8 money, @stp9 money, @stp10 money, @stp11 money,
	@stp12 money, @stp13 money, @stp14 money, @stp15 money, @stp16 money, @stp17 money, @stp18 money, @stp19 money, @stp20 money, @stp21 money, @stp22 money
declare @principal money, @fundact nvarchar(15), @profitact nvarchar(9), @rank integer, @contr_act nvarchar(15),@fundTypeId int,@loantype nvarchar(4)
       ,@reviewdate date,@reviewdate2 date,@effectivedate date,@rdate int, @edate int, @loancode nvarchar(10)

BEGIN
	declare rs cursor for
	select personid,loancount from testdata..pf_LoanRegisters where batchNo='B35_CAR REFURBISHING LOAN'
	open rs
	fetch next from rs into @persid,@loantypeid
	while @@fetch_status = 0
	begin

     update pf_LoanRegisters set loancount=@loantypeid where batchNo='B35_CAR REFURBISHING LOAN' and PersonID=@persid
	 select @persid,@loantypeid
	 fetch next from rs into @persid,@loantypeid

	end

	close rs
	deallocate rs

END


GO

-- ===== npf_Yearend_Processing
--- =============================================
-- Author:		CHIEF
-- Create date: 25/02/2020
-- Description:	Creates Load Ledger
-- =============================================
CREATE PROCEDURE [dbo].[npf_Yearend_Processing]
@globaluser nvarchar(20),
@fundcode   nvarchar(2)
AS
declare @acctcode nvarchar(15), @kount int, @pyear nvarchar(4), @pmonth  nvarchar(2), @period nvarchar(6),
		@opbal money, @dbbal money, @crbal money, @operiod nvarchar(6),@docno nvarchar(20)
BEGIN
	set @acctcode = (select profitacct from npffundType where code = @fundcode)		--GETS PROFIR RESERVE CODE
	set @pmonth = (select processingMonth from npffundType where code=@fundcode)
	if @pmonth <> 0 return 6					-- CHECKS THAT MONTHEND PROCESSING IS DONE AND YEAREND IS REQUIRED
	set @pyear = (select processingYear from npffundType where code=@fundcode)
--	set @period = @pyear + @pmonth
	set @opbal = (select sum(opbalance) from npf_ledgers where fundcode = @fundcode and left(acctcode,1) > '3')		--COLLECTS THE PROFIT OR LOSS FIGURE
	set @opbal=isnull(@opbal,0)
	UPDATE npf_ledgers set opbalance = 0  where fundcode = @fundcode and left(acctcode,1) > '3'		--CLEARS INCOME AND EXPENDITURE FIGURES
	set @kount = (select count(*) from npf_Ledgers  where fundcode = @fundcode and acctcode = @acctcode)
	if @kount >0
-- UPDATES PROFIT OR LOSS LEDGER
	begin
		update npf_ledgers set opbalance = opbalance + @opbal where fundcode = @fundcode  and acctcode = @acctcode
	end
	else
	begin
		insert into npf_ledgers (fundcode,acctcode,opbalance,adbbalance,crbalance,createdby,datecreated)
		values (@fundcode, @acctcode, @opbal, 0, 0, @globaluser, CURRENT_TIMESTAMP)
	end
	set @pmonth = @pmonth + 1
	set @pyear = @pyear + 1
	--if(@pmonth=13)
	--begin
	--  update npffundType set processingmonth = 1, processingyear = cast(@pyear as int) where code = @fundcode
	--end
	--else
	--begin
		update npffundType set processingmonth = cast(@pmonth as int), processingyear = cast(@pyear as int) where code = @fundcode
--	end
	declare rs cursor for
	select acctcode, opbalance from npf_ledgers where fundcode= @fundcode  and left(acctcode,1) < '4'
	open rs
	fetch next from rs into @acctcode, @opbal
	-- CREATES TRANSACTION RECORDS FOR OPEN BALANCES
	while @@fetch_status = 0
	begin
		if @opbal >= 0
		begin
			set @dbbal = @opbal
			set @crbal = 0
		end
		else
		begin
			set @dbbal = 0
			set @crbal = 0 - @opbal
		end
		set @period=@pyear+'00'
		set @docno = 'Open'+@fundcode+right(@period,4)
		insert into npf_histories (fundcode,acctcode,batchNo,docno,docdate,period,doctype,dbamt,cramt,netamt,remarks,datecreated,createdby)
	    values (@fundcode, @acctcode,@docno, @docno, current_timestamp, @period, 'CG', @dbbal,@crbal, @dbbal - @crbal, 'Opening Balance',current_timestamp,@globaluser)

		fetch next from rs into @acctcode, @opbal
	end


	close rs
	deallocate rs

END


GO

-- ===== sp_GetDefaulter
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sp_GetDefaulter]
	-- Add the parameters for the stored procedure here

AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
	SELECT Reg_Number,Surname,FirstName,MiddleName,SchoolName,[Period],Term,Amount from sr_Defaulter order by [Period]
END
GO

-- ===== sp_getPaymentproposalByregNum
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sp_getPaymentproposalByregNum]
	-- Add the parameters for the stored procedure here
	@RegNum nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
	SELECT * from temp_PaymentProposal where Req_Number=+@RegNum
END

GO

-- ===== sp_GetPaymentProposalByValue
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sp_GetPaymentProposalByValue]
	-- Add the parameters for the stored procedure here
	@proposalValue nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
	SELECT * from temp_PaymentProposal where Req_Number like '%'+@proposalValue+'%' or Surname like '%'+@proposalValue+'%' or FirstName like '%'+@proposalValue+'%'
END

GO

-- ===== sp_RemoveFromDiscrepancy
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sp_RemoveFromDiscrepancy]
	-- Add the parameters for the stored procedure here
	@Req_Number nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
	delete from temp_PaymentProposal where Req_Number=+@Req_Number
END

GO

-- ===== sp_UpdatePaymentProposal
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sp_UpdatePaymentProposal]
	-- Add the parameters for the stored procedure here
	@username nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

	declare @Req_Num nvarchar(50),@Firstname nvarchar(50),@Surname nvarchar(50),@middlename nvarchar(50),@schoolname nvarchar(50),@schoolcity nvarchar(50),
	@schoolType nvarchar(50),@period nvarchar(50),@term nvarchar(50),@amount decimal(18,2)

    -- drop the payment proposal recod for update
	--delete from temp_PaymentProposal

   declare st cursor for
   select Req_Number,[Period],term,Amount from temp_PaymentProposal where Amount>0

   open st
   fetch next from st into @Req_Num,@period,@term,@amount

   while @@Fetch_Status=0
   BEGIN
     INSERT INTO sr_PaymentRecord(Reg_Number,[Period],Term,Transdate,Amount,CreatedBy,CreatedDate)
	 values(@Req_Num,@period,@term,GETDATE(),@amount,@username,GETDATE())

    fetch next from st into @Req_Num,@period,@term,@amount
   END

  close st
  deallocate st
END

GO

-- ===== sr_AddToDefaulter
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_AddToDefaulter]
	-- Add the parameters for the stored procedure here
   @Reg_Number nvarchar(50),@Surname nvarchar(50) ,@FirstName nvarchar(50),@MiddleName nvarchar(50),@Schoolname nvarchar(50),@period nvarchar(50),@term nvarchar(50),
   @Amount decimal(18,2),@createdby nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

	IF NOT EXISTS(SELECT * FROM sr_Defaulter where Reg_Number=+@Reg_Number and Term=+@term and [Period]=+@period)
	BEGIN
	   INSERT into sr_Defaulter(Reg_Number,Surname,FirstName,MiddleName,[Period],Term,Amount,Remarks,CreatedBy,DateCreated,SchoolName)
	 VALUES(@Reg_Number,@Surname,@FirstName,@MiddleName,@period,@term,@amount,'Insurance was not remitted',@createdby,GETDATE(),@Schoolname)
	END

    -- Insert statements for procedure here

END


GO

-- ===== sr_FilterSchoolByStudent
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_FilterSchoolByStudent]
	-- Add the parameters for the stored procedure here

AS
declare @claimcount int,@studentcount int,@schoolid int,@school nvarchar(50),@schoolType nvarchar(50),@session nvarchar(20)
BEGIN
create table #temp_SchoolSummary(schoolName nvarchar(50),schoolType nvarchar(50),SchoolCount int,ClaimCount int,session nvarchar(20))
declare sc cursor for
select id,Schoolname,SchoolType from sr_SchoolRecord
open sc
fetch next from sc into @schoolid,@school,@schooltype
while @@FETCH_STATUS=0
begin
    set @studentcount=(select Count(*) from sr_StudentRecord where SchoolId=@schoolid and (Status='Active' or Status='On Claim'))
    set @claimcount=(select Count(*) from sr_StudentRecord where SchoolId=@schoolid and ClaimAmount>0 and (Status='Active' or Status='On Claim'))
	set @session=(select Period from sr_SchoolRecordControl)
	insert into #temp_SchoolSummary(schoolName,schoolType,SchoolCount,ClaimCount,session)
	values(@school,@schoolType,@studentcount,@claimcount,@session)

	fetch next from sc into @schoolid,@school,@schooltype
end
close sc
deallocate sc


	select * from #temp_SchoolSummary
	order by SchoolType
END

GO

-- ===== sr_GetActiveStudentPaymentProposalRecord
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetActiveStudentPaymentProposalRecord]
	-- Add the parameters for the stored procedure here
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;
	declare @term nvarchar(50),@period nvarchar(50),@RegNum nvarchar(50),@Surname nvarchar(50),@FirstName nvarchar(50),@MiddleName nvarchar(50),@schoolname nvarchar(50),@schoolcity nvarchar(50),@schooltype nvarchar(50)

	 DELETE FROM temp_PaymentProposal

	 select @period=[Period],@term=term from sr_SchoolRecordControl

	 declare st cursor for
	 SELECT Reg_Number,Surname,FirstName,MiddleName,Schoolname,SchoolCity,SchoolType from  sr_StudentRecord a join sr_SchoolRecord b on a.SchoolId=b.id
	 where a.Status='Active' and a.ExitReason is null
	 order by a.ClassId

	 open st
	 fetch next from st into @RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype

	 while @@FETCH_STATUS=0
	 begin

	 insert into temp_PaymentProposal(Req_Number,Surname,FirstName,MiddleName,Schoolname,SchoolCity,SchoolType,Period,Term)
	 values(@RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype,@period,@term)

	  fetch next from st into @RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype
	 end

	 close st
	 deallocate st

	 select Req_Number,  Surname+' '+FirstName+' '+MiddleName as Surname,Schoolname,SchoolCity,SchoolType,Period,term  from temp_PaymentProposal order by Schoolname

END

GO

-- ===== sr_GetActiveStudentPaymentProposalRecordBySchool
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetActiveStudentPaymentProposalRecordBySchool]
	-- Add the parameters for the stored procedure here
	@school nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;
	declare @term nvarchar(50),@period nvarchar(50),@RegNum nvarchar(50),@Surname nvarchar(50),@FirstName nvarchar(50),@MiddleName nvarchar(50),@schoolname nvarchar(50),@schoolcity nvarchar(50),@schooltype nvarchar(50)

	 DELETE FROM temp_PaymentProposal

	 select @period=[Period],@term=term from sr_SchoolRecordControl

	 declare st cursor for
	 SELECT a.Reg_Number,a.Surname,a.FirstName,a.MiddleName,b.Schoolname,b.SchoolCity,b.SchoolType from  sr_StudentRecord a join sr_SchoolRecord b on a.SchoolId=b.id
	 where a.Status='Active' and a.ExitReason is null and UPPER(b.Schoolname)=@school
	 order by a.ClassId

	 open st
	 fetch next from st into @RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype

	 while @@FETCH_STATUS=0
	 begin

	 insert into temp_PaymentProposal(Req_Number,Surname,FirstName,MiddleName,Schoolname,SchoolCity,SchoolType,Period,Term)
	 values(@RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype,@period,@term)

	  fetch next from st into @RegNum,@Surname,@FirstName,@MiddleName,@schoolname,@schoolcity,@schooltype
	 end

	 close st
	 deallocate st

	 select Req_Number, Surname+' '+FirstName+' '+MiddleName as Surname,Schoolname,SchoolCity,SchoolType,Period,term from temp_PaymentProposal order by Schoolname

END





GO

-- ===== sr_GetAllStudent
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetAllStudent]
AS
--declare @Reg_Number nvarchar(50),@Surname nvarchar(100),@FirstName nvarchar(100),@MiddleName nvarchar(50),@Sex nvarchar(50)
--,@Parentid int,@Guardianid int,@ParentalStatus nvarchar(50),@ClaimAmount money
BEGIN
	--create table #temp_student(
	--id int,
	--Reg_Number nvarchar(50),
	--Surname nvarchar(50),
	--FirstName nvarchar(50),
	--MiddleName nvarchar(50),
	--Email nvarchar(50),
	--Sex nvarchar(50),
	--Age int,
	--ParentName nvarchar(50),
	--Schoolname nvarchar(50),
	--SchoolCode nvarchar(50),
	--ClassCategory nvarchar(50),
	--ClassName nvarchar(50),
	--ParentalStatus nvarchar(50),
	--PhoneNumber nvarchar(50),
	--schoolId int,
	--[status] nvarchar(20)
	--)

	--insert into #temp_student(id,Reg_Number,Surname,FirstName,MiddleName,Email,Sex,Age,ParentName,Schoolname,SchoolCode,ClassCategory,ClassName,ParentalStatus,PhoneNumber,schoolId,[status])
	SELECT std.id,std.Reg_Number, std.Surname,std.FirstName,std.MiddleName,std.Email, std.Sex, std.Age,prt.Surname+' '+prt.OtherNames as ParentName,
	sch.Schoolname,std.SchoolCode,cls.ClassName, std.ClassCategory,std.ParentalStatus,std.PhoneNumber,std.SchoolId,std.ClassId,std.[status]
	FROM 		dbo.sr_STudentRecord as std  left outer JOIN
				 dbo.sr_ParentRecord as prt ON std.Parentid = prt.id left outer JOIN
				 dbo.sr_SchoolRecord as sch ON std.SchoolId = sch.id left outer JOIN
				 dbo.sr_GuardianRecord as grd ON std.Guardianid = grd.id left outer JOIN
				 dbo.sr_ClassRecord as cls ON std.ClassId = cls.id

--select id,Reg_Number,Surname,FirstName,MiddleName,Email,Sex,Age,ParentName,Schoolname,SchoolCode,ClassName,ClassCategory,ParentalStatus,PhoneNumber,SchoolId,[status] from #temp_student order by schoolid
END

GO

-- ===== sr_GetClaimRecord
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetClaimRecord]
AS
declare @Reg_Number nvarchar(50),@Surname nvarchar(100),@Schoolname nvarchar(100),@SchoolType nvarchar(50),@Sex nvarchar(50)
,@ParentName nvarchar(100),@ClassName nvarchar(50),@ParentalStatus nvarchar(50),@ClaimAmount money,@period nvarchar(20), @Age int
declare @sessionterm nvarchar(5),@FeeAmount money,@schoolid int,@classid int
BEGIN
delete from temp_claim
 --value(@Reg_Number,@Surname,@FirstName,@MiddleName,@Sex,@ParentName,@ClassName,@Schoolname,@SchoolType,@ClaimAmount,@FeeAmount)
	set @sessionterm=(select term from sr_SchoolRecordControl)

	declare rs cursor for
	SELECT std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName as surname, std.Sex, std.Age,prt.Surname+' '+prt.OtherNames as parentname,
	sch.Schoolname,std.SchoolCode,std.ClaimAmount,cls.ClassName,std.period
	FROM   dbo.sr_StudentRecord as std left outer JOIN
				 dbo.sr_ParentRecord as prt ON std.Parentid = prt.id left outer JOIN
				 dbo.sr_SchoolRecord as sch ON std.SchoolId = sch.id left outer JOIN
				 dbo.sr_ClassRecord as cls ON std.ClassId = cls.id
				 where std.ClaimAmount!=0
 open rs
 fetch  next from rs into @Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period
 while @@FETCH_STATUS=0
 begin

	set @schoolid=(select id from sr_SchoolRecord where Schoolname=@Schoolname and SchoolType=@SchoolType)
	set @classid=(select id from sr_ClassRecord where ClassName=@ClassName)
	--select @schoolid,@classid,@sessionterm,@period
	set @FeeAmount=(select Amount from sr_SchoolFeeTB where schoolid=@schoolid and classid=@classid and term=@sessionterm and period=@period)

	insert into temp_claim(Reg_Number,Surname,Sex,Age,ParentName,Schoolname,SchoolType,ClaimAmount,ClassName,Period,FeeAmount)
	values(@Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period,@FeeAmount)

    fetch next from rs into @Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period
 end
 close rs
 deallocate rs

 select Reg_Number,Surname,Sex,Age,ParentName,ClassName,Schoolname,SchoolType,ClaimAmount,FeeAmount,Period from temp_claim
END

GO

-- ===== sr_GetClaimRecordBySchool
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetClaimRecordBySchool]
@school nvarchar(50)
AS
declare @Reg_Number nvarchar(50),@Surname nvarchar(100),@Schoolname nvarchar(100),@SchoolType nvarchar(50),@Sex nvarchar(50)
,@ParentName nvarchar(100),@ClassName nvarchar(50),@ParentalStatus nvarchar(50),@ClaimAmount money,@period nvarchar(20), @Age int
declare @sessionterm nvarchar(5),@FeeAmount money,@schoolid int,@classid int
BEGIN
delete from temp_claim
 --value(@Reg_Number,@Surname,@FirstName,@MiddleName,@Sex,@ParentName,@ClassName,@Schoolname,@SchoolType,@ClaimAmount,@FeeAmount)
	set @sessionterm=(select term from sr_SchoolRecordControl)

	declare rs cursor for
	SELECT std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName as surname, std.Sex, std.Age,prt.Surname+' '+prt.OtherNames as parentname,
	sch.Schoolname,std.SchoolCode,std.ClaimAmount,cls.ClassName,std.period
	FROM   dbo.sr_StudentRecord as std left outer JOIN
				 dbo.sr_ParentRecord as prt ON std.Parentid = prt.id left outer JOIN
				 dbo.sr_SchoolRecord as sch ON std.SchoolId = sch.id left outer JOIN
				 dbo.sr_ClassRecord as cls ON std.ClassId = cls.id
				 where std.ClaimAmount!=0 and sch.Schoolname=@school
 open rs
 fetch  next from rs into @Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period
 while @@FETCH_STATUS=0
 begin

	set @schoolid=(select id from sr_SchoolRecord where Schoolname=@Schoolname and SchoolType=@SchoolType)
	set @classid=(select id from sr_ClassRecord where ClassName=@ClassName)
	--select @schoolid,@classid,@sessionterm,@period
	set @FeeAmount=(select Amount from sr_SchoolFeeTB where school=@schoolid and class=@classid and term=@sessionterm and period=@period)

	insert into temp_claim(Reg_Number,Surname,Sex,Age,ParentName,Schoolname,SchoolType,ClaimAmount,ClassName,Period,FeeAmount)
	values(@Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period,@FeeAmount)

    fetch next from rs into @Reg_Number,@Surname,@Sex,@Age,@ParentName,@Schoolname,@SchoolType,@ClaimAmount,@ClassName,@period
 end
 close rs
 deallocate rs

 select Reg_Number,Surname,Sex,Age,ParentName,ClassName,Schoolname,SchoolType,ClaimAmount,FeeAmount,Period from temp_claim
END

GO

-- ===== sr_GetClaimReport
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetClaimReport]
AS
--declare @Reg_Number nvarchar(50),@Surname nvarchar(100),@FirstName nvarchar(100),@MiddleName nvarchar(50),@Sex nvarchar(50)
--,@Parentid int,@Guardianid int,@ParentalStatus nvarchar(50),@ClaimAmount money
BEGIN
	create table #temp_claim(
	Reg_Number nvarchar(50),
	Surname nvarchar(50),
	FirstName nvarchar(50),
	MiddleName nvarchar(50),
	Sex nvarchar(50),
	Age int,
	ParentName nvarchar(50),
	Schoolname nvarchar(50),
	SchoolType nvarchar(50),
	ClaimAmount money,
	ClassName nvarchar(50),
	FeeAmount money,
	Transdate datetime,
	period nvarchar(20)
	)

	insert into #temp_claim(Reg_Number,Surname,FirstName,MiddleName,Sex,Age,ParentName,Schoolname,SchoolType,ClaimAmount,ClassName,FeeAmount,Transdate,period)
	SELECT std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName, std.FirstName, std.MiddleName, std.Sex, std.Age,prt.Surname+' '+prt.OtherNames,
	sch.Schoolname,std.SchoolCode,claim.Amount,cls.ClassName, cls.Schoolfee,claim.Transdate,std.period
	FROM   dbo.sr_ClaimRecord as claim left outer JOIN
				dbo.sr_STudentRecord as std on claim.reg_Number=std.Reg_Number left outer JOIN
				 dbo.sr_ParentRecord as prt ON std.Parentid = prt.id left outer JOIN
				 dbo.sr_SchoolRecord as sch ON std.SchoolId = sch.id left outer JOIN
				 dbo.sr_GuardianRecord as grd ON std.Guardianid = grd.id left outer JOIN
				 dbo.sr_ClassRecord as cls ON std.ClassId = cls.id

select Reg_Number,Surname,FirstName,MiddleName,Sex,Age,ParentName,Schoolname,SchoolType,ClassName,ClaimAmount,FeeAmount,Transdate,Period from #temp_claim order by Reg_Number,Transdate
END

GO

-- ===== sr_GetClaimSummary
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE sr_GetClaimSummary
@id int
AS
BEGIN

		select std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName as StudentName,sch.Schoolname as SchoolName,cls.ClassName,claim.VoucherNumber
		,claim.Amount as ClaimAmount,claim.AmountToDate,std.Period as [session],claim.Term,claim.Transdate,std.id as studentid
		from sr_ClaimRecord as claim left outer join
		sr_StudentRecord as std on claim.Reg_Number=std.Reg_Number left outer join
		sr_SchoolRecord as sch on std.schoolid=sch.id left outer join
		sr_ClassRecord as cls on std.classid=cls.id
		where std.id=@id

END


GO

-- ===== sr_GetNewClaimRecord
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_GetNewClaimRecord]
AS
BEGIN

 select Reg_Number,Surname,Sex,Age,ParentName,ClassName,Schoolname,SchoolType,ClaimAmount,FeeAmount,Period from temp_claim
END

GO

-- ===== sr_GetPaymentSummary
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE sr_GetPaymentSummary
@id int
AS
BEGIN

		select std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName as StudentName,sch.Schoolname as SchoolName,cls.ClassName
		,pay.Amount,std.Period as [session],pay.Transdate,std.id as studentid
		from sr_PaymentRecord as pay left outer join
		sr_StudentRecord as std on pay.Reg_Number=std.Reg_Number left outer join
		sr_SchoolRecord as sch on std.schoolid=sch.id left outer join
		sr_ClassRecord as cls on std.classid=cls.id
		where std.id=@id

END


GO

-- ===== sr_GetSchoolByClass
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_GetSchoolByClass]
	-- Add the parameters for the stored procedure here
	@classid int
AS
declare @schooltype nvarchar(50)
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here*
	set @schooltype=(select SchoolType from sr_ClassRecord where id=@classid)
	select * from sr_SchoolRecord where SchoolType=@schooltype
END
GO

-- ===== sr_GetSchoolByName
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetSchoolByName]
	-- Add the parameters for the stored procedure here
	@schoolName nvarchar(50)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here*
	select * from sr_SchoolRecord where Schoolname like '%'+@schoolName+'%'
END

GO

-- ===== sr_getSchoolCount
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE sr_getSchoolCount

AS
declare @schoolname nvarchar(50),@schoolid int,@studentcount int
BEGIN
declare sc cursor for
select id from sr_SchoolRecord
open sc
fetch next from sc into @schoolid
while @@FETCH_STATUS=0
begin
    set @studentcount=(select Count(*) from sr_StudentRecord where SchoolId=@schoolid)

	update sr_SchoolRecord set SchoolCount=@studentcount where id=@schoolid
	fetch next from sc into @schoolid
end
close sc
deallocate sc
END
select * from sr_SchoolRecord

GO

-- ===== sr_GetSession
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_GetSession]
AS

BEGIN
    select * from sr_SchoolRecordControl
END




GO

-- ===== sr_GetStudentCountUnderDescrepancy
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_GetStudentCountUnderDescrepancy]
	-- Add the parameters for the stored procedure here

AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
    SELECT COUNT(*) from temp_PaymentProposal where Amount is null
END

GO

-- ===== sr_GetStudentDescrePancyReport
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_GetStudentDescrePancyReport]
	-- Add the parameters for the stored procedure here

AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;

    -- Insert statements for procedure here
	SELECT Req_Number,Surname,FirstName,MiddleName,Schoolname,SchoolCity,SchoolType,Amount  from temp_PaymentProposal where Amount is null
END

GO

-- ===== sr_GetStudentNominalRoll
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE sr_GetStudentNominalRoll
	--@Status nvarchar(50)=null
	--@CommencementDate date=null,
	--@ParentalStatus nvarchar(50)=null,
	--@studentid int=0,
	--@ClassId int=0,
	--@SchoolId int=0
AS
declare @term nvarchar(3),@session nvarchar(20)
BEGIN
       set @term=(select term from sr_SchoolRecordControl)
	    set @session=(select Period from sr_SchoolRecordControl)

		select std.Reg_Number, std.Surname+' '+std.FirstName+' '+std.MiddleName as StudentName,sch.Schoolname as SchoolName,cls.ClassName
		,@session as [Session],std.ParentalStatus,cast(std.CommencementDate as varchar) as CommencementDate,std.Age,std.Sex,std.Email,par.Surname+' '+par.OtherNames as ParentName,
		gd.Surname+' '+gd.OtherNames as GuardianName, sch.Schoolname as SchoolName,std.PhoneNumber,std.ClassCategory,@term as Term,
		std.id as studentid,sch.id as schoolId,cls.id as classId,sch.SchoolType As SchoolCode
		from sr_StudentRecord as std  left outer join
		sr_SchoolRecord as sch on std.schoolid=sch.id left outer join
		sr_ParentRecord as par on std.Parentid=par.id left outer join
		sr_GuardianRecord as gd on std.Guardianid=gd.id left outer join
		sr_ClassRecord as cls on std.classid=cls.id


END


GO

-- ===== sr_initiateclaim
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_initiateclaim]
	@globaluser nvarchar(50),
	@regno nvarchar(50),
	@amount money
AS
BEGIN
	--insert into sr_ClaimRecord(Reg_Number,Transdate,Amount,CreatedBy,CreatedDate)
	--values(@regno,GETDATE(),@amount,@globaluser,getdate())

	update sr_StudentRecord set ClaimAmount=@amount,ClaimDate=getdate() where Reg_Number=@regno

END

GO

-- ===== sr_MigrateclaimToRegular
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_MigrateclaimToRegular]
AS
BEGIN

	update sr_StudentRecord set status='Active',ClaimDate=NULL where ClaimDate is not null and ClaimAmount=0 and ExitDate is null

END

GO

-- ===== sr_MigrateToNewSession
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_MigrateToNewSession]
	@scCreatedBy nvarchar(50)
AS
declare @session nvarchar(50),@session2 nvarchar(50),@newsession int,@newsession2 int,@finalsession nvarchar(20)
declare @scPeriod nvarchar(50),@scClassCategory nvarchar(50),@scClassId int,@scAmount money,
@scSchoolId int ,@scterm nvarchar(5),@oldsession nvarchar(20),@oldterm nvarchar(2)
BEGIN
 --set @oldterm=(select term from sr_SchoolRecordControl)
 --if(@oldterm=3)
 --begin
    set @oldterm=(select term from sr_SchoolRecordControl)
	set @oldsession=(select Period from sr_SchoolRecordControl)
	set @session=(select left(period,4) from sr_SchoolRecordControl)
	set @session2=(select right(period,4) from sr_SchoolRecordControl)

	set @newsession=cast(@session as int)+1
	set @newsession2=cast(@session2 as int)+1

	set @finalsession=cast(@newsession as varchar)+'/'+cast(@newsession2 as varchar)
    if(@oldterm=3)
	begin

		insert into sr_StudentRecordhist(Reg_Number,Surname,FirstName,MiddleName,Sex,SchoolCode,CommencementDate,Class,
		PhoneNumber,Email,Status,ExitDate,ExitReason,Age,ClassCategory,ParentalStatus,Guardianid,Parentid,ClassId,
		SchoolId,ClaimAmount,ClaimDate,Period)
		select Reg_Number,Surname,FirstName,MiddleName,Sex,SchoolCode,CommencementDate,Class,
		PhoneNumber,Email,Status,ExitDate,ExitReason,Age,ClassCategory,ParentalStatus,Guardianid,Parentid,ClassId,
		SchoolId,ClaimAmount,ClaimDate,Period from sr_StudentRecord

		--update sr_StudentRecord set period=@period where status='Active' or status='On Claim'

		update sr_StudentRecord set classid=classId+1, period=@finalsession
		where (status='Active' or status='On Claim') and SchoolCode='Primary' and ClassId<11 and ClassId>6 and Period=@oldsession

		update sr_StudentRecord set classid=classId+1,period=@finalsession
		where (status='Active' or status='On Claim') and SchoolCode='Secondary' and ClassId>=1 and ClassId<=5 and Period=@oldsession

		update sr_StudentRecord set Exitdate=getdate(), exitreason='Graduated', status='InActive'
		where (status='Active' or status='On Claim') and SchoolCode='Primary' and ClassId=12 and Period=@oldsession

		update sr_StudentRecord set Exitdate=getdate(), exitreason='Graduated', status='InActive'
		where (status='Active' or status='On Claim') and SchoolCode='Secondary' and ClassId=6 and Period=@oldsession


		declare sr cursor for
		select Period,ClassCategory,ClassId,Amount,CreatedBy,SchoolId,term from sr_SchoolFeeTB where period=@oldsession
		open sr
		fetch next from sr into @scPeriod,@scClassCategory,@scClassId,@scAmount,@scCreatedBy,@scSchoolId,@scterm
		while @@FETCH_STATUS=0
		begin
			insert into sr_schoolFeeTB (Period,ClassCategory,ClassId,Amount,CreatedBy,CreatedDate,SchoolId,term)
			values(@finalsession,@scClassCategory,@scClassId,@scAmount,@scCreatedBy,getdate(),@scSchoolId,@scterm)

			fetch next from sr into @scPeriod,@scClassCategory,@scClassId,@scAmount,@scCreatedBy,@scSchoolId,@scterm
		end
		close sr
		deallocate sr
		update sr_SchoolRecordControl set Period=@finalsession, term=1
	--end
 end
END




GO

-- ===== sr_MigrateToNewTerm
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[sr_MigrateToNewTerm]
AS
BEGIN

	update sr_SchoolRecordControl set term=term+1 where cast(term as int)<3

END

GO

-- ===== sr_UpdateClaimLedger
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_UpdateClaimLedger]
	@schoolname nvarchar(50),
	@globaluser nvarchar(100),
	@refno nvarchar(100)
AS
declare @reg_Number nvarchar(50),@School nvarchar(50),@ClassName nvarchar(50),@schoolfee money,@retcode tinyint,@trusteeact nvarchar(50),
@Creditamt money,@docRem nvarchar(50),@bankact nvarchar(50),@Debitamt money,@schname nvarchar(50),@sumamount money,@ClaimAmount money,@AmountToDedt money,
@session nvarchar(20),@term nvarchar(20), @SchoolId int,@ClassId int,@CurAmount money
BEGIN
set @session=(select period from sr_SchoolRecordControl)
set @term=(select term from sr_SchoolRecordControl)
if(@schoolname!='NULL')
begin
		declare k cursor for
		select Reg_Number,Schoolname,ClassName,FeeAmount from temp_claim where Schoolname=@schoolname
		open k
		fetch next from k into @reg_Number,@School,@ClassName,@schoolfee
		while @@FETCH_STATUS=0
		begin
		   set @ClassId=(select id from sr_ClassRecord where ClassName=@ClassName)
		   set @SchoolId=(select id from sr_SchoolRecord where Schoolname=@schoolname)
		   if(@schoolfee>0)
		   begin
			   set @ClaimAmount=(select ClaimAmount from sr_StudentRecord where Reg_Number=@reg_Number)
			   set @CurAmount=(select top 1 AmountToDate from sr_ClaimRecord where Reg_Number=@reg_Number order by id asc)

				if(@ClaimAmount<@schoolfee)
				begin
					set @AmountToDedt=@ClaimAmount
				end
				else
				begin
					set @AmountToDedt=@schoolfee
				end
				set @CurAmount=@CurAmount+@AmountToDedt
				insert into sr_ClaimRecord(Reg_Number,Transdate,Amount,VoucherNumber,CreatedBy,CreatedDate,period,Term,schoolid,classid,AmountToDate)
				values(@reg_Number,GETDATE(),@AmountToDedt,@refno,@globaluser,getdate(),@session,@term,@SchoolId,@ClassId,@CurAmount)

				update sr_StudentRecord set ClaimAmount=ClaimAmount-@AmountToDedt where Reg_Number=@reg_Number
			end
		fetch next from k into @reg_Number,@School,@ClassName,@schoolfee
		end
end
else
begin
		declare k cursor for
		select Reg_Number,Schoolname,ClassName,FeeAmount from temp_claim
		open k
		fetch next from k into @reg_Number,@School,@ClassName,@schoolfee
		while @@FETCH_STATUS=0
		begin
		    set @ClassId=(select id from sr_ClassRecord where ClassName=@ClassName)
		    set @SchoolId=(select id from sr_SchoolRecord where Schoolname=@schoolname)
		  if(@schoolfee>0)
		  begin
			set @ClaimAmount=(select ClaimAmount from sr_StudentRecord where Reg_Number=@reg_Number)
			set @CurAmount=(select top 1 AmountToDate from sr_ClaimRecord where Reg_Number=@reg_Number order by id asc)

			if(@ClaimAmount<@schoolfee)
			begin
				set @AmountToDedt=@ClaimAmount
			end
			else
			begin
				set @AmountToDedt=@schoolfee
			end
			set @CurAmount=ISNULL(@CurAmount,0)+ISNULL(@AmountToDedt,0)

			insert into sr_ClaimRecord(Reg_Number,Transdate,Amount,VoucherNumber,CreatedBy,CreatedDate,Period,Term,schoolid,classid,AmountToDate)
			values(@reg_Number,GETDATE(),@AmountToDedt,@refno,@globaluser,getdate(),@session,@term,@SchoolId,@ClassId,@CurAmount)

			update sr_StudentRecord set ClaimAmount=ISNULL(ClaimAmount,0)-@AmountToDedt where Reg_Number=@reg_Number
	   end
		fetch next from k into @reg_Number,@School,@ClassName,@schoolfee
		end

end
END

GO

-- ===== sr_UpdateClaimRein
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].sr_UpdateClaimRein
            @reg_num nvarchar(50),
            @school nvarchar(50),
            @classs nvarchar(50),
            @amount money,
			@refno nvarchar(100),
            @globaluser nvarchar(50)
AS
declare @sumamount money,@ClaimAmount money,@AmountToDedt money,
@session nvarchar(20),@term nvarchar(20), @SchoolId int,@ClassId int,@CurAmount money
BEGIN
			set @session=(select period from sr_SchoolRecordControl)
			set @term=(select term from sr_SchoolRecordControl)

		   set @ClassId=(select id from sr_ClassRecord where ClassName=@Classs)
		   set @SchoolId=(select id from sr_SchoolRecord where Schoolname=@school)

		   set @ClaimAmount=(select ClaimAmount from sr_StudentRecord where Reg_Number=@reg_num)
		   set @CurAmount=(select top 1 AmountToDate from sr_ClaimRecord where Reg_Number=@reg_num order by id desc)

		   set @CurAmount=isnull(@CurAmount,0)+@amount
		   insert into sr_ClaimRecord(Reg_Number,Transdate,Amount,VoucherNumber,CreatedBy,CreatedDate,period,Term,schoolid,classid,AmountToDate)
		   values(@reg_num,GETDATE(),@amount,@refno,@globaluser,getdate(),@session,@term,@SchoolId,@ClassId,@CurAmount)

		   update sr_StudentRecord set ClaimAmount=ClaimAmount-@amount where Reg_Number=@reg_num

END

GO

-- ===== sr_UpdatePaymentProposal
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[sr_UpdatePaymentProposal]
	-- Add the parameters for the stored procedure here
	@Req_Number nvarchar(50),@amount decimal(18,2),@schoolname nvarchar(100)
AS
BEGIN
	-- SET NOCOUNT ON added to prevent extra result sets from
	-- interfering with SELECT statements.
	SET NOCOUNT ON;


    -- Insert statements for procedure here
	update temp_PaymentProposal set Amount=+@amount where Req_Number=+@Req_Number and Schoolname=+@schoolname


END
GO

-- ===== updateclaim
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE updateclaim
AS
declare  @cdate nvarchar(12),@cbatch nvarchar(20),@date2 date
BEGIN
declare rs cursor for
select ('20'+right(batchno,2)+'-'+substring(batchno,10,2)+'-01'),BatchNo from Npf_ClaimRegisters where cast(appdate as date)=cast('2022-02-01' as date) order by appdate desc

open rs
fetch next from rs into @cdate,@cbatch
while @@FETCH_STATUS=0
begin
	set @date2=cast(@cdate as date)
    update Npf_ClaimRegisters set appdate=@date2 where BatchNo=@cbatch
	fetch next from rs into @cdate,@cbatch
end
close rs
deallocate rs
END


GO

-- ===== UpdateClaimQ
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE UpdateClaimQ

AS
declare @clid int,@regno nvarchar(30),@amt money
BEGIN
declare sr cursor for
select surName, Amount from sr_claimUpdateTB
open sr
fetch next from sr into @regno,@amt
while @@FETCH_STATUS=0
begin
   update sr_StudentRecord set ClaimAmount=@amt,ClaimDate=GETDATE() where Reg_Number=@regno

   fetch next from sr into @regno,@amt
end
close sr
deallocate sr
END

GO

-- ===== UpdateClassID
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE UpdateClassID

AS
declare @clid int,@cls nvarchar(10),@stdid int
BEGIN
declare sr cursor for
select class,id from sr_StudentRecord
open sr
fetch next from sr into @cls,@stdid
while @@FETCH_STATUS=0
begin
  set @clid=(select id from sr_ClassRecord where ClassName=@cls)
   update sr_StudentRecord set ClassId=@clid where id=@stdid

   fetch next from sr into @cls,@stdid
end
close sr
deallocate sr
END

GO

-- ===== updatepersonnn
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
CREATE PROCEDURE [dbo].[updatepersonnn]
AS
declare @sno varchar(20), @rate varchar(20), @sname varchar(30), @mname varchar(30), @fname varchar(50)
declare @dob date, @doj date,@dob1 varchar(30), @doj1 varchar(30), @sdate date, @state  varchar(30), @lga varchar(30), @geo  varchar(10), @cnt integer
declare @stateid integer, @lgaid integer, @rateid integer, @geoid integer ,@sex nvarchar(3),@maritalstatus nvarchar(3),@Factory nvarchar(30)
,@Bankcode nvarchar(30),@BankACNumber nvarchar(30),@taxed nvarchar(30),@gradelevel nvarchar(30),@gradetype nvarchar(30),@payrollclass int,
 @emolumentform nvarchar(30),@ext nvarchar(300),@email nvarchar(30)
BEGIN
	Declare rs cursor for
	SELECT sn,name1,name2,name3,left(title,4),right(title,4),right(title,2),left(birth,4),
	        right(birth,4),right(birth,2),bank,bankno,homeadd
		  FROM loadperson
open rs
	Fetch from rs into @sno, @sname,@mname,@rate,@emolumentform,@taxed,@gradelevel,@state,@lga,@geo,@BankACNumber,@ext,@email

	set @cnt=0
  WHILE @@FETCH_STATUS=0
	begin
		set @cnt = @cnt + 1

		set @rateid = (select id from ranks where description=@rate)
		set @rateid=isnull(@rateid,21)

	set @dob1=@emolumentform+'/'+left(@taxed,2)+'/'+@gradelevel
    set @doj1=@state+'/'+left(@lga,2)+'/'+@geo
	set @dob=@dob1
    set @doj=@doj1
	--select @doj,@dob,@doj1,@dob1

	--return 77

		insert into person(SVC_NO,LastName,FirstName,rank,accountno,homeaddress,email,senioritydate,BirthDate)
		values(@sno, @sname,@mname,@rateid,@BankACNumber,@ext,@email,@doj,@dob)


   Fetch from rs into @sno, @sname,@mname,@rate,@emolumentform,@taxed,@gradelevel,@state,@lga,@geo,@BankACNumber,@ext,@email
	END
	close rs
	deallocate rs
END
	select @cnt,@sno

	--select * from person

	--select distinct(name3)   FROM loadperson

	--select * from ranks

GO

-- ===== UpdatePStatuss
-- =============================================
-- Author:		<Author,,Name>
-- Create date: <Create Date,,>
-- Description:	<Description,,>
-- =============================================
create PROCEDURE [dbo].[UpdatePStatuss]

AS
declare @clid int,@status nvarchar(10),@stdid nvarchar(50)
BEGIN
declare sr cursor for
select svc,stat from UPDATEPSTATUS
open sr
fetch next from sr into @stdid,@status
while @@FETCH_STATUS=0
begin
   update sr_StudentRecord set ParentalStatus=@status where Reg_Number=@stdid

   fetch next from sr into @stdid,@status
end
close sr
deallocate sr
END

GO

-- ===== V_TRIALBALANCE
CREATE VIEW dbo.V_TRIALBALANCE
AS
SELECT dbo.mainacts.maincode, dbo.mainacts.description AS maindesc, dbo.npf_Charts.acctcode, dbo.npf_Charts.description AS subdesc, dbo.npf_Ledgers.opbalance, dbo.npf_Ledgers.adbbalance, dbo.npf_Ledgers.crbalance,
             dbo.npf_Ledgers.opbalance + dbo.npf_Ledgers.adbbalance - dbo.npf_Ledgers.crbalance AS amount
FROM   dbo.npf_Ledgers INNER JOIN
             dbo.npf_Charts ON dbo.npf_Ledgers.acctcode = dbo.npf_Charts.acctcode INNER JOIN
             dbo.mainacts ON dbo.npf_Charts.mainAccountCode = dbo.mainacts.maincode

GO
