'use strict';

/*
 * The made-up people: ten in each class, the same ten parts in each. Every name, number and account is invented.
 *
 *   1  works the payroll of the class          2  has a loan                          3  is on contract, with free pay
 *   4  leaves in the second month              5, 6  have the same names              7  changes class between the months (class 3 only)
 *   8  has not filled the yearly form: payroll pays nobody without it                 9  left long ago; old rows of theirs are still there
 *   10 married, with children and a next of kin
 */
const { insert } = require('./databases');
const { CENTRAL, CLASSES } = require('./settings');

const TITLES = { 1: ['CAPT', 'CDR', 'LT/CDR', 'LT', 'S/LT'], 2: ['MWO', 'WO'], 3: ['PO', 'PO'], 4: ['LS'], 5: ['AB', 'OS'], 6: ['TR'] };
const GRADES = { 1: 12, 2: 9, 3: 7, 4: 5, 5: 3, 6: 1 };
const SURNAMES = ['ABARIGO', 'BELLOMI', 'CHUKWUDO', 'DANTARO', 'EZEKWA', 'EZEKWA', 'GARBANA', 'HASSIBU', 'IGBOKA', 'JATTORI'];
const OTHERS = ['ADAORA A', 'BASHIR B', 'CHIDI C', 'DORCAS D', 'EMEKA E', 'EMEKA E', 'GBENGA G', 'HALIMA H', 'IFEANYI I', 'JUMOKE J'];
const two = (n) => String(n).padStart(2, '0');

/** NN/7101 is the first of class 1. The tenth of class 6 has a number longer than the ten characters IPPIS lines hold. */
const number = (classCode, i) => (classCode === '6' && i === 10 ? 'NN/760010/TR' : `NN/7${classCode}${two(i)}`);

function person(classCode, i) {
  const c = Number(classCode);
  const titles = TITLES[classCode];
  return {
    Empl_ID: number(classCode, i),
    Surname: SURNAMES[i - 1],
    OtherName: OTHERS[i - 1],
    Title: titles[(i - 1) % titles.length],
    Sex: i % 2 ? 'F' : 'M',
    Factory: 'NHQ',
    Location: i % 2 ? 'NHQ' : 'BEE',
    command: i % 2 ? 'WNC' : 'ENC',
    Birthdate: `19${70 + c * 3}${two(i)}15`,
    DateEmpl: `20${two(c * 2)}0601`,
    datepmted: '20240701',
    DateLeft: i === 9 ? '20250831' : null,
    exittype: i === 9 ? 'RET' : null,
    Status: i === 3 ? 'C' : 'A',
    gradelevel: `${two(GRADES[classCode])}01`,
    gradetype: 'NAVY',
    payrollclass: classCode,
    taxed: 'No',
    rent_subsidy: 'No',
    emolumentform: i === 8 ? 'No' : 'Yes',
    Bankcode: i % 2 ? '044' : '058',
    bankbranch: '001',
    BankACNumber: String(3000000000 + c * 1000 + i),
    StateofOrigin: 'LAGOS',
    email: `person${classCode}${two(i)}@example.test`,
    gsm_number: `0800000${c}${two(i)}0`,
    password: null,
    force_change: 0,
  };
}

const everybody = () => CLASSES.flatMap((c) => Array.from({ length: 10 }, (_, i) => person(c.code, i + 1)));
const operator = (classCode) => number(classCode, 1);

/** What each is paid and has taken off, as it is typed on Payments / Deductions: yearly amounts for P, the whole loan and its months for L. */
function entries(classCode) {
  const row = (i, type, amtp, payind, nomth = 0, more = {}) => ({ Empl_id: number(classCode, i), type, amtp, payind, nomth, mak1: 'No', mak2: 'No', amttd: 0, ...more });
  const base = Number(classCode) * 1200;
  return [
    ...[1, 2, 3, 4, 5, 6, 7, 10].map((i) => row(i, 'PR401', 24000 + base + i * 120, 'P')),
    row(2, 'PL501', 60000, 'L', 12),
    row(4, 'PL501', 36000, 'L', 6),
    row(7, 'PL501', 48000, 'L', 8),
    row(1, 'PT330', 12000, 'P'),
    row(10, 'PT330', 12000, 'P'),
    row(3, 'FP310', 6000, 'P'),
    row(5, 'PR409', 100, 'P', 0, { mak1: 'Yes' }), // the mark empties the amount: a deduction of nought
    row(6, 'PR409', 10000, 'P'), // 833.333... a month
  ];
}

async function fill(conn, { hash }) {
  await conn.query(`USE \`${CENTRAL}\``);
  const people = everybody();
  await insert(conn, 'hr_employees', people.map((p) => ({ ...p, password: hash })));
  for (const c of CLASSES) {
    const at = number(c.code, 10);
    // the import of the IPPIS file looks for its people in the class's own database: without this copy it would skip everybody but class 1
    if (c.database !== CENTRAL) await insert(conn, `\`${c.database}\`.hr_employees`, people.filter((p) => p.payrollclass === c.code));
    await insert(conn, 'spouse', [{ Empl_ID: at, spname: 'MADE UP SPOUSE', spactive: 1, marrieddate: '2005-04-02' }]);
    await insert(conn, 'children', [{ Empl_ID: at, chname: 'FIRST CHILD', chactive: 1, dateofbirth: '2010-05-06' }, { Empl_ID: at, chname: 'SECOND CHILD', chactive: 1, dateofbirth: '2014-07-08' }]);
    await insert(conn, 'nextofkin', [{ Empl_ID: at, FirstName: 'KIN', LastName: 'JATTORI', RShipcode: 'WIF', MobileNumber: '08000000000', NextofkinType: 'PRIMARY', IsActive: 1 }]);
    // the rows the ninth left behind in the class database when they went
    await insert(conn, `\`${c.database}\`.py_masterpayded`, [{ his_Empno: number(c.code, 9), his_type: 'PR401', amtthismth: '1500.000', totamtpayable: '18000.000', totpaidtodate: '9000.000', payindic: 'P' }]);
  }
}

module.exports = { fill, everybody, entries, number, operator };
