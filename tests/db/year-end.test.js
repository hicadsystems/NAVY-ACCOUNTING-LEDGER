'use strict';

/*
 * Closing a year, over the real routes, against figures worked out by hand.
 *
 * Alpha (its books begin in November 2026)
 *   Nov  1  opening: bank 10,000.00 Dr, surplus 10,000.00 Cr
 *       10  bank 1,234.56 Dr, interest received 1,234.56 Cr
 *   Dec  5  bank charges 34.57 Dr, stationery 200.00 Dr, bank 234.57 Cr
 *        7  other income 50.25 Dr, bank 50.25 Cr                                income with a debit balance
 *   2026: income 1,234.56 - 50.25 = 1,184.31; expenses 234.57; surplus 949.74. Surplus Account after it: 10,949.74
 *   2027: Jan  9  bank 100.00 Dr, interest 100.00 Cr;  Mar 9  charges 300.01 Dr, bank 300.01 Cr
 *         income 100.00; expenses 300.01; deficit 200.01. Surplus Account after it: 10,749.73
 * Beta (left open)
 *   Nov  2  bank 500.10 Dr, interest received 500.10 Cr
 * Gamma: Dec 3 charges 75.01 Dr, interest 0.01 Cr, bank 75.00 Cr: a deficit of 75.00;  a late 10.00 of charges makes it 85.00
 * Delta: Dec 3 bank 700.00 Dr, surplus 700.00 Cr: nothing in income and expense
 * Even:  Dec 3 interest 10.00 Cr, charges 10.00 Dr: closed, and neither surplus nor deficit
 * Old:   its 2025 was closed as a month only: Dec 2025 interest 40.00 Cr;  Dec 2026 charges 15.00 Dr: 25.00 goes to surplus with 2026
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('yearend');
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');

let day = '2026-12-31';
clock.today = () => day;

const { dayOf } = require('../../src/shared/printouts'); // a closing carries the day it was really made, not the day set above

const { db } = h;
let w;
let app;
let ada; // sends
let ben; // approves
const fund = {};
let n = 0;

const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body).slice(0, 600)); return r.body.data; };
const no = (r, status, code) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body).slice(0, 600)); return r.body.error; };
const post = (fundId, date, lines, over = {}) => ledger.transaction((tx) => {
  n += 1;
  return documents.createPosted(tx, w.people.approve, {
    fundId, date, kind: 'journal', reference: `R${n}`, narration: `Entry ${n}`, sourceKey: `t:${n}`, enteredBy: w.people.enter.userId,
    lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit: debit || '0.00', credit: credit || '0.00' })), ...over,
  });
});
const page = async (who) => ok(await who.get('/api/periods/year-end'));
const send = async (who) => who.post('/api/periods/year-end', { stamp: (await page(who)).closing.stamp });
const approve = async (who) => who.post('/api/periods/year-end/approve', { stamp: (await page(who)).closing.stamp });
const closeYear = async (f) => { ok(await send(f.ada), 201); return ok(await approve(f.ben)); };
const closeMonth = async (f) => { ok(await f.ada.post('/api/periods/month-end'), 201); return ok(await f.ben.post('/api/periods/month-end/approve')); };
const posted = (y) => y.closing.lines.map((l) => [l.code, l.debit, l.credit]);
const bal = (f, accountId, upTo) => ledger.balance({ fundId: f.id, accountId, upTo });
/** Everything of a fund's months and postings: the same before and after what was refused. */
const everything = async (f) => JSON.stringify([
  await db.query('SELECT period, status, year_end, closing_document_id FROM fund_periods WHERE fund_id = ? ORDER BY period', [f.id]), await db.query('SELECT id, number, status FROM documents WHERE fund_id = ? ORDER BY id', [f.id]),
  await db.query('SELECT * FROM account_balances WHERE fund_id = ? ORDER BY account_id, period', [f.id]), await db.query('SELECT * FROM document_numbers WHERE fund_id = ?', [f.id]),
]);
const sound = async () => assert.deepEqual((await ledger.check({})).problems, []);
const statement = (s) => Object.fromEntries(s.sections.flatMap((g) => [...g.lines.map((l) => [l.name, l.cells.map((c) => c.words || c.amount)]), [`Total ${g.title}`, g.total.map((c) => c.words || c.amount)]]));
const sheet = async (who, q) => { const s = ok(await who.get(`/api/reports/balance-sheet?${q}`)); assert.equal(s.balances, true, JSON.stringify(s.difference)); return s; };
const surplus = async (who, q) => ok(await who.get(`/api/reports/surplus?${q}`));

