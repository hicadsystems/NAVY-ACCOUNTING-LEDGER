#!/usr/bin/env node
'use strict';

/*
 * npm run demo:members: made-up members and contributions for a development database, after demo:books. It makes the
 * made-up payroll database that .env names (PAYROLL_DB_NAME, ending in _payroll_made_up) again from nothing, with the
 * read-only login .env names, and then everything goes the way it does for people and for the daily job:
 *
 *   payroll is read twice, some weeks apart, so that there are changes and a number to settle;
 *   the amounts of each rank are entered by the accountant and approved by the approver, and a later set waits;
 *   the pay codes are matched by the accountant and approved by the approver; one waits and one is left for a person to match;
 *   December is published for six classes, one of them without its IPPIS lines yet, and the classes do not all say the same of
 *   which codes come from IPPIS. Three classes are taken in, sent and approved, a few members short, over or missing, and payroll
 *   changes one of them afterwards; one waits for approval with a gap to the IPPIS schedule; two are ready to take in, one with a
 *   line of every kind there is;
 *   beneficiaries are entered for three members: one list in force, one waiting, one that would replace the one in force.
 *
 * Every person in it is invented. Refused outside development, off this machine, and when there are members already.
 */
const db = require('../../src/db');
const money = require('../../src/shared/money');
const refresh = require('../../src/modules/members/members.refresh');
const beneficiaries = require('../../src/modules/members/beneficiaries.service');
const contributions = require('../../src/modules/contributions/contributions.service');
const taking = require('../../src/modules/payroll/payroll.take');
const payrollMonths = require('../../src/modules/payroll/payroll.months');
const work = require('../../src/modules/payroll/payroll.approve');
const changes = require('../../src/modules/payroll/payroll.changes');
const codes = require('../../src/modules/payroll/payroll.codes');
const madeUp = require('./made-up-payroll');

const PEOPLE = 60;
const MONTH = '202612';
// in the order of the ranks: Trainee, OS, SM, AB, LS, PO, WO, MWO, Cadet, NWO, Midshipman, S/Lt, Lt, Lt/Cdr, Cdr, Capt, and one amount above
const NVP = ['1500.00', '1500.00', '1500.00', '2000.00', '2500.00', '3000.00', '3500.00', '4000.00', '4000.00', '4500.00', '5000.00', '6000.00', '7000.00', '8500.00', '10000.00', '12000.00', '15000.00'];
const amountOf = (list, i) => list[Math.min(i, list.length - 1)];
const half = (amount) => money.toDecimal(money.parse(amount) / 2n);
const everything = () => true;

async function read() {
  const r = await refresh.run({ userId: null, username: 'SYSTEM', ip: null, userAgent: 'demo:members' });
  if (r.status !== 'done') throw new Error(`Payroll was not read: ${r.problem}`);
  return r;
}

async function main() {
  if ((await db.query('SELECT COUNT(*) AS n FROM members'))[0].n) throw new Error('There are members already. npm run migrate:fresh empties a development database.');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, memberId: null, ip: '127.0.0.1', userAgent: 'demo:members' }]));
  const funds = Object.fromEntries((await db.query("SELECT f.id, f.code, f.name, f.bank_account_id, p.period FROM funds f JOIN fund_periods p ON p.open_fund_id = f.id WHERE f.code IN ('NVP', 'DPF')")).map((f) => [f.code, f]));
  if (!who.approver || !funds.NVP || funds.NVP.period !== MONTH) throw new Error('The demo accounts and books are missing: run npm run seed and npm run demo:books first.');

  const payroll = await madeUp.fromEnv({ people: PEOPLE });
  try {
    await read();
    await payroll.later();
    await read();
    await books(who, funds, payroll);
  } finally {
    await payroll.close();
  }
}

