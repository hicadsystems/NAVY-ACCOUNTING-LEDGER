'use strict';

/*
 * The figures of the loan reports, by hand. The open month is December 2026, so the months up to November are due. All at 12% over 24 months.
 *
 *   member 1  B1  100,000.00 from 15/06/2026: 112,000.00, 4,666.67 a month from July. Five months due, 23,333.35, and as much came
 *   member 2  B1   60,000.00 from 15/06/2026:  67,200.00, 2,800.00 a month. Three came before, 8,400.00, and 2,800.00 in December: four of five
 *   member 3  B2   10,000.01 from 20/11/2026:  11,200.01, 466.67 a month from December. Nothing due yet, and December's came
 *   member 4  B2    1,000.00 from 10/10/2026:   1,120.00, 46.67 a month from November. 100.00 was left, 150.00 came: repaid, and 50.00 above
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('loans_reports');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const setup = require('../../src/modules/loans/loans.setup');
const { bringIn } = require('../../src/modules/loans/loans.api');

clock.today = () => '2026-12-28';
let w;
let app;
let ada;
const LOANS = [[1, 'B1', '100000.00', '2026-06-15', '88666.65'], [2, 'B1', '60000.00', '2026-06-15', '58800.00'], [3, 'B2', '10000.01', '2026-11-20', '11200.01'], [4, 'B2', '1000.00', '2026-10-10', '100.00']];
const CAME = [[2, '2800.00'], [3, '466.67'], [4, '150.00']];

test.before(async () => {
  await h.create();
  w = await h.world({ members: 4 });
  const [{ enter, approve }, fundId] = [w.people, w.funds.a];
  const { typeId } = await setup.approve('types', (await setup.enterType(null, { code: 'WL', name: 'Welfare Loan', fundId, months: 24, payCodes: '' }, enter)).id, approve);
  await ledger.transaction(async (tx) => {
    for (const [memberId, batch, amount, effectiveOn, owed] of LOANS) await bringIn(tx, enter, { memberId, typeId, amount, rate: '12', months: 24, owed, effectiveOn, batch, remarks: '' });
    const accounts = await ledger.openMemberAccounts(tx, enter, { fundId, memberIds: [1, 2, 3, 4], type: 'loan' });
    // 88,666.65 + 58,800.00 + 11,200.01 + 100.00
    await documents.createPosted(tx, approve, { fundId, kind: 'journal', date: '2026-12-01', reference: 'OLD', narration: 'Old loans', sourceKey: 'test:old', enteredBy: enter.userId, lines: [...LOANS.map(([m, , , , owed]) => ({ accountId: accounts.get(m), debit: owed, credit: '0.00' })), { accountId: w.acc.surplus, debit: '0.00', credit: '158766.66' }] });
  });
  await ledger.transaction(async (tx) => {
    await payrollLoans.hold(tx, fundId, CAME.map(([m]) => m));
    const { lines, total } = await payrollLoans.credits(tx, approve, { fundId, period: '202612', classCode: '3', sourceKey: 'test-payroll:1', items: CAME.map(([memberId, amount]) => ({ memberId, amount, codes: [] })) });
    await documents.createPosted(tx, approve, { fundId, kind: 'journal', date: '2026-12-28', reference: 'PAY', narration: 'Payroll', sourceKey: 'test-payroll:1', enteredBy: enter.userId, lines: [{ accountId: w.acc.trusteeA, debit: total, credit: '0.00' }, ...lines] });
  });
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: fundId, may: EVERY });
});
test.after(async () => { if (app) await app.stop(); await h.drop(); });

/** A report's rows as text of the columns asked for, and its totals. */
async function report(query, keys) {
  const r = await ada.get(`/api/loans/reports?report=${query}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return [r.body.data.map((x) => keys.map((k) => x[k]).join(' ')), r.body.meta.totals];
}

test('the Receivable List: what the money covers in months, and what is left', async () => {
  const [rows, totals] = await report('receivables', ['serviceNumber', 'principal', 'interest', 'total', 'monthly', 'paid', 'repaid', 'left', 'owed']);
  assert.deepEqual(rows, [
    'TT/1000 100000.00 12000.00 112000.00 4666.67 5 23333.35 19 88666.65',
    'TT/1001 60000.00 7200.00 67200.00 2800.00 4 11200.00 20 56000.00',
    'TT/1002 10000.01 1200.00 11200.01 466.67 1 466.67 23 10733.34',
    'TT/1003 1000.00 120.00 1120.00 46.67 24 1120.00 0 0.00',
  ]);
  assert.deepEqual(totals, { principal: '171000.01', interest: '20520.00', total: '191520.01', repaid: '36120.02', owed: '155399.99' });
  assert.equal((await report('receivables&only=yes', ['serviceNumber']))[0].length, 3);
  assert.equal((await report('receivables&batch=B2', ['serviceNumber']))[1].owed, '10733.34');
});

test('the Loan Summary: expected to date, this year, in all, and the difference, batch by batch', async () => {
  const [rows, totals] = await report('summary&year=2026', ['batch', 'effective', 'count', 'people', 'total', 'expected', 'year', 'paid', 'difference']);
  assert.deepEqual(rows, [
    'B1 2026-06-15 5 2 179200.00 37333.35 2800.00 34533.35 2800.00', // 23,333.35 + 14,000.00 expected; 23,333.35 + 11,200.00 came
    'B2 2026-10-10 1 2 12320.01 46.67 566.67 1586.67 -1540.00', // of member 4's 150.00 the loan took 100.00
  ]);
  assert.deepEqual([totals.total, totals.expected, totals.year, totals.paid, totals.difference, totals.people], ['191520.01', '37380.02', '3366.67', '36120.02', '1260.00', '4']);
});

test('Behind, Loan Position and the Batch List', async () => {
  assert.deepEqual((await report('behind', ['serviceNumber', 'paid', 'due', 'owed']))[0], ['TT/1001 4 5 56000.00']);
  const [rows, totals] = await report('position', ['name', 'sided']);
  assert.deepEqual(rows, ['MEMBER1 Test 88,666.65 Dr', 'MEMBER2 Test 56,000.00 Dr', 'MEMBER3 Test 10,733.34 Dr', 'MEMBER4 Test 50.00 Cr']);
  assert.equal(totals.sided, '155,349.99 Dr');
  assert.deepEqual((await report('batch&batch=B2', ['serviceNumber', 'amount', 'status']))[0].sort(), ['TT/1002 10000.01 Being Repaid', 'TT/1003 1000.00 Repaid']);
});

test('what stands above what was owed is shown on the register, and the check agrees', async () => {
  const o = (await ada.get('/api/loans/overview')).body.data;
  assert.equal(o.owed, '155399.99');
  assert.match(JSON.stringify(o), /"50\.00"/);
  assert.equal(o.check.count, 0);
});
