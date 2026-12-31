'use strict';

/*
 * A database of before 30/12/2026, when Navy Payroll and IPPIS each had its own month and each pay code its own match for
 * each of them, brought forward: made by the old migrations, filled, and then the new ones (20261230_18...).
 *
 * December 2026, Alpha Fund, by hand:
 *   class 1   Navy Payroll posted: member 1 100.00 and member 2 200.00, and a supplement of member 3, 30.00
 *   class 2   IPPIS posted: member 4 400.00                                        its supplement waits
 *   class 3   Navy Payroll posted: member 5 500.00.  IPPIS posted: member 5 500.00 by the same code, and member 6 60.00
 *             (the same deduction twice, which the old way let happen)                its IPPIS month's reversal is asked for
 *   class 4   Navy Payroll posted and reversed: member 7 70.00.                    IPPIS being checked: member 8 80.00
 *   class 5   Navy Payroll waiting for approval: member 9 90.00
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('oldmonths', { payroll: true });
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const migrator = require('../../src/db/migrator');

clock.today = () => '2026-12-28';
const { db, payroll: p } = h;
const M = '202612';
const NEW = '20261230_18';
const AFTER = '20261231'; // the migrations after those are taken before the app is started
let w;
let codes;
const ids = {};

const run = async (sql, params) => (await db.query(sql, params)).insertId;
const line = (memberId, code, amount) => ({ memberId, code, amount });
const total = (lines) => (lines.reduce((t, l) => t + BigInt(l.amount.replace('.', '')), 0n)).toString().replace(/(\d\d)$/, '.$1');

async function addLines(monthId, lines, postingId = null) {
  for (const l of lines) {
    await run("INSERT INTO payroll_lines (month_id, payroll_number, number_key, code_id, amount, state, member_id, match_id, fund_id, posting_id) SELECT ?, service_number, number_key, ?, ?, 'matched', id, ?, ?, ? FROM members WHERE id = ?", [monthId, codes[l.code].id, l.amount, codes[l.code].matchId, w.funds.a, postingId, l.memberId]);
  }
}

async function month(source, classCode, lines, status) {
  const approved = ['posted', 'reversed'].includes(status);
  const id = await run(
    `INSERT INTO payroll_months (source, class_code, period, status, live, read_from, package_id, published_at, mark, line_count, line_total, taken_by, sent_by, sent_at, approved_by, approved_at, created_by)
     VALUES (?, ?, ?, ?, 1, ?, 'P1', '2026-12-21 09:00:00', ?, ?, ?, ?, ?, NOW(), ?, IF(?, NOW(), NULL), ?)`,
    [source, classCode, M, approved ? 'posted' : status, source === 'ippis' ? 'ippis' : 'history', `mark of ${source} ${classCode}`, lines.length, total(lines), w.people.enter.userId, status === 'checking' ? null : w.people.enter.userId, approved ? w.people.approve.userId : null, approved, w.people.enter.userId]
  );
  if (approved) await post(id, source, classCode, lines);
  else await addLines(id, lines);
  await db.query('INSERT INTO payroll_month_codes (month_id, code_id, line_count, amount) SELECT month_id, code_id, COUNT(*), SUM(amount) FROM payroll_lines WHERE month_id = ? GROUP BY month_id, code_id', [id]);
  return id;
}

/** What contributions.credits.js kept then: one batch a posting, before arrears had one of their own (20261231_19). */
async function oldCredits(tx, { fundId, period, classCode, sourceKey, items }) {
  const accounts = await ledger.openMemberAccounts(tx, w.people.approve, { fundId, memberIds: items.map((i) => i.memberId), type: 'contribution' });
  const { insertId } = await db.query('INSERT INTO contribution_batches (fund_id, period, class_code, source_key, created_by) VALUES (?, ?, ?, ?, ?)', [fundId, period, classCode, sourceKey, w.people.approve.userId], tx.connection);
  await db.query('INSERT INTO contribution_receipts (batch_id, member_id, amount) VALUES ?', [items.map((i) => [insertId, i.memberId, i.amount])], tx.connection);
  return { lines: items.map((i) => ({ accountId: accounts.get(i.memberId), debit: '0.00', credit: i.amount, memo: '' })), total: total(items) };
}

