'use strict';

/*
 * Contributions: the amounts of each rank and when they apply, what was due from each member against what came, and
 * the credits the payroll link posts. Alpha Fund: Seaman 1,000.00, Lieutenant 2,500.50 from December 2026.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('contributions');
const { pdfText, heading } = require('./pdf');
const { start, EVERY } = require('./api');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const { credits } = require('../../src/modules/contributions/contributions.credits');

const { db } = h;
let w;
let app;
let ada;
let ben;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const both = (sm, lt) => [{ rankId: 1, amount: sm }, { rankId: 2, amount: lt }];
/** { number: [expected, received, difference, status] } of a month. */
const month = async (period, query = '') => Object.fromEntries((await ada.get(`/api/contributions?month=${period}${query}`)).body.data.map((r) => [r.serviceNumber, [r.expected, r.received, r.difference, r.status]]));

/** What the payroll link will do: credit the members and debit the bank, in one posting. */
async function takeIn(period, classCode, items, sourceKey = `payroll:ALP:navy:${classCode}:${period}`) {
  return ledger.transaction(async (tx) => {
    const { lines, total } = await credits(tx, w.people.approve, { fundId: w.funds.a, period, classCode, sourceKey, items });
    return documents.createPosted(tx, w.people.approve, {
      fundId: w.funds.a, kind: 'journal', date: '2026-12-28', reference: 'Payroll', narration: `Contributions ${period}`, sourceKey, enteredBy: w.people.enter.userId, enteredAt: null,
      lines: [{ accountId: w.acc.bankA, debit: total, credit: '0.00', memo: '' }, ...lines],
    });
  });
}

test.before(async () => {
  await h.create();
  w = await h.world({ members: 8 });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Lieutenant', 'LT', 2), (3, 'Retired rank', 'OLD', 3)");
  await db.query('UPDATE ref_rank SET is_active = 0 WHERE id = 3');
  // 1 to 4 are class 5: three seamen and a lieutenant. 5 and 6 are class 1. 7 has a rank with no amount, 8 has left
  await db.query("UPDATE members SET class_code = IF(id < 5, '5', '1')");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', IF(id IN (4, 5), 2, IF(id = 7, NULL, 1)), 'x' FROM members");
  await db.query("UPDATE members SET rank_id = IF(id IN (4, 5), 2, IF(id = 7, NULL, 1))");
  await db.query("UPDATE member_ranks SET rank_text = 'XYZ' WHERE member_id = 7");
  await db.query("UPDATE members SET status = 'left', date_left = '2026-11-30' WHERE id = 8");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
});
test.after(async () => { await app.stop(); await h.drop(); });

test('new amounts: every rank above zero, from a month that is not closed, by two people', async () => {
  no(await ada.post('/api/contributions/rates', { from: '202611', amounts: both('1', '2') }), 422, 'VALIDATION_ERROR');
  no(await ada.post('/api/contributions/rates', { from: '202612', amounts: [{ rankId: 1, amount: '1000' }] }), 422, 'VALIDATION_ERROR');
  no(await ada.post('/api/contributions/rates', { from: '202612', amounts: both('1000', '0') }), 422, 'VALIDATION_ERROR');
  no(await ada.post('/api/contributions/rates', { from: '202612', amounts: both('1000', '2500.505') }), 422, 'VALIDATION_ERROR');
  const { id } = ok(await ada.post('/api/contributions/rates', { from: '202612', amounts: both('1000', '2500.50') }), 201);
  no(await ben.post('/api/contributions/rates', { from: '202701', amounts: both('1', '2') }), 409, 'STATUS_CHANGED');
  assert.deepEqual(await month('202612'), {}, 'amounts nobody approved were counted');
  no(await ada.post(`/api/contributions/rates/${id}/approve`), 403, 'SAME_PERSON');
  const all = await Promise.all([ben.post(`/api/contributions/rates/${id}/approve`), ben.post(`/api/contributions/rates/${id}/approve`)]);
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409]);
  no(await ada.post('/api/contributions/rates', { from: '202612', amounts: both('9', '9') }), 409, 'MONTH_HAS_AMOUNTS');
  const s = ok(await ada.get('/api/contributions/rates'));
  assert.deepEqual([s.inForce.from, s.inForce.amounts.map((a) => a.amount), s.waiting], ['202612', ['1000.00', '2500.50'], null]);
  // one of another fund is not found
  const beth = await ben.as(w.funds.b);
  no(await beth.post(`/api/contributions/rates/${id}/reject`, { reason: 'x' }), 404, 'NOT_FOUND');
});

