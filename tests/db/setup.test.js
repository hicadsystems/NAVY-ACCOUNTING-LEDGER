'use strict';

/* Funds and the chart of accounts through the real routes: codes the server gives, what is in use, what cannot change. */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('setup');
const { start, EVERY } = require('./api');

const { db } = h;
let w;
let app;
let ada;
let ledger;

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  ledger = require('../../src/modules/ledger/ledger.api');
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
});
test.after(async () => { await app.stop(); await h.drop(); });

const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body).slice(0, 300)); return res.body.data; };
const no = (res, status, field) => {
  assert.equal(res.status, status, JSON.stringify(res.body).slice(0, 300));
  if (field) assert.ok(res.body.error.fields && res.body.error.fields[field], `no message at ${field}: ${JSON.stringify(res.body)}`);
};
const lineId = async () => (await db.query("SELECT id FROM balance_sheet_lines WHERE code = 'T1'"))[0].id;
const post = (fundId, debit, credit, amount) => ledger.transaction(async (tx) => ledger.post(tx, w.people.approve, {
  fundId, date: '2026-12-10', kind: 'journal', number: await ledger.nextNumber(tx, { fundId, kind: 'journal', date: '2026-12-10' }), reference: 'S', narration: 'Set-up test', sourceKey: `setup:${fundId}:${debit}:${credit}:${amount}`, enteredBy: w.people.enter.userId,
  lines: [{ accountId: debit, debit: amount }, { accountId: credit, credit: amount }],
}));

test('a new account gets the next number under its main account, ten at once ten different ones', async () => {
  // the world has 5010-0001 and 5010-0002
  const made = await Promise.all(Array.from({ length: 10 }, (_, i) => ada.post('/api/chart/accounts', { mainId: w.mains.expense, name: `New ${i}` })));
  const codes = made.map((r) => ok(r, 201).code).sort();
  assert.deepEqual(codes, Array.from({ length: 10 }, (_, i) => `5010-${String(i + 3).padStart(4, '0')}`));
});

test('a new main account gets the next code of its class, ten above the highest', async () => {
  // the highest liability is 2120, the highest asset 1320
  const body = async (cls, name) => ({ class: cls, name, lineId: await lineId(), kind: 'GL Account' });
  assert.equal(ok(await ada.post('/api/chart/mains', await body('2', 'Creditors')), 201).code, '2130');
  assert.equal(ok(await ada.post('/api/chart/mains', await body('1', 'Debtors')), 201).code, '1330');
  no(await ada.post('/api/chart/mains', await body('9', 'Nothing')), 422, 'class');
  no(await ada.post('/api/chart/mains', { ...(await body('1', 'No kind')), kind: 'Made Up' }), 422, 'kind');
});

test('what is used is made inactive, not deleted; what a fund names stays active', async () => {
  await post(w.funds.a, w.acc.stationery, w.acc.bankA, '10.00');
  no(await ada.del(`/api/chart/accounts/${w.acc.stationery}`), 409);
  assert.equal(ok(await ada.put(`/api/chart/accounts/${w.acc.stationery}`, { name: 'Stationery', active: '0' })).active, false);
  ok(await ada.put(`/api/chart/accounts/${w.acc.stationery}`, { name: 'Stationery', active: '1' }));
  no(await ada.del(`/api/chart/accounts/${w.acc.trusteeA}`), 409);
  no(await ada.put(`/api/chart/accounts/${w.acc.trusteeA}`, { name: 'Trustee', active: '0' }), 409);
  no(await ada.del(`/api/chart/mains/${w.mains.expense}`), 409);
  no(await ada.put(`/api/chart/mains/${w.mains.contributionA}`, { name: 'Contributions', lineId: await lineId(), kind: 'GL Account', active: '0' }), 409);
  no(await ada.del(`/api/chart/lines/${await lineId()}`), 409);
  const spare = ok(await ada.post('/api/chart/accounts', { mainId: w.mains.expense, name: 'Never used' }), 201);
  ok(await ada.del(`/api/chart/accounts/${spare.id}`));
  no(await ada.get(`/api/chart/accounts/${spare.id}`), 404);
});

test('a main account that holds members’ accounts takes no ordinary account', async () => {
  no(await ada.post('/api/chart/accounts', { mainId: w.mains.contributionA, name: 'Not here' }), 422, 'mainId');
});

test('the balances beside the chart are those of the fund in view', async () => {
  await post(w.funds.b, w.acc.charges, w.acc.bankB, '4.50');
  const beth = await ada.as(w.funds.b);
  const of = async (p) => (await p.get('/api/chart/accounts?q=Bank Charges')).body.data[0].balance;
  assert.deepEqual([await of(ada), await of(beth)], ['0.00', '4.50']);
});

