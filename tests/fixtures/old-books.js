'use strict';

/*
 * The old books, made up: every row here is invented, in the shape of docs/legacy/ledger-structure/navyaccount.sql and with the
 * faults that docs/legacy/old-books.md and differences.md name. The same rows are read from files (tests/db/old-books.test.js)
 * and from a SQL Server (tests/import).
 *
 *   books()                 { tables, membersUnder, stays }, as scripts/import/old.repo.js reads them
 *   students(tables, n)     n more ordinary students, for the time it takes
 *   ACCOUNTS_OF_MEMBERS     the rows of npf_Charts that are a member's, which must never be read
 */
const { TABLES, STAYS } = require('../../scripts/import/old.repo');

const RANKED = 'Officers'.slice(0, -1).toUpperCase(); // as the old pages store it
const full = (table, rows) => rows.map((r, i) => ({ ...Object.fromEntries(Object.keys(TABLES[table]).map((c) => [c, null])), [Object.keys(TABLES[table])[0]]: String(i + 1), ...r }));
const amounts = (of) => Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`amount${String(i + 1).padStart(2, '0')}`, of(i + 1)]));

const LISTS = {
  ranks: full('ranks', [
    { Description: 'TRAINEE' }, { Description: 'Ordinary  Seaman ' }, { Description: 'LT CDR' }, { Description: 'Able-Seaman' }, { Description: 'Flag Cadet' }, { Description: 'Master of the Old Boats' }, { Description: '  ' },
    { Id: '21', Description: 'contract' }, { Id: '22', Description: 'Retired' }, { Id: '23', Description: 'Alhaji' },
  ]),
  py_Banks: full('py_Banks', [
    { bankcode: '011', bankname: 'First Made-up Bank', branchname: 'Apapa' }, { bankcode: '011 ', bankname: 'FIRST MADE-UP BANK', branchname: 'Ojo' },
    { bankcode: '044', bankname: 'Second Made-up Bank', branchname: 'Marina' }, { bankcode: '055', bankname: 'Third Made-up Bank' }, { bankcode: '055', bankname: 'Third Bank of Invention' },
    { bankcode: '058', bankname: 'Renamed Bank' }, { bankcode: '070', bankname: 'Other Code Bank' }, { bankname: 'Made-up Microfinance' }, { bankcode: '099', bankname: ' ' },
  ]),
  sr_state: full('sr_state', [
    { code: 'LA', description: 'LAGOS STATE' }, { code: 'NA', description: 'Niger' }, { code: 'ABJ', description: 'F.C.T' }, { code: 'RI', description: 'Rivers' }, { code: 'XX', description: 'Made-up State' }, { code: 'ZZ' },
  ]),
  sr_lga: full('sr_lga', [
    { code: 'L01', description: 'OJO', statecode: 'LA', stateid: '1' }, { code: 'N01', description: 'Minna', statecode: 'NA', stateid: '2' }, { code: 'L07', description: 'Made-up Creek', statecode: 'LA ', stateid: '1' },
    { code: 'L07', description: 'Made-up Island', stateid: '1' }, { code: 'Q01', description: 'Nowhere', statecode: 'QQ' }, { code: 'Q02', description: 'Two States', statecode: 'LA', stateid: '4' }, { code: 'L08', statecode: 'LA' },
  ]),
};

