#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:loans: how fast Loan Processing answers with 5,000 loans of 2,500 members in two funds, and 15,000 deductions of
 * three payroll months. It makes a database of its own (<DB_NAME>_test_speed_loans), fills it with the app's own functions, checks
 * that the register agrees with the ledger, asks the real routes, prints the times and drops the database. A page over a second fails
 * it; a payroll month of 2,500 deductions and a whole register on paper or in Excel are no pages, and may take 30 seconds.
 */
const h = require('../db/harness').open('speed_loans');
const { start, EVERY } = require('../db/api');
const pdf = require('../../src/shared/printouts/browser');
const clock = require('../../src/shared/clock');
const money = require('../../src/shared/money');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const setup = require('../../src/modules/loans/loans.setup');
const work = require('../../src/modules/loans/loans.work');
const service = require('../../src/modules/loans/loans.service');

const { db } = h;
let today = '2026-10-28';
clock.today = () => today;
const LOANS = 5000;
const MEMBERS = 2500;
const WAITING = 150;
const MONTHS = ['202610', '202611', '202612'];
const TIMES = 5;
const PAGE_MS = 1000;
const WHOLE_MS = 30000;

async function openMonth(funds, period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE status = 'open'");
  for (const id of funds) await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open') ON DUPLICATE KEY UPDATE status = 'open', open_fund_id = VALUES(open_fund_id)", [id, id, period]);
  today = `${period.slice(0, 4)}-${period.slice(4)}-28`;
}

async function fill(w) {
  const [enter, approve] = [w.people.enter, w.people.approve];
  const funds = [[w.funds.a, w.acc.bankA, w.acc.trusteeA], [w.funds.b, w.acc.bankB, w.acc.trusteeB]];
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Lieutenant', 'LT', 2)");
  await db.query("UPDATE members SET rank_id = 1 + id % 2, class_code = '3'");
  await openMonth(funds.map(([id]) => id), MONTHS[0]);
  const types = [];
  for (const [i, [fundId]] of funds.entries()) {
    for (const n of [1, 2]) {
      const { typeId } = await setup.approve('types', (await setup.enterType(null, { code: `T${i}${n}`, name: `Made Up Loan ${i + 1}-${n}`, fundId, months: 24, payCodes: `PL${i}${n}` }, enter)).id, approve);
      await setup.approve('rates', (await setup.enterRate({ typeId, rate: '12', from: '2024-01-01' }, enter)).id, approve);
      await setup.approve('limits', (await setup.enterLimits({ typeId, amounts: { 1: '500000', 2: '900000' } }, enter)).id, approve);
      types.push(typeId);
    }
  }
  const sums = new Map(funds.map(([id]) => [id, new Map()]));
  for (let from = 0; from < LOANS; from += 1000) {
    await ledger.transaction(async (tx) => {
      for (let n = from; n < Math.min(from + 1000, LOANS); n += 1) {
        const [fund, memberId] = [n < MEMBERS ? 0 : 1, (n % MEMBERS) + 1];
        const amount = String(100000 + (n % 50) * 2400);
        const paidOn = `2026-0${1 + (n % 8)}-15`;
        const owed = money.toDecimal(money.parse(amount));
        await work.bringIn(tx, enter, { memberId, typeId: types[fund * 2 + (n % 2)], amount, rate: '12', months: 24, owed, effectiveOn: paidOn, paidOn, batch: `B-${paidOn.slice(5, 7)}-${fund}${n % 10}`, remarks: '' });
        sums.get(funds[fund][0]).set(memberId, owed);
      }
    });
  }
  for (const [fundId, bank, trustee] of funds) {
    await ledger.transaction(async (tx) => {
      const own = sums.get(fundId);
      const accounts = await ledger.openMemberAccounts(tx, enter, { fundId, memberIds: [...own.keys()], type: 'loan' });
      const all = [...own.values()].reduce((t, v) => money.add(t, money.parse(v)), 0n);
      const line = (accountId, debit, credit) => ({ accountId, debit, credit });
      await documents.createPosted(tx, approve, {
        fundId, kind: 'journal', date: '2026-10-01', reference: 'START', narration: 'To begin with', sourceKey: `test:start:${fundId}`, enteredBy: enter.userId,
        lines: [...[...own].map(([m, v]) => line(accounts.get(m), v, '0.00')), line(bank, '90000000.00', '0.00'), line(trustee, '1000000.00', '0.00'), line(w.acc.surplus, '0.00', money.toDecimal(all + 9100000000n))],
      });
    });
  }
  const took = [];
  for (const period of MONTHS) {
    await openMonth(funds.map(([id]) => id), period);
    for (const [fundId, , trustee] of funds) {
      const t = Date.now();
      const items = [...sums.get(fundId).keys()].map((memberId) => ({ memberId, amount: '5000.00', codes: [] }));
      const sourceKey = `test-payroll:${fundId}:${period}`;
      await ledger.transaction(async (tx) => {
        await payrollLoans.hold(tx, fundId, items.map((i) => i.memberId));
        const { lines, total } = await payrollLoans.credits(tx, approve, { fundId, period, classCode: '3', sourceKey, items });
        await documents.createPosted(tx, approve, { fundId, kind: 'journal', date: await documents.dayInOpenMonth(fundId, tx.connection), reference: sourceKey, narration: 'Payroll deductions', sourceKey, enteredBy: enter.userId, lines: [{ accountId: trustee, debit: total, credit: '0.00' }, ...lines] });
      });
      took.push(Date.now() - t);
    }
  }
  const fundA = (await db.query('SELECT f.*, p.period FROM funds f JOIN fund_periods p ON p.open_fund_id = f.id WHERE f.id = ?', [w.funds.a]))[0];
  for (let n = 0; n < WAITING; n += 1) {
    const { id } = await work.apply(fundA, { memberId: n + 1, typeId: types[0], amount: '100000', months: 24, effectiveOn: today, batch: '' }, enter);
    if (n % 3 === 0) { const l = await service.get(fundA, id, approve); await work.approve(fundA, id, { version: l.version, seen: l.seen, reason: '' }, approve, approve); }
  }
  await db.query('ANALYZE TABLE loans, loan_receipts, loan_receipt_parts, loan_standings, documents, journal_lines, account_balances');
  return { type: types[0], month: Math.max(...took), one: (await db.query("SELECT id FROM loans WHERE fund_id = ? AND status = 'paid' ORDER BY id LIMIT 1", [w.funds.a]))[0].id };
}

