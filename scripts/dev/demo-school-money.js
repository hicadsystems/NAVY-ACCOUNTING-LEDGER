#!/usr/bin/env node
'use strict';

/*
 * npm run demo:school-money: a made-up term of the school for a development database, after demo:school. A School Scheme
 * Fund is added with a bank account and the accounts the school posts to, chosen by the school person and approved by the
 * approver; one claim and money held of two students are brought in as the old records will be, and the opening balances hold
 * the same. Then the way it goes for people: the First Term is started, and the money held pays of it; one school's file is
 * posted, with one payment above the charge that is held for the next term; one waits for the approver; one has differences
 * still to settle; one school never paid; claims are granted and a school's fees are paid from them.
 *
 * With --fund-only it stops once the fund and its accounts are in the chart: the walk-through does the rest on the screens.
 *
 * Everything in it is invented. Refused outside development, off this machine, and when the school has a term already.
 */
const ExcelJS = require('exceljs');
const db = require('../../src/db');
const config = require('../../src/config');
const excel = require('../../src/shared/excel');
const money = require('../../src/shared/money');
const ledger = require('../../src/modules/ledger/ledger.api');
const chart = require('../../src/modules/chart/chart.service');
const funds = require('../../src/modules/funds/funds.service');
const opening = require('../../src/modules/opening/opening.service');
const accounts = require('../../src/modules/school/accounts.service');
const bringIn = require('../../src/modules/school/bring-in');
const claims = require('../../src/modules/school/claims.service');
const deductions = require('../../src/modules/school/deductions.service');
const payments = require('../../src/modules/school/payments.service');
const terms = require('../../src/modules/school/terms.service');

const BANK_OPENING = '6500000.00';
const add = (rows) => rows.reduce((n, v) => n + money.parse(v), 0n);

