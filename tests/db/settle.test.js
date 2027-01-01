'use strict';

/*
 * Settling numbers: one person says who it is now, another approves, and the two records become one with everything
 * that pointed at either. The money is worked out by hand beside each step.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('settle');
const { start, EVERY } = require('./api');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const { credits } = require('../../src/modules/contributions/contributions.credits');

const { db } = h;
let w;
let app;
let ada;
let ben;
let refreshId;
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const member = async (id) => (await db.query('SELECT * FROM members WHERE id = ?', [id]))[0];
const account = (memberId, type, fundId = w.funds.a) => ledger.findMemberAccount({ fundId, memberId, type });
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const question = async (memberId) => (await db.query('SELECT * FROM member_settlements WHERE open_member_id = ?', [memberId]))[0];

/** What a refresh does with a number that is not in payroll any more, or with two that look like one person. */
async function ask(memberId, kind = 'gone', suggested = null) {
  if (kind === 'gone') await db.query("UPDATE members SET in_payroll = 0, gone_on = '2026-12-20' WHERE id = ?", [memberId]);
  await db.query('INSERT INTO member_settlements (member_id, open_member_id, kind, suggested_id, refresh_id) VALUES (?, ?, ?, ?, ?)', [memberId, memberId, kind, suggested, refreshId]);
  return question(memberId);
}
/** Money posted on members' accounts, by two people: rows [memberId, type, debit, credit]; the bank takes the other side. */
async function post(rows, fundId = w.funds.a) {
  return ledger.transaction(async (tx) => {
    const lines = [];
    for (const [memberId, type, debit, credit] of rows) {
      const { accountId } = await ledger.openMemberAccount(tx, w.people.enter, { fundId, memberId, type });
      lines.push({ accountId, debit: debit || '0.00', credit: credit || '0.00', memo: '' });
      lines.push({ accountId: fundId === w.funds.a ? w.acc.bankA : w.acc.bankB, debit: credit || '0.00', credit: debit || '0.00', memo: '' });
    }
    return documents.createPosted(tx, w.people.approve, { fundId, kind: 'journal', date: '2026-12-10', reference: 'T', narration: 'Test', sourceKey: `test:${Math.random()}`, enteredBy: w.people.enter.userId, enteredAt: null, lines });
  });
}

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  refreshId = (await db.query("INSERT INTO member_refreshes (status, finished_at) VALUES ('done', NOW())")).insertId;
  await db.query("INSERT INTO ref_relationship (id, name) VALUES (1, 'Wife')");
});
test.after(async () => { await app.stop(); await h.drop(); });

