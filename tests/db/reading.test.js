'use strict';

/*
 * What the reports say, against figures worked out by hand: balances over months, history with its running balance,
 * the three trial balances, income and expenses. Every expected figure has its arithmetic beside it.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('reading');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
let w;
let n = 0;
let member;

const post = (date, lines, fundId = w.funds.a) => ledger.transaction((tx) => {
  n += 1;
  return ledger.post(tx, w.people.approve, {
    fundId, date, kind: 'journal', number: `J${String(n).padStart(4, '0')}`, reference: 'R', narration: `Entry ${n}`, sourceKey: `t:${n}`,
    enteredBy: w.people.enter.userId, lines: lines.map(([accountId, debit, credit, memo]) => ({ accountId, debit, credit, memo })),
  });
});
async function openMonth(period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [w.funds.a]);
  await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE fund_id = ? AND period = ?", [w.funds.a, period]);
}

/*
 * Alpha, three months:
 *   October   1  bank 100,000.00 Dr, surplus 100,000.00 Cr                       (Entry 1)
 *   November  5  bank 2,500.75 Dr, income 2,500.75 Cr                            (Entry 2)
 *            20  stationery 1,200.50 Dr, bank 1,200.50 Cr                        (Entry 3)
 *   December  1  loan of member 7: 40,000.00 Dr, bank 40,000.00 Cr               (Entry 4)
 *            10  bank 5,000.00 Dr, loan of member 7: 5,000.00 Cr                 (Entry 5)
 *            10  charges 52.50 Dr, bank 52.50 Cr                                 (Entry 6)
 *            20  trustee 300.00 Cr, bank 300.00 Dr                               (Entry 7)
 * and Beta posts 999.00 to stationery on 12 December, which must show nowhere in Alpha.
 */
test.before(async () => {
  await h.create();
  w = await h.world({ first: '202610', period: '202612' });
  const { acc } = w;
  member = (await ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: w.funds.a, memberId: 7, type: 'loan' }))).accountId;
  await openMonth('202610');
  await post('2026-10-01', [[acc.bankA, '100000.00'], [acc.surplus, null, '100000.00']]);
  await openMonth('202611');
  await post('2026-11-05', [[acc.bankA, '2500.75'], [acc.income, null, '2500.75']]);
  await post('2026-11-20', [[acc.stationery, '1200.50', null, 'Paper'], [acc.bankA, null, '1200.50']]);
  await openMonth('202612');
  await post('2026-12-01', [[member, '40000.00'], [acc.bankA, null, '40000.00']]);
  await post('2026-12-10', [[acc.bankA, '5000.00'], [member, null, '5000.00']]);
  await post('2026-12-10', [[acc.charges, '52.50'], [acc.bankA, null, '52.50']]);
  await post('2026-12-20', [[acc.bankA, '300.00'], [acc.trusteeA, null, '300.00']]);
  await post('2026-12-12', [[acc.stationery, '999.00'], [acc.bankB, null, '999.00']], w.funds.b);
});
test.after(h.drop);

test('balance at the end of each month', async () => {
  const at = (upTo) => ledger.balance({ fundId: w.funds.a, accountId: w.acc.bankA, upTo });
  assert.equal(await at('202609'), '0.00');
  assert.equal(await at('202610'), '100000.00');
  assert.equal(await at('202611'), '101300.25'); // 100,000.00 + 2,500.75 - 1,200.50
  assert.equal(await at('202612'), '66547.75'); //  101,300.25 - 40,000.00 + 5,000.00 - 52.50 + 300.00
});

test('history: brought forward, running balance, movement and closing', async () => {
  const x = await ledger.history({ fundId: w.funds.a, accountId: w.acc.bankA, from: '202611', to: '202612' });
  assert.equal(x.opening, '100000.00');
  assert.deepEqual(x.rows.map((r) => [r.date, r.number, r.debit, r.credit, r.balance]), [
    ['2026-11-05', 'J0002', '2500.75', '0.00', '102500.75'], // 100,000.00 + 2,500.75
    ['2026-11-20', 'J0003', '0.00', '1200.50', '101300.25'], // 102,500.75 - 1,200.50
    ['2026-12-01', 'J0004', '0.00', '40000.00', '61300.25'], // 101,300.25 - 40,000.00
    ['2026-12-10', 'J0005', '5000.00', '0.00', '66300.25'], //   61,300.25 + 5,000.00
    ['2026-12-10', 'J0006', '0.00', '52.50', '66247.75'], //     66,300.25 - 52.50
    ['2026-12-20', 'J0007', '300.00', '0.00', '66547.75'], //    66,247.75 + 300.00
  ]);
  assert.equal(x.debit, '7800.75'); //   2,500.75 + 5,000.00 + 300.00
  assert.equal(x.credit, '41253.00'); // 1,200.50 + 40,000.00 + 52.50
  assert.equal(x.closing, '66547.75'); // 100,000.00 + 7,800.75 - 41,253.00
});

