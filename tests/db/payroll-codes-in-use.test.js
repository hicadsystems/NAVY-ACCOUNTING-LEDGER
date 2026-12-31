'use strict';

/*
 * Pay codes that are not in use in payroll (the owner, 31/12/2026), by hand figures. Payroll makes some codes Active only for the month they
 * are collected. So the status we read is of now: it says which codes are on Pay Codes, and never whether money that was collected counts.
 *
 * Class 3. PR308 (NAVIP) is matched to Alpha Fund, was Active in June 2026 and is Inactive when June is taken in. PR305 is Inactive and nobody
 * has matched it.
 *   June       TT/1000  PR308 1,000.00   PR305 40.00      BP777 50.00, pay and no deduction, matched by nobody
 *              TT/1001  PR308   900.00
 *              Alpha: 1,900.00, two members. PR305 is Not Matched, 40.00. BP777 is not for the ledger, and nobody is asked about it
 *   July       TT/1000  PR409    10.00   and nothing of PR308 or PR305: nothing is said of either
 * Class 4 works on July 2026 now:  TT/1010  PR308 700.00 in the working month, Inactive since it was worked out: posted all the same
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('payinuse', { payroll: true });
const { start, EVERY } = require('./api');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');

clock.today = () => '2026-12-28';
const { db, payroll: p } = h;
const [JUNE, JULY] = ['202606', '202607'];
const line = (number, code, amount) => ({ number, code, amount });
const paid = (...numbers) => numbers.map((n) => line(n, 'PY01', '90000.00'));
let w;
let app;
let ada;
let ben;
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
const page = async (id, who = ada) => ok(await who.get(`/api/payroll/months/${id}`));
const act = async (who, id, what, body = {}) => { const m = await page(id, who); return ok(await who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, ...body })); };
const take = async (classCode, period) => ok(await ada.post('/api/payroll/months', { classCode, period })).id;
const post = async (id) => { await act(ada, id, 'send'); await act(ben, id, 'approve'); };
const look = async () => ok(await ada.post('/api/payroll/look', { period: JUNE }));
const codes = async (query = '') => { const r = await ada.get(`/api/payroll/codes?${query}`); ok(r); return r.body; };
const names = async (query) => (await codes(query)).data.map((c) => c.code).sort();
const row = async (code, query = '') => (await codes(`q=${code}${query}`)).data[0] || null;
const compare = async (id) => { ok(await ada.post(`/api/payroll/months/${id}/compare`)); const { state, differences } = (await page(id)).payrollNow; return [state, differences.ours, differences.others]; };
const trustee = () => ledger.balance({ fundId: w.funds.a, accountId: w.acc.trusteeA });
async function match(code, goesTo, fundId) {
  const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
  const { id } = ok(await ada.post('/api/payroll/codes', { codeId, goesTo, fundId, from: '202601' }));
  ok(await ben.post(`/api/payroll/codes/${id}/approve`));
}

test.before(async () => {
  await h.create();
  w = await h.world({ members: 14 });
  await p.make({ people: 20, awkward: false, classes: true });
  await db.query("UPDATE members SET class_code = IF(id <= 10, '3', '4')");
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  for (const c of ['1', '2', '3', '4', '5', '6']) await p.months('says', c, { PR308: 'No', PR305: 'No', PR409: 'No', PR901: 'No', PR902: '', PR903: 'No', PR904: 'No', PR905: 'No', PR906: 'No', PR907: 'No', BP777: 'No' });
  for (const c of ['1', '2', '3', '4', '5', '6']) await p.months('use', c, { PR308: 'Inactive', PR305: 'Inactive', BP777: 'Inactive', PR901: 'active ', PR902: 'Yes', PR903: '1', PR904: '', PR905: null, PR906: '0', PR907: 'Inactive' });
  await p.months('use', '5', { PR907: 'Active' }); // in use in one class and not in the others
  await p.months('bt05', '3', { year: 2026, month: 12, previous: 11 });
  await p.months('bt05', '4', { year: 2026, month: 7, previous: 6 });
  for (const [c, period] of [['3', JUNE], ['3', JULY], ['4', JULY]]) await p.months('publish', { classCode: c, period });
  await p.months('history', '3', JUNE, [line('TT/1000', 'PR308', '1000.00'), line('TT/1001', 'PR308', '900.00'), line('TT/1000', 'PR305', '40.00'), line('TT/1000', 'BP777', '50.00'), ...paid('TT/1000', 'TT/1001')]);
  await p.months('history', '3', JULY, [line('TT/1000', 'PR409', '10.00'), ...paid('TT/1000', 'TT/1001')]);
  await p.months('working', '4', JULY, [line('TT/1010', 'PR308', '700.00')]);
});
test.after(async () => { await app.stop(); await h.drop(); });

test('before anybody has looked, what is known of a code stays on the page', async () => {
  await db.query("INSERT INTO payroll_codes (code) VALUES ('PR999')"); // as the migrations leave one: nobody knows yet
  assert.deepEqual((await codes()).data.map((c) => [c.code, c.active]), [['PR999', null]]);
});

test('Pay Codes has those in use in a class: Active, Yes or 1. The others come when they are asked for, and are not counted as Not Matched', async () => {
  await look();
  assert.deepEqual(await names(), ['BP101', 'PL501', 'PL502', 'PL510', 'PL601', 'PR301', 'PR401', 'PR402', 'PR409', 'PR901', 'PR902', 'PR903', 'PR907']);
  const all = await codes('inactive=1');
  const hidden = all.data.filter((c) => c.active === false).map((c) => c.code).sort();
  assert.deepEqual(hidden, ['BP777', 'PR305', 'PR308', 'PR904', 'PR905', 'PR906', 'PR999']);
  assert.deepEqual([(await codes()).meta.counts.unmatched, (await codes()).meta.total, all.meta.counts.unmatched, all.meta.total], [13, 13, 20, 20]);
  assert.deepEqual([(await row('PR907')).active, await row('PR308'), (await row('PR308', '&inactive=1')).active], [true, null, false]);
});

test('one that is not in use can be matched before the month it is collected in; then it is on the page, as inactive', async () => {
  const { id } = ok(await ada.post('/api/payroll/codes', { codeId: (await row('PR308', '&inactive=1')).id, goesTo: 'contribution', fundId: w.funds.a, from: '202601' }));
  assert.deepEqual([(await row('PR308')).active, (await row('PR308')).waiting.goesTo], [false, 'contribution']);
  ok(await ben.post(`/api/payroll/codes/${id}/reject`, { reason: 'Not yet' }));
  assert.equal(await row('PR308'), null, 'turned down, with nothing else to keep it there');
  await match('PR308', 'contribution', w.funds.a);
  await match('PR409', 'contribution', w.funds.b);
  assert.deepEqual([(await row('PR308')).active, (await row('PR308')).now.fund], [false, 'Alpha Fund']);
});

let june;

test('money of a code that has gone out of use since is posted like any other; not matched, it is counted and named', async () => {
  june = await take('3', JUNE);
  const m = await page(june);
  assert.deepEqual(m.posting.map((f) => [f.fund, f.members, f.amount]), [['Alpha Fund', 2, '1900.00']]);
  assert.deepEqual([m.sums.unknown, m.sums.notOurs, m.sums.held.lines], [{ lines: 1, amount: '40.00' }, { lines: 1, amount: '50.00' }, 1]);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${june}/codes?unmatched=1`)).map((c) => [c.code, c.lines, c.active]), [['PR305', 1, false]]);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${june}/codes`)).map((c) => [c.code, c.goesTo]), [['BP777', 'none'], ['PR305', null], ['PR308', 'contribution']]);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${june}/lines?list=left-out`)).map((l) => [l.code, l.amount, l.why]), [['BP777', '50.00', 'Not for the ledger']]);
  // so PR305 is on Pay Codes now, with its line; BP777 is not
  const shown = await codes();
  assert.deepEqual([shown.meta.counts.met, (await row('PR305')).active, (await row('PR305')).unmatched, await row('BP777')], [1, false, { lines: 1, amount: '40.00', from: JUNE }, null]);
  await post(june);
  assert.equal(await trustee(), '1900.00');
  assert.deepEqual((await db.query('SELECT c.code, k.by_ippis, k.active FROM payroll_month_codes k JOIN payroll_codes c ON c.id = k.code_id WHERE k.month_id = ? ORDER BY c.code', [june])).map((r) => Object.values(r)), [['BP777', 0, 0], ['PR305', 0, 0], ['PR308', 0, 0]], 'the status is kept with the month');
});

test('a month the code is not collected in says nothing of it', async () => {
  const july = await take('3', JULY);
  const m = await page(july);
  assert.deepEqual([m.lines, m.noIppis, m.sums.unknown.lines, m.sums.sideMissing.lines, m.sums.leftOut.lines, m.posting.map((f) => [f.fund, f.amount])], [1, false, 0, 0, 0, [['Beta Fund', '10.00']]]);
  assert.deepEqual(ok(await ada.get(`/api/payroll/months/${july}/against?state=missing`)).filter((r) => r.fund === 'Alpha Fund'), []);
  assert.deepEqual(m.funds.map((f) => f.name), ['Beta Fund'], 'nobody is asked for Alpha');
});

test('the working month is the same: its amounts were worked out with the status it had then', async () => {
  const id = await take('4', JULY);
  assert.deepEqual((await page(id)).posting.map((f) => [f.fund, f.amount]), [['Alpha Fund', '700.00']]);
});

test('going in or out of use after a month was taken in is no change of it, before posting or after', async () => {
  const before = (await page(june)).version;
  assert.deepEqual(await compare(june), ['same', 0, 0]);
  await p.months('use', '3', { PR308: 'Active', PR305: 'Active' });
  assert.deepEqual(await compare(june), ['same', 0, 0]);
  await look();
  assert.deepEqual([(await row('PR308')).active, (await row('PR305')).active], [true, true]);
  await p.months('use', '3', { PR308: 'Inactive', PR305: null });
  assert.deepEqual(await compare(june), ['same', 0, 0]);
  assert.equal((await page(june)).version, before);
  const [{ id: july }] = await db.query("SELECT id FROM payroll_months WHERE class_code = '4'"); // being checked
  await p.months('use', '4', { PR308: 'Active' });
  assert.deepEqual(await compare(july), ['same', 0, 0]);
  // PR305 is matched afterwards, in use or not, and its line goes as a supplement
  await match('PR305', 'contribution', w.funds.b);
  await act(ada, june, 'match');
  assert.deepEqual((await page(june)).posting.map((f) => [f.fund, f.amount]), [['Beta Fund', '40.00']]);
});

test('payroll’s Status may not be read: no code is hidden, and the months are taken in all the same', async () => {
  const tables = ['', '_2', '_3', '_4', '_5', '_6'].map((c) => `\`${p.database}${c}\`.py_elementtype`);
  for (const t of tables) await p.query(`ALTER TABLE ${t} RENAME COLUMN Status TO away`);
  try {
    await look();
    const { data } = await codes();
    assert.deepEqual([data.length, data.filter((c) => c.active !== null).map((c) => c.code)], [19, []]);
    assert.deepEqual(await compare(june), ['same', 0, 0]);
  } finally { for (const t of tables) await p.query(`ALTER TABLE ${t} RENAME COLUMN away TO Status`); }
  await look();
  assert.equal(await row('PR904'), null);
});

test('a class whose list could not be read keeps what was known of its codes', async () => {
  await p.query(`RENAME TABLE \`${p.database}_5\`.py_elementtype TO \`${p.database}_5\`.away`);
  try { await look(); } finally { await p.query(`RENAME TABLE \`${p.database}_5\`.away TO \`${p.database}_5\`.py_elementtype`); }
  assert.equal((await row('PR907')).active, true);
});

test('the books agree with themselves at the end', async () => {
  assert.deepEqual((await ledger.check({})).problems, []);
});