async function books(who, funds, payroll) {
  // the amounts of each rank
  const { ranks } = await contributions.rates(funds.NVP, who.accountant);
  const enter = (fund, from, amount) => contributions.enterRates(fund, { from, amounts: ranks.map((k, i) => ({ rankId: k.id, amount: k.optional ? '' : amount(i) })) }, who.accountant);
  for (const [fund, amount] of [[funds.NVP, (i) => amountOf(NVP, i)], [funds.DPF, (i) => half(amountOf(NVP, i))]]) {
    await contributions.approveRates(fund, (await enter(fund, MONTH, amount)).id, who.approver);
  }
  await enter(funds.NVP, '202701', (i) => money.toDecimal(money.add(money.parse(amountOf(NVP, i)), 50000n)));

  const taken = await december(who, funds, payroll);

  // beneficiaries: the first member's in force with a change waiting, the second's in force, the third's waiting
  const relation = Object.fromEntries((await db.query('SELECT id, name FROM ref_relationship')).map((r) => [r.name.toLowerCase(), r.id]));
  const some = Object.values(relation)[0];
  const members = await db.query("SELECT id, surname FROM members WHERE status = 'active' AND class_code IN ('3', '4', '5') ORDER BY number_key LIMIT 3");
  const heir = (m, first, relationship, share) => ({ name: `${m.surname} ${first}`, relationshipId: relation[relationship] || some, share, phone: '', address: '', bankId: null, accountNumber: '' });
  async function propose(m, rows, approve) {
    const now = await beneficiaries.get(m.id, who.accountant);
    await beneficiaries.save(m.id, { rows, inForce: now.inForce ? now.inForce.id : null, waiting: null, version: null }, who.accountant, who.accountant, everything);
    if (!approve) return;
    const { waiting } = await beneficiaries.get(m.id, who.approver);
    await beneficiaries.approve(m.id, { waiting: waiting.id, version: waiting.version }, who.approver, who.approver);
  }
  const [first, second, third] = members;
  await propose(first, [heir(first, 'Amara', 'spouse', '60.00'), heir(first, 'Tobi', 'son', '30.00')], true);
  await propose(first, [heir(first, 'Amara', 'spouse', '50.00'), heir(first, 'Tobi', 'son', '25.00'), heir(first, 'Sade', 'daughter', '25.00')], false);
  await propose(second, [heir(second, 'Kemi', 'spouse', '100.00')], true);
  await propose(third, [heir(third, 'Bola', 'brother', '100.00')], false);
  const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM members');
  console.log(`demo:members: ${n} invented members read from the made-up payroll, amounts for ${ranks.length} ranks, ${taken} contributions of December 2026, beneficiaries of 3 members.`);
}

// what each pay code is, from January. PR409 is left for a person to match, and PL510 waits for approval
const CODES = [['PR401', 'contribution', 'NVP'], ['PR402', 'contribution', 'DPF'], ['PL501', 'loan', 'WLF'], ['PL502', 'loan', 'WLF'], ['PR301', 'none'], ['PL601', 'none'], ['BP101', 'none']];

/**
 * December in payroll: classes 3, 4 and 5 posted, and 5 changed by payroll since; class 2, whose contributions come from IPPIS, waiting for
 * approval; classes 1 and 6 left to take in, 6 before its IPPIS lines have come. How many contributions were posted.
 */
