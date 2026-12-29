'use strict';

/*
 * The Investment Register over the real routes, with the figures worked by hand.
 *
 * Alpha Fund starts with 10,000,000.00 in its bank account. Its investments post to 1210-0001 Deposits, 1210-0002 Shares,
 * 4010-0001 Interest Received and 4010-0003 Dividends.
 *
 *   MM-1  05/12/2026 to 05/03/2027, 90 days, 12.25%   1,000,000.00   compare 30,205.48
 *         interest 31/12/2026 10,000.10; interest 15/01/2027 9,999.95; 400,000.55 taken back 05/03/2027 with 10,205.43;
 *         599,999.45 runs on; the rest taken back 20/03/2027 with nothing
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('invest');
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const investments = require('../../src/modules/investments/investments.service');
const work = require('../../src/modules/investments/investments.work');

let today = '2026-12-28';
clock.today = () => today;

const { db } = h;
let w;
let app;
let ada; // enters
let ben; // approves
let cal; // approves too
let acc;
const ref = {};
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const one = async (id, who = ada) => ok(await who.get(`/api/investments/${id}`));
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const books = async () => ({ bank: await bal(w.acc.bankA), deposits: await bal(acc.deposits), shares: await bal(acc.shares), interest: await bal(w.acc.income), dividends: await bal(acc.dividends) });
const money_ = (over) => ({ kind: 'money', date: '2026-12-05', due: '2027-03-05', rate: '12.25', amount: '1000000.00', voucher: 'MM-1', bankId: ref.bank, bankAccountId: w.acc.bankA, ...over });
const shares = (over) => ({ kind: 'shares', date: '2026-12-10', units: '5000', amount: '500000.00', voucher: 'SH-1', stockId: ref.stock, bankAccountId: w.acc.bankA, ...over });
const place = async (body, who = ada) => ok(await who.post('/api/investments', body), 201).id;
const enter = async (id, body, who = ada) => who.post(`/api/investments/${id}/events`, { version: (await one(id, who)).version, bankAccountId: w.acc.bankA, ...body });
const approve = async (id, who = ben) => { const i = await one(id, who); return who.post(`/api/investments/${id}/approve`, { version: i.version, seen: i.posts && i.posts.seen }); };
const reverse = async (id, who = ada) => { const i = await one(id, who); return who.post(`/api/investments/${id}/reversal`, { version: i.version, eventId: i.can.reverse, reason: 'Entered wrongly' }); };
const undo = async (id, who = ben) => { const i = await one(id, who); return who.post(`/api/investments/${id}/reversal/approve`, { version: i.version, open: i.openMonth }); };
const placed = async (body) => { const id = await place(body); ok(await approve(id)); return id; };
const entered = async (id, body) => { ok(await enter(id, body), 201); return ok(await approve(id)); };
const undone = async (id) => { ok(await reverse(id)); return ok(await undo(id)); };
/** Alpha's next month opens. Month-end itself is tested elsewhere. */
async function openMonth(period, fundId = w.funds.a) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [fundId]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open') ON DUPLICATE KEY UPDATE status = 'open', open_fund_id = VALUES(open_fund_id)", [fundId, fundId, period]);
  today = `${period.slice(0, 4)}-${period.slice(4)}-28`;
}
/** Everything the books and the register must agree on, whatever has just happened. */
async function sound() {
  const { problems } = await ledger.check({});
  assert.deepEqual(problems, []);
  const c = await investments.check([w.funds.a, w.funds.b]);
  assert.deepEqual(c.differences, []);
}

test.before(async () => {
  await h.create();
  w = await h.world();
  const insert = async (sql, params) => (await db.query(sql, params)).insertId;
  const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
  const main = await insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES ('1210', 'Investments', 'Assets', ?)", [line]);
  acc = {
    deposits: await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 1, '1210-0001', 'Deposits')", [main]),
    shares: await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 2, '1210-0002', 'Shares')", [main]),
    dividends: await insert("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 3, '4010-0003', 'Dividends')", [w.mains.income]),
  };
  ref.bank = await insert("INSERT INTO ref_bank (name) VALUES ('Harbour Trust Bank')", []);
  ref.main = main;
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY });
  for (const [fundId, bank] of [[w.funds.a, w.acc.bankA], [w.funds.b, w.acc.bankB]]) {
    await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
      fundId, kind: 'journal', date: '2026-12-01', reference: 'START', narration: 'To begin with', sourceKey: `test:start:${fundId}`, enteredBy: w.people.enter.userId,
      lines: [{ accountId: bank, debit: '10000000.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '10000000.00' }],
    }));
  }
});
test.after(async () => { if (app) await app.stop(); await h.drop(); });

