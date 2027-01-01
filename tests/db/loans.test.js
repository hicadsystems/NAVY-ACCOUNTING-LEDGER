'use strict';

/*
 * Loans over the real routes, with the figures worked by hand. What comes through payroll's own month is in loans-payroll.test.js.
 *
 * Alpha Fund starts with 10,000,000.00 in its bank account; its loans are on 1310 and its interest goes to 4010-0001.
 *
 *   WLF   24 months, 12% from 01/01/2026, 15% from 20/12/2026
 *     100,000.00 at 12%    interest 12,000.00   owes 112,000.00   23 months of 4,666.67 = 107,333.41, and the last 4,666.59
 *     100,000.00 at 15%    interest 15,000.00   owes 115,000.00
 *   CAR   3 months, 10% from 01/01/2026
 *         100.00           interest     10.00   owes     110.00   36.67 + 36.67 + 36.66
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('loans');
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const service = require('../../src/modules/loans/loans.service');
const api = require('../../src/modules/loans/loans.api');

let today = '2026-12-10';
clock.today = () => today;

const { db } = h;
let w;
let app;
let ada; // enters
let ben; // approves
let cal; // approves too
const type = {};
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const one = async (id, who = ada) => ok(await who.get(`/api/loans/${id}`));
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const books = async () => [await bal(w.acc.bankA), await bal(w.acc.income), await bal(w.acc.trusteeA)];
const onAccount = async (memberId, fundId = w.funds.a) => { const id = await ledger.findMemberAccount({ fundId, memberId, type: 'loan' }); return id ? bal(id, fundId) : null; };

const ask = (over = {}) => ({ memberId: 1, typeId: type.wlf, amount: '100000.00', months: 24, effectiveOn: '2026-12-10', batch: '', remarks: '', ...over });
const apply = async (over, who = ada) => ok(await who.post('/api/loans', ask(over)), 201).id;
const approveLoan = async (id, body = {}, who = ben) => { const l = await one(id, who); return who.post(`/api/loans/${id}/approve`, { version: l.version, seen: l.seen, ...body }); };
let cheque = 100000;
const payFor = (loanIds, over = {}) => { cheque += 1; return { loanIds, batch: loanIds.length > 1 ? `B-${cheque}` : '', bankAccountId: w.acc.bankA, chequeNumber: String(cheque), chequeDate: today, ...over }; };
const prepare = async (loanIds, over, who = ada) => ok(await who.post('/api/loans/payments', payFor(loanIds, over)), 201).id;
const steps = (path) => ({
  get: async (id, who = ada) => ok(await who.get(`/api/loans/${path}/${id}`)),
  async approve(id, who = ben, body = {}) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/approve`, { version: p.version, seen: p.posts && p.posts.seen, ...body }); },
  async askBack(id, who = ada) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/reversal`, { version: p.version, reason: 'Entered wrongly' }); },
  async undo(id, who = ben) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/reversal/approve`, { version: p.version, open: p.openPeriod }); },
  async back(id) { ok(await this.askBack(id)); return ok(await this.undo(id)); },
});
const payments = steps('payments');
const receipts = steps('receipts');
const lent = async (over) => { const id = await apply(over); ok(await approveLoan(id)); const p = await prepare([id]); ok(await payments.approve(p)); return { id, payment: p }; };
const repay = async (loanId, amount, over = {}, who = ada) => who.post('/api/loans/receipts', { loanId, amount, receivedOn: today, bankAccountId: w.acc.bankA, reference: `T-${cheque += 1}`, note: '', ...over });
const repaid = async (loanId, amount, over) => { const { id } = ok(await repay(loanId, amount, over), 201); ok(await receipts.approve(id)); return id; };

/** What payroll posts for a class and month, by the function it calls. */
let run = 0;
async function deducted(period, items, fundId = w.funds.a) {
  run += 1;
  const sourceKey = `test-payroll:${run}`;
  await ledger.transaction(async (tx) => {
    await payrollLoans.hold(tx, fundId, items.map((i) => i.memberId));
    const { lines, total } = await payrollLoans.credits(tx, w.people.approve, { fundId, period, classCode: '3', sourceKey, items: items.map((i) => ({ codes: [], ...i })) });
    await documents.createPosted(tx, w.people.approve, {
      fundId, kind: 'journal', date: await documents.dayInOpenMonth(fundId, tx.connection), reference: sourceKey, narration: 'Payroll deductions', sourceKey, enteredBy: w.people.enter.userId,
      lines: [{ accountId: fundId === w.funds.a ? w.acc.trusteeA : w.acc.trusteeB, debit: total, credit: '0.00' }, ...lines],
    });
  });
  return sourceKey;
}
async function openMonth(period, fundId = w.funds.a) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [fundId]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open') ON DUPLICATE KEY UPDATE status = 'open', open_fund_id = VALUES(open_fund_id)", [fundId, fundId, period]);
  today = `${period.slice(0, 4)}-${period.slice(4)}-28`;
}
/** Everything the books and the register must agree on, whatever has just happened. */
async function sound() {
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.deepEqual((await service.check([w.funds.a, w.funds.b])).differences, []);
}
test.afterEach(async () => { if (w && app) await sound(); });

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Lieutenant', 'LT', 2), (21, 'Contract', 'CT', 21), (22, 'Retired', 'RT', 22)");
  await db.query("UPDATE members SET rank_id = IF(id = 2, 2, 1), class_code = '3'");
  await db.query("UPDATE members SET status = 'left', date_left = '2026-06-30' WHERE id = 3");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY, memberId: 9 });
  await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
    fundId: w.funds.a, kind: 'journal', date: '2026-12-01', reference: 'START', narration: 'To begin with', sourceKey: 'test:start', enteredBy: w.people.enter.userId,
    lines: [{ accountId: w.acc.bankA, debit: '10000000.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '10000000.00' }],
  }));
});
test.after(async () => { if (app) await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

test('a loan type, its rate and its limits: entered by one person, approved by another, refused when wrong', async () => {
  const body = { code: 'wl', name: 'Welfare Loan', fundId: w.funds.a, months: 24, payCodes: 'pl501, PL502' };
  const fields = async (r) => { assert.equal(r.status, 422, JSON.stringify(r.body)); return Object.keys(r.body.error.fields).sort(); };
  assert.deepEqual(await fields(await ada.post('/api/loans/types', {})), ['code', 'fundId', 'months', 'name']);
  const { id } = ok(await ada.post('/api/loans/types', body), 201);
  no(await ada.post(`/api/loans/types/types/${id}/approve`), 403, 'SAME_PERSON');
  const both = await Promise.all([ben, cal].map((p) => p.post(`/api/loans/types/types/${id}/approve`)));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  type.wlf = ok(await ada.get('/api/loans/types')).types[0].id;
  ok(await ben.post(`/api/loans/types/types/${ok(await ada.post('/api/loans/types', { code: 'CAR', name: 'Car Loan', fundId: w.funds.a, months: 3, payCodes: 'PL510' }), 201).id}/approve`));
  type.car = ok(await ada.get('/api/loans/types')).types.find((t) => t.code === 'CAR').id;
  assert.deepEqual(await fields(await ada.put(`/api/loans/types/${type.car}`, { name: 'Car Loan', fundId: w.funds.a, months: 3, payCodes: 'PL501' })), ['payCodes']); // Welfare has it
  // no rate yet, so nothing can be asked for
  no(await ada.post('/api/loans', ask()), 422, 'VALIDATION_ERROR');
  for (const [typeId, rate, from] of [[type.wlf, '12', '2026-01-01'], [type.wlf, '15', '2026-12-20'], [type.car, '10', '2026-01-01']]) {
    const r = ok(await ada.post('/api/loans/types/rates', { typeId, rate, from }), 201);
    if (rate === '15') no(await ada.post('/api/loans/types/rates', { typeId, rate: '9', from: '2026-12-21' }), 409, 'ALREADY_WAITING');
    no(await ada.post(`/api/loans/types/rates/${r.id}/approve`), 403, 'SAME_PERSON');
    if (rate !== '15') ok(await ben.post(`/api/loans/types/rates/${r.id}/approve`));
  }
  const amounts = { 1: '150000.00', 2: '500000.00', 21: '0.00', 22: '0.00' };
  assert.deepEqual((await fields(await ada.post('/api/loans/types/limits', { typeId: type.wlf, amounts: { 1: '5' } }))).length, 3, 'every rank is asked for, Contract and Retired among them');
  for (const typeId of [type.wlf, type.car]) {
    const l = ok(await ada.post('/api/loans/types/limits', { typeId, amounts }), 201);
    no(await ada.post(`/api/loans/types/limits/${l.id}/approve`), 403, 'SAME_PERSON');
    ok(await ben.post(`/api/loans/types/limits/${l.id}/approve`));
  }
  const all = ok(await ada.get('/api/loans/types'));
  assert.deepEqual([all.types.find((t) => t.id === type.wlf).rate, all.ranks.length, all.limits[type.wlf][1], all.types[0].payCodes], ['12', 4, '150000.00', all.types[0].id === type.wlf ? 'PL501, PL502' : 'PL510']);
});

test('paid out: 100,000 at 12% owes 112,000 and is paid 100,000; the interest goes to the interest account', async () => {
  assert.deepEqual(Object.keys((await ada.post('/api/loans', {})).body.error.fields).sort(), ['amount', 'effectiveOn', 'memberId', 'months', 'typeId']);
  const c = ok(await ada.post('/api/loans/check', ask()));
  assert.deepEqual([c.rate, c.interest, c.total, c.monthly, c.last, c.passes], ['12', '12000.00', '112000.00', '4666.67', '4666.59', true]);
  const id = await apply();
  assert.deepEqual(await books(), ['10000000.00', '0.00', '0.00'], 'an application posts nothing');
  no(await approveLoan(id, {}, ada), 403, 'SAME_PERSON');
  no(await approveLoan(id, { seen: 'x' }), 409, 'WHAT_IS_SHOWN_CHANGED');
  no(await ada.post('/api/loans/payments', payFor([id])), 409, 'STATUS_CHANGED');
  ok(await approveLoan(id));
  no(await approveLoan(id), 409, 'STATUS_CHANGED');
  assert.equal(await onAccount(1), null);
  const wrong = await ada.post('/api/loans/payments', { loanIds: [] });
  assert.deepEqual(Object.keys(wrong.body.error.fields).sort(), ['bankAccountId', 'chequeDate', 'chequeNumber', 'loanIds']);
  const p = await prepare([id]);
  no(await payments.approve(p, ada), 403, 'SAME_PERSON');
  const shown = await payments.get(p, ben);
  assert.deepEqual(shown.posts.lines.map((l) => [l.code, l.debit, l.credit]), [['', '112000.00', '0.00'], ['1010-0001', '0.00', '100000.00'], ['4010-0001', '0.00', '12000.00']]);
  // approved by two people at once: posted once
  const both = await Promise.all([ben, cal].map((who) => payments.approve(p, who)));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.body)));
  assert.deepEqual([await books(), await onAccount(1)], [['9900000.00', '-12000.00', '0.00'], '112000.00']);
  const l = await one(id);
  assert.deepEqual([l.status, l.owed, l.firstMonth, l.schedule.length, l.schedule[23].deducted, l.schedule[23].after, l.last], ['paid', '112000.00', 'January 2027', 24, '4666.59', '0.00', '4666.59']);
  assert.equal(l.schedule.reduce((t, r) => t + BigInt(r.principal.replace('.', '')), 0n), 10000000n);
  assert.deepEqual(l.postings.length, 1);
  type.first = id;
});