test('a fund: every account given, its members’ account its own, and its bank account with no other fund’s postings', async () => {
  const mk = async (mainId, name) => ok(await ada.post('/api/chart/accounts', { mainId, name }), 201).id;
  const loans = ok(await ada.post('/api/chart/mains', { class: '1', name: 'Loans C', lineId: await lineId(), kind: 'GL Account' }), 201);
  const body = { code: 'gam', name: 'Gamma Fund', start: '202612', loan: loans.id, bank: await mk(w.mains.bank, 'Gamma Bank'), trustee: await mk(w.mains.trustee, 'Gamma Trustee'), income: w.acc.income, interest: w.acc.income, surplus: w.acc.surplus };
  no(await ada.post('/api/funds', { ...body, surplus: '' }), 422, 'surplus');
  no(await ada.post('/api/funds', { ...body, loan: w.mains.loanB }), 422, 'loan');
  no(await ada.post('/api/funds', { ...body, bank: w.acc.bankA }), 422, 'bank');
  no(await ada.post('/api/funds', { ...body, trustee: body.bank }), 422, 'trustee');
  no(await ada.post('/api/funds', { ...body, code: 'ALP' }), 422, 'code');
  no(await ada.post('/api/funds', { ...body, start: '209901' }), 422, 'start');
  const fund = ok(await ada.post('/api/funds', body), 201);
  assert.deepEqual([fund.code, fund.period], ['GAM', '202612']);
  // it can be worked in at once, and starts with nothing
  const gail = await ada.as(fund.id);
  assert.equal(ok(await gail.get('/api/opening')).status, 'none');
  // its members have accounts now, so the main account they hang on is fixed
  await ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: fund.id, memberId: 5, type: 'loan' }));
  const other = ok(await ada.post('/api/chart/mains', { class: '1', name: 'Loans D', lineId: await lineId(), kind: 'GL Account' }), 201);
  no(await ada.put(`/api/funds/${fund.id}`, { ...body, loan: other.id }), 422, 'loan');
  no(await ada.put(`/api/funds/${fund.id}`, { ...body, loan: '' }), 422, 'loan');
  ok(await ada.put(`/api/funds/${fund.id}`, { ...body, name: 'Gamma Renamed' }));
});

test('a fund with no members’ account, as a school’s is: it opens, and no member can have an account in it', async () => {
  const mk = async (mainId, name) => ok(await ada.post('/api/chart/accounts', { mainId, name }), 201).id;
  const body = { code: 'sch', name: 'School Fund', start: '202612', bank: await mk(w.mains.bank, 'School Bank'), trustee: await mk(w.mains.trustee, 'School Trustee'), income: w.acc.income, interest: w.acc.income, surplus: w.acc.surplus };
  const fund = ok(await ada.post('/api/funds', body), 201);
  const accounts = Object.fromEntries(fund.accounts.map((a) => [a.key, a.id]));
  assert.deepEqual([accounts.contribution || null, accounts.loan || null, fund.whoText], [null, null, '']);
  ok(await ada.put(`/api/funds/${fund.id}`, { ...body, name: 'School Fund Renamed' }));
  await assert.rejects(ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: fund.id, memberId: 5, type: 'contribution' })));
  const head = await ada.as(fund.id);
  assert.equal(ok(await head.get('/api/opening')).status, 'none');
  for (const url of ['/api/dashboard', '/api/reports/trial-balance', '/api/reports/balance-sheet', '/api/contributions', '/api/members', '/api/payroll/months', '/api/periods/month-end', '/api/periods/year-end']) {
    const r = await head.get(url);
    assert.ok(r.status < 500, `${url}: ${r.status}`);
  }
});

test('a rate is kept exactly as given, once a month for each interest', async () => {
  const rate = { from: '202612', interest: 'Deposits', rate: '6.125' };
  const fund = ok(await ada.post(`/api/funds/${w.funds.a}/rates`, rate), 201);
  assert.equal(fund.rates.length, 1);
  assert.match(fund.rates[0].rate, /^6\.125/);
  no(await ada.post(`/api/funds/${w.funds.a}/rates`, rate), 409);
  no(await ada.post(`/api/funds/${w.funds.a}/rates`, { ...rate, from: '202611', rate: '6,5' }), 422, 'rate');
});

test('every change to a fund or the chart is in the audit trail', async () => {
  const rows = await db.query("SELECT DISTINCT CONCAT(table_name, ' ', action) AS t FROM audit_trail WHERE username = 'ada' ORDER BY 1");
  const said = rows.map((r) => r.t);
  ['accounts INSERT', 'accounts UPDATE', 'accounts DELETE', 'main_accounts INSERT', 'funds INSERT', 'funds UPDATE', 'fund_periods INSERT', 'fund_rates INSERT'].forEach((t) => assert.ok(said.includes(t), `${t} is missing: ${said.join(', ')}`));
});

test('ledger:check finds nothing after all of it', async () => {
  assert.deepEqual((await ledger.check()).problems, []);
});