async function withFund(key, code, first) {
  const { acc, mains } = w;
  const bank = (await db.query('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [mains.bank, 10 + n, `1010-00${10 + n}`, `${key} Bank`])).insertId;
  n += 1;
  const id = (await db.query(
    `INSERT INTO funds (code, name, started_on, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id)
     VALUES (?, ?, '2026-01-01', ?, ?, ?, ?, ?)`, [code, `${key} Fund`, bank, bank, acc.income, acc.income, acc.surplus]
  )).insertId;
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open')", [id, id, first]);
  fund[key.toLowerCase()] = { id, bank, ada: await ada.as(id), ben: await ben.as(id) };
  return fund[key.toLowerCase()];
}
/** The next month opens by the table alone: month-end itself is tested elsewhere. */
async function openMonth(f, period) {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND status = 'open'", [f.id]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, 'open')", [f.id, f.id, period]);
}

test.before(async () => {
  await h.create();
  w = await h.world({ first: '202611', period: '202611' });
  const { acc, funds, mains } = w;
  // assets, the fund, and what is left, each with a line of its own on the balance sheet
  for (const [code, name, ids] of [['B1', 'Bank and Cash', [mains.bank, mains.trustee]], ['C1', 'Accumulated Fund', [mains.surplus]]]) {
    const { insertId } = await db.query('INSERT INTO balance_sheet_lines (code, name) VALUES (?, ?)', [code, name]);
    await db.query('UPDATE main_accounts SET balance_sheet_line_id = ? WHERE id IN (?)', [insertId, ids]);
  }
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: funds.a, may: EVERY });
  fund.alpha = { id: funds.a, bank: acc.bankA, ada, ben };
  fund.beta = { id: funds.b, bank: acc.bankB, ada: await ada.as(funds.b), ben: await ben.as(funds.b) };
  await post(funds.a, '2026-11-01', [[acc.bankA, '10000.00'], [acc.surplus, null, '10000.00']]);
  await post(funds.a, '2026-11-10', [[acc.bankA, '1234.56'], [acc.income, null, '1234.56']]);
  await post(funds.b, '2026-11-02', [[acc.bankB, '500.10'], [acc.income, null, '500.10']]);
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

test('before December: the page says what closing would post and what stands in the way, and the year is not closed', async () => {
  const y = await page(ada);
  assert.deepEqual([y.year, y.december, y.month, y.income, y.expenses, y.surplus, y.request], ['2026', false, 'November 2026', '1234.56', '0.00', '1234.56', null]);
  assert.deepEqual(y.checks.filter((c) => c.count).map((c) => [c.title, c.count]), [['Months before December 2026 still to be closed', 1], ['December 2026 is the open month', 1]]);
  assert.deepEqual(posted(y), [['4010-0001', '1234.56', ''], ['3010-0001', '', '1234.56']]);
  assert.equal(no(await send(ada), 409, 'YEAR_NOT_READY').message, 'November 2026 is the open month: the year closes with December.');
  no(await approve(ben), 409, 'STATUS_CHANGED');
});

test('December is not closed as a month: Month End Processing points to the year', async () => {
  assert.equal(ok(await ada.get('/api/periods/month-end')).withYear, null);
  await closeMonth(fund.alpha);
  const m = ok(await ada.get('/api/periods/month-end'));
  assert.deepEqual([m.month, m.withYear], ['December 2026', 'December 2026 closes with the year, on Year End Processing.']);
  no(await ada.post('/api/periods/month-end'), 409, 'CLOSES_WITH_YEAR');
  no(await ben.post('/api/periods/month-end/approve'), 409, 'STATUS_CHANGED');
});

test('surplus, to the kobo, with an income account the other way round: seen first, sent by one, approved by another', async () => {
  const { acc } = w;
  await post(fund.alpha.id, '2026-12-05', [[acc.charges, '34.57'], [acc.stationery, '200.00'], [acc.bankA, null, '234.57']]);
  await post(fund.alpha.id, '2026-12-07', [[acc.other, '50.25'], [acc.bankA, null, '50.25']]);
  const seen = await page(ada);
  assert.deepEqual([seen.income, seen.expenses, seen.surplus, seen.closing.moved, seen.closing.side, seen.closing.earlier, seen.closing.date, seen.blocking], ['1184.31', '234.57', '949.74', '949.74', 'Surplus', null, '2026-12-31', 0]);
  assert.deepEqual(posted(seen), [
    ['4010-0001', '1234.56', ''], ['4010-0002', '', '50.25'], ['5010-0001', '', '200.00'], ['5010-0002', '', '34.57'], ['3010-0001', '', '949.74'],
  ]);
  assert.deepEqual([seen.closing.debit, seen.closing.credit], ['1234.56', '1234.56']);

  // a document that waits stops the year, as it stops any month
  const waits = ok(await ada.post('/api/documents', { kind: 'journal', date: '2026-12-08', reference: 'X', narration: 'Waits', send: true, lines: [{ accountId: acc.stationery, debit: '1.00' }, { accountId: acc.trusteeA, credit: '1.00' }] }), 201);
  no(await send(ada), 409, 'MONTH_NOT_READY');
  const d = ok(await ben.get(`/api/documents/${waits.id}`));
  ok(await ben.post(`/api/documents/${waits.id}/reject`, { version: d.version, reason: 'No' }));
  ok(await ada.del(`/api/documents/${waits.id}`, { version: d.version + 1 }));

  no(await ada.post('/api/periods/year-end', { stamp: 'other' }), 409, 'FIGURES_CHANGED');
  no(await ada.post('/api/periods/year-end', {}), 409, 'FIGURES_CHANGED');
  ok(await send(ada), 201);
  no(await send(ada), 409, 'STATUS_CHANGED');
  no(await approve(ada), 403, 'SAME_PERSON');
  no(await ben.post('/api/periods/month-end/reject', { reason: 'x' }), 409, 'CLOSES_WITH_YEAR');
  no(await ben.post('/api/periods/year-end/reject', {}), 422, 'VALIDATION_ERROR');
  ok(await ben.post('/api/periods/year-end/reject', { reason: 'Look again' }));
  ok(await send(ada), 201);
  assert.deepEqual([(await page(ben)).request.own, (await page(ben)).request.by.username, (await page(ada)).request.own], [false, 'ada', true]);
  const home = ok(await ben.get('/api/dashboard')).figures.waiting;
  assert.deepEqual(home.map((i) => [i.title, i.text, i.href]), [['Year End Processing', 'Close 2026', 'accounts/year-end']]);

  // something posted after the approver looked: nothing is closed on figures nobody saw
  const { stamp } = (await page(ben)).closing;
  const late = await post(fund.alpha.id, '2026-12-09', [[acc.charges, '1.00'], [acc.bankA, null, '1.00']]);
  const before = await everything(fund.alpha);
  no(await ben.post('/api/periods/year-end/approve', { stamp }), 409, 'FIGURES_CHANGED');
  assert.equal(await everything(fund.alpha), before);
  await ledger.transaction((tx) => documents.createReversal(tx, w.people.approve, { fundId: fund.alpha.id, documentId: late.id, date: '2026-12-09', reason: 'Not ours', enteredBy: w.people.enter.userId, enteredAt: '2026-12-09 10:00:00' }));

  const done = ok(await approve(ben));
  assert.deepEqual([done.year, done.open], ['2026', 'January 2027']);
  const doc = ok(await ada.get(`/api/documents/${done.documentId}`));
  assert.deepEqual([doc.number, doc.date, doc.kindLabel, doc.status, doc.debit, doc.credit, doc.enteredBy.username, doc.approvedBy.username, doc.canReverse], [done.number, '2026-12-31', 'Year End', 'posted', '1234.56', '1234.56', 'ada', 'ben', false]);
  assert.equal(doc.narration, 'Income and expenses of 2026 closed to 3010-0001 Accumulated Surplus');
  assert.deepEqual(await db.query('SELECT year_end, closing_document_id, status FROM fund_periods WHERE fund_id = ? ORDER BY period DESC', [fund.alpha.id]), [
    { year_end: 0, closing_document_id: null, status: 'open' }, { year_end: 1, closing_document_id: done.documentId, status: 'closed' }, { year_end: 0, closing_document_id: null, status: 'closed' }]);
  // every income and expense account is at nil, the surplus is in the Surplus Account, the bank is as it was
  for (const a of [acc.income, acc.other, acc.stationery, acc.charges]) assert.equal(await bal(fund.alpha, a), '0.00');
  assert.deepEqual([await bal(fund.alpha, acc.surplus), await bal(fund.alpha, acc.bankA)], ['-10949.74', '10949.74']);
  await sound();
});

test('after it: a late entry is refused, the document is not reversed or edited, and nothing closes the year twice', async () => {
  const { acc } = w;
  await assert.rejects(post(fund.alpha.id, '2026-12-20', [[acc.charges, '5.00'], [acc.bankA, null, '5.00']]), { code: 'PERIOD_NOT_OPEN' });
  assert.match(no(await ada.post('/api/documents', { kind: 'journal', date: '2026-12-20', reference: 'X', narration: 'Late', lines: [] }), 422, 'VALIDATION_ERROR').message, /January 2027 is the open month/);
  const [d] = ok(await ada.get('/api/documents?month=202612&kind=closing'));
  const { version } = ok(await ada.get(`/api/documents/${d.id}`));
  assert.match(no(await ada.post(`/api/documents/${d.id}/reverse`, { version, date: '2027-01-02', reason: 'x' }), 409, 'NOT_FROM_HERE').message, /closed the year 2026, so it is not reversed/);
  no(await ada.put(`/api/documents/${d.id}`, { version, date: '2027-01-02', reference: 'x', narration: 'x', lines: [] }), 409, 'STATUS_CHANGED');
  // the engine holds to it too, whoever calls it
  const again = (over) => ledger.transaction((tx) => ledger.post(tx, w.people.approve, {
    fundId: fund.alpha.id, date: '2026-12-31', kind: 'closing', number: 'J9', reference: 'x', narration: 'x', sourceKey: ledger.yearKey(fund.alpha.id, '2026'), enteredBy: w.people.enter.userId,
    lines: [{ accountId: acc.income, debit: '1.00' }, { accountId: acc.surplus, credit: '1.00' }], ...over,
  }));
  assert.equal((await again()).posted, false);
  for (const over of [{ date: '2027-01-31' }, { kind: 'journal' }, { sourceKey: 'other:1' }, { sourceKey: ledger.yearKey(fund.beta.id, '2026') }]) await assert.rejects(again(over), /kind "closing"/);
  const { entry_id: entryId } = (await db.query('SELECT entry_id FROM documents WHERE id = ?', [d.id]))[0];
  await assert.rejects(ledger.transaction((tx) => ledger.reverse(tx, w.people.approve, { fundId: fund.alpha.id, entryId, date: '2027-01-05', number: 'J9', reason: 'x', enteredBy: w.people.enter.userId })), { code: 'CLOSED_A_YEAR' });
});

const YEAR = {
  '4010': null, Income: ['1184.31', 'Not started'], Expenses: ['234.57', 'Not started'], 'Total Income': ['1184.31', 'Not started'], 'Total Expenses': ['234.57', 'Not started'],
};
delete YEAR['4010'];

test('the Surplus & Deficit Report of the closed year still shows its income and expense, on the screen, behind each figure, on paper and in Excel', async () => {
  const s = await surplus(ada, 'upTo=202612');
  assert.deepEqual([statement(s), s.surplus.cells.map((c) => c.words || c.amount), s.surplus.words[0]], [YEAR, ['949.74', 'Not started'], 'Surplus']);
  // December alone: income -50.25 less expenses 234.57
  const m = await surplus(ada, 'upTo=202612&mode=month');
  assert.deepEqual([m.surplus.cells[0].amount, m.surplus.words[0]], ['-284.82', 'Deficit']);
  const line = s.sections[0].lines[0].key;
  const behind = (await ada.get(`/api/reports/surplus/accounts?upTo=202612&line=${line}`)).body;
  assert.deepEqual([behind.data.map((a) => [a.code, a.cells[0].amount]), behind.meta.totals[0].amount], [[['4010-0001', '1234.56'], ['4010-0002', '-50.25']], '1184.31']);
  assert.match(behind.meta.closing, /^The figure leaves out what closed the year \(J2026\d{4}\)\. The history of an account shows it\.$/);
  assert.match(await pdfText((await ada.get('/api/reports/surplus/print?upTo=202612')).body), /SURPLUS, TO DECEMBER 2026 ₦949\.74/);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await ada.get('/api/reports/surplus/excel?upTo=202612')).body);
  assert.match(JSON.stringify(book.worksheets[0].getSheetValues()), /1184\.31.*234\.57.*949\.74/);
});

