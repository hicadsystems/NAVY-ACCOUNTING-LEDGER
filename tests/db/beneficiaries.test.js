'use strict';

/* Beneficiaries: entered whole, in force once a second person approves, the ones before kept, and never one's own. */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('beneficiaries');
const { start, EVERY } = require('./api');

const { db } = h;
let w;
let app;
let ada;
let ben;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code, field) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); if (field) assert.ok(JSON.stringify(r.body.error).includes(`"${field}"`), JSON.stringify(r.body)); };
const at = (id, more = '') => `/api/members/${id}/beneficiaries${more}`;
const row = (name, share, over = {}) => ({ name, relationshipId: 1, share, phone: '', address: '', bankId: null, accountNumber: '', ...over });
/** What the person is looking at, as the screen sends it back. */
const seen = async (who, id) => { const s = ok(await who.get(at(id))); return { inForce: s.inForce && s.inForce.id, waiting: s.waiting && s.waiting.id, version: s.waiting && s.waiting.version }; };
const send = async (who, id, rows) => who.put(at(id), { ...(await seen(who, id)), rows });
const force = async (id) => { const s = ok(await ada.get(at(id))).inForce; return s && s.rows.map((r) => [r.name, r.share]); };

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO ref_relationship (id, name, code, is_active) VALUES (1, 'Wife', 'WF', 1), (2, 'Son', 'SN', 1), (3, 'Uncle', 'UN', 0)");
  await db.query("INSERT INTO ref_bank (id, name, is_active) VALUES (1, 'Test Bank', 1)");
  await db.query("INSERT INTO member_family (member_id, kind, payroll_key, first_name, last_name, relationship, phone) VALUES (1, 'kin', 'a', 'Halima', 'BELLO', 'wf', '08001'), (1, 'child', '1', NULL, NULL, NULL, NULL)");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
});
test.after(async () => { await app.stop(); await h.drop(); });

test('payroll’s next of kin are beside them to pick from; a child without a name is not', async () => {
  const s = ok(await ada.get(at(1)));
  assert.deepEqual(s.fromPayroll, [{ name: 'BELLO Halima', from: 'Next of Kin', relationship: 'Wife', relationshipId: 1, phone: '08001' }]);
  assert.deepEqual([s.inForce, s.waiting, s.past], [null, null, 0]);
});

test('every mistake is told, with the row it is on', async () => {
  const bad = await send(ada, 1, [row('', '50'), row('Halima', '33.333'), row('Musa', '0', { relationshipId: 3 }), row('Ladi', '10', { accountNumber: '12' }), row('Uche', '101', { relationshipId: null, phone: 'x' })]);
  no(bad, 422, 'VALIDATION_ERROR');
  const fields = Object.keys(bad.body.error.fields || bad.body.error.details || {}).sort();
  assert.deepEqual(fields, ['rows.0.name', 'rows.1.share', 'rows.2.relationshipId', 'rows.2.share', 'rows.3.accountNumber', 'rows.3.bankId', 'rows.4.phone', 'rows.4.relationshipId', 'rows.4.share']);
  // 33.33 + 33.33 + 33.35 = 100.01
  no(await send(ada, 1, [row('A', '33.33'), row('B', '33.33'), row('C', '33.35')]), 422, 'VALIDATION_ERROR', 'total');
  no(await send(ada, 1, [row('A', '10'), row(' a ', '10')]), 422, 'VALIDATION_ERROR', 'rows.1.name');
  no(await send(ada, 1, []), 422, 'VALIDATION_ERROR');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM beneficiary_sets'))[0].n, 0);
});

