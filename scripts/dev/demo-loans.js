#!/usr/bin/env node
'use strict';

/*
 * npm run demo:loans: a made-up loan register for a development database, after demo:books and demo:members. Everything goes the
 * way it does for people: each entered by one person of the demo and approved by another.
 *
 *   three loan types, Welfare and Emergency in the Welfare Loan Fund and Car Refurbishing in its own, each with a rate and the limits
 *   of every rank; a new rate of the Welfare Loan from January waits;
 *   eleven loans that were in the old books are brought in as they stand, with what is owed posted by one journal in each fund. Two are of the people whose
 *   deductions wait in December's payroll of class 1; two of class 3 were missed by payroll, and one of them paid at the counter;
 *   a batch of two is paid; another payment, a repayment, an application that does not pass and a stop are left waiting;
 *   three members were deducted more than they owed: one may be refunded, a part for one of them waits, and the third has a loan waiting to be paid.
 *
 * Every person in it is invented. Refused outside development and when there are loans already.
 */
const db = require('../../src/db');
const config = require('../../src/config');
const money = require('../../src/shared/money');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const opening = require('../../src/modules/opening/opening.service');
const setup = require('../../src/modules/loans/loans.setup');
const work = require('../../src/modules/loans/loans.work');
const payments = require('../../src/modules/loans/loans.payments');
const repayments = require('../../src/modules/loans/loans.repayments');
const refunds = require('../../src/modules/loans/loans.refunds');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const service = require('../../src/modules/loans/loans.service');
const clock = require('../../src/shared/clock');
const ExcelJS = require('exceljs');

const MONTH = '202612';
// deducted on a payroll of its own, all of it after the last instalment: above what the last three of BROUGHT owe
const ABOVE = ['13250.01', '9500.00', '6000.00'];
// code, name, fund, months, the rate from 1 January 2025, the pay codes, and the most the lowest rank may borrow, with what each rank above adds
const TYPES = [
  ['WL', 'Welfare Loan', 'WLF', 24, '12', 'PL501, PL502', 100000, 25000], ['EL', 'Emergency Loan', 'WLF', 12, '6', '', 50000, 12500], ['CR', 'Car Refurbishing Loan', 'CRF', 36, '10', '', 200000, 50000],
];
// whose (class and place in it), type, amount, paid on, months deducted before December
const BROUGHT = [
  ['1', 0, 'WL', '250000.00', '2026-06-15', 5], ['1', 1, 'WL', '90000.00', '2026-03-16', 8], ['3', 1, 'WL', '120000.00', '2026-01-20', 10], ['3', 2, 'EL', '60000.00', '2026-02-10', 9],
  ['4', 1, 'WL', '100000.00', '2025-08-12', 15], ['5', 2, 'EL', '30000.00', '2025-12-15', 11], ['4', 3, 'CR', '300000.00', '2025-11-20', 12], ['5', 4, 'CR', '240000.00', '2026-05-18', 6],
  ['2', 3, 'EL', '50000.00', '2025-12-10', 11], ['2', 5, 'EL', '40000.00', '2025-12-10', 11], ['1', 6, 'EL', '30000.00', '2025-12-10', 11],
];