/** What the old way posted, under its own key. */
async function post(monthId, source, classCode, lines, supplement = null) {
  const sourceKey = `payroll:ALP:${source}:${classCode}:${M}${supplement ? `:s${supplement.number}` : ''}`;
  await ledger.transaction(async (tx) => {
    const { lines: credits, total: amount } = await oldCredits(tx, { fundId: w.funds.a, period: M, classCode, sourceKey, items: lines.map((l) => ({ memberId: l.memberId, amount: l.amount })) });
    const made = await documents.createPosted(tx, w.people.approve, {
      fundId: w.funds.a, kind: 'payroll', date: '2026-12-28', reference: `Old ${source} ${classCode}`, narration: 'Deductions of December 2026', sourceKey, enteredBy: w.people.enter.userId, enteredAt: new Date(),
      lines: [{ accountId: w.acc.bankA, debit: amount, credit: '0.00', memo: '' }, ...credits],
    });
    const q = (sql, params) => db.query(sql, params, tx.connection);
    const { insertId } = await q('INSERT INTO payroll_postings (month_id, supplement_id, fund_id, source_key, document_id, member_count, amount, created_by) VALUES (?)', [[monthId, supplement ? supplement.id : null, w.funds.a, sourceKey, made.id, lines.length, amount, w.people.approve.userId]]);
    for (const l of lines) {
      await q("INSERT INTO payroll_lines (month_id, payroll_number, number_key, code_id, amount, state, member_id, match_id, fund_id, posting_id) SELECT ?, service_number, number_key, ?, ?, 'matched', id, ?, ?, ? FROM members WHERE id = ?", [monthId, codes[l.code].id, l.amount, codes[l.code].matchId, w.funds.a, insertId, l.memberId]);
      await q('INSERT INTO payroll_posted (source, period, member_id, code_id, posting_id, amount) VALUES (?, ?, ?, ?, ?, ?)', [source, M, l.memberId, codes[l.code].id, insertId, l.amount]);
    }
  });
}

async function reverse(monthId) {
  await ledger.transaction(async (tx) => {
    const [x] = await db.query('SELECT * FROM payroll_postings WHERE month_id = ?', [monthId], tx.connection);
    const made = await documents.createReversal(tx, w.people.third, { fundId: x.fund_id, documentId: x.document_id, date: '2026-12-28', reason: 'Wrong', enteredBy: w.people.enter.userId, enteredAt: new Date() });
    await db.query('UPDATE payroll_postings SET reversal_document_id = ? WHERE id = ?', [made.id, x.id], tx.connection);
    await db.query('DELETE FROM payroll_posted WHERE posting_id = ?', [x.id], tx.connection);
    await db.query("UPDATE payroll_months SET status = 'reversed', live = NULL, reversal_by = ?, reversal_at = NOW(), reversal_reason = 'Wrong', reversed_by = ?, reversed_at = NOW() WHERE id = ?", [w.people.enter.userId, w.people.third.userId, monthId], tx.connection);
  });
}

/** A match of the old way: { id }. */
async function match(code, byIppis, source, goesTo, from, status = 'approved') {
  await db.query('INSERT INTO payroll_codes (code, by_ippis) VALUES (?, ?) ON DUPLICATE KEY UPDATE by_ippis = VALUES(by_ippis)', [code, byIppis]);
  const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
  return run(
    'INSERT INTO payroll_code_matches (code_id, source, from_period, goes_to, fund_id, status, entered_by, decided_by, waiting_code_id, approved_period) VALUES (?)',
    [[codeId, source, from, goesTo === 'none' ? 'none' : 'contribution', goesTo === 'none' ? null : w.funds[goesTo], status, w.people.enter.userId, status === 'approved' ? w.people.approve.userId : null, status === 'waiting' ? codeId : null, status === 'approved' ? from : null]]
  );
}

