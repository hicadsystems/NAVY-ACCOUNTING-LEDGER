'use strict';

/*
 * Loan money above what is owed, refunded: over the real routes, with the figures worked by hand.
 *
 * Alpha Fund starts with 1,000,000.00 in its bank account. Every loan here is a Car Loan, 3 months at 10%:
 *
 *   1,000.00    owes 1,100.00, 366.67 a month        deducted 1,350.55: 250.55 above what is owed, in credit
 *
 * Each test has members of its own, and after each the trial balance, ledger:check and loans:check have to agree.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('refunds');
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const payrollLoans = require('../../src/modules/payroll/payroll.loans');
const service = require('../../src/modules/loans/loans.service');
const setup = require('../../src/modules/loans/loans.setup');
const api = require('../../src/modules/loans/loans.api');

let today = '2026-12-10';
clock.today = () => today;

const { db } = h;
let w;
let app;
let ada; // enters
let ben; // approves
let cal; // approves too, and is member 30
let car;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, says = null) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); if (says) assert.match(r.body.error.message, says); };
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const bank = () => bal(w.acc.bankA);
const onAccount = async (memberId) => bal(await ledger.findMemberAccount({ fundId: w.funds.a, memberId, type: 'loan' }));
const inCredit = async (memberId) => (await ada.get(`/api/loans/refunds/credit?q=TT/${999 + memberId}`)).body.data;
const standing = async (memberId) => { const [r] = await inCredit(memberId); return r ? [r.credit, r.waiting, r.free] : null; };
const loanOf = async (id) => ok(await ada.get(`/api/loans/${id}`));

let cheque = 300000;
const nextCheque = () => String(cheque += 1);
const steps = (path) => ({
  get: async (id, who = ada) => ok(await who.get(`/api/loans/${path}/${id}`)),
  async approve(id, who = ben, body = {}) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/approve`, { version: p.version, seen: p.posts && p.posts.seen, ...body }); },
  async reject(id, who = ben) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/reject`, { version: p.version, reason: 'Not now' }); },
  async askBack(id, who = ada) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/reversal`, { version: p.version, reason: 'Entered wrongly' }); },
  async undo(id, who = ben) { const p = await this.get(id, who); return who.post(`/api/loans/${path}/${id}/reversal/approve`, { version: p.version, open: p.openPeriod }); },
});
const refunds = steps('refunds');
const payments = steps('payments');
const receipts = steps('receipts');
const ask = (memberId, amount, over = {}, who = ada) => who.post('/api/loans/refunds', { memberId, amount, bankAccountId: w.acc.bankA, chequeNumber: nextCheque(), chequeDate: today, ...over });
const refunded = async (memberId, amount, over) => { const { id } = ok(await ask(memberId, amount, over), 201); ok(await refunds.approve(id)); return id; };

const apply = async (memberId, amount = '1000.00') => ok(await ada.post('/api/loans', { memberId, typeId: car, amount, months: 3, effectiveOn: today, batch: '', remarks: '' }), 201).id;
const approveLoan = async (id) => { const l = ok(await ben.get(`/api/loans/${id}`)); ok(await ben.post(`/api/loans/${id}/approve`, { version: l.version, seen: l.seen })); };
const prepare = async (id) => ok(await ada.post('/api/loans/payments', { loanIds: [id], batch: '', bankAccountId: w.acc.bankA, chequeNumber: nextCheque(), chequeDate: today }), 201).id;
const lent = async (memberId, amount) => { const id = await apply(memberId, amount); await approveLoan(id); const p = await prepare(id); ok(await payments.approve(p)); return { id, payment: p }; };

/** What payroll posts for a member, by the function it calls; and the same month taken back. */
let run = 0;
async function deducted(memberId, amount, period = today.slice(0, 7).replace('-', '')) {
  run += 1;
  const sourceKey = `test-payroll:${run}`;
  await ledger.transaction(async (tx) => {
    const { lines, total } = await payrollLoans.credits(tx, w.people.approve, { fundId: w.funds.a, period, classCode: '3', sourceKey, items: [{ memberId, amount, codes: [] }] });
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: await documents.dayInOpenMonth(w.funds.a, tx.connection), reference: sourceKey, narration: 'Payroll deductions', sourceKey, enteredBy: w.people.enter.userId, lines: [{ accountId: w.acc.trusteeA, debit: total, credit: '0.00' }, ...lines] });
  });
  return sourceKey;
}
const takenBack = (key) => ledger.transaction(async (tx) => {
  const [d] = await tx.query('SELECT d.id FROM ledger_source_keys k JOIN documents d ON d.entry_id = k.entry_id WHERE k.source_key = ?', [key]);
  await documents.createReversal(tx, w.people.approve, { fundId: w.funds.a, documentId: d.id, date: await documents.dayInOpenMonth(w.funds.a, tx.connection), reason: 'Wrong file', enteredBy: w.people.enter.userId });
  await payrollLoans.reversed(tx, key);
});
/** A member whose loan of 1,000.00 is repaid with 250.55 above it. */
async function above(memberId, amount = '1350.55') { const { id, payment } = await lent(memberId); return { id, payment, key: await deducted(memberId, amount) }; }
async function openMonth(period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [w.funds.a]);
  if (!period) return;
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open') ON DUPLICATE KEY UPDATE status = 'open', open_fund_id = VALUES(open_fund_id)", [w.funds.a, w.funds.a, period]);
  today = `${period.slice(0, 4)}-${period.slice(4)}-20`;
}

