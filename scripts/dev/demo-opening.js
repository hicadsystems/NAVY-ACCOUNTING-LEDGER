#!/usr/bin/env node
'use strict';

/*
 * npm run demo:opening: a made-up Comfort Fund for a development database, to see opening balances that the load of the old records
 * worked out from payroll's history (docs/runbooks/old-records.md) while they wait on Open Balance: twelve members' contributions, what
 * four of them owe on five loans, and a sum for the numbers that are no member's. The accounts office still has its bank to add. It is a
 * fund of its own, with accounts and a loan type nobody else uses, so no other demo fund changes.
 *
 * Run it last. Needs npm run demo:members and npm run demo:loans. Refused outside development and when there is a Comfort Fund already
 * (migrate:fresh first).
 */
const db = require('../../src/db');
const config = require('../../src/config');
const money = require('../../src/shared/money');
const chart = require('../../src/modules/chart/chart.service');
const funds = require('../../src/modules/funds/funds.service');
const ledger = require('../../src/modules/ledger/ledger.api');
const setup = require('../../src/modules/loans/loans.setup');
const work = require('../../src/modules/loans/loans.work');
const history = require('../../src/modules/opening/opening.history');

const CONTRIBUTED = ['148500.00', '96250.00', '61750.00', '43000.00', '152000.00', '88400.00', '37250.00', '20500.00', '118600.00', '64900.00', '9750.00', '72300.00'];
// which of them, amount, the first day, months deducted before the books begin
const LOANS = [[1, '180000.00', '2026-02-02', 9], [3, '90000.00', '2025-10-01', 14], [3, '45000.00', '2026-06-01', 6], [6, '120000.00', '2025-07-01', 17], [9, '250000.00', '2026-08-03', 4]];

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver', 'admin')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'demo:opening' }]));
  const ids = async (table) => Object.fromEntries((await db.query(`SELECT id, code FROM ${table} WHERE code IS NOT NULL`)).map((r) => [r.code, r.id]));
  const [accounts, mains, lines] = await Promise.all(['accounts', 'main_accounts', 'balance_sheet_lines'].map(ids));
  const members = await db.query(`SELECT id FROM members WHERE status = 'active' AND rank_id IS NOT NULL ORDER BY number_key DESC, id LIMIT ${CONTRIBUTED.length}`);
  if (Object.keys(who).length < 3 || !accounts['4010-0001']) throw new Error('The demo accounts and funds are missing: run npm run seed first.');
  if (members.length < CONTRIBUTED.length) throw new Error('There are no members: run npm run demo:members first.');
  if ((await db.query("SELECT id FROM funds WHERE code = 'CMF'")).length) throw new Error('There is a Comfort Fund already. npm run migrate:fresh empties a development database.');

  const account = (main, name) => chart.createAccount({ mainId: mains[main], name }, who.admin);
  const bank = await account('1010', 'Comfort Fund Current Account, Harbour Trust Bank');
  const trustee = await account('1020', 'NHQ Trustee: Comfort Fund');
  const surplus = await account('3010', 'Comfort Fund Accumulated Fund');
  const control = (name, shortCode, cls, line) => chart.createMain({ class: cls, name, kind: 'GL Account', shortCode, lineId: lines[line] }, who.admin);
  const contributions = await control('Comfort Fund Members\' Contributions', 'CMFCONT', '2', 'L10');
  const owed = await control('Comfort Fund Loans', 'CMFLOAN', '1', 'B30');
  const unnamed = await account('2210', 'Comfort Fund Contributions With No Member');
  const { id } = await funds.create({
    code: 'CMF', name: 'Comfort Fund', start: '202612', who: 'sent', contribution: contributions.id, loan: owed.id, bank: bank.id, trustee: trustee.id,
    income: accounts['4010-0001'], interest: accounts['4010-0001'], surplus: surplus.id,
  }, { fund: { id: 0 } }, who.admin);
  const fund = { id, code: 'CMF', name: 'Comfort Fund', period: '202612', surplusId: surplus.id };

  const { typeId } = await setup.approve('types', (await setup.enterType(null, { code: 'CF', name: 'Comfort Loan', fundId: id, months: 24, payCodes: 'PL590' }, who.accountant)).id, who.approver);
  await setup.approve('rates', (await setup.enterRate({ typeId, rate: '12', from: '2025-01-01' }, who.accountant)).id, who.approver);

  const loans = [];
  for (const [n, amount, effectiveOn, paid] of LOANS) {
    const terms = await work.check(fund, { memberId: members[n].id, typeId, amount, months: 24, effectiveOn });
    loans.push({ memberId: members[n].id, typeId, amount, rate: '12.0000', months: 24, effectiveOn, firstPeriod: effectiveOn.slice(0, 7).replace('-', ''), owed: money.toDecimal(money.parse(terms.total) - money.parse(terms.monthly) * BigInt(paid)) });
  }
  const owes = new Map();
  for (const l of loans) owes.set(l.memberId, money.add(owes.get(l.memberId) || 0n, money.parse(l.owed)));
  const rows = [
    ...CONTRIBUTED.map((amount, i) => ({ type: 'contribution', memberId: members[i].id, amount: money.parse(amount) })),
    ...[...owes].map(([memberId, amount]) => ({ type: 'loan', memberId, amount })),
  ];
  await ledger.transaction((tx) => history.bring(tx, who.admin, { fund, name: 'Payroll’s history to November 2026', hash: 'd'.repeat(64), rows, loans, unnamed: { accountId: unnamed.id, amount: money.parse('18250.00') } }));
  console.log(`demo:opening: the Comfort Fund, ${CONTRIBUTED.length} members' contributions and ${loans.length} loans waiting on Open Balance. Its bank is not added yet.`);
}

main()
  .catch((err) => { console.error(`demo:opening: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