test('24 instalments end at exactly nothing; a remainder of kobo goes to the last', async () => {
  const kobo = await lent({ memberId: 4, typeId: type.car, amount: '100.00', months: 3 });
  const got = [];
  let period = '202701';
  for (let n = 1; n <= 24; n += 1) {
    await openMonth(period);
    const l = await one(type.first);
    const due = l.byMonth.find((m) => m.period === period).due;
    got.push(due);
    const items = [{ memberId: 1, amount: due }];
    if (n <= 3) items.push({ memberId: 4, amount: ['36.67', '36.67', '36.66'][n - 1] });
    if (n <= 3) assert.equal((await one(kobo.id)).byMonth.find((m) => m.period === period).due, ['36.67', '36.67', '36.66'][n - 1]);
    await deducted(period, items);
    period = require('../../src/shared/period').next(period); // eslint-disable-line global-require
  }
  assert.deepEqual(got, [...Array(23).fill('4666.67'), '4666.59']);
  const [l, k] = [await one(type.first), await one(kobo.id)];
  assert.deepEqual([l.status, l.owed, l.byMonth.length, new Set(l.byMonth.map((m) => m.state)).size, k.status, k.owed], ['repaid', '0.00', 24, 1, 'repaid', '0.00']);
  assert.deepEqual([await onAccount(1), await onAccount(4)], ['0.00', '0.00']);
  // each loan went out once and came back whole: 100,000.00 and 100.00 lent, 112,110.00 received, 12,010.00 interest
  assert.deepEqual(await books(), ['9899900.00', '-12010.00', '112110.00']);
  await openMonth('202612');
  await openMonth('202901');
});

