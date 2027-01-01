'use strict';

/*
 * Opening balances worked out from payroll's history, once they wait on Open Balance (src/modules/opening/opening.history.js): what the
 * office adds and the fund's own balance that follows, newer figures in their place, who may not approve, and the loans that come into
 * the register with the approval. The load itself is tests/db/opening-load.test.js. Figures by hand.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('openhist');
const { start, EVERY } = require('./api');
const history = require('../../src/modules/opening/opening.history');
const ledger = require('../../src/modules/ledger/ledger.api');
const loansApi = require('../../src/modules/loans/loans.api');
const loansService = require('../../src/modules/loans/loans.service');

const { db } = h;
let w; let app; let ada; let ben; let cal; let fund; let typeId; let held;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => { assert.equal(r.status, status, JSON.stringify(r.body)); if (code) assert.equal(r.body.error.code, code); return r.body.error; };
const one = async (sql, params = []) => (await db.query(sql, params))[0];
const state = async (who = ada, page = 1) => ok(await who.get(`/api/opening?page=${page}`));
const bring = (over = {}) => ledger.transaction((tx) => history.bring(tx, w.people.enter, { fund, name: 'Payroll’s history to November 2026', hash: 'a'.repeat(64), ...FIGURES(), ...over }));
/** Three contributions, 250,000.00 in all, two members owing 85,166.69, and 12,000.50 that is nobody's. */
const FIGURES = () => ({
  rows: [
    { type: 'contribution', memberId: 1, amount: 10000000n }, { type: 'contribution', memberId: 2, amount: 9000000n }, { type: 'contribution', memberId: 3, amount: 6000000n },
    { type: 'loan', memberId: 2, amount: 4666669n }, { type: 'loan', memberId: 4, amount: 3850000n },
  ],
  loans: [
    { memberId: 2, typeId, number: 'TT1001OLD', amount: '100000.00', rate: '12.0000', months: 24, owed: '46666.69', effectiveOn: '2025-09-01', firstPeriod: '202510', batch: 'B40', remarks: 'Old register' },
    { memberId: 4, typeId, amount: '45000.00', rate: '12.0000', months: 24, owed: '14700.00', effectiveOn: '2025-01-01', firstPeriod: '202501' },
    { memberId: 4, typeId, amount: '25500.00', rate: '12.0000', months: 24, owed: '23800.00', effectiveOn: '2025-01-01', firstPeriod: '202501' },
  ],
  unnamed: { accountId: held, amount: 1200050n },
});

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: ['accounts.opening:view'] });
  typeId = (await db.query("INSERT INTO loan_types (code, name, months, fund_id, pay_codes) VALUES ('10', 'Welfare Loan', 24, ?, 'PL306')", [w.funds.a])).insertId;
  held = (await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 9, '3010-0009', 'Contributions With No Member')", [w.mains.surplus])).insertId;
  fund = { id: w.funds.a, code: 'ALP', period: '202612', surplusId: w.acc.surplus };
});
test.after(async () => { await app.stop(); await h.drop(); });

test('a batch waits: the fund’s own balance is what is left, and it is shown part by part', async () => {
  assert.equal((await bring()).done, 'added');
  const s = await state();
  // 250,000.00 + 12,000.50 owed to people against 85,166.69 they owe: 176,833.81 short, so the fund's own balance is a debit
  assert.deepEqual([s.status, s.total, s.count, s.own, s.hand, s.version], ['waiting', '262000.50', 7, false, false, 2]);
  assert.deepEqual(s.worked, {
    contributions: { count: 3, amount: '250000.00' }, loans: { count: 2, amount: '85166.69', loans: 3 }, unnamed: '12000.50', office: { debit: { count: 0, amount: '0.00' }, credit: { count: 0, amount: '0.00' } },
    own: { amount: '176833.81', side: 'debit' },
  });
  // what a person has to look at comes first
  assert.deepEqual(s.lines.slice(0, 3).map((l) => [l.code, l.debit, l.credit, l.part]), [['3010-0001', '176833.81', '', 'own'], ['3010-0009', '', '12000.50', 'unnamed'], ['2110-TT/1000', '', '100000.00', undefined]]);
  // nothing is in the books or in the loan register
  assert.equal((await one('SELECT COUNT(*) AS n FROM loans')).n + (await one('SELECT COUNT(*) AS n FROM journal_entries')).n, 0);
  assert.equal((await bring()).done, 'here');
  assert.equal((await state()).version, 2);
});

