'use strict';

/*
 * Every case of docs/waves/wave-11b-balances-from-payroll.md, made up, for books that begin on 01/12/2026: payroll's history, the old
 * register of loans, the old claims, and what has to be set up before. The members are those of tests/db/harness.js, TT/1000 on.
 * Fund ALP takes PR308 and PR317 and lends the welfare loan; BET takes PR305 and PR315 and lends the car loan.
 * With a third fund in `w.funds.c`, that one lends the welfare loan.
 *
 *   history()               { sheets, csv }: rows for a workbook and for a second file
 *   books()                 the old books with nothing in them but this
 *   setUp(db, w)            loan types and rates, claim types, and a number a member had before
 *   matches(db, w, leave)   Pay Codes, without those in `leave`
 */
const made = require('./old-books');
const { CLASSES, row } = require('./payroll-history');
const { TABLES } = require('../../scripts/import/old.repo');

const LAST = '202611';
const number = (i) => `TT/${1000 + i}`;
const next = (p) => (p.endsWith('12') ? `${Number.parseInt(p.slice(0, 4), 10) + 1}01` : `${p.slice(0, 4)}${String(Number.parseInt(p.slice(4), 10) + 1).padStart(2, '0')}`);
/** n rows, a month after another; `skip` leaves some months out. */
function months(from, n, more, { skip = [] } = {}) {
  const out = [];
  for (let p = from; out.length < n; p = next(p)) if (!skip.includes(p)) out.push(row({ by: 'ippis', code: 'PL306', period: p, ...more, amount: typeof more.amount === 'function' ? more.amount(out.length) : more.amount }));
  return out;
}
const yearly = (n, code, years, amount, more = {}) => years.map((y) => row({ number: n, period: `${y}05`, code, amount, ...more }));
const [C0, C1] = CLASSES;

function history() {
  const first = [
    row({ number: 'ZZ/0', period: '201501', code: 'PY001', amount: 1 }), row({ by: 'ippis', number: 'ZZ/0', period: '201901', code: 'PY001', amount: 1 }), // where each source's history begins
    // 0: NAVIP twice in 2020, and both count: 30,000.00; one amount that is not to the kobo; one of the month the books begin in
    row({ number: number(0), period: '201805', code: 'PR308', amount: 10000 }), row({ number: number(0), period: '202003', code: 'PR308', amount: '10000' }), row({ number: number(0), period: '202009', code: 'PR317', amount: '1.0E+4' }),
    row({ number: number(0), period: '202105', code: 'PR308', amount: '5.125' }), row({ number: number(0), period: '202612', code: 'PR308', amount: 700 }),
    // 1: changed class, the older years in both, one of them different: 10,000 + 12,000 + 12,000
    ...yearly(number(1), 'PR308', [2018], 10000), ...yearly(number(1), 'PR308', [2019], 11000),
    // 2: written in several ways, both codes of the Dependant Fund: 5,000 + 2,500
    row({ number: 'TT 1002', period: '202205', code: 'PR305', amount: 5000 }), row({ number: 'tt/1002 ', period: '202305', code: 'PR315', amount: 2500 }),
    // 3: part of it under the number this member had before: 10,000 + 10,000
    ...yearly('OLD/77', 'PR308', [2016], 10000), ...yearly(number(3), 'PR308', [2022], 10000),
    // 4: an old claim paid 10,000 and 5,000 more; 5: more than was deducted; 6: a dependant's
    ...yearly(number(4), 'PR308', [2016, 2017, 2018, 2019], 10000), ...yearly(number(5), 'PR308', [2016], 10000), ...yearly(number(6), 'PR305', [2016, 2017, 2018], 3000),
    // nobody's: 3,000.50, and 1,000 less the 400 an old claim paid
    row({ number: 'XX/1', period: '202205', code: 'PR308', amount: '3000.50' }), row({ number: 'XX/2', period: '202205', code: 'PR308', amount: 1000 }),
    ...months('202603', 5, { number: 'XX/3', amount: 14000 }),
    // 7: in the register; October in both sources and different there: IPPIS's counts
    ...months('202602', 10, { number: number(7), amount: '11666.67' }), row({ number: number(7), period: '202610', code: 'PL306', amount: '11000', lent: '250000' }), row({ number: number(7), period: '202609', code: 'PL306', amount: '11666.67', lent: '250000' }),
    // 8: payroll alone knows it, 300,000.00; 9: not a whole number of hundreds
    ...months('202603', 9, { number: number(8), amount: 14000 }), ...months('202606', 6, { number: number(9), code: 'PL318', amount: 10000 }),
    // 10: stopped early; 11: stopped in the register; 12: from before the history; 14: repaid
    ...months('202502', 5, { number: number(10), amount: 5600 }), ...months('202601', 3, { number: number(11), amount: 5600 }), ...months('201901', 10, { number: number(12), amount: 5600 }), ...months('202001', 24, { number: number(14), amount: 5600 }),
    // 13: the car loan to the Navy's payroll, falling every month, nothing lent: 20 x 30,000 less 100 x 190
    ...months('202401', 20, { number: number(13), by: 'payroll', code: 'PL311', amount: (i) => 30000 - i * 100 }),
    // 16: October 2024 is missing for everybody, November and December and two months of 2025 for this member
    ...months('202409', 22, { number: number(16), amount: '11666.67' }, { skip: ['202410', '202411', '202412', '202503', '202504'] }),
  ];
  const second = [
    ...yearly(number(1), 'PR308', [2018], 10000, { payroll: C1 }), ...yearly(number(1), 'PR308', [2019, 2021], 12000, { payroll: C1 }),
    // 15: a car loan in the register, one month left
    ...months('202501', 23, { number: number(15), payroll: C1, code: 'PL311', amount: '22083.33' }),
  ];
  // the last month of the Navy's payroll comes in a second file
  return { sheets: { [C0]: first, [C1]: second, hicaddata2: [] }, csv: [row({ number: number(0), period: LAST, code: 'PY001', amount: 5 })] };
}