async function december(who, funds, payroll) {
  const { conn, database, months } = payroll;
  // what everybody would give: nobody is due in a fund collected once a year before its collection comes
  const set = (await contributions.rates(funds.NVP, who.accountant)).inForce;
  const amounts = new Map(set.amounts.map((a) => [a.rankId, a.amount]));
  const due = (await db.query("SELECT id, service_number, rank_id FROM members WHERE status = 'active' ORDER BY number_key, id"))
    .map((m) => ({ memberId: m.id, serviceNumber: m.service_number, expected: amounts.get(m.rank_id) })).filter((r) => r.expected);
  const classOf = new Map((await db.query('SELECT id, class_code FROM members')).map((m) => [m.id, m.class_code]));
  const of = (classCode) => due.filter((r) => classOf.get(r.memberId) === classCode);
  const salary = (r) => ({ number: r.serviceNumber, code: 'BP101', amount: money.toDecimal(money.parse(r.expected) * 40n) });
  const line = (r, code, amount) => ({ number: r.serviceNumber || r, code, amount });
  async function publish(classCode, rows, more = []) {
    const lines = [...rows.map((r) => line(r, 'PR401', r.amount || r.expected)), ...of(classCode).map(salary), ...more];
    const people = [...new Set(lines.map((l) => l.number))].map((number) => ({ number, net: '45000.00' }));
    await months.working(conn, database, classCode, MONTH, lines, people);
    await months.publish(conn, database, { classCode, period: MONTH, staff: people.length, net: `${people.length * 45000}.00` });
  }
  // the 5th short, the 9th over, the 7th missing
  let taken = 0;
  for (const classCode of ['3', '4', '5']) {
    const rows = of(classCode).map((r, i) => ({ ...r, amount: i === 4 ? half(r.expected) : i === 8 ? money.toDecimal(money.add(money.parse(r.expected), 25000n)) : r.expected })).filter((_, i) => i !== 6);
    await publish(classCode, rows);
    // their contribution comes from the Navy, and IPPIS brings their pension, which is not the ledger's; the first of class 3 has it in both
    await months.says(conn, database, classCode, { PR401: 'No' });
    await months.ippis(conn, database, classCode, MONTH, [...rows.map((r) => line(r, 'PR301', half(r.expected))), ...(classCode === '3' ? [line(rows[0], 'PR401', rows[0].expected)] : [])]);
    taken += rows.length;
  }
  const [a, b, c, d, ...rest] = of('1');
  await months.says(conn, database, '1', { PR401: 'No', PL502: null });
  await publish('1', [a, { ...b, amount: half(b.expected) }, ...rest], [
    line(a, 'PR402', half(a.expected)), line(c, 'PR409', '2500.00'), line(a, 'PL501', '12000.00'), line(b, 'PL502', '4000.00'), line(b, 'PL510', '7500.50'), line('NN/00417', 'PR401', '6000.00'),
  ]);
  await months.ippis(conn, database, '1', MONTH, [
    line(a, 'PR402', half(a.expected)), line(b, 'PR402', half(b.expected)), line(d, 'PR402', '-500.00'), line(c, 'PR401', c.expected), line(d, 'PR401', half(d.expected)), line(a, 'PR301', a.expected),
  ]);
  // two codes that are not in use now: one matched long ago, and one nobody has asked for, which Pay Codes shows only when asked
  for (const classCode of ['1', '2', '3', '4', '5', '6']) {
    await conn.query(`INSERT INTO \`${months.classDatabase(database, classCode)}\`.py_elementtype (PaymentType, elmDesc, ipis, bpay, yearend, Status) VALUES ('PR405', 'DEPENDANT FUND, JUNE', 'No', 'No', 'No', 'Inactive')`);
    await months.use(conn, database, classCode, { PL601: 'Inactive' });
  }
  const [e, ...others] = of('2');
  await publish('2', [e]);
  await months.ippis(conn, database, '2', MONTH, others.map((r) => line(r, 'PR401', r.expected)));
  // two of class 2 are paid their Dependant Fund with class 6, from the Navy there
  await months.says(conn, database, '6', { PR402: 'No' });
  await months.working(conn, database, '6', MONTH, others.slice(0, 2).map((r) => line(r, 'PR402', half(r.expected))));
  await months.publish(conn, database, { classCode: '6', period: MONTH, staff: 2, net: '2000.00' });

  await taking.lookAt(MONTH);
  const known = new Map((await db.query('SELECT id, code FROM payroll_codes')).map((x) => [x.code, x.id]));
  const welfare = (await db.query("SELECT id FROM funds WHERE code = 'WLF'"))[0];
  const fundIds = { NVP: funds.NVP.id, DPF: funds.DPF.id, WLF: welfare.id };
  for (const [code, goesTo, fund] of CODES) {
    const { id } = await codes.enter({ codeId: known.get(code), goesTo, fundId: fund ? fundIds[fund] : null, from: '202601' }, who.accountant);
    await codes.approve(id, who.approver);
  }
  await codes.enter({ codeId: known.get('PL510'), goesTo: 'loan', fundId: welfare.id, from: MONTH }, who.accountant);
  for (const classCode of ['3', '4', '5']) {
    const { id } = await taking.take({ classCode, period: MONTH }, who.accountant);
    await work.send(id, { version: (await payrollMonths.get(id, who.accountant)).version }, who.accountant);
    const m = await payrollMonths.get(id, who.approver);
    await work.approve(id, { version: m.version, opens: m.opens }, who.approver);
  }
  const { id } = await taking.take({ classCode: '2', period: MONTH }, who.accountant);
  const version = async () => (await payrollMonths.get(id, who.accountant)).version;
  await work.outside(id, { version: await version(), total: money.toDecimal(others.reduce((sum, r) => money.add(sum, money.parse(r.expected)), 125000n)) }, who.accountant);
  await work.send(id, { version: await version() }, who.accountant);

  // payroll changes class 5 after it was posted: one member gives 1,000.00 more
  await conn.query(`UPDATE \`${months.classDatabase(database, '5')}\`.py_masterpayded SET amtthismth = amtthismth + 1000 WHERE his_type = 'PR401' ORDER BY his_empno LIMIT 1`);
  await months.publish(conn, database, { classCode: '5', period: MONTH, packageId: 20261252, runId: 2, staff: of('5').length, net: `${of('5').length * 45000}.00`, publishedAt: '2026-12-23 09:00:00' });
  await changes.compareAll(who.accountant);
  return taken;
}

main()
  .catch((err) => { console.error(`demo:members: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
