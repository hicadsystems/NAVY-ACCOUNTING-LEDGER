'use strict';

/*
 * The owner's rule of 30/12/2026, by hand figures: a class has one month, and payroll's Yes or No for each pay code says whether its amounts
 * come from IPPIS or from the Navy.
 *
 * Alpha Fund (ALP) takes PR401, PR409, PR777 and PR888; Beta Fund (BET) takes PR402. Both are open in December 2026.
 *
 * Class 3, December 2026. PR401 is Yes, PR409 is No, PR777 has nothing there and PR888 is not in the class's list: neither is Yes, so both are the Navy's
 *              Navy                       IPPIS                      what becomes of it
 *   TT/1000    PR401 1,000.00             PR401 1,000.00             IPPIS's alone is a line
 *   TT/1001                               PR401   900.00             IPPIS counts
 *   TT/1002    PR401   800.00                                        IPPIS has none for this person: the Navy's own counts
 *   TT/1000    PR409    50.00             PR409    55.00             the Navy's alone is a line
 *   TT/1003    PR409    60.00                                        Navy counts
 *   TT/1004                               PR409    70.00             no line
 *   TT/1000    PR777     5.00             PR777     6.00             the Navy's alone is a line
 *   TT/1001                               PR888     7.00             no line
 *   TT/1000    PR301 12,000.00            PR301 12,000.00            IPPIS's alone, and not for the ledger
 *   TT/1000    PR666     3.00                                        a code nobody has matched
 *   TT/1005    PR409    40.00, no net pay PR401   500.00             the Navy's was not paid; IPPIS says nothing of net pay, so its line counts
 *   TT/1006    PR401   300.00             PR401   300.00 as OLD/6    IPPIS counts, under the former number; the Navy's is the same deduction again
 *   TT/1007    PR409   100.00             PR401   -30.00             one fund: one credit of 70.00
 *   XX/9999    PR401    10.00             PR401    10.00             nobody's number, in IPPIS
 *
 * Alpha: TT/1000 1,055.00, TT/1001 900.00, TT/1002 800.00, TT/1003 60.00, TT/1005 500.00, TT/1006 300.00, TT/1007 70.00 = 3,685.00, seven members
 *        from the Navy 50.00 + 60.00 + 100.00 + 5.00 + 800.00 = 1,015.00; from IPPIS 1,000.00 + 900.00 + 500.00 + 300.00 - 30.00 = 2,670.00
 * Lines: 11 in each table; 8 of the Navy's and 7 of IPPIS's are the month's: one amount of a code for a person.
 *
 * Class 4, where PR401 is No:  TT/1010 PR401 Navy 1,000.00 and IPPIS 999.00: the Navy's counts
 *                              TT/1000 PR401 Navy 1,000.00: moved from class 3, where it is posted: the same deduction again
 *                              TT/1001 PR401 IPPIS 900.00: no line
 */
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('payfrom', { payroll: true });
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');

clock.today = () => '2026-12-28';
const { db, payroll: p } = h;
const M = '202612';
const line = (number, code, amount) => ({ number, code, amount });
const paid = (...numbers) => numbers.map((n) => line(n, 'PY01', '90000.00'));
let w;
let app;
let ada;
let ben;
let cal;
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body)); return r.body.error.message; };
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, ...body }); };
const take = async (classCode, more = {}) => ok(await ada.post('/api/payroll/months', { classCode, period: M, ...more })).id;
const lines = async (id, query) => ok(await ada.get(`/api/payroll/months/${id}/lines?${query}`)).map((l) => [l.number, l.code, l.fromLabel, l.amount, l.why]);
const post = async (id) => { ok(await act(ada, id, 'send')); return ok(await act(ben, id, 'approve')).posted; };
const compare = async (id) => { ok(await ada.post(`/api/payroll/months/${id}/compare`)); return (await page(id)).payrollNow; };
const changes = async (id) => ok(await ada.get(`/api/payroll/months/${id}/differences`)).map((d) => [d.number, d.code, d.was, d.wasFrom, d.now, d.nowFrom, d.posted]);
const given = async (memberId, which = 'a') => {
  const accountId = await ledger.findMemberAccount({ fundId: w.funds[which], memberId, type: 'contribution' });
  return accountId ? ledger.balance({ fundId: w.funds[which], accountId }) : null;
};
const trustee = (which = 'a') => ledger.balance({ fundId: w.funds[which], accountId: w.acc[which === 'a' ? 'trusteeA' : 'trusteeB'] });
const box = async (c) => ok(await ada.get(`/api/payroll/months?month=${M}`)).rows.find((r) => r.classCode === c);