/** How the matches stand: 'code source from goesTo status', in order. */
const matches = async () => (await db.query('SELECT c.code, x.source, x.from_period, x.goes_to, x.fund_id, x.status FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id ORDER BY x.id'))
  .map((r) => [r.code, r.source, r.from_period, r.goes_to === 'none' ? 'none' : r.fund_id === w.funds.a ? 'a' : 'b', r.status].join(' '));
const old = "SELECT m.id, m.source, m.class_code, m.period, m.status, m.version, m.mark, m.line_count, m.line_total, m.taken_by, m.approved_by, m.reversal_by, m.reversed_by, m.updated_at FROM payroll_months m WHERE m.status IN ('posted', 'reversed') ORDER BY m.id";
/** Everything of the months posted or reversed that has to come through exactly. */
const kept = async () => JSON.stringify([
  await db.query(old),
  await db.query("SELECT l.id, l.month_id, l.payroll_number, l.number_key, l.code_id, l.amount, l.unpaid, l.state, l.member_id, l.match_id, l.fund_id, l.posting_id, l.updated_at FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id AND m.status IN ('posted', 'reversed') ORDER BY l.id"),
  await db.query("SELECT k.month_id, k.code_id, k.line_count, k.amount FROM payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id AND m.status IN ('posted', 'reversed') ORDER BY k.month_id, k.code_id"),
  await db.query('SELECT * FROM payroll_postings ORDER BY id'), await db.query('SELECT source, period, member_id, code_id, posting_id, amount FROM payroll_posted ORDER BY id'),
  await db.query('SELECT * FROM documents ORDER BY id'), await db.query('SELECT * FROM contribution_receipts ORDER BY id'), await db.query('SELECT * FROM contribution_batches ORDER BY id'),
  await db.query("SELECT id, month_id, number, sent_by FROM payroll_supplements ORDER BY id"),
]);
/** The tables of payroll as they are made. */
const shape = async () => (await db.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'payroll%' ORDER BY t"))
  .reduce(async (all, { t }) => [...await all, (await db.query(`SHOW CREATE TABLE ${t}`))[0]['Create Table'].replace(/ AUTO_INCREMENT=\d+/, '')], Promise.resolve([]));
let before;
let oldShape;

test.before(async () => {
  await h.create({ until: NEW });
  oldShape = await shape();
  w = await h.world({ members: 12 });
  await db.query("INSERT INTO payroll_classes (code, name) VALUES ('1', 'Officers'), ('2', 'Warrant Officers'), ('3', 'Rate A'), ('4', 'Rate B'), ('5', 'Rate C') ON DUPLICATE KEY UPDATE name = VALUES(name)");
  await db.query("UPDATE funds SET contributions_due = 'none'").catch(() => {});

  const a1 = await match('PR401', 0, 'navy', 'a', '202601'); // both say the same, and the navy's is the earlier
  await match('PR401', 0, 'ippis', 'a', '202603');
  await match('PR402', 1, 'navy', 'a', '202601'); // they differ, and payroll says IPPIS
  await match('PR402', 1, 'ippis', 'b', '202602');
  await match('PR402', 1, 'ippis', 'a', '202609');
  await match('PR403', 0, 'navy', 'a', '202601'); // they differ, and payroll says the navy
  await match('PR403', 0, 'ippis', 'none', '202601');
  await match('PR404', null, 'navy', 'a', '202601'); // they differ, and payroll does not say Yes: the navy's
  await match('PR404', null, 'ippis', 'b', '202601');
  await match('PR405', null, 'navy', 'b', '202601'); // the same twice over, and payroll does not say Yes
  await match('PR405', null, 'navy', 'a', '202606');
  await match('PR405', null, 'ippis', 'b', '202601');
  await match('PR405', null, 'ippis', 'a', '202606');
  await match('PR406', 1, 'navy', 'a', '202601'); // the navy's alone, though payroll says IPPIS
  await match('PR407', 1, 'navy', 'a', '202601', 'waiting'); // one waits for each
  await match('PR407', 1, 'ippis', 'b', '202601', 'waiting');
  await match('PR408', null, 'navy', 'a', '202601', 'waiting');
  await match('PR408', null, 'ippis', 'b', '202601', 'waiting');
  await match('PR409', null, 'ippis', 'b', '202601', 'waiting');
  const all = await db.query('SELECT id, code FROM payroll_codes');
  codes = Object.fromEntries(all.map((c) => [c.code, { id: c.id, matchId: a1 }]));

  ids.navy1 = await month('navy', '1', [line(1, 'PR401', '100.00'), line(2, 'PR401', '200.00')], 'posted');
  const s1 = await run("INSERT INTO payroll_supplements (month_id, number, status, sent_by, decided_by, decided_at) VALUES (?, 1, 'posted', ?, ?, NOW())", [ids.navy1, w.people.enter.userId, w.people.approve.userId]);
  await post(ids.navy1, 'navy', '1', [line(3, 'PR401', '30.00')], { id: s1, number: 1 });
  await db.query('UPDATE payroll_months SET line_count = 3, line_total = 330 WHERE id = ?', [ids.navy1]);
  ids.ippis2 = await month('ippis', '2', [line(4, 'PR402', '400.00')], 'posted');
  await run("INSERT INTO payroll_supplements (month_id, number, status, waiting_month_id, sent_by) VALUES (?, 1, 'waiting', ?, ?)", [ids.ippis2, ids.ippis2, w.people.enter.userId]);
  ids.navy3 = await month('navy', '3', [line(5, 'PR401', '500.00')], 'posted');
  ids.ippis3 = await month('ippis', '3', [line(5, 'PR401', '500.00'), line(6, 'PR402', '60.00')], 'posted');
  await db.query("UPDATE payroll_months SET reversal_by = ?, reversal_at = NOW(), reversal_reason = 'Posted twice' WHERE id = ?", [w.people.enter.userId, ids.ippis3]);
  ids.navy4 = await month('navy', '4', [line(7, 'PR401', '70.00')], 'posted');
  await reverse(ids.navy4);
  ids.ippis4 = await month('ippis', '4', [line(8, 'PR402', '80.00')], 'checking');
  ids.navy5 = await month('navy', '5', [line(9, 'PR401', '90.00')], 'waiting');
  await db.query("INSERT INTO payroll_differences (month_id, payroll_number, number_key, code_id, was, is_now, ours) VALUES (?, 'TT/1000', 'TT1000', ?, 100, 110, 1), (?, 'TT/1007', 'TT1007', ?, 80, NULL, 1)", [ids.navy1, codes.PR401.id, ids.ippis4, codes.PR402.id]);
  await db.query(`INSERT INTO payroll_seen (source, class_code, period, state, reason, line_count, line_total, seen_at) VALUES
    ('navy', '1', ?, 'ready', '', 3, 330, NOW()), ('ippis', '1', ?, 'none', 'No line', 0, 0, NOW()), ('navy', '2', ?, 'none', 'No line', 0, 0, NOW()), ('ippis', '2', ?, 'ready', '', 1, 400, NOW()),
    ('navy', '3', ?, 'ready', '', 1, 500, NOW()), ('ippis', '3', ?, 'not-ready', 'Why', NULL, NULL, NOW()), ('ippis', '6', ?, 'ready', '', 2, 20, NOW())`.replace("('ippis', '6'", "('ippis', '5'"), [M, M, M, M, M, M, M]);
  before = await kept();
});
test.after(async () => { if (app) await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

const standing = async () => (await db.query('SELECT class_code, source, status, live FROM payroll_months ORDER BY id')).map((r) => [r.class_code, r.source, r.status, r.live]);

async function isForward() {
  assert.equal(await kept(), before, 'posted and reversed months, with their lines, postings, documents and receipts, are as they were');
  assert.deepEqual(await standing(), [['1', 'navy', 'posted', 1], ['2', 'ippis', 'posted', 1], ['3', 'navy', 'posted', 1], ['3', 'ippis', 'posted', 2], ['4', 'navy', 'reversed', null]]);
  assert.deepEqual((await db.query('SELECT DISTINCT m.source, l.source AS found, k.source AS code FROM payroll_months m JOIN payroll_lines l ON l.month_id = m.id JOIN payroll_month_codes k ON k.month_id = m.id ORDER BY 1')).map((r) => Object.values(r)), [['navy', 'navy', 'navy'], ['ippis', 'ippis', 'ippis']]);
  assert.deepEqual((await db.query('SELECT member_id, source, place FROM payroll_posted ORDER BY id')).map((r) => Object.values(r)), [[1, 'navy', 0], [2, 'navy', 0], [3, 'navy', 0], [4, 'ippis', 0], [5, 'navy', 0], [5, 'ippis', 1], [6, 'ippis', 0]]);
  assert.deepEqual((await db.query('SELECT class_code, state, reason, navy_lines, ippis_lines FROM payroll_seen ORDER BY class_code')).map((r) => Object.values(r)), [['1', 'ready', '', 3, 0], ['2', 'ready', '', 0, 1], ['3', 'not-ready', 'Why', 1, null], ['5', 'ready', '', null, 2]]);
  assert.deepEqual((await db.query('SELECT month_id, was_source, now_source FROM payroll_differences')).map((r) => Object.values(r)), [[ids.navy1, 'navy', 'navy']]);
}

test('up: what was posted or reversed is kept to the letter; what was only a copy goes, and the trail says so', async () => {
  const done = await h.upgrade({ until: AFTER });
  assert.deepEqual(done.applied.map((f) => f.slice(0, 15)), ['20261230_180000', '20261230_180100']);
  await isForward();
  const said = await db.query("SELECT action, record_id, changes FROM audit_trail WHERE username = 'SYSTEM' AND table_name = 'payroll_months' ORDER BY id");
  assert.deepEqual(said.map((r) => [r.action, r.record_id]), [['DELETE', 'IPPIS, Rate B, 202612'], ['DELETE', 'Navy Payroll, Rate C, 202612'], ['UPDATE', 'IPPIS, Warrant Officers, 202612']]);
  const [s] = await db.query("SELECT status, reason, decided_by FROM payroll_supplements WHERE month_id = ?", [ids.ippis2]);
  assert.deepEqual([s.status, s.decided_by], ['rejected', null]);
  assert.match(s.reason, /Reverse this one and take the month in again/);
});

test('up: a code has one match. The same twice is one; when they differed, IPPIS’s stays when payroll says Yes, and the navy’s in every other case', async () => {
  assert.deepEqual(await matches(), [
    'PR401 navy 202601 a approved', 'PR401 ippis 202603 a replaced',
    'PR402 navy 202601 a replaced', 'PR402 ippis 202602 b approved', 'PR402 ippis 202609 a approved',
    'PR403 navy 202601 a approved', 'PR403 ippis 202601 none replaced',
    'PR404 navy 202601 a approved', 'PR404 ippis 202601 b replaced',
    'PR405 navy 202601 b approved', 'PR405 navy 202606 a approved', 'PR405 ippis 202601 b replaced', 'PR405 ippis 202606 a replaced',
    'PR406 navy 202601 a approved',
    'PR407 navy 202601 a rejected', 'PR407 ippis 202601 b waiting', 'PR408 navy 202601 a waiting', 'PR408 ippis 202601 b rejected', 'PR409 ippis 202601 b rejected',
  ]);
  const said = await db.query("SELECT record_id, changes FROM audit_trail WHERE username = 'SYSTEM' AND table_name = 'payroll_code_matches' ORDER BY id");
  assert.deepEqual(said.map((r) => r.record_id), ['PR401 IPPIS', 'PR402 Navy Payroll', 'PR403 IPPIS', 'PR404 IPPIS', 'PR405 IPPIS', 'PR405 IPPIS', 'PR407 Navy Payroll', 'PR408 IPPIS', 'PR409 IPPIS']);
  assert.match(JSON.stringify(said[1].changes), /this one comes from IPPIS/);
  assert.match(JSON.stringify(said[3].changes), /this one comes from the navy/);
});

test('down and up again: the old tables as they were, with the same rows, and forward once more', async () => {
  const newShape = await shape();
  const forward = await matches();
  await migrator.migrateDown(1);
  assert.deepEqual((await shape()).filter((t) => !/payroll_kept_/.test(t)).map((t) => t.split('\n').sort()), oldShape.map((t) => t.split('\n').sort()));
  assert.equal(await kept(), before);
  assert.deepEqual((await matches()).filter((m) => / (replaced|rejected)$/.test(m)), [], 'what was merged is back');
  assert.deepEqual((await db.query("SELECT source, class_code, state, line_count FROM payroll_seen WHERE class_code = '1' ORDER BY source")).map((r) => Object.values(r)), [['navy', '1', 'ready', 3], ['ippis', '1', 'none', 0]]);
  await h.upgrade({ until: AFTER });
  assert.deepEqual((await shape()).map((t) => t.split('\n').sort()), newShape.map((t) => t.split('\n').sort()));
  assert.deepEqual(await matches(), forward);
  await db.query("DELETE FROM payroll_seen WHERE class_code = '5' OR class_code = '3'"); // class 3's IPPIS was not ready, and going back made both of its rows so
  assert.equal(await kept(), before);
  assert.deepEqual(await standing(), [['1', 'navy', 'posted', 1], ['2', 'ippis', 'posted', 1], ['3', 'navy', 'posted', 1], ['3', 'ippis', 'posted', 2], ['4', 'navy', 'reversed', null]]);
});

// ---- the app, on what the old way left ----

let app;
let ada;
let ben;
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); return r.body.error.message; };
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, ...body }); };
// what was posted before 31/12/2026 went to the bank account, what is posted now goes to the trustee account
const both = async () => { const [b, t] = [await ledger.balance({ fundId: w.funds.a, accountId: w.acc.bankA }), await ledger.balance({ fundId: w.funds.a, accountId: w.acc.trusteeA })]; return (Number(b) + Number(t)).toFixed(2); };
const reversed = async (id) => { ok(await act(ada, id, 'reversal', { reason: 'Taken in again as one month' })); ok(await act(ben, id, 'reversal/approve')); };
const history = (number, code, amount) => [{ number, code, amount }, { number, code: 'PY01', amount: '9000.00' }];