test('due: every active member with an amount for the rank; the rest are counted, not dropped in silence', async () => {
  const r = await ada.get('/api/contributions?month=202612');
  assert.deepEqual(await month('202612'), {
    'TT/1000': ['1000.00', null, null, 'not-taken'], 'TT/1001': ['1000.00', null, null, 'not-taken'], 'TT/1002': ['1000.00', null, null, 'not-taken'], 'TT/1003': ['2500.50', null, null, 'not-taken'],
    'TT/1004': ['2500.50', null, null, 'not-taken'], 'TT/1005': ['1000.00', null, null, 'not-taken'],
  });
  // 4 x 1,000.00 + 2 x 2,500.50 = 9,001.00
  assert.deepEqual([r.body.meta.expectedAll, r.body.meta.expected, r.body.meta.taken, r.body.meta.members], ['9001.00', '0.00', 0, 6]);
  assert.deepEqual(r.body.meta.withoutAmount, [{ rank: 'XYZ', members: 1 }]);
  assert.equal((await ada.get('/api/contributions/discrepancies?month=202612')).body.meta.total, 0);
  // before the amounts began, nothing was due
  assert.deepEqual(await month('202611'), {});
});

test('received: matched, short, over, missing; a class not taken in yet is none of them', async () => {
  // class 5: 1,000.00 as due; 999.99 is short by a kobo; nothing for member 3; 3,000.00 is 499.50 over
  const doc = await takeIn('202612', '5', [{ memberId: 1, amount: '1000.00' }, { memberId: 2, amount: '999.99' }, { memberId: 4, amount: '3000.00' }]);
  assert.deepEqual(await month('202612'), {
    'TT/1000': ['1000.00', '1000.00', '0.00', 'matched'], 'TT/1001': ['1000.00', '999.99', '-0.01', 'short'], 'TT/1002': ['1000.00', '0.00', '-1000.00', 'missing'], 'TT/1003': ['2500.50', '3000.00', '499.50', 'over'],
    'TT/1004': ['2500.50', null, null, 'not-taken'], 'TT/1005': ['1000.00', null, null, 'not-taken'],
  });
  const { meta } = (await ada.get('/api/contributions?month=202612')).body;
  // due of the class 5,500.50; came 4,999.99; short by 500.51
  assert.deepEqual([meta.expected, meta.received, meta.difference, meta.counts], ['5500.50', '4999.99', '-500.51', { matched: 1, short: 1, over: 1, missing: 1, different: 3 }]);
  const disc = (await ada.get('/api/contributions/discrepancies?month=202612')).body.data;
  assert.deepEqual(disc.map((r) => [r.serviceNumber, r.note]), [['TT/1001', 'Less than the amount for the rank'], ['TT/1002', 'Nothing came from payroll'], ['TT/1003', 'More than the amount for the rank']]);
  assert.deepEqual(Object.keys(await month('202612', '&status=short')), ['TT/1001']);
  assert.deepEqual(Object.keys(await month('202612', '&q=tt1003')), ['TT/1003']);
  // the books: each member's own account, and the bank
  const own = async (id) => ledger.balance({ fundId: w.funds.a, accountId: await ledger.findMemberAccount({ fundId: w.funds.a, memberId: id, type: 'contribution' }) });
  assert.deepEqual([await own(1), await own(2), await own(4)], ['-1000.00', '-999.99', '-3000.00']);
  assert.equal(await ledger.findMemberAccount({ fundId: w.funds.a, memberId: 3, type: 'contribution' }), null);
  await assert.rejects(takeIn('202612', '5', [{ memberId: 1, amount: '1.00' }]), { code: 'ALREADY_POSTED' });

  // the posting is reversed: the money is not received any more, and the month may be taken in again
  const posted = ok(await ada.get(`/api/documents/${doc.id}`));
  const back = ok(await ada.post(`/api/documents/${doc.id}/reverse`, { version: posted.version, date: '2026-12-28', reason: 'Wrong file' }), 201);
  assert.equal((await month('202612'))['TT/1000'][3], 'matched', 'a reversal nobody approved was counted');
  ok(await ben.post(`/api/documents/${back.id}/approve`, { version: back.version }));
  assert.equal((await month('202612'))['TT/1000'][3], 'not-taken');
  await takeIn('202612', '5', [{ memberId: 1, amount: '1000.00' }, { memberId: 2, amount: '1000.00' }, { memberId: 3, amount: '1000.00' }, { memberId: 4, amount: '2500.50' }]);
  assert.deepEqual((await ada.get('/api/contributions?month=202612')).body.meta.counts, { matched: 4, short: 0, over: 0, missing: 0, different: 0 });
  assert.deepEqual([await own(2), (await ledger.check()).problems], ['-1000.00', []]);
});

