'use strict';

/*
 * Who is due in a fund, as the fund says (docs/PLAN.md section 10, 29/12/2026): in Alpha Fund every active member, in
 * Beta Fund only those payroll sends, each from the first month it sent one. Six seamen of class 5; a seaman gives
 * 1,000.00 a month to either fund from December 2026. The figures are worked out by hand beside each step.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('contributions_due');
const { start, EVERY } = require('./api');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const { credits } = require('../../src/modules/contributions/contributions.credits');

const { db } = h;
let w;
let app;
let ada; // enters, in Beta Fund
let ben; // approves, in Beta Fund
let alpha; // ada in Alpha Fund
let december;
let january;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
/** { member id: [expected, received, difference, status] } of a month. */
const month = async (who, period) => Object.fromEntries((await who.get(`/api/contributions?month=${period}`)).body.data.map((r) => [r.memberId, [r.expected, r.received, r.difference, r.status]]));
const meta = async (who, period) => (await who.get(`/api/contributions?month=${period}`)).body.meta;

/** What the payroll link will do for class 5. sent: { member id: amount }. */
async function takeIn(fundId, period, date, sent) {
  const sourceKey = `payroll:${fundId}:navy:5:${period}`;
  const items = Object.entries(sent).map(([id, amount]) => ({ memberId: Number(id), amount }));
  return ledger.transaction(async (tx) => {
    const { lines, total } = await credits(tx, w.people.approve, { fundId, period, classCode: '5', sourceKey, items });
    return documents.createPosted(tx, w.people.approve, {
      fundId, kind: 'journal', date, reference: 'Payroll', narration: `Contributions ${period}`, sourceKey, enteredBy: w.people.enter.userId, enteredAt: null,
      lines: [{ accountId: fundId === w.funds.a ? w.acc.bankA : w.acc.bankB, debit: total, credit: '0.00', memo: '' }, ...lines],
    });
  });
}
async function reverse(id, date) {
  const posted = ok(await ada.get(`/api/documents/${id}`));
  const back = ok(await ada.post(`/api/documents/${id}/reverse`, { version: posted.version, date, reason: 'Wrong file' }), 201);
  ok(await ben.post(`/api/documents/${back.id}/approve`, { version: back.version }));
}

test.before(async () => {
  await h.create();
  w = await h.world({ members: 6 });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
  await db.query("UPDATE members SET class_code = '5', rank_id = 1");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', 1, 'SM' FROM members");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.b, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.b, may: EVERY });
  alpha = await ada.as(w.funds.a);
  const benInAlpha = await ben.as(w.funds.a);
  for (const [enters, approves] of [[ada, ben], [alpha, benInAlpha]]) {
    const { id } = ok(await enters.post('/api/contributions/rates', { from: '202612', amounts: [{ rankId: 1, amount: '1000' }] }), 201);
    ok(await approves.post(`/api/contributions/rates/${id}/approve`));
  }
});
test.after(async () => { await app.stop(); await h.drop(); });

test('a fund says who is due: every active member unless it is changed on Fund Type, and the change is audited', async () => {
  const before = ok(await ada.get(`/api/funds/${w.funds.b}`));
  assert.deepEqual([before.who, before.whoText], ['everyone', 'Every active member']);
  assert.deepEqual(ok(await ada.get('/api/funds/choices')).who, [{ id: 'everyone', text: 'Every active member' }, { id: 'sent', text: 'Those payroll sends' }]);
  const form = { name: before.name, ...Object.fromEntries(before.accounts.map((a) => [a.key, a.id])) };
  no(await ada.put(`/api/funds/${w.funds.b}`, { ...form, who: 'nobody' }), 422, 'VALIDATION_ERROR');
  assert.deepEqual([(await meta(ada, '202612')).who, (await meta(ada, '202612')).members], ['everyone', 6]);
  assert.equal(ok(await ada.put(`/api/funds/${w.funds.b}`, { ...form, who: 'sent' })).whoText, 'Those payroll sends');
  // a form that does not name it leaves it as it is
  assert.equal(ok(await ada.put(`/api/funds/${w.funds.b}`, form)).who, 'sent');
  const seen = await db.query("SELECT changes FROM audit_trail WHERE table_name = 'funds' AND record_id = 'BET' ORDER BY id");
  assert.ok(JSON.stringify(seen).includes('contributions_due'), 'the change is not in the audit trail');
});

test('before payroll sends anything nobody is due in such a fund, and everyone is in the other', async () => {
  assert.deepEqual(await month(ada, '202612'), {});
  const m = await meta(ada, '202612');
  assert.deepEqual([m.who, m.anySent, m.members, m.expectedAll, m.withoutAmount], ['sent', false, 0, '0.00', []]);
  // 6 x 1,000.00
  const other = await meta(alpha, '202612');
  assert.deepEqual([other.who, other.members, other.expectedAll], ['everyone', 6, '6000.00']);
  const own = ok(await ada.get('/api/members/1/contributions')).map((f) => [f.fund, f.who, f.isDue, f.amount]);
  assert.deepEqual(own, [['Alpha Fund', 'everyone', true, '1000.00'], ['Beta Fund', 'sent', false, null]]);
});