test('while a month of before stands, its class’s month is not taken in, and nothing is added to it; it is read and printed as it was', async () => {
  await h.upgrade();
  await p.make({ people: 20, awkward: false, classes: true });
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  for (const c of ['1', '2', '3', '4']) {
    await p.months('bt05', c, { year: 2026, month: 12, previous: 12 });
    await p.months('publish', { classCode: c, period: M });
    await p.months('says', c, { PR401: 'No', PR402: 'Yes' });
  }
  await p.months('history', '1', M, [...history('TT/1000', 'PR401', '100.00'), ...history('TT/1001', 'PR401', '200.00'), ...history('TT/1002', 'PR401', '30.00')]);
  await p.months('ippis', '2', M, [{ number: 'TT/1003', code: 'PR402', amount: '400.00' }]);
  await p.months('history', '3', M, history('TT/1004', 'PR401', '500.00'));
  await p.months('ippis', '3', M, [{ number: 'TT/1004', code: 'PR401', amount: '500.00' }, { number: 'TT/1005', code: 'PR402', amount: '60.00' }]);
  await p.months('history', '4', M, history('TT/1006', 'PR401', '70.00'));
  assert.equal(await both(), '1790.00'); // 330 + 400 + 500 + 560, and 70 come and gone
  const words = [];
  for (const c of ['1', '2', '3']) words.push(no(await ada.post('/api/payroll/months', { classCode: c, period: M }), 409, 'POSTED_BEFORE'));
  assert.match(words[0], /^Navy Payroll, Officers, December 2026 is posted already, .* Reverse it first/);
  assert.match(words[1], /^IPPIS, Warrant Officers, December 2026/);
  for (const [id, label] of [[ids.navy1, 'Navy Payroll, Officers, December 2026'], [ids.ippis3, 'IPPIS, Rate A, December 2026'], [ids.navy4, 'Navy Payroll, Rate B, December 2026']]) {
    const m = await page(id);
    assert.deepEqual([m.label, m.can.match, m.can.sendSupplement, m.can.newLines], [label, false, false, false]);
    assert.deepEqual(m.postings.map((x) => x.into.name), m.postings.map(() => 'Alpha Bank'), 'the account it really went to is shown, not where one would go now');
    assert.equal(ok(await ada.get(`/api/payroll/months/${id}/lines?list=matched`)).length, m.lines);
    const pdf = await ada.get(`/api/payroll/months/${id}/summary/print`);
    assert.deepEqual([pdf.status, pdf.body.subarray(0, 5).toString()], [200, '%PDF-']);
  }
  no(await act(ada, ids.navy1, 'match'), 409, 'POSTED_BEFORE');
  no(await act(ada, ids.navy1, 'supplement'), 409, 'POSTED_BEFORE');
  const boxes = ok(await ada.get(`/api/payroll/months?month=${M}`)).rows;
  assert.deepEqual(boxes.filter((b) => ['1', '3', '4'].includes(b.classCode)).map((b) => [b.classCode, b.state, b.total, b.navy, b.ippis, b.old && b.old.map((x) => [x.name, x.total])]), [
    ['1', 'posted', '330.00', '330.00', '0.00', [['Navy Payroll', '330.00']]],
    ['3', 'posted', '1060.00', '500.00', '560.00', [['Navy Payroll', '500.00'], ['IPPIS', '560.00']]],
    ['4', 'not-looked', null, null, null, null],
  ]);
  // compared with its own table alone, as it was taken in
  await db.query("UPDATE payroll_months SET mark = 'x' WHERE id = ?", [ids.navy1]);
  ok(await ada.post(`/api/payroll/months/${ids.navy1}/compare`));
  assert.deepEqual([(await page(ids.navy1)).payrollNow.state, (await page(ids.navy1)).payrollNow.differences.ours], ['same', 0]);
});