test('the balance sheet balances before and after, with the surplus counted once', async () => {
  // before December's close, which is Beta's place still: 500.10 on the line of its own
  const b = await sheet(fund.beta.ada, 'upTo=202611');
  assert.deepEqual([statement(b)['Surplus / (Deficit) for the Year'][0], statement(b)['Total Assets'][0]], ['500.10', '500.10']);
  const s = await sheet(ada, 'upTo=202612');
  const f = statement(s);
  assert.deepEqual([f['Accumulated Fund'], f['Surplus / (Deficit) for the Year'], f['Total Assets'], s.funded.cells[0].amount], [['10949.74', 'Not started'], ['Closed', 'Not started'], ['10949.74', 'Not started'], '10949.74']);
  assert.ok(s.notes.some((x) => /^2026 is closed: J2026\d{4} took a surplus of ₦949\.74 to the Surplus Account/.test(x.text)), JSON.stringify(s.notes));
  // the month before is as it was: 10,000.00 and a surplus so far of 1,234.56
  const before = statement(await sheet(ada, 'upTo=202611'));
  assert.deepEqual([before['Accumulated Fund'][0], before['Surplus / (Deficit) for the Year'][0]], ['10000.00', '1234.56']);
  assert.match(await pdfText((await ada.get('/api/reports/balance-sheet/print?upTo=202612')).body), /took a surplus of ₦ ?949\.74 to the Surplus Account/);
});