test('nothing is placed until the fund’s accounts are chosen by one person and approved by another', async () => {
  ref.stock = ok(await ada.post('/api/investments/stocks', { code: 'demcem', name: 'Demo Cement Plc' }), 201).id;
  no(await ada.post('/api/investments', money_()), 409, 'ACCOUNTS_NOT_SET');
  const set = { deposit: acc.deposits, share: acc.shares, interest: w.acc.income, dividend: acc.dividends };
  // of the wrong class, a fund's bank account, a trustee account, a member's control: none of them is offered or taken
  for (const wrong of [{ deposit: w.acc.income }, { interest: acc.deposits }, { deposit: w.acc.bankA }, { share: w.acc.trusteeA }, { share: 999999 }, { dividend: '' }]) no(await ada.post('/api/investments/accounts', { ...set, ...wrong }), 422, 'VALIDATION_ERROR');
  const { id } = ok(await ada.post('/api/investments/accounts', set), 201);
  no(await cal.post('/api/investments/accounts', set), 409, 'ALREADY_WAITING');
  no(await ada.post(`/api/investments/accounts/${id}/approve`), 403, 'SAME_PERSON');
  no(await ada.post(`/api/investments/accounts/${id}/reject`, { reason: 'x' }), 403, 'SAME_PERSON');
  no(await ada.post('/api/investments', money_()), 409, 'ACCOUNTS_NOT_SET');
  const both = await Promise.all([ben.post(`/api/investments/accounts/${id}/approve`), cal.post(`/api/investments/accounts/${id}/approve`)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const s = ok(await ada.get('/api/investments/accounts'));
  assert.deepEqual([s.now.accounts.deposit.code, s.now.accounts.dividend.code, s.waiting], ['1210-0001', '4010-0003', null]);
  assert.ok(!s.choices.deposit.some((a) => a.id === w.acc.bankA || a.id === w.acc.trusteeA));
  // the other fund has none of its own yet
  no(await (await ada.as(w.funds.b)).post('/api/investments', money_({ bankAccountId: w.acc.bankB })), 409, 'ACCOUNTS_NOT_SET');
});

test('what is typed wrongly is named beside its field, and nothing is kept', async () => {
  const fields = async (body) => { const r = await ada.post('/api/investments', body); assert.equal(r.status, 422, JSON.stringify(r.body)); return Object.keys(r.body.error.fields).sort(); };
  assert.deepEqual(await fields({}), ['amount', 'bankAccountId', 'date', 'kind', 'voucher']);
  assert.deepEqual(await fields({ kind: 'money' }), ['amount', 'bankAccountId', 'bankId', 'date', 'due', 'rate', 'voucher']);
  assert.deepEqual(await fields(shares({ units: '0.5', stockId: 99, registrarId: 99 })), ['registrarId', 'stockId', 'units']);
  for (const amount of ['0', '-5', '1.005', '1e6', 'abc', '100000000000000000.00']) assert.deepEqual(await fields(money_({ amount })), ['amount'], amount);
  for (const rate of ['0', '100', '-1', '12.12345', 'x']) assert.deepEqual(await fields(money_({ rate })), ['rate'], rate);
  assert.deepEqual(await fields(money_({ due: '2026-12-05' })), ['due']);
  assert.deepEqual(await fields(money_({ date: '2027-01-02' })), ['date'], 'its month is not open yet');
  assert.deepEqual(await fields(money_({ amount: '10000000.01' })), ['amount'], 'more than the bank account holds');
  for (const bankAccountId of [w.acc.bankB, w.acc.charges, acc.deposits]) assert.deepEqual(await fields(money_({ bankAccountId })), ['bankAccountId']);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM investments'))[0].n, 0);
});

test('a deposit is placed, brings interest twice, is taken back in part and then whole, over two years', async () => {
  const before = await books();
  const id = await place(money_());
  let i = await one(id, ben);
  assert.deepEqual([i.standing.label, i.principal, i.days, i.compare.interest, i.waitingFor.event], ['Waiting for Approval', '0.00', 90, '30205.48', 'Placed']);
  assert.deepEqual(i.posts.lines.map((l) => [l.code, l.debit, l.credit]), [['1210-0001', '1000000.00', '0.00'], ['1010-0001', '0.00', '1000000.00']]);
  assert.deepEqual(await books(), before, 'waiting posts nothing');
  no(await ada.post('/api/investments', money_()), 422, 'VALIDATION_ERROR'); // the voucher is taken
  no(await approve(id, ada), 403, 'SAME_PERSON');
  no(await ada.post(`/api/investments/${id}/reject`, { version: i.version, reason: 'x' }), 403, 'SAME_PERSON');
  no(await ben.post(`/api/investments/${id}/approve`, { version: i.version, seen: '202611:1' }), 409, 'WHAT_IS_POSTED_CHANGED');
  no(await ben.post(`/api/investments/${id}/approve`, { version: i.version + 1, seen: i.posts.seen }), 409, 'STATUS_CHANGED');
  assert.equal(ok(await approve(id)).number, 'IV20260001');
  assert.deepEqual(await books(), { bank: '9000000.00', deposits: '1000000.00', shares: '0.00', interest: '0.00', dividends: '0.00' });
  no(await approve(id), 409, 'STATUS_CHANGED');

  no(await enter(id, { kind: 'dividend', date: '2026-12-31', interest: '1.00', reference: 'X' }), 422, 'VALIDATION_ERROR');
  no(await enter(id, { kind: 'interest', date: '2026-12-04', interest: '1.00', reference: 'X' }), 422, 'VALIDATION_ERROR'); // before it was placed
  no(await enter(id, { kind: 'interest', date: '2026-12-31', interest: '0.00', reference: 'X' }), 422, 'VALIDATION_ERROR');
  await entered(id, { kind: 'interest', date: '2026-12-31', interest: '10000.10', reference: 'ADV-1' });
  await sound();
  await openMonth('202701');
  await entered(id, { kind: 'interest', date: '2027-01-15', interest: '9999.95', reference: 'ADV-2' });
  await openMonth('202703');
  // a second thing waits for the first
  ok(await enter(id, { kind: 'taken-back', date: '2027-03-05', amount: '400000.55', interest: '10205.43', reference: 'ADV-3' }), 201);
  no(await enter(id, { kind: 'interest', date: '2027-03-06', interest: '1.00', reference: 'X' }), 409, 'ALREADY_WAITING');
  no(await reverse(id), 409, 'ALREADY_WAITING');
  no(await approve(id, ada), 403, 'SAME_PERSON');
  assert.equal(ok(await approve(id)).number, 'IV20270002');
  i = await one(id);
  assert.deepEqual([i.status, i.principal, i.amount, i.interest, i.matured], ['running', '599999.45', '1000000.00', '30205.48', null]);
  // 9,000,000 + 10,000.10 + 9,999.95 + 400,000.55 + 10,205.43
  assert.deepEqual(await books(), { bank: '9430206.03', deposits: '599999.45', shares: '0.00', interest: '-30205.48', dividends: '0.00' });
  no(await enter(id, { kind: 'taken-back', date: '2027-03-20', amount: '599999.46', reference: 'X' }), 422, 'VALIDATION_ERROR');
  await entered(id, { kind: 'taken-back', date: '2027-03-20', reference: 'ADV-4' });
  i = await one(id);
  assert.deepEqual([i.status, i.principal, i.closedOn, i.matured, i.standing.label], ['taken-back', '0.00', '2027-03-20', '1030205.48', 'Taken Back']);
  assert.deepEqual(await books(), { bank: '10030205.48', deposits: '0.00', shares: '0.00', interest: '-30205.48', dividends: '0.00' });
  no(await enter(id, { kind: 'interest', date: '2027-03-21', interest: '1.00', reference: 'X' }), 409, 'STATUS_CHANGED');
  const [placing] = await db.query("SELECT d.document_date, d.narration, d.period, d.status FROM documents d WHERE d.number = 'IV20260001' AND d.fund_id = ?", [w.funds.a]);
  assert.deepEqual({ ...placing }, { document_date: '2026-12-05', narration: 'Money market placement, 90 days, Harbour Trust Bank', period: '202612', status: 'posted' });
  await sound();
  ref.closed = id;
});

test('all of it is reversed, last to first, each whole, and the books are where they began', async () => {
  const id = ref.closed;
  no(await ada.post(`/api/investments/${id}/reversal`, { version: (await one(id)).version, eventId: (await one(id)).events[0].id, reason: 'Not the last' }), 409, 'NOT_THE_LAST');
  no(await ada.post(`/api/investments/${id}/reversal`, { version: (await one(id)).version, eventId: (await one(id)).can.reverse, reason: '' }), 422, 'VALIDATION_ERROR');
  ok(await reverse(id));
  no(await undo(id, ada), 403, 'SAME_PERSON');
  no(await ada.post(`/api/investments/${id}/reversal/reject`, { version: (await one(id)).version, reason: 'x' }), 403, 'SAME_PERSON');
  no(await ben.post(`/api/investments/${id}/reversal/approve`, { version: (await one(id)).version, open: '202612' }), 409, 'WHAT_IS_POSTED_CHANGED');
  ok(await ben.post(`/api/investments/${id}/reversal/reject`, { version: (await one(id)).version, reason: 'It is right' }));
  assert.equal((await one(id)).events.at(-1).refused.reason, 'It is right');
  const steps = [['599999.45', 'running'], ['1000000.00', 'running'], ['1000000.00', 'running'], ['1000000.00', 'running'], ['0.00', 'reversed']];
  for (const [principal, status] of steps) {
    await undone(id);
    const i = await one(id);
    assert.deepEqual([i.principal, i.status], [principal, status]);
    await sound();
  }
  assert.deepEqual(await books(), { bank: '10000000.00', deposits: '0.00', shares: '0.00', interest: '0.00', dividends: '0.00' });
  const i = await one(id);
  assert.deepEqual([i.can.reverse, i.can.enter, i.standing.label], [null, [], 'Reversed']);
  assert.equal(i.events.every((e) => e.status === 'reversed' && e.reversalDocument.number.startsWith('J2027')), true);
  no(await reverse(id), 409, 'NOTHING_TO_REVERSE');
});

test('rolled over whole with the interest, without it and in part; and each reversed', async () => {
  const start_ = await books();
  // the voucher is free again. A paper of February comes in March: posted on the first, and it says its date
  const id = await placed(money_({ date: '2027-02-10', due: '2027-05-11', amount: '2000000.00' }));
  const [d] = await db.query("SELECT document_date, narration FROM documents WHERE kind = 'investment' ORDER BY id DESC LIMIT 1");
  assert.deepEqual({ ...d }, { document_date: '2027-03-01', narration: 'Money market placement, 90 days, Harbour Trust Bank, dated 10/02/2027' });
  await openMonth('202705');
  const roll = { kind: 'rolled-over', date: '2027-05-11', newDue: '2027-11-07', newRate: '10.75', interest: '106027.40' };
  no(await enter(id, { ...roll, reference: 'MM-1' }), 422, 'VALIDATION_ERROR'); // the new voucher is the old one
  no(await enter(id, { ...roll, reference: 'MM-1-R', newDue: '2027-05-11' }), 422, 'VALIDATION_ERROR');

  const added = await entered(id, { ...roll, reference: 'MM-1-R', interestAdded: true });
  let n = await one(added.newId);
  assert.deepEqual([n.amount, n.principal, n.voucher, n.days, n.rate, n.parent.voucher, n.remark], ['2106027.40', '2106027.40', 'MM-1-R', 180, '10.75', 'MM-1', 'Rolled over from MM-1']);
  let i = await one(id);
  assert.deepEqual([i.status, i.principal, i.matured, i.receiving], ['rolled-over', '0.00', '2106027.40', '']);
  assert.deepEqual(await books(), { ...start_, bank: '8000000.00', deposits: '2106027.40', interest: '-106027.40' });
  await sound();

  // it is reversed from the old deposit, and only while nothing happened to the new one
  assert.match(n.can.blocked, /made by rolling over MM-1/);
  no(await ada.post(`/api/investments/${added.newId}/reversal`, { version: n.version, eventId: 1, reason: 'x' }), 409, 'NOT_THE_LAST');
  await entered(added.newId, { kind: 'interest', date: '2027-05-20', interest: '5.05', reference: 'ADV-9' });
  i = await one(id);
  no(await ada.post(`/api/investments/${id}/reversal`, { version: i.version, eventId: i.events.at(-1).id, reason: 'x' }), 409, 'NOT_THE_LAST');
  await undone(added.newId);
  await undone(id);
  n = await one(added.newId);
  assert.deepEqual([n.status, n.principal, (await one(id)).status, (await one(id)).principal], ['reversed', '0.00', 'running', '2000000.00']);
  assert.deepEqual(await books(), { ...start_, bank: '8000000.00', deposits: '2000000.00' });
  await sound();

  // the interest into the bank
  const paid = await entered(id, { ...roll, reference: 'MM-1-R', interestAdded: false });
  assert.equal((await one(paid.newId)).amount, '2000000.00');
  assert.deepEqual(await books(), { ...start_, bank: '8106027.40', deposits: '2000000.00', interest: '-106027.40' });
  await undone(id);

  // no interest at all: no money moved, so there is nothing to post, and nothing to reverse in the ledger
  const documentsBefore = (await db.query('SELECT COUNT(*) AS n FROM documents'))[0].n;
  const bare = await entered(id, { ...roll, reference: 'MM-1-R', interest: '' });
  assert.deepEqual([bare.number, (await one(bare.newId)).principal], [null, '2000000.00']);
  await undone(id);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM documents'))[0].n, documentsBefore);
  assert.deepEqual(await books(), { ...start_, bank: '8000000.00', deposits: '2000000.00' });

  // 1,250,000.25 goes on with its interest, 749,999.75 comes back
  const part = await entered(id, { ...roll, reference: 'MM-1-P', amount: '1250000.25', interestAdded: true });
  assert.equal((await one(part.newId)).amount, '1356027.65');
  assert.deepEqual(await books(), { ...start_, bank: '8749999.75', deposits: '1356027.65', interest: '-106027.40' });
  await sound();
  // and the new one can be rolled over and taken back in its turn, then all of it unwound
  await entered(part.newId, { kind: 'taken-back', date: '2027-05-25', interest: '0.35', reference: 'ADV-10' });
  assert.deepEqual(await books(), { ...start_, bank: '10106027.75', deposits: '0.00', interest: '-106027.75' });
  await undone(part.newId);
  await undone(id);
  await undone(id);
  assert.deepEqual(await books(), start_);
  await sound();
});

test('shares of one company bought twice, and a dividend; the Stock List adds them up', async () => {
  const start_ = await books();
  await openMonth('202706');
  const first = await placed(shares({ date: '2027-06-03', registrarId: ref.bank, cheque: '000451' }));
  const second = await placed(shares({ date: '2027-06-09', voucher: 'SH-2', units: '1250', amount: '131250.75' }));
  await entered(second, { kind: 'dividend', date: '2027-06-20', interest: '84000.05', reference: 'DIV-1' });
  no(await enter(second, { kind: 'taken-back', date: '2027-06-20', reference: 'X' }), 422, 'VALIDATION_ERROR');
  assert.deepEqual(await books(), { ...start_, bank: '9452749.30', shares: '631250.75', dividends: '-84000.05' });
  const [s] = ok(await ada.get('/api/investments/stocks'));
  assert.deepEqual([s.code, s.units, s.cost, s.holdings], ['DEMCEM', 6250, '631250.75', 2]);
  const i = await one(first);
  assert.deepEqual([i.standing.label, i.registrar, i.compare, i.can.enter], ['Held', 'Harbour Trust Bank', null, ['dividend']]);
  await sound();
  // a company that is not active is not bought, and what is held of it stays
  ok(await ada.put(`/api/investments/stocks/${ref.stock}`, { name: 'Demo Cement', active: false }));
  no(await ada.post('/api/investments', shares({ date: '2027-06-10', voucher: 'SH-3' })), 422, 'VALIDATION_ERROR');
  ok(await ada.put(`/api/investments/stocks/${ref.stock}`, { name: 'Demo Cement Plc', active: true }));
  no(await ada.post('/api/investments/stocks', { code: 'DEMCEM', name: 'Again' }), 422, 'VALIDATION_ERROR');
  await undone(second);
  await undone(second);
  await undone(first);
  assert.deepEqual(await books(), start_);
  await sound();
});

test('approved twice at once, and by two people at once: posted once', async () => {
  const id = await place(money_({ date: '2027-06-05', due: '2027-09-05', voucher: 'MM-2' }));
  const i = await one(id, ben);
  const body = { version: i.version, seen: i.posts.seen };
  const all = await Promise.all([ben, ben, cal, cal, ben, cal].map((who) => who.post(`/api/investments/${id}/approve`, body)));
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409]);
  assert.equal(await bal(acc.deposits), '1000000.00');
  // two events entered at once: one of them waits
  const { version } = await one(id);
  const event = { version, kind: 'interest', date: '2027-06-10', interest: '1.01', bankAccountId: w.acc.bankA };
  const two = await Promise.all([ada, cal, ada, cal].map((who, n) => who.post(`/api/investments/${id}/events`, { ...event, reference: `A${n}` })));
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409, 409, 409]);
  ok(await ben.post(`/api/investments/${id}/reject`, { version: (await one(id)).version, reason: 'Again' }));
  // one voucher typed by two people at once is kept once
  const same = await Promise.all([ada, cal, ben].map((who) => who.post('/api/investments', money_({ date: '2027-06-05', due: '2027-09-05', voucher: 'MM-3', amount: '1.00' }))));
  assert.deepEqual(same.map((r) => r.status).filter((s) => s === 201).length, 1);
  // a reversal approved at once is posted once
  ok(await reverse(id));
  const r = await one(id, ben);
  const undos = await Promise.all([ben, cal, ben, cal].map((who) => who.post(`/api/investments/${id}/reversal/approve`, { version: r.version, open: r.openMonth })));
  assert.deepEqual(undos.map((x) => x.status).sort(), [200, 409, 409, 409]);
  assert.equal(await bal(acc.deposits), '0.00');
  await sound();
});