test('a member who is not due but for whom something came is over', async () => {
  await takeIn('202612', '1', [{ memberId: 5, amount: '2500.50' }, { memberId: 6, amount: '1000.00' }, { memberId: 7, amount: '5.00' }, { memberId: 8, amount: '7.00' }]);
  const m = await month('202612');
  assert.deepEqual([m['TT/1006'], m['TT/1007']], [['0.00', '5.00', '5.00', 'over'], ['0.00', '7.00', '7.00', 'over']]);
});

test('new amounts leave a past month as it was; a new rank counts from the month it came; last month is compared', async () => {
  const { id } = ok(await ada.post('/api/contributions/rates', { from: '202701', amounts: both('1100', '2600') }), 201);
  ok(await ben.post(`/api/contributions/rates/${id}/approve`));
  assert.equal(ok(await ada.get('/api/contributions/rates')).sets.find((s) => s.id === id).state, 'to-come');
  // member 1 is a lieutenant from 15 January
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) VALUES (1, '2027-01-15', 2, 'LT')");
  assert.equal((await month('202612'))['TT/1000'][0], '1000.00');
  const jan = (await ada.get('/api/contributions?month=202701')).body.data;
  assert.deepEqual(jan.slice(0, 2).map((r) => [r.serviceNumber, r.expected, r.previous]), [['TT/1000', '2600.00', '1000.00'], ['TT/1001', '1100.00', '1000.00']]);
  // January's 1,100.00 is what is due, and 100.00 more than December's: it is shown among what changed
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202612'", [w.funds.a]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202701', 'open')", [w.funds.a, w.funds.a]);
  await ledger.transaction(async (tx) => {
    const { lines, total } = await credits(tx, w.people.approve, { fundId: w.funds.a, period: '202701', classCode: '5', sourceKey: 'payroll:jan', items: [{ memberId: 2, amount: '1100.00' }] });
    await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'payroll', date: '2027-01-28', reference: 'P', narration: 'January', sourceKey: 'payroll:jan', enteredBy: w.people.enter.userId, enteredAt: null, lines: [{ accountId: w.acc.bankA, debit: total, credit: '0.00', memo: '' }, ...lines] });
  });
  const changed = (await ada.get('/api/contributions/discrepancies?month=202701&q=tt1001')).body.data;
  assert.deepEqual(changed.map((r) => [r.status, r.note]), [['matched', 'Changed from last month by +100.00']]);
});