test('short, over and missed: what came is posted, and no month is added to another', async () => {
  const { id } = await lent({ memberId: 5 }); // January 2029, so from February
  assert.equal((await one(id)).total, '112000.00', 'the rate of its effective date');
  await openMonth('202902'); await deducted('202902', [{ memberId: 5, amount: '4000.00' }]); // 666.67 short
  await openMonth('202903'); await deducted('202903', [{ memberId: 5, amount: '5000.00' }]); // 333.33 over
  await openMonth('202904'); // nothing came
  await openMonth('202905'); await deducted('202905', [{ memberId: 5, amount: '4666.67' }]);
  const l = await one(id);
  assert.deepEqual(l.byMonth.map((m) => [m.period, m.due, m.came]), [['202902', '4666.67', '4000.00'], ['202903', '4666.67', '5000.00'], ['202904', '4666.67', '0.00'], ['202905', '4666.67', '4666.67']]);
  assert.deepEqual([l.owed, await onAccount(5)], ['98333.33', '98333.33']);
  const month = (await ada.get('/api/loans/repayments?month=202902')).body;
  assert.deepEqual(month.data.map((r) => [r.serviceNumber, r.due, r.came, r.state, r.from]), [['TT/1004', '4666.67', '4000.00', 'short', 'Payroll']]);
  type.five = id;
});

