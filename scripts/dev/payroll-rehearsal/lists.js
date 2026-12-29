'use strict';

/*
 * The lists payroll needs before it can work a month. None came with the structure, so these are made up from what payroll's
 * code and procedures ask of them: the rows BT02 to BT05 of py_stdrate, the row 999 of py_tax, the class table, the pay codes with
 * how each is worked out, the salary scale, the amounts by rank, the months of the year and the lists of codes and names.
 */
const { insert } = require('./databases');
const { CLASSES, CENTRAL, START } = require('./settings');

const YES = { bpay: 'Yes', yearend: 'No', Status: 'Active' };
const NO = { bpay: 'No', yearend: 'No', Status: 'Active' };
// bpay: everybody paid gets it; perc: R an amount by rank, P a part of another code (dependence); std: that part, or the interest of a loan
const CODES = [
  { PaymentType: 'BP300', elmDesc: 'CONSOLIDATED SALARY', ...YES, ipis: 'No' },
  { PaymentType: 'BT350', elmDesc: 'HARDSHIP ALLOWANCE', ...YES, perc: 'R', ipis: 'No' },
  { PaymentType: 'PT330', elmDesc: 'UNIFORM ALLOWANCE', ...NO, ipis: 'No' },
  { PaymentType: 'PR301', elmDesc: 'PENSION', ...YES, perc: 'P', dependence: 'BP300', std: 8, ipis: 'No' },
  { PaymentType: 'PR401', elmDesc: 'NAVIP CONTRIBUTION', ...NO, ipis: 'No' },
  { PaymentType: 'PR402', elmDesc: 'DEPENDANT FUND CONTR', ...NO, ipis: 'Yes' },
  { PaymentType: 'PR409', elmDesc: 'NAVIP ARREARS', ...NO, ipis: 'No' },
  { PaymentType: 'PL501', elmDesc: 'WELFARE LOAN', ...NO, std: 0, ipis: 'No' },
  { PaymentType: 'FP310', elmDesc: 'FREE PAY', ...NO, ipis: 'No' },
];

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const TITLES = [['CAPT', 'CAPTAIN'], ['CDR', 'COMMANDER'], ['LCDR', 'LIEUTENANT COMMANDER'], ['LT', 'LIEUTENANT'], ['SLT', 'SUB LIEUTENANT'], ['MWO', 'MASTER WARRANT OFFICER'], ['WO', 'WARRANT OFFICER'],
  ['CPO', 'CHIEF PETTY OFFICER'], ['PO', 'PETTY OFFICER'], ['LS', 'LEADING SEAMAN'], ['AB', 'ABLE SEAMAN'], ['OS', 'ORDINARY SEAMAN'], ['TR', 'TRAINEE']];
const two = (n) => String(n).padStart(2, '0');

/** The yearly amount of a step of a grade on the made-up scale. */
const yearly = (grade, step) => 600000 + grade * 120000 + step * 6000;

async function central(conn) {
  await conn.query(`USE \`${CENTRAL}\``);
  await insert(conn, 'py_payrollclass', CLASSES.map((c) => ({ classcode: c.code, classname: c.name, status: 'active', db_name: c.database })));
  await insert(conn, 'py_paysystem', [{ comp_code: 'NAVY', comp_name: 'MADE UP PAYROLL', Processyear: START.year, processmonth: START.month, salaryscale: 'Yes', mthly_tax: 'No' }]);
  await insert(conn, 'ac_months', MONTHS.map((m, i) => ({ cmonth: two(i + 1), mthdesc: m })));
  await insert(conn, 'py_title', TITLES.map(([Titlecode, Description]) => ({ Titlecode, Description })));
  await insert(conn, 'py_status', [['A', 'ACTIVE'], ['C', 'CONTRACT'], ['S', 'SUSPENDED']].map(([StatusCode, StatusDescrip]) => ({ StatusCode, StatusDescrip })));
  await insert(conn, 'py_exittype', [['RET', 'RETIREMENT'], ['DEA', 'DEATH'], ['DIS', 'DISMISSAL']].map(([Name, Description]) => ({ Name, Description })));
  await insert(conn, 'py_relationship', [['WIF', 'WIFE'], ['HUS', 'HUSBAND'], ['SON', 'SON'], ['BRO', 'BROTHER']].map(([RShipcode, Relationship]) => ({ RShipcode, Relationship })));
  await insert(conn, 'py_gradelevel', Array.from({ length: 17 }, (_, i) => ({ grade_no: two(i + 1), grade_desc: `LEVEL ${i + 1}`, No: two(i + 1) })));
  await insert(conn, 'py_salarygroup', [{ groupcode: 'NAVY', grpdesc: 'MADE UP SCALE' }]);
  await insert(conn, 'py_salaryscale', Array.from({ length: 17 }, (_, i) => ({
    salcode: 'NAVY', saltype: 'BP300', grade: two(i + 1), ...Object.fromEntries(Array.from({ length: 20 }, (__, s) => [`step${s + 1}`, yearly(i + 1, s + 1)])),
  })));
  await insert(conn, 'py_navalcommand', [['WNC', 'WESTERN COMMAND'], ['ENC', 'EASTERN COMMAND']].map(([navalcmd, name]) => ({ navalcmd, name })));
  await insert(conn, 'ac_costcentre', [['NHQ', 'HEADQUARTERS'], ['BEE', 'NNS MADE UP']].map(([unitcode, unitdesc]) => ({ unitcode, unitdesc })));
  await insert(conn, 'py_bank', [['044', 'FIRST MADE UP BANK'], ['058', 'SECOND MADE UP BANK']].map(([bankcode, bankname]) => ({ bankcode, branchcode: '001', bankname, branchname: 'HEAD OFFICE' })));
}

async function ofClass(conn, database) {
  await conn.query(`USE \`${database}\``);
  const { year, month } = START;
  // BT05: the year, the month, the month before, and how far the month has come (sat and sun)
  await insert(conn, 'py_stdrate', [{ type: 'BT05', ord: year, mth: month, pmth: month - 1, sat: 0, sun: 0 }, { type: 'BT02' }, { type: 'BT03' }, { type: 'BT04', sat: 9999 }].map((r) => ({ ord: 0, mth: 0, pmth: 0, sat: 0, sun: 0, ...r })));
  await insert(conn, 'py_tax', [{ INTER: '999', val: 0, perc: 0, cumval: 0, lowbound: 0 }]);
  // the import of the IPPIS file looks the month up in the class's own database, not in the central one
  if (database !== CENTRAL) await insert(conn, 'ac_months', MONTHS.map((m, i) => ({ cmonth: two(i + 1), mthdesc: m })));
  const keys = ['PaymentType', 'elmDesc', 'perc', 'std', 'maxi', 'bpay', 'yearend', 'Status', 'dependence', 'ipis'];
  await insert(conn, 'py_elementtype', CODES.map((c) => Object.fromEntries(keys.map((k) => [k, c[k]]))));
  await insert(conn, 'py_payperrank', [{ one_type: 'BT350', ...Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`one_amount${two(i + 1)}`, 5000 + i * 500])) }]);
}

async function fill(conn) {
  await central(conn);
  for (const c of CLASSES) await ofClass(conn, c.database);
}

module.exports = { CODES, MONTHS, fill };