async function openingFile(rows) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Opening Balances').addRows([['Account Number', 'Debit', 'Credit'], ...rows]);
  return wb.xlsx.writeBuffer();
}

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver', 'loans')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, memberId: null, ip: '127.0.0.1', userAgent: 'demo:loans' }]));
  const funds = Object.fromEntries((await db.query("SELECT f.id, f.code, f.name, p.period FROM funds f JOIN fund_periods p ON p.fund_id = f.id AND p.status = 'open' WHERE f.code IN ('WLF', 'CRF')")).map((f) => [f.code, f]));
  const accounts = Object.fromEntries((await db.query('SELECT id, code FROM accounts WHERE code IS NOT NULL')).map((a) => [a.code, a.id]));
  if (!who.loans || !funds.WLF || !funds.CRF || funds.WLF.period !== MONTH) throw new Error('The demo accounts and books are missing: run npm run seed and npm run demo:books first.');
  if ((await db.query('SELECT COUNT(*) AS n FROM loans'))[0].n) throw new Error('There are loans already. npm run migrate:fresh empties a development database.');
  const members = await db.query("SELECT id, service_number, class_code, full_name FROM members WHERE status = 'active' AND rank_id IS NOT NULL ORDER BY number_key, id");
  if (!members.length) throw new Error('There are no members: run npm run demo:members first.');
  const of = (classCode, n) => members.filter((m) => m.class_code === classCode)[n];
  const { ranks } = await setup.all(who.approver);

  const types = {};
  for (const [code, name, fund, months, rate, payCodes, least, step] of TYPES) {
    const { id } = await setup.enterType(null, { code, name, fundId: funds[fund].id, months, payCodes }, who.accountant);
    const { typeId } = await setup.approve('types', id, who.approver);
    types[code] = { id: typeId, months, rate, fund: funds[fund] };
    await setup.approve('rates', (await setup.enterRate({ typeId, rate, from: '2025-01-01' }, who.accountant)).id, who.approver);
    const amounts = Object.fromEntries(ranks.map((r, i) => [r.id, r.name === 'Retired' ? '0' : String(least + step * Math.min(i, 18))]));
    await setup.approve('limits', (await setup.enterLimits({ typeId, amounts }, who.accountant)).id, who.approver);
  }
  // a rate to come is one whose date lies ahead on whatever day this is run
  await setup.enterRate({ typeId: types.WL.id, rate: '10', from: `${Number(clock.today().slice(0, 4)) + 1}-01-01` }, who.accountant);

  // the Car Refurbishing Loan Fund starts in December: its bank balances come by file, as every fund's do
  if (!(await ledger.hasEntries(funds.CRF.id))) {
    await opening.send(funds.CRF, { originalname: 'CRF-opening-balances.xlsx', buffer: await openingFile([['1010-0004', '1800000.00', ''], ['1020-0004', '400000.00', ''], ['3010-0001', '', '2200000.00']]) }, who.accountant);
    await opening.approve(funds.CRF, who.approver, who.approver);
  }

  const brought = [];
  const held = {};
  await ledger.transaction(async (tx) => {
    for (const [classCode, n, code, amount, paidOn, paid] of BROUGHT) {
      const [m, t] = [of(classCode, n), types[code]];
      const terms = await work.check(t.fund, { memberId: m.id, typeId: t.id, amount, months: t.months, effectiveOn: paidOn });
      const owed = money.toDecimal(money.parse(terms.total) - money.parse(terms.monthly) * BigInt(paid));
      const { id } = await work.bringIn(tx, who.accountant, { memberId: m.id, typeId: t.id, amount, rate: t.rate, months: t.months, owed, effectiveOn: paidOn, paidOn, batch: `${code}-${paidOn.slice(2, 4)}${paidOn.slice(5, 7)}`, remarks: '' });
      brought.push({ id, m, owed, fund: t.fund });
    }
    for (const fund of Object.values(funds)) held[fund.code] = await ledger.openMemberAccounts(tx, who.accountant, { fundId: fund.id, memberIds: brought.filter((b) => b.fund === fund).map((b) => b.m.id), type: 'loan' });
  });
  for (const fund of Object.values(funds)) {
    const own = brought.filter((b) => b.fund === fund);
    const total = money.toDecimal(own.reduce((t, b) => money.add(t, money.parse(b.owed)), 0n));
    const { id } = await documents.create(fund, {
      kind: 'journal', date: '2026-12-01', reference: 'OLD-LOANS', narration: 'Loans of the old books, as they stood', send: true,
      lines: [...own.map((b) => ({ accountId: held[fund.code].get(b.m.id), debit: b.owed, credit: '', memo: '' })), { accountId: accounts['3010-0001'], debit: '', credit: total, memo: '' }],
    }, who.accountant);
    await documents.approve(fund, id, { version: (await documents.get(fund, id, who.approver)).version }, who.approver, who.approver);
  }

  // what payroll went on deducting, posted as payroll's own months post it
  const over = brought.slice(-ABOVE.length);
  await ledger.transaction(async (tx) => {
    const sourceKey = 'demo-loans:above';
    const { lines, total } = await payrollLoans.credits(tx, who.approver, { fundId: funds.WLF.id, period: MONTH, classCode: '', sourceKey, items: over.map((b, i) => ({ memberId: b.m.id, amount: ABOVE[i], codes: [] })) });
    await documents.createPosted(tx, who.approver, { fundId: funds.WLF.id, kind: 'journal', date: '2026-12-04', reference: 'PAYROLL-ARREARS', narration: 'Loan deductions of earlier months, paid over together', sourceKey, enteredBy: who.accountant.userId, lines: [{ accountId: accounts['1020-0003'], debit: total, credit: '0.00' }, ...lines] });
  });

  const apply = async (classCode, n, code, amount, more = {}) => (await work.apply(types[code].fund, { memberId: of(classCode, n).id, typeId: types[code].id, amount, months: types[code].months, effectiveOn: '2026-12-15', ...more }, who.loans)).id;
  const approve = async (fund, id) => { const l = await service.get(fund, id, who.approver); await work.approve(fund, id, { version: l.version, seen: l.seen, reason: '' }, who.approver, who.approver); };
  const post = async (kind, module_, fund, id) => { const p = await service.postedOne(kind, fund, id, who.approver); await module_.approve(fund, id, { version: p.version, seen: p.posts.seen }, who.approver, who.approver); };
  const pay = async (fund, loanIds, batch, chequeNumber, date, bank) => (await payments.enter(fund, { loanIds, batch, chequeNumber, chequeDate: date, bankAccountId: accounts[bank] }, who.accountant)).id;

  const batch = [await apply('4', 4, 'WL', '100000.00', { batch: 'WL-2612A', remarks: 'School fees' }), await apply('5', 1, 'WL', '100000.00', { batch: 'WL-2612A', remarks: 'House rent' })];
  for (const id of batch) await approve(funds.WLF, id);
  await post('payments', payments, funds.WLF, await pay(funds.WLF, batch, 'WL-2612A', '000471', '2026-12-16', '1010-0003'));
  const next = await apply('1', 6, 'EL', '50000.00', { remarks: 'Medical bills' });
  await approve(funds.WLF, next);
  await pay(funds.WLF, [next], '', '000474', '2026-12-22', '1010-0003');
  await approve(funds.WLF, await apply('4', 5, 'WL', '100000.00', { batch: 'WL-2612B' }));
  await approve(funds.WLF, await apply('5', 5, 'WL', '100000.00', { batch: 'WL-2612B' }));
  await apply('1', 7, 'WL', '100000.00', { remarks: 'Roof repairs' });
  await apply('1', 8, 'WL', '900000.00', { remarks: 'Land', notPassed: true });
  const refused = await apply('5', 6, 'EL', '50000.00');
  await work.reject(funds.WLF, refused, { version: (await service.get(funds.WLF, refused, who.approver)).version, reason: 'The member asked for it to be withdrawn.' }, who.approver, who.approver);
  await apply('4', 6, 'CR', '200000.00', { remarks: 'Engine and tyres' });

  await refunds.enter(funds.WLF, { memberId: over[1].m.id, amount: '4000.00', bankAccountId: accounts['1010-0003'], chequeNumber: '000475', chequeDate: '2026-12-22' }, who.accountant);

  const [, , missed, counter, stopped, ending] = brought;
  const receive = async (b, amount, receivedOn, reference) => (await repayments.enter(funds.WLF, { loanId: b.id, amount, receivedOn, reference, note: 'Paid at the counter', bankAccountId: accounts['1010-0003'] }, who.loans)).id;
  await post('repayments', repayments, funds.WLF, await receive(counter, '5300.00', '2026-12-18', 'TLR-004410'));
  await receive(missed, '5600.00', '2026-12-23', 'TLR-004417');
  await post('repayments', repayments, funds.WLF, await receive(ending, ending.owed, '2026-12-14', 'TLR-004402'));
  await work.enterStop(funds.WLF, stopped.id, { version: (await service.get(funds.WLF, stopped.id, who.loans)).version, kind: 'stop', from: MONTH, why: 'Leave without pay from December.' }, who.loans);

  const { accounts: n, differences } = await service.check(Object.values(funds).map((f) => f.id));
  if (differences.length) throw new Error(`the register does not agree with the ledger: ${differences.map((d) => d.says).join(' ')}`);
  console.log(`demo:loans: ${TYPES.length} loan types, ${BROUGHT.length} loans brought in, a batch paid, repayments at the counter, money above what was owed, and one of each step waiting. ${n} loan accounts agree with the ledger.`);
}

main()
  .catch((err) => { console.error(`demo:loans: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