test('a changed number: the older record keeps its id, takes the new number and everything of the newer one', async () => {
  // member 1 (TT/1000): 30,000.00 contributed, 5,000.00 lent. Member 2 (TT/1001) came later: 2,500.00 contributed,
  // and 400.00 in the other fund, where member 1 has nothing
  await post([[1, 'contribution', null, '30000.00'], [1, 'loan', '5000.00', null], [2, 'contribution', null, '2500.00']]);
  await post([[2, 'contribution', null, '400.00']], w.funds.b);
  await ledger.transaction((tx) => credits(tx, w.people.approve, { fundId: w.funds.a, period: '202612', classCode: '3', sourceKey: 'payroll:x', items: [{ memberId: 1, amount: '10.00' }, { memberId: 2, amount: '2.50' }] }));
  const [older, newer] = [await account(1, 'contribution'), await account(2, 'contribution')];
  const inBeta = await account(2, 'contribution', w.funds.b);
  await db.query("UPDATE members SET rank_text = 'CDR', surname = 'NEWNAME', full_name = 'NEWNAME Test' WHERE id = 2");
  await db.query("INSERT INTO member_family (member_id, kind, payroll_key, first_name) VALUES (1, 'kin', 'old', 'Old'), (2, 'kin', 'new', 'New')");
  const user = await app.person({ username: 'linked', fund: w.funds.a, may: EVERY, memberId: 2 });
  const set = (await db.query("INSERT INTO beneficiary_sets (member_id, current_member_id, status, entered_by, decided_by, decided_at) VALUES (2, 2, 'approved', ?, ?, NOW())", [ada.userId, ben.userId])).insertId;

  const q = await ask(1, 'gone', 2);
  const list = await ada.get('/api/members/settle');
  assert.deepEqual([list.body.data[0].member.serviceNumber, list.body.data[0].other.serviceNumber, list.body.data[0].status], ['TT/1000', 'TT/1001', 'open']);
  no(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', reason: 'Same bank account', version: q.version }), 422, 'VALIDATION_ERROR');
  no(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 1, reason: 'x', version: q.version }), 422, 'VALIDATION_ERROR');
  no(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 2, reason: '', version: q.version }), 422, 'VALIDATION_ERROR');
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 2, reason: 'Same bank account', version: q.version }));
  // nothing has moved yet
  assert.deepEqual([(await member(1)).service_number, await bal(older)], ['TT/1000', '-30000.00']);
  const now = await question(1);
  no(await ada.post(`/api/members/settle/${q.id}/approve`, { version: now.version }), 403, 'SAME_PERSON');
  no(await user.post(`/api/members/settle/${q.id}/approve`, { version: now.version }), 403, 'OWN_RECORD');
  no(await ben.post(`/api/members/settle/${q.id}/approve`, { version: q.version }), 409, 'STATUS_CHANGED');
  const all = await Promise.all([1, 2, 3].map(() => ben.post(`/api/members/settle/${q.id}/approve`, { version: now.version })));
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409, 409]);

  const m = await member(1);
  assert.deepEqual([m.service_number, m.number_key, m.full_name, m.rank_text, m.status, m.in_payroll], ['TT/1001', 'TT1001', 'NEWNAME Test', 'CDR', 'active', 1]);
  assert.deepEqual([(await member(2)).status, (await member(2)).joined_into_id, (await member(2)).number_key], ['joined', 1, null]);
  assert.deepEqual((await db.query('SELECT service_number FROM member_numbers WHERE member_id = 1')).map((n) => n.service_number), ['TT/1000']);
  assert.deepEqual((await db.query('SELECT member_id, first_name FROM member_family')).map((f) => [f.member_id, f.first_name]), [[1, 'New']]);
  // 30,000.00 + 2,500.00 = 32,500.00 on the older account; the newer one is empty and closed
  assert.deepEqual([await bal(older), await bal(newer)], ['-32500.00', '0.00']);
  assert.equal((await db.query('SELECT is_active FROM accounts WHERE id = ?', [newer]))[0].is_active, 0);
  // the account of the other fund is simply theirs now, with what was posted to it
  assert.deepEqual([await account(1, 'contribution', w.funds.b), await bal(inBeta, w.funds.b)], [inBeta, '-400.00']);
  // 10.00 + 2.50
  assert.deepEqual(await db.query('SELECT member_id, amount FROM contribution_receipts'), [{ member_id: 1, amount: '12.50' }]);
  assert.equal((await db.query('SELECT member_id FROM users WHERE id = ?', [user.userId]))[0].member_id, 1);
  assert.equal((await db.query('SELECT full_name FROM users WHERE id = ?', [user.userId]))[0].full_name, 'NEWNAME Test');
  assert.deepEqual((await db.query('SELECT member_id, current_member_id FROM beneficiary_sets WHERE id = ?', [set]))[0], { member_id: 1, current_member_id: 1 });
  const [doc] = await db.query("SELECT number, entered_by, approved_by, total_debit FROM documents WHERE reference = 'Service number settled'");
  assert.deepEqual([doc.entered_by, doc.approved_by, doc.total_debit], [ada.userId, ben.userId, '2500.00']);

  // the record: found under the new number and the old, and by the id of the one that was joined
  const shown = ok(await ada.get('/api/members/2'));
  assert.deepEqual([shown.id, shown.serviceNumber, shown.formerNumbers.map((n) => n.serviceNumber)], [1, 'TT/1001', ['TT/1000']]);
  assert.deepEqual((await ada.get('/api/members?q=tt1000')).body.data.map((r) => r.id), [1]);
  const accounts = ok(await ada.get('/api/members/1/accounts'));
  assert.deepEqual(accounts.map((a) => [a.fund, a.type, a.balance, a.active]), [
    ['Alpha Fund', 'loan', '5000.00', true], ['Alpha Fund', 'contribution', '-32500.00', true], ['Alpha Fund', 'contribution', '0.00', false], ['Beta Fund', 'contribution', '-400.00', true],
  ]);
  assert.deepEqual((await ledger.check()).problems, []);
});

