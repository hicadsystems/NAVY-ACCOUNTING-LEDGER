'use strict';

/*
 * Loan repayments through payroll's own month, over the real routes: taken in, sent, approved, reversed, taken in again, and the lines that
 * waited in a month posted before loans had joined.
 *
 * Alpha lends Welfare (PL501) and Car (PL502): 24 months at 12%, and 3 months at 10%. The loans were brought in owing what is said here,
 * and their opening balances are posted, so the register and the ledger agree from the start. November 2026 is closed, December open.
 *
 *   TT/1000   Welfare 112,000.00, 4,666.67 a month                       December  PL501 4,666.67           as due
 *   TT/1001   Welfare 112,000.00                                         December  PL501 4,000.00           666.67 short
 *   TT/1002   Welfare   4,000.00 left, of 4,666.67 a month               December  PL501 4,666.67           4,000.00 due, 666.67 above what is owed
 *   TT/1003   Welfare 112,000.00                                         December  nothing                  missed
 *   TT/1004   Welfare 112,000.00 and Car 1,100.00, 366.67 a month        December  PL501 4,666.67 PL502 366.67
 *   TT/1005   Welfare 112,000.00                                         December  PL501 5,000.00 -333.33   4,666.67
 *
 * Alpha is given 4,666.67 + 4,000.00 + 4,666.67 + 5,033.34 + 4,666.67 = 23,033.35 by five members.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('loanpay', { payroll: true });
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const api = require('../../src/modules/loans/loans.api');
const service = require('../../src/modules/loans/loans.service');

clock.today = () => '2026-12-28';
const { db, payroll: p } = h;
const M = '202612';
const line = (number, code, amount) => ({ number, code, amount });
const paid = (n) => Array.from({ length: n }, (_, i) => line(`TT/${1000 + i}`, 'PY01', '10000.00'));
let w;
let app;
let ada;
let ben;
const loan = {};
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, over: m.over, ...body }); };
const take = async (classCode, period = M) => ok(await ada.post('/api/payroll/months', { classCode, period }));
const owed = async (id) => ok(await ada.get(`/api/loans/${id}`)).owed;
const onAccount = async (memberId) => ledger.balance({ fundId: w.funds.a, accountId: await ledger.findMemberAccount({ fundId: w.funds.a, memberId, type: 'loan' }) });
const trustee = () => ledger.balance({ fundId: w.funds.a, accountId: w.acc.trusteeA });
const states = async (query = '') => Object.fromEntries((await ada.get(`/api/loans/repayments?month=${M}${query}`)).body.data.map((r) => [`${r.serviceNumber} ${r.type}`, [r.due, r.came, r.state]]));
test.afterEach(async () => {
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.deepEqual((await service.check([w.funds.a, w.funds.b])).differences, []);
});

test.before(async () => {
  await h.create();
  w = await h.world({ members: 14 });
  await p.make({ people: 20, awkward: false, classes: true });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
  await db.query("UPDATE members SET rank_id = 1, class_code = IF(id <= 10, '3', '4')");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  const type = {};
  for (const [code, name, months, payCodes] of [['WL', 'Welfare Loan', 24, 'PL501'], ['CAR', 'Car Loan', 3, 'PL502']]) {
    ok(await ben.post(`/api/loans/types/types/${ok(await ada.post('/api/loans/types', { code, name, fundId: w.funds.a, months, payCodes }), 201).id}/approve`));
    type[code] = ok(await ada.get('/api/loans/types')).types.find((t) => t.code === code).id;
  }
  // [member, type, amount, rate, months, owed, first month]
  const old = [[1, 'WL', '100000.00', '12', 24, '112000.00'], [2, 'WL', '100000.00', '12', 24, '112000.00'], [3, 'WL', '100000.00', '12', 24, '4000.00', '202501'], [4, 'WL', '100000.00', '12', 24, '112000.00'], [5, 'WL', '100000.00', '12', 24, '112000.00'], [5, 'CAR', '1000.00', '10', 3, '1100.00'], [6, 'WL', '100000.00', '12', 24, '112000.00']];
  await ledger.transaction(async (tx) => {
    const accounts = await ledger.openMemberAccounts(tx, w.people.approve, { fundId: w.funds.a, memberIds: [1, 2, 3, 4, 5, 6], type: 'loan' });
    const lines = [];
    for (const [memberId, code, amount, rate, months, left, firstPeriod] of old) {
      const { id } = await api.bringIn(tx, w.people.approve, { memberId, typeId: type[code], amount, rate, months, owed: left, effectiveOn: '2026-11-10', ...(firstPeriod ? { effectiveOn: '2024-12-10', firstPeriod } : {}) });
      loan[`${memberId}${code}`] = id;
      lines.push({ accountId: accounts.get(memberId), debit: left, credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: left });
    }
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: '2026-12-01', reference: 'OPEN', narration: 'Opening', sourceKey: 'test:open', enteredBy: w.people.enter.userId, lines });
  });
  for (const c of ['3', '4']) {
    await p.months('bt05', c, { year: 2026, month: 12, previous: 12 });
    await p.months('publish', { classCode: c, period: M, staff: 10, net: '100000.00' });
  }
  await p.months('history', '3', M, [
    line('TT/1000', 'PL501', '4666.67'), line('TT/1001', 'PL501', '4000.00'), line('TT/1002', 'PL501', '4666.67'), line('TT/1004', 'PL501', '4666.67'), line('TT/1004', 'PL502', '366.67'), line('TT/1005', 'PL501', '5000.00'), line('tt 1005', 'PL501', '-333.33'), ...paid(10), line('tt 1005', 'PY01', '1.00'),
  ]);
  await p.months('history', '4', M, [line('TT/1010', 'PY01', '10000.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  for (const code of ['PL501', 'PL502']) {
    const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
    ok(await ben.post(`/api/payroll/codes/${ok(await ada.post('/api/payroll/codes', { codeId, goesTo: 'loan', fundId: w.funds.a, from: '202601' })).id}/approve`));
  }
});
test.after(async () => { if (app) await app.stop(); await h.drop(); });

let id;

test('before the month is posted nobody is called missed; what is above what is owed is shown before it is approved', async () => {
  assert.deepEqual((await states())['TT/1003 Welfare Loan'], ['4666.67', '0.00', 'not-taken']);
  ({ id } = await take('3'));
  const m = await page(id);
  assert.deepEqual([m.posting.map((f) => [f.fund, f.members, f.amount]), m.over, m.aboveOwed[0].rows], [
    [['Alpha Fund', 5, '23033.35']], { [w.funds.a]: '666.67' }, [{ serviceNumber: 'TT/1002', name: 'MEMBER3 Test', amount: '4666.67', owed: '4000.00', over: '666.67' }],
  ]);
  ok(await act(ada, id, 'send'));
  no(await act(ben, id, 'approve', { over: {} }), 409, 'ABOVE_OWED');
  no(await act(ada, id, 'approve'), 403, 'SAME_PERSON');
  assert.equal(await trustee(), '0.00');
});

test('approved by two at once: posted once; what was deducted is posted whatever was due', async () => {
  const cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY });
  const both = await Promise.all([ben, cal].map((who) => act(who, id, 'approve')));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.body)));
  assert.deepEqual([await trustee(), await owed(loan['1WL']), await owed(loan['2WL']), await owed(loan['3WL']), await owed(loan['4WL']), await owed(loan['5WL']), await owed(loan['5CAR']), await owed(loan['6WL'])], ['23033.35', '107333.33', '108000.00', '0.00', '112000.00', '107333.33', '733.33', '107333.33']);
  assert.equal(await onAccount(3), '-666.67');
  assert.deepEqual(await states(), {
    'TT/1000 Welfare Loan': ['4666.67', '4666.67', 'matched'], 'TT/1001 Welfare Loan': ['4666.67', '4000.00', 'short'], 'TT/1002 Welfare Loan': ['4000.00', '4000.00', 'matched'], 'TT/1002 Above what is owed': ['0.00', '666.67', 'over'], 'TT/1003 Welfare Loan': ['4666.67', '0.00', 'missed'],
    'TT/1004 Welfare Loan': ['4666.67', '4666.67', 'matched'], 'TT/1004 Car Loan': ['366.67', '366.67', 'matched'], 'TT/1005 Welfare Loan': ['4666.67', '4666.67', 'matched'],
  });
  const l = ok(await ada.get(`/api/loans/${loan['5CAR']}`));
  assert.deepEqual(l.received.map((r) => [r.from, r.amount, r.whole, r.codes]), [['Payroll', '366.67', '5033.34', 'PL501 4666.67, PL502 366.67']]);
  assert.ok(l.received[0].document.number && l.postings.length === 1);
  // it is payroll's document, so it is reversed there
  const d = ok(await ada.get(`/api/documents/${l.received[0].document.id}`));
  no(await ada.post(`/api/documents/${d.id}/reverse`, { version: d.version, reason: 'x', date: '2026-12-28' }), 409, 'NOT_FROM_HERE');
});

test('the month reversed and taken in again: every loan as before, then as after', async () => {
  ok(await act(ada, id, 'reversal', { reason: 'Payroll changed it' }));
  ok(await act(ben, id, 'reversal/approve'));
  assert.deepEqual([await trustee(), await onAccount(3), await owed(loan['3WL']), await owed(loan['5CAR']), await owed(loan['1WL'])], ['0.00', '4000.00', '4000.00', '1100.00', '112000.00']);
  assert.deepEqual((await states())['TT/1000 Welfare Loan'], ['4666.67', '0.00', 'not-taken']);
  ({ id } = await take('3'));
  ok(await act(ada, id, 'send'));
  ok(await act(ben, id, 'approve'));
  assert.deepEqual([await trustee(), await onAccount(3), await owed(loan['1WL']), await owed(loan['5CAR'])], ['23033.35', '-666.67', '107333.33', '733.33']);
});

test('the month is not reversed under a refund of what it brought: it says which to reverse first', async () => {
  const refund = async (who, rid, what, body) => { const r = ok(await who.get(`/api/loans/refunds/${rid}`)); return who.post(`/api/loans/refunds/${rid}/${what}`, { version: r.version, seen: r.posts && r.posts.seen, open: r.openPeriod, ...body }); };
  const ask = async (chequeNumber) => ok(await ada.post('/api/loans/refunds', { memberId: 3, amount: '666.67', bankAccountId: w.acc.bankA, chequeNumber, chequeDate: '2026-12-28' }), 201).id;
  const says = (r) => { no(r, 409, 'REFUND_STANDS'); assert.match(r.body.error.message, /666\.67 of this money was refunded to MEMBER3 Test, TT\/1002.*on Loan Refund first/); };
  // the bank has nothing in it yet
  const fund = (sourceKey, debit, credit) => ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: '2026-12-01', reference: 'BANK', narration: 'Money in the bank', sourceKey, enteredBy: w.people.enter.userId, lines: [{ accountId: debit, debit: '1000.00', credit: '0.00' }, { accountId: credit, debit: '0.00', credit: '1000.00' }] }));
  await fund('test:bank', w.acc.bankA, w.acc.surplus);
  const one = await ask('100001');
  ok(await refund(ben, one, 'approve'));
  says(await act(ada, id, 'reversal', { reason: 'Payroll changed it' }));
  ok(await refund(ada, one, 'reversal', { reason: 'Given by mistake' }));
  ok(await refund(ben, one, 'reversal/approve'));
  // asked for while nothing stood in the way, and a refund approved before the second person came to it
  ok(await act(ada, id, 'reversal', { reason: 'Payroll changed it' }));
  const two = await ask('100002');
  ok(await refund(ben, two, 'approve'));
  says(await act(ben, id, 'reversal/approve'));
  assert.deepEqual([await trustee(), await onAccount(3), await owed(loan['1WL'])], ['23033.35', '0.00', '107333.33'], 'nothing of the month is reversed');
  ok(await refund(ada, two, 'reversal', { reason: 'Given by mistake' }));
  ok(await refund(ben, two, 'reversal/approve'));
  ok(await act(ben, id, 'reversal/reject', { reason: 'It was right' }));
  assert.equal(await onAccount(3), '-666.67');
});

test('lines that waited in a month posted before loans had joined go as a supplement', async () => {
  // class 4 as the older version left it: posted, and its loan line waiting
  await p.months('history', '4', M, [line('TT/1010', 'PL501', '1000.00'), line('TT/1010', 'PL502', '5.00')]);
  await p.months('publish', { classCode: '4', period: M, packageId: 77, staff: 1, net: '10000.00' });
  ok(await ada.post('/api/payroll/look', { period: M }));
  payrollLoans.ready = false;
  let four;
  try {
    ({ id: four } = await take('4'));
    assert.deepEqual((await page(four)).sums.loans, { lines: 2, amount: '1005.00' });
    ok(await act(ada, four, 'send'));
    ok(await act(ben, four, 'approve'));
  } finally { payrollLoans.ready = true; }
  assert.equal(await trustee(), '23033.35', 'nothing of it was posted');
  assert.equal(ok(await act(ada, four, 'match')).toPost, 2);
  const m = await page(four);
  assert.deepEqual([m.can.sendSupplement, m.posting[0].amount, m.over], [true, '1005.00', { [w.funds.a]: '1005.00' }]);
  ok(await act(ada, four, 'supplement'));
  no(await act(ada, four, 'supplement/approve'), 403, 'SAME_PERSON');
  no(await act(ben, four, 'supplement/approve', { over: {} }), 409, 'ABOVE_OWED');
  ok(await act(ben, four, 'supplement/approve'));
  // TT/1010 has no loan in the register: the money is not lost, it stands in credit on their loan account
  assert.deepEqual([await trustee(), await onAccount(11)], ['24038.35', '-1005.00']);
});


test('two records that are one person: the older takes the loans, and what stood in credit is taken up', async () => {
  // TT/1002 has 666.67 in credit and TT/1003 owes 112,000.00: together 111,333.33
  const refresh = (await db.query("INSERT INTO member_refreshes (status, finished_at) VALUES ('done', NOW())")).insertId;
  await db.query("UPDATE members SET in_payroll = 0, gone_on = '2026-12-20' WHERE id = 3");
  const { insertId } = await db.query("INSERT INTO member_settlements (member_id, open_member_id, kind, suggested_id, refresh_id) VALUES (3, 3, 'gone', 4, ?)", [refresh]);
  const version = async () => (await db.query('SELECT version FROM member_settlements WHERE id = ?', [insertId]))[0].version;
  ok(await ada.post(`/api/members/settle/${insertId}`, { answer: 'same', otherId: 4, reason: 'Same person', version: await version() }));
  ok(await ben.post(`/api/members/settle/${insertId}/approve`, { version: await version() }));
  assert.deepEqual([await onAccount(3), await owed(loan['3WL']), await owed(loan['4WL'])], ['111333.33', '0.00', '111333.33']);
  assert.deepEqual((await db.query('SELECT COUNT(*) AS n FROM loans WHERE member_id = 4'))[0].n, 0);
  assert.equal((await api.owes(3))[0].owed, '111333.33');
});