test('one who fails a test is approved only with a written reason; a loan still owed warns and stops nothing', async () => {
  no(await ada.post('/api/loans', ask({ memberId: 6, amount: '150000.01' })), 409, 'DID_NOT_PASS');
  const id = await apply({ memberId: 6, amount: '150000.01', notPassed: true });
  no(await approveLoan(id), 422, 'VALIDATION_ERROR');
  ok(await approveLoan(id, { reason: 'Hospital bill' }));
  assert.deepEqual([(await one(id)).reason, (await one(id)).tests.find((t) => t.key === 'limit').ok], ['Hospital bill', false]);
  ok(await ben.post(`/api/loans/${id}/reject`, { version: (await one(id)).version, reason: 'Not wanted any more' }));
  const left = ok(await ada.post('/api/loans/check', ask({ memberId: 3 })));
  assert.deepEqual([left.passes, left.tests.find((t) => t.key === 'service').ok], [false, false]);
  const owing = ok(await ada.post('/api/loans/check', ask({ memberId: 5 })));
  assert.deepEqual([owing.passes, owing.tests.find((t) => t.key === 'owing').ok], [true, 'note']);
  const monthsWrong = ok(await ada.post('/api/loans/check', ask({ memberId: 6, months: 12 })));
  assert.deepEqual(monthsWrong.tests.filter((t) => t.ok === false).map((t) => t.key), ['months']);
});

test('a rate reviewed between application and approval: the rate in force on the effective date, for the loan’s life', async () => {
  const early = await apply({ memberId: 7, effectiveOn: '2026-12-19' });
  const late = await apply({ memberId: 8, effectiveOn: '2026-12-20' });
  assert.deepEqual([(await one(early)).rate, (await one(late)).rate], ['12', '12']);
  const before = await one(late, ben);
  const waiting = ok(await ada.get('/api/loans/types')).rates.find((r) => r.status === 'waiting');
  ok(await ben.post(`/api/loans/types/rates/${waiting.id}/approve`)); // 15% from 20/12/2026
  no(await ben.post(`/api/loans/${late}/approve`, { version: before.version, seen: before.seen }), 409, 'WHAT_IS_SHOWN_CHANGED');
  ok(await approveLoan(early)); ok(await approveLoan(late));
  assert.deepEqual([(await one(early)).total, (await one(late)).total], ['112000.00', '115000.00']);
  const p = await prepare([early, late], { batch: 'RATE' });
  ok(await payments.approve(p));
  assert.deepEqual([await onAccount(7), await onAccount(8), (await one(type.five)).rate], ['112000.00', '115000.00', '12']);
  Object.assign(type, { early, late, batch: p });
});

test('a batch the bank does not hold is not posted; nothing is posted in a closed month or with no account set', async () => {
  const id = await apply({ memberId: 10 });
  ok(await approveLoan(id));
  const p = await prepare([id]);
  const move = (debit, credit, key) => ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: today, reference: key, narration: 'Bank', sourceKey: key, enteredBy: w.people.enter.userId, lines: [{ accountId: debit, debit: '9550000.00', credit: '0.00' }, { accountId: credit, debit: '0.00', credit: '9550000.00' }] }));
  await move(w.acc.charges, w.acc.bankA, 'test:empty');
  assert.deepEqual([(await payments.get(p)).posts.held, (await payments.get(p)).posts.short], ['49900.00', '50100.00']);
  no(await payments.approve(p), 409, 'NOT_ENOUGH_IN_BANK');
  assert.equal((await one(id)).status, 'paying');
  await move(w.acc.bankA, w.acc.charges, 'test:full');
  // the fund's open month ended before the cheque: nothing goes into a closed one
  const seen = (await payments.get(p, ben)).posts.seen;
  await openMonth('202904');
  no(await payments.approve(p, ben, { seen }), 409, 'PERIOD_NOT_OPEN');
  await openMonth('202905');
  await db.query('UPDATE funds SET loan_main_id = NULL WHERE id = ?', [w.funds.a]);
  no(await payments.approve(p), 409, 'NO_CONTROL_ACCOUNT');
  await db.query('UPDATE funds SET loan_main_id = ? WHERE id = ?', [w.mains.loanA, w.funds.a]);
  ok(await ben.post(`/api/loans/payments/${p}/reject`, { version: (await payments.get(p)).version, reason: 'Wrong cheque' }));
  assert.equal((await one(id)).status, 'approved', 'free to be paid again');
  ok(await ben.post(`/api/loans/${id}/reject`, { version: (await one(id)).version, reason: 'Not wanted' }));
});