test('one fund closed and another not: the two together', async () => {
  const chief = await app.person({ username: 'chief', fund: fund.alpha.id, administrator: true });
  await db.query("INSERT INTO fund_periods (fund_id, period, status) VALUES (?, '202610', 'closed')", [fund.beta.id]);
  await closeMonth(fund.beta);
  const s = await sheet(chief, 'upTo=202612&funds=all');
  const f = statement(s);
  // 10,949.74 of Alpha's in the fund, 500.10 of Beta's not closed yet
  assert.deepEqual([f['Accumulated Fund'][0], f['Surplus / (Deficit) for the Year'][0], f['Total Assets'][0]], ['10949.74', '500.10', '11449.84']);
  assert.ok(s.notes.some((x) => x.text === '2026 is closed, so its surplus is in the Surplus Account and not on a line of its own: Alpha Fund (a surplus of ₦949.74).'), JSON.stringify(s.notes));
  const behind = (await chief.get('/api/reports/balance-sheet/accounts?upTo=202612&funds=all&line=surplus')).body;
  assert.deepEqual(behind.data.map((a) => [a.code, a.fund, a.cells[0].amount]), [['4010-0001', 'Beta Fund', '500.10']]);
  // income 1,184.31 + 500.10; expenses 234.57
  const r = await surplus(chief, 'upTo=202612&funds=all');
  assert.deepEqual([statement(r)['Total Income'][0], r.surplus.cells[0].amount], ['1684.41', '1449.84']);
});