test('a number nobody took: the person has left', async () => {
  const q = await ask(3);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'different', reason: 'Died in service', version: q.version }));
  ok(await ben.post(`/api/members/settle/${q.id}/approve`, { version: (await question(3)).version }));
  assert.deepEqual([(await member(3)).status, (await member(3)).service_number, await question(3)], ['left', 'TT/1002', undefined]);
  assert.ok((await ada.get('/api/members?tab=left')).body.data.some((r) => r.id === 3));
});

test('two numbers that are one person, and two that are not', async () => {
  const one = await ask(4, 'double', 5);
  ok(await ada.post(`/api/members/settle/${one.id}`, { answer: 'same', otherId: 9, reason: 'Entered twice in payroll', version: one.version }));
  ok(await ben.post(`/api/members/settle/${one.id}/approve`, { version: (await question(4)).version }));
  // the later number is the one in use
  assert.deepEqual([(await member(4)).service_number, (await member(5)).joined_into_id, (await member(9)).status], ['TT/1004', 4, 'active']);
  const two = await ask(6, 'double', 7);
  ok(await ada.post(`/api/members/settle/${two.id}`, { answer: 'different', reason: 'Father and son', version: two.version }));
  ok(await ben.post(`/api/members/settle/${two.id}/approve`, { version: (await question(6)).version }));
  assert.deepEqual([(await member(6)).status, (await member(7)).status], ['active', 'active']);
  assert.ok((await require('../../src/modules/members/members.refresh.repo').register(null)).different.has('6-7'), 'it would be asked again');
});

test('the newer record’s number gone, the older one in use: the older one keeps its number', async () => {
  await post([[11, 'contribution', null, '70.00']]);
  const q = await ask(11);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 10, reason: 'Put back on the first number', version: q.version }));
  const done = ok(await ben.post(`/api/members/settle/${q.id}/approve`, { version: (await question(11)).version }));
  assert.equal(done.memberId, 10);
  assert.deepEqual([(await member(10)).service_number, (await member(11)).joined_into_id, await bal(await account(10, 'contribution'))], ['TT/1009', 10, '-70.00']);
  assert.deepEqual((await db.query('SELECT service_number FROM member_numbers WHERE member_id = 10')).map((n) => n.service_number), ['TT/1010']);
});

test('refused: it is asked again, with the reason; a stale answer and a running refresh are refused', async () => {
  const q = await ask(12);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 13, reason: 'Looks like it', version: q.version }));
  no(await ada.post(`/api/members/settle/${q.id}`, { answer: 'different', reason: 'x', version: q.version }), 409, 'STATUS_CHANGED');
  const at = await question(12);
  no(await ben.post(`/api/members/settle/${q.id}/refuse`, { version: at.version }), 422, 'VALIDATION_ERROR');
  ok(await ben.post(`/api/members/settle/${q.id}/refuse`, { reason: 'Another birthday', version: at.version }));
  const back = await question(12);
  assert.deepEqual([back.status, back.answer, back.refused_reason], ['open', null, 'Another birthday']);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 13, reason: 'Sure now', version: back.version }));
  const busy = require('../../src/modules/members/members.refresh.repo');
  const { version } = await question(12);
  await busy.alone(async () => { no(await ben.post(`/api/members/settle/${q.id}/approve`, { version }), 409, 'REFRESH_RUNNING'); }, { busy: () => assert.fail() });
  ok(await ben.post(`/api/members/settle/${q.id}/approve`, { version }));
});

