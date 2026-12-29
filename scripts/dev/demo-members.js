#!/usr/bin/env node
'use strict';

/*
 * npm run demo:members: made-up members and contributions for a development database, after demo:books. It makes the
 * made-up payroll database that .env names (PAYROLL_DB_NAME, ending in _payroll_made_up) again from nothing, with the
 * read-only login .env names, and then everything goes the way it does for people and for the daily job:
 *
 *   payroll is read twice, some weeks apart, so that there are changes and a number to settle;
 *   the amounts of each rank are entered by the accountant and approved by the approver, and a later set waits;
 *   December's contributions of three classes are taken in as the payroll link will take them: a few short, over or missing;
 *   beneficiaries are entered for three members: one list in force, one waiting, one that would replace the one in force.
 *
 * Every person in it is invented. Refused outside development, off this machine, and when there are members already.
 */
const mysql = require('mysql2/promise');
const db = require('../../src/db');
const config = require('../../src/config');
const money = require('../../src/shared/money');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const refresh = require('../../src/modules/members/members.refresh');
const beneficiaries = require('../../src/modules/members/beneficiaries.service');
const contributions = require('../../src/modules/contributions/contributions.service');
const { credits } = require('../../src/modules/contributions/contributions.credits');
const madeUp = require('./made-up-payroll');

const PEOPLE = 60;
const MONTH = '202612';
const NVP = ['1500.00', '1500.00', '2000.00', '2500.00', '3000.00', '3500.00', '4000.00', '4500.00', '5000.00', '6000.00', '7000.00', '8500.00', '10000.00', '12000.00', '15000.00'];
const amountOf = (list, i) => list[Math.min(i, list.length - 1)];
const half = (amount) => money.toDecimal(money.parse(amount) / 2n);
const everything = () => true;

async function payroll() {
  const { PAYROLL_DB_HOST: host = '', PAYROLL_DB_NAME: database = '', PAYROLL_DB_USER: user, PAYROLL_DB_PASSWORD: password } = process.env;
  if (!config.isDevelopment || !/^(localhost|::1|127(\.\d{1,3}){3})$/i.test(host) || !/_payroll_made_up$/.test(database) || !user || !password) {
    throw new Error('This is for a development database on this machine, with a made-up payroll (npm run payroll:made-up) named in .env.');
  }
  const conn = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await madeUp.create(conn, database, { people: PEOPLE });
  await madeUp.login(conn, { database, user, host: '%', password });
  return { conn, database };
}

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

  const { conn, database } = await payroll();
  try {
    await read();
    await madeUp.later(conn, database, { people: PEOPLE });
    await read();
  } finally {
    await conn.end();
  }

  // the amounts of each rank
  const { ranks } = await contributions.rates(funds.NVP, who.accountant);
  const enter = (fund, from, amount) => contributions.enterRates(fund, { from, amounts: ranks.map((k, i) => ({ rankId: k.id, amount: amount(i) })) }, who.accountant);
  for (const [fund, amount] of [[funds.NVP, (i) => amountOf(NVP, i)], [funds.DPF, (i) => half(amountOf(NVP, i))]]) {
    await contributions.approveRates(fund, (await enter(fund, MONTH, amount)).id, who.approver);
  }
  await enter(funds.NVP, '202701', (i) => money.toDecimal(money.add(money.parse(amountOf(NVP, i)), 50000n)));

  // what December brought for three classes: the 5th short, the 9th over, the 13th missing
  let taken = 0;
  for (const classCode of ['3', '4', '5']) {
    const due = (await contributions.monthly(funds.NVP, { month: MONTH }, 1000)).rows;
    const of = new Set((await db.query('SELECT id FROM members WHERE class_code = ?', [classCode])).map((m) => m.id));
    const items = due.filter((r) => of.has(r.memberId)).map((r, i) => ({ memberId: r.memberId, amount: i === 4 ? half(r.expected) : i === 8 ? money.toDecimal(money.add(money.parse(r.expected), 25000n)) : r.expected })).filter((_, i) => i !== 12);
    if (!items.length) continue;
    const sourceKey = `demo:NVP:${classCode}:${MONTH}`;
    await ledger.transaction(async (tx) => {
      const { lines, total } = await credits(tx, who.approver, { fundId: funds.NVP.id, period: MONTH, classCode, sourceKey, items });
      await documents.createPosted(tx, who.approver, {
        fundId: funds.NVP.id, kind: 'payroll', date: '2026-12-23', reference: `Payroll class ${classCode}`, narration: `Contributions of December 2026, class ${classCode}`, sourceKey, enteredBy: who.accountant.id, enteredAt: null,
        lines: [{ accountId: funds.NVP.bank_account_id, debit: total, credit: '0.00', memo: '' }, ...lines],
      });
    });
    taken += items.length;
  }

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
  await propose(first, [heir(first, 'Amara', 'wife', '60.00'), heir(first, 'Tobi', 'son', '30.00')], true);
  await propose(first, [heir(first, 'Amara', 'wife', '50.00'), heir(first, 'Tobi', 'son', '25.00'), heir(first, 'Sade', 'daughter', '25.00')], false);
  await propose(second, [heir(second, 'Kemi', 'wife', '100.00')], true);
  await propose(third, [heir(third, 'Bola', 'brother', '100.00')], false);
  const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM members');
  console.log(`demo:members: ${n} invented members read from the made-up payroll, amounts for ${ranks.length} ranks, ${taken} contributions of December 2026, beneficiaries of 3 members.`);
}

main()
  .catch((err) => { console.error(`demo:members: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
