#!/usr/bin/env node
'use strict';

/*
 * npm run demo:year-end: a made-up Sports Fund for a development database, to see a year closed. It is a fund of its own,
 * with a bank account, a trustee account and a contribution account nobody else uses, so no other demo fund changes. Its books begin in
 * November 2025; 2025 is closed; January to November 2026 are closed; December 2026 is open with nothing left to clear, so
 * the year can be sent for closing. Everything goes the way it does for people: entered by the accountant, approved by the approver.
 *
 *   2025: income 30,000.00, expenses 42,500.50: a deficit of 12,500.50
 *   2026: income 25,400.25 + 120,000.00 + 26,100.00 = 171,500.25; expenses 1,250.75 + 61,000.00 + 1,250.75 = 63,501.50: a surplus of 107,998.75
 *
 * Run it last. Refused outside development and when there is a Sports Fund already (migrate:fresh first).
 */
const ExcelJS = require('exceljs');
const db = require('../../src/db');
const config = require('../../src/config');
const chart = require('../../src/modules/chart/chart.service');
const documents = require('../../src/modules/documents/documents.service');
const funds = require('../../src/modules/funds/funds.service');
const opening = require('../../src/modules/opening/opening.service');
const months = require('../../src/modules/periods/periods.service');
const years = require('../../src/modules/periods/periods.year');

// by the month: [day, kind, reference, narration, the account beside the bank, amount]
const ENTRIES = {
  202511: [['12', 'receipt', 'BA-SPT-11', 'Interest on deposit', '4010-0001', '30000.00']],
  202512: [['10', 'payment', 'VCH-SPT-01', 'Games kit for the annual sports day', '5020-0002', '42500.50']],
  202603: [['06', 'receipt', 'BA-SPT-03', 'Interest on deposit', '4010-0001', '25400.25']],
  202606: [['18', 'receipt', 'RCT-SPT-06', 'Hire of the sports ground', '4090-0001', '120000.00']],
  202609: [['08', 'payment', 'DMB-SPT-09', 'Bank charges', '5010-0001', '1250.75']],
  202611: [['20', 'payment', 'VCH-SPT-11', 'Programmes for the inter-command games', '5020-0001', '61000.00']],
  202612: [['05', 'receipt', 'BA-SPT-12', 'Interest on deposit', '4010-0001', '26100.00'], ['09', 'payment', 'DMB-SPT-12', 'Bank charges', '5010-0001', '1250.75']],
};

async function openingFile(rows) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Opening Balances').addRows([['Account Number', 'Debit', 'Credit'], ...rows]);
  return wb.xlsx.writeBuffer();
}

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver', 'admin')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'demo:year-end' }]));
  const ids = async (table) => Object.fromEntries((await db.query(`SELECT id, code FROM ${table} WHERE code IS NOT NULL`)).map((r) => [r.code, r.id]));
  const [accounts, mains, lines] = await Promise.all(['accounts', 'main_accounts', 'balance_sheet_lines'].map(ids));
  if (Object.keys(who).length < 3 || !accounts['3010-0001']) throw new Error('The demo accounts and funds are missing: run npm run seed first.');
  if ((await db.query("SELECT id FROM funds WHERE code = 'SPT'")).length) throw new Error('There is a Sports Fund already. npm run migrate:fresh empties a development database.');

  const bank = await chart.createAccount({ mainId: mains['1010'], name: 'Sports Fund Current Account, Harbour Trust Bank' }, who.admin);
  const trustee = await chart.createAccount({ mainId: mains['1020'], name: 'NHQ Trustee: Sports Fund' }, who.admin);
  const members = await chart.createMain({ class: '2', name: 'Sports Fund Members\' Contributions', kind: 'GL Account', shortCode: 'SPTCONT', lineId: lines.L10 }, who.admin);
  const { id } = await funds.create({
    code: 'SPT', name: 'Sports Fund', start: '202511', who: 'sent', contribution: members.id, bank: bank.id, trustee: trustee.id,
    income: accounts['4010-0001'], interest: accounts['4010-0001'], surplus: accounts['3010-0001'],
  }, { fund: { id: 0 } }, who.admin);
  const fund = { id, code: 'SPT', name: 'Sports Fund', period: '202511' };

  await opening.send(fund, { originalname: 'SPT-opening-balances.xlsx', buffer: await openingFile([[bank.code, '700000.00', ''], [trustee.code, '100000.00', ''], ['3010-0001', '', '800000.00']]) }, who.accountant);
  await opening.approve(fund, who.approver, who.approver);

  let made = 0;
  while (fund.period <= '202612') {
    for (const [day, kind, reference, narration, other, amount] of ENTRIES[fund.period] || []) {
      const line = (accountId, side) => ({ accountId, debit: side === 'debit' ? amount : '', credit: side === 'credit' ? amount : '', memo: '' });
      const entered = await documents.create(fund, {
        kind, date: `${fund.period.slice(0, 4)}-${fund.period.slice(4)}-${day}`, reference, narration, send: true,
        lines: kind === 'receipt' ? [line(bank.id, 'debit'), line(accounts[other], 'credit')] : [line(accounts[other], 'debit'), line(bank.id, 'credit')],
      }, who.accountant);
      const { version } = await documents.get(fund, entered.id, who.approver);
      await documents.approve(fund, entered.id, { version }, who.approver, who.approver);
      made += 1;
    }
    if (fund.period === '202612') break;
    if (months.isDecember(fund.period)) {
      const seen = async (user) => ({ stamp: (await years.yearEnd(fund, user)).closing.stamp });
      await years.send(fund, await seen(who.accountant), who.accountant);
      await years.approve(fund, await seen(who.approver), who.approver);
    } else {
      await months.sendMonth(fund, who.accountant);
      await months.approveMonth(fund, who.approver);
    }
    [{ period: fund.period }] = await db.query("SELECT period FROM fund_periods WHERE fund_id = ? AND status = 'open'", [fund.id]);
  }
  console.log(`demo:year-end: the Sports Fund, ${made} documents, 2025 closed with a deficit of 12,500.50. December 2026 is open and the year can be sent for closing.`);
}

main()
  .catch((err) => { console.error(`demo:year-end: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