test.before(async () => {
  await h.create();
  w = await h.world({ members: 14 });
  await p.make({ people: 20, awkward: false, classes: true });
  await db.query("UPDATE members SET class_code = IF(id <= 10, '3', '4')");
  await db.query("INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES (7, 'OLD/6', 'OLD6', '2020-01-01')");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY });
  for (const c of ['3', '4', '5']) {
    await p.months('bt05', c, { year: 2026, month: 12, previous: 12 });
    await p.months('publish', { classCode: c, period: M });
  }
  await p.months('says', '3', { PR401: 'Yes', PR402: 'Yes', PR409: 'No', PR777: null, PR301: 'Yes', PR666: 'No' });
  await p.months('says', '4', { PR401: 'No', PR402: 'No', PR409: 'No' });
  await p.months('history', '3', M, [line('TT/1000', 'PR401', '1000.00'), line('TT/1002', 'PR401', '800.00'), line('TT/1000', 'PR409', '50.00'), line('TT/1003', 'PR409', '60.00'), line('TT/1000', 'PR777', '5.00'),
    line('TT/1000', 'PR301', '12000.00'), line('TT/1000', 'PR666', '3.00'), line('TT/1005', 'PR409', '40.00'), line('TT/1006', 'PR401', '300.00'), line('TT/1007', 'PR409', '100.00'), line('XX/9999', 'PR401', '10.00'),
    ...paid('TT/1000', 'TT/1002', 'TT/1003', 'TT/1006', 'TT/1007', 'XX/9999')]);
  await p.months('ippis', '3', M, [line('TT/1000', 'PR401', '1000.00'), line('TT/1001', 'PR401', '900.00'), line('TT/1000', 'PR409', '55.00'), line('TT/1004', 'PR409', '70.00'), line('TT/1000', 'PR777', '6.00'), line('TT/1001', 'PR888', '7.00'),
    line('TT/1000', 'PR301', '12000.00'), line('TT/1005', 'PR401', '500.00'), line('OLD/6', 'PR401', '300.00'), line('TT/1007', 'PR401', '-30.00'), line('XX/9999', 'PR401', '10.00')]);
  await p.months('history', '4', M, [line('TT/1010', 'PR401', '1000.00'), line('TT/1000', 'PR401', '1000.00')]);
  await p.months('ippis', '4', M, [line('TT/1010', 'PR401', '999.00'), line('TT/1001', 'PR401', '900.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  for (const [code, goesTo, fundId] of [['PR401', 'contribution', w.funds.a], ['PR409', 'contribution', w.funds.a], ['PR777', 'contribution', w.funds.a], ['PR888', 'contribution', w.funds.a], ['PR402', 'contribution', w.funds.b], ['PR301', 'none', null]]) {
    const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
    const { id } = ok(await ada.post('/api/payroll/codes', { codeId, goesTo, fundId, from: '202601' }));
    ok(await ben.post(`/api/payroll/codes/${id}/approve`));
  }
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

let id;

test('looking: one box for a class, with what is for the ledger from each', async () => {
  const c = await box('3');
  // the same sums as below but for what the ledger's own members say: 10.00 of XX/9999, and the 300.00 that IPPIS has under a former number
  assert.deepEqual([c.state, c.total, c.navy, c.ippis, c.lines, c.noIppis], ['ready', '3995.00', '1315.00', '2680.00', 15, false]);
  assert.deepEqual([(await box('4')).navy, (await box('4')).ippis, (await box('5')).state], ['2000.00', '0.00', 'none']);
});

test('Yes comes from IPPIS and No from the Navy; whoever IPPIS has nothing for has the Navy’s own amount, and nobody has two', async () => {
  id = await take('3');
  const m = await page(id);
  assert.deepEqual([m.lines, m.tables.navy.lines, m.tables.ippis.lines, m.tables.navy.ledger, m.tables.ippis.ledger], [15, 8, 7, '1015.00', '2670.00']);
  assert.deepEqual(m.posting.map((f) => [f.fund, f.members, f.amount, f.navy, f.ippis]), [['Alpha Fund', 7, '3685.00', '1015.00', '2670.00']]);
  assert.deepEqual(m.navyForIppis, { lines: 1, amount: '800.00' });
  assert.deepEqual([m.sums.held, m.sums.notOurs], [{ lines: 3, amount: '12340.00' }, { lines: 1, amount: '12000.00' }]);
  assert.deepEqual(await lines(id, 'list=left-out'), [['TT/1000', 'PR301', 'IPPIS', '12000.00', 'Not for the ledger'], ['TT/1006', 'PR401', 'Navy', '300.00', 'The same deduction again'], ['TT/1005', 'PR409', 'Navy', '40.00', 'Payroll paid this person nothing in this month']]);
  const byCode = ok(await ada.get(`/api/payroll/months/${id}/codes`)).map((c) => [c.code, c.fromLabel, c.lines, c.navyLines, c.amount]);
  assert.deepEqual(byCode, [['PR301', 'IPPIS', 1, 0, '12000.00'], ['PR401', 'IPPIS', 8, 2, '3780.00'], ['PR409', 'Navy', 4, 0, '250.00'], ['PR666', 'Navy', 1, 0, '3.00'], ['PR777', 'Navy', 1, 0, '5.00']], 'each code once');
  assert.deepEqual(await lines(id, 'list=unmatched'), [['XX/9999', 'PR401', 'IPPIS', '10.00', 'No member has this number']]);
  assert.deepEqual((await lines(id, 'list=matched&from=navy')).map((l) => [l[0], l[1], l[3]]), [['TT/1000', 'PR409', '50.00'], ['TT/1000', 'PR777', '5.00'], ['TT/1002', 'PR401', '800.00'], ['TT/1003', 'PR409', '60.00'], ['TT/1007', 'PR409', '100.00']]);
  assert.equal((await lines(id, 'list=matched&from=ippis')).length, 5);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${id}/codes?unmatched=1`)).map((c) => [c.code, c.fromLabel, c.lines]), [['PR666', 'Navy', 1]]);
});

test('posted: a member with a code from each is credited once, with the sum; the key names no table', async () => {
  ok(await act(ada, id, 'outside', { total: '3,000.00' })); // against the IPPIS lines alone: 1,000 + 900 + 12,000 + 500 + 300 - 30 + 10 = 14,680.00
  assert.deepEqual((await page(id)).outside, { total: '3000.00', gap: '-11680.00' });
  await post(id);
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((m) => given(m))), ['-1055.00', '-900.00', '-800.00', '-60.00', null, '-500.00', '-300.00', '-70.00']);
  assert.equal(await trustee(), '3685.00');
  assert.deepEqual((await db.query('SELECT source_key FROM payroll_postings')).map((k) => k.source_key), ['payroll:ALP:3:202612']);
  const accountId = await ledger.findMemberAccount({ fundId: w.funds.a, memberId: 1, type: 'contribution' });
  assert.deepEqual((await db.query('SELECT debit, credit FROM journal_lines WHERE account_id = ?', [accountId])).map((r) => [r.debit, r.credit]), [['0.00', '1055.00']], 'one credit of the sum');
  // what stands is each code once, with where it came from
  assert.deepEqual((await db.query('SELECT c.code, x.source, x.amount FROM payroll_posted x JOIN payroll_codes c ON c.id = x.code_id WHERE x.member_id = 1 ORDER BY c.code')).map((r) => [r.code, r.source, r.amount]), [['PR401', 'ippis', '1000.00'], ['PR409', 'navy', '50.00'], ['PR777', 'navy', '5.00']]);
  const c = await box('3');
  assert.deepEqual([c.state, c.total, c.navy, c.ippis], ['posted', '3685.00', '1015.00', '2670.00']);
});

test('the member’s statement has the one credit', async () => {
  const accountId = await ledger.findMemberAccount({ fundId: w.funds.a, memberId: 1, type: 'contribution' });
  const r = (await ada.get(`/api/members/1/statement?account=${accountId}`)).body;
  assert.deepEqual(r.data.map((x) => [x.narration, x.debit, x.credit]), [['Payroll deductions of December 2026, Rate A', '0.00', '1055.00']], JSON.stringify(r));
});

test('one summary on paper and in Excel, with what came from each as its subtotals, and no "Source" in it', async () => {
  const text = await pdfText((await ada.get(`/api/payroll/months/${id}/summary/print`)).body);
  assert.match(text, /Total of the codes from the Navy 6 ₦ ?258\.00/); // 50 + 60 + 5 + 3 + 40 + 100
  assert.match(text, /Total of the codes from IPPIS 9 ₦ ?15,780\.00/);
  assert.match(text, /Navy ₦ ?1,015\.00 and IPPIS ₦ ?2,670\.00/);
  assert.ok(!/Source/.test(text), text);
  assert.ok(!/Held out/i.test(text), text);
});

test('another class says No of the same code; whoever was moved there is not posted twice', async () => {
  const four = await take('4');
  const m = await page(four);
  assert.deepEqual(m.posting.map((f) => [f.amount, f.members, f.navy, f.ippis]), [['1000.00', 1, '1000.00', '0.00']]);
  const left = ok(await ada.get(`/api/payroll/months/${four}/lines?list=left-out`)).map((l) => [l.number, l.fromLabel, l.state, l.repeats && l.repeats.className]);
  assert.deepEqual(left, [['TT/1000', 'Navy', 'repeated', 'Rate A']]);
  await post(four);
  assert.deepEqual([await given(1), await given(2), await given(11), await trustee()], ['-1055.00', '-900.00', '-1000.00', '4685.00']);
  // and Pay Codes shows the two answers, class by class
  const row = ok(await ada.get('/api/payroll/codes?q=PR401'))[0];
  assert.deepEqual([row.byIppis, row.byClass.filter((c) => ['Rate A', 'Rate B'].includes(c.className)).map((c) => c.says), row.now.fund], [null, [true, false], 'Alpha Fund']);
});

test('no IPPIS lines yet is said before the month is taken in; the person goes on, and the file that comes later is posted as a supplement', async () => {
  // class 5: PR401 is Yes, PR409 is No. TT/1011 and TT/1012
  await p.months('history', '5', M, [line('TT/1011', 'PR409', '25.00'), line('TT/1011', 'PR401', '111.00')]);
  ok(await ada.post('/api/payroll/look', { period: M }));
  assert.equal((await box('5')).noIppis, true);
  assert.match(no(await ada.post('/api/payroll/months', { classCode: '5', period: M }), 409, 'NO_IPPIS'), /^No IPPIS lines for December 2026 yet\./);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM payroll_months WHERE class_code = '5'"))[0].n, 0);
  const five = await take('5', { withoutIppis: true });
  let m = await page(five);
  assert.deepEqual([m.noIppis, m.outside, m.can.outside, m.sums.toPost, m.lines], [true, null, false, { lines: 2, amount: '136.00' }, 2]);
  no(await act(ada, five, 'outside', { total: '1' }), 409, 'NO_IPPIS_LINES');
  await post(five);
  assert.equal(await given(12), '-136.00', 'the Navy’s own figure for what comes from IPPIS');
  no(await act(ada, five, 'new-lines'), 409, 'STATUS_CHANGED');

  await p.months('ippis', '5', M, [line('TT/1011', 'PR401', '111.00'), line('TT/1012', 'PR401', '222.00'), line('TT/1012', 'PR409', '9.00')]);
  assert.deepEqual((await compare(five)).state, 'changed');
  assert.deepEqual(await changes(five), [['TT/1012', 'PR401', null, null, '222.00', 'IPPIS', false]], 'the same amount from IPPIS is no change');
  assert.deepEqual([(await page(five)).can.newLines, (await page(five)).can.sendSupplement], [true, false]);
  no(await ada.post(`/api/payroll/months/${five}/new-lines`, { version: 1 }), 409, 'STATUS_CHANGED');
  assert.deepEqual(ok(await act(ada, five, 'new-lines')), { id: five, lines: 3, toPost: 1 });
  m = await page(five);
  assert.deepEqual([m.noIppis, m.tables.ippis.lines, m.payrollNow.state, m.posting.map((f) => [f.amount, f.narration])], [false, 1, 'same', [['222.00', 'Payroll deductions of December 2026, Rate C, supplement 1']]]);
  ok(await act(ben, five, 'supplement')); // ben sends what ada took in: neither may approve
  no(await act(ada, five, 'supplement/approve'), 403, 'SAME_PERSON');
  no(await act(ben, five, 'supplement/approve'), 403, 'SAME_PERSON');
  const at = await page(five, cal);
  const both = await Promise.all([1, 2, 3].map(() => cal.post(`/api/payroll/months/${five}/supplement/approve`, { version: at.version, opens: at.opens })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409]);
  assert.deepEqual([await given(12), await given(13)], ['-136.00', '-222.00']);
  assert.deepEqual((await db.query('SELECT source_key FROM payroll_postings WHERE month_id = ? ORDER BY id', [five])).map((k) => k.source_key), ['payroll:ALP:5:202612', 'payroll:ALP:5:202612:s1']);
  assert.equal((await compare(five)).state, 'same');
});

test('a Yes or No changed after posting alters nothing that was taken in; it shows as a change, line by line, and the month is reversed whole', async () => {
  const [{ id: five }] = await db.query("SELECT id FROM payroll_months WHERE class_code = '5'");
  await p.months('says', '5', { PR409: 'Yes' });
  assert.equal((await compare(five)).state, 'changed');
  const new9 = ['TT/1012', 'PR409', null, null, '9.00', 'IPPIS', false];
  assert.deepEqual(await changes(five), [new9], 'whoever IPPIS has nothing for keeps the Navy’s own');
  assert.equal((await page(five)).can.newLines, true);
  assert.deepEqual([await given(12), (await page(five)).tables.navy.ledger], ['-136.00', '136.00']);
  // the same amount from the other table is no change; another amount is, and what is posted cannot be added to
  await p.months('ippis', '5', M, [line('TT/1011', 'PR409', '25.00')]);
  await compare(five);
  assert.deepEqual(await changes(five), [new9]);
  await p.months('ippis', '5', M, [line('TT/1011', 'PR409', '26.00')]);
  await compare(five);
  assert.deepEqual(await changes(five), [['TT/1011', 'PR409', '25.00', 'Navy', '26.00', 'IPPIS', true], new9]);
  assert.equal((await page(five)).can.newLines, false);
  no(await act(ada, five, 'new-lines'), 409, 'POSTED_CHANGED');
  ok(await act(ada, five, 'reversal', { reason: 'Payroll changed where PR409 comes from' }));
  ok(await act(ben, five, 'reversal/approve'));
  assert.deepEqual([await given(12), await given(13), (await db.query("SELECT COUNT(*) AS n FROM payroll_posted x JOIN payroll_postings o ON o.id = x.posting_id WHERE o.month_id = ?", [five]))[0].n], ['0.00', '0.00', 0]);
  // a fresh take reads the new word: 26.00 + 111.00 and 9.00 + 222.00, all from IPPIS
  const again = await take('5');
  assert.notEqual(again, five);
  assert.deepEqual((await page(again)).posting.map((f) => [f.amount, f.navy, f.ippis]), [['368.00', '0.00', '368.00']]);
  await post(again);
  assert.deepEqual([await given(12), await given(13)], ['-137.00', '-231.00']);
});

test('a class whose list of pay codes cannot be read is not ready: nobody guesses', async () => {
  const table = `\`${p.database}_3\`.py_elementtype`;
  await p.query(`ALTER TABLE ${table} RENAME COLUMN ipis TO away`);
  try {
    assert.match(no(await ada.post(`/api/payroll/months`, { classCode: '3', period: '202611' }), 409, 'NOT_READY'), /not published/);
    await p.months('publish', { classCode: '3', period: '202611' });
    assert.match(no(await ada.post(`/api/payroll/months`, { classCode: '3', period: '202611' }), 409, 'NOT_READY'), /“Comes Through IPPIS” of payroll’s table “Pay Codes” is not there/);
    assert.equal((await compare(id)).problem !== null, true);
  } finally { await p.query(`ALTER TABLE ${table} RENAME COLUMN away TO ipis`); }
});

test('a month taken in when the other table’s lines were kept comes to the same as one taken in now', async () => {
  const sql = fs.readFileSync(path.join(__dirname, '../../src/db/migrations/20270102_280000_one_amount_of_a_pay_code.sql'), 'utf8');
  const [up, down] = sql.split('-- DOWN').map((part) => part.replace(/^--.*$/gm, '').split(/;\s*$/m).map((x) => x.trim()).filter(Boolean));
  const all = async () => JSON.stringify([await db.query('SELECT * FROM payroll_months ORDER BY id'), await db.query('SELECT * FROM payroll_lines ORDER BY id'), await db.query('SELECT month_id, code_id, source, by_ippis, line_count, amount FROM payroll_month_codes ORDER BY 1, 2, 3')]);
  const was = await all();
  for (const s of down) await db.query(s);
  const code = Object.fromEntries((await db.query("SELECT code, id FROM payroll_codes WHERE code IN ('PR401', 'PR409')")).map((c) => [c.code, c.id])); // of IPPIS, and of the Navy
  await db.query("INSERT INTO payroll_lines (month_id, source, payroll_number, number_key, code_id, amount, state) VALUES (?, 'navy', 'TT/1000', 'TT1000', ?, 1000, 'other-side'), (?, 'ippis', 'TT/1000', 'TT1000', ?, 55, 'other-side')", [id, code.PR401, id, code.PR409]);
  await db.query("UPDATE payroll_lines SET state = 'side-missing', updated_at = updated_at WHERE month_id = ? AND source = 'navy' AND number_key = 'TT1002'", [id]);
  await db.query("UPDATE payroll_month_codes SET line_count = 3, amount = 2100 WHERE month_id = ? AND code_id = ? AND source = 'navy'", [id, code.PR401]);
  await db.query("INSERT INTO payroll_month_codes (month_id, code_id, source, by_ippis, line_count, amount) VALUES (?, ?, 'ippis', 0, 1, 55)", [id, code.PR409]);
  await db.query('UPDATE payroll_months SET line_count = line_count + 2, line_total = line_total + 1055, ippis_lines = ippis_lines + 1, ippis_total = ippis_total + 55, updated_at = updated_at WHERE id = ?', [id]);
  assert.notEqual(await all(), was);
  for (const s of up) await db.query(s);
  assert.equal(await all(), was);
});

test('the books agree with themselves at the end', async () => {
  assert.deepEqual((await ledger.check({})).problems, []);
});