const blank = (table, rows) => rows.map((r, i) => ({ ...Object.fromEntries(Object.keys(TABLES[table]).map((c) => [c, null])), [Object.keys(TABLES[table])[0]]: String(i + 1), ...r }));
const old = (table, rows) => blank(table, rows);
const loan = (i, more) => ({ PersonID: String(100 + i), batchNo: 'B7', LoanTypeID: '1', ApproveDate: '2024-01-01', EffectiveDate: '2026-01-15', Amount: '120000.0000', Status: '9', LoanAppNo: `MU${i}W2601`, ...more });
const claim = (svcno, more) => ({ svcno, FundTypeID: '10', Beneficiary: `Payee of ${svcno}`, appdate: '2023-02-01', status: 'Approved', statusdate: '2023-03-01', TotalContribution: '0.0000', interest: '0.0000', loan: '0.0000', AmountDue: '0.0000', amountPaid: '0.0000', bank: '1', ...more });

function tables() {
  return {
    pf_Funds: old('pf_Funds', [{ Code: '10', Description: 'NAVIP' }, { Code: '20', Description: 'Dependant  Fund' }, { Code: '30', Description: 'Some Other Fund' }]),
    Npf_ClaimRegisters: old('Npf_ClaimRegisters', [
      claim(number(4), { TotalContribution: '10000.0000', interest: '5000.0000', loan: '2000.0000', AmountDue: '13000.0000', acctno: '0123456789', BatchNo: 'C1' }),
      claim(number(5), { TotalContribution: '30000.0000', AmountDue: '30000.0000', Beneficiary: 'First Payee' }), claim(number(5), { TotalContribution: '20000.0000', AmountDue: '20000.0000', Beneficiary: 'Second Payee' }),
      claim('tt 1006', { FundTypeID: '20', TotalContribution: '4000.0000', AmountDue: '4000.0000', Beneficiary: 'A Dependant', status: 'Pending', amountPaid: '4000.0000' }),
      claim('XX/2', { TotalContribution: '400.0000', AmountDue: '400.0000' }), claim(number(7), { TotalContribution: '9.0000', AmountDue: '9.0000', status: 'Pending' }),
      claim(number(8), { TotalContribution: '9.0000', AmountDue: '10.0000' }), claim(number(9), { FundTypeID: '30', TotalContribution: '9.0000', AmountDue: '9.0000' }),
    ]),
    pf_LoanRegisters: old('pf_LoanRegisters', [
      loan(7, { Amount: '250000.0000' }), loan(10, { EffectiveDate: '2025-01-10', loanstatus: 'RTD' }), loan(11, { EffectiveDate: '2025-12-15', loanstatus: 'STOP' }),
      loan(15, { LoanTypeID: '2', Amount: '500000.0000', EffectiveDate: '2024-12-20' }), loan(8, { Status: '1' }), loan(30, { PersonID: '999' }),
    ]),
    person: old('person', [7, 8, 10, 11, 15].map((i) => ({ PersonID: String(100 + i), SVC_NO: number(i).replace('/', ' ') }))),
  };
}
function books() {
  const all = made.books();
  for (const name of Object.keys(all.tables)) all.tables[name] = [];
  Object.assign(all.tables, tables(), {
    Pf_loanType: old('Pf_loanType', [{ Code: '10', Description: 'Welfare Loan', Tenure: '24' }, { Code: '20', Description: 'Car Loan', Tenure: '24' }]),
    py_Banks: old('py_Banks', [{ bankcode: '011', bankname: 'First Made-up Bank' }]),
  });
  return { ...all, membersUnder: [] };
}