test('what would lose something is refused, and nothing is half done', async () => {
  const q = await ask(14);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 15, reason: 'Same', version: q.version }));
  const approve = async () => ben.post(`/api/members/settle/${q.id}/approve`, { version: (await question(14)).version });
  const [set] = [await db.query("INSERT INTO beneficiary_sets (member_id, waiting_member_id, status, entered_by) VALUES (15, 15, 'waiting', ?)", [ada.userId])];
  no(await approve(), 409, 'BENEFICIARIES_WAITING');
  await db.query('DELETE FROM beneficiary_sets WHERE id = ?', [set.insertId]);
  const both = [await app.person({ username: 'one', fund: w.funds.a, memberId: 14 }), await app.person({ username: 'two', fund: w.funds.a, memberId: 15 })];
  no(await approve(), 409, 'TWO_USERS');
  assert.deepEqual([(await member(15)).status, (await question(14)).status], ['active', 'proposed']);
  await db.query('UPDATE users SET member_id = NULL WHERE id = ?', [both[1].userId]);
  // a loan in both: 100.00 owed on one and 30.00 on the other are 130.00 on the older
  await post([[14, 'loan', '100.00', null], [15, 'loan', '30.00', null]]);
  ok(await approve());
  assert.equal(await bal(await account(14, 'loan')), '130.00');
  assert.deepEqual((await ledger.check()).problems, []);
});

test('nobody settles their own record, on either side of it', async () => {
  const own = await app.person({ username: 'own', fund: w.funds.a, may: EVERY, memberId: 21 });
  const q = await ask(20, 'gone', 21);
  no(await own.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 21, reason: 'Me', version: q.version }), 403, 'OWN_RECORD');
  const p = await ask(21);
  no(await own.post(`/api/members/settle/${p.id}`, { answer: 'different', reason: 'Me', version: p.version }), 403, 'OWN_RECORD');
});