test('a repayment at the counter, no more than is owed, reversed whole; a pay-out is reversed only while nothing is repaid', async () => {
  const [bank] = await books();
  no(await repay(type.early, '112000.01'), 422, 'VALIDATION_ERROR');
  const { id } = ok(await repay(type.early, '10000.00', { reference: 'TELLER 1' }), 201);
  no(await repay(type.early, '5.00', { reference: 'TELLER 1' }), 422, 'VALIDATION_ERROR');
  no(await receipts.approve(id, ada), 403, 'SAME_PERSON');
  assert.equal(await onAccount(7), '112000.00');
  const twice = await Promise.all([ben, cal].map((who) => receipts.approve(id, who)));
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual([await onAccount(7), (await books())[0], (await one(type.early)).owed], ['102000.00', money(bank, '10000.00'), '102000.00']);
  no(await payments.askBack(type.batch), 409, 'ALREADY_REPAID');
  await receipts.back(id);
  assert.deepEqual([await onAccount(7), (await books())[0]], ['112000.00', bank]);
  // now the payment can go back, whole, and both its loans with it
  ok(await payments.askBack(type.batch));
  no(await payments.undo(type.batch, ada), 403, 'SAME_PERSON');
  const undone = await Promise.all([ben, cal].map((who) => payments.undo(type.batch, who)));
  assert.deepEqual(undone.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual([await onAccount(7), await onAccount(8), (await one(type.early)).status, (await one(type.late)).status], ['0.00', '0.00', 'reversed', 'reversed']);
  assert.equal((await books())[0], money(bank, '200000.00'));
  no(await payments.askBack(type.batch), 409, 'STATUS_CHANGED');
});
const money = (a, b) => { const m = require('../../src/shared/money'); return m.toDecimal(m.add(m.parse(a), m.parse(b))); }; // eslint-disable-line global-require

test('two loans of one member: the oldest first, or the type the pay code names; what is above stands in credit', async () => {
  const wl = await lent({ memberId: 11 }); // 12% no more: 10/12/2026 is before the review
  const car = await lent({ memberId: 11, typeId: type.car, amount: '3000.00', months: 3 }); // owes 3,300.00, 1,100.00 a month
  assert.equal(await onAccount(11), '115300.00');
  await openMonth('202906');
  // 5,000.00 with no name: the older takes its instalment, the other what is left
  await deducted('202906', [{ memberId: 11, amount: '5000.00' }]);
  assert.deepEqual([(await one(wl.id)).owed, (await one(car.id)).owed], ['107333.33', '2966.67']);
  await openMonth('202907');
  // PL510 is the car loan's: it takes its own though it is the younger, and what is above its instalment too
  await deducted('202907', [{ memberId: 11, amount: '1200.00', codes: [{ code: 'PL510', amount: '1200.00' }] }]);
  assert.deepEqual([(await one(wl.id)).owed, (await one(car.id)).owed], ['107333.33', '1766.67']);
  await openMonth('202908');
  // 500.00 above everything owed: posted, and in credit
  await deducted('202908', [{ memberId: 11, amount: '109600.00' }]);
  assert.deepEqual([(await one(wl.id)).status, (await one(car.id)).status, await onAccount(11)], ['repaid', 'repaid', '-500.00']);
  assert.deepEqual(ok(await ada.get('/api/loans/overview')).credit, { members: 1, amount: '500.00' });
  assert.deepEqual((await ada.get('/api/loans/repayments?month=202908&tab=over')).body.data.filter((r) => !r.id).map((r) => [r.serviceNumber, r.type, r.came]), [['TT/1010', 'Above what is owed', '500.00']]);
  // a loan paid out later takes it up
  const next = await lent({ memberId: 11, typeId: type.car, amount: '3000.00', months: 3 });
  assert.deepEqual([(await one(next.id)).owed, await onAccount(11)], ['2800.00', '2800.00']);
});

test('stopped and started again: nothing is due between, the balance stays owed, and the months go on', async () => {
  const { id } = await lent({ memberId: 12 }); // August 2029: from September
  const stop = async (kind, from, who = ada) => who.post(`/api/loans/${id}/stops`, { version: (await one(id)).version, kind, from, why: 'Asked in writing' });
  const say = async (what, who = ben, body = {}) => who.post(`/api/loans/${id}/stops/${what}`, { version: (await one(id)).version, ...body });
  await openMonth('202909'); await deducted('202909', [{ memberId: 12, amount: '4666.67' }]);
  no(await stop('reactivate', '202910'), 422, 'VALIDATION_ERROR');
  ok(await stop('stop', '202910'), 201);
  no(await stop('stop', '202910'), 409, 'ALREADY_WAITING');
  no(await say('approve', ada), 403, 'SAME_PERSON');
  ok(await say('approve'));
  await openMonth('202910'); await openMonth('202911');
  assert.deepEqual([(await one(id)).standing.key, (await one(id)).owed, await onAccount(12)], ['stopped', '107333.33', '107333.33']);
  assert.ok(!(await ada.get('/api/loans/repayments?month=202911')).body.data.some((r) => r.id === id));
  ok(await stop('reactivate', '202912'), 201); ok(await say('approve'));
  await openMonth('202912');
  let l = await one(id);
  assert.deepEqual(l.byMonth.map((m) => [m.period, m.due, m.state]), [['202909', '4666.67', 'matched'], ['202910', '0.00', 'stopped'], ['202911', '0.00', 'stopped'], ['202912', '4666.67', l.byMonth[3].state]]);
  ok(await stop('retired', '203001'), 201); ok(await say('reject', ben, { reason: 'Still serving' }));
  ok(await stop('retired', '203001'), 201); ok(await say('approve'));
  l = await one(id);
  assert.deepEqual([l.standing.key, l.status, l.owed], ['retired', 'paid', '107333.33'], 'nothing is repaid by it');
  type.retired = id;
});

test('a month taken back leaves nothing behind, and is taken in again; a supplement for months before', async () => {
  const { id } = await lent({ memberId: 13 }); // December 2029: from January 2030
  await openMonth('203001');
  const key = await deducted('203001', [{ memberId: 13, amount: '4666.67' }]);
  assert.equal((await one(id)).owed, '107333.33');
  await ledger.transaction(async (tx) => {
    const [d] = await tx.query('SELECT d.id FROM ledger_source_keys k JOIN documents d ON d.entry_id = k.entry_id WHERE k.source_key = ?', [key]);
    await documents.createReversal(tx, w.people.approve, { fundId: w.funds.a, documentId: d.id, date: today, reason: 'Wrong file', enteredBy: w.people.enter.userId });
    await payrollLoans.reversed(tx, key);
  });
  assert.deepEqual([(await one(id)).owed, await onAccount(13), (await one(id)).byMonth[0].came], ['112000.00', '112000.00', '0.00']);
  await openMonth('203003');
  await deducted('203003', [{ memberId: 13, amount: '4666.67' }]);
  await deducted('203001', [{ memberId: 13, amount: '4666.67' }]); // money of January that waited: it counts for January
  assert.deepEqual((await one(id)).byMonth.map((m) => [m.period, m.came]), [['203001', '4666.67'], ['203002', '0.00'], ['203003', '4666.67']]);
  assert.equal(await onAccount(13), '102666.66');
});

test('a claim: what is owed in every fund, and a loan settled in the claim’s fund and in another', async () => {
  const [mine] = await api.owes(13);
  assert.deepEqual([mine.fundId, mine.owed, mine.loans.length], [w.funds.a, '102666.66', 1]);
  const loanId = mine.loans[0].id;
  const by = { enteredBy: w.people.enter.userId, reference: 'CL-1' };
  // the claim's own fund: a line for its document
  const same = await ledger.transaction(async (tx) => {
    const r = await api.settle(tx, w.people.approve, { loanId, amount: '2666.66', claimFundId: w.funds.a, sourceKey: 'claim-loan:1:1', ...by });
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: today, reference: 'CL-1', narration: 'A claim', sourceKey: 'claim:1', enteredBy: by.enteredBy, lines: [{ accountId: w.acc.charges, debit: '2666.66', credit: '0.00' }, ...r.lines] });
    return r;
  });
  assert.deepEqual([same.document, same.lines.map((l) => l.credit), await onAccount(13)], [null, ['2666.66'], '100000.00']);
  // a claim of Beta: Alpha is posted by itself, bank against the member's loan
  const [bank] = await books();
  await openMonth('203003', w.funds.b);
  const other = await ledger.transaction(async (tx) => {
    const r = await api.settle(tx, w.people.approve, { loanId, amount: '100000.00', claimFundId: w.funds.b, sourceKey: 'claim-loan:2:1', ...by });
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.b, kind: 'journal', date: today, reference: 'CL-2', narration: 'A claim', sourceKey: 'claim:2', enteredBy: by.enteredBy, lines: [{ accountId: w.acc.charges, debit: '100000.00', credit: '0.00' }, ...r.lines] });
    return r;
  });
  assert.deepEqual([await onAccount(13), (await books())[0], await bal(w.acc.bankB, w.funds.b), (await one(loanId)).status], ['0.00', money(bank, '100000.00'), '-100000.00', 'repaid']);
  assert.ok(other.document.number);
  assert.deepEqual(await api.owes(13), []);
  await assert.rejects(ledger.transaction((tx) => api.settle(tx, w.people.approve, { loanId, amount: '1.00', claimFundId: w.funds.a, sourceKey: 'claim-loan:3:1', ...by })), { code: 'MORE_THAN_OWED' });
  // it is not reversed from Documents, and the claim takes it back whole
  const d = ok(await ada.get(`/api/documents/${other.document.id}`));
  assert.equal(d.canReverse, false);
  no(await ada.post(`/api/documents/${d.id}/reverse`, { version: d.version, reason: 'x', date: today }), 409, 'NOT_FROM_HERE');
  assert.deepEqual(ok(await ada.get(`/api/loans/documents/${d.id}`)).what, 'claim');
  await ledger.transaction((tx) => api.unsettle(tx, w.people.approve, { sourceKey: 'claim-loan:2:1', reason: 'Wrong claim', enteredBy: by.enteredBy }));
  assert.deepEqual([await onAccount(13), (await one(loanId)).status, (await books())[0]], ['100000.00', 'paid', bank]);
});