test('the office adds its bank and takes a line out again, and the fund’s own balance follows each time', async () => {
  let { version } = await state();
  const put = (body, who = ada) => who.post('/api/opening/lines', { version, ...body });
  no(await put({ accountId: w.acc.bankA, side: 'debit', amount: '1' }, cal), 403);
  const wrong = async (body, field) => assert.ok(no(await put(body), 422, 'VALIDATION_ERROR').fields[field], JSON.stringify(body));
  await wrong({ accountId: w.acc.bankA, side: 'left', amount: '5' }, 'side');
  await wrong({ accountId: w.acc.bankA, side: 'debit', amount: '5.001' }, 'amount');
  await wrong({ accountId: w.acc.bankA, side: 'debit', amount: '-5' }, 'amount');
  await wrong({ side: 'debit', amount: '5' }, 'account');
  await wrong({ accountId: w.acc.bankB, side: 'debit', amount: '5' }, 'account'); // another fund's
  await wrong({ accountId: w.acc.surplus, side: 'debit', amount: '5' }, 'account'); // it is worked out
  await wrong({ accountId: held, side: 'credit', amount: '5' }, 'account'); // there already
  await wrong({ accountId: (await one('SELECT id FROM accounts WHERE member_id = 1')).id, side: 'credit', amount: '5' }, 'account'); // a member's own

  ok(await put({ accountId: w.acc.bankA, side: 'debit', amount: '300,000.25' }), 201);
  no(await put({ accountId: w.acc.stationery, side: 'debit', amount: '1' }), 409, 'STATUS_CHANGED'); // as it was before
  let s = await state();
  version = s.version;
  // 85,166.69 + 300,000.25 = 385,166.94 against 262,000.50: 123,166.44 is the fund's own
  assert.deepEqual([s.total, s.worked.own, s.worked.office.debit, s.hand], ['385166.94', { amount: '123166.44', side: 'credit' }, { count: 1, amount: '300000.25' }, true]);
  ok(await put({ accountId: w.acc.other, side: 'credit', amount: '123166.44' }), 201);
  s = await state();
  version = s.version;
  assert.deepEqual([s.total, s.worked.own.amount, s.lines.some((l) => l.part === 'own')], ['385166.94', '0.00', false]); // nothing is left: no line
  const line = s.lines.find((l) => l.credit === '123166.44');
  no(await ada.del(`/api/opening/lines/${line.officeId + 1000}`, { version }), 404);
  ok(await ada.del(`/api/opening/lines/${line.officeId}`, { version }));
  s = await state();
  assert.deepEqual(s.worked.own, { amount: '123166.44', side: 'credit' });
  assert.deepEqual(ok(await ada.get('/api/opening/accounts?q=bank')).rows.map((a) => a.code), ['1010-0001', '5010-0002']);
});

test('newer figures take the place of those that wait, and what the office added stays', async () => {
  const figures = FIGURES();
  figures.rows[0].amount = 11000000n;
  figures.rows.push({ type: 'contribution', memberId: 5, amount: 100n });
  figures.loans.pop();
  figures.rows[4].amount = 1470000n;
  const r = await bring({ ...figures, hash: 'b'.repeat(64), name: 'Payroll’s history, newer' });
  assert.equal(r.done, 'replaced');
  const s = await state();
  // debits 46,666.69 + 14,700.00 + 300,000.25 = 361,366.94; credits 260,001.00 + 12,000.50 = 272,001.50
  assert.deepEqual([s.file, s.worked.contributions, s.worked.loans, s.worked.own, s.total], ['Payroll’s history, newer', { count: 4, amount: '260001.00' }, { count: 2, amount: '61366.69', loans: 2 }, { amount: '89365.44', side: 'credit' }, '361366.94']);
  assert.deepEqual([(await one('SELECT COUNT(*) AS n FROM opening_loans')).n, s.lines.filter((l) => l.officeId).length], [2, 1]);
});