test('the trial balance after closing has income and expense at nil; before closing is still there, on the screen, on paper and in Excel', async () => {
  const rows = async (q) => { const r = (await ada.get(`/api/books/trial-balance?mode=all&${q}`)).body; assert.equal(r.meta.agrees, true); return [r.data.map((a) => [a.code, a.debit, a.credit]), r.meta]; };
  const [after, meta] = await rows('upTo=202612');
  assert.deepEqual(after, [['1010-0001', '10949.74', ''], ['3010-0001', '', '10949.74']]);
  assert.deepEqual(meta.months.map((m) => [m.code, m.label]), [['202701', 'January 2027'], ['202612', 'December 2026'], ['202612-before', 'December 2026, before Closing'], ['202611', 'November 2026']]);
  const [before, was] = await rows('upTo=202612-before');
  // debits 10,949.74 + 50.25 + 200.00 + 34.57 = 11,234.56 = 10,000.00 + 1,234.56
  assert.deepEqual(before, [['1010-0001', '10949.74', ''], ['3010-0001', '', '10000.00'], ['4010-0001', '', '1234.56'], ['4010-0002', '50.25', ''], ['5010-0001', '200.00', ''], ['5010-0002', '34.57', '']]);
  assert.deepEqual([was.upTo, was.debit, was.credit], ['202612-before', '11234.56', '11234.56']);
  assert.deepEqual((await ada.get('/api/books/trial-balance?mode=main&upTo=202612-before')).body.data.map((m) => [m.code, m.debit, m.credit]), [['1010', '10949.74', ''], ['3010', '', '10000.00'], ['4010', '50.25', '1234.56'], ['5010', '234.57', '']]);
  assert.deepEqual((await ada.get(`/api/books/trial-balance?mode=one&main=${w.mains.expense}&upTo=202612-before`)).body.meta.debit, '234.57');
  assert.match(await pdfText((await ada.get('/api/books/trial-balance/print?upTo=202612-before')).body), /December 2026, before Closing/);
  no(await ada.get('/api/books/trial-balance?upTo=x-before'), 422, 'VALIDATION_ERROR');
});

test('account history shows the closing entry, and the balance after it is nil', async () => {
  const r = (await ada.get(`/api/books/history?account=${w.acc.income}&from=202611&to=202612`)).body;
  assert.deepEqual(r.data.map((l) => [l.date, l.kind, l.debit, l.credit, l.balance]), [['2026-11-10', 'journal', '0.00', '1234.56', '-1234.56'], ['2026-12-31', 'closing', '1234.56', '0.00', '0.00']]);
  assert.ok(r.data[1].documentId);
});

test('what was closed: the list, one year, and its printout', async () => {
  const list = (await ada.get('/api/periods/years')).body;
  assert.deepEqual(list.data.map((y) => [y.year, y.side, y.moved, y.closedBy.username, y.approvedBy.username]), [['2026', 'Surplus', '949.74', 'ada', 'ben']]);
  const y = ok(await ada.get('/api/periods/years/2026'));
  assert.deepEqual([y.income.map((a) => [a.code, a.amount]), y.incomeTotal, y.expenses.map((a) => [a.code, a.amount]), y.expensesTotal, y.total, y.account.code], [
    [['4010-0001', '1234.56'], ['4010-0002', '-50.25']], '1184.31', [['5010-0001', '200.00'], ['5010-0002', '34.57']], '234.57', '1234.56', '3010-0001']);
  no(await ada.get('/api/periods/years/2025'), 404, 'NOT_FOUND');
  no(await fund.beta.ada.get('/api/periods/years/2026'), 404, 'NOT_FOUND');
  const text = await pdfText((await ada.get('/api/periods/years/2026/print')).body);
  assert.match(text, /WHAT WAS CLOSED/);
  for (const has of ['₦1,184.31', '(₦50.25)', '₦234.57', 'SURPLUS OF 2026 ₦949.74', `Closed On ${dayOf(y.closedAt)}`, '3010-0001 Accumulated Surplus', y.number, 'ada person', 'ben person']) assert.ok(text.includes(has), `${has} in ${text}`);
  assert.ok(ok(await ada.get('/api/periods/closed')).find((m) => m.month === 'December 2026').withYear);
  assert.match(await pdfText((await ada.get(`/api/documents/${y.documentId}/print`)).body), /YEAR END JOURNAL VOUCHER/);
});