test('two placings that the bank account can pay one of: the second is refused, however close they come', async () => {
  const have = await bal(w.acc.bankA);
  const ids = [];
  for (const voucher of ['MM-A', 'MM-B', 'MM-C']) ids.push(await place(money_({ date: '2027-06-05', due: '2027-09-05', voucher, amount: '6000000.00' })));
  const seen = await Promise.all(ids.map((id) => one(id, ben)));
  const all = await Promise.all(ids.map((id, n) => [ben, cal, ben][n].post(`/api/investments/${id}/approve`, { version: seen[n].version, seen: seen[n].posts.seen })));
  assert.deepEqual(all.map((r) => (r.status === 200 ? 200 : r.body.error.code)).sort(), [200, 'NOT_ENOUGH_IN_BANK', 'NOT_ENOUGH_IN_BANK']);
  for (const [n, id] of ids.entries()) if (all[n].status === 200) await undone(id); else ok(await ben.post(`/api/investments/${id}/reject`, { version: (await one(id)).version, reason: 'Not enough' }));
  assert.equal(await bal(w.acc.bankA), have);
  await sound();
});

test('a new deposit is entered on while the roll over that made it is being reversed: one of the two, never both', async () => {
  for (let round = 0; round < 6; round += 1) {
    const id = await placed(money_({ date: '2027-06-05', due: '2027-06-06', voucher: `MM-X${round}`, amount: '1000.00' }));
    const { newId } = await entered(id, { kind: 'rolled-over', date: '2027-06-06', newDue: '2027-09-06', newRate: '9', interest: '1.00', interestAdded: true, reference: `MM-Y${round}` });
    ok(await enter(newId, { kind: 'interest', date: '2027-06-07', interest: '2.00', reference: 'A' }), 201);
    const child = await one(newId, cal);
    no(await reverse(id).then(async (r) => (r.status === 409 && r.body.error.code === 'NOTHING_TO_REVERSE' ? r : r)), 409, 'NOT_THE_LAST');
    ok(await cal.post(`/api/investments/${newId}/reject`, { version: child.version, reason: 'x' }));
    ok(await reverse(id));
    const [i, n] = [await one(id, ben), await one(newId, cal)];
    const [undoing, entering] = await Promise.all([
      ben.post(`/api/investments/${id}/reversal/approve`, { version: i.version, open: i.openMonth }),
      cal.post(`/api/investments/${newId}/events`, { version: n.version, kind: 'interest', date: '2027-06-07', interest: '2.00', reference: 'B', bankAccountId: w.acc.bankA }),
    ]);
    assert.notEqual(undoing.status === 200, entering.status === 201, JSON.stringify([undoing.body, entering.body]));
    if (undoing.status !== 200) {
      ok(await ben.post(`/api/investments/${newId}/reject`, { version: (await one(newId)).version, reason: 'x' }));
      ok(await undo(id));
    }
    await undone(id);
    await sound();
  }
});