const CHART = {
  npf_Balsheets: full('npf_Balsheets', [{ bl_code: 'A1', bl_desc: 'Cash and Banks' }, { bl_code: 'a2 ', bl_desc: ' Investments' }, { bl_code: 'A3', bl_desc: 'Loans' }, { bl_code: 'C1', bl_desc: 'Capital' }, { bl_code: 'D 1', bl_desc: 'One of Two' }, { bl_code: 'D1', bl_desc: 'The Other' }, { bl_code: 'E-1', bl_desc: 'With a Hyphen' }]),
  ac_accounttypes: full('ac_accounttypes', [{ ac_type: '1', ac_typedesc: 'Assets' }, { ac_type: '2', ac_typedesc: 'Liabilities' }]),
  sub_Types: full('sub_Types', [{ subtype: '1', subtypedesc: 'GL ACCOUNT' }, { subtype: '4', subtypedesc: 'Bank Accounts' }, { subtype: 'Z', subtypedesc: 'Nobody Knows' }]),
  mainacts: full('mainacts', [
    { maincode: '1300', description: 'BANKS', npf_balsheet_bl_code: 'A1', subtype: '4', shortname: 'BANKS' }, { maincode: '1410', description: 'Welfare  Investments', npf_balsheet_bl_code: 'A2', subtype: '1' },
    { maincode: '1420', description: 'NAVIP and DF Investments', npf_balsheet_bl_code: 'A2', subtype: '1', shortname: 'NAVIP AND DF' }, { maincode: '1510', description: 'Welfare Loans', npf_balsheet_bl_code: 'A3', subtype: '2' },
    { maincode: '1530', description: 'Car Loans', npf_balsheet_bl_code: 'A3', subtype: '2' }, { maincode: '3200', description: 'Capital', npf_balsheet_bl_code: 'C1', subtype: '1' },
    { maincode: '1460', description: 'Nobody’s Yet', npf_balsheet_bl_code: 'A2', subtype: '1' }, { maincode: '1470', description: 'Line Deleted', npf_balsheet_bl_code: 'GONE', subtype: '1' },
    { maincode: 'AB12', description: 'Not a Number', npf_balsheet_bl_code: 'A1', subtype: '1' }, { maincode: '1480', description: 'Twice', npf_balsheet_bl_code: 'A1', subtype: '1' }, { maincode: '14 80', description: 'Twice Again', npf_balsheet_bl_code: 'A1', subtype: '1' },
    { maincode: '1490', description: 'Wrong Fund', npf_balsheet_bl_code: 'A1', subtype: '1' }, { maincode: '1495', description: 'Strange Kind', npf_balsheet_bl_code: 'A1', subtype: 'Z' },
  ]),
  npf_Charts: full('npf_Charts', [
    { acctcode: '1300-0001', description: 'First Made-up Bank, Apapa', mainAccountCode: '1300' }, { acctcode: '1300-0002 ', description: 'SECOND MADE-UP BANK', mainAccountCode: '1300' }, { acctcode: '1410-0007', description: 'Treasury Bills', mainAccountCode: '1410' },
    { acctcode: '3200-0001', description: 'General Capital' }, { acctcode: '1510-0001', description: 'Welfare Loans, General', mainAccountCode: '1510' }, { acctcode: '1410-12', description: 'Short Number', mainAccountCode: '1410' },
    { acctcode: '1420-0001', description: 'Under Another', mainAccountCode: '1410' }, { acctcode: '1460-0001', description: 'With No Fund', mainAccountCode: '1460' }, { acctcode: '1470-0001', description: 'Its Main Is Out', mainAccountCode: '1470' },
    { acctcode: '1300-0003', description: 'Twice', mainAccountCode: '1300' }, { acctcode: '1300 -0003', description: 'Twice Again', mainAccountCode: '1300' }, { acctcode: '1300-0009', mainAccountCode: '1300' },
  ]),
};
const ACCOUNTS_OF_MEMBERS = [['1510-MU/0001', 'HIDDEN PERSON ONE', '1510'], ['1510-MU/0002', 'HIDDEN PERSON TWO', '1510'], ['1530-MU/0001', 'HIDDEN PERSON ONE', '1530']];

const LOANS = {
  Pf_loanType: full('Pf_loanType', [
    { Code: '10', Description: 'WELFARE LOAN', Tenure: '24', Interest: '6', loanacct: '1510-0001' }, { Code: '20', Description: 'Car Refurbishing Loan', Tenure: '24', Interest: '4', loanacct: '1530' },
    { Code: '30', Description: 'No Account', Tenure: '12', Interest: '5' }, { Code: '40', Description: 'Two Rates', Tenure: '12', Interest: '5', loanacct: '1510' }, { Code: '50', Description: 'Under No Fund', Tenure: '12', loanacct: '1460-0001' },
  ]),
  npf_loantypereview: full('npf_loantypereview', [
    { LoanType: '10', ReviewDate: '2020-05-08', Interestrate: '12' }, { LoanType: '10', ReviewDate: '2010-01-01', Interestrate: '6' }, { LoanType: '20', ReviewDate: '2010-02-03', Interestrate: '6' },
    { LoanType: '40', ReviewDate: '2015-01-01', Interestrate: '5' }, { LoanType: '40', ReviewDate: '2015-01-01', Interestrate: '7' }, { LoanType: '20', ReviewDate: '0001-01-01', Interestrate: '9' }, { LoanType: '77', ReviewDate: '2015-01-01', Interestrate: '7' },
  ]),
  loanPerRank: full('loanPerRank', [
    { loantype: '10', ...amounts((n) => `${n * 1000}.0000`) }, { loantype: '20', ...amounts(() => '500000.0000') }, { loantype: '40', ...amounts((n) => (n === 2 ? '10.1250' : '10.0000')) }, { loantype: '77', ...amounts(() => '1.0000') },
  ]),
};