test('deficit; reversed with December open again, corrected and closed again', async () => {
  const { acc } = w;
  const g = await withFund('Gamma', 'GAM', '202612');
  await post(g.id, '2026-12-03', [[acc.charges, '75.01'], [acc.income, null, '0.01'], [g.bank, null, '75.00']]);
  const first = await closeYear(g);
  assert.equal(await bal(g, acc.surplus), '75.00', 'a deficit is a debit of the Surplus Account');
  assert.deepEqual([(await surplus(g.ada, 'upTo=202612')).surplus.words[0], statement(await sheet(g.ada, 'upTo=202612'))['Accumulated Fund'][0]], ['Deficit', '-75.00']);

  // the app opens no closed month again (choice A4). Were it to, this is the whole of it, in one transaction: the document is reversed in its own December
  const reopen = (fail) => ledger.transaction(async (tx) => {
    await tx.query("DELETE FROM fund_periods WHERE fund_id = ? AND period = '202701'", [g.id]);
    await tx.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id, year_end = 0, closing_document_id = NULL WHERE fund_id = ? AND period = '202612'", [g.id]);
    const r = await documents.createReversal(tx, w.people.approve, { fundId: g.id, documentId: first.documentId, date: '2026-12-31', reason: 'A charge was left out', enteredBy: w.people.enter.userId, enteredAt: '2026-12-31 10:00:00' });
    if (fail) throw new Error('stop');
    return r;
  });
  const before = await everything(g);
  await assert.rejects(reopen(true), /stop/);
  assert.equal(await everything(g), before, 'the month was opened, or the document reversed, without the other');
  await reopen(false);
  await sound();
  assert.deepEqual([await bal(g, acc.charges), await bal(g, acc.income), await bal(g, acc.surplus)], ['75.01', '-0.01', '0.00']);
  // the reversal is left out of the year as the closing is
  assert.deepEqual((await surplus(g.ada, 'upTo=202612')).surplus.cells[0].amount, '-75.00');
  await post(g.id, '2026-12-30', [[acc.charges, '10.00'], [g.bank, null, '10.00']]);
  assert.equal((await page(g.ada)).closing.moved, '-85.00');
  const second = await closeYear(g);
  assert.notEqual(second.number, first.number);
  assert.deepEqual([await bal(g, acc.surplus), await bal(g, acc.charges), await bal(g, g.bank)], ['85.00', '0.00', '-85.00']);
  const r = await surplus(g.ada, 'upTo=202612');
  assert.deepEqual([statement(r)['Total Income'][0], statement(r)['Total Expenses'][0], r.surplus.cells[0].amount], ['0.01', '85.01', '-85.00']);
  assert.deepEqual([(await g.ada.get('/api/periods/years')).body.data.map((y) => [y.number, y.moved, y.side]), statement(await sheet(g.ada, 'upTo=202612'))['Accumulated Fund'][0]], [[[second.number, '-85.00', 'Deficit']], '-85.00']);
  const before2 = (await g.ada.get('/api/books/trial-balance?mode=all&upTo=202612-before')).body;
  assert.deepEqual(before2.data.map((a) => [a.code, a.debit, a.credit]).slice(1), [['4010-0001', '', '0.01'], ['5010-0002', '85.01', '']]);
  await sound();
});

test('nothing in income and expense: closed with no document, and it says so; income and expenses alike: a document and no surplus', async () => {
  const { acc } = w;
  const d = await withFund('Delta', 'DEL', '202612');
  await post(d.id, '2026-12-03', [[d.bank, '700.00'], [acc.surplus, null, '700.00']]);
  const y = await page(d.ada);
  assert.deepEqual([posted(y), y.closing.side, y.closing.moved, y.blocking], [[], '', '0.00', 0]);
  const done = await closeYear(d);
  assert.deepEqual([done.documentId, done.number, done.open], [null, null, 'January 2027']);
  assert.deepEqual([await bal(d, acc.surplus), (await db.query("SELECT COUNT(*) AS n FROM documents WHERE fund_id = ? AND kind = 'closing'", [d.id]))[0].n], ['-700.00', 0]);
  assert.match(await pdfText((await d.ada.get('/api/periods/years/2026/print')).body), /so the year closed with no document/);
  const s = await sheet(d.ada, 'upTo=202612');
  assert.ok(s.notes.some((x) => x.text === '2026 is closed: there was no income and no expense to take to the Surplus Account.'));
  assert.ok(!(await d.ada.get('/api/books/trial-balance')).body.meta.months.some((m) => m.code.includes('before')));

  const e = await withFund('Even', 'EVE', '202612');
  await post(e.id, '2026-12-03', [[acc.charges, '10.00'], [acc.income, null, '10.00']]);
  const even = await page(e.ada);
  assert.deepEqual([posted(even), even.closing.side], [[['4010-0001', '10.00', ''], ['5010-0002', '', '10.00']], '']);
  await closeYear(e);
  assert.deepEqual([await bal(e, acc.income), await bal(e, acc.charges), await bal(e, acc.surplus)], ['0.00', '0.00', '0.00']);
  await sound();
});

