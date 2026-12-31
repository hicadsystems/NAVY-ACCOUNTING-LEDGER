'use strict';

/*
 * What hangs on a member elsewhere: the user account and what its owner may not approve, the names on the chart and in
 * the pickers, the member's money and documents in every fund, and opening balances by service number.
 */
const test = require('node:test');
const { pdfText } = require('./pdf');
const assert = require('node:assert/strict');
const h = require('./harness').open('links');
const { start, EVERY } = require('./api');
const excel = require('../../src/shared/excel');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
let w;
let app;
let ada;
let ben;
let admin;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const columns = [{ key: 'account', header: 'Account Number' }, { key: 'debit', header: 'Debit' }, { key: 'credit', header: 'Credit' }];
const file = (rows) => excel.buildListWorkbook('Opening Balances', columns, rows.map(([account, debit, credit]) => ({ account, debit, credit })));
const own = (memberId, type, fundId = w.funds.a) => ledger.findMemberAccount({ fundId, memberId, type });
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES (3, 'OLD/33', 'OLD33', '2025-01-01'), (4, 'TWICE/1', 'TWICE1', '2025-01-01'), (5, 'TWICE/1', 'TWICE1', '2025-01-01')");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  admin = await app.person({ username: 'root', fund: w.funds.a, administrator: true });
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); });

test('opening balances: members by their number however it is written, all mistakes listed first', async () => {
  const bad = await file([
    ['1010-0001', '500.00', ''], ['2110-TT 1001', '', '300.00'], ['2110-tt/1001', '', '1.00'], ['2110-ZZ/9', '', '1.00'], ['2110', '', '1.00'], ['2120-TT/1002', '', '1.00'], ['1310-TT/1001', '10,0', ''], ['2110-TWICE/1', '', '5.00'],
  ]);
  const found = ok(await ada.file('/api/opening/check', bad));
  assert.deepEqual(found.errors.map((e) => [e.row, e.wrong]), [
    ['4', 'This account is also on row 3.'],
    ['5', 'No member has the service number "ZZ/9".'],
    ['6', 'Give the member’s service number after the main account, for example 2110-NN/1234.'],
    ['7', "This account is another fund's, not Alpha Fund's."],
    ['8', '"10,0" is not an amount.'],
    ['9', 'More than one member had this service number. Give the number each has now.'],
    ['Total', 'Debits and credits differ by ₦190.00.'], // 500 against 300 + 1 + 1 + 1 + 1 + 5 = 309, and see below
  ].map((e, i, all) => (i === all.length - 1 ? [e[0], found.errors.at(-1).wrong] : e)));
  // 500.00 - (300 + 1 + 1 + 1 + 1 + 5) = 191.00
  assert.equal(found.errors.at(-1).wrong, 'Debits and credits differ by ₦191.00.');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM accounts WHERE member_id IS NOT NULL'))[0].n, 0, 'checking opened an account');

  // member 2 has 300.00 and owes 80.00; member 3, by a number he had before, has 150.00: 430.00 + 80.00 - 450.00 = 60.00 of surplus
  const good = await file([['1010-0001', '430.00', ''], ['1310-TT/1001', '80.00', ''], ['2110-tt 1001', '', '300.00'], ['2110-OLD33', '', '150.00'], ['3010-0001', '', '60.00']]);
  const checked = ok(await ada.file('/api/opening/check', good));
  assert.deepEqual(checked.rows.map((r) => [r.code, r.name]).slice(1, 4), [['1310-TT/1001', 'MEMBER2 Test'], ['2110-TT/1001', 'MEMBER2 Test'], ['2110-TT/1002', 'MEMBER3 Test']]);
  ok(await ada.file('/api/opening', good), 201);
  // whoever is among them does not approve them
  const three = await app.person({ username: 'three', fund: w.funds.a, may: EVERY, memberId: 3 });
  assert.equal(ok(await three.get('/api/opening')).aboutMe, true);
  no(await three.post('/api/opening/approve'), 403, 'OWN_RECORD');
  ok(await ben.post('/api/opening/approve'));
  assert.deepEqual([await bal(await own(2, 'contribution')), await bal(await own(2, 'loan')), await bal(await own(3, 'contribution'))], ['-300.00', '80.00', '-150.00']);
  assert.deepEqual((await ledger.check()).problems, []);
});

