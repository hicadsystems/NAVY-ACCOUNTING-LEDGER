'use strict';

/*
 * A year with investments and payroll in it, closed. Everything through its own page, figures by hand.
 *
 *   Dec  1  bank 1,000,000.00 Dr, surplus 1,000,000.00 Cr
 *        5  a deposit of 400,000.00 is placed: deposits 400,000.00 Dr, bank 400,000.00 Cr
 *       31  it brings interest of 4,027.40: bank Dr, interest received Cr
 *       28  payroll of class 3: trustee 2,750.50 Dr, members 1, 2 and 3: 1,000.00, 1,000.00 and 750.50 Cr
 *       20  stationery 1,500.15 Dr, bank Cr
 *   Income 4,027.40, expenses 1,500.15, surplus 2,527.25. The Surplus Account after it: 1,002,527.25
 *   Deposits, the trustee account and what members gave go on: nothing is written for them
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('yearwhole', { payroll: true });
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const investments = require('../../src/modules/investments/investments.service');

clock.today = () => '2026-12-31';
const { db, payroll: p } = h;
const M = '202612';
let w;
let app;
let ada;
let ben;
let deposits;
const ok = (r) => { assert.ok(r.status < 300, `${r.status} ${JSON.stringify(r.body).slice(0, 500)}`); return r.body.data; };
const bal = (accountId, upTo) => ledger.balance({ fundId: w.funds.a, accountId, upTo });

test.before(async () => {
  await h.create();
  w = await h.world({ members: 3 });
  await p.make({ people: 3, awkward: false, classes: true });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
  await db.query("UPDATE members SET rank_id = 1, class_code = '3'");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', 1, 'x' FROM members");
  await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.a]);
  const main = (await db.query("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) SELECT '1210', 'Investments', 'Assets', balance_sheet_line_id FROM main_accounts WHERE id = ?", [w.mains.bank])).insertId;
  deposits = (await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 1, '1210-0001', 'Deposits')", [main])).insertId;
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  for (const c of ['2', '3', '4', '5', '6']) await p.months('says', c, { PR401: 'No' });
  await p.months('bt05', '3', { year: 2026, month: 12, previous: 12 });
  await p.months('publish', { classCode: '3', period: M, staff: 3, net: '30000.00' });
  await p.months('history', '3', M, [['TT/1000', '1000.00'], ['TT/1001', '1000.00'], ['TT/1002', '750.50']].flatMap(([number, amount]) => [{ number, code: 'PR401', amount }, { number, code: 'PY01', amount: '10000.00' }]));
});
test.after(async () => { await app.stop(); await h.drop(); });

const post = (date, key, lines) => ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
  fundId: w.funds.a, date, kind: 'journal', reference: 'R', narration: key, sourceKey: `w:${key}`, enteredBy: w.people.enter.userId,
  lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit: debit || '0.00', credit: credit || '0.00' })),
}));

test('the year’s work: a deposit and its interest, a payroll month, an expense', async () => {
  const { acc } = w;
  await post('2026-12-01', 'start', [[acc.bankA, '1000000.00'], [acc.surplus, null, '1000000.00']]);
  await post('2026-12-20', 'paper', [[acc.stationery, '1500.15'], [acc.bankA, null, '1500.15']]);
  const set = ok(await ada.post('/api/investments/accounts', { deposit: deposits, share: deposits, interest: acc.income, dividend: acc.other }));
  ok(await ben.post(`/api/investments/accounts/${set.id}/approve`));
  const bankId = (await db.query("INSERT INTO ref_bank (name) VALUES ('Harbour Trust Bank')")).insertId;
  const one = async (id, who) => ok(await who.get(`/api/investments/${id}`));
  const approve = async (id) => { const i = await one(id, ben); ok(await ben.post(`/api/investments/${id}/approve`, { version: i.version, seen: i.posts && i.posts.seen })); };
  const { id } = ok(await ada.post('/api/investments', { kind: 'money', date: '2026-12-05', due: '2027-03-05', rate: '12.25', amount: '400000.00', voucher: 'MM-1', bankId, bankAccountId: acc.bankA }));
  await approve(id);
  ok(await ada.post(`/api/investments/${id}/events`, { version: (await one(id, ada)).version, kind: 'interest', date: '2026-12-31', interest: '4027.40', reference: 'MM-1/1', bankAccountId: acc.bankA }));
  await approve(id);

  const code = (await db.query("SELECT id FROM payroll_codes WHERE code = 'PR401'"))[0] || (ok(await ada.post('/api/payroll/look', { period: M })), await db.query("SELECT id FROM payroll_codes WHERE code = 'PR401'"))[0];
  const match = ok(await ada.post('/api/payroll/codes', { codeId: code.id, goesTo: 'contribution', fundId: w.funds.a, from: '202601' }));
  ok(await ben.post(`/api/payroll/codes/${match.id}/approve`));
  const month = ok(await ada.post('/api/payroll/months', { classCode: '3', period: M })).id;
  const act = async (who, what) => { const m = ok(await who.get(`/api/payroll/months/${month}`)); ok(await who.post(`/api/payroll/months/${month}/${what}`, { version: m.version, opens: m.opens, twice: {} })); };
  await act(ada, 'send');
  await act(ben, 'approve');
  assert.deepEqual([await bal(acc.trusteeA), await bal(deposits), await bal(acc.income), await bal(acc.bankA)], ['2750.50', '400000.00', '-4027.40', '602527.25']);
});

test('the close takes the interest and the expense to the Surplus Account, and leaves the investments and the members alone', async () => {
  const { acc } = w;
  const page = async (who) => ok(await who.get('/api/periods/year-end'));
  const y = await page(ada);
  assert.deepEqual([y.closing.lines.map((l) => [l.code, l.debit, l.credit]), y.surplus, y.blocking], [[['4010-0001', '4027.40', ''], ['5010-0001', '', '1500.15'], ['3010-0001', '', '2527.25']], '2527.25', 0]);
  const members = async () => (await ledger.accountsOfMembers([1, 2, 3])).map((a) => a.id);
  const held = async () => Promise.all((await members()).map((id) => bal(id)));
  assert.deepEqual(await held(), ['-1000.00', '-1000.00', '-750.50']);
  ok(await ada.post('/api/periods/year-end', { stamp: y.closing.stamp }));
  ok(await ben.post('/api/periods/year-end/approve', { stamp: (await page(ben)).closing.stamp }));
  assert.deepEqual([await bal(acc.surplus), await bal(acc.income), await bal(acc.stationery), await bal(acc.trusteeA), await bal(deposits), await bal(acc.bankA)], ['-1002527.25', '0.00', '0.00', '2750.50', '400000.00', '602527.25']);
  assert.deepEqual(await held(), ['-1000.00', '-1000.00', '-750.50']);
  assert.deepEqual([(await ledger.check({})).problems, (await investments.check([w.funds.a])).differences], [[], []]);
  const s = ok(await ada.get('/api/reports/balance-sheet?upTo=202612'));
  // 602,527.25 + 400,000.00 + 2,750.50 = 1,005,277.75 = 2,750.50 of the members and 1,002,527.25 of the fund
  assert.deepEqual([s.balances, s.funded.cells[0].amount], [true, '1005277.75']);
  const r = ok(await ada.get('/api/reports/surplus?upTo=202612'));
  assert.deepEqual([r.sections.map((g) => g.total[0].amount), r.surplus.cells[0].amount], [['4027.40', '1500.15'], '2527.25']);
});