test('payroll’s lines and what stands posted follow the member; one deduction both had becomes one row, and is still held once', async () => {
  // both numbers, 30 and 31, had 10.00 posted by one code in December; 31 had 5.00 by another
  await db.query("INSERT INTO payroll_codes (id, code) VALUES (901, 'T1'), (902, 'T2')");
  const month = async (classCode) => (await db.query("INSERT INTO payroll_months (class_code, period, read_from, package_id, published_at, mark, line_count, line_total, taken_by) VALUES (?, '202612', 'history', 'P', '2026-12-21', 'm', 1, 1, ?)", [classCode, ada.userId])).insertId;
  await db.query("INSERT IGNORE INTO payroll_classes (code, name) VALUES ('7', 'Seven'), ('8', 'Eight')");
  const doc = await post([[33, 'contribution', null, '1.00']]);
  const m = await month('7');
  const posting = (await db.query("INSERT INTO payroll_postings (month_id, fund_id, source_key, document_id, member_count, amount) VALUES (?, ?, 'x:y', ?, 2, 25)", [m, w.funds.a, doc.id])).insertId;
  for (const [memberId, codeId, amount] of [[30, 901, '10.00'], [31, 901, '10.00'], [31, 902, '5.00']]) {
    await db.query("INSERT INTO payroll_lines (month_id, source, payroll_number, number_key, code_id, amount, state, member_id, posting_id) VALUES (?, 'navy', 'x', 'X', ?, ?, 'matched', ?, ?)", [m, codeId, amount, memberId, posting]);
    await db.query("INSERT INTO payroll_posted (source, period, member_id, code_id, posting_id, amount) VALUES ('navy', '202612', ?, ?, ?, ?)", [memberId, codeId, posting, amount]);
  }
  // and one by a third code in two documents: each stands until its own is reversed, one behind the other
  await db.query("INSERT INTO payroll_codes (id, code) VALUES (903, 'T3')");
  const doc2 = await post([[33, 'contribution', null, '1.00']]);
  const second = (await db.query("INSERT INTO payroll_postings (month_id, fund_id, source_key, document_id, member_count, amount) VALUES (?, ?, 'x:z', ?, 1, 7)", [await month('8'), w.funds.a, doc2.id])).insertId;
  await db.query("INSERT INTO payroll_posted (source, period, member_id, code_id, posting_id, amount) VALUES ('navy', '202612', 30, 903, ?, 7), ('ippis', '202612', 31, 903, ?, 7)", [posting, second]);
  // a loan that waits with a fund's opening balances goes to the one that stays
  const type = (await db.query("INSERT INTO loan_types (code, name, months, fund_id) VALUES ('W1', 'Waiting Loan', 24, ?)", [w.funds.b])).insertId;
  const opening = (await db.query("INSERT INTO opening_balances (fund_id, live_fund_id, file_name, origin, figures_hash, total, entered_by) VALUES (?, ?, 'Payroll', 'payroll', REPEAT('a', 64), 1, ?)", [w.funds.b, w.funds.b, w.people.enter.userId])).insertId;
  await db.query("INSERT INTO opening_loans (opening_id, member_id, type_id, amount, rate, months, owed, effective_on, first_period) VALUES (?, 31, ?, 1, 0, 24, 1, '2026-01-01', '202601')", [opening, type]);
  const q = await ask(30);
  ok(await ada.post(`/api/members/settle/${q.id}`, { answer: 'same', otherId: 31, reason: 'Same person', version: q.version }));
  ok(await ben.post(`/api/members/settle/${q.id}/approve`, { version: (await question(30)).version }));
  assert.deepEqual((await db.query('SELECT member_id, code_id, amount, place FROM payroll_posted ORDER BY code_id, place')).map((r) => [r.member_id, r.code_id, r.amount, r.place]), [[30, 901, '20.00', 0], [30, 902, '5.00', 0], [30, 903, '7.00', 0], [30, 903, '7.00', 1]]);
  const payroll = require('../../src/modules/payroll/payroll.repo'); // eslint-disable-line global-require
  await db.transaction((tx) => payroll.markReversed(posting, doc.id, tx.connection));
  assert.deepEqual((await db.query('SELECT code_id, posting_id, place FROM payroll_posted')).map((r) => [r.code_id, r.posting_id, r.place]), [[903, second, 0]], 'the one that is left stands against another');
  assert.deepEqual((await db.query('SELECT DISTINCT member_id FROM payroll_lines')).map((r) => r.member_id), [30]);
  assert.deepEqual((await db.query('SELECT member_id FROM opening_loans')).map((r) => r.member_id), [30]);
});

test('every table that points at a member is one the joining knows', async () => {
  const keys = await db.query("SELECT CONCAT(TABLE_NAME, '.', COLUMN_NAME) AS k FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'members' ORDER BY k");
  assert.deepEqual(keys.map((k) => k.k), [
    'accounts.member_id', 'beneficiary_sets.member_id', 'claims.member_id', 'contribution_receipts.member_id', 'loan_receipts.member_id', 'loan_refunds.member_id', 'loan_repayment_items.member_id', 'loan_standings.member_id', 'loans.member_id', 'member_family.member_id', 'member_numbers.member_id',
    'member_ranks.member_id', // the older record's own, with today's rank added
    'member_refresh_changes.member_id', // history: what a refresh said of each number then
    'member_settlements.member_id', 'member_settlements.other_id', 'member_settlements.suggested_id', 'members.joined_into_id', 'navip_records.member_id', 'opening_loans.member_id', 'payroll_lines.member_id', 'payroll_posted.member_id', 'school_students.member_id', 'users.member_id',
  ], 'a new table points at members: handle it in members.settle.js join(), then add it here');
});