async function main() {
  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let app;
  let slow = 0;
  try {
    await h.create();
    const w = await h.world({ first: '202610', period: '202610', members: MEMBERS });
    const made = await fill(w);
    const found = await service.check([w.funds.a, w.funds.b]);
    if (found.differences.length) throw new Error(`the filling is wrong: ${JSON.stringify(found.differences.slice(0, 3))}`);
    console.log(`${LOANS} loans, ${LOANS * MONTHS.length} deductions, loans:check finds no difference (${seconds()} s)\n`);
    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: EVERY });
    const second = await app.person({ username: 'second', fund: w.funds.a, may: EVERY });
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
      ['Loan Register, first page', '?tab=approve'], ['Progressing', '?tab=progressing'], ['Progressing, a late page', '?tab=progressing&page=90'], ['Repaid', '?tab=repaid'], ['Loan Enquiry', '?tab=all'], ['Search', '?tab=all&q=MEMBER77'], ['One batch', '?tab=all&q=B-03'],
      ['Figures, waiting and the check', '/overview?'], ['The check', '/check?'], ['Loan Repayment, December', '/repayments?month=202612'], ['Loan Repayment, October', '/repayments?month=202610'], ['Outside Payroll', '/receipts?'], ['Batch Approval', '/payments?'],
      ...['receivables', 'summary', 'behind', 'position', 'register', 'batch'].map((r) => [`Report: ${r}`, `/reports?report=${r}`]),
    ].flatMap(([label, url]) => [[label, url], [`${label}, all funds`, `${url}${url.endsWith('?') ? '' : '&'}funds=all`]]);
    for (const [label, url] of pages) await time(label, TIMES, PAGE_MS, () => who.get(`/api/loans${url}`));
    for (const [label, url] of [['One loan', `/${made.one}`], ['Loans of a member', '/members/7'], ['Loans to pay', '/payments/to-pay'], ['Finding a loan to repay', '/receipts/loans?q=MEMBER77'], ['Loan types', '/types']]) await time(label, TIMES, PAGE_MS, () => who.get(`/api/loans${url}`));
    await time('Dashboard', TIMES, PAGE_MS, () => who.get('/api/dashboard'));
    const ids = [];
    await time('An application', TIMES, PAGE_MS, async (i) => { const r = await who.post('/api/loans', { memberId: 1000 + i, typeId: made.type, amount: '120000', months: 24, effectiveOn: '2026-12-20', batch: '' }); ids.push(r.body.data && r.body.data.id); return r; });
    const seen = [];
    for (const id of ids) seen.push((await second.get(`/api/loans/${id}`)).body.data);
    await time('Approving it', TIMES, PAGE_MS, (i) => second.post(`/api/loans/${ids[i]}/approve`, { version: seen[i].version, seen: seen[i].seen, reason: '' }));
    const whole = (label, url) => time(label, 1, WHOLE_MS, () => who.get(`/api/loans${url}`));
    say('A payroll month of 2,500 deductions, posted', made.month, made.month, WHOLE_MS);
    await whole('The whole register in Excel, all funds', '/excel?tab=all&funds=all');
    await whole('One batch of it on paper', '/print?tab=all&q=B-03');
    await whole('The Receivable List in Excel, all funds', '/reports/excel?report=receivables&funds=all');
  } finally {
    if (app) await app.stop();
    await h.drop();
    await pdf.close(); // else the idle one keeps this script waiting for a minute
  }
  console.log(`\n${slow ? `${slow} answer(s) too slow` : 'Every page in under a second'}. Total time: ${seconds()} s`);
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
