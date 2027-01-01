'use strict';

/*
 * The old database (SQL Server), restored somewhere for this alone. It is only ever read, by named columns: no password, sign-in
 * record, balance, contribution or posting is asked for, and of what stays behind only how many there are. The loans and the claims are
 * read for what members still have and owe (steps/claims-paid.js, steps/opening.js); the register's own count of months is not.
 *
 * Every value comes as text, an amount with all its decimals, so that none passes through a floating number on the way.
 */
const { Refusal } = require('./refusal');

// table: { column: what it is }
const TABLES = Object.freeze({
  py_Banks: { Id: 'int', bankcode: 'text', bankname: 'text', branchname: 'text' },
  ranks: { Id: 'int', Description: 'text' },
  sr_state: { id: 'int', code: 'text', description: 'text' },
  sr_lga: { id: 'int', code: 'text', description: 'text', statecode: 'text', stateid: 'int' },
  npf_Balsheets: { Id: 'int', bl_code: 'text', bl_desc: 'text' },
  ac_accounttypes: { Id: 'int', ac_type: 'text', ac_typedesc: 'text' },
  sub_Types: { Id: 'int', subtype: 'text', subtypedesc: 'text' },
  mainacts: { Id: 'int', maincode: 'text', description: 'text', npf_balsheet_bl_code: 'text', subtype: 'text', shortname: 'text' },
  npf_Charts: { Id: 'int', acctcode: 'text', description: 'text', mainAccountCode: 'text', subtype: 'text', balSheetCode: 'text' },
  Pf_loanType: { Id: 'int', Code: 'text', Description: 'text', Tenure: 'text', Interest: 'text', loanacct: 'text' },
  npf_loantypereview: { Id: 'int', LoanType: 'text', ReviewDate: 'date', Interestrate: 'int' },
  loanPerRank: { Id: 'int', loantype: 'text', ...Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`amount${String(i + 1).padStart(2, '0')}`, 'money'])) },
  sr_SchoolRecord: { id: 'int', SchoolCode: 'text', Schoolname: 'text', SchoolAddress: 'text', SchoolCity: 'text', SchoolLGA: 'text', SchoolState: 'text', SchoolType: 'text', SchoolCount: 'int' },
  sr_ClassRecord: { id: 'int', ClassName: 'text', SchoolType: 'text', Schoolfee: 'money' },
  sr_SchoolFeeTB: { id: 'int', Period: 'text', term: 'text', School: 'text', Class: 'text', ClassCategory: 'text', Amount: 'decimal', ParentStatus: 'text', Type: 'text' },
  sr_SchoolRecordControl: { id: 'int', Period: 'text', term: 'text' },
  sr_StudentRecord: {
    id: 'int', Reg_Number: 'text', Surname: 'text', FirstName: 'text', MiddleName: 'text', Sex: 'text', CommencementDate: 'date', Class: 'text', PhoneNumber: 'text', Email: 'text', Status: 'text',
    ExitDate: 'date', ExitReason: 'text', Age: 'int', ClassCategory: 'text', ParentalStatus: 'text', Guardianid: 'int', Parentid: 'int', ClassId: 'int', SchoolId: 'int', ClaimAmount: 'money', ClaimDate: 'date',
  },
  sr_ParentRecord: { id: 'int', Reg_Number: 'text', Surname: 'text', OtherNames: 'text', Workclass: 'text' },
  sr_GuardianRecord: { id: 'int', Surname: 'text', OtherNames: 'text', Address: 'text', PhoneNumber: 'text', Email: 'text' },
  sr_ClaimRecord: { id: 'int', Reg_Number: 'text', Period: 'text', Term: 'text', VoucherNumber: 'text', Transdate: 'date', Amount: 'money', DeletedDate: 'date', AmountToDate: 'decimal' },
  pf_Funds: { Id: 'int', Code: 'text', Description: 'text' },
  Npf_ClaimRegisters: {
    Id: 'int', svcno: 'text', FundTypeID: 'text', Beneficiary: 'text', appdate: 'date', status: 'text', statusdate: 'date', TotalContribution: 'money', interest: 'money', loan: 'money', AmountDue: 'money',
    amountPaid: 'money', Remark: 'text', BatchNo: 'text', acctno: 'text', bank: 'int',
  },
  pf_LoanRegisters: { Id: 'int', PersonID: 'int', batchNo: 'text', LoanTypeID: 'int', ApproveDate: 'date', EffectiveDate: 'date', Amount: 'money', Status: 'text', loanstatus: 'text', LoanAppNo: 'text', remarks: 'text' },
  person: { PersonID: 'int', SVC_NO: 'text' },
});
// a member's own account is never read, only how many stand under each main account; of the people, only the numbers of those who borrowed
const ONLY = { npf_Charts: 'WHERE [ispersonel] = 0', person: 'WHERE [PersonID] IN (SELECT [PersonID] FROM [pf_LoanRegisters])' };
const MEMBERS_UNDER = "SELECT LEFT(LTRIM([acctcode]), 4) AS [main], CAST(COUNT(*) AS varchar(20)) AS [count] FROM [npf_Charts] WHERE [ispersonel] = 1 GROUP BY LEFT(LTRIM([acctcode]), 4) ORDER BY 1";