test('a member’s own months, beside the total to date', async () => {
  const [alpha, beta] = ok(await ada.get('/api/members/2/contributions'));
  // December 1,000.00 and January 1,100.00
  assert.deepEqual([alpha.fund, alpha.toDate, alpha.amount], ['Alpha Fund', '2100.00', '1100.00']);
  assert.deepEqual(alpha.months.map((m) => [m.month, m.expected, m.received, m.status]), [['202701', '1100.00', '1100.00', 'matched'], ['202612', '1000.00', '1000.00', 'matched']]);
  assert.deepEqual([beta.fund, beta.toDate, beta.amount, beta.months], ['Beta Fund', '0.00', null, []]);
});

test('amounts for a month that was closed while they waited are not approved', async () => {
  const { id } = ok(await ada.post('/api/contributions/rates', { from: '202702', amounts: both('1200', '2700') }), 201);
  await db.query("UPDATE contribution_rate_sets SET from_period = '202612' WHERE id = ?", [id]);
  no(await ben.post(`/api/contributions/rates/${id}/approve`), 409, 'PERIOD_NOT_OPEN');
  ok(await ben.post(`/api/contributions/rates/${id}/reject`, { reason: 'Too late' }));
});

test('the credits refuse a member twice, nothing, and an amount that is not above zero', async () => {
  for (const items of [[], [{ memberId: 1, amount: '0.00' }], [{ memberId: 1, amount: '-5' }], [{ memberId: 1, amount: '1' }, { memberId: 1, amount: '2' }]]) await assert.rejects(takeIn('202701', '9', items, 'payroll:bad'));
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM contribution_batches WHERE source_key = 'payroll:bad'"))[0].n, 0);
});

test('the printouts: only for whoever may see the page, only of the fund in view, approved amounts alone', async () => {
  const pdf = (r) => assert.deepEqual([r.status, r.type, r.body.subarray(0, 5).toString()], [200, 'application/pdf', '%PDF-'], JSON.stringify(r.status));
  const sets = ok(await ada.get('/api/contributions/rates')).sets;
  const approved = sets.find((s) => s.decidedBy && !['waiting', 'rejected'].includes(s.state));
  const rejected = sets.find((s) => s.state === 'rejected');
  const urls = ['/api/contributions/print?month=202612', '/api/contributions/discrepancies/print?month=202612', `/api/contributions/rates/${approved.id}/print`, '/api/members/2/statement/print'];
  for (const url of urls) pdf(await ada.get(url));
  no(await ada.get(`/api/contributions/rates/${rejected.id}/print`), 409, 'STATUS_CHANGED');
  const waiting = sets.find((s) => s.state === 'waiting');
  if (waiting) assert.match(await pdfText((await ada.get(`/api/contributions/rates/${waiting.id}/print`)).body), /NOT YET APPROVED/);
  const elsewhere = await ada.as(w.funds.b);
  no(await elsewhere.get(`/api/contributions/rates/${approved.id}/print`), 404, 'NOT_FOUND');
  const none = await app.person({ username: 'noprint', fund: w.funds.a, may: ['dashboard.home:view'] });
  for (const url of urls) assert.equal((await none.get(url)).status, 403, url);
});

test('a fund that takes no contributions: its pages say so without an error, and nothing is entered or printed', async () => {
  const id = (await db.query("INSERT INTO funds (code, name, started_on, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id) SELECT 'NON', 'None Fund', started_on, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id FROM funds WHERE id = ?", [w.funds.a])).insertId;
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202612', 'open')", [id, id]);
  const there = await ada.as(id);
  for (const url of ['/api/contributions', '/api/contributions/discrepancies', '/api/contributions/rates']) {
    const r = await there.get(url);
    assert.deepEqual([r.status, r.body], [200, { data: null, meta: { takesNone: true } }], url);
  }
  no(await there.get('/api/contributions/print'), 409, 'NO_CONTRIBUTIONS');
  no(await there.post('/api/contributions/rates', { from: '202612', amounts: both('1', '1') }), 409, 'NO_CONTRIBUTIONS');
});

