'use strict';

/*
 * A payroll month from start to finish, over the real routes, with the figures worked by hand.
 *
 * Alpha Fund (ALP): everyone is due; Seaman 1,000.00, Lieutenant 2,500.50 from November 2026; December is open.
 * Beta Fund (BET): those payroll sends; 500.00 for every rank; its open month is January 2027.
 *
 * In classes 2 to 6 payroll says No to IPPIS for each of these codes, so they come from the Navy; in class 1 PR401 is Yes. What comes from
 * which of the two when payroll has both is in payroll-ippis-or-navy.test.js.
 *
 * Class 3, December 2026                                                   what becomes of it
 *   TT/1000   PR401 1,000.00                                               Alpha, as due
 *   TT/1001   PR401   600.00   "tt 1001"  PR401 400.00                     Alpha, two spellings: 1,000.00, as due
 *   TT/1002   PR401   900.25                                               Alpha, short by 99.75
 *   TT/1003   PR401 1,000.75                                               Alpha, over by 0.75
 *   TT/1004   PR401 1,000.00   and no net pay                              not paid in this month, so missing
 *   OLD/5     PR401 1,000.00   TT/1005's former number                     Alpha, as due
 *   TT/1006   PR401 1,000.00   "tt1006"  PR401 -250.50                     Alpha, 749.50: short by 250.50
 *   TT/1007   PR401  -100.00                                               not above zero
 *   TT/1008   PR401   10.005                                               more than two decimals
 *   TT/1009   PR401 1,000.00   OLD/9 PR401 1,000.00 (their former number)  Alpha 1,000.00; the other one is the same again
 *   TT/1000   PR402   500.00   TT/1001 PR402 499.99                        Beta 999.99
 *   XX/7777   PR401   700.00                                               nobody's number
 *   TT/1000   PR409    50.00                                               a code nobody has matched
 *   TT/1000   PR301 12,000.00                                              not for the ledger
 *   TT/1001   PL501 5,000.00                                               Alpha, for a loan: they owe none, so it is above what is owed
 *
 * Alpha: 1,000.00 + 1,000.00 + 900.25 + 1,000.75 + 1,000.00 + 749.50 + 1,000.00 = 6,650.50, seven members, and 5,000.00 of one of them for
 *        a loan = 11,650.50
 * Beta:    500.00 +   499.99                                                    =   999.99, two members
 * All: 11,650.50 + 999.99 - 100.00 + 10.005 + 1,000.00 + 700.00 + 50.00 + 12,000.00 + 1,000.00 = 27,310.495
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('payflow', { payroll: true });
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const jobs = require('../../src/shared/jobs');

clock.today = () => '2026-12-28';

const { db, payroll: p } = h;
const M = '202612';
const line = (number, code, amount) => ({ number, code, amount });
const CLASS3 = [
  line('TT/1000', 'PR401', '1000.00'), line('TT/1001', 'PR401', '600.00'), line('tt 1001', 'PR401', '400.00'), line('TT/1002', 'PR401', '900.25'), line('TT/1003', 'PR401', '1000.75'),
  line('OLD/5', 'PR401', '1000.00'), line('TT/1006', 'PR401', '1000.00'), line('tt1006', 'PR401', '-250.50'), line('TT/1007', 'PR401', '-100.00'), line('TT/1008', 'PR401', '10.005'),
  line('OLD/9', 'PR401', '1000.00'), line('TT/1009', 'PR401', '1000.00'), line('TT/1000', 'PR402', '500.00'), line('TT/1001', 'PR402', '499.99'), line('XX/7777', 'PR401', '700.00'),
  line('TT/1000', 'PR409', '50.00'), line('TT/1000', 'PR301', '12000.00'), line('TT/1001', 'PL501', '5000.00'), 
  // everybody above was paid; TT/1004 left long ago, and payroll still has an old line of theirs
  line('TT/1004', 'PR401', '1000.00'),
  ...['TT/1000', 'TT/1001', 'tt 1001', 'TT/1002', 'TT/1003', 'OLD/5', 'TT/1006', 'tt1006', 'TT/1007', 'TT/1008', 'OLD/9', 'TT/1009', 'XX/7777'].map((n) => line(n, 'PY01', '10000.00')),
];
let w;
let app;
let ada; // takes in and sends
let ben; // approves
let cal; // approves too
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, over: m.over, ...body }); };
const take = async (classCode, period = M) => ok(await ada.post('/api/payroll/months', { classCode, period }));
const lines = async (id, query) => (await ada.get(`/api/payroll/months/${id}/lines?${query}`)).body.data.map((l) => [l.number, l.code, l.amount, l.why]);
const codeId = async (code) => (await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]))[0].id;
async function matchCode(code, goesTo, fundId, from = '202601') {
  const { id } = ok(await ada.post('/api/payroll/codes', { codeId: await codeId(code), goesTo, fundId, from }));
  return ok(await ben.post(`/api/payroll/codes/${id}/approve`));
}
const trustee = (which) => ledger.balance({ fundId: w.funds[which], accountId: w.acc[which === 'a' ? 'trusteeA' : 'trusteeB'] });
const given = async (memberId, which = 'a') => {
  const accountId = await ledger.findMemberAccount({ fundId: w.funds[which], memberId, type: 'contribution' });
  return accountId ? ledger.balance({ fundId: w.funds[which], accountId }) : null;
};
const everything = async () => JSON.stringify([await db.query('SELECT id, status, version FROM payroll_months'), await db.query('SELECT COUNT(*) AS n FROM documents'), await db.query('SELECT COUNT(*) AS n FROM payroll_posted'), await db.query('SELECT COUNT(*) AS n FROM contribution_receipts'), await trustee('a'), await trustee('b')]);

test.before(async () => {
  await h.create();
  w = await h.world({ members: 14 });
  await p.make({ people: 20, awkward: false, classes: true });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Lieutenant', 'LT', 2)");
  // ids 1 to 10 are class 3 (TT/1000 to TT/1009), 11 and 12 class 4, 13 and 14 class 1; everyone a seaman but the last
  await db.query("UPDATE members SET rank_id = IF(id = 14, 2, 1), class_code = IF(id <= 10, '3', IF(id <= 12, '4', '1'))");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', rank_id, 'x' FROM members");
  await db.query("INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES (6, 'OLD/5', 'OLD5', '2020-01-01'), (10, 'OLD/9', 'OLD9', '2020-01-01')");
  await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.b]);
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ?", [w.funds.b]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202701', 'open')", [w.funds.b, w.funds.b]);
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.b, may: EVERY, memberId: 1 });
  for (const [fund, amounts] of [[w.funds.a, ['1000.00', '2500.50']], [w.funds.b, ['500.00', '500.00']]]) {
    const { insertId } = await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, approved_period, status, entered_by, decided_by, decided_at) VALUES (?, '202611', '202611', 'approved', ?, ?, NOW())", [fund, ada.userId, ben.userId]);
    await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 1, ?), (?, 2, ?)', [insertId, amounts[0], insertId, amounts[1]]);
  }
  for (const c of ['2', '3', '4', '5', '6']) await p.months('says', c, { PR401: 'No', PR402: 'No', PR301: 'No' });
  for (const c of ['3', '4']) {
    await p.months('bt05', c, { year: 2026, month: 12, previous: 12 });
    await p.months('publish', { classCode: c, period: M, staff: 13, net: '130000.00' });
  }
  await p.months('history', '3', M, CLASS3);
  await p.months('history', '4', M, [line('TT/1010', 'PR401', '1000.00'), line('TT/1000', 'PR401', '1000.00')]);
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

let id;

test('looking: what stands ready, class by class; nothing is taken by it', async () => {
  const before = ok(await ada.get(`/api/payroll/months?month=${M}`));
  assert.equal(before.lookedAt, null);
  assert.equal(ok(await ada.post('/api/payroll/look', { period: M })).ready, 2);
  const grid = ok(await ada.get(`/api/payroll/months?month=${M}`));
  assert.deepEqual(grid.rows.map((r) => [r.classCode, r.state, r.lines, r.total]).filter(([c]) => ['1', '3'].includes(c)), [['1', 'not-published', null, null], ['3', 'ready', 19, '0.00']]); // no code is matched yet, so nothing is for the ledger
  assert.deepEqual([grid.counts.ready, (await db.query('SELECT COUNT(*) AS n FROM payroll_months'))[0].n], [2, 0]);
});

test('pay codes: entered by one, approved by another, checked against the fund, one waiting at a time', async () => {
  const pr401 = await codeId('PR401');
  const ask = (more) => ada.post('/api/payroll/codes', { codeId: pr401, goesTo: 'contribution', fundId: w.funds.a, from: '202601', ...more });
  for (const wrong of [{ goesTo: 'gift' }, { fundId: 99 }, { fundId: null }, { from: '202613' }]) no(await ask(wrong), 422, 'VALIDATION_ERROR');
  const first = ok(await ask());
  no(await ask(), 409, 'ALREADY_WAITING');
  no(await ada.post(`/api/payroll/codes/${first.id}/approve`), 403, 'SAME_PERSON');
  no(await ben.post(`/api/payroll/codes/${first.id}/reject`, {}), 422, 'VALIDATION_ERROR');
  ok(await ben.post(`/api/payroll/codes/${first.id}/reject`, { reason: 'Try again' }));
  const second = ok(await ask({ fundId: w.funds.b })); // wrong on purpose: put right below, from the same month
  ok(await ben.post(`/api/payroll/codes/${second.id}/approve`));
  no(await ben.post(`/api/payroll/codes/${second.id}/approve`), 409, 'STATUS_CHANGED');
  await matchCode('PR401', 'contribution', w.funds.a);
  await matchCode('PR402', 'contribution', w.funds.b);
  await matchCode('PR301', 'none');
  await matchCode('PL501', 'loan', w.funds.a);
  const all = (await ada.get('/api/payroll/codes')).body;
  // what payroll says of IPPIS, and what is proposed from the first two letters: proposed only, for nothing is matched by it
  assert.deepEqual(all.data.map((c) => [c.code, c.byIppis, c.proposed]).sort(), [['BP101', false, 'none'], ['PL501', false, 'loan'], ['PL502', false, 'loan'], ['PL510', false, 'loan'], ['PL601', true, 'loan'], ['PR301', null, 'contribution'], ['PR401', null, 'contribution'], ['PR402', null, 'contribution'], ['PR409', false, 'contribution']]);
  assert.deepEqual(all.data.find((c) => c.code === 'PR401').byClass.map((c) => c.says), [true, false, false, false, false, false]); // the classes do not say the same
  assert.deepEqual([all.data.find((c) => c.code === 'PR409').now, all.data.find((c) => c.code === 'PL510').waiting, all.data.find((c) => c.code === 'PR409').byClass], [null, null, null]);
  const row = all.data.find((c) => c.code === 'PR401');
  assert.deepEqual([row.now.fund, row.history.map((x) => x.status)], ['Alpha Fund', ['approved', 'replaced', 'rejected']]);
  assert.deepEqual([all.meta.counts.unmatched, all.meta.counts.none, all.meta.counts.loan], [5, 1, 1]);
});

test('taking in: every line and what becomes of it, the sums to the last kobo', async () => {
  const taken = await take('3');
  ({ id } = taken);
  assert.equal(taken.repeated, false);
  const m = await page(id);
  assert.deepEqual([m.status, m.lines, m.total, m.readFrom, m.packageId], ['checking', 19, '27310.495', 'history', '2026123']);
  assert.deepEqual([m.sums.toPost, m.sums.unmatched, m.sums.unknown, m.sums.loans, m.sums.notOurs], [
    { lines: 12, amount: '12650.49' }, { lines: 1, amount: '700.00' }, { lines: 1, amount: '50.00' }, { lines: 0, amount: '0.00' }, { lines: 1, amount: '12000.00' },
  ]);
  assert.deepEqual([m.net, m.staff], [{ ours: '130000.00', published: '130000.00', same: true }, { ours: 13, published: 13, same: true }]);
  assert.deepEqual(m.posting.map((f) => [f.fund, f.members, f.amount, f.open, f.otherMonth]), [['Alpha Fund', 7, '11650.50', M, false], ['Beta Fund', 2, '999.99', '202701', true]]);
  assert.deepEqual([m.over, m.aboveOwed.map((f) => [f.fund, f.members, f.amount, f.rows])], [{ [w.funds.a]: '5000.00' }, [['Alpha Fund', 1, '5000.00', [{ serviceNumber: 'TT/1001', name: 'MEMBER2 Test', amount: '5000.00', owed: '0.00', over: '5000.00' }]]]]);
  assert.match(m.posting[1].narration, /^Payroll deductions of December 2026, Rate A, posted in January 2027$/);
  assert.deepEqual(await lines(id, 'list=left-out'), [
    ['TT/1000', 'PR301', '12000.00', 'Not for the ledger'],  ['OLD/9', 'PR401', '1000.00', 'The same deduction again'],
    ['TT/1007', 'PR401', '-100.00', 'The member’s lines do not add up to more than zero'], ['TT/1008', 'PR401', '10.005', 'More than two decimals'],
    ['TT/1004', 'PR401', '1000.00', 'Payroll paid this person nothing in this month'],
  ]);
  assert.deepEqual(await lines(id, 'list=unmatched'), [['XX/7777', 'PR401', '700.00', 'No member has this number']]);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${id}/codes?unmatched=1`)).map((c) => [c.code, c.description, c.lines, c.amount]), [['PR409', 'NAVIP ARREARS', 1, '50.00']]);
  const former = (await ada.get(`/api/payroll/months/${id}/lines?list=matched&q=old5`)).body.data;
  assert.deepEqual(former.map((l) => [l.number, l.serviceNumber, l.former]), [['OLD/5', 'TT/1005', true]]);
  // the same again is the same month; so is asking for it many times at once
  assert.deepEqual(await take('3'), { id, repeated: true });
});

test('short, over and missing are contributions’ own reckoning, with this month counted before it is posted', async () => {
  const of = async (state, fund) => (await ada.get(`/api/payroll/months/${id}/against?state=${state}&fund=${fund}`)).body;
  const rows = (r) => r.data.map((x) => [x.serviceNumber, x.expected, x.received, x.difference]);
  assert.deepEqual(rows(await of('short', w.funds.a)), [['TT/1002', '1000.00', '900.25', '-99.75'], ['TT/1006', '1000.00', '749.50', '-250.50']]);
  assert.deepEqual(rows(await of('over', w.funds.a)), [['TT/1003', '1000.00', '1000.75', '0.75']]);
  assert.deepEqual(rows(await of('missing', w.funds.a)).map((r) => r[0]), ['TT/1004', 'TT/1007', 'TT/1008']);
  // Beta is due from those payroll sends, from the first month: these two and nobody else
  assert.deepEqual([rows(await of('short', w.funds.b)), (await of('missing', w.funds.b)).data.length], [[['TT/1001', '500.00', '499.99', '-0.01']], 0]);
  assert.deepEqual((await of('short', w.funds.a)).meta.counts, { short: 2, over: 1, missing: 3 });
  // and the contributions page has nothing of it yet
  assert.equal((await ada.get(`/api/contributions?month=${M}&status=matched`)).body.meta.total, 0);
});

test('a member put right in Personnel is matched again before it is sent', async () => {
  await db.query("INSERT INTO members (id, service_number, number_key, full_name, surname, other_names, rank_id, class_code) VALUES (15, 'XX/7777', 'XX7777', 'NEWCOMER Test', 'NEWCOMER', 'Test', 1, '3')");
  no(await act(ada, id, 'send'), 409, 'MATCH_AGAIN'); // what is sent is what was seen
  assert.deepEqual(ok(await act(ada, id, 'match')), { id, changed: true, before: 12, toPost: 13 });
  // and back, so that the figures above stand and the line is there for the supplement
  await db.query("UPDATE members SET number_key = 'ZZ1', service_number = 'ZZ/1' WHERE id = 15");
  assert.equal(ok(await act(ada, id, 'match')).toPost, 12);
});

test('sent, then approved by a second person: refused to whoever took it in or sent it, to the wrong version, and to a page that showed another month', async () => {
  ok(await act(ada, id, 'send'));
  no(await act(ada, id, 'approve'), 403, 'SAME_PERSON');
  no(await act(ada, id, 'discard'), 409, 'STATUS_CHANGED');
  no(await ben.post(`/api/payroll/months/${id}/approve`, { version: 1, opens: {} }), 409, 'STATUS_CHANGED');
  no(await act(ben, id, 'approve', { opens: { [w.funds.a]: M, [w.funds.b]: M } }), 409, 'WHAT_IS_POSTED_CHANGED');
  no(await act(ben, id, 'approve', { opens: { [w.funds.a]: M } }), 409, 'WHAT_IS_POSTED_CHANGED');
  no(await act(ben, id, 'approve', { over: {} }), 409, 'ABOVE_OWED');
  no(await act(ben, id, 'approve', { over: { [w.funds.a]: '4999.99' } }), 409, 'ABOVE_OWED');
  no(await act(ben, id, 'reject'), 422, 'VALIDATION_ERROR');
  ok(await act(ben, id, 'reject', { reason: 'Look at the loans first' }));
  assert.equal((await page(id)).rejectReason, 'Look at the loans first');
  // sent by another than who took it in: neither may approve
  ok(await act(ben, id, 'send'));
  no(await act(ada, id, 'approve'), 403, 'SAME_PERSON');
  no(await act(ben, id, 'approve'), 403, 'SAME_PERSON');
});

test('killed half way: nothing is posted', async () => {
  const before = await everything();
  const documents = require('../../src/modules/documents/documents.service'); // eslint-disable-line global-require
  const original = documents.createPosted;
  let calls = 0;
  // the connection dies after the first fund's document and before the second's
  documents.createPosted = async (tx, ...rest) => { calls += 1; if (calls === 2) { tx.connection.destroy(); throw new Error('killed'); } return original(tx, ...rest); };
  try { assert.equal((await act(cal, id, 'approve')).status, 500); } finally { documents.createPosted = original; }
  assert.equal(calls, 2);
  assert.equal(await everything(), before);
});

test('approved by two people at once, and twice by one: posted once, one document a fund, in its open month', async () => {
  const dee = await app.person({ username: 'dee', fund: w.funds.a, may: EVERY });
  const m = await page(id, cal);
  const body = { version: m.version, opens: m.opens, over: m.over };
  const answers = await Promise.all([cal, dee, cal, dee, cal, dee].map((x) => x.post(`/api/payroll/months/${id}/approve`, body)));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409], JSON.stringify(answers.map((r) => r.body)));
  // cal is TT/1000, whose own line is in the month: that stops nobody (PLAN section 10)
  assert.deepEqual([await trustee('a'), await trustee('b')], ['11650.50', '999.99']);
  assert.deepEqual([await ledger.balance({ fundId: w.funds.a, accountId: w.acc.bankA }), await ledger.balance({ fundId: w.funds.b, accountId: w.acc.bankB })], ['0.00', '0.00'], 'the bank does not move');
  assert.deepEqual([await given(1), await given(2), await given(3), await given(7), await given(10), await given(8)], ['-1000.00', '-1000.00', '-900.25', '-749.50', '-1000.00', null]);
  assert.deepEqual([await given(1, 'b'), await given(2, 'b')], ['-500.00', '-499.99']);
  const docs = await db.query("SELECT f.code, d.document_date, d.period, d.total_debit, d.narration, d.entered_by, d.kind FROM documents d JOIN funds f ON f.id = d.fund_id ORDER BY d.id");
  assert.deepEqual(docs.map((d) => [d.code, d.document_date, d.period, d.total_debit, d.kind, d.entered_by]), [['ALP', '2026-12-28', M, '11650.50', 'payroll', ben.userId], ['BET', '2027-01-01', '202701', '999.99', 'payroll', ben.userId]]);
  const keys = await db.query('SELECT source_key FROM payroll_postings ORDER BY id');
  assert.deepEqual(keys.map((k) => k.source_key), ['payroll:ALP:3:202612', 'payroll:BET:3:202612']);
  const after = await page(id);
  assert.deepEqual([after.status, after.sums.posted, after.sums.toPost.lines], ['posted', { lines: 12, amount: '12650.49' }, 0]);
  // what was above what is owed is on the member's loan account, in credit
  const loan = await ledger.findMemberAccount({ fundId: w.funds.a, memberId: 2, type: 'loan' });
  assert.equal(await ledger.balance({ fundId: w.funds.a, accountId: loan }), '-5000.00');
  assert.deepEqual((await db.query('SELECT member_id, in_credit FROM loan_standings WHERE in_credit > 0')).map((x) => [x.member_id, x.in_credit]), [[2, '5000.00']]);
  const credits = (await ada.get(`/api/payroll/months/${id}/credits?posting=${after.postings[0].id}`)).body;
  assert.deepEqual([credits.meta.total, credits.data.find((c) => c.serviceNumber === 'TT/1001').amount], [7, '1000.00']);
});

test('the contributions page now has it, and class 3 is taken: missing is missing', async () => {
  const r = (await ada.get(`/api/contributions?month=${M}`)).body;
  assert.deepEqual([r.meta.received, r.meta.counts.matched, r.meta.counts.short, r.meta.counts.over, r.meta.counts.missing], ['6650.50', 4, 2, 1, 3]);
  const beta = await ada.as(w.funds.b);
  assert.deepEqual((await beta.get(`/api/contributions?month=${M}`)).body.data.map((x) => [x.serviceNumber, x.expected, x.received]), [['TT/1000', '500.00', '500.00'], ['TT/1001', '500.00', '499.99']]);
});

test('a transfer: the same member and code in another class’s month is held out and named', async () => {
  const other = await take('4');
  const m = await page(other.id);
  assert.deepEqual([m.sums.toPost, m.sums.held], [{ lines: 1, amount: '1000.00' }, { lines: 1, amount: '1000.00' }]);
  const [again] = (await ada.get(`/api/payroll/months/${other.id}/lines?list=left-out&state=repeated`)).body.data;
  assert.deepEqual([again.number, again.why, again.repeats], ['TT/1000', 'The same deduction again', { number: 'TT/1000', className: 'Rate A', sameMonth: false }]);
  ok(await act(ada, other.id, 'send'));
  ok(await act(ben, other.id, 'approve'));
  assert.equal(await given(1), '-1000.00');
  assert.equal(await trustee('a'), '12650.50');
});

test('left out before, right now: a supplement with a key of its own, sent and approved by two people', async () => {
  assert.equal((await page(id)).can.sendSupplement, false);
  no(await act(ada, id, 'supplement'), 409, 'NOTHING_TO_POST');
  await db.query("UPDATE members SET number_key = 'XX7777', service_number = 'XX/7777' WHERE id = 15");
  await matchCode('PR409', 'contribution', w.funds.b, '202701'); // from January: not for December's line
  assert.equal(ok(await act(ada, id, 'match')).toPost, 1);
  const m = await page(id);
  assert.deepEqual([m.can.sendSupplement, m.posting.map((x) => [x.fund, x.amount, x.narration])], [true, [['Alpha Fund', '700.00', 'Payroll deductions of December 2026, Rate A, supplement 1']]]);
  ok(await act(ada, id, 'supplement'));
  no(await act(ada, id, 'match'), 409, 'SUPPLEMENT_WAITING');
  no(await act(ada, id, 'reversal', { reason: 'x' }), 409, 'SUPPLEMENT_WAITING');
  no(await act(ada, id, 'supplement/approve'), 403, 'SAME_PERSON');
  ok(await act(ben, id, 'supplement/reject', { reason: 'Not yet' }));
  assert.equal(ok(await act(ada, id, 'supplement')).number, 2);
  const at = await page(id, ben);
  const both = await Promise.all([ben, cal].map((x) => x.post(`/api/payroll/months/${id}/supplement/approve`, { version: at.version, opens: at.opens })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual([await given(15), await trustee('a')], ['-700.00', '13350.50']);
  assert.deepEqual((await db.query("SELECT source_key FROM payroll_postings WHERE supplement_id IS NOT NULL")).map((k) => k.source_key), ['payroll:ALP:3:202612:s2']);
  assert.deepEqual((await page(id)).supplements.map((s) => [s.number, s.status, s.reason]), [[1, 'rejected', 'Not yet'], [2, 'posted', null]]);
});

test('IPPIS: the schedule’s total is typed in and its gap shown; until it is taken nobody of the class is called missing', async () => {
  await p.months('publish', { classCode: '1', period: M });
  await p.months('ippis', '1', M, [line('TT/1012', 'PR401', '1000.00'), line('TT/1012', 'PY01', '5.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  // TT/1013, a lieutenant of class 1, gave nothing: the class has not been taken, so that is not said yet
  const { id: ip } = await take('1');
  assert.deepEqual((await ada.get(`/api/payroll/months/${ip}/against?state=missing`)).body.data.map((x) => x.serviceNumber), ['TT/1013']);
  const states = async () => Object.fromEntries((await ada.get(`/api/contributions?month=${M}`)).body.data.map((x) => [x.serviceNumber, x.status]));
  assert.equal((await states())['TT/1013'], 'not-taken');
  // the total is optional: without it the page says so and the month may go
  assert.deepEqual([(await page(ip)).outside, (await page(ip)).can.send], [{ total: null, gap: null }, true]);
  ok(await act(ada, ip, 'send'));
  assert.equal((await page(ip)).status, 'waiting');
  ok(await act(ben, ip, 'reject', { reason: 'The schedule has come' }));
  for (const total of ['x', '-1', '1.001']) no(await act(ada, ip, 'outside', { total }), 422, 'VALIDATION_ERROR');
  ok(await act(ada, ip, 'outside', { total: '1,250.10' }));
  assert.deepEqual((await page(ip)).outside, { total: '1250.10', gap: '250.10' });
  ok(await act(ada, ip, 'outside', { total: '' })); // entered by mistake: taken out again
  assert.deepEqual((await page(ip)).outside, { total: null, gap: null });
  ok(await act(ada, ip, 'outside', { total: '1250.10' }));
  no(await act(ada, id, 'outside', { total: '1' }), 409, 'STATUS_CHANGED');
  ok(await act(ada, ip, 'send'));
  ok(await act(ben, ip, 'approve'));
  assert.deepEqual([await given(13), (await states())['TT/1013']], ['-1000.00', 'missing']);
});

test('payroll changed a posted month: marked, line by line, and nothing is reversed by itself', async () => {
  const before = await trustee('a');
  const db3 = `\`${p.database}_3\`.py_payhistory`;
  await p.query(`UPDATE ${db3} SET amtthismth12 = 13000 WHERE his_type = 'PR301'`);
  let r = ok(await ada.post(`/api/payroll/months/${id}/compare`));
  assert.deepEqual([r.changed, (await page(id)).payrollNow.differences], [0, { ours: 0, others: 1, posted: 0 }]); // not for the ledger: no change
  await p.query(`UPDATE ${db3} SET amtthismth12 = 1000 WHERE his_empno = 'TT/1002' AND his_type = 'PR401'`);
  await p.query(`DELETE FROM ${db3} WHERE his_empno = 'TT/1003'`);
  await p.months('history', '3', M, [line('TT/1004', 'PY01', '10000.00')]); // paid after all
  await p.months('publish', { classCode: '3', period: M, packageId: 999, staff: 13, net: '130000.00' });
  r = ok(await ada.post('/api/payroll/compare'));
  assert.deepEqual([r.months, r.changed, r.withdrawn, r.unknown], [3, 1, 0, 0]);
  assert.deepEqual((await ada.get(`/api/payroll/months/${id}/differences`)).body.data.map((d) => [d.number, d.code, d.was, d.now, d.posted]), [
    ['TT/1002', 'PR401', '900.25', '1000.00', true], ['TT/1003', 'PR401', '1000.75', null, true], ['TT/1004', 'PR401', null, '1000.00', false],
  ]);
  const m = await page(id);
  assert.deepEqual([m.payrollNow.state, m.status, await trustee('a')], ['changed', 'posted', before]);
  // payroll cannot be asked: the mark stays, and it is said
  await p.query("INSERT INTO sync_runs (run_uuid, package_id, status, started_at) VALUES (UUID(), 1, 'applying', NOW())");
  no(await ada.post(`/api/payroll/months/${id}/compare`), 503, 'PAYROLL_NOT_READ');
  no(await ada.post('/api/payroll/months', { classCode: '2', period: M }), 503, 'PAYROLL_NOT_READ');
  await p.query('UPDATE sync_runs SET finished_at = NOW() WHERE finished_at IS NULL');
  assert.equal((await page(id)).payrollNow.state, 'changed');
});

test('payroll moved a person to another class, with every month they ever had: no change while the amounts are the same', async () => {
  const [was, now] = [`\`${p.database}_4\`.py_payhistory`, `\`${p.database}_2\`.py_payhistory`];
  await p.months('bt05', '2', { year: 2026, month: 12, previous: 12 });
  await p.months('publish', { classCode: '2', period: M });
  await p.months('history', '2', M, [line('TT/1011', 'PR402', '5.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  const two = (await take('2')).id;
  const four = (await db.query("SELECT id FROM payroll_months WHERE class_code = '4'"))[0].id;
  await p.query(`INSERT INTO ${now} SELECT * FROM ${was} WHERE his_empno = 'TT/1010'`);
  await p.query(`DELETE FROM ${was} WHERE his_empno = 'TT/1010'`);
  const state = async (x) => { ok(await ada.post(`/api/payroll/months/${x}/compare`)); return (await page(x)).payrollNow; };
  assert.deepEqual([(await state(four)).state, (await state(two)).state], ['same', 'same']);
  assert.deepEqual([(await state(four)).differences, (await state(two)).differences], [{ ours: 0, others: 1, posted: 0 }, { ours: 0, others: 1, posted: 0 }]);
  // moved, and another amount than was posted: that is a change, and is said in both
  await p.query(`UPDATE ${now} SET amtthismth12 = 1000.01 WHERE his_empno = 'TT/1010' AND his_type = 'PR401'`);
  assert.deepEqual([(await state(four)).state, (await state(two)).state], ['changed', 'changed']);
  await p.query(`INSERT INTO ${was} SELECT * FROM ${now} WHERE his_empno = 'TT/1010'`);
  await p.query(`UPDATE ${was} SET amtthismth12 = 1000 WHERE his_type = 'PR401' AND his_empno = 'TT/1010'`);
  await p.query(`DELETE FROM ${now} WHERE his_empno = 'TT/1010'`);
  assert.deepEqual([(await state(four)).state, (await state(two)).state], ['same', 'same']);
  ok(await act(ada, two, 'discard'));
  await p.months('publish', { classCode: '2', period: M, status: 'withdrawn' });
});

test('reversed whole, every fund and supplement or none, by a second person; then taken again', async () => {
  no(await act(ada, id, 'reversal/approve'), 409, 'STATUS_CHANGED');
  no(await act(ada, id, 'reversal'), 422, 'VALIDATION_ERROR');
  ok(await act(ada, id, 'reversal', { reason: 'Payroll changed it' }));
  no(await act(ada, id, 'reversal/approve'), 403, 'SAME_PERSON');
  ok(await act(ben, id, 'reversal/reject', { reason: 'Wait for the new package' }));
  assert.equal((await page(id)).reversalRefused.reason, 'Wait for the new package');
  ok(await act(ada, id, 'reversal', { reason: 'Payroll changed it' }));
  const at = await page(id, ben);
  const both = await Promise.all([ben, cal, ben].map((x) => x.post(`/api/payroll/months/${id}/reversal/approve`, { version: at.version })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409]);
  // only class 4's 1,000.00 and the IPPIS 1,000.00 are left
  assert.deepEqual([await trustee('a'), await trustee('b'), await given(1), await given(15), await given(2, 'b')], ['2000.00', '0.00', '0.00', '0.00', '0.00']);
  assert.deepEqual((await page(id)).postings.map((x) => !!x.reversal), [true, true, true]);
  const m = await page(id);
  assert.deepEqual([m.status, m.reversal.approvedBy.username, Object.values(m.can).some(Boolean)], ['reversed', m.reversal.approvedBy.username, false]);
  // nobody was sent to Beta in the end
  assert.equal((await (await ada.as(w.funds.b)).get(`/api/contributions?month=${M}`)).body.data.length, 0);

  const again = await take('3');
  assert.ok(again.id !== id && !again.repeated);
  const n = await page(again.id);
  // 11,650.50 + 99.75 (TT/1002) - 1,000.75 (TT/1003) + 1,000.00 (TT/1004) + 700.00 (a member now) - 1,000.00: TT/1000 is in class 4? No: held there, so it stays here
  assert.deepEqual(n.posting.map((f) => [f.fund, f.amount]), [['Alpha Fund', '12449.50'], ['Beta Fund', '999.99']]);
  ok(await act(ada, again.id, 'send'));
  ok(await act(ben, again.id, 'approve'));
  assert.deepEqual([await trustee('a'), await trustee('b')], ['14449.50', '999.99']);
  assert.deepEqual((await db.query("SELECT source_key, reversal_document_id IS NULL AS stands FROM payroll_postings WHERE source_key = 'payroll:ALP:3:202612' ORDER BY id")).map((x) => x.stands), [0, 1]);
  id = again.id;
});

test('withdrawn: marked; a month still being checked is not sent any more; put back, the mark goes', async () => {
  await p.months('bt05', '5', { year: 2026, month: 12, previous: 12 });
  await p.months('publish', { classCode: '5', period: M });
  await p.months('history', '5', M, [line('TT/1011', 'PR401', '1000.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  const five = await take('5');
  for (const c of ['3', '5']) await p.months('publish', { classCode: c, period: M, status: 'withdrawn' });
  assert.equal(ok(await ada.post('/api/payroll/compare')).withdrawn, 2);
  assert.equal((await page(id)).payrollNow.state, 'withdrawn');
  no(await act(ada, five.id, 'send'), 409, 'PAYROLL_CHANGED');
  for (const c of ['3', '5']) await p.months('publish', { classCode: c, period: M });
  assert.equal(ok(await ada.post('/api/payroll/compare')).withdrawn, 0);
  assert.equal((await page(id)).payrollNow.state, 'same');
  ok(await act(ada, five.id, 'discard'));
  no(await ada.get(`/api/payroll/months/${five.id}`), 404, 'NOT_FOUND');
  // discarded, it is there to be taken; by eight at once, it is taken once
  const eight = await Promise.all(Array.from({ length: 8 }, () => ada.post('/api/payroll/months', { classCode: '5', period: M })));
  assert.ok(eight.every((r) => r.status === 200 || (r.status === 409 && r.body.error.code === 'TAKING_IN')), JSON.stringify(eight.map((r) => r.body)));
  assert.equal(new Set(eight.filter((r) => r.status === 200).map((r) => r.body.data.id)).size, 1);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM payroll_months WHERE class_code = '5'"))[0].n, 1);
});

test('one deduction in two classes’ months, approved at the same moment: the database keeps it once', async () => {
  // class 6 is taken in after class 5 and has TT/1011 too, in a code of its own there; then both are sent as if neither had seen the other
  await p.months('bt05', '6', { year: 2026, month: 12, previous: 12 });
  await p.months('publish', { classCode: '6', period: M });
  await p.months('history', '6', M, [line('TT/1011', 'PR401', '1000.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  const five = await take('5');
  const six = await take('6');
  assert.equal((await page(six.id)).sums.toPost.lines, 0);
  ok(await act(ada, five.id, 'send'));
  ok(await act(ada, six.id, 'send'));
  const before = await trustee('a');
  await db.query("UPDATE payroll_lines SET state = 'matched', repeats_id = NULL WHERE month_id = ?", [six.id]); // what a race would leave
  const matching = require('../../src/modules/payroll/payroll.match.repo'); // eslint-disable-line global-require
  const original = matching.match;
  matching.match = async () => {}; // neither sees the other
  try {
    const [a, b] = [await page(five.id, ben), await page(six.id, ben)];
    const both = await Promise.all([[five.id, a], [six.id, b]].map(([x, m]) => ben.post(`/api/payroll/months/${x}/approve`, { version: m.version, opens: m.opens })));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.body)));
    assert.equal(both.find((r) => r.status === 409).body.error.code, 'MATCH_AGAIN');
  } finally { matching.match = original; }
  assert.equal(Number.parseFloat(await trustee('a')) - Number.parseFloat(before), 1000);
});

test('the daily job looks and compares, and fails when payroll cannot be read', async () => {
  jobs.loadAll();
  const run = async (today) => (await jobs.runDue({ today })).find((j) => j.name === 'payroll.compare');
  const done = await run('2026-12-28');
  assert.equal(done.status, 'done', done.note);
  assert.match(done.note, /ready in payroll; \d+ months compared: 0 changed, 0 withdrawn, 0 not compared/);
  await p.query("INSERT INTO sync_runs (run_uuid, package_id, status, started_at) VALUES (UUID(), 1, 'applying', NOW())");
  const failed = await run('2026-12-29');
  assert.equal(failed.status, 'failed');
  await p.query('UPDATE sync_runs SET finished_at = NOW() WHERE finished_at IS NULL');
});

test('Payroll Months and Pay Codes on paper: what the two pages have', async () => {
  const page = ok(await ada.get('/api/payroll/months'));
  const months = await pdfText((await ada.get(`/api/payroll/months/print?month=${page.period}`)).body);
  assert.ok(months.includes('PAYROLL MONTHS') && months.includes(page.label), months.slice(0, 300));
  for (const c of page.rows) assert.ok(months.includes(c.className), c.className);
  const listed = await ada.get('/api/payroll/codes');
  const codes = await pdfText((await ada.get('/api/payroll/codes/print')).body);
  assert.ok(codes.includes('PAY CODES'), codes.slice(0, 300));
  for (const c of listed.body.data) assert.ok(codes.includes(c.code), c.code);
  const none = await app.person({ username: 'noprintpay', fund: w.funds.a, may: ['dashboard.home:view'] });
  for (const url of ['/api/payroll/months/print', '/api/payroll/codes/print']) assert.equal((await none.get(url)).status, 403, url);
});

test('on paper and in Excel, and the audit trail has every step', async () => {
  for (const what of ['summary', 'unmatched', 'discrepancies']) {
    const pdf = await ada.get(`/api/payroll/months/${id}/${what}/print`);
    assert.deepEqual([pdf.status, pdf.body.subarray(0, 5).toString()], [200, '%PDF-'], what);
    const xlsx = await ada.get(`/api/payroll/months/${id}/${what}/excel`);
    assert.deepEqual([xlsx.status, xlsx.body.subarray(0, 2).toString()], [200, 'PK'], what);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.body);
    const cells = wb.worksheets[0].getSheetValues().filter(Boolean).map((r) => r.slice(1));
    assert.ok(cells.some((r) => r[0] === 'Class: Rate A') && cells.some((r) => /^Made by .+ on \d\d\/\d\d\/\d{4}/.test(r[0])), what);
    if (what === 'summary') {
      // the total under the lines is payroll's own total of the month
      const { body } = await ada.get(`/api/payroll/months/${id}`);
      assert.equal(Number(cells.find((r) => r[0] === 'Total')[4]), Number(body.data.total)); // text when it has a third decimal
    }
  }
  // the summary carries our own total of each code, and for IPPIS the schedule's total or that there is none
  const { body: { data: own } } = await ada.get(`/api/payroll/months/${id}/codes`);
  const summary = await pdfText((await ada.get(`/api/payroll/months/${id}/summary/print`)).body);
  assert.ok(own.length > 2 && summary.includes('By Pay Code'), summary);
  for (const c of own) assert.ok(summary.includes(c.code) && summary.includes(c.amount.replace(/\B(?=(\d{3})+\.)/g, ',')), `${c.code} ${c.amount}: ${summary}`);
  const [{ id: ippis }] = await db.query("SELECT id FROM payroll_months WHERE class_code = '1' ORDER BY id LIMIT 1");
  const paper = async () => pdfText((await ada.get(`/api/payroll/months/${ippis}/summary/print`)).body);
  assert.match(await paper(), /Total on the IPPIS Schedule ₦ ?1,250\.10 Schedule Less Our IPPIS Lines ₦ ?250\.10/);
  await db.query('UPDATE payroll_months SET outside_total = NULL WHERE id = ?', [ippis]);
  assert.match(await paper(), /Total on the IPPIS Schedule Not entered/);
  const trail = await db.query("SELECT username, action, record_id FROM audit_trail WHERE table_name = 'payroll_months'");
  assert.ok(trail.length > 20 && trail.some((t) => t.record_id === 'Rate A, December 2026'));
});

test('the books agree with themselves at the end', async () => {
  const found = await ledger.check({});
  assert.deepEqual([found.problems, found.entries > 10], [[], true]);
});