test('the first month: whoever was never sent is not missing; in a fund of everyone the same month has them missing', async () => {
  const sent = { 1: '1000.00', 2: '1000.00', 3: '900.00' };
  december = await takeIn(w.funds.b, '202612', '2026-12-28', sent);
  await takeIn(w.funds.a, '202612', '2026-12-28', sent);
  const came = { 1: ['1000.00', '1000.00', '0.00', 'matched'], 2: ['1000.00', '1000.00', '0.00', 'matched'], 3: ['1000.00', '900.00', '-100.00', 'short'] };
  const missing = ['1000.00', '0.00', '-1000.00', 'missing'];
  assert.deepEqual(await month(ada, '202612'), came);
  assert.deepEqual(await month(alpha, '202612'), { ...came, 4: missing, 5: missing, 6: missing });
  // Beta: 3,000.00 due, 2,900.00 came. Alpha: 6,000.00 due, the same came
  const [b, a] = [await meta(ada, '202612'), await meta(alpha, '202612')];
  assert.deepEqual([b.expected, b.received, b.difference], ['3000.00', '2900.00', '-100.00']);
  assert.deepEqual([a.expected, a.received, a.difference], ['6000.00', '2900.00', '-3100.00']);
});

test('sent and then stopped is missing; first sent in January is due from January, not before', async () => {
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202612'", [w.funds.b]);
  await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202701', 'open')", [w.funds.b, w.funds.b]);
  january = await takeIn(w.funds.b, '202701', '2027-01-28', { 1: '1000.00', 5: '1000.00' });
  assert.deepEqual(await month(ada, '202701'), {
    1: ['1000.00', '1000.00', '0.00', 'matched'], 2: ['1000.00', '0.00', '-1000.00', 'missing'], 3: ['1000.00', '0.00', '-1000.00', 'missing'], 5: ['1000.00', '1000.00', '0.00', 'matched'],
  });
  // 4,000.00 due, 2,000.00 came
  const m = await meta(ada, '202701');
  assert.deepEqual([m.expected, m.received, m.difference], ['4000.00', '2000.00', '-2000.00']);
  assert.deepEqual(Object.keys(await month(ada, '202612')), ['1', '2', '3']);
  // member 5's own record begins in January; member 2's has both months
  const beta = async (id) => ok(await ada.get(`/api/members/${id}/contributions`)).find((f) => f.fund === 'Beta Fund');
  assert.deepEqual((await beta(5)).months.map((x) => [x.month, x.status]), [['202701', 'matched']]);
  assert.deepEqual((await beta(2)).months.map((x) => [x.month, x.status]), [['202701', 'missing'], ['202612', 'matched']]);
  assert.deepEqual([(await beta(2)).isDue, (await beta(2)).amount, (await beta(4)).isDue, (await beta(4)).months], [true, '1000.00', false, []]);
  // one who has left is not due any more, sent before or not
  await db.query("UPDATE members SET status = 'left', date_left = '2026-12-31' WHERE id = 3");
  assert.deepEqual(Object.keys(await month(ada, '202701')), ['1', '2', '5']);
});

test('two records made one: what payroll sent for either makes the one due', async () => {
  // member 4 was never sent and their number is gone; they are member 5 now, sent in January. The older record, 4, stays
  const refreshId = (await db.query("INSERT INTO member_refreshes (status, finished_at) VALUES ('done', NOW())")).insertId;
  await db.query("UPDATE members SET in_payroll = 0, gone_on = '2027-01-31' WHERE id = 4");
  await db.query("INSERT INTO member_settlements (member_id, open_member_id, kind, refresh_id) VALUES (4, 4, 'gone', ?)", [refreshId]);
  const question = async () => (await db.query('SELECT * FROM member_settlements WHERE open_member_id = 4'))[0];
  assert.equal((await month(ada, '202701'))[4], undefined);
  const q = await question();
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 5, reason: 'One person', version: q.version }));
  const { memberId } = ok(await ben.post(`/api/members/settle/${q.id}/approve`, { version: (await question()).version }));
  assert.equal(memberId, 4);
  assert.deepEqual(await month(ada, '202701'), {
    1: ['1000.00', '1000.00', '0.00', 'matched'], 2: ['1000.00', '0.00', '-1000.00', 'missing'], 4: ['1000.00', '1000.00', '0.00', 'matched'],
  });
});

test('a reversed month does not count: whoever had only that one is due nothing', async () => {
  await reverse(december.id, '2027-01-29');
  // member 2 was sent in December alone. 1 and 4 (as 5) were sent in January too
  assert.deepEqual(await month(ada, '202612'), {});
  assert.deepEqual(Object.values(await month(ada, '202701')).map((r) => r[3]), ['matched', 'matched']);
  assert.equal((await month(ada, '202701'))[2], undefined);
  await reverse(january.id, '2027-01-29');
  assert.deepEqual([await month(ada, '202701'), (await meta(ada, '202701')).anySent], [{}, false]);
  assert.deepEqual((await ledger.check()).problems, []);
});