test('the chart, the picker, a document and the trial balance name a member’s account by the member', async () => {
  const chart = await ada.get('/api/chart/accounts?members=1&q=tt1001');
  const picker = await ada.get('/api/documents/accounts?q=TT1001&usable=1');
  assert.deepEqual(picker.body.data.rows.map((a) => [a.code, a.name]), [['1310-TT/1001', 'MEMBER2 Test'], ['2110-TT/1001', 'MEMBER2 Test']]);
  // the words of a name in any order
  assert.equal((await ada.get('/api/documents/accounts?q=test member3')).body.data.rows.length, 1);
  assert.equal(chart.status, 200);
  const trial = (await ada.get('/api/books/trial-balance?mode=all')).body.data;
  assert.ok(trial.some((r) => r.code === '2110-TT/1002' && r.name === 'MEMBER3 Test' && r.credit === '150.00'), JSON.stringify(trial));
  // another fund does not see them
  const beth = await ada.as(w.funds.b);
  assert.equal((await beth.get('/api/documents/accounts?q=TT1001')).body.data.rows.length, 0);
});

test('a document on the approver’s own member account is refused, and says so before', async () => {
  const two = await app.person({ username: 'two', fund: w.funds.a, may: EVERY, memberId: 2 });
  const made = ok(await ada.post('/api/documents', { kind: 'payment', date: '2026-12-10', reference: 'R', narration: 'Refund', send: true, lines: [{ accountId: await own(2, 'contribution'), debit: '20.00' }, { accountId: w.acc.bankA, credit: '20.00' }] }), 201);
  assert.equal(ok(await two.get(`/api/documents/${made.id}`)).aboutMe, true);
  no(await two.post(`/api/documents/${made.id}/approve`, { version: made.version }), 403, 'OWN_RECORD');
  ok(await ben.post(`/api/documents/${made.id}/approve`, { version: made.version }));
  // the member's record: the money, the statement and the documents
  const accounts = ok(await ada.get('/api/members/2/accounts'));
  assert.deepEqual(accounts.map((a) => [a.code, a.balance]), [['1310-TT/1001', '80.00'], ['2110-TT/1001', '-280.00']]);
  const st = (await ada.get('/api/members/2/statement')).body;
  assert.deepEqual([st.meta.account.code, st.meta.closing, st.data.map((r) => [r.debit, r.credit, r.balance])], ['2110-TT/1001', '-280.00', [['0.00', '300.00', '-300.00'], ['20.00', '0.00', '-280.00']]]);
  assert.equal(st.data[1].documentId, made.id);
  assert.equal((await ada.get(`/api/members/2/statement?account=${await own(3, 'contribution')}`)).status, 404, 'another member’s account was opened from this record');
  const docs = (await ada.get('/api/members/2/documents')).body;
  assert.deepEqual([docs.meta.total, docs.data[0].amount, docs.data[0].fund], [2, '20.00', 'Alpha Fund']);
  const noDocs = await app.person({ username: 'nodocs', fund: w.funds.a, may: ['members.register:view'] });
  no(await noDocs.get('/api/members/2/documents'), 403, 'FORBIDDEN');
});