test('Contract and Retired may have an amount; blank, none is due from them and nobody is reported as left out; a member who has left is not due', async () => {
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order, amount_optional) VALUES (21, 'Contract', 'CONTRACT', 21, 1), (22, 'Retired', 'RETIRED', 22, 1)");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) VALUES (1, '2026-12-01', 21, 'CONTRACT'), (2, '2026-12-01', 22, 'RETIRED'), (8, '2026-10-01', 22, 'RETIRED')");
  const [adaB, benB] = [await ada.as(w.funds.b), await ben.as(w.funds.b)];
  const enter = async (from, more) => {
    const { id } = ok(await adaB.post('/api/contributions/rates', { from, amounts: [...both('1000', '2500.50'), ...more] }), 201);
    ok(await benB.post(`/api/contributions/rates/${id}/approve`));
    return id;
  };
  no(await adaB.post('/api/contributions/rates', { from: '202612', amounts: [...both('1000', ''), { rankId: 21, amount: '5' }] }), 422, 'VALIDATION_ERROR');
  no(await adaB.post('/api/contributions/rates', { from: '202612', amounts: [...both('1000', '1'), { rankId: 21, amount: '0' }] }), 422, 'VALIDATION_ERROR');
  const first = await enter('202612', [{ rankId: 21, amount: '' }, { rankId: 22, amount: '300' }]);
  const later = await enter('202701', [{ rankId: 21, amount: '450.25' }]);
  const { sets, ranks } = ok(await adaB.get('/api/contributions/rates'));
  const amounts = (id) => sets.find((s) => s.id === id).amounts.map((a) => [a.code, a.amount]);
  assert.deepEqual([ranks.map((r) => r.optional), amounts(first).sort(), amounts(later).sort()], [[false, false, true, true],
    [['CONTRACT', null], ['LT', '2500.50'], ['RETIRED', '300.00'], ['SM', '1000.00']], [['CONTRACT', '450.25'], ['LT', '2500.50'], ['RETIRED', null], ['SM', '1000.00']]]);
  const dues = async (m) => { const { body } = await adaB.get(`/api/contributions?month=${m}`); return [Object.fromEntries(body.data.map((r) => [r.serviceNumber, r.expected])), body.meta.expectedAll, body.meta.withoutAmount]; };
  // seamen 3 and 6, lieutenants 4 and 5. December: member 2 retired 300.00, 2 x 1,000.00 + 2 x 2,500.50 + 300.00 = 7,301.00
  const rest = { 'TT/1002': '1000.00', 'TT/1003': '2500.50', 'TT/1004': '2500.50', 'TT/1005': '1000.00' };
  assert.deepEqual(await dues('202612'), [{ 'TT/1001': '300.00', ...rest }, '7301.00', [{ rank: 'XYZ', members: 1 }]]);
  // Contract gives 450.25 from January, and Retired nothing any more: 7,451.25
  await db.query("UPDATE fund_periods SET period = '202701' WHERE fund_id = ? AND status = 'open'", [w.funds.b]);
  const january = await dues('202701');
  assert.equal(january[0]['TT/1001'], undefined);
  // ranks of January are what the earlier test gave member 1 (a lieutenant again from 15/01/2027)
  assert.deepEqual([january[0]['TT/1000'], january[1]], ['2500.50', '9501.50']);
  const paper = await pdfText((await adaB.get(`/api/contributions/rates/${first}/print`)).body);
  for (const part of [heading('Beta Fund', 'CONTRIBUTION PAYABLE AND ACCRUING'), 'From December 2026', 'Contract: none due', '₦300.00']) assert.ok(paper.includes(part), `${part}: ${paper}`);
});