test('a month closed between the entry and the approval: the person looks again, and it goes into the open one', async () => {
  const id = await place(money_({ date: '2027-06-28', due: '2027-09-28', voucher: 'MM-4', amount: '500.05' }));
  const i = await one(id, ben);
  await openMonth('202707');
  no(await ben.post(`/api/investments/${id}/approve`, { version: i.version, seen: i.posts.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  const now = await one(id, ben);
  assert.deepEqual([now.posts.date, now.posts.late, now.posts.month], ['2027-07-01', true, 'July 2027']);
  ok(await approve(id));
  // with no month open at all, nothing is posted and nothing breaks
  ok(await enter(id, { kind: 'interest', date: '2027-07-05', interest: '0.01', reference: 'K' }), 201);
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202707'", [w.funds.a]);
  const { rows: [row] } = { rows: await db.query('SELECT version FROM investments WHERE id = ?', [id]) };
  const res = await ben.post(`/api/investments/${id}/approve`, { version: row.version, seen: 'none:1' });
  assert.ok(res.status >= 400 && res.status < 500, JSON.stringify(res.body));
  await openMonth('202707');
  ok(await approve(id));
  assert.equal(await bal(w.acc.income), '-0.01');
  // a reversal is never dated before what it reverses, though today is earlier
  today = '2027-07-02';
  await undone(id);
  const e = (await one(id)).events.at(-1);
  assert.deepEqual([e.document.date, e.reversalDocument.date], ['2027-07-05', '2027-07-05']);
  await undone(id);
  today = '2027-07-28';
  await sound();
});

test('new accounts leave what stands where it is, and what comes after goes to the new ones', async () => {
  const id = await placed(money_({ date: '2027-07-05', due: '2027-10-05', voucher: 'MM-5', amount: '700.00' }));
  const other = (await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 9, '1210-0009', 'Deposits, new')", [ref.main])).insertId;
  const before = await one(id, ben);
  ok(await enter(id, { kind: 'taken-back', date: '2027-07-06', amount: '100.00', interest: '1.00', reference: 'T' }), 201);
  const seen = (await one(id, ben)).posts.seen;
  const set = ok(await ada.post('/api/investments/accounts', { deposit: other, share: acc.shares, interest: w.acc.other, dividend: acc.dividends }), 201);
  ok(await ben.post(`/api/investments/accounts/${set.id}/approve`));
  assert.equal(before.account.code, '1210-0001');
  no(await ben.post(`/api/investments/${id}/approve`, { version: (await one(id)).version, seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  ok(await approve(id));
  assert.deepEqual([await bal(acc.deposits), await bal(w.acc.other), await bal(other)], ['600.00', '-1.00', '0.00']);
  const roll = await entered(id, { kind: 'rolled-over', date: '2027-07-07', newDue: '2027-10-07', newRate: '9', reference: 'MM-5R' });
  assert.equal((await one(roll.newId)).account.code, '1210-0001', 'a rolled deposit stays where it was');
  const fresh = await placed(money_({ date: '2027-07-08', due: '2027-10-08', voucher: 'MM-6', amount: '50.00' }));
  assert.deepEqual([(await one(fresh)).account.code, await bal(other)], ['1210-0009', '50.00']);
  await sound();
  // an account in use for investments stays active, in the chart too
  const chart = await ada.put(`/api/chart/accounts/${acc.deposits}`, { name: 'Deposits', active: false });
  assert.equal(chart.status, 409, JSON.stringify(chart.body));
  assert.match(chart.body.error.message, /investments of Alpha Fund/);
  await undone(fresh);
  await undone(id);
  await undone(id);
  await undone(id);
  await sound();
});

test('what a journal puts on the investment account by hand is named, on the page and by the script', async () => {
  const made = ok(await ada.post('/api/documents', { kind: 'journal', date: '2027-07-10', reference: 'BY-HAND', narration: 'Past the register', send: true, lines: [{ accountId: acc.deposits, debit: '12.34' }, { accountId: w.acc.bankA, credit: '12.34' }] }), 201);
  ok(await ben.post(`/api/documents/${made.id}/approve`, { version: made.version }));
  const c = ok(await ada.get('/api/investments/overview')).check;
  assert.deepEqual([c.agrees, c.differences.map((d) => [d.fund, d.code, d.register, d.ledger, d.difference])], [false, [['Alpha Fund', '1210-0001', '0.00', '12.34', '12.34']]]);
  // brought in, it agrees again
  const brought = await ledger.transaction((tx) => work.bringIn(tx, w.people.enter, { fundId: w.funds.a, kind: 'money', voucher: 'OLD-1', bankId: ref.bank, date: '2026-10-01', due: '2027-10-01', rate: '10', amount: '12.34' }));
  // the accounts of the fund were changed since, so it stands on the new one: both are named
  assert.equal(ok(await ada.get('/api/investments/check')).differences.length, 2);
  await db.query('UPDATE investments SET account_id = ? WHERE id = ?', [acc.deposits, brought.id]);
  await sound();
  const i = await one(brought.id);
  assert.deepEqual([i.origin, i.events.length, i.can.reverse, i.can.enter.length, i.standing.label], ['brought', 0, null, 3, 'Running']);
  no(await reverse(brought.id), 409, 'NOTHING_TO_REVERSE');
  // the story of an investment against what stands of it
  await db.query('UPDATE investments SET principal = 12.00 WHERE id = ?', [brought.id]);
  const told = ok(await ada.get('/api/investments/check')).differences.map((d) => d.says);
  assert.ok(told.some((s) => /OLD-1: 12.00 stands, and what happened to it comes to 12.34/.test(s)), told.join('\n'));
  await db.query('UPDATE investments SET principal = 12.34 WHERE id = ?', [brought.id]);
  await entered(brought.id, { kind: 'taken-back', date: '2027-07-11', reference: 'BACK' });
  await sound();
});

test('an investment’s document says where it came from, prints its voucher, and is not reversed past the register', async () => {
  const id = await placed(money_({ date: '2027-07-12', due: '2027-08-12', voucher: 'MM-7', amount: '800.00' }));
  const doc = (await one(id)).events[0].document;
  assert.equal(ok(await ada.get(`/api/investments/documents/${doc.id}`)).voucher, 'MM-7');
  const d = ok(await ada.get(`/api/documents/${doc.id}`));
  assert.deepEqual([d.kind, d.canReverse, d.canEdit], ['investment', false, false]);
  no(await ada.post(`/api/documents/${doc.id}/reverse`, { version: d.version, date: '2027-07-20', reason: 'x' }), 409, 'NOT_FROM_HERE');
  const pdf = await ada.get(`/api/documents/${doc.id}/print`);
  assert.deepEqual([pdf.status, pdf.body.subarray(0, 4).toString()], [200, '%PDF']);
  ref.last = id;
});

test('the list, its figures, its filters, the printout and the Excel file are of the same rows', async () => {
  await placed(shares({ date: '2027-07-13', voucher: 'SH-9' }));
  const due = await placed(money_({ date: '2027-07-13', due: '2027-08-28', voucher: 'MM-8', amount: '900.10' }));
  await place(money_({ date: '2027-07-14', due: '2027-08-28', voucher: 'MM-9', amount: '10.00' }));
  const get = async (q) => (await ada.get(`/api/investments?${q}`)).body;
  // today is 28/07/2027: 12/08 is in 15 days, 28/08 in 31
  assert.deepEqual((await get('tab=running')).data.map((r) => [r.voucher, r.standing.label]), [['MM-7', 'Due Soon'], ['MM-8', 'Running'], ['SH-9', 'Held']]);
  assert.deepEqual((await get('tab=due')).data.map((r) => r.voucher), ['MM-7']);
  today = '2027-07-29';
  assert.deepEqual((await get('tab=due')).data.map((r) => r.voucher), ['MM-7', 'MM-8']);
  assert.deepEqual((await get('tab=waiting')).data.map((r) => r.voucher), ['MM-9', 'MM-3']);
  assert.deepEqual((await get('tab=running&kind=shares')).data.map((r) => r.voucher), ['SH-9']);
  assert.deepEqual((await get('tab=all&from=2027-07-12&to=2027-07-13')).data.map((r) => r.voucher), ['MM-8', 'SH-9', 'MM-7']);
  assert.deepEqual((await get('tab=all&q=demo%20cem&from=2027-07-01')).data.map((r) => r.voucher), ['SH-9']);
  assert.equal((await ada.get('/api/investments?from=2027-07-13&to=2027-07-12')).status, 422);
  const o = ok(await ada.get('/api/investments/overview'));
  assert.deepEqual([o.deposits, o.shares, o.due], [{ count: 2, amount: '1700.10' }, { count: 1, amount: '500000.00' }, { count: 2, amount: '1700.10', within: 30 }]);
  assert.deepEqual([o.waitingCount, o.income, o.check.agrees], [2, '0.00', true]);
  const pdf = await ada.get('/api/investments/print?tab=running');
  assert.deepEqual([pdf.status, pdf.type.split(';')[0], pdf.body.subarray(0, 4).toString()], [200, 'application/pdf', '%PDF']);
  const sheet = async (q) => { const r = await ada.get(`/api/investments/${q}`); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(r.body); const rows = []; wb.worksheets[0].eachRow((row) => rows.push(row.values.slice(1).map((v) => v ?? ''))); return rows; };
  const rows = await sheet('excel?tab=running');
  const at = rows.findIndex((r) => r[0] === 'Investment Type');
  assert.deepEqual(rows.slice(at + 1).map((r) => [r[8] || r[0], r[4], r[5]]), [['MM-7', 800, 800], ['MM-8', 900.1, 900.1], ['SH-9', 500000, 500000], ['Total', '', 501700.1]]);
  assert.ok(rows.some((r) => /Fund: Alpha Fund/.test(r[0])) && rows.some((r) => /Shows: Outstanding Investment/.test(r[0])));
  const stocks = await sheet('stocks/excel');
  assert.deepEqual(stocks.at(-1).filter(Boolean), ['Total', 500000]);
  assert.equal((await ada.get('/api/investments/stocks/print')).body.subarray(0, 4).toString(), '%PDF');
  // the dashboard names what is due and what waits, to those who may see investments
  const dash = ok(await ada.get('/api/dashboard'));
  assert.deepEqual([dash.investments.total, dash.investments.rows.map((r) => r.voucher)], [2, ['MM-7', 'MM-8']]);
  assert.ok(dash.figures.waiting.some((x) => x.href === `investments/${(o.waiting[0]).id}`));
  // where the figure Waiting for Approval opens: the register, until a document waits beside it; then both are named
  const register = { name: 'Investments', href: 'investments?tab=waiting', count: 2 };
  assert.deepEqual([dash.figures.waitingCount, dash.figures.waitingIn], [2, [register]]);
  const journal = ok(await ada.post('/api/documents', { kind: 'journal', date: today, reference: 'J-1', narration: 'Beside the register', requestKey: 'investments-dashboard-1', send: true,
    lines: [{ accountId: w.acc.income, debit: '1.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '1.00' }] }), 201);
  const papers = { name: 'Documents', href: 'accounts/documents?status=waiting', count: 1 };
  const both = ok(await ada.get('/api/dashboard')).figures;
  assert.deepEqual([both.waitingCount, both.waitingIn], [3, [papers, register]]);
  const eve = await app.person({ username: 'eve', fund: w.funds.a, may: EVERY.filter((p) => !p.startsWith('investments.')) });
  const hers = ok(await eve.get('/api/dashboard'));
  assert.ok(!hers.investments && !hers.figures.waiting.some((x) => /^investments/.test(x.href || '')));
  assert.deepEqual(hers.figures.waitingIn, [papers]); // and whoever may not see the register is sent to the documents
  ok(await ben.post(`/api/documents/${journal.id}/reject`, { version: journal.version, reason: 'Only to see it wait' }));
  today = '2027-07-28';
  ref.due = due;
});

test('one fund never shows another’s, and all funds together is for whoever may work in every one', async () => {
  const beta = await ada.as(w.funds.b);
  const betaBen = await ben.as(w.funds.b);
  for (const url of [`/api/investments/${ref.last}`]) no(await beta.get(url), 404, 'NOT_FOUND');
  no(await beta.post(`/api/investments/${ref.last}/events`, { version: 1, kind: 'interest' }), 404, 'NOT_FOUND');
  assert.equal((await beta.get(`/api/investments?tab=all&fundId=${w.funds.a}`)).body.meta.total, 0);
  const { id } = ok(await beta.post('/api/investments/accounts', { deposit: acc.deposits, share: acc.shares, interest: w.acc.income, dividend: acc.dividends }), 201);
  no(await ben.post(`/api/investments/accounts/${id}/approve`), 404, 'NOT_FOUND');
  ok(await betaBen.post(`/api/investments/accounts/${id}/approve`));
  // the two funds share the account, and each has its own balance on it
  const own = ok(await beta.post('/api/investments', money_({ voucher: 'BM-1', amount: '33.33', bankAccountId: w.acc.bankB })), 201).id;
  const i = ok(await betaBen.get(`/api/investments/${own}`));
  ok(await betaBen.post(`/api/investments/${own}/approve`, { version: i.version, seen: i.posts.seen }));
  assert.equal(await bal(acc.deposits, w.funds.b), '33.33');
  const all = (await ada.get('/api/investments?tab=running&funds=all')).body;
  assert.deepEqual(all.data.map((r) => [r.voucher, r.fund]).sort(), [['BM-1', 'Beta Fund'], ['MM-7', 'Alpha Fund'], ['MM-8', 'Alpha Fund'], ['SH-9', 'Alpha Fund']]);
  assert.equal(ok(await ada.get('/api/investments/overview?funds=all')).deposits.amount, '1733.43');
  assert.equal((await ada.get('/api/investments/print?funds=all&tab=all')).status, 200);
  assert.equal((await ada.get('/api/investments?funds=2')).status, 422);
  await sound();
});

test('the trial balance and the balance sheet agree after all of it', async () => {
  for (const fundId of [w.funds.a, w.funds.b]) assert.deepEqual(await ledger.trialAgrees(fundId, fundId === w.funds.a ? '202707' : '202612'), { agrees: true, difference: '0.00' });
  const sheet = ok(await ada.get('/api/reports/balance-sheet?funds=all'));
  assert.equal(sheet.balances, true, JSON.stringify(sheet.difference));
  const { problems } = await ledger.check({});
  assert.deepEqual(problems, []);
  // every posting is one document, one source key; a reversed one's key is free
  const [n] = await db.query("SELECT SUM(e.status = 'posted' AND e.document_id IS NOT NULL) AS standing FROM investment_events e");
  const [k] = await db.query("SELECT COUNT(*) AS n FROM ledger_source_keys WHERE source_key LIKE 'investment:%'");
  assert.equal(Number.parseInt(n.standing, 10), k.n);
});