const CLASSES = ['JSS 1', 'JSS2', 'JS 3', 'SSS 1', 'SS 2', 'SS3', 'PRY 1', 'Pri. 2', 'Primary 3', 'PRIMARY 4', 'Primary5', 'PRY 6'];
const SCHOOL = {
  sr_SchoolRecord: full('sr_SchoolRecord', [
    { SchoolCode: 'S01', Schoolname: 'NNSS  OJO', SchoolAddress: 'Made-up Barracks', SchoolState: 'LA', SchoolCity: 'L01', SchoolType: 'Secondary', SchoolCount: '0' }, { SchoolCode: 'PX9', Schoolname: 'NNPS Ojo', SchoolState: 'LA', SchoolType: 'Primary', SchoolCount: '0' },
    { SchoolCode: 'T20', Schoolname: 'NNSS Made-up Town', SchoolAddress: '1 Made-up Road', SchoolState: 'RI', SchoolCity: 'L01', SchoolType: 'SECONDARY', SchoolCount: '350' }, { SchoolCode: 'T21', Schoolname: 'NNPS Without an Address', SchoolState: 'LA', SchoolCity: 'L01', SchoolType: 'Primary', SchoolCount: '0' },
    { SchoolCode: 'S02', Schoolname: 'NNSS Another Name', SchoolAddress: '2 Made-up Road', SchoolState: 'LA', SchoolCity: 'L01', SchoolType: 'Secondary', SchoolCount: '0' },
  ]),
  sr_ClassRecord: full('sr_ClassRecord', [...CLASSES.map((ClassName, i) => ({ ClassName, SchoolType: i < 6 ? 'Secondary' : 'Primary', Schoolfee: i ? '0.0000' : '15000.0000' })), { ClassName: 'Nursery 1', SchoolType: 'Primary', Schoolfee: '0.0000' }]),
  sr_SchoolFeeTB: full('sr_SchoolFeeTB', [
    { Period: '2022/2023', term: '1', School: '0', ClassCategory: 'Primary', ParentStatus: 'Rating', Type: 'Day', Amount: '25000.00' }, { Period: '2022/23', term: '1', School: '0', ClassCategory: 'SECONDARY', ParentStatus: RANKED, Type: 'boarding', Amount: '110000.50' },
    { Period: '2022/2023', term: '1', School: '0', ClassCategory: 'Primary', ParentStatus: 'Ratings', Type: 'Day', Amount: '25000.00' }, { Period: '2022/2023', term: '2', School: '0', ClassCategory: 'Primary', ParentStatus: 'Civilian', Type: 'Day', Amount: '40000.00' },
    { Period: '2022/2023', term: '2', School: '0', ClassCategory: 'Primary', ParentStatus: 'Civilian', Type: 'Day', Amount: '45000.00' }, { Period: '2022/2023', term: '1', School: '1', ClassCategory: 'Secondary', ParentStatus: 'Rating', Type: 'Day', Amount: '30000.00' },
    { Period: '2022/2023', term: '9', School: '0', ClassCategory: 'Primary', ParentStatus: 'Rating', Type: 'Day', Amount: '25000.00' }, { Period: '2022/2023', term: '3', School: '0', ClassCategory: 'Primary', ParentStatus: 'Rating', Type: 'Day', Amount: '0.00' },
  ]),
  sr_SchoolRecordControl: full('sr_SchoolRecordControl', [{ Period: '2022/2023', term: '1' }]),
  sr_ParentRecord: full('sr_ParentRecord', [
    { Reg_Number: 'tt 1000', Surname: 'member1', OtherNames: 'T', Workclass: 'Military' }, { Reg_Number: 'TT/9999', Surname: 'Faraway', OtherNames: 'Ada', Workclass: 'Military' }, { Reg_Number: 'TT/1001', Surname: 'Different', OtherNames: 'Person', Workclass: 'Military' },
    { Surname: 'Trader', OtherNames: 'Bisi', Workclass: 'Civilian' }, { Reg_Number: 'nil', Surname: 'Childless', OtherNames: 'Kola', Workclass: 'Military' },
  ]),
  sr_GuardianRecord: full('sr_GuardianRecord', [{ Surname: 'Keeper', OtherNames: 'Ngozi', PhoneNumber: '08030000001', Email: 'N/A', Address: '3 Made-up Road' }, { Surname: 'Silent', OtherNames: 'Musa', PhoneNumber: 'nil' }, { Surname: 'Spare', OtherNames: 'Ene', PhoneNumber: '08030000002' }]),
};

