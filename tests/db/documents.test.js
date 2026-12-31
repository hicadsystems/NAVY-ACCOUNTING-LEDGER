'use strict';

/*
 * Documents, month-end and opening balances through the real routes: the two-person rule, what a closed month
 * refuses, and many callers at once. Everyone here has every accounting privilege, so only the rules stop them.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
process.env.TEST_POOL = '50';
const h = require('./harness').open('documents');
const { start, EVERY } = require('./api');
const { pdfText, heading } = require('./pdf');
const clock = require('../../src/shared/clock');
const ExcelJS = require('exceljs');
const excel = require('../../src/shared/excel');
const openingService = require('../../src/modules/opening/opening.service');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
let w;
let app;
let ada;
let ben;
let cyn;
const D = '2026-12-10';
// the day it is for these tests, in Nigeria: they close months, and a month that has not begun is not closed
let day = '2026-12-31';
clock.today = () => day;

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  const person = (username) => app.person({ username, fund: w.funds.a, may: EVERY });
  [ada, ben, cyn] = [await person('ada'), await person('ben'), await person('cyn')];
});
test.after(async () => { await app.stop(); await h.drop(); });

const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => { assert.equal(r.status, status, JSON.stringify(r.body)); if (code) assert.equal(r.body.error.code, code, r.body.error.message); return r.body.error; };
const lines = (amount, over = {}) => [{ accountId: over.debit || w.acc.stationery, debit: amount }, { accountId: over.credit || w.acc.bankA, credit: amount }];
const body = (amount, over = {}) => ({ kind: 'payment', date: D, reference: 'CHQ 1', narration: 'Paper', lines: lines(amount), send: true, ...over });
const make = async (who, amount, over) => ok(await who.post('/api/documents', body(amount, over)), 201);
const at = (d) => ({ version: d.version });
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const count = async (t) => (await db.query(`SELECT COUNT(*) AS n FROM ${t}`))[0].n;
const clean = async () => assert.deepEqual((await ledger.check()).problems, []);

test('a payment is entered, approved by another person and posted at once', async () => {
  const d = await make(ada, '1,250.50');
  assert.deepEqual([d.number, d.status, d.amount, d.own], ['P20260001', 'waiting', '1250.50', true]);
  assert.equal(await bal(w.acc.stationery), '0.00', 'posted before it was approved');
  const done = ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
  assert.equal(done.status, 'posted');
  assert.equal(done.approvedBy.username, 'ben');
  assert.equal(await bal(w.acc.stationery), '1250.50');
  assert.equal(await bal(w.acc.bankA), '-1250.50');
  await clean();
});

test('whoever entered it, and whoever last changed it, cannot approve it', async () => {
  const d = await make(ada, '10.00', { send: false });
  no(await ada.post(`/api/documents/${d.id}/approve`, at(d)), 409, 'STATUS_CHANGED'); // a draft
  const changed = ok(await ben.put(`/api/documents/${d.id}`, { ...body('12.00'), version: d.version }));
  no(await ada.post(`/api/documents/${d.id}/approve`, at(changed)), 403, 'SAME_PERSON');
  no(await ben.post(`/api/documents/${d.id}/approve`, at(changed)), 403, 'SAME_PERSON');
  assert.equal(ok(await cyn.post(`/api/documents/${d.id}/approve`, at(changed))).status, 'posted');
});

test('what is approved is what was seen: a document changed meanwhile is refused', async () => {
  const seen = await make(ada, '5.00');
  const rejected = ok(await ben.post(`/api/documents/${seen.id}/reject`, { ...at(seen), reason: 'Wrong amount' }));
  assert.equal(rejected.rejectReason, 'Wrong amount');
  const again = ok(await ada.put(`/api/documents/${seen.id}`, { ...body('5000.00'), version: rejected.version }));
  assert.deepEqual([again.number, again.status, again.rejectReason], [seen.number, 'waiting', null]);
  no(await ben.post(`/api/documents/${seen.id}/approve`, at(seen)), 409, 'DOCUMENT_CHANGED');
  ok(await ada.get(`/api/documents/${seen.id}`));
  no(await ben.post(`/api/documents/${seen.id}/reject`, at(again)), 422);
  ok(await ben.post(`/api/documents/${seen.id}/reject`, { ...at(again), reason: 'No' }));
});

test('nobody approves a document on their own member account', async () => {
  const member = (await ledger.transaction((tx) => ledger.openMemberAccount(tx, h.actorOf(ada.userId, 'ada'), { fundId: w.funds.a, memberId: 31, type: 'loan' }))).accountId;
  const d = await make(ada, '70.00', { lines: lines('70.00', { debit: member }) });
  const service = require('../../src/modules/documents/documents.service');
  const fund = { id: w.funds.a, name: 'Alpha Fund', period: '202612' };
  const user = { id: ben.userId, memberId: 31 };
  await assert.rejects(service.approve(fund, d.id, at(d), user, h.actorOf(ben.userId, 'ben')), (e) => e.code === 'OWN_RECORD');
  assert.equal((await service.get(fund, d.id, user)).aboutMe, true);
  ok(await cyn.post(`/api/documents/${d.id}/approve`, at(d)));
});

test('a draft may be unfinished, but it is never sent or saved with an amount that cannot be read', async () => {
  const d = await make(ada, '1.00', { send: false, lines: [{ accountId: w.acc.bankA, credit: '100.00' }] });
  assert.deepEqual([d.canSend, d.difference], [false, { amount: '100.00', short: 'debit' }]);
  no(await ada.post(`/api/documents/${d.id}/send`, at(d)), 422);
  const bad = async (over, words) => assert.match(no(await ada.post('/api/documents', body('1.00', over)), 422).message, words);
  await bad({ lines: [{ accountId: w.acc.bankA, credit: 'ten' }], send: false }, /not a number/);
  await bad({ lines: [{ credit: '10.00' }], send: false }, /account of every line/);
  await bad({ lines: lines('1.00').slice(0, 1) }, /at least two lines/);
  await bad({ lines: [{ accountId: w.acc.bankA, credit: '3.00' }, { accountId: w.acc.charges, debit: '2.99' }] }, /differ by ₦0.01/);
  await bad({ lines: [...lines('1.00'), { accountId: w.acc.charges, debit: '2.00', credit: '2.00' }] }, /not both/);
  await bad({ date: '2026-11-30' }, /open month/);
  await bad({ date: '2027-01-02' }, /open month/);
  await bad({ reference: ' ' }, /reference/);
  await bad({ narration: '' }, /narration/);
  await bad({ lines: lines('1.00', { credit: w.acc.bankB }) }, /cannot be used in Alpha/);
  await bad({ kind: 'opening' }, /receipt, a payment or a journal/);
  ok(await ada.del(`/api/documents/${d.id}`, at(d)));
  const next = await make(ada, '1.00');
  assert.notEqual(next.number, d.number, 'a discarded number was used again');
  ok(await ben.post(`/api/documents/${next.id}/approve`, at(next)));
});

test('the same form sent ten times at once makes one document', async () => {
  const requestKey = crypto.randomUUID();
  const before = await count('documents');
  const all = await Promise.all(Array.from({ length: 10 }, () => ada.post('/api/documents', body('33.00', { requestKey }))));
  assert.ok(all.every((r) => r.status === 201), JSON.stringify(all.map((r) => r.body.error)));
  assert.equal(new Set(all.map((r) => r.body.data.id)).size, 1);
  assert.equal(await count('documents'), before + 1);
  no(await ben.post('/api/documents', body('33.00', { requestKey })), 409, 'FORM_USED');
  const d = all[0].body.data;
  ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
});

test('one document approved by two people at the same moment is posted once', async () => {
  for (let i = 0; i < 5; i += 1) {
    const d = await make(ada, '100.00');
    const was = await bal(w.acc.stationery);
    const all = await Promise.all([ben, cyn, ben, cyn].map((p) => p.post(`/api/documents/${d.id}/approve`, at(d))));
    assert.deepEqual(all.map((r) => r.status).sort(), [200, 409, 409, 409]);
    const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM journal_entries WHERE number = ?", [d.number]);
    assert.equal(n, 1);
    assert.equal(BigInt((await bal(w.acc.stationery)).replace('.', '')) - BigInt(was.replace('.', '')), 10000n);
  }
  await clean();
});

test('a reversal is the exact opposite, approved by a second person, once', async () => {
  const d = await make(ada, '640.25');
  const posted = ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
  const was = await bal(w.acc.stationery);
  no(await ada.post(`/api/documents/${d.id}/reverse`, { ...at(posted), date: '2026-12-15', reason: '' }), 422);
  no(await ada.post(`/api/documents/${d.id}/reverse`, { ...at(posted), date: '2026-11-15', reason: 'x' }), 422);
  const all = await Promise.all([ada, cyn].map((p) => p.post(`/api/documents/${d.id}/reverse`, { ...at(posted), date: '2026-12-15', reason: 'Paid twice' })));
  assert.deepEqual(all.map((r) => r.status).sort(), [201, 409], 'two reversals of one document were made');
  const by = all[0].status === 201 ? ada : cyn;
  const r = all.find((x) => x.status === 201).body.data;
  assert.deepEqual([r.kind, r.status, r.reference, r.reverses.number, r.reverses.reason], ['journal', 'waiting', `Reversal of ${d.number}`, d.number, 'Paid twice']);
  assert.deepEqual(r.lines.map((l) => [l.debit, l.credit]), [['', '640.25'], ['640.25', '']]);
  assert.equal(await bal(w.acc.stationery), was);
  no(await by.post(`/api/documents/${r.id}/approve`, at(r)), 403, 'SAME_PERSON');
  ok(await ben.post(`/api/documents/${r.id}/approve`, at(r)));
  assert.equal(BigInt((await bal(w.acc.stationery)).replace('.', '')) - BigInt(was.replace('.', '')), -64025n);
  const original = ok(await ada.get(`/api/documents/${d.id}`));
  assert.deepEqual([original.status, original.reversal.number, original.canReverse], ['reversed', r.number, false]);
  const reversal = ok(await ada.get(`/api/documents/${r.id}`));
  no(await ada.post(`/api/documents/${r.id}/reverse`, { ...at(reversal), date: '2026-12-16', reason: 'x' }), 409, 'IS_A_REVERSAL');
  await clean();
});

test('a rejected reversal is discarded, not edited, and the document can then be reversed again', async () => {
  const d = await make(ada, '8.00');
  const posted = ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
  const r = ok(await ada.post(`/api/documents/${d.id}/reverse`, { ...at(posted), date: D, reason: 'One' }), 201);
  const back = ok(await ben.post(`/api/documents/${r.id}/reject`, { ...at(r), reason: 'No need' }));
  no(await ada.put(`/api/documents/${r.id}`, { ...body('9.00'), version: back.version }), 409, 'IS_A_REVERSAL');
  ok(await ada.del(`/api/documents/${r.id}`, at(back)));
  const second = ok(await ada.post(`/api/documents/${d.id}/reverse`, { ...at(posted), date: D, reason: 'Two' }), 201);
  ok(await ben.post(`/api/documents/${second.id}/approve`, at(second)));
  await clean();
});

test('a failure in the middle of approving leaves nothing', async () => {
  const d = await make(ada, '44.00', { kind: 'journal', lines: lines('44.00', { credit: w.acc.other }) });
  const state = async () => JSON.stringify([await count('journal_entries'), await count('journal_lines'), await count('audit_trail'), await count('ledger_source_keys'), await db.query('SELECT * FROM account_balances ORDER BY 1, 2, 3')]);
  await db.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [w.acc.other]);
  const before = await state();
  assert.match(no(await ben.post(`/api/documents/${d.id}/approve`, at(d)), 422).message, /inactive/);
  assert.equal(await state(), before);
  assert.equal(ok(await ada.get(`/api/documents/${d.id}`)).status, 'waiting');
  await db.query('UPDATE accounts SET is_active = 1 WHERE id = ?', [w.acc.other]);
  // the last write of all fails: the row that marks the document posted
  const repo = require('../../src/modules/documents/documents.repo');
  const real = repo.markPosted;
  repo.markPosted = async () => { throw new Error('the disk is full'); };
  const quiet = console.error;
  console.error = () => {};
  try { no(await ben.post(`/api/documents/${d.id}/approve`, at(d)), 500); } finally { repo.markPosted = real; console.error = quiet; }
  assert.equal(await state(), before);
  ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
  await clean();
});

test('a receipt or a payment has a bank account of the fund in its lines; anything else is a journal', async () => {
  // 40.00 moved from Stationery to Bank Charges: nothing at the bank
  const inside = [{ accountId: w.acc.charges, debit: '40.00' }, { accountId: w.acc.stationery, credit: '40.00' }];
  const before = [await bal(w.acc.charges), await bal(w.acc.stationery)];
  for (const [kind, word] of [['payment', 'payment'], ['receipt', 'receipt']]) {
    const e = no(await ada.post('/api/documents', body('40.00', { kind, lines: inside })), 422);
    assert.equal(e.message, `A ${word} needs a bank account of the fund in one of its lines. If no money moved at the bank, enter a journal.`);
    assert.equal(e.fields.lines, e.message);
  }
  // it may be kept as a draft, and is not sent from there either, whichever way
  const draft = await make(ada, '40.00', { lines: inside, send: false });
  assert.deepEqual([draft.canSend, draft.difference, draft.banks], [false, null, []]);
  assert.match(draft.bankMissing, /needs a bank account/);
  no(await ada.post(`/api/documents/${draft.id}/send`, at(draft)), 422);
  no(await ada.put(`/api/documents/${draft.id}`, { ...body('40.00', { lines: inside }), version: draft.version }), 422);
  // one that was sent before the rule is not approved: it is rejected, corrected and sent again
  await db.query("UPDATE documents SET status = 'waiting', sent_by = entered_by, sent_at = NOW() WHERE id = ?", [draft.id]);
  const old = ok(await ben.get(`/api/documents/${draft.id}`));
  assert.match(old.bankMissing, /needs a bank account/);
  assert.match(no(await ben.post(`/api/documents/${draft.id}/approve`, at(old)), 422).message, /needs a bank account/);
  assert.deepEqual([await bal(w.acc.charges), await bal(w.acc.stationery)], before, 'nothing was posted');
  const back = ok(await ben.post(`/api/documents/${draft.id}/reject`, { ...at(old), reason: 'No bank' }));
  const right = ok(await ada.put(`/api/documents/${draft.id}`, { ...body('40.00'), version: back.version }));
  assert.deepEqual([right.status, right.banks, right.bankMissing], ['waiting', [w.acc.bankA], null]);
  assert.equal(ok(await ben.post(`/api/documents/${draft.id}/approve`, at(right))).status, 'posted');

  // the same lines as a journal are fine
  const journal = await make(ada, '40.00', { kind: 'journal', lines: inside });
  assert.deepEqual([journal.bankMissing, ok(await ben.post(`/api/documents/${journal.id}/approve`, at(journal))).status], [null, 'posted']);

  // the trustee account counts once its main account has the sub type Bank, and Beta's bank never does for Alpha
  const trustee = lines('6.00', { credit: w.acc.trusteeA });
  no(await ada.post('/api/documents', body('6.00', { lines: trustee })), 422);
  await db.query("UPDATE main_accounts SET kind = 'Bank' WHERE id = ?", [w.mains.trustee]);
  try {
    const d = await make(ada, '6.00', { lines: trustee });
    assert.deepEqual(d.banks, [w.acc.trusteeA]);
    ok(await ben.post(`/api/documents/${d.id}/approve`, at(d)));
    const offered = ok(await ada.get('/api/documents/accounts?q=Alpha&usable=1')).rows;
    assert.deepEqual(offered.map((a) => [a.name, a.bank]), [['Alpha Bank', true], ['Alpha Trustee', true]]);
  } finally { await db.query("UPDATE main_accounts SET kind = 'gl' WHERE id = ?", [w.mains.trustee]); }

  // what is already posted is left alone: it is read and reversed as before
  const posted = await make(ada, '9.00', { kind: 'journal', lines: inside.map((l) => ({ ...l, ...(l.debit ? { debit: '9.00' } : { credit: '9.00' }) })) });
  ok(await ben.post(`/api/documents/${posted.id}/approve`, at(posted)));
  await db.query("UPDATE documents SET kind = 'payment' WHERE id = ?", [posted.id]);
  const seen = ok(await ada.get(`/api/documents/${posted.id}`));
  assert.deepEqual([seen.status, seen.bankMissing, seen.canReverse], ['posted', null, true]);
  const reversal = ok(await ada.post(`/api/documents/${posted.id}/reverse`, { ...at(seen), date: D, reason: 'Entered twice' }), 201);
  const r = ok(await ada.get(`/api/documents/${reversal.id}`));
  ok(await ben.post(`/api/documents/${reversal.id}/approve`, at(r)));
  await clean();
});

test('a draft of more than a hundred lines goes to the form whole', async () => {
  const many = Array.from({ length: 149 }, () => ({ accountId: w.acc.stationery, debit: '1.00' }));
  const d = await make(ada, '149.00', { send: false, lines: [...many, { accountId: w.acc.bankA, credit: '149.00' }] });
  assert.deepEqual([d.lines.length, d.canSend, d.banks], [150, true, [w.acc.bankA]]);
  ok(await ada.del(`/api/documents/${d.id}`, at(d)));
});

test('opening balances: every mistake is listed, nothing is saved; then two people load them once', async () => {
  const bea = await ada.as(w.funds.b);
  const bob = await ben.as(w.funds.b);
  const columns = [{ key: 'account', header: 'Account Number' }, { key: 'debit', header: 'Debit' }, { key: 'credit', header: 'Credit' }];
  const file = (rows) => excel.buildListWorkbook('Opening Balances', columns, rows.map(([account, debit, credit]) => ({ account, debit, credit })));
  const bad = await file([['1010-0002', '100.00', ''], ['1999-0001', '5', ''], ['2120-NN9999', '', '7'], ['1020-0002', '85O,000', ''], ['1010-0002', '', '20.00'], ['1010-0001', '1', ''], ['3010-0001', '4.00', '4.00'], ['4010-0001', '', '']]);
  const found = ok(await bea.file('/api/opening/check', bad));
  assert.equal(found.ok, false);
  assert.deepEqual(found.errors.map((e) => [e.row, e.wrong]), [
    ['3', 'This account is not in the chart.'],
    ['4', 'No member has the service number "NN9999".'],
    ['5', '"85O,000" is not an amount.'],
    ['6', 'This account is also on row 2.'],
    ['7', "This account is another fund's, not Beta Fund's."],
    ['8', 'Give a debit or a credit, not both.'],
    ['9', 'Give a debit or a credit.'],
    ['Total', 'Debits and credits differ by ₦79.00.'], // 100 + 5 + 1 + 4 = 110.00 against 7 + 20 + 4 = 31.00
  ]);
  no(await bea.file('/api/opening', bad), 422, 'FILE_HAS_MISTAKES');
  assert.equal(await count('opening_balances'), 0);

  // 850,000.00 + 150,000.75 = 1,000,000.75
  const good = await file([['1010-0002', '850,000.00', ''], ['1020-0002', '150000.75', ''], ['3010-0001', '', '1000000.75']]);
  assert.deepEqual([ok(await bea.file('/api/opening/check', good)).total, await count('opening_balances')], ['1000000.75', 0]);
  const sent = await Promise.all([bea.file('/api/opening', good), bea.file('/api/opening', good)]);
  assert.deepEqual(sent.map((r) => r.status).sort(), [201, 409]);
  no(await bea.post('/api/opening/approve'), 403, 'SAME_PERSON');
  const all = await Promise.all([bob.post('/api/opening/approve'), bob.post('/api/opening/approve')]);
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await bal(w.acc.bankB, w.funds.b), '850000.00');
  assert.equal(await bal(w.acc.surplus, w.funds.b), '-1000000.75');
  const state = ok(await bea.get('/api/opening'));
  assert.deepEqual([state.status, state.number, state.asAt, state.total], ['loaded', 'J20260001', 'the end of November 2026', '1000000.75']);
  no(await bea.file('/api/opening', good), 409);
  const doc = ok(await bea.get(`/api/documents/${state.documentId}`));
  assert.deepEqual([doc.kind, doc.date, doc.status, doc.canReverse], ['opening', '2026-12-01', 'posted', false]);
  await clean();
});

test('the opening template offers the fund’s own accounts, and is read back once it is filled', async () => {
  const bea = await ada.as(w.funds.b);
  const file = await bea.get('/api/opening/template');
  assert.equal(file.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file.body);
  assert.deepEqual(wb.worksheets.map((x) => x.name), ['Open Balance', 'Guidance', 'Lists']);
  const offered = wb.getWorksheet('Lists').getSheetValues().filter(Boolean).map((r) => r[1]);
  // Beta's bank and trustee accounts, and not Alpha's
  assert.deepEqual(['1010-0002', '1020-0002', '3010-0001', '1010-0001', '1020-0001'].map((c) => offered.includes(c)), [true, true, true, false, false]);
  wb.worksheets[0].addRow(['1010-0002', '12.50', '']);
  wb.worksheets[0].addRow(['3010-0001', '', '12.50']);
  const read = ok(await bea.file('/api/opening/check', await wb.xlsx.writeBuffer()));
  assert.deepEqual([read.ok, read.count, read.total], [true, 2, '12.50']);
});

test('December and its year: what waits stops them, two people close them, the next month opens, and nothing is posted to them again', async () => {
  // December closes with the year (tests/db/year-end.test.js has its figures): the same checks, sent and approved on the page of the year
  const seen = async (who) => ({ stamp: ok(await who.get('/api/periods/year-end')).closing.stamp });
  const send = async (who) => who.post('/api/periods/year-end', await seen(who));
  const approve = async (who) => who.post('/api/periods/year-end/approve', await seen(who));
  no(await ada.post('/api/periods/month-end'), 409, 'CLOSES_WITH_YEAR');
  const stops = async () => Object.fromEntries(ok(await ada.get('/api/periods/month-end')).checks.map((c) => [c.key, c.count]));
  // one document was rejected in an earlier test: it stops the month until it is discarded
  const waiting = await make(ada, '3.00');
  assert.deepEqual(await stops(), { begun: 0, opening: 0, waiting: 1, draft: 1, balance: 0, rebuild: 0 });
  no(await send(ada), 409, 'MONTH_NOT_READY');
  ok(await ben.post(`/api/documents/${waiting.id}/approve`, at(waiting)));
  assert.deepEqual(await stops(), { begun: 0, opening: 0, waiting: 0, draft: 1, balance: 0, rebuild: 0 });
  no(await send(ada), 409, 'MONTH_NOT_READY');
  const [rejected] = ok(await ada.get('/api/documents?status=rejected'));
  ok(await ada.del(`/api/documents/${rejected.id}`, at(ok(await ada.get(`/api/documents/${rejected.id}`)))));
  // opening balances that wait would be loaded a month late: they stop it too
  const columns = [{ key: 'account', header: 'Account Number' }, { key: 'debit', header: 'Debit' }, { key: 'credit', header: 'Credit' }];
  const balances = await excel.buildListWorkbook('Opening Balances', columns, [{ account: '1010-0001', debit: '50.00', credit: '' }, { account: '3010-0001', debit: '', credit: '50.00' }]);
  ok(await ada.file('/api/opening', balances), 201);
  assert.deepEqual(await stops(), { begun: 0, opening: 1, waiting: 0, draft: 0, balance: 0, rebuild: 0 });
  assert.equal(no(await send(ada), 409, 'MONTH_NOT_READY').message, 'December 2026 cannot be closed yet: opening balances waiting for approval (1).');
  ok(await ben.post('/api/opening/reject', { reason: 'Not these' }));
  const me = ok(await ada.get('/api/periods/month-end'));
  assert.equal(me.blocking, 0, JSON.stringify(me.checks));
  ok(await send(ada), 201);
  no(await send(cyn), 409, 'STATUS_CHANGED');
  no(await approve(ada), 403, 'SAME_PERSON');

  // something new since it was sent: the checks run again at the approval
  const late = await make(ada, '4.00');
  no(await approve(ben), 409, 'MONTH_NOT_READY');
  ok(await ben.post(`/api/documents/${late.id}/approve`, at(late)));
  ok(await ada.file('/api/opening', balances), 201);
  no(await approve(ben), 409, 'MONTH_NOT_READY');
  ok(await ben.post('/api/opening/reject', { reason: 'Not these' }));

  // twenty documents are entered and approved while the month is closed by ben: all in it, or refused
  const docs = [];
  for (let i = 0; i < 6; i += 1) docs.push(await make(ada, '1.00'));
  const closing = async () => { for (let i = 0; i < 60; i += 1) { const r = await approve(ben); if (r.status === 200) return r.body.data; } throw new Error('never closed'); };
  const entering = Array.from({ length: 20 }, () => ada.post('/api/documents', body('2.00', { send: false })));
  const approving = docs.map((d) => cyn.post(`/api/documents/${d.id}/approve`, at(d)));
  const sweeping = (async () => {
    const made = await Promise.all(entering);
    for (const r of made) if (r.status === 201) ok(await ada.del(`/api/documents/${r.body.data.id}`, at(r.body.data)));
  })();
  const [closed] = await Promise.all([closing(), sweeping, ...approving]);
  assert.deepEqual([closed.year, closed.open], ['2026', 'January 2027']);
  for (const p of await Promise.all(approving)) ok(p);
  const [left] = await db.query("SELECT COUNT(*) AS n FROM documents WHERE fund_id = ? AND period = '202612' AND status NOT IN ('posted', 'reversed')", [w.funds.a]);
  assert.equal(left.n, 0, 'a document was left behind in a closed month');

  // balances sent by someone whose page still had December: refused, not left to be loaded in January
  await assert.rejects(openingService.send({ id: w.funds.a, name: 'Alpha Fund', code: 'ALP', period: '202612' }, { originalname: 'late.xlsx', buffer: balances }, w.people.enter), { code: 'PERIOD_NOT_OPEN' });
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM opening_balances WHERE fund_id = ? AND status = 'waiting'", [w.funds.a]))[0].n, 0);

  assert.match(no(await ada.post('/api/documents', body('1.00')), 422).message, /January 2027 is the open month/);
  const [row] = ok(await ada.get('/api/periods/closed'));
  assert.deepEqual([row.month, row.closedBy.username, row.approvedBy.username], ['December 2026', 'ada', 'ben']);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM fund_periods WHERE fund_id = ? AND status = 'open'", [w.funds.a]))[0].n, 1);
  // numbering starts again with the year (A1)
  assert.equal((await make(ada, '1.00', { date: '2027-01-04' })).number, 'P20270001');
  assert.equal(ok(await ada.get('/api/periods/year-end')).year, '2027');
  await clean();
});

test('a closed month’s posting is put right by a reversal in the open month', async () => {
  const d = ok(await ada.get('/api/documents?month=202612&status=posted')).find((x) => x.kind === 'payment');
  const x = ok(await ada.get(`/api/documents/${d.id}`));
  const r = ok(await ada.post(`/api/documents/${d.id}/reverse`, { ...at(x), date: '2027-01-05', reason: 'Late' }), 201);
  ok(await ben.post(`/api/documents/${r.id}/approve`, at(r)));
  assert.equal(r.month, 'January 2027');
  await clean();
});

test('a month that has not begun is not closed; one that has begun and not ended is, and the page says it has not', async () => {
  const [d] = ok(await ada.get('/api/documents?month=202701&status=waiting'));
  if (d) ok(await cyn.post(`/api/documents/${d.id}/approve`, at(ok(await ada.get(`/api/documents/${d.id}`)))));
  const page = async () => ok(await ada.get('/api/periods/month-end'));
  const begun = (p) => p.checks.filter((c) => c.key === 'begun').map((c) => [c.count, c.says])[0];
  const told = 'January 2027 has not begun, so it cannot be closed. It begins on 01/01/2027.';

  day = '2026-12-31';
  let now = await page();
  assert.deepEqual([now.month, now.begun, now.ended, begun(now)], ['January 2027', false, false, [1, 'January 2027 has not begun']]);
  assert.ok(now.blocking >= 1);
  assert.equal(no(await ada.post('/api/periods/month-end'), 409, 'MONTH_NOT_BEGUN').message, told);

  // its first day: allowed, with the warning
  day = '2027-01-01';
  now = await page();
  assert.deepEqual([now.blocking, now.begun, now.ended, now.lastDay], [0, true, false, '2027-01-31'], JSON.stringify(now.checks));
  ok(await ada.post('/api/periods/month-end'), 201);
  // the approval asks the date again
  day = '2026-12-31';
  assert.equal(no(await ben.post('/api/periods/month-end/approve'), 409, 'MONTH_NOT_BEGUN').message, told);
  assert.equal((await page()).month, 'January 2027');
  ok(await ben.post('/api/periods/month-end/reject', { reason: 'Too early' }));

  // its last day has not ended it; the day after has
  day = '2027-01-31';
  assert.equal((await page()).ended, false);
  day = '2027-02-01';
  assert.equal((await page()).ended, true);
});

test('the database itself allows one open month, one waiting request and one live file of opening balances', async () => {
  const twice = (sql, params) => assert.rejects(db.query(sql, params), { code: 'ER_DUP_ENTRY' });
  const lying = (sql, params) => assert.rejects(db.query(sql, params), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  const a = w.funds.a;
  await twice("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202712', 'open')", [a, a]);
  await lying("INSERT INTO fund_periods (fund_id, period, status) VALUES (?, '202712', 'open')", [a]);
  await lying("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202712', 'open')", [a, w.funds.b]);
  await lying("UPDATE fund_periods SET status = 'open' WHERE fund_id = ? AND period = '202612'", [a]);
  await lying("UPDATE fund_periods SET status = 'closed' WHERE fund_id = ? AND status = 'open'", [a]);
  const ask = "INSERT INTO month_end_requests (fund_id, waiting_fund_id, period, status, requested_by) VALUES (?, ?, '202612', ?, ?)";
  await db.query(ask, [a, a, 'waiting', ada.userId]);
  await twice(ask, [a, a, 'waiting', ada.userId]);
  await lying(ask, [a, null, 'waiting', ada.userId]);
  await lying("UPDATE month_end_requests SET status = 'approved' WHERE waiting_fund_id = ?", [a]);
  await db.query('DELETE FROM month_end_requests WHERE waiting_fund_id = ?', [a]);
  const load = "INSERT INTO opening_balances (fund_id, live_fund_id, file_name, status, total, entered_by) VALUES (?, ?, 'x', ?, 1, ?)";
  await twice(load, [w.funds.b, w.funds.b, 'waiting', ada.userId]); // Beta's were loaded in a test above
  await lying(load, [w.funds.b, null, 'waiting', ada.userId]);
  await lying(load, [w.funds.b, w.funds.b, 'rejected', ada.userId]);
});

test('a balance of an earlier month that is wrong stops the close, though the page looks at the open month only', async () => {
  // whatever the tests above left unposted in January goes first, so that only the balance can stop the close
  for (const d of ok(await ada.get('/api/documents?month=202701'))) {
    const x = ok(await ada.get(`/api/documents/${d.id}`));
    if (x.status === 'waiting') ok(await cyn.post(`/api/documents/${d.id}/approve`, at(x)));
    else if (['draft', 'rejected'].includes(x.status)) ok(await ada.del(`/api/documents/${d.id}`, at(x)));
  }
  day = '2027-01-31';
  const only = (r) => assert.match(no(r, 409, 'MONTH_NOT_READY').message, /^January 2027 cannot be closed yet: balances of every month agree with the journal \(1\)\.$/);
  // ₦1.00 more on both sides of one December balance: the trial balance still agrees, the journal does not
  const [row] = await db.query("SELECT account_id FROM account_balances WHERE fund_id = ? AND period = '202612' LIMIT 1", [w.funds.a]);
  const add = (naira) => db.query("UPDATE account_balances SET debit = debit + ?, credit = credit + ? WHERE fund_id = ? AND account_id = ? AND period = '202612'", [naira, naira, w.funds.a, row.account_id]);
  await add('1.00');
  const page = ok(await ada.get('/api/periods/month-end'));
  assert.equal(page.month, 'January 2027');
  assert.deepEqual(page.checks.filter((c) => c.key === 'rebuild').map((c) => [c.title, c.count]), [['Balances of this month agree with the journal', 0]]);
  only(await ada.post('/api/periods/month-end'));
  await add('-1.00');
  await clean();
  day = '2027-01-31';
  ok(await ada.post('/api/periods/month-end'), 201);
  // sent while all was right, then a balance goes wrong: the approval is refused as well
  await add('1.00');
  only(await ben.post('/api/periods/month-end/approve'));
  await add('-1.00');
  assert.equal(ok(await ben.post('/api/periods/month-end/approve')).open, 'February 2027');
  await clean();
});

test('Document Enquiry on paper: the rows of the list, all of them, of the fund in view, for whoever may see it', async () => {
  await make(ada, '7.00', { kind: 'receipt', date: '2027-02-01', send: false });
  const listed = await ada.get('/api/documents?month=all&kind=receipt');
  const text = await pdfText((await ada.get('/api/documents/print?month=all&kind=receipt')).body);
  assert.ok(text.includes(heading('Alpha Fund', 'DOCUMENT ENQUIRY')), text.slice(0, 300));
  const { total } = listed.body.meta;
  assert.ok(total > 0 && text.includes(`${total} ${total === 1 ? 'document' : 'documents'}`), text.slice(0, 300));
  for (const d of listed.body.data) assert.ok(text.includes(d.number), d.number);
  assert.ok(!/ Payment /.test(text.split('Status').pop()));
  const none = await app.person({ username: 'noprintdocs', fund: w.funds.a, may: ['dashboard.home:view'] });
  assert.equal((await none.get('/api/documents/print')).status, 403);
});

test('every voucher is headed by the Navy, the directorate and the fund, and is signed Entered, Approved, Received', async () => {
  for (const kind of ['receipt', 'payment', 'journal']) {
    const d = await make(ada, '7.00', { kind, date: '2027-02-01', send: false });
    const text = await pdfText((await ada.get(`/api/documents/${d.id}/print`)).body);
    assert.ok(text.includes(heading('Alpha Fund', `${kind.toUpperCase()} VOUCHER`)), text);
    assert.match(text, /Entered By.*Approved By.*Received By/);
    assert.ok(!/Prepared By/.test(text));
  }
});

test('a receipt and a journal may go straight to a member’s account, and still need a second person', async () => {
  const mine = (await ledger.transaction((tx) => ledger.openMemberAccount(tx, h.actorOf(ada.userId, 'ada'), { fundId: w.funds.a, memberId: 32, type: 'contribution' }))).accountId;
  const found = ok(await ada.get('/api/documents/accounts')).rows;
  assert.ok(found.some((a) => a.id === mine && !a.bank), 'the member’s account is not offered on the form');
  const over = { date: '2027-02-01' };
  const paid = await make(ada, '900.40', { ...over, kind: 'receipt', lines: lines('900.40', { debit: w.acc.bankA, credit: mine }) });
  const moved = await make(ada, '100.15', { ...over, kind: 'journal', lines: lines('100.15', { debit: mine, credit: w.acc.charges }) });
  for (const d of [paid, moved]) no(await ada.post(`/api/documents/${d.id}/approve`, at(d)), 403, 'SAME_PERSON');
  assert.equal(await bal(mine), '0.00');
  for (const d of [paid, moved]) assert.equal(ok(await ben.post(`/api/documents/${d.id}/approve`, at(d))).status, 'posted');
  assert.equal(await bal(mine), '-800.25'); // 900.40 held for the member, less 100.15
  await clean();
});