test('whatever became of the tables, nothing is posted while a posting of the class and month stands', async () => {
  // as if the old month were not there at all: its row says reversed, and its document does not
  await db.query("UPDATE payroll_months SET status = 'reversed', live = NULL WHERE id = ?", [ids.navy1]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  const { id } = ok(await ada.post('/api/payroll/months', { classCode: '1', period: M, withoutIppis: true }));
  assert.equal((await page(id)).sums.toPost.lines, 3);
  ok(await act(ada, id, 'send'));
  no(await act(ben, id, 'approve'), 409, 'POSTED_BEFORE');
  assert.equal(await both(), '1790.00');
  // and the rows of what stands posted refuse it by themselves
  const repo = require('../../src/modules/payroll/payroll.repo'); // eslint-disable-line global-require
  await assert.rejects(db.transaction((tx) => repo.addPosting({ monthId: id, fundId: w.funds.a, sourceKey: 'x:y', documentId: 1, members: 3, amount: '330.00', by: ben.userId }, { period: M }, tx.connection)), { code: 'ER_DUP_ENTRY' });
  ok(await act(ben, id, 'reject', { reason: 'It is posted' }));
  ok(await act(ada, id, 'discard'));
  await db.query("UPDATE payroll_months SET status = 'posted', live = 1 WHERE id = ?", [ids.navy1]);
});

test('reversed, one after the other, and taken in as one month: each deduction is in the books once', async () => {
  // class 3, both: the Navy's is reversed, and IPPIS's still stands against the class's month and against its own deduction
  await reversed(ids.navy3);
  assert.equal(await both(), '1290.00');
  assert.match(no(await ada.post('/api/payroll/months', { classCode: '3', period: M }), 409, 'POSTED_BEFORE'), /^IPPIS, Rate A/);
  assert.deepEqual((await db.query('SELECT member_id, source, place FROM payroll_posted WHERE member_id = 5')).map((r) => Object.values(r)), [[5, 'ippis', 0]]);
  await db.query('UPDATE payroll_months SET reversal_by = NULL, reversal_at = NULL, reversal_reason = NULL WHERE id = ?', [ids.ippis3]); // asked for before, by somebody else
  await reversed(ids.ippis3);
  assert.equal(await both(), '730.00');
  const { id } = ok(await ada.post('/api/payroll/months', { classCode: '3', period: M }));
  // PR401 is No: 500.00 once, from the Navy. PR402 is Yes: 60.00 from IPPIS
  assert.deepEqual((await page(id)).posting.map((f) => [f.fund, f.amount]), [['Alpha Fund', '560.00']]);
  ok(await act(ada, id, 'send'));
  ok(await act(ben, id, 'approve'));
  assert.equal(await both(), '1290.00');
  assert.deepEqual((await db.query("SELECT source_key FROM payroll_postings WHERE source_key LIKE 'payroll:ALP:%3:202612' ORDER BY id")).map((k) => k.source_key), ['payroll:ALP:navy:3:202612', 'payroll:ALP:ippis:3:202612', 'payroll:ALP:3:202612']);
  // class 4's was reversed long ago: its month is taken in like any other
  const four = ok(await ada.post('/api/payroll/months', { classCode: '4', period: M, withoutIppis: true })).id;
  ok(await act(ada, four, 'send'));
  ok(await act(ben, four, 'approve'));
  assert.deepEqual([await both(), (await ledger.check({})).problems], ['1360.00', []]);
});

test('down with a month that is one already posted, and up again: it comes back as it was', async () => {
  const all = async () => JSON.stringify([await db.query('SELECT * FROM payroll_months ORDER BY id'), await db.query('SELECT * FROM payroll_lines ORDER BY id'), await db.query('SELECT month_id, code_id, source, by_ippis, line_count, amount FROM payroll_month_codes ORDER BY 1, 2, 3'), await db.query('SELECT source, period, member_id, code_id, place, posting_id, amount FROM payroll_posted ORDER BY id'), await db.query('SELECT * FROM payroll_postings ORDER BY id')]);
  const was = await all();
  await migrator.migrateDown(2); // the batch of the later ones, and this one
  assert.deepEqual((await db.query("SELECT class_code, source, live FROM payroll_months WHERE status = 'posted' ORDER BY id")).map((r) => Object.values(r)), [['1', 'navy', 1], ['2', 'ippis', 1], ['3', 'navy', 1], ['4', 'navy', 1]]);
  assert.deepEqual((await db.query('SELECT source FROM payroll_posted WHERE member_id IN (5, 6) ORDER BY member_id')).map((r) => r.source), ['navy', 'ippis'], 'what came from IPPIS stays posted as that, against the old way');
  await h.upgrade();
  assert.equal(await all(), was);
});