test.afterEach(async () => {
  if (!app) return;
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.deepEqual((await service.check([w.funds.a, w.funds.b])).differences, []);
});
test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
  await db.query("UPDATE members SET rank_id = 1, class_code = '3'");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY, memberId: 30 });
  const { enter, approve } = w.people;
  car = (await setup.approve('types', (await setup.enterType(null, { code: 'CAR', name: 'Car Loan', fundId: w.funds.a, months: 3, payCodes: 'PL510' }, enter)).id, approve)).typeId;
  await setup.approve('rates', (await setup.enterRate({ typeId: car, rate: '10', from: '2026-01-01' }, enter)).id, approve);
  await setup.approve('limits', (await setup.enterLimits({ typeId: car, amounts: { 1: '5000000.00' } }, enter)).id, approve);
  await ledger.transaction((tx) => documents.createPosted(tx, approve, {
    fundId: w.funds.a, kind: 'journal', date: '2026-12-01', reference: 'START', narration: 'To begin with', sourceKey: 'test:start', enteredBy: enter.userId,
    lines: [{ accountId: w.acc.bankA, debit: '1000000.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '1000000.00' }],
  }));
});
test.after(async () => { if (app) await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

test('all of it: 250.55 in credit, entered by one, seen and approved by another, and the account is at nothing', async () => {
  const { id } = await above(1);
  // 1,000,000.00 less the loan of 1,000.00
  assert.deepEqual([await bank(), await onAccount(1)], ['999000.00', '-250.55']);
  const [row] = await inCredit(1);
  assert.deepEqual([row.serviceNumber, row.name, row.credit, row.since, row.waiting, row.free, row.loan], ['TT/1000', 'MEMBER1 Test', '250.55', '2026-12-10', '0.00', '250.55', null]);
  const begin = ok(await ada.get('/api/loans/refunds/credit/1'));
  assert.deepEqual([begin.free, begin.bankAccounts.map((a) => a.id)], ['250.55', [w.acc.bankA]]);
  no(await ada.get('/api/loans/refunds/credit/2'), 404, 'NOT_FOUND');

  assert.deepEqual(Object.keys((await ada.post('/api/loans/refunds', {})).body.error.fields).sort(), ['amount', 'bankAccountId', 'chequeDate', 'chequeNumber', 'memberId']);
  for (const [over, field] of [[{ chequeNumber: '12' }, 'chequeNumber'], [{ chequeDate: '2027-01-01' }, 'chequeDate'], [{ bankAccountId: w.acc.bankB }, 'bankAccountId'], [{ amount: '0.00' }, 'amount'], [{ amount: '-1.00' }, 'amount'], [{ amount: '250.56' }, 'amount']]) {
    const r = await ask(1, '250.55', over);
    assert.deepEqual([r.status, Object.keys(r.body.error.fields)], [422, [field]], JSON.stringify(r.body));
  }
  const refund = ok(await ask(1, '250.55', { chequeNumber: '000555' }), 201).id;
  // nothing is posted yet, and it waits where the others wait
  assert.deepEqual([await bank(), await onAccount(1), await standing(1)], ['999000.00', '-250.55', ['250.55', '250.55', '0.00']]);
  assert.equal(ok(await ada.get('/api/loans/overview')).waitingFor.refunds, 1);
  const waits = ok(await ben.get('/api/dashboard'));
  assert.ok(JSON.stringify(waits).includes('loans/refunds?tab=waiting'), JSON.stringify(waits).slice(0, 2000));
  const p = await refunds.get(refund, ben);
  assert.deepEqual(p.posts.lines.map((l) => [l.code, l.name, l.debit, l.credit]), [['', 'Loan account, MEMBER1 Test', '250.55', '0.00'], ['1010-0001', 'Alpha Bank', '0.00', '250.55']]);
  assert.deepEqual([p.posts.held, p.posts.after, p.posts.problem], ['999000.00', { bank: '998749.45', credit: '0.00' }, null]);
  no(await refunds.approve(refund, ada), 403, 'SAME_PERSON');
  no(await refunds.reject(refund, ada), 403, 'SAME_PERSON');
  no(await refunds.approve(refund, ben, { seen: 'something else' }), 409, 'WHAT_IS_POSTED_CHANGED');
  no(await ada.get(`/api/loans/refunds/${refund}/print`), 409, 'STATUS_CHANGED');
  const done = ok(await refunds.approve(refund));
  assert.match(done.number, /^P/);
  no(await ben.post(`/api/loans/refunds/${refund}/approve`, { version: p.version, seen: p.posts.seen }), 409, 'STATUS_CHANGED');

  assert.deepEqual([await bank(), await onAccount(1), await standing(1), (await loanOf(id)).owed, (await loanOf(id)).status], ['998749.45', '0.00', null, '0.00', 'repaid']);
  const now = await refunds.get(refund);
  const d = ok(await ada.get(`/api/documents/${now.document.id}`));
  assert.deepEqual([d.kind, d.debit, d.from.what, d.canReverse, d.reference], ['payment', '250.55', 'refund', false, 'Cheque 000555']);
  no(await ada.post(`/api/documents/${d.id}/reverse`, { version: d.version, reason: 'x', date: today }), 409, 'NOT_FROM_HERE', /Loan Refund/);
  // the month still says what it brought above what was owed
  assert.deepEqual((await ada.get('/api/loans/repayments?month=202612&tab=over')).body.data.filter((r) => !r.id && r.memberId === 1).map((r) => r.came), ['250.55']);
  // the member's statement, their record, the voucher and the audit trail
  const account = ok(await ada.get('/api/members/1/accounts')).find((a) => a.type === 'loan');
  const lines = (await ada.get(`/api/members/1/statement?account=${account.id}&from=202612&to=202612`)).body;
  assert.ok(lines.data.some((l) => l.number === done.number && l.debit === '250.55' && l.narration === 'Loan refund'), JSON.stringify(lines));
  assert.equal(lines.meta.closing, '0.00');
  const record = ok(await ada.get('/api/loans/members/1'));
  assert.deepEqual([record.credit, record.refunds.map((r) => [r.amount, r.standing.label, r.document.number])], [[], [['250.55', 'Posted', done.number]]]);
  const paper = await pdfText((await ada.get(`/api/loans/refunds/${refund}/print`)).body);
  for (const t of ['PAYMENT VOUCHER', done.number, '250.55', 'Cheque 000555', 'MEMBER1 Test']) assert.ok(paper.includes(t), `${t}: ${paper.slice(0, 400)}`);
  const trail = await db.query("SELECT user_id, changes FROM audit_trail WHERE table_name = 'loan_refunds' AND record_id = 'TT/1000' ORDER BY id").catch((e) => [{ changes: e.message }]);
  assert.deepEqual(trail.map((t) => t.user_id), [ada.userId, ben.userId], JSON.stringify(trail));
  assert.deepEqual(await api.owes(1), []);
});

test('a part: the rest stays in credit, and what waits is not asked for twice', async () => {
  await above(2);
  await refunded(2, '100.05');
  assert.deepEqual([await standing(2), await onAccount(2)], [['150.50', '0.00', '150.50'], '-150.50']);
  assert.equal((await api.owes(2))[0].inCredit, '150.50');
  const one = ok(await ask(2, '100.00'), 201).id;
  const over = await ask(2, '50.51');
  no(over, 422, 'VALIDATION_ERROR');
  assert.match(over.body.error.fields.amount, /150\.50 stands in credit and .*100\.00 of it already waits to be refunded: no more than .*50\.50 can be refunded/);
  const two = ok(await ask(2, '50.50'), 201).id;
  // the second is approved first: the first still has its own
  assert.deepEqual((await refunds.get(two, ben)).posts.after.credit, '100.00');
  ok(await refunds.approve(two));
  ok(await refunds.reject(one));
  assert.deepEqual([(await refunds.get(one)).rejectReason, await standing(2), await onAccount(2)], ['Not now', ['100.00', '0.00', '100.00'], '-100.00']);
  await refunded(2, '100.00');
  assert.equal(await onAccount(2), '0.00');
});

test('two at once for the same money: one of them, whoever comes first', async () => {
  await above(3);
  const before = await bank();
  const entered = await Promise.all([1, 2, 3].map(() => ask(3, '200.00')));
  assert.deepEqual(entered.map((r) => r.status).sort(), [201, 422, 422]);
  const { id } = entered.find((r) => r.status === 201).body.data;
  const seen = await Promise.all([ben, cal].map((who) => refunds.get(id, who)));
  const both = await Promise.all([ben, cal].map((who, i) => who.post(`/api/loans/refunds/${id}/approve`, { version: seen[i].version, seen: seen[i].posts.seen })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  // 250.55 less 200.00
  assert.deepEqual([await standing(3), await onAccount(3)], [['50.55', '0.00', '50.55'], '-50.55']);
  // of two that wait for it together, a second person posts both at the same moment. What the other left changed, so it is looked at again
  const [x, y] = [ok(await ask(3, '20.00'), 201).id, ok(await ask(3, '30.55'), 201).id];
  const [px, py] = [await refunds.get(x, ben), await refunds.get(y, cal)];
  const at = await Promise.all([ben.post(`/api/loans/refunds/${x}/approve`, { version: px.version, seen: px.posts.seen }), cal.post(`/api/loans/refunds/${y}/approve`, { version: py.version, seen: py.posts.seen })]);
  assert.deepEqual(at.map((r) => r.status).sort(), [200, 409]);
  ok(await refunds.approve(at[0].status === 409 ? x : y));
  // 200.00 + 20.00 + 30.55
  const [whole, rest] = [await bank(), await onAccount(3)];
  assert.deepEqual([(BigInt(before.replace('.', '')) - BigInt(whole.replace('.', ''))).toString(), rest], ['25055', '0.00']);
});

test('not while a loan is entered, approved, waiting to be paid or owed: the page says which', async () => {
  await above(4);
  const waiting = ok(await ask(4, '50.00'), 201).id;
  const next = await apply(4, '200.00'); // 220.00 to repay
  const stopped = async (says) => {
    const [row] = await inCredit(4);
    assert.match(row.loan.says, says);
    assert.equal(row.free, '0.00');
    no(await ask(4, '10.00'), 409, 'LOAN_TAKES_IT', says);
    assert.match((await refunds.get(waiting, ben)).posts.problem, says);
    no(await refunds.approve(waiting), 409, 'LOAN_TAKES_IT', says);
  };
  await stopped(/Car Loan TT1003CAR202612\S* is entered and waits for approval/);
  await approveLoan(next);
  await stopped(/is approved and not paid yet/);
  const p = await prepare(next);
  await stopped(/is approved and its payment waits/);
  ok(await payments.approve(p));
  // 220.00 of the 250.55 goes to the loan: 30.55 is left, and it owes nothing, so what waits is too much now
  assert.deepEqual([(await loanOf(next)).status, await standing(4)], ['repaid', ['30.55', '50.00', '0.00']]);
  no(await refunds.approve(waiting), 409, 'MORE_THAN_IN_CREDIT', /30\.55 stands in credit/);
  ok(await refunds.reject(waiting));
  await refunded(4, '30.55');
  // owing: nothing is in credit at all
  await above(5);
  const late = ok(await ask(5, '250.55'), 201).id;
  await lent(5, '1000.00'); // 1,100.00 less 250.55
  assert.deepEqual([await onAccount(5), await standing(5)], ['849.45', null]);
  no(await refunds.approve(late), 409, 'LOAN_TAKES_IT', /still owes .*849\.45/);
  no(await ask(5, '1.00'), 409, 'LOAN_TAKES_IT');
});

test('one’s own is approved by another', async () => {
  await above(30);
  const id = ok(await ask(30, '250.55'), 201).id;
  no(await refunds.approve(id, cal), 403, 'OWN_RECORD');
  no(await refunds.reject(id, cal), 403, 'OWN_RECORD');
  ok(await refunds.approve(id));
});

test('reversed by two: the money is in credit again, to the kobo, and is refunded once more', async () => {
  await above(6);
  const before = await bank();
  const id = await refunded(6, '250.55');
  ok(await refunds.askBack(id));
  no(await refunds.undo(id, ada), 403, 'SAME_PERSON');
  const p = await refunds.get(id, ben);
  ok(await ben.post(`/api/loans/refunds/${id}/reversal/reject`, { version: p.version, reason: 'It was right' }));
  assert.deepEqual([(await refunds.get(id)).refused.reason, await onAccount(6)], ['It was right', '0.00']);
  ok(await refunds.askBack(id));
  ok(await refunds.undo(id));
  const now = await refunds.get(id);
  assert.deepEqual([now.status, await bank(), await onAccount(6), await standing(6)], ['reversed', before, '-250.55', ['250.55', '0.00', '250.55']]);
  assert.equal((await inCredit(6))[0].since, '2026-12-10');
  no(await refunds.askBack(id), 409, 'STATUS_CHANGED');
  // its cheque number is free again
  await refunded(6, '250.55', { chequeNumber: now.cheque });
});

test('a later loan after a refund owes all of it, and the refund is not reversed while it does', async () => {
  const { id: first } = await above(7);
  const id = await refunded(7, '250.55');
  const { id: later } = await lent(7, '1000.00');
  assert.deepEqual([(await loanOf(later)).owed, (await loanOf(first)).owed, await onAccount(7)], ['1100.00', '0.00', '1100.00']);
  no(await refunds.askBack(id), 409, 'LATER_LOAN', /owes .*1,100\.00 and would take this money/);
  // asked for before the loan was paid out, and approved after: refused then too
  await above(8);
  const other = await refunded(8, '250.55');
  ok(await refunds.askBack(other));
  await lent(8, '1000.00');
  no(await refunds.undo(other), 409, 'LATER_LOAN');
  // repaid whole: nothing takes it any more, and it stands in credit again
  await deducted(7, '1100.00');
  ok(await refunds.askBack(id));
  ok(await refunds.undo(id));
  assert.deepEqual([(await loanOf(later)).owed, (await loanOf(first)).owed, await standing(7)], ['0.00', '0.00', ['250.55', '0.00', '250.55']]);
  // what came above that loan is refunded beside it
  await refunded(7, '250.55');
  assert.equal(await onAccount(7), '0.00');
});

test('what put the money there is not reversed under a refund: a payroll month, one before it, and a repayment', async () => {
  const { id } = await lent(9);
  const first = await deducted(9, '1000.00');
  const second = await deducted(9, '350.55'); // 100.00 to the loan, 250.55 above
  const refund = await refunded(9, '50.55');
  const number = (await refunds.get(refund)).document.number;
  await assert.rejects(takenBack(second), (e) => e.code === 'REFUND_STANDS' && e.message.includes(number) && /50\.55 of this money was refunded to MEMBER9 Test, TT\/1008/.test(e.message) && /on Loan Refund first/.test(e.message));
  // 200.00 is still in credit: without the first 1,000.00 the member would have owed 800.00 then, and nothing to refund
  await assert.rejects(takenBack(first), { code: 'REFUND_STANDS' });
  assert.deepEqual([(await loanOf(id)).owed, await onAccount(9)], ['0.00', '-200.00']);
  // one that came after the refund is no part of it
  const third = await deducted(9, '10.00');
  await takenBack(third);
  ok(await refunds.askBack(refund));
  ok(await refunds.undo(refund));
  await takenBack(second);
  assert.deepEqual([(await loanOf(id)).owed, await onAccount(9)], ['100.00', '100.00']);

  // a repayment at the counter, and then a deduction above what was left
  const { id: loan } = await lent(10);
  const paid = ok(await ada.post('/api/loans/receipts', { loanId: loan, amount: '600.00', receivedOn: today, bankAccountId: w.acc.bankA, reference: 'T-10', note: '' }), 201).id;
  ok(await receipts.approve(paid));
  await deducted(10, '700.00'); // 500.00 to the loan, 200.00 above
  const given = await refunded(10, '200.00');
  no(await receipts.askBack(paid), 409, 'REFUND_STANDS', /200\.00 of this money was refunded to MEMBER10 Test/);
  ok(await refunds.askBack(given));
  ok(await refunds.undo(given));
  ok(await receipts.askBack(paid));
  ok(await receipts.undo(paid));
  // 1,100.00 less 700.00
  assert.deepEqual([(await loanOf(loan)).owed, await onAccount(10)], ['400.00', '400.00']);
});

test('money that came in two months: the oldest is given back first, and the younger may still be reversed', async () => {
  const { id } = await above(11);
  const other = await deducted(11, '100.00');
  await refunded(11, '250.55');
  await takenBack(other);
  assert.deepEqual([(await loanOf(id)).owed, await onAccount(11), await standing(11)], ['0.00', '0.00', null]);
});

test('the bank has to hold it, and a cheque number is used once, by payments and refunds together', async () => {
  const { id } = await lent(12, '900000.00'); // owes 990,000.00; the bank has less than 100,000.00 after it
  await deducted(12, '1090000.00'); // 100,000.00 above
  const held = await bank();
  const refund = ok(await ask(12, '100000.00', { chequeNumber: '700001' }), 201).id;
  const p = await refunds.get(refund, ben);
  assert.deepEqual([p.posts.held, p.posts.after, (BigInt(p.posts.short.replace('.', '')) + BigInt(held.replace('.', ''))).toString()], [held, null, '10000000']);
  no(await refunds.approve(refund), 409, 'NOT_ENOUGH_IN_BANK');
  const used = await ask(12, '1.00', { chequeNumber: '700001' });
  assert.deepEqual(Object.keys(used.body.error.fields), ['amount'], 'all of it waits already');
  ok(await refunds.reject(refund));
  const loan = await apply(13);
  await approveLoan(loan);
  const pay = (chequeNumber) => ada.post('/api/loans/payments', { loanIds: [loan], batch: '', bankAccountId: w.acc.bankA, chequeNumber, chequeDate: today });
  ok(await ask(12, '1.00', { chequeNumber: '700001' }), 201);
  assert.deepEqual(Object.keys((await pay('700001')).body.error.fields), ['chequeNumber']);
  ok(await pay('700002'), 201);
  for (const taken of ['700001', '700002']) assert.deepEqual(Object.keys((await ask(12, '1.00', { chequeNumber: taken })).body.error.fields), ['chequeNumber']);
  const both = await Promise.all([1, 2].map(() => ask(12, '1.00', { chequeNumber: '700003' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 422]);
  assert.equal((await loanOf(id)).owed, '0.00');
});

test('a claim is paid while a refund waits: what it settles is a loan, and never the money in credit', async () => {
  await above(14);
  const waiting = ok(await ask(14, '250.55'), 201).id;
  const settle = (loanId, amount, key) => ledger.transaction(async (tx) => {
    const r = await api.settle(tx, w.people.approve, { loanId, amount, claimFundId: w.funds.a, sourceKey: key, reference: 'CL', enteredBy: w.people.enter.userId });
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: today, reference: 'CL', narration: 'A claim', sourceKey: `${key}:doc`, enteredBy: w.people.enter.userId, lines: [{ accountId: w.acc.charges, debit: amount, credit: '0.00' }, ...r.lines] });
  });
  const { id } = await lent(14, '1000.00'); // 1,100.00 less 250.55 in credit: 849.45
  assert.deepEqual((await api.owes(14)).map((f) => [f.owed, f.inCredit]), [['849.45', '0.00']]);
  await settle(id, '849.45', 'claim-loan:1:14');
  no(await refunds.approve(waiting), 409, 'MORE_THAN_IN_CREDIT', /0\.00 stands in credit/);
  assert.equal(await onAccount(14), '0.00');
  // and with the money there, and nothing owed, the refund goes on as it was
  await above(15);
  const other = ok(await ask(15, '250.55'), 201).id;
  assert.deepEqual((await api.owes(15)).map((f) => [f.owed, f.inCredit, f.loans]), [['0.00', '250.55', []]]);
  ok(await refunds.approve(other));
  assert.deepEqual(await api.owes(15), []);
});

test('the lists: by fund, by what is typed, on paper and in Excel; who may see them', async () => {
  const list = (q) => ada.get(`/api/loans/refunds?${q}`);
  const posted = (await list('status=posted')).body;
  assert.ok(posted.meta.total > 5 && posted.data.every((r) => r.status === 'posted' && r.cheque && r.name));
  assert.deepEqual((await list('q=000555')).body.data.map((r) => r.serviceNumber), ['TT/1000']);
  assert.deepEqual([...new Set((await list('q=MEMBER2 Test')).body.data.map((r) => r.serviceNumber))], ['TT/1001']);
  const all = (await ada.get('/api/loans/refunds/credit')).body;
  const paper = await pdfText((await ada.get('/api/loans/refunds/credit/print')).body);
  assert.ok(paper.includes('LOAN MONEY IN CREDIT') && all.data.every((r) => paper.includes(r.serviceNumber) && paper.includes(r.name)), paper.slice(0, 500));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await ada.get('/api/loans/refunds/credit/excel?q=TT/1011')).body);
  const cells = wb.worksheets[0].getSheetValues().flat().filter(Boolean);
  assert.ok(cells.includes('TT/1011') && !cells.includes('TT/1000'));
  // Beta has its own
  const beta = await ada.as(w.funds.b);
  assert.deepEqual([(await beta.get('/api/loans/refunds')).body.meta.total, (await beta.get('/api/loans/refunds/credit')).body.meta.total], [0, 0]);
  no(await beta.get(`/api/loans/refunds/${posted.data[0].id}`), 404, 'NOT_FOUND');
  no(await beta.post('/api/loans/refunds', { memberId: 12, amount: '1.00', bankAccountId: w.acc.bankB, chequeNumber: nextCheque(), chequeDate: today }), 422, 'VALIDATION_ERROR');
  const clerk = await app.person({ username: 'clerk', fund: w.funds.a, may: ['loans.payments:view', 'loans.repayments:add', 'loans.repayments:approve'] });
  ok(await clerk.get('/api/loans/refunds'));
  no(await ask(12, '1.00', {}, clerk), 403, 'FORBIDDEN');
});

test('loans:check counts the refunds, and finds one that is not as its document has it', async () => {
  const says = async () => (await service.check([w.funds.a])).differences.map((d) => d.says);
  const before = await service.check([w.funds.a]);
  assert.ok(before.refunds > 5);
  const [r] = await db.query("SELECT id, amount, label, document_id FROM loan_refunds WHERE status = 'posted' AND member_id = 1");
  await db.query('UPDATE loan_refunds SET amount = amount + 0.01 WHERE id = ?', [r.id]);
  assert.deepEqual((await says()).sort(), [`Alpha Fund, the refund of 250.56 to ${r.label}: its document is not as the register has it.`, `Alpha Fund, the refund of 250.56 to ${r.label}: what it was taken from comes to 250.55.`]);
  await db.query('UPDATE loan_refunds SET amount = ? WHERE id = ?', [r.amount, r.id]);
  await db.query('UPDATE loan_refund_parts SET amount = amount - 0.01 WHERE refund_id = ?', [r.id]);
  assert.deepEqual((await says()).map((s) => s.replace(/test-payroll:\d+/, 'key')).sort(), ['Alpha Fund, key: the receipt of 1350.55 is divided into 1350.54.', `Alpha Fund, the refund of 250.55 to ${r.label}: what it was taken from comes to 250.54.`]);
  await db.query('UPDATE loan_refund_parts SET amount = amount + 0.01 WHERE refund_id = ?', [r.id]);
});

test('two records that are one person: a refund that stands and one that waits go with them', async () => {
  // TT/1015 has 250.55 in credit, 100.00 of it refunded and 50.00 waiting; TT/1016 has a loan repaid to the kobo
  await above(16);
  const stands = await refunded(16, '100.00');
  const waits = ok(await ask(16, '50.00'), 201).id;
  await lent(17);
  const own = await deducted(17, '1100.00');
  const refresh = (await db.query("INSERT INTO member_refreshes (status, finished_at) VALUES ('done', NOW())")).insertId;
  const settle = async (gone, other) => {
    await db.query("UPDATE members SET in_payroll = 0, gone_on = '2026-12-20' WHERE id = ?", [gone]);
    const { insertId } = await db.query("INSERT INTO member_settlements (member_id, open_member_id, kind, suggested_id, refresh_id) VALUES (?, ?, 'gone', ?, ?)", [gone, gone, other, refresh]);
    const version = async () => (await db.query('SELECT version FROM member_settlements WHERE id = ?', [insertId]))[0].version;
    ok(await ada.post(`/api/members/settle/${insertId}`, { answer: 'same', otherId: other, reason: 'Same person', version: await version() }));
    ok(await ben.post(`/api/members/settle/${insertId}/approve`, { version: await version() }));
  };
  await settle(17, 16); // the older record, 16, keeps its account
  assert.deepEqual([await onAccount(16), (await db.query('SELECT DISTINCT member_id FROM loan_refunds WHERE id IN (?)', [[stands, waits]])).map((r) => r.member_id)], ['-150.55', [16]]);
  ok(await refunds.approve(waits));
  ok(await refunds.askBack(stands));
  ok(await refunds.undo(stands));
  // 250.55 less 50.00
  assert.equal(await onAccount(16), '-200.55');
  await takenBack(own).then(() => assert.fail('it was posted on an account that is closed'), (e) => assert.match(e.message, /inactive/));

  // the other way: the younger record has them, and the older has an account of its own
  await lent(18);
  await deducted(18, '1100.00');
  await above(19);
  const given = await refunded(19, '100.00');
  const left = ok(await ask(19, '150.55'), 201).id;
  await settle(19, 18);
  assert.deepEqual([await onAccount(18), (await refunds.get(left, ben)).posts.after.credit], ['-150.55', '0.00']);
  ok(await refunds.approve(left));
  assert.equal(await onAccount(18), '0.00');
  // as a payment or a repayment of a record that was joined: its account is closed, so its document stays
  ok(await refunds.askBack(given));
  const back = await refunds.undo(given);
  assert.ok(back.status >= 400 && back.status < 500 && /inactive/.test(back.body.error.message), JSON.stringify(back.body));
  assert.equal(await onAccount(18), '0.00');
});

test('the year closed with a refund standing and one waiting: both go on, and the one that waits is posted in January', async () => {
  await above(21);
  const stands = await refunded(21, '100.00');
  const waits = ok(await ask(21, '150.55'), 201).id;
  const held = await bank();
  today = '2026-12-31';
  ok(await ada.post('/api/periods/year-end', { stamp: ok(await ada.get('/api/periods/year-end')).closing.stamp }), 201);
  ok(await ben.post('/api/periods/year-end/approve', { stamp: ok(await ben.get('/api/periods/year-end')).closing.stamp }));
  today = '2027-01-10';
  // the close takes income and expenses alone: what the member has in credit goes over
  assert.deepEqual([await bank(), await onAccount(21), await standing(21)], [held, '-150.55', ['150.55', '150.55', '0.00']]);
  ok(await refunds.approve(waits));
  const now = await refunds.get(waits);
  assert.deepEqual([now.document.date, await onAccount(21)], ['2027-01-01', '0.00']);
  ok(await refunds.askBack(stands));
  ok(await refunds.undo(stands));
  assert.deepEqual([(await refunds.get(stands)).reversalDocument.date, await onAccount(21)], ['2027-01-10', '-100.00']);
});

test('the month closed between entering and approving: seen again, and posted in the month that is open', async () => {
  await above(20);
  const id = ok(await ask(20, '250.55', { chequeNumber: '800001', chequeDate: '2027-01-10' }), 201).id;
  const p = await refunds.get(id, ben);
  await openMonth(null);
  assert.match((await refunds.get(id, ben)).posts.problem, /no open month/);
  await openMonth('202702');
  no(await ben.post(`/api/loans/refunds/${id}/approve`, { version: p.version, seen: p.posts.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  const now = await refunds.get(id, ben);
  assert.deepEqual([now.posts.date, now.posts.late, now.posts.month], ['2027-02-01', true, 'February 2027']);
  ok(await refunds.approve(id));
  const d = ok(await ada.get(`/api/documents/${(await refunds.get(id)).document.id}`));
  assert.deepEqual([d.date, /refunded to MEMBER20 Test, dated 10\/01\/2027$/.test(d.narration), await onAccount(20)], ['2027-02-01', true, '0.00']);
  // a refund of a month that is closed is reversed in the open one
  const old = (await db.query("SELECT r.id FROM loan_refunds r JOIN documents d ON d.id = r.document_id WHERE r.status = 'posted' AND r.member_id = 6 ORDER BY r.id DESC LIMIT 1"))[0].id;
  ok(await refunds.askBack(old));
  await openMonth(null);
  no(await refunds.undo(old), 409, 'PERIOD_NOT_OPEN');
  await openMonth('202702');
  ok(await refunds.undo(old));
  assert.deepEqual([(await refunds.get(old)).reversalDocument.date.slice(0, 7), await onAccount(6)], ['2027-02', '-250.55']);
});
