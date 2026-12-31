'use strict';

/*
 * Funds collected once a year, through the payroll link, by hand figures. NAVIP is Alpha Fund here (every active member) and Dependant Fund is
 * Beta Fund (those payroll sends); both are due once a year, 1,000.00 and 400.00. Class 3 is members 1 to 10, class 4 members 11 to 14.
 *
 *   PR308 NAVIP to Alpha   PR317 NAVIP ARREARS to Alpha, arrears   PR305 DEPENDANT FUND to Beta   PR315 DEPENDANT FUND ARRS to Beta, arrears
 *
 *   March 2027      class 4   TT/1010 PR308 1,000.00: one line of four, and no collection
 *   June 2027       class 3   TT/1000 to TT/1008 PR308 1,000.00 and PR305 400.00;  TT/1009 nothing
 *                             TT/1000 PR317 250.00;  TT/1001 PR315 -50.00, taken off their 400.00
 *   July 2027       class 3   the code was left Active: TT/1000 to TT/1007 PR308 1,000.00 again;  TT/1009 PR308 1,000.00
 *   September 2027  class 3   TT/1002 PR317 90.00
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('payyear', { payroll: true });
const { start, EVERY } = require('./api');
const { pdfText } = require('./pdf');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');

clock.today = () => '2027-10-05';
const { db, payroll: p } = h;
const [MARCH, JUNE, JULY, SEPTEMBER] = ['202703', '202706', '202707', '202709'];
const n = (i) => `TT/${1000 + i}`;
const line = (i, code, amount) => ({ number: n(i), code, amount });
const upTo = (last, code, amount, from = 0) => Array.from({ length: last - from + 1 }, (_, i) => line(from + i, code, amount));
const paid = (last, from = 0) => upTo(last, 'PY01', '90000.00', from);
let w;
let app;
let ada;
let ben;
let eve;
const ids = {};
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body).slice(0, 600)); return r.body.data; };
const no = (r, status, code) => { assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body).slice(0, 600)); return r.body.error.message; };
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, twice: m.twice, ...body }); };
const take = async (classCode, period, more = {}) => ok(await ada.post('/api/payroll/months', { classCode, period, ...more })).id;
const of = async (id, fund) => (await page(id)).collections.find((c) => c.fundId === fund);
const against = async (id, state = '') => { const r = (await ada.get(`/api/payroll/months/${id}/against?fund=${w.funds.a}&state=${state}`)).body; return [r.meta.counts, r.data.map((x) => [x.serviceNumber, x.expected, x.came, x.received, x.status])]; };
const received = async (period, who = ada) => { const r = (await who.get(`/api/contributions?month=${period}`)).body; return [r.meta, Object.fromEntries(r.data.map((x) => [x.serviceNumber, x.status]))]; };
const trustee = (k) => ledger.balance({ fundId: w.funds[k], accountId: w.acc[k === 'a' ? 'trusteeA' : 'trusteeB'] });
async function match(code, goesTo, fundId, more = {}) {
  const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
  const { id } = ok(await ada.post('/api/payroll/codes', { codeId, goesTo, fundId, from: '202601', ...more }));
  ok(await ben.post(`/api/payroll/codes/${id}/approve`));
}
const formOf = async (id) => { const f = ok(await ada.get(`/api/funds/${id}`)); return { name: f.name, who: f.who, ...Object.fromEntries(f.accounts.map((a) => [a.key, a.id])) }; };

test.before(async () => {
  await h.create();
  w = await h.world({ first: '202701', period: '202707', members: 14 }); // the ledger is in July: June is posted there, and is June’s
  await p.make({ people: 20, awkward: false, classes: true });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
  await db.query("UPDATE members SET class_code = IF(id <= 10, '3', '4'), rank_id = 1");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', 1, 'SM' FROM members");
  for (const [f, amount] of [[w.funds.a, '1000.00'], [w.funds.b, '400.00']]) {
    const set = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, approved_period, status, entered_by, decided_by, decided_at) VALUES (?, '202701', '202701', 'approved', ?, ?, NOW())", [f, w.people.enter.userId, w.people.approve.userId])).insertId;
    await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 1, ?)', [set, amount]);
  }
  await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.b]);
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  eve = await app.person({ username: 'eve', fund: w.funds.a, may: ['accounts.monthend:view'] });
  const [like] = await p.query("SELECT * FROM py_elementtype WHERE PaymentType = 'PR401'");
  for (const [code, name] of [['PR308', 'NAVIP'], ['PR317', 'NAVIP ARREARS'], ['PR305', 'DEPENDANT FUND'], ['PR315', 'DEPENDANT FUND ARRS']]) {
    await p.query('DELETE FROM py_elementtype WHERE PaymentType = ?', [code]);
    await p.query('INSERT INTO py_elementtype SET ?', [{ ...like, PaymentType: code, elmDesc: name }]);
  }
  for (const c of ['3', '4']) {
    await p.months('says', c, { PR308: 'No', PR317: 'No', PR305: 'No', PR315: 'No' });
    await p.months('bt05', c, { year: 2027, month: 10, previous: 9 });
    for (const period of [MARCH, JUNE, JULY, SEPTEMBER]) await p.months('publish', { classCode: c, period });
  }
  await p.months('history', '4', MARCH, [line(10, 'PR308', '1000.00'), ...paid(13, 10)]);
  await p.months('history', '3', JUNE, [...upTo(8, 'PR308', '1000.00'), ...upTo(8, 'PR305', '400.00'), line(0, 'PR317', '250.00'), line(1, 'PR315', '-50.00'), ...paid(9)]);
  await p.months('history', '3', JULY, [...upTo(7, 'PR308', '1000.00'), line(9, 'PR308', '1000.00'), ...paid(9)]);
  await p.months('history', '3', SEPTEMBER, [line(2, 'PR317', '90.00'), ...paid(9)]);
  ok(await ada.post('/api/payroll/look', { period: JUNE }));
});
test.after(async () => { await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

test('Fund Type: every month until a person changes it, from a year on; the change is audited, and a year that is over cannot be named', async () => {
  const url = `/api/funds/${w.funds.a}`;
  const before = ok(await ada.get(url));
  assert.deepEqual([before.collection.how, before.collection.text, before.collection.from, before.collection.later], ['month', 'Every Month', 2027, []]);
  const choices = ok(await ada.get('/api/funds/choices'));
  assert.deepEqual([choices.how, choices.usual, choices.usualMonths[5]], [[{ id: 'month', text: 'Every Month' }, { id: 'year', text: 'Once a Year' }], 6, { id: 6, text: 'June' }]);
  const form = await formOf(w.funds.a);
  for (const [bad, field] of [[{ how: 'week' }, 'how'], [{ how: 'year', usual: 13, fromYear: 2027 }, 'usual'], [{ how: 'year', fromYear: 2027 }, 'usual'], [{ how: 'year', usual: 6, fromYear: 2026 }, 'fromYear'], [{ how: 'year', usual: 6, fromYear: 2040 }, 'fromYear']]) {
    const r = await ada.put(url, { ...form, ...bad });
    no(r, 422, 'VALIDATION_ERROR');
    assert.ok(r.body.error.fields[field], JSON.stringify(r.body));
  }
  assert.equal(ok(await ada.put(url, form)).collection.text, 'Every Month'); // a form that does not name it leaves it
  // from 2028 first: 2027 stays every month
  const later = ok(await ada.put(url, { ...form, how: 'year', usual: 8, fromYear: 2028 })).collection;
  assert.deepEqual([later.text, later.later, later.how, later.usual, later.from], ['Every Month', ['From 2028: Once a Year, usually from August'], 'year', 8, 2028]);
  // and from 2027 after all, which takes the place of what was said of the years after it
  const now = ok(await ada.put(url, { ...form, how: 'year', usual: 6, fromYear: 2027 })).collection;
  assert.deepEqual([now.text, now.later, now.from], ['Once a Year, usually from June', [], 2027]);
  assert.deepEqual(ok(await ada.put(url, { ...form, how: 'year', usual: 6, fromYear: 2027 })).collection, now);
  assert.deepEqual(ok(await ada.put(url, form)).collection, now);
  const said = (await db.query("SELECT changes FROM audit_trail WHERE table_name = 'fund_collections' AND record_id = 'ALP' ORDER BY id")).map((r) => (typeof r.changes === 'string' ? JSON.parse(r.changes) : r.changes)[0]);
  assert.deepEqual(said.map((c) => [c.from, c.to]), [['Every Month', 'Once a Year, usually from August, from 2028'], ['Once a Year, usually from August, from 2028', 'Once a Year, usually from June, from 2027']]);
  // back to every month before anything came: nothing is kept of it, and once a year again
  ok(await ada.put(url, { ...form, how: 'month', fromYear: 2027 }));
  assert.deepEqual(await db.query('SELECT * FROM fund_collections'), []);
  ok(await ada.put(url, { ...form, how: 'year', usual: 6, fromYear: 2027 }));
  ok(await ada.put(`/api/funds/${w.funds.b}`, { ...await formOf(w.funds.b), how: 'year', usual: 6, fromYear: 2027 }));
});

test('Pay Codes: arrears are proposed from the name, and what a person says is approved with the match', async () => {
  const shown = (await ada.get('/api/payroll/codes?q=PR3&inactive=1')).body.data;
  assert.deepEqual(['PR305', 'PR308', 'PR315', 'PR317'].map((c) => shown.find((x) => x.code === c).proposedArrears), [false, false, true, true]);
  await match('PR308', 'contribution', w.funds.a);
  await match('PR305', 'contribution', w.funds.b);
  await match('PR317', 'contribution', w.funds.a, { arrears: true });
  await match('PR315', 'contribution', w.funds.b, { arrears: '1' });
  const row = async (code) => (await ada.get(`/api/payroll/codes?q=${code}`)).body.data[0].now;
  assert.deepEqual([(await row('PR308')).arrears, (await row('PR317')).arrears], [false, true]);
  const [{ changes }] = await db.query("SELECT changes FROM audit_trail WHERE table_name = 'payroll_code_matches' AND record_id = 'PR317' ORDER BY id DESC LIMIT 1");
  assert.match(JSON.stringify(changes), /A Contribution \(arrears\), Alpha Fund, from January 2026/);
  const loan = (await db.query("SELECT id FROM payroll_codes WHERE code = 'PL601'"))[0].id;
  const made = ok(await ada.post('/api/payroll/codes', { codeId: loan, goesTo: 'none', arrears: true, from: '202601' }));
  assert.deepEqual(await db.query('SELECT arrears FROM payroll_code_matches WHERE id = ?', [made.id]), [{ arrears: 0 }]); // arrears are of a contribution alone
});

test('one line of a class in March: the approver is told, and nobody else of the class is missing', async () => {
  // July is open and nothing has come: one plain line on the dashboard and on Month End Processing, in the way of nothing, and only to whoever sees contributions
  const line = 'Alpha Fund has not been collected in 2027. It usually comes from June.';
  const dan = await app.person({ username: 'dan', fund: w.funds.a, may: ['accounts.documents:view', 'dashboard.home:view'] });
  assert.deepEqual([ok(await ada.get('/api/dashboard')).notes, ok(await dan.get('/api/dashboard')).notes, ok(await eve.get('/api/periods/month-end')).notes], [[line], [], [line]]);
  ids.march = await take('4', MARCH);
  const c = await of(ids.march, w.funds.a);
  assert.deepEqual([c.how, c.year, c.collects, c.twice.members], ['year', 2027, false, 0]);
  assert.deepEqual(c.notes, [{ kind: 'stray', text: '1 member of Rate B had something in March 2027, out of 4 who are due. That is not taken for the class’s collection, so nobody else is said to be missing.' }]);
  assert.deepEqual(await against(ids.march), [{ short: 0, over: 0, missing: 0, twice: 0, counted: 0, alone: 1 }, [['TT/1010', null, '1000.00', '1000.00', 'alone']]]);
  ok(await act(ada, ids.march, 'send'));
  ok(await act(ben, ids.march, 'approve'));
  assert.deepEqual((await received(MARCH))[1], { 'TT/1010': 'alone' });
});

test('June, posted in the ledger’s July: both funds, the arrears apart, and what is less than nothing taken off the other', async () => {
  ids.june = await take('3', JUNE);
  const m = await page(ids.june);
  // Alpha 9 x 1,000.00 + 250.00;  Beta 9 x 400.00 - 50.00
  assert.deepEqual(m.posting.map((f) => [f.fund, f.members, f.amount, f.openLabel]), [['Alpha Fund', 9, '9250.00', 'July 2027'], ['Beta Fund', 9, '3550.00', 'July 2027']]);
  const [alpha, beta] = [await of(ids.june, w.funds.a), await of(ids.june, w.funds.b)];
  assert.deepEqual([alpha.collects, alpha.notes, alpha.twice.text, alpha.arrears], [true, [], '', { members: 1, amount: '250.00' }]);
  assert.deepEqual([beta.collects, beta.arrears], [true, { members: 1, amount: '-50.00' }]);
  assert.deepEqual([m.twice, await against(ids.june)], [{}, [{ short: 0, over: 0, missing: 1, twice: 0, counted: 0, alone: 0, arrears: 1 }, [['TT/1009', '1000.00', '0.00', '0.00', 'missing']]]]);
  const credit = (await ada.get(`/api/payroll/months/${ids.june}/credits?fund=${w.funds.a}`)).body.data;
  assert.deepEqual([credit[0].amount, credit[0].arrears, credit[1].arrears], ['1250.00', '250.00', '0.00']);
  ok(await act(ada, ids.june, 'send'));
  ok(await act(ben, ids.june, 'approve'));
  assert.deepEqual([await trustee('a'), await trustee('b')], ['10250.00', '3550.00']); // with March’s 1,000.00
  const [meta, states] = await received(JUNE);
  assert.deepEqual([meta.expected, meta.received, meta.came, meta.arrears], ['10000.00', '9000.00', '9000.00', '250.00']);
  assert.deepEqual([states['TT/1000'], states['TT/1009'], states['TT/1010']], ['matched', 'missing', undefined]);
  assert.deepEqual((await db.query("SELECT b.arrears, SUM(r.amount) AS amount FROM contribution_batches b JOIN contribution_receipts r ON r.batch_id = b.id WHERE b.period = ? GROUP BY b.fund_id, b.arrears ORDER BY b.fund_id, b.arrears", [JUNE])).map((r) => [r.arrears, r.amount]), [[0, '9000.00'], [1, '250.00'], [0, '3550.00']]);
  const own = await ada.as(w.funds.b);
  assert.deepEqual([(await received(JUNE, own))[1]['TT/1001'], (await received(JULY, own))[1]], ['short', {}]); // 350.00 of 400.00
});

test('July, the code left Active: the approver sees who has been collected from already before anything is posted, and it is not held out', async () => {
  ids.july = await take('3', JULY);
  const c = await of(ids.july, w.funds.a);
  assert.deepEqual([c.collects, c.twice.members, c.twice.within, c.twice.months.map((x) => [x.period, x.members])], [false, 8, 0, [[JUNE, 8]]]);
  assert.equal(c.twice.text, '8 members have been collected from already in June 2027.');
  const [counts, first] = await against(ids.july);
  assert.deepEqual([counts, first[0], first.length], [{ short: 0, over: 0, missing: 0, twice: 8, counted: 1, alone: 0 }, ['TT/1000', null, '1000.00', '2000.00', 'twice'], 8]);
  assert.deepEqual((await against(ids.july, 'counted'))[1], [['TT/1009', null, '1000.00', '1000.00', 'counted']]);
  assert.deepEqual((await page(ids.july)).posting.map((f) => f.amount), ['9000.00'], 'all of it is to be posted');
  ok(await act(ada, ids.july, 'send'));
  // approved without having been shown it, or with another number: refused, and nothing is posted
  for (const twice of [undefined, {}, { [w.funds.a]: 7 }]) assert.match(no(await act(ben, ids.july, 'approve', { twice }), 409, 'COLLECTED_ALREADY'), /^8 of these members have been collected from already for Alpha Fund in 2027\./);
  assert.equal(await trustee('a'), '10250.00');
});

test('it is on the approver’s paper and in Excel, first of what is said', async () => {
  const paper = await pdfText((await ben.get(`/api/payroll/months/${ids.july}/summary/print`)).body);
  assert.match(paper, /Alpha Fund: 8 members have been collected from already in June 2027\./);
  const list = await pdfText((await ben.get(`/api/payroll/months/${ids.july}/discrepancies/print?fund=${w.funds.a}`)).body);
  assert.match(list, /8 members have been collected from already in June 2027\./);
  assert.match(list, /Came in July ₦? ?In 2027/);
  assert.match(list, /₦1,000\.00 ₦2,000\.00/);
  const ExcelJS = require('exceljs'); // eslint-disable-line global-require
  for (const what of ['summary', 'discrepancies']) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await ben.get(`/api/payroll/months/${ids.july}/${what}/excel?fund=${w.funds.a}`)).body);
    assert.match(JSON.stringify(book.worksheets.map((s) => s.getSheetValues())), /8 members have been collected from already in June 2027/);
  }
});

test('approved with it in sight: posted whole. June has them over, and whoever was left out in June is short of nothing', async () => {
  ok(await act(ben, ids.july, 'approve'));
  assert.equal(await trustee('a'), '19250.00');
  const [meta, june] = await received(JUNE);
  assert.deepEqual([june['TT/1000'], june['TT/1008'], june['TT/1009']], ['over', 'matched', 'matched']);
  // 10 x 1,000.00 due; 9,000.00 in June and 9,000.00 in July
  assert.deepEqual([meta.expected, meta.received, meta.difference, meta.counts.twice], ['10000.00', '18000.00', '8000.00', 8]);
  assert.equal((await of(ids.june, w.funds.a)).twice.text, '8 members were collected from in July 2027 too.');
  const paper = await pdfText((await ada.get(`/api/contributions/print?month=${JULY}`)).body);
  assert.match(paper, /8 members have been collected from already in June 2027\./);
  assert.match(paper, /Collected Twice/);
  assert.match(await pdfText((await ada.get(`/api/contributions/discrepancies/print?month=${JUNE}`)).body), /Collected from in July 2027 too/);
});

test('arrears in September are posted, and are no collection and nobody’s second', async () => {
  ids.september = await take('3', SEPTEMBER);
  const c = await of(ids.september, w.funds.a);
  assert.deepEqual([c.twice.members, c.notes, c.arrears], [0, [], { members: 1, amount: '90.00' }]);
  ok(await act(ada, ids.september, 'send'));
  ok(await act(ben, ids.september, 'approve'));
  assert.equal(await trustee('a'), '19340.00');
  const [meta, states] = await received(SEPTEMBER);
  assert.deepEqual([states, meta.arrears, meta.year.notes[0].text], [{ 'TT/1002': 'arrears' }, '90.00', 'Alpha Fund was collected in June 2027 (Rate A). Only arrears came in September 2027.'.replace(' (Rate A)', '')]);
  assert.deepEqual((await ledger.check({})).problems, []);
  assert.deepEqual([ok(await ada.get('/api/dashboard')).notes, ok(await eve.get('/api/periods/month-end')).notes], [[], []]);
});

test('reversed, June is no collection any more and July is; taken in again, it is the collection again and the approver is told of July', async () => {
  ok(await act(ada, ids.june, 'reversal', { reason: 'Wrong amounts' }));
  ok(await act(ben, ids.june, 'reversal/approve'));
  const [meta, july] = await received(JULY);
  assert.deepEqual([meta.expected, meta.counts.twice, july['TT/1000'], july['TT/1008'], july['TT/1009']], ['10000.00', 0, 'matched', 'missing', 'matched']);
  assert.deepEqual((await received(JUNE))[1], {});
  const again = await take('3', JUNE);
  assert.equal((await of(again, w.funds.a)).twice.text, '8 members have been collected from already in July 2027.');
  assert.equal((await of(again, w.funds.a)).collects, true);
  ok(await act(ada, again, 'send'));
  ok(await act(ben, again, 'approve'));
  ids.june = again;
});

test('two months of a year approved at the same moment: the second is refused until it has been looked at', async () => {
  const [AUGUST, OCTOBER] = ['202708', '202705'];
  for (const period of [AUGUST, OCTOBER]) {
    await p.months('publish', { classCode: '4', period });
    await p.months('history', '4', period, [...upTo(13, 'PR308', '1000.00', 11), ...paid(13, 10)]);
  }
  const cal = await app.person({ username: 'cal', fund: w.funds.a, may: EVERY });
  const made = [await take('4', AUGUST), await take('4', OCTOBER)];
  for (const id of made) { assert.deepEqual((await page(id)).twice, {}); ok(await act(ada, id, 'send')); }
  const was = await trustee('a');
  const [x, y] = await Promise.all([act(ben, made[0], 'approve'), act(cal, made[1], 'approve')]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409], JSON.stringify([x.body, y.body]));
  assert.ok(['COLLECTED_ALREADY', 'WHAT_IS_POSTED_CHANGED', 'BUSY'].includes((x.status === 409 ? x : y).body.error.code), JSON.stringify([x.body, y.body]));
  // three members, 1,000.00 each, once
  assert.equal(Number(await trustee('a')) - Number(was), 3000);
  const left = made[x.status === 409 ? 0 : 1];
  assert.equal((await of(left, w.funds.a)).twice.members, 3);
  ok(await act(ben, left, 'approve'));
});
