#!/usr/bin/env node
'use strict';

/*
 * npm run demo:investments: a made-up Investment Register for a development database, after demo:books. The accounts are
 * chosen by the accountant and approved by the approver; the deposits already in the books are brought in, so that the
 * register agrees with the ledger; shares are bought and a deposit is taken back the way people do; a placing and a
 * roll-over are left waiting. A database that has investments is refused.
 */
const db = require('../../src/db');
const config = require('../../src/config');
const ledger = require('../../src/modules/ledger/ledger.api');
const setup = require('../../src/modules/investments/investments.setup');
const work = require('../../src/modules/investments/investments.work');
const service = require('../../src/modules/investments/investments.service');

const ACCOUNTS = { deposit: '1210-0001', share: '1210-0002', interest: '4010-0001', dividend: '4010-0002' };
const BANK = { NVP: '1010-0001', DPF: '1010-0002' };
// what the books of demo:books hold on 1210-0001: 6,000,000.00 for Naval Provident, 3,000,000.00 for the Dependant Fund
const BROUGHT = [
  ['NVP', 'MM-2512', 'Demo Marine Bank', '2025-12-30', '2026-12-30', '11.50', '1000000.00', 'Fixed deposit'],
  ['NVP', 'MM-2604', 'Harbour Trust Bank', '2026-04-01', '2027-03-31', '12.00', '1000000.00', 'Fixed deposit'],
  ['NVP', 'MM-2606', 'Anchor Savings Bank', '2026-06-15', '2026-12-12', '10.75', '3000000.00', 'Call deposit'],
  ['NVP', 'MM-1105', 'Demo Marine Bank', '2026-11-05', '2027-02-03', '12.25', '1000000.00', 'Money market placement, 90 days'],
  ['DPF', 'MM-2604D', 'Harbour Trust Bank', '2026-04-02', '2026-09-29', '10.00', '1000000.00', 'Fixed deposit'],
  ['DPF', 'MM-2601D', 'Lagoon Commercial Bank', '2026-01-12', '2027-01-12', '11.00', '1000000.00', 'Fixed deposit'],
  ['DPF', 'MM-2605D', 'Anchor Savings Bank', '2026-05-04', '2027-05-03', '11.25', '1000000.00', 'Fixed deposit'],
];

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'demo:investments' }]));
  const ids = async (sql) => Object.fromEntries((await db.query(sql)).map((r) => [r.k, r.id]));
  const accounts = await ids('SELECT id, code AS k FROM accounts WHERE code IS NOT NULL');
  const banks = await ids('SELECT id, name AS k FROM ref_bank');
  const stocks = await ids('SELECT id, code AS k FROM investment_stocks');
  const funds = Object.fromEntries((await db.query("SELECT f.id, f.code, f.name, p.period FROM funds f JOIN fund_periods p ON p.fund_id = f.id AND p.status = 'open' WHERE f.code IN ('NVP', 'DPF')")).map((f) => [f.code, f]));
  if (!who.accountant || !who.approver || !funds.NVP || !funds.DPF || !stocks.DEMCEM) throw new Error('The demo accounts, funds and companies are missing: run npm run seed first.');
  const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM investments');
  if (n) throw new Error('The register has investments already. npm run migrate:fresh empties a development database.');
  for (const f of Object.values(funds)) if (f.period !== '202612') throw new Error('Run npm run demo:books first: December 2026 is the open month these belong to.');

  for (const f of Object.values(funds)) {
    const { id } = await setup.enterAccounts(f, Object.fromEntries(Object.entries(ACCOUNTS).map(([part, code]) => [part, accounts[code]])), who.accountant);
    await setup.approveAccounts(f, id, who.approver);
  }
  const brought = {};
  await ledger.transaction(async (tx) => {
    for (const [fund, voucher, bank, date, due, rate, amount, remark] of BROUGHT) {
      brought[voucher] = (await work.bringIn(tx, who.accountant, { fundId: funds[fund].id, kind: 'money', voucher, bankId: banks[bank], date, due, rate, amount, remark })).id;
    }
  });

  const approve = async (f, id) => {
    const i = await service.get(f, id, who.approver);
    await work.approve(f, id, { version: i.version, seen: i.posts.seen }, who.approver);
  };
  const event = async (f, id, body) => work.enter(f, id, { version: (await service.get(f, id, who.accountant)).version, bankAccountId: accounts[BANK[f.code]], ...body }, who.accountant);

  // the bank's advice of 1 October came late: it is posted in the open month and says so
  await event(funds.DPF, brought['MM-2604D'], { kind: 'taken-back', date: '2026-10-01', reference: 'MM-2604D-W', amount: '1000000.00', interest: '49315.07' });
  await approve(funds.DPF, brought['MM-2604D']);
  const shares = await work.place(funds.NVP, { kind: 'shares', stockId: stocks.DEMCEM, registrarId: banks['Demo Marine Bank'], units: '5000', voucher: 'SH-1203', date: '2026-12-03', amount: '500000.00', cheque: '000451', remark: 'Shares bought', bankAccountId: accounts[BANK.NVP] }, who.accountant);
  await approve(funds.NVP, shares.id);

  await work.place(funds.NVP, { kind: 'money', bankId: banks['Harbour Trust Bank'], voucher: 'MM-1223', date: '2026-12-23', due: '2027-06-21', rate: '12.50', amount: '750000.00', cheque: '000466', remark: 'Fixed deposit, 180 days', bankAccountId: accounts[BANK.NVP] }, who.accountant);
  await event(funds.NVP, brought['MM-2606'], { kind: 'rolled-over', date: '2026-12-12', reference: 'MM-2606-R', amount: '3000000.00', interest: '159041.10', interestAdded: true, newDue: '2027-06-10', newRate: '12.00' });
  const { differences } = await service.check();
  if (differences.length) throw new Error(`the register does not agree with the ledger: ${JSON.stringify(differences)}`);
  console.log(`demo:investments: ${BROUGHT.length} deposits brought in, one taken back, shares bought, a placing and a roll-over waiting. The register agrees with the ledger.`);
}

main()
  .catch((err) => { console.error(`demo:investments: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
