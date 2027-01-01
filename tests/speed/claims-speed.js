#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:claims: how fast Claim Processing and Navip answer with 5,000 claims of 2,500 members in two funds and 2,500 NAVIP
 * records of one batch. It makes a database of its own (<DB_NAME>_test_speed_claims), fills it with the app's own functions, checks
 * that the paid claims agree with the ledger, asks the real routes, prints the times and drops the database. A page over a second
 * fails it; a whole register or a whole NAVIP batch on paper or in Excel is no page, and may take 30 seconds.
 */
const h = require('../db/harness').open('speed_claims');
const { start, EVERY } = require('../db/api');
const pdf = require('../../src/shared/printouts/browser');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const setup = require('../../src/modules/claims/claims.setup');
const work = require('../../src/modules/claims/claims.work');
const service = require('../../src/modules/claims/claims.service');
const bringIn = require('../../src/modules/claims/bring-in');
const { check } = require('../../src/modules/claims/claims.check');

const { db } = h;
clock.today = () => '2026-12-28';
const MEMBERS = 2500;
const WAITING = 150;
const TIMES = 5;
const PAGE_MS = 1000;
const WHOLE_MS = 30000;
const BATCH = 'NAV-SPEED';
const CLAIMS = ['claims.register:view', 'claims.register:add', 'claims.register:approve', 'claims.payments:view', 'claims.payments:add', 'claims.payments:approve', 'claims.types:view', 'claims.types:add', 'claims.types:edit', 'claims.types:approve',
  'claims.reports:view', 'navip.records:view', 'navip.records:add', 'navip.records:edit', 'navip.reports:view'];