test('whoever entered it or added to it does not approve it; the approval posts it once and the loans come into the register', async () => {
  const s = await state(ben);
  no(await ada.post('/api/opening/approve', { version: s.version }), 403, 'SAME_PERSON'); // she added the bank
  no(await ben.post('/api/opening/approve', {}), 409, 'STATUS_CHANGED');
  no(await ben.post('/api/opening/approve', { version: s.version - 1 }), 409, 'STATUS_CHANGED');
  const both = await Promise.all([1, 2].map(() => ben.post('/api/opening/approve', { version: s.version })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);

  const loans = await db.query('SELECT application_number, member_id, amount, total, monthly, owed, status, origin, paid_on, first_period, brought_period, batch, entered_by, decided_by FROM loans ORDER BY id');
  const common = { status: 'paid', origin: 'brought', brought_period: '202612', entered_by: w.people.enter.userId, decided_by: ben.userId };
  assert.deepEqual(loans, [
    { application_number: 'TT1001OLD', member_id: 2, amount: '100000.00', total: '112000.00', monthly: '4666.67', owed: '46666.69', paid_on: '2025-09-01', first_period: '202510', batch: 'B40', ...common },
    { application_number: 'TT100310202501', member_id: 4, amount: '45000.00', total: '50400.00', monthly: '2100.00', owed: '14700.00', paid_on: '2025-01-01', first_period: '202501', batch: '', ...common },
  ]);
  assert.deepEqual((await loansService.check()).differences, []);
  assert.deepEqual((await ledger.check({ fundId: w.funds.a })).problems, []);
  const now = await state();
  assert.deepEqual([now.status, now.total], ['loaded', '361366.94']);
  const held1 = async (type, memberId) => ledger.balance({ fundId: w.funds.a, accountId: await ledger.findMemberAccount({ fundId: w.funds.a, memberId, type }) });
  assert.deepEqual([await held1('contribution', 1), await held1('loan', 2), await held1('loan', 4), await ledger.balance({ fundId: w.funds.a, accountId: held })], ['-110000.00', '46666.69', '14700.00', '-12000.50']);
  // once they are in the books nothing changes them
  assert.equal((await bring({ hash: 'c'.repeat(64) })).done, 'loaded');
  no(await ada.post('/api/opening/lines', { accountId: w.acc.stationery, side: 'debit', amount: '1', version: s.version }), 409, 'STATUS_CHANGED');
});

test('a batch that is rejected leaves no loan; an uploaded file is not replaced; many loans come at once with numbers of their own', async () => {
  const beta = { id: w.funds.b, code: 'BET', period: '202612', surplusId: w.acc.surplus };
  const betaType = (await db.query("INSERT INTO loan_types (code, name, months, fund_id, pay_codes) VALUES ('20', 'Car Loan', 24, ?, 'PL311')", [w.funds.b])).insertId;
  const loan = (memberId) => ({ memberId, typeId: betaType, amount: '24000.00', rate: '0.0000', months: 24, owed: '1000.00', effectiveOn: '2025-01-01', firstPeriod: '202501' });
  const figures = { fund: beta, rows: [{ type: 'loan', memberId: 7, amount: 100000n }], loans: [loan(7)], unnamed: null };
  await bring(figures);
  const [bea, bob] = [await ada.as(w.funds.b), await ben.as(w.funds.b)];
  ok(await bob.post('/api/opening/reject', { reason: 'Not yet' }));
  assert.equal((await one('SELECT COUNT(*) AS n FROM loans WHERE fund_id = ?', [w.funds.b])).n, 0);
  assert.equal((await bring(figures)).done, 'added'); // rejected, so the same figures may come again
  ok(await bob.post('/api/opening/reject', { reason: 'The office has a file' }));
  const excel = require('../../src/shared/excel'); // eslint-disable-line global-require
  const columns = [{ key: 'account', header: 'Account Number' }, { key: 'debit', header: 'Debit' }, { key: 'credit', header: 'Credit' }];
  ok(await bea.file('/api/opening', await excel.buildListWorkbook('Opening Balances', columns, [{ account: '1010-0002', debit: '5.00', credit: '' }, { account: '3010-0001', debit: '', credit: '5.00' }])), 201);
  assert.equal((await bring(figures)).done, 'file');
  const s = ok(await bea.get('/api/opening'));
  assert.deepEqual([s.version, s.worked], [undefined, undefined]);
  no(await bea.post('/api/opening/lines', { accountId: w.acc.bankB, side: 'debit', amount: '1', version: 1 }), 409, 'STATUS_CHANGED');
  ok(await bob.post('/api/opening/approve')); // a file, as before

  const made = await ledger.transaction((tx) => loansApi.bringInAll(tx, w.people.enter, [loan(8), loan(8), { ...loan(9), number: 'TT1001OLD' }, { ...loan(9), number: 'MINE' }, { ...loan(9), number: 'mine' }]));
  assert.deepEqual(made.map((m) => m.number), ['TT100720202501', 'TT100720202501-2', 'TT100820202501', 'MINE', 'TT100820202501-2']);
  assert.ok(made.every((m) => m.id > 0));
});