test('a year closed as twelve months before there was a year-end goes with the next one, and each year still reads as it was', async () => {
  const { acc } = w;
  const o = await withFund('Old', 'OLD', '202512');
  await post(o.id, '2025-12-03', [[o.bank, '40.00'], [acc.income, null, '40.00']]);
  await openMonth(o, '202612');
  await post(o.id, '2026-12-03', [[acc.charges, '15.00'], [o.bank, null, '15.00']]);
  const y = await page(o.ada);
  assert.deepEqual([y.surplus, y.closing.moved, y.closing.earlier, y.closing.lines[2].memo], ['-15.00', '25.00', '40.00', 'Surplus of 2026 and of earlier years not closed']);
  const unclosed = statement(await sheet(o.ada, 'upTo=202612'));
  assert.deepEqual([unclosed['Surplus / (Deficit) for the Year'], unclosed['Surplus / (Deficit) of Earlier Years, Not Yet Closed'][0]], [['-15.00', '40.00'], '40.00']);
  await closeYear(o);
  const f = statement(await sheet(o.ada, 'upTo=202612'));
  // 2025 was never closed by itself, so its column still has it on the line
  assert.deepEqual([f['Accumulated Fund'], f['Surplus / (Deficit) for the Year'], Object.keys(f).includes('Surplus / (Deficit) of Earlier Years, Not Yet Closed')], [['25.00', 'Nothing'], ['Closed', '40.00'], false]);
  assert.deepEqual((await surplus(o.ada, 'upTo=202612')).surplus.cells.map((c) => c.amount), ['-15.00', '40.00']);
  assert.match(await pdfText((await o.ada.get('/api/periods/years/2026/print')).body), /earlier years that were not closed are in these figures/);
  await sound();
});

test('what the accounts themselves stop: no usable Surplus Account, an inactive account with a balance', async () => {
  const { acc } = w;
  const x = await withFund('Stop', 'STP', '202612');
  await post(x.id, '2026-12-03', [[x.bank, '9.00'], [acc.other, null, '9.00']]);
  const stops = async () => (await page(x.ada)).checks.filter((c) => c.count).map((c) => c.key);
  const surplusIs = (id) => db.query('UPDATE funds SET surplus_account_id = ? WHERE id = ?', [id, x.id]);
  for (const id of [acc.stationery, acc.bankB]) {
    await surplusIs(id);
    assert.deepEqual(await stops(), ['surplus']);
    no(await send(x.ada), 409, 'YEAR_NOT_READY');
  }
  await surplusIs(acc.surplus);
  await db.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [acc.other]);
  assert.deepEqual(await stops(), ['inactive']);
  no(await send(x.ada), 409, 'YEAR_NOT_READY');
  await db.query('UPDATE accounts SET is_active = 1 WHERE id = ?', [acc.other]);
  // sent, and then made inactive: the approval posts nothing and closes nothing
  ok(await send(x.ada), 201);
  await db.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [acc.surplus]);
  const before = await everything(x);
  no(await approve(x.ben), 409, 'YEAR_NOT_READY');
  assert.equal(await everything(x), before);
  await db.query('UPDATE accounts SET is_active = 1 WHERE id = ?', [acc.surplus]);
  ok(await approve(x.ben));
});

test('two people approve at once: one closes it, one document is posted, one January opens', async () => {
  const { acc } = w;
  const t = await withFund('Twice', 'TWI', '202612');
  const cal = await app.person({ username: 'cal', fund: t.id, may: EVERY });
  await post(t.id, '2026-12-03', [[t.bank, '3.33'], [acc.income, null, '3.33']]);
  ok(await send(t.ada), 201);
  const { stamp } = (await page(t.ben)).closing;
  const answers = await Promise.all([t.ben, cal, t.ben, cal].map((who) => who.post('/api/periods/year-end/approve', { stamp })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409, 409, 409]);
  assert.deepEqual([await db.query("SELECT COUNT(*) AS n FROM documents WHERE fund_id = ? AND kind = 'closing'", [t.id]), await db.query('SELECT period FROM fund_periods WHERE fund_id = ? ORDER BY period', [t.id]), await bal(t, acc.surplus)],
    [[{ n: 1 }], [{ period: '202612' }, { period: '202701' }], '-3.33']);

  // documents posted while the year closes: each is in the year and in its closing, or refused. An approval whose figures one of them changed is asked to look again
  const r = await withFund('Race', 'RAC', '202612');
  await post(r.id, '2026-12-03', [[r.bank, '1.00'], [acc.income, null, '1.00']]);
  ok(await send(r.ada), 201);
  let running = true;
  const posting = (async () => { let made = 0; while (running) { try { await post(r.id, '2026-12-04', [[r.bank, '0.01'], [acc.income, null, '0.01']]); made += 1; await new Promise((go) => { setTimeout(go, 60); }); } catch (err) { assert.equal(err.code, 'PERIOD_NOT_OPEN'); break; } } return made; })();
  let status = 0;
  for (let i = 0; i < 200 && status !== 200; i += 1) status = (await approve(r.ben)).status;
  running = status !== 200 ? false : running;
  assert.equal(status, 200, 'never closed');
  const made = await posting;
  assert.deepEqual([await bal(r, acc.income), await bal(r, acc.surplus)], ['0.00', `-${1 + Math.floor(made / 100)}.${String(made % 100).padStart(2, '0')}`]);
  await sound();
});