async function fill(w) {
  const [enter, approve] = [w.people.enter, w.people.approve];
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Lieutenant', 'LT', 2)");
  await db.query("INSERT INTO ref_bank (id, name, code) VALUES (1, 'Made Up Bank', '01')");
  await db.query("UPDATE members SET rank_id = 1 + id % 2, date_left = '2026-11-30', status = 'left'");
  const cost = (await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 3, '5010-0003', 'Claims Paid to Members')", [w.mains.expense])).insertId;
  // Alpha's Pay Per-Rank from 2015: what the NAVIP schedule is worked from
  const set = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, status, entered_by, decided_by, approved_period) VALUES (?, '201501', 'approved', ?, ?, '201501')", [w.funds.a, enter.userId, approve.userId])).insertId;
  await db.query("INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 1, '1500.00'), (?, 2, '3000.00')", [set, set]);
  const fundA = { id: w.funds.a, period: '202612' };
  const types = {};
  for (const [code, name, calculation, fundId] of [['NVP', 'NAVIP Claim', 'navip', w.funds.a], ['DPF', 'Dependant Fund Claim', 'dependant', w.funds.b], ['DIS', 'Discharge Claim', 'discharge', null]]) {
    types[calculation] = (await setup.approve('types', (await setup.enterType({ code, name, calculation, fundId, oldCode: '' }, enter)).id, approve)).typeId;
  }
  if (!types.navip) types.navip = (await db.query("SELECT id FROM claim_types WHERE code = 'NVP'"))[0].id;
  if (!types.dependant) types.dependant = (await db.query("SELECT id FROM claim_types WHERE code = 'DPF'"))[0].id;
  await setup.approve('sets', (await setup.enterSet(fundA, { typeId: types.navip, from: '201501', addition: '12' }, enter)).id, approve);
  await setup.approve('sets', (await setup.enterSet(fundA, { typeId: types.dependant, from: '202601', amounts: { 1: '50000.00', 2: '80000.00' } }, enter)).id, approve);
  for (const [fundId, bank] of [[w.funds.a, w.acc.bankA], [w.funds.b, w.acc.bankB]]) await setup.approve('accounts', (await setup.enterAccounts({ fundId, bankAccountId: bank, costAccountId: cost }, enter)).id, approve);
  // the old records: a NAVIP record of every member, a NAVIP claim and a Dependant Fund claim of every member, paid before
  for (let from = 1; from <= MEMBERS; from += 500) {
    await ledger.transaction(async (tx) => {
      for (let m = from; m < from + 500 && m <= MEMBERS; m += 1) {
        const ranks = m % 2 ? [{ rankId: 1, from: '2015-03-01' }, { rankId: 2, from: '2021-07-01' }] : [{ rankId: 1, from: '2016-05-01' }];
        await bringIn.navip(tx, enter, { memberId: m, batch: BATCH, beneficiary: `MEMBER${m} Test`, bankId: 1, accountNumber: String(1000000000 + m), ranks });
        const paid = { reason: 'Retirement', date: `2026-${String(1 + (m % 11)).padStart(2, '0')}-10`, bankId: 1, accountNumber: String(1000000000 + m), status: 'paid', batch: `OLD-${m % 20}` };
        await bringIn.claim(tx, enter, { ...paid, typeId: types.navip, memberId: m, gross: '120000.00', addition: '12857.14', deducted: '0.00', due: '120000.00' });
        await bringIn.claim(tx, enter, { ...paid, typeId: types.dependant, memberId: m, reason: 'Death of a dependant', dependant: `CHILD${m} One`, gross: '50000.00', addition: '0.00', deducted: '0.00', due: '50000.00' });
      }
    });
  }
  // Beta's bank holds enough for what waits
  await ledger.transaction((tx) => documents.createPosted(tx, approve, { fundId: w.funds.b, kind: 'journal', date: '2026-12-01', reference: 'START', narration: 'To begin with', sourceKey: 'test:start', enteredBy: enter.userId, lines: [{ accountId: w.acc.bankB, debit: '90000000.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '90000000.00' }] }));
  for (let n = 0; n < WAITING; n += 1) {
    const { id } = await work.apply({ typeId: types.dependant, memberId: n + 1, reason: 'Death of a dependant', dependant: `CHILD${n + 1} Two`, date: '2026-12-20', bankId: 1, accountNumber: String(2000000000 + n) }, enter);
    if (n % 3 === 0) { const c = await service.get(id, approve); await work.approve(id, { version: c.version, seen: c.working.seen }, approve, approve); }
  }
  await db.query('ANALYZE TABLE claims, claim_documents, claim_payees, claim_payments, navip_records, navip_record_ranks, documents, journal_lines, account_balances');
  return { types, one: (await db.query("SELECT id FROM claims WHERE status = 'waiting' ORDER BY id LIMIT 1"))[0].id };
}

async function main() {
  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let app;
  let slow = 0;
  try {
    await h.create();
    const w = await h.world({ first: '202611', period: '202612', members: MEMBERS });
    const made = await fill(w);
    const found = await check();
    if (found.differences.length) throw new Error(`the filling is wrong: ${JSON.stringify(found.differences.slice(0, 3))}`);
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM claims');
    console.log(`${n} claims, ${MEMBERS} NAVIP records, claims:check finds no difference (${seconds()} s)\n`);
    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: [...EVERY, ...CLAIMS] });
    const second = await app.person({ username: 'second', fund: w.funds.a, may: [...EVERY, ...CLAIMS] });
    const say = (label, worst, middle, limit) => { if (worst > limit) slow += 1; console.log(`${label.padEnd(48)} ${worst.toFixed(0).padStart(8)} ms ${middle.toFixed(0).padStart(8)} ms${worst > limit ? '   TOO SLOW' : ''}`); };
    const time = async (label, times, limit, ask) => {
      const ms = [];
      for (let i = 0; i < times; i += 1) {
        const t = process.hrtime.bigint();
        const res = await ask(i);
        ms.push(Number((process.hrtime.bigint() - t) / 10000n) / 100);
        if (res.status >= 300) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      }
      ms.sort((a, b) => a - b);
      say(label, ms[times - 1], ms[Math.floor(times / 2)], limit);
    };
    console.log('page                                              slowest of 5    middle');
    const pages = [
      ['Claim Approval, first page', '?tab=open'], ['Paid', '?tab=paid'], ['Paid, a late page', '?tab=paid&page=90'], ['Rejected or Reversed', '?tab=closed'], ['All', '?tab=all'],
      ['Search', '?tab=all&q=MEMBER77'], ['One claim type', `?tab=all&type=${made.types.navip}`], ['One batch', '?tab=all&batch=OLD-3'],
      ['Figures and what waits', '/overview'], ['What the forms choose from', '/start'], ['The check', '/check'],
      ['One claim, worked out now', `/${made.one}`], ['A member, as the form needs them', '/members/7'],
      ['Claim Application Approval', '/payments'], ['Claims to pay', '/payments/to-pay'], ['Claim Type', '/types'],
      ['Claim Report By Date', `/reports?report=schedule&type=${made.types.dependant}&from=2026-01-01&to=2026-12-31`], ['Claim Report By Personnel', '/reports?report=member&member=7'],
      ['Navip', '/navip'], ['Navip, a late page', '/navip?page=90'], ['Navip, search', '/navip?q=MEMBER77'], ['One Navip record', '/navip/7'], ['Navip Pay Per-Rank', '/navip/rates'],
      ['Navip Report, a batch of 2,500', `/navip/report?batch=${BATCH}`],
    ];
    for (const [label, url] of pages) await time(label, TIMES, PAGE_MS, () => who.get(`/api/claims${url}`));
    await time('Dashboard', TIMES, PAGE_MS, () => who.get('/api/dashboard'));
    const body = (i) => ({ typeId: made.types.dependant, memberId: 1000 + i, reason: 'Death of a dependant', dependant: `CHILD${1000 + i} Three`, date: '2026-12-21', bankId: 1, accountNumber: String(3000000000 + i) });
    await time('Working a claim out', TIMES, PAGE_MS, (i) => who.post('/api/claims/work-out', body(i)));
    const ids = [];
    await time('A claim', TIMES, PAGE_MS, async (i) => { const r = await who.post('/api/claims', body(i)); ids.push(r.body.data && r.body.data.id); return r; });
    const seen = [];
    for (const id of ids) seen.push((await second.get(`/api/claims/${id}`)).body.data);
    await time('Approving it', TIMES, PAGE_MS, (i) => second.post(`/api/claims/${ids[i]}/approve`, { version: seen[i].version, seen: seen[i].working.seen }));
    const pays = [];
    await time('Sending it to be paid', TIMES, PAGE_MS, async (i) => { const r = await who.post('/api/claims/payments', { claimIds: [ids[i]], batch: '', chequeNumber: `SPD${i}`, chequeDate: '2026-12-22' }); pays.push(r.body.data && r.body.data.id); return r; });
    const payment = [];
    for (const id of pays) payment.push((await second.get(`/api/claims/payments/${id}`)).body.data);
    await time('Approving the payment, posted', TIMES, PAGE_MS, (i) => second.post(`/api/claims/payments/${pays[i]}/approve`, { version: payment[i].version, seen: payment[i].willPost.seen }));
    const whole = (label, url) => time(label, 1, WHOLE_MS, () => who.get(`/api/claims${url}`));
    await whole('The whole register in Excel', '/excel?tab=all');
    await whole('One batch of it on paper', '/print?tab=all&batch=OLD-3');
    await whole('The Navip batch of 2,500 in Excel', `/navip/report/excel?batch=${BATCH}`);
    await whole('The Navip batch of 2,500 on paper', `/navip/report/print?batch=${BATCH}`);
    const after = await check();
    if (after.differences.length) throw new Error(`what was paid does not agree: ${JSON.stringify(after.differences.slice(0, 3))}`);
  } finally {
    if (app) await app.stop();
    await h.drop();
    await pdf.close(); // else the idle one keeps this script waiting for a minute
  }
  console.log(`\n${slow ? `${slow} answer(s) too slow` : 'Every page in under a second'}. Total time: ${seconds()} s`);
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
