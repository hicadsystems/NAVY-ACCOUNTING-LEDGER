#!/usr/bin/env node
'use strict';

/*
 * npm run demo:claims: made-up claims and NAVIP records for a development database, after demo:books, demo:members and
 * demo:loans. Everything goes the way it does for people: each entered by one person of the demo and approved by another.
 *
 *   the three claim types (NAVIP, Dependant Fund, Discharge), the 12% of NAVIP, the Dependant Fund's amount by rank, and the
 *   accounts each fund pays claims from; a new Dependant Fund amount from January waits;
 *   the NAVIP fund's Pay Per-Rank of earlier years, so that years of service count;
 *   five members who left on 30/11/2026, with their NAVIP records in batch NAV-2612;
 *   a NAVIP claim paid, another in a payment that waits, a third approved and not paid, a fourth waiting; a claim on a member's
 *   death, to the beneficiaries; a Dependant Fund claim waiting and one rejected; a Discharge of a member who owes a loan, waiting.
 *
 * Every person in it is invented. Refused outside development and when there are claims already.
 */
const db = require('../../src/db');
const config = require('../../src/config');
const setup = require('../../src/modules/claims/claims.setup');
const navip = require('../../src/modules/claims/claims.navip');
const work = require('../../src/modules/claims/claims.work');
const payments = require('../../src/modules/claims/claims.payments');
const service = require('../../src/modules/claims/claims.service');
const loans = require('../../src/modules/loans/loans.api');
const money = require('../../src/shared/money');
const refresh = require('../../src/modules/members/members.refresh');
const { check } = require('../../src/modules/claims/claims.check');

const LEFT = '2026-11-30';
const DATE = '2026-12-18';
const BATCH = 'NAV-2612';

/**
 * Members leave the way they do: payroll says so, and Refresh From Payroll reads it. The made-up payroll, beside the
 * development database on the same server, is written; the register is written by the refresh alone.
 */