test('a user account belongs to one member, by an administrator only, and carries the member’s name', async () => {
  const role = (await db.query("INSERT INTO roles (name, full_access) VALUES ('Clerk', 0)")).insertId;
  const made = ok(await admin.post('/api/users', { username: 'clerk1', fullName: 'Typed Name', roleId: role, memberId: 6 }), 201);
  assert.deepEqual([made.user.fullName, made.user.member.serviceNumber], ['MEMBER6 Test', 'TT/1005']);
  no(await admin.post('/api/users', { username: 'clerk2', fullName: 'X Y', roleId: role, memberId: 6 }), 409, 'MEMBER_HAS_ACCOUNT');
  no(await admin.post('/api/users', { username: 'clerk2', fullName: 'X Y', roleId: role, memberId: 999 }), 422, 'VALIDATION_ERROR');
  const two = ok(await admin.post('/api/users', { username: 'clerk2', fullName: 'X Y', roleId: role }), 201);
  no(await admin.put(`/api/users/${two.user.id}`, { fullName: 'X Y', roleId: role, memberId: 6 }), 409, 'MEMBER_HAS_ACCOUNT');
  // left out, the link stays; the name is the member's whatever is typed
  assert.deepEqual((({ fullName, member }) => [fullName, member.id])(ok(await admin.put(`/api/users/${made.user.id}`, { fullName: 'Another', roleId: role }))), ['MEMBER6 Test', 6]);
  const manager = await app.person({ username: 'manager', fund: w.funds.a, may: ['admin.users:view', 'admin.users:add', 'admin.users:edit'] });
  no(await manager.put(`/api/users/${two.user.id}`, { fullName: 'X Y', roleId: role, memberId: 7 }), 403, 'ADMINISTRATORS_ONLY');
  no(await manager.post('/api/users', { username: 'clerk3', fullName: 'X Y', roleId: role, memberId: 7 }), 403, 'ADMINISTRATORS_ONLY');
  no(await manager.put(`/api/users/${made.user.id}`, { fullName: 'X Y', roleId: role, memberId: null }), 403, 'ADMINISTRATORS_ONLY');
  ok(await manager.put(`/api/users/${made.user.id}`, { fullName: 'X Y', roleId: role, phone: '08000000009' }));
  // taken off, the name is typed again
  assert.deepEqual((({ fullName, member }) => [fullName, member])(ok(await admin.put(`/api/users/${made.user.id}`, { fullName: 'Typed Name', roleId: role, memberId: null }))), ['Typed Name', null]);
  assert.ok((await db.query("SELECT 1 FROM audit_trail WHERE table_name = 'users' AND record_id = 'clerk1' AND JSON_SEARCH(changes, 'one', 'member') IS NOT NULL")).length >= 1);
});

test('My Profile shows the person’s own member record, and nobody else’s', async () => {
  const seven = await app.person({ username: 'seven', fund: w.funds.a, may: [], memberId: 7 });
  assert.equal(ok(await seven.get('/api/profile')).member.serviceNumber, 'TT/1006');
  no(await seven.get('/api/members/7'), 403, 'FORBIDDEN');
  assert.equal(ok(await ada.get('/api/profile')).member, null);
  assert.equal(ok(await (await app.person({ username: 'seven2', fund: w.funds.a, may: ['members.register:view'], memberId: 8 })).get('/api/members/8')).mine, true);
});

test('the register: active and left, by class, by rank, by any way of writing a number, and by two letters in a picker', async () => {
  await db.query("INSERT INTO ref_rank (id, name, code) VALUES (1, 'Commander', 'CDR')");
  await db.query("UPDATE members SET class_code = '9', rank_id = 1 WHERE id IN (30, 31)");
  await db.query("INSERT INTO payroll_classes (code, name) VALUES ('9', 'Nine')");
  await db.query("UPDATE members SET status = 'left', date_left = '2026-01-01' WHERE id = 31");
  const total = async (q) => (await ada.get(`/api/members?${q}`)).body.meta.total;
  assert.deepEqual([await total('tab=active'), await total('tab=left'), await total('tab=all'), await total('tab=all&class=9'), await total('q=cdr'), await total('tab=all&q=Commander')], [39, 1, 40, 1 + 1, 1, 2]);
  assert.deepEqual([await total('q=t.t-10 20'), await total('q=test member21'), await total('q=OLD-33'), await total('q=nobody')], [1, 1, 1, 0]);
  const page = await ada.get('/api/members?page=2');
  assert.deepEqual([page.body.data.length, page.body.meta.totalPages], [14, 2]);
  const pick = await ada.get('/api/members/options?q=member');
  assert.deepEqual([pick.body.data.length, pick.body.meta.more], [10, true]);
  assert.equal((await ada.get('/api/members/options?q=m')).body.data.length, 0);
  const paper = await pdfText((await ada.get('/api/members/print?tab=all')).body);
  assert.ok(paper.includes('ALL PERSONNEL') && paper.includes('40 personnel'), paper.slice(0, 300));
  const nine = await pdfText((await ada.get('/api/members/print?tab=all&class=9')).body);
  assert.ok(nine.includes('Nine') && nine.includes('Commander') && !nine.includes('TT/1006'), nine.slice(0, 400));
  const none = await app.person({ username: 'noprintmem', fund: w.funds.a, may: ['dashboard.home:view'] });
  assert.equal((await none.get('/api/members/print')).status, 403);
  no(await ada.get('/api/members/9999'), 404, 'NOT_FOUND');
});