test('brought in with the old books: no posting; the check names a member whose opening balance is not what they owe', async () => {
  const before = (await db.query('SELECT COUNT(*) AS n FROM documents'))[0].n;
  const accounts = await ledger.transaction((tx) => ledger.openMemberAccounts(tx, w.people.approve, { fundId: w.funds.a, memberIds: [14], type: 'loan' }));
  const { id } = await ledger.transaction((tx) => api.bringIn(tx, w.people.approve, { memberId: 14, typeId: type.wlf, amount: '100000.00', rate: '12', months: 24, owed: '51333.29', effectiveOn: '2028-12-15', batch: 'OLD', remarks: '' }));
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM documents'))[0].n, before);
  const bad = await service.check([w.funds.a]);
  assert.equal(bad.differences.length, 1);
  assert.match(bad.differences[0].says, /TT\/1013 MEMBER14 Test: the ledger has 0\.00 on the loan account and the register 51333\.29, a difference of -51333\.29/);
  assert.equal(ok(await ada.get('/api/loans/overview')).check.count, 1);
  await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: today, reference: 'OPEN', narration: 'Opening', sourceKey: 'test:opening', enteredBy: w.people.enter.userId, lines: [{ accountId: accounts.get(14), debit: '51333.29', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '51333.29' }] }));
  const l = await one(id);
  assert.deepEqual([l.owed, l.brought, l.broughtOwed, l.byMonth[0].period], ['51333.29', undefined, '51333.29', '203003']);
  await repaid(id, '1333.29');
  assert.equal((await one(id)).owed, '50000.00');
});