async function main() {
  if (!config.isDevelopment || !['127.0.0.1', 'localhost'].includes(config.db.host)) throw new Error('This is for a development database on this machine.');
  if ((await db.query('SELECT COUNT(*) AS n FROM school_terms'))[0].n) throw new Error('The school has a term already. npm run migrate:fresh empties a development database.');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'school', 'approver')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, fund: true, ip: '127.0.0.1', userAgent: 'demo:school-money' }]));
  if (Object.keys(who).length < 3 || !(await db.query('SELECT COUNT(*) AS n FROM school_students'))[0].n) throw new Error('The demo accounts and students are missing: run npm run seed, demo:books, demo:members and demo:school first.');
  const second = { user: who.approver, actor: who.approver };

  // the fund, its accounts, and those the school posts to
  const line = Object.fromEntries((await db.query('SELECT id, code FROM balance_sheet_lines')).map((l) => [l.code, l.id]));
  const main_ = Object.fromEntries((await db.query('SELECT id, code FROM main_accounts')).map((m) => [m.code, m.id]));
  const code = Object.fromEntries((await db.query('SELECT id, code FROM accounts WHERE code IS NOT NULL')).map((a) => [a.code, a.id]));
  const newMain = async (name, first, lineCode) => (await chart.createMain({ name, class: first, kind: 'GL Account', lineId: line[lineCode] }, who.accountant)).id;
  const account = async (mainId, name) => (await chart.createAccount({ mainId, name }, who.accountant)).id;
  const due = await newMain('School Premiums Due', '1', 'B40');
  const claim = await newMain('Students’ Claim Balances', '2', 'L20');
  const bank = await account(main_['1010'], 'School Scheme Account, Demo Marine Bank');
  const trustee = await account(main_['1020'], 'NHQ Trustee: School Scheme');
  const held = await account(main_['2210'], 'School Payments Held');
  const premium = await account(main_['4090'], 'School Premiums');
  const cost = await account(main_['5030'], 'School Claims Granted');
  const made = await funds.create({ code: 'SCH', name: 'School Scheme Fund', start: '202612', bank, trustee, income: code['4010-0001'], interest: code['4020-0001'], surplus: code['3010-0001'], how: 'month' }, who.accountant, who.accountant);
  const fund = { id: made.id, code: 'SCH', name: 'School Scheme Fund', period: '202612' };
  if (process.argv.includes('--fund-only')) { console.log('demo:school-money: School Scheme Fund and its accounts. December 2026 is open.'); return; }
  const set = await accounts.enter({ fund: fund.id, bank, due, premium, held, cost, claim }, who.school);
  await accounts.approve(set.id, who.approver);

  // a claim and money held of before the program, and the opening balances that hold what is left of them
  const students = await db.query("SELECT s.id, s.reg_number, s.school_id, h.name AS school, h.level FROM school_students s JOIN school_schools h ON h.id = s.school_id WHERE s.status = 'active' ORDER BY s.id");
  const of = {};
  students.forEach((s) => { (of[s.school_id] = of[s.school_id] || []).push(s); });
  const schools = Object.values(of).sort((a, b) => b.length - a.length || a[0].school_id - b[0].school_id);
  const old = schools[0][0];
  await ledger.transaction((tx) => bringIn.claim(tx, who.school, { studentId: old.id, basis: 'died', reason: 'From the old records', amount: old.level === 'primary' ? '200000.00' : '400000.00', usedBefore: '65000.00' }));
  // one had paid less than the charge, and one more than a whole charge: that one is asked for nothing in the First Term
  await ledger.transaction((tx) => bringIn.held(tx, who.school, { rows: [{ studentId: schools[0][3].id, amount: '350.50', reason: 'In the old records: paid below the charge' }, { studentId: schools[0][4].id, amount: '1250.00', reason: 'In the old records: paid above the charge' }] }));
  const rows = (await bringIn.toOpen()).map((r) => [r.code, r.debit === '0.00' ? '' : r.debit, r.credit === '0.00' ? '' : r.credit]);
  const [bankCode] = (await db.query('SELECT code FROM accounts WHERE id = ?', [bank])).map((a) => a.code);
  rows.unshift([bankCode, BANK_OPENING, '']);
  const rest = add(rows.map((r) => r[1] || '0.00')) - add(rows.map((r) => r[2] || '0.00'));
  rows.push(['3010-0001', '', money.toDecimal(rest)]);
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Opening Balances').addRows([['Account Number', 'Debit', 'Credit'], ...rows]);
  await opening.send(fund, { originalname: 'SCH-opening-balances.xlsx', buffer: await wb.xlsx.writeBuffer() }, who.accountant);
  await opening.approve(fund, who.approver, who.approver);

  // the First Term
  const session = '2026/2027';
  const { id: termId } = await terms.enter({ session, term: 1, starts: '2026-09-14' }, who.school);
  const w = (await terms.overview(who.approver)).waiting;
  await terms.approve(termId, { version: w.version, seen: w.seen }, who.approver);

  // what each school sent
  const file = async (name, list) => ({ originalname: name, buffer: Buffer.from(await excel.buildListWorkbook('Sheet1', ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT'].map((h) => ({ key: h, header: h })), list)) });
  const charged = async (schoolId) => (await db.query('SELECT s.reg_number, h.name AS school, c.amount - c.held_paid AS amount FROM school_charges c JOIN school_students s ON s.id = c.student_id JOIN school_schools h ON h.id = c.school_id WHERE c.term_id = ? AND c.school_id = ? AND c.held_paid < c.amount ORDER BY s.id', [termId, schoolId]))
    .map((c) => ({ REG_NUMBER: c.reg_number, SCHOOLNAME: c.school, AMOUNT: Number.parseInt(c.amount.replace('.', ''), 10) / 100 }));
  const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
  const upload = async (school, change = (r) => r) => { const list = change(await charged(school[0].school_id)); return (await payments.save(await file(`${slug(school[0].school)}-first-term.xlsx`, list), { term: termId, schoolId: school[0].school_id }, who.school)).id; };
  const settleAll = async (id, how) => {
    for (const l of (await payments.uploadLines(id, { tab: 'differ' })).rows) {
      const u = await payments.get(id, who.school);
      await payments.settle(id, l.id, { version: u.version, action: how[l.state], reason: 'As the school said on the telephone' }, who.school);
    }
  };
  const send = async (id) => payments.send(id, { version: (await payments.get(id, who.school)).version }, who.school);
  const approve = async (service, id) => { const x = await service.get(id, who.approver); await service.approve(id, { version: x.version, seen: x.seen }, second); };

  const [first, next, third, fourth] = schools;
  const a = await upload(first, (list) => list.map((r, i) => (i === list.length - 1 ? { ...r, AMOUNT: r.AMOUNT + 300 } : r)));
  await settleAll(a, { over: 'hold' });
  await send(a);
  await approve(payments, a);
  const b = await upload(next, (list) => list.map((r, i) => (i === 0 ? { ...r, AMOUNT: r.AMOUNT / 2 } : r)));
  await settleAll(b, { short: 'defaulter' });
  await send(b);
  await upload(third, (list) => [...list.slice(0, -1).map((r, i) => (i === 0 ? { ...r, AMOUNT: r.AMOUNT / 2 } : i === 1 ? { ...r, AMOUNT: r.AMOUNT * 2 } : r)), { REG_NUMBER: 'SWS-9999', SCHOOLNAME: third[0].school, AMOUNT: list[0].AMOUNT }]);
  await payments.recordSchool({ term: termId, schoolId: fourth[0].school_id, reason: 'The school sent nothing for the term' }, who.school);

  // claims, and the fees of a school paid from them
  const claimed = [];
  for (const [i, s] of [first[1], first[2], next[1], schools[5][0], schools[4][0]].entries()) claimed.push((await claims.enter({ studentId: s.id, basis: i === 2 ? 'other' : 'died', reason: i === 2 ? 'The sponsor was lost at sea' : 'Seen on the certificate' }, who.school)).id);
  for (const id of claimed.slice(0, 4)) await approve(claims, id);
  const pay = async (school) => { const p = await deductions.propose({ schoolId: school[0].school_id }); return (await deductions.enter({ schoolId: school[0].school_id, voucher: p.voucher, total: p.totals.toPay }, who.school)).id; };
  await approve(deductions, await pay(first));
  await pay(next);
  console.log(`demo:school-money: School Scheme Fund with ${rows.length} opening balances, First Term ${session} started, money held used and held, uploads of three schools, ${claimed.length + 1} claims and two vouchers. December 2026 is open.`);
}

main()
  .catch((err) => { console.error(`demo:school-money: ${err.message}${err.fields ? ` ${JSON.stringify(err.fields)}` : ''}\n${err.expose ? '' : err.stack}`); process.exitCode = 1; })
  .finally(() => db.close());