test('a change counts once a second person approves it, and the ones before are kept', async () => {
  // 33.33 + 33.33 + 33.34 = 100.00 exactly
  ok(await send(ada, 1, [row('Halima', '33.33'), row('Musa', '33.33', { relationshipId: 2 }), row('Ladi', '33.34', { bankId: 1, accountNumber: '0123456789' })]));
  assert.equal(await force(1), null);
  const s = await seen(ada, 1);
  no(await ada.post(at(1, '/approve'), s), 403, 'SAME_PERSON');
  const both = await Promise.all([ben.post(at(1, '/approve'), s), ben.post(at(1, '/approve'), s)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual(await force(1), [['Halima', '33.33'], ['Musa', '33.33'], ['Ladi', '33.34']]);

  ok(await send(ada, 1, [row('Halima', '60')]));
  assert.equal((await force(1)).length, 3, 'the ones in force changed before anyone approved');
  // ben improves what waits, so he cannot approve it either
  ok(await send(ben, 1, [row('Halima', '60'), row('Musa', '30.5', { relationshipId: 2 })]));
  no(await ben.post(at(1, '/approve'), await seen(ben, 1)), 403, 'SAME_PERSON');
  no(await ada.post(at(1, '/approve'), await seen(ada, 1)), 403, 'SAME_PERSON');
  const third = await app.person({ username: 'third1', fund: w.funds.a, may: EVERY });
  ok(await third.post(at(1, '/approve'), await seen(third, 1)));
  const now = ok(await ada.get(at(1)));
  assert.deepEqual([now.inForce.total, now.waiting, now.past], ['90.50', null, 2]);
  const past = (await ada.get(at(1, '/history'))).body.data;
  assert.deepEqual(past.map((x) => [x.status, x.total, x.rows.length]), [['approved', '90.50', 2], ['replaced', '100.00', 3]]);
});

test('rejected with a reason: nothing changes, and it is in the history', async () => {
  ok(await send(ada, 1, [row('Someone Else', '100')]));
  no(await ben.post(at(1, '/reject'), await seen(ben, 1)), 422, 'VALIDATION_ERROR');
  ok(await ben.post(at(1, '/reject'), { ...(await seen(ben, 1)), reason: 'No paper' }));
  assert.equal((await force(1)).length, 2);
  assert.deepEqual((await ada.get(at(1, '/history'))).body.data.map((x) => [x.status, x.reason]).slice(0, 1), [['rejected', 'No paper']]);
});

test('two people changing the same member: the second is told, and nothing is lost', async () => {
  const [a, b] = [await seen(ada, 2), await seen(ben, 2)];
  const all = await Promise.all([ada.put(at(2), { ...a, rows: [row('One', '10')] }), ben.put(at(2), { ...b, rows: [row('Two', '10')] })]);
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409]);
  no(await ada.put(at(2), { ...a, rows: [row('Three', '10')] }), 409, 'STATUS_CHANGED');
  const s = await seen(ada, 2);
  ok(await ada.put(at(2), { ...s, rows: [row('Four', '20')] }));
  // approving what was seen before it was changed again
  no(await ben.post(at(2, '/approve'), s), 409, 'STATUS_CHANGED');
});

test('nobody enters, approves or rejects their own', async () => {
  const own = await app.person({ username: 'own', fund: w.funds.a, may: EVERY, memberId: 5 });
  no(await send(own, 5, [row('Me', '100')]), 403, 'OWN_RECORD');
  ok(await send(ada, 5, [row('Halima', '100')]));
  const s = await seen(own, 5);
  assert.equal(ok(await own.get(at(5))).aboutMe, true);
  no(await own.post(at(5, '/approve'), s), 403, 'OWN_RECORD');
  no(await own.post(at(5, '/reject'), { ...s, reason: 'x' }), 403, 'OWN_RECORD');
  ok(await ben.post(at(5, '/approve'), s));
});

test('who may only add does not change one, and who may only edit does not add one', async () => {
  const adds = await app.person({ username: 'adds', fund: w.funds.a, may: ['members.beneficiaries:view', 'members.beneficiaries:add'] });
  const edits = await app.person({ username: 'edits', fund: w.funds.a, may: ['members.beneficiaries:view', 'members.beneficiaries:edit'] });
  const now = [row('Halima', '60'), row('Musa', '30.50', { relationshipId: 2 })];
  no(await send(adds, 1, [row('Halima', '50'), now[1]]), 403, 'FORBIDDEN');
  no(await send(adds, 1, [now[0]]), 403, 'FORBIDDEN');
  no(await send(edits, 1, [...now, row('Ladi', '5')]), 403, 'FORBIDDEN');
  ok(await send(adds, 1, [...now, row('Ladi', '5')]));
  ok(await send(edits, 1, [now[0], row('Musa', '35', { relationshipId: 2 }), row('Ladi', '5')]));
});

test('the database itself keeps one waiting and one in force, and refuses an approval by who entered it', async () => {
  const lying = (sql, params) => assert.rejects(db.query(sql, params), { code: /ER_CHECK_CONSTRAINT_VIOLATED|ER_DUP_ENTRY/ });
  await lying("INSERT INTO beneficiary_sets (member_id, waiting_member_id, status, entered_by) VALUES (1, 1, 'waiting', ?)", [ada.userId]);
  await lying("INSERT INTO beneficiary_sets (member_id, status, entered_by) VALUES (9, 'waiting', ?)", [ada.userId]);
  await lying("INSERT INTO beneficiary_sets (member_id, current_member_id, status, entered_by, decided_by) VALUES (9, 9, 'approved', ?, ?)", [ada.userId, ada.userId]);
  await lying("INSERT INTO beneficiaries (set_id, position, name, relationship_id, share) SELECT id, 9, 'x', 1, 100.01 FROM beneficiary_sets LIMIT 1", []);
});