const sheetOf = async (name, columns, rows) => { const wb = new ExcelJS.Workbook(); const s = wb.addWorksheet(name); s.addRow(columns); rows.forEach((r) => s.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); };

test('uploads: every mistake named with its row, nobody added, all saved or none', async () => {
  const head = ['Service Number', 'Rank', 'Surname', 'Other Names', 'Loan Type', 'Amount', 'Months', 'Status', 'Months Paid', 'Batch', 'Effective Date'];
  const row = (n, over = {}) => { const v = { number: n, type: 'CAR', amount: '3000.00', months: '3', paid: '', batch: 'UP-1', date: '10/12/2026', ...over }; return [v.number, '', 'X', 'Y', v.type, v.amount, v.months, '', v.paid, v.batch, v.date]; };
  const people = (await db.query('SELECT COUNT(*) AS n FROM members'))[0].n;
  const bad = ok(await ada.file('/api/loans/upload/check', await sheetOf('Loans', head, [row('TT/1020'), row('NO/1'), row('TT/1021', { type: 'ZZ' }), row('TT/1022', { amount: '-5' }), row('TT/1023', { date: '31/02/2026' }), row('TT/1020'), row('TT/1024', { paid: '4' })]), 'a.xlsx'));
  assert.deepEqual([bad.ok, bad.count, bad.errorCount, bad.rows.map((r) => r.row)], [false, 7, 6, [3, 4, 5, 6, 7, 8]]);
  const file = await sheetOf('Loans', head, [row('TT/1020'), row('TT/1021', { amount: '150001.00' })]);
  const seen = ok(await ada.file('/api/loans/upload/check', file, 'a.xlsx'));
  assert.deepEqual([seen.ok, seen.notPassed, seen.rows[0].fails], [true, 1, ['Amount is within the limit for the rank']]);
  no(await ada.file('/api/loans/upload', file, 'a.xlsx'), 409, 'DID_NOT_PASS');
  const good = ok(await ada.file('/api/loans/upload', await sheetOf('Loans', head, [row('TT/1020'), row('tt 1021')]), 'a.xlsx'), 201);
  assert.deepEqual([good.saved, (await db.query('SELECT COUNT(*) AS n FROM members'))[0].n], [2, people]);
  assert.equal(ok(await ada.file('/api/loans/upload/check', await sheetOf('Loans', head, [row('TT/1020')]), 'a.xlsx')).ok, false, 'already in the batch');
  // repayments: one paper, many people
  const paper = await sheetOf('R', ['Service Number', 'Amount'], [['TT/1013', '1000.00'], ['TT/1012', '500.50']]);
  const form = (buffer) => { const f = new FormData(); f.append('file', new Blob([buffer]), 'r.xlsx'); for (const [k, v] of Object.entries({ receivedOn: today, bankAccountId: String(w.acc.bankA), reference: 'BANK LIST', note: '' })) f.append(k, v); return f; };
  assert.equal(ok(await ada.file('/api/loans/receipts/upload/check', await sheetOf('R', ['Service Number', 'Amount'], [['TT/1013', '50000.01'], ['TT/1000', '1.00']]), 'r.xlsx')).errorCount, 2);
  const { id } = ok(await ada.post('/api/loans/receipts/upload', form(paper)), 201);
  ok(await receipts.approve(id));
  assert.deepEqual([await onAccount(14), await onAccount(13)], ['49000.00', '99499.50']);
  await receipts.back(id);
  assert.deepEqual([await onAccount(14), await onAccount(13)], ['50000.00', '100000.00']);
  for (const url of ['/api/loans/upload/template', '/api/loans/receipts/upload/template']) assert.equal((await ada.get(url)).status, 200);
});