// what stays behind, counted: [name, table, why]
const LATER = 'Left for the day the new books begin and the accounts office’s figures';
const STAYS = Object.freeze([
  ['Payments of school fees, 2022/2023', 'sr_PaymentRecord', 'One old term, never charged or posted here'],
  ['Defaulters', 'sr_Defaulter', 'They belong to the same old term'],
  ['Students as they stood in earlier sessions', 'sr_StudentRecordHist', 'Copies of the students, kept by the old program'],
  ['User accounts', 'AspNetUsers', 'Each person gets a new account here. No password is read'],
  ['Roles', 'AspNetRoles', 'The roles here are made on Roles and Permissions'],
  ['Roles of users', 'AspNetUserRoles', 'Given again with the new accounts'],
  ['Menus', 'Menus', 'The menu here is the program’s own'],
  ['Menu groups', 'MenuGroups', 'The menu here is the program’s own'],
  ['Menus of roles', 'RoleMenus', 'What a role may open is set on Roles and Permissions'],
  ['Members', 'person', 'Members come from payroll alone'],
  ['Balances', 'npf_Ledgers', LATER], ['Postings', 'npf_Histories', LATER], ['Contributions', 'npf_contrdisc', LATER],
]);

const SQL = { text: (c) => c, int: (c) => `CONVERT(varchar(20), ${c})`, money: (c) => `CONVERT(varchar(50), ${c}, 2)`, decimal: (c) => `CONVERT(varchar(50), ${c})`, date: (c) => `CONVERT(varchar(10), ${c}, 23)` };
const selectOf = (table) => `SELECT ${Object.entries(TABLES[table]).map(([c, kind]) => `${SQL[kind](`[${c}]`)} AS [${c}]`).join(', ')} FROM [${table}] ${ONLY[table] || ''} ORDER BY 1`;

// this computer or a container on it, whose certificate the server made for itself; any other server has to show a real one
const NEAR = /^(localhost|127\.|::1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
/** settings: { host, port, database, user, password }. The driver is a development dependency: this never runs on the server. */
async function connect(settings) {
  let mssql;
  try { mssql = require('mssql'); } catch (_) { throw new Refusal('The SQL Server driver is not installed here. It is a development dependency: run npm ci without --omit=dev.'); } // eslint-disable-line global-require
  const pool = new mssql.ConnectionPool({
    server: settings.host, port: settings.port, database: settings.database, user: settings.user, password: settings.password, connectionTimeout: 15000, requestTimeout: 300000,
    pool: { max: 1, min: 0 }, options: { encrypt: true, trustServerCertificate: NEAR.test(settings.host), readOnlyIntent: true, appName: 'import:read' },
  });
  return pool.connect();
}

/** The database cannot be written by this sign-in, whatever this program did: it stands read only, or the sign-in may only read. */
async function assertReadOnly(pool) {
  const [r] = (await pool.request().query("SELECT CONVERT(varchar(20), DATABASEPROPERTYEX(DB_NAME(), 'Updateability')) AS how, HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'INSERT') + HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'UPDATE') + HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'DELETE') AS may")).recordset;
  if (r.how !== 'READ_ONLY' && r.may !== 0) throw new Refusal('The old database can still be written to. Set it to read only first (docs/runbooks/old-records.md, step 2).');
}

/** Everything that is brought in, and how many of the rest: { tables: { name: rows }, membersUnder, stays }. */
async function readAll(pool) {
  const ask = async (sql) => (await pool.request().query(sql)).recordset.map((r) => ({ ...r }));
  const tables = {};
  for (const name of Object.keys(TABLES)) tables[name] = await ask(selectOf(name));
  const membersUnder = await ask(MEMBERS_UNDER);
  const stays = [];
  for (const [name, table, why] of STAYS) stays.push({ name, why, count: Number.parseInt((await ask(`SELECT CAST(COUNT(*) AS varchar(20)) AS n FROM [${table}]`))[0].n, 10) });
  return { tables, membersUnder, stays };
}

module.exports = { TABLES, STAYS, connect, assertReadOnly, readAll };