test('two years in a row: the second closes on its own figures, and the year before reads the same', async () => {
  const { acc } = w;
  const a = fund.alpha;
  day = '2028-01-05';
  await post(a.id, '2027-01-09', [[acc.bankA, '100.00'], [acc.income, null, '100.00']]);
  assert.equal(ok(await ada.get('/api/dashboard')).figures.surplus, '100.00', 'the dashboard counts the new year alone');
  for (let m = 1; m <= 11; m += 1) {
    if (m === 3) await post(a.id, '2027-03-09', [[acc.charges, '300.01'], [acc.bankA, null, '300.01']]);
    await closeMonth(a);
  }
  // in the middle of the year nothing of 2026 is left over: no line of earlier years
  const march = statement(await sheet(ada, 'upTo=202703'));
  assert.deepEqual([march['Accumulated Fund'][0], march['Surplus / (Deficit) for the Year'][0], Object.keys(march).some((k) => k.includes('Earlier'))], ['10949.74', '-200.01', false]);
  assert.equal(ok(await ada.get('/api/dashboard')).figures.surplus, '-200.01');
  const y = await page(ada);
  assert.deepEqual([y.year, posted(y), y.closing.earlier], ['2027', [['4010-0001', '100.00', ''], ['5010-0002', '', '300.01'], ['3010-0001', '200.01', '']], null]);
  await closeYear(a);
  assert.deepEqual([await bal(a, acc.surplus), await bal(a, acc.bankA)], ['-10749.73', '10749.73']);
  const both = await surplus(ada, 'upTo=202712');
  assert.deepEqual([statement(both)['Total Income'], statement(both)['Total Expenses'], both.surplus.cells.map((c) => c.amount)], [['100.00', '1184.31'], ['300.01', '234.57'], ['-200.01', '949.74']]);
  assert.deepEqual(statement(await surplus(ada, 'upTo=202612')), YEAR);
  const s = statement(await sheet(ada, 'upTo=202712'));
  assert.deepEqual([s['Accumulated Fund'], s['Surplus / (Deficit) for the Year']], [['10749.73', '10949.74'], ['Closed', 'Closed']]);
  assert.deepEqual((await ada.get('/api/periods/years')).body.data.map((r) => [r.year, r.side, r.moved]), [['2027', 'Deficit', '-200.01'], ['2026', 'Surplus', '949.74']]);
  assert.deepEqual([(await ada.get('/api/books/trial-balance?mode=all&upTo=202712-before')).body.data.map((r) => r.code), (await ada.get('/api/books/trial-balance?mode=all&upTo=202712-before')).body.data[1].credit], [['1010-0001', '3010-0001', '4010-0001', '5010-0002'], '10949.74']);
  await sound();
});

test('ledger:check names a closed year that is not at nil, and a closing no month knows', async () => {
  const g = fund.gamma;
  const [{ closing_document_id: was }] = await db.query("SELECT closing_document_id FROM fund_periods WHERE fund_id = ? AND period = '202612'", [g.id]);
  await db.query("UPDATE fund_periods SET year_end = 0, closing_document_id = NULL WHERE fund_id = ? AND period = '202612'", [g.id]);
  assert.match((await ledger.check({ fundId: g.id })).problems.join(), /^Gamma Fund, J2026\d{4}: it closed the year 2026, and the year is not marked closed by it\.$/);
  await db.query("UPDATE fund_periods SET year_end = 1, closing_document_id = ? WHERE fund_id = ? AND period = '202612'", [was, g.id]);
  await db.query("UPDATE account_balances SET debit = debit + 5 WHERE fund_id = ? AND account_id = ? AND period = '202612'", [g.id, w.acc.charges]);
  assert.ok((await ledger.check({ fundId: g.id })).problems.includes('Gamma Fund, 2026: the year is closed, and its income and expense accounts still hold ₦5.00.'));
  await db.query("UPDATE account_balances SET debit = debit - 5 WHERE fund_id = ? AND account_id = ? AND period = '202612'", [g.id, w.acc.charges]);
  await sound();
  // the table itself: only a closed December closes a year
  const lying = (sql, params) => assert.rejects(db.query(sql, params), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await lying("UPDATE fund_periods SET year_end = 1 WHERE fund_id = ? AND period = '202701'", [g.id]);
  await lying("UPDATE fund_periods SET year_end = 1 WHERE fund_id = ? AND period = '202612'", [fund.beta.id]);
});