test('the reports and every paper', async () => {
  for (const report of ['receivables', 'summary', 'behind', 'position', 'register', 'batch']) {
    const r = await ada.get(`/api/loans/reports?report=${report}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.data.length, report);
    for (const k of Object.keys(r.body.data[0]).filter((x) => r.body.meta.columns.some((c) => c.key === x))) assert.notEqual(r.body.data[0][k], undefined, `${report} ${k}`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await ada.get(`/api/loans/reports/excel?report=${report}`)).body);
  }
  const position = (await ada.get('/api/loans/reports?report=position')).body;
  const main = await ledger.transaction(async (tx) => tx.query('SELECT COALESCE(SUM(l.debit - l.credit), 0) AS t FROM document_lines l JOIN documents d ON d.id = l.document_id JOIN accounts a ON a.id = l.account_id WHERE a.main_id = ? AND d.fund_id = ?', [w.mains.loanA, w.funds.a])).catch(() => null);
  if (main) assert.equal(position.meta.totals.balance, String(main[0].t));
  const receivable = (await ada.get('/api/loans/reports?report=receivables&only=yes')).body;
  assert.equal(receivable.meta.totals.owed, ok(await ada.get('/api/loans/overview')).owed);
  const text = async (url) => { const r = await ada.get(url); assert.equal(r.status, 200, `${url} ${JSON.stringify(r.body).slice(0, 300)}`); return pdfText(r.body); };
  const papers = await Promise.all([
    ...['application', 'approval', 'schedule', 'card'].map((x) => text(`/api/loans/${type.retired}/print/${x}`)), text('/api/loans/print?tab=all'), text('/api/loans/repayments/print?month=202908'), text('/api/loans/types/print'), text('/api/loans/types/limits/print'),
    ...['receivables', 'summary', 'behind', 'position', 'register', 'batch'].map((x) => text(`/api/loans/reports/print?report=${x}`)), text(`/api/loans/payments/${type.batch}/print`),
  ]);
  const flat = papers.map((t) => t.replace(/\s+/g, ' '));
  assert.match(flat[1], /LOAN APPROVAL/); assert.match(flat[2], /REPAYMENT SCHEDULE/); assert.match(flat[2], /4,666\.59/); assert.match(flat[3], /REPAYMENT CARD/);
  for (const url of ['/api/loans/excel?tab=all', '/api/loans/repayments/excel?month=202908', `/api/loans/${type.retired}/schedule/excel`, `/api/loans/payments/${type.batch}/cpo`]) assert.equal((await ada.get(url)).status, 200, url);
});

test('every address is refused without its privilege, and one’s own loan is approved by another', async () => {
  const none = await app.person({ username: 'none', fund: w.funds.a, may: ['dashboard.home:view'] });
  const looks = await app.person({ username: 'looks', fund: w.funds.a, may: ['loans.register:view', 'loans.payments:view', 'loans.repayments:view', 'loans.types:view', 'loans.reports:view'] });
  const reads = ['', '/overview', '/print', '/excel', '/check', '/start', '/members/1', '/documents/1', `/${type.first}`, `/${type.first}/print/card`, `/${type.first}/schedule/excel`, '/payments', '/payments/to-pay', `/payments/${type.batch}`, `/payments/${type.batch}/print`, `/payments/${type.batch}/cpo`, '/refunds', '/refunds/credit', '/refunds/credit/print', '/refunds/credit/excel', '/refunds/credit/1', '/refunds/1', '/refunds/1/print', '/repayments', '/repayments/print', '/repayments/excel', '/receipts', '/receipts/loans', '/receipts/1', '/types', '/types/print', '/types/limits/print', `/types/${type.wlf}`, '/reports', '/reports/print', '/reports/excel'];
  const writes = [
    ['post', '/check'], ['post', ''], ['get', '/upload/template'], ['post', '/upload/check'], ['post', '/upload'], ['post', '/1/approve'], ['post', '/1/reject'], ['post', '/1/stops'], ['post', '/1/stops/approve'], ['post', '/1/stops/reject'],
    ...['payments', 'refunds', 'receipts'].flatMap((p) => [['post', `/${p}`], ...['approve', 'reject', 'reversal', 'reversal/approve', 'reversal/reject'].map((x) => ['post', `/${p}/1/${x}`])]), ['get', '/receipts/upload/template'], ['post', '/receipts/upload/check'], ['post', '/receipts/upload'],
    ['post', '/types'], ['put', '/types/1'], ['post', '/types/rates'], ['post', '/types/limits'], ['post', '/types/rates/1/approve'], ['post', '/types/rates/1/reject'],
  ];
  for (const url of reads) assert.equal((await none.get(`/api/loans${url}`)).status, 403, url);
  for (const [method, url] of writes) assert.equal((await looks[method](`/api/loans${url}`)).status, 403, `${method} ${url}`);
  // every route of the module is in one of the two lists
  const routes = require('../../src/modules/loans/loans.routes').stack.filter((s) => s.route).length; // eslint-disable-line global-require
  assert.equal(routes, reads.length + writes.length);
  const id = await apply({ memberId: 9 });
  no(await approveLoan(id, {}, cal), 403, 'OWN_RECORD');
  ok(await approveLoan(id));
  no(await payments.approve(await prepare([id]), cal), 403, 'OWN_RECORD');
});