async function setUp(db, w) {
  const [a, b] = [w.people.enter.userId, w.people.approve.userId];
  const type = async (code, name, fund, codes, rates) => {
    const id = (await db.query('INSERT INTO loan_types (code, name, months, fund_id, pay_codes) VALUES (?, ?, 24, ?, ?)', [code, name, fund, codes])).insertId;
    for (const [from, rate] of rates) await db.query("INSERT INTO loan_rates (type_id, from_date, approved_from, rate, status, entered_by, decided_by, decided_at) VALUES (?, ?, ?, ?, 'approved', ?, ?, NOW())", [id, from, from, rate, a, b]);
    return id;
  };
  const welfare = await type('10', 'Welfare Loan', w.funds.c || w.funds.a, 'PL306, PL318, PL322', [['2010-01-01', '6'], ['2020-05-08', '12']]);
  const car = await type('20', 'Car Loan', w.funds.b, 'PL311, PL312, PL319', [['2010-02-03', '6']]);
  const claims = (code, name, calculation, fund, oldCode) => db.query("INSERT INTO claim_types (code, name, calculation, fund_id, old_code, status, one_key, entered_by, decided_by, decided_at) VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, ?, NOW())", [code, name, calculation, fund, oldCode, `${calculation}:${fund}`, a, b]);
  await claims('NVP', 'Navip Claim', 'navip', w.funds.a, '10');
  await claims('DPF', 'Dependant Claim', 'dependant', w.funds.b, null); // found by what the old books call it
  await db.query("INSERT INTO ref_bank (name, code, sort_order) VALUES ('First Made-up Bank', '011', 1)");
  await db.query("INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES (4, 'OLD/77', 'OLD77', '2020-01-01')");
  return { welfare, car };
}
async function matches(db, w, leave = []) {
  const goes = { PR308: ['contribution', w.funds.a], PR317: ['contribution', w.funds.a], PR305: ['contribution', w.funds.b], PR315: ['contribution', w.funds.b], PL306: ['loan', w.funds.c || w.funds.a], PL318: ['loan', w.funds.c || w.funds.a], PL311: ['loan', w.funds.b], PY001: ['none', null] };
  for (const [code, [to, fund]] of Object.entries(goes).filter(([c]) => !leave.includes(c))) {
    await db.query('INSERT IGNORE INTO payroll_codes (code) VALUES (?)', [code]);
    await db.query("INSERT INTO payroll_code_matches (code_id, source, from_period, approved_period, goes_to, fund_id, status, entered_by, decided_by, decided_at) SELECT id, 'navy', '202601', '202601', ?, ?, 'approved', ?, ?, NOW() FROM payroll_codes WHERE code = ?", [to, fund, w.people.enter.userId, w.people.approve.userId, code]);
  }
}

module.exports = { history, books, tables, setUp, matches, number, LAST };