async function leave(memberIds, person) {
  const database = `${process.env.DB_NAME || 'navy_ledger'}_payroll_made_up`; // as npm run payroll:made-up names it
  if (!/^[a-z0-9_]+$/i.test(database)) throw new Error('The database name has a character it may not have.');
  const numbers = (await db.query('SELECT service_number FROM members WHERE id IN (?)', [memberIds])).map((m) => m.service_number);
  await db.query(`UPDATE \`${database}\`.hr_employees SET DateLeft = ?, exittype = 'RET' WHERE Empl_ID IN (?)`, [LEFT.replace(/-/g, ''), numbers]);
  let r = await refresh.run({ userId: null, username: 'SYSTEM', ip: null, userAgent: 'demo:claims' });
  if (r.status === 'stopped') { // more leave than a refresh takes without asking: a person looks and says to go on
    const last = (await db.query('SELECT id FROM member_refreshes ORDER BY id DESC LIMIT 1'))[0];
    r = await (await refresh.start(person, { allow: last.id })).done;
  }
  if (!r || r.status !== 'done') throw new Error(`Payroll was not read: ${r ? r.problem : 'no answer'}`);
}

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver', 'loans')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, memberId: null, ip: '127.0.0.1', userAgent: 'demo:claims' }]));
  const funds = Object.fromEntries((await db.query("SELECT f.id, f.code, f.name, f.bank_account_id, p.period FROM funds f JOIN fund_periods p ON p.fund_id = f.id AND p.status = 'open'")).map((f) => [f.code, f]));
  const cost = (await db.query("SELECT id FROM accounts WHERE code = '5030-0001'"))[0];
  if (!who.loans || !funds.NVP || !funds.DPF || !cost) throw new Error('The demo accounts and books are missing: run npm run seed and npm run demo:books first.');
  if ((await db.query('SELECT COUNT(*) AS n FROM claims'))[0].n || (await db.query('SELECT COUNT(*) AS n FROM claim_types'))[0].n) throw new Error('There are claims already. npm run migrate:fresh empties a development database.');
  if (!(await db.query('SELECT COUNT(*) AS n FROM loans'))[0].n) throw new Error('There are no loans: run npm run demo:loans first.');
  const ranks = await db.query('SELECT id, name, sort_order FROM ref_rank ORDER BY sort_order');
  const banks = await db.query('SELECT id FROM ref_bank ORDER BY id');
  const members = await db.query("SELECT m.id, m.full_name, m.rank_id, r.sort_order FROM members m JOIN ref_rank r ON r.id = m.rank_id WHERE m.status = 'active' AND r.sort_order BETWEEN 3 AND 17 ORDER BY m.number_key, m.id");
  const owing = new Set((await db.query("SELECT DISTINCT member_id FROM loans WHERE status NOT IN ('rejected', 'reversed')")).map((r) => r.member_id));
  const withHeirs = (await db.query("SELECT s.member_id FROM beneficiary_sets s JOIN beneficiaries b ON b.set_id = s.id WHERE s.status = 'approved' GROUP BY s.id HAVING SUM(b.share) = 100.00"))[0];
  const withChild = new Set((await db.query("SELECT DISTINCT member_id FROM member_family WHERE kind = 'child' AND first_name IS NOT NULL")).map((r) => r.member_id));

  // ---- Claim Type ----
  const types = {};
  for (const [code, name, calculation, fund, oldCode] of [['NVP', 'NAVIP Claim', 'navip', 'NVP', '10'], ['DPF', 'Dependant Fund Claim', 'dependant', 'DPF', '20'], ['DIS', 'Discharge Claim', 'discharge', null, '']]) {
    const { id } = await setup.enterType({ code, name, calculation, fundId: fund ? funds[fund].id : null, oldCode }, who.accountant);
    await setup.approve('types', id, who.approver);
    types[calculation] = id;
  }
  await setup.approve('sets', (await setup.enterSet(funds.NVP, { typeId: types.navip, from: '201501', addition: '12' }, who.accountant)).id, who.approver);
  const perDependant = (step) => Object.fromEntries(ranks.filter((r) => r.name !== 'Retired').map((r, i) => [r.id, `${50000 + step * i}.00`]));
  await setup.approve('sets', (await setup.enterSet(funds.DPF, { typeId: types.dependant, from: '202601', amounts: perDependant(10000) }, who.accountant)).id, who.approver);
  await setup.enterSet(funds.DPF, { typeId: types.dependant, from: '202701', amounts: perDependant(12500) }, who.accountant); // waits
  for (const f of Object.values(funds)) await setup.approve('accounts', (await setup.enterAccounts({ fundId: f.id, bankAccountId: f.bank_account_id, costAccountId: cost.id }, who.accountant)).id, who.approver);

  // ---- the NAVIP fund's Pay Per-Rank of earlier years, so that years of service count: a month's amount until 2025, and the
  // year's amount in 2026, when the fund is collected once a year (the set of December 2026 is demo:books')
  const now = (await db.query("SELECT id FROM contribution_rate_sets WHERE fund_id = ? AND status = 'approved' ORDER BY from_period LIMIT 1", [funds.NVP.id]))[0];
  if (now) {
    for (const [from, divide] of [['201501', 12], ['202601', 1]]) {
      const { insertId } = await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, status, entered_by, decided_by, approved_period) VALUES (?, ?, 'approved', ?, ?, ?)", [funds.NVP.id, from, who.accountant.id, who.approver.id, from]);
      await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) SELECT ?, rank_id, ROUND(amount / ?, 2) FROM contribution_rates WHERE set_id = ?', [insertId, divide, now.id]);
    }
  }

  // ---- Navip: five who left, each with the date of their present rank and the one below it ----
  const free = members.filter((m) => !owing.has(m.id) && !withChild.has(m.id) && (!withHeirs || m.id !== withHeirs.member_id));
  const leavers = free.slice(0, 5);
  const heirs = withHeirs ? members.find((m) => m.id === withHeirs.member_id) : null;
  const gone = [...leavers, ...(heirs ? [heirs] : [])];
  await leave(gone.map((m) => m.id), who.accountant);
  for (const [i, m] of gone.entries()) {
    const below = ranks.find((r) => r.sort_order === m.sort_order - 1);
    const dates = { ...(below ? { [below.id]: `${2012 + i}-03-01` } : {}), [m.rank_id]: `${2019 + (i % 4)}-07-01` };
    await navip.save(m.id, { batch: BATCH, beneficiary: m.full_name, bankId: banks[i % banks.length].id, accountNumber: `10${String(4470210 + i * 1379).padStart(8, '0')}`, dates }, who.accountant);
  }

  // ---- claims ----
  const bankOf = (i) => ({ bankId: banks[i % banks.length].id, accountNumber: `20${String(5512030 + i * 2711).padStart(8, '0')}` });
  const apply = async (typeId, m, more = {}, i = 0) => (await work.apply({ typeId, memberId: m.id, reason: 'Retirement', date: DATE, beneficiary: m.full_name, ...bankOf(i), ...more }, who.accountant)).id;
  const approve = async (id) => { const c = await service.get(id, who.approver); await work.approve(id, { version: c.version, seen: c.working.seen }, who.approver, who.approver); };
  const pay = async (claimIds, chequeNumber, batch = '') => (await payments.enter({ claimIds, batch, chequeNumber, chequeDate: '2026-12-22' }, who.accountant)).id;
  const post = async (id) => { const p = await service.payment(id, who.approver); await payments.approve(id, { version: p.version, seen: p.willPost.seen }, who.approver, who.approver); };

  const [a, b, c, d, e] = leavers;
  const paid = await apply(types.navip, a, {}, 0);
  await approve(paid);
  await post(await pay([paid], '000981'));
  const inPayment = await apply(types.navip, b, {}, 1);
  await approve(inPayment);
  await pay([inPayment], '000982');
  await approve(await apply(types.navip, c, {}, 2));
  await apply(types.navip, d, { remarks: 'Papers from the ship received' }, 3);
  if (heirs) await apply(types.navip, heirs, { reason: 'Death of the member', beneficiary: '', bankId: null, accountNumber: '' });
  void e; // a record with no claim yet

  const parents = members.filter((m) => withChild.has(m.id) && !owing.has(m.id));
  const child = async (m) => (await db.query("SELECT TRIM(CONCAT_WS(' ', last_name, first_name)) AS name FROM member_family WHERE member_id = ? AND kind = 'child' AND first_name IS NOT NULL ORDER BY id LIMIT 1", [m.id]))[0].name;
  if (parents[0]) await apply(types.dependant, parents[0], { reason: 'Death of a dependant', dependant: await child(parents[0]) }, 4);
  if (parents[1]) {
    const no = await apply(types.dependant, parents[1], { reason: 'Death of a dependant', dependant: await child(parents[1]) }, 5);
    await work.reject(no, { version: (await service.get(no, who.approver)).version, reason: 'The death certificate is not attached.' }, who.approver, who.approver);
  }
  // a Discharge of a member who owes a loan: the loan is taken off, one by one
  const borrowers = (await db.query("SELECT DISTINCT l.member_id AS id FROM loans l WHERE l.status = 'paid' ORDER BY l.member_id")).map((r) => r.id).filter((id) => !gone.some((m) => m.id === id));
  let best = null; // the one whose contributions cover the most after the loans, and at least one who has anything
  for (const id of borrowers) {
    if (!(await loans.owes(id)).length) continue;
    const body = { typeId: types.discharge, memberId: id, reason: 'Leaving the service', date: DATE, ...bankOf(6) };
    const w = await work.check(body);
    if (!w.problem && (!best || money.compare(money.parse(w.due), money.parse(best.due)) > 0)) best = { id, due: w.due };
  }
  if (best) {
    await leave([best.id], who.accountant);
    const m = (await db.query('SELECT id, full_name FROM members WHERE id = ?', [best.id]))[0];
    await apply(types.discharge, m, { reason: 'Leaving the service' }, 6);
  }

  const { differences } = await check();
  if (differences.length) throw new Error(`the claims do not agree with the ledger: ${differences.map((x) => x.says).join(' ')}`);
  const n = (await db.query('SELECT COUNT(*) AS n FROM claims'))[0].n;
  console.log(`demo:claims: 3 claim types, ${gone.length} NAVIP records in batch ${BATCH}, ${n} claims: one paid, one in a payment that waits, one approved, the rest waiting or rejected. The paid claims agree with the ledger.`);
}

main()
  .catch((err) => { console.error(`demo:claims: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