const student = (n, more) => ({
  Reg_Number: `MU/${String(n).padStart(4, '0')}`, Surname: `Surname${n}`, FirstName: `First${n}`, Sex: n % 2 ? 'F' : 'M', CommencementDate: '2021-09-13', PhoneNumber: '', Email: '', Status: 'Active', ExitDate: '0001-01-01', Age: '12',
  ParentalStatus: 'RATING', ClassId: '1', SchoolId: '1', Class: 'JSS 1', ...more,
});
const STUDENTS = [
  student(1, { Parentid: '1', MiddleName: '  Middle ' }), student(2, { Parentid: '2', SchoolId: '2', ClassId: '8' }), student(3, { Parentid: '3' }), student(4, { Guardianid: '1', ParentalStatus: 'CIVILIAN' }), student(5, { Guardianid: '2' }),
  student(6, { Reg_Number: 'mu/ 0006' }), student(6, { Surname: 'Somebody', FirstName: 'Else', Reg_Number: 'MU/0006' }), student(7, { Age: '0' }), student(8, { CommencementDate: '0001-01-01' }),
  student(9, { ExitDate: '2023-07-21', ExitReason: 'Graduated' }), student(10, { Status: 'InActive' }),
  student(11, { ClaimAmount: '200000.0000', ClaimDate: '2022-10-04' }), student(12, { ClaimAmount: '150000.0000', ClaimDate: '2022-10-04', Parentid: '4', Guardianid: '3' }), student(13, { ClaimAmount: '0.0000' }),
  student(14, { ClaimAmount: '400000.0000', ClaimDate: '2022-10-04', ExitDate: '2023-07-21', ExitReason: 'GRADUATED', Status: 'Inactive' }), student(15, { Status: 'ONCLAIM' }),
  student(16, { ClaimAmount: '100000.0000', ClaimDate: '2022-10-04' }), student(17, { ClaimAmount: '100.1250', ClaimDate: '2022-10-04' }), student(18, { PhoneNumber: 'N/A', Email: 'nil', ParentalStatus: RANKED, SchoolId: '3', ClassId: '6' }),
  student(19, { SchoolId: '4', ClassId: '7' }), student(20, { SchoolId: '2', ClassId: '13' }), student(21, { ClaimAmount: '0.0000', ClaimDate: '2022-10-04' }), student(22, { ExitDate: '2023-07-21', ExitReason: 'Travelled' }), student(23, { PhoneNumber: 'call the father' }),
];
const claim = (n, more) => ({ Reg_Number: `MU/${String(n).padStart(4, '0')}`, Period: '2022/2023', Term: '1', AmountToDate: '0.00', ...more });
const CLAIMS = [
  claim(12, { Amount: '200000.0000' }), claim(12, { Term: '2', Amount: '50000.0000', VoucherNumber: 'V/1', AmountToDate: '50000.00' }), claim(13, { Amount: '200000.0000', VoucherNumber: 'V/2', AmountToDate: '200000.00' }),
  claim(16, { Amount: '400000.0000' }), claim(99, { Amount: '200000.0000' }), claim(11, { Amount: '5.0000', VoucherNumber: 'V/3', DeletedDate: '2022-12-01' }),
];

function books() {
  const tables = structuredClone({ ...LISTS, ...CHART, ...LOANS, ...SCHOOL, sr_StudentRecord: full('sr_StudentRecord', STUDENTS), sr_ClaimRecord: full('sr_ClaimRecord', CLAIMS), pf_Funds: [], Npf_ClaimRegisters: [], pf_LoanRegisters: [], person: [] });
  return { tables, membersUnder: [{ main: '1510', count: '2' }, { main: '1530', count: '1' }], stays: STAYS.map(([name, , why], i) => ({ name, why, count: i })) };
}
function students(tables, n) {
  tables.sr_StudentRecord.push(...full('sr_StudentRecord', Array.from({ length: n }, (_, i) => student(10000 + i, { SchoolId: i % 2 ? '1' : '2', ClassId: String(i % 2 ? 1 + (i % 6) : 7 + (i % 6)), Parentid: i % 50 ? null : '1' }))).map((r, i) => ({ ...r, id: String(1000 + i) })));
  return tables;
}