test('history: a later page starts from the balance the earlier pages ended on', async () => {
  const x = await ledger.history({ fundId: w.funds.a, accountId: w.acc.bankA, from: '202611', to: '202612', page: 2, pageSize: 4 });
  assert.deepEqual([x.page, x.total, x.totalPages], [2, 6, 2]);
  assert.deepEqual(x.rows.map((r) => r.balance), ['66247.75', '66547.75']); // after J0004 and J0005: 66,300.25; then - 52.50, + 300.00
});

test('history: the remarks of a line are shown before the narration, and another fund never shows', async () => {
  const x = await ledger.history({ fundId: w.funds.a, accountId: w.acc.stationery, from: '202610', to: '202612' });
  assert.deepEqual(x.rows.map((r) => [r.narration, r.balance]), [['Paper', '1200.50']]);
});

test('trial balance, all accounts: each on its side, both sides equal', async () => {
  const x = await ledger.trialBalance({ fundId: w.funds.a, upTo: '202612', mode: 'all' });
  assert.deepEqual(x.rows.map((r) => [r.code, r.debit, r.credit]), [
    ['1010-0001', '66547.75', '0.00'],
    ['1020-0001', '0.00', '300.00'],
    ['1310-TT/1006', '35000.00', '0.00'], // 40,000.00 - 5,000.00
    ['3010-0001', '0.00', '100000.00'],
    ['4010-0001', '0.00', '2500.75'],
    ['5010-0001', '1200.50', '0.00'],
    ['5010-0002', '52.50', '0.00'],
  ]);
  assert.equal(x.debit, '102800.75'); //  66,547.75 + 35,000.00 + 1,200.50 + 52.50
  assert.equal(x.credit, '102800.75'); // 300.00 + 100,000.00 + 2,500.75
  assert.equal(x.agrees, true);
});

test('trial balance by main account: debit and credit balances under one main are not netted', async () => {
  await post('2026-12-22', [[w.acc.bankA, '80.00'], [w.acc.charges, null, '80.00']]);
  try {
    const x = await ledger.trialBalance({ fundId: w.funds.a, upTo: '202612', mode: 'main' });
    const expenses = x.rows.find((r) => r.code === '5010');
    // stationery 1,200.50 Dr; charges 52.50 - 80.00 = 27.50 Cr: shown as both, not as 1,173.00 net
    assert.deepEqual([expenses.debit, expenses.credit], ['1200.50', '27.50']);
    assert.equal(x.debit, '102828.25'); //  bank 66,627.75 + loan 35,000.00 + stationery 1,200.50
    assert.equal(x.credit, '102828.25'); // 300.00 + 100,000.00 + 2,500.75 + 27.50
    const one = await ledger.trialBalance({ fundId: w.funds.a, upTo: '202612', mode: 'one', mainId: w.mains.expense });
    assert.deepEqual([one.rows.length, one.debit, one.credit, one.difference], [2, '1200.50', '27.50', '1173.00']);
  } finally {
    await post('2026-12-22', [[w.acc.charges, '80.00'], [w.acc.bankA, null, '80.00']]);
  }
});

test('trial balance of an earlier month leaves later postings out', async () => {
  const x = await ledger.trialBalance({ fundId: w.funds.a, upTo: '202611', mode: 'all' });
  assert.deepEqual([x.debit, x.credit], ['102500.75', '102500.75']); // 101,300.25 + 1,200.50; 100,000.00 + 2,500.75
});

test('income, expenses and surplus of a range of months', async () => {
  const x = await ledger.incomeAndExpenses(w.funds.a, '202601', '202612');
  assert.equal(x.income, '2500.75');
  assert.equal(x.expenses, '1253.00'); // 1,200.50 + 52.50
  assert.equal(x.surplus, '1247.75'); //  2,500.75 - 1,253.00
  const dec = await ledger.incomeAndExpenses(w.funds.a, '202612', '202612');
  assert.equal(dec.surplus, '-52.50'); // no income in December, 52.50 spent
});

test('ledger:check agrees with all of it', async () => {
  assert.deepEqual((await ledger.check()).problems, []);
});