/**
 * What the first try on the real old books found, each on rows of its own (docs/waves/wave-11a-old-setup-and-school.md): MU/0040 on. The
 * classes before Primary 1 are 14 to 17. Almost no student has a commencement date, so these have none unless a row says so.
 */
const NONE = '0001-01-01';
function blanks(tables) {
  const more = (table, rows) => { const from = tables[table].length; tables[table].push(...full(table, rows).map((r, i) => ({ ...r, id: String(from + 1 + i) }))); };
  more('sr_ClassRecord', ['CRECHE', 'KG', 'NUR 1', 'NUR 2'].map((ClassName) => ({ ClassName, SchoolType: 'Primary', Schoolfee: '0.0000' })));
  const lacking = (n, rest) => student(n, { CommencementDate: NONE, SchoolId: '2', ClassId: '7', ...rest });
  more('sr_StudentRecord', [
    lacking(40, { Sex: '', Age: '0', ParentalStatus: 'Guard', ClassId: '14', Parentid: '2' }), lacking(41, { Sex: 'MM', ParentalStatus: 'CIVILAIN', ClassId: '15' }), lacking(42, { Sex: ' F', ParentalStatus: 'CIVLIAN', ClassId: '16' }),
    lacking(43, { Sex: ' M', ParentalStatus: 'civilan', ClassId: '17' }), lacking(44, { Sex: 'X', Age: '45', ParentalStatus: 'CILIVIAN' }), lacking(45, { Age: 'ten', ParentalStatus: 'OFF', CommencementDate: '2099-01-01' }),
    ...['MDCO', 'MBCO', 'A/SOL', 'Navy', 'D', 'CB', 'CD', 'Army', 'NCO', ''].map((ParentalStatus, i) => lacking(46 + i, { ParentalStatus })),
    lacking(56, { PhoneNumber: 'call me', Email: 'not an address' }), lacking(57, { Surname: '' }), lacking(58, { FirstName: ' ' }), lacking(59, { ParentalStatus: 'Guard', Parentid: '1' }),
    lacking(60, { Sex: '', Age: '0', ParentalStatus: 'Guard', ExitDate: '2023-07-21', ExitReason: 'Graduated' }), lacking(61, { Sex: '', Age: '0', ParentalStatus: 'Guard', ClaimAmount: '150000.0000', ClaimDate: '2022-10-04' }),
  ]);
  more('sr_SchoolFeeTB', Array.from({ length: 12 }, (_, i) => ({ Period: '2022/2023', term: '1', [i % 2 ? 'School' : 'Class']: '2', ClassCategory: 'Primary', ParentStatus: 'Rating', Type: 'Day', Amount: '30000.00' })));
  return tables;
}

/** 12,712 students with the blanks in the numbers of the first try, and no other row of a student. */
function shaped(tables) {
  const WORDS = ['NCO', 'MDCO', 'MBCO', 'A/SOL', 'Navy', 'D', 'CB', 'CD', 'Army', 'Xyz'];
  tables.sr_StudentRecord = [];
  tables.sr_ClaimRecord = [];
  blanks(tables);
  tables.sr_StudentRecord = full('sr_StudentRecord', Array.from({ length: 12712 }, (_, i) => student(20000 + i, {
    SchoolId: '2', ClassId: String(i < 1220 ? 14 + (i % 4) : 7 + (i % 6)), CommencementDate: i < 12709 ? NONE : '2021-09-13', Surname: i >= 12000 && i < 12016 ? '' : `Family${i}`,
    ...(i < 470 ? { Sex: i % 2 ? '' : '?' } : {}), ...(i >= 400 && i < 469 ? { Age: '0' } : {}), ...(i >= 1000 && i < 1500 ? { ParentalStatus: WORDS[i % 10] } : {}), ...(i >= 2000 && i < 2004 ? { PhoneNumber: 'call me' } : {}),
  })));
  return tables;
}

module.exports = { books, blanks, shaped, students, ACCOUNTS_OF_MEMBERS };
