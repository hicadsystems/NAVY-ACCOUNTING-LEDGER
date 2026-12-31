'use strict';

/*
 * Every accounting, personnel, contribution, payroll, investment and school route: refused without its privilege, in a locked session, signed out, and for a fund that is not
 * the session's. The list of routes is read from the app itself, so a new route cannot be left out of this test.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('guards');
const { start, EVERY } = require('./api');

const { db } = h;
const FOLDERS = ['documents', 'chart', 'books', 'reports', 'opening', 'periods', 'funds', 'dashboard', 'members', 'contributions', 'payroll', 'investments', 'school'];
const CONFIRMED = ['POST /api/documents/:id/approve', 'POST /api/documents/:id/reverse', 'POST /api/opening/approve', 'POST /api/periods/month-end/approve', 'POST /api/periods/year-end/approve',
  'POST /api/members/refresh/runs/:run/go-on', 'POST /api/members/settle/:question/approve', 'POST /api/members/:id/beneficiaries/approve', 'POST /api/contributions/rates/:id/approve', 'POST /api/payroll/months/:id/approve', 'POST /api/payroll/months/:id/supplement/approve', 'POST /api/payroll/months/:id/reversal/approve', 'POST /api/payroll/codes/:id/approve',
  'POST /api/investments/accounts/:id/approve', 'POST /api/investments/:id/approve', 'POST /api/investments/:id/reversal/approve', 'POST /api/school/amounts/:id/approve'];
// these belong to no fund: a person sees the same members whatever fund they work in
const OF_NO_FUND = ['/api/funds', '/api/dashboard', '/api/members', '/api/payroll', '/api/school'];
let w;
let app;
let routes;

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  const { loadManifests } = require('../../src/modules');
  routes = loadManifests().filter((m) => FOLDERS.includes(m.key)).flatMap((m) => {
    const router = require(`../../src/modules/${m.key}/${m.key}.routes`);
    return router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((method) => ({
      method: method.toUpperCase(), path: `${m.basePath}${l.route.path === '/' ? '' : l.route.path}`, // each check of the route: a route with two needs both
      checks: l.route.stack.filter((s) => s.handle.privileges).map((s) => s.handle.privileges),
    })));
  });
});
test.after(async () => { await app.stop(); await h.drop(); });

const url = (r, id = 1) => r.path.replace(/:(id|run|question)/g, String(id)).replace(':tab', 'accounts').replace(':year', '2026');
const refused = (r, res, status, code) => assert.deepEqual([res.status, res.body.error && res.body.error.code], [status, code], `${r.method} ${r.path}: ${JSON.stringify(res.body).slice(0, 200)}`);

test('without its privilege every route answers 403, whatever else the person may do', async () => {
  assert.ok(routes.length >= 153, `${routes.length} routes`);
  let n = 0;
  for (const r of routes) {
    for (const check of r.checks) {
      n += 1;
      const needed = check.map(([screen, action]) => `${screen}:${action}`);
      const who = await app.person({ username: `without${n}`, fund: w.funds.a, may: EVERY.filter((p) => !needed.includes(p)) });
      refused(r, await who.call(r.method, url(r), r.method === 'GET' ? null : {}), 403, 'FORBIDDEN');
    }
  }
});

test('a locked session is refused by every route, and so is no session', async () => {
  const who = await app.person({ username: 'locked', fund: w.funds.a, may: EVERY });
  await who.lock();
  for (const r of routes) {
    refused(r, await who.call(r.method, url(r), r.method === 'GET' ? null : {}), 423, 'SESSION_LOCKED');
    const res = await fetch(`${app.base}${url(r)}`, { method: r.method, headers: { 'x-requested-with': 'navy-ledger' } });
    assert.equal(res.status, 401, `${r.method} ${r.path}`);
  }
});

test('approving, reversing, loading and closing ask who it is first', async () => {
  const who = await app.person({ username: 'unconfirmed', fund: w.funds.a, may: EVERY, confirmed: false });
  for (const name of CONFIRMED) {
    const r = routes.find((x) => `${x.method} ${x.path}` === name);
    assert.ok(r, name);
    refused(r, await who.call(r.method, url(r), {}), 403, 'REAUTH_REQUIRED');
  }
});

test('a page drawn for one fund is refused once the session is in another', async () => {
  const who = await app.person({ username: 'twotabs', fund: w.funds.b, may: EVERY });
  for (const r of routes.filter((x) => !OF_NO_FUND.some((p) => x.path.startsWith(p)))) {
    refused(r, await who.call(r.method, url(r), r.method === 'GET' ? null : {}, { 'x-fund': String(w.funds.a) }), 409, 'FUND_CHANGED');
  }
});

test('a document of another fund is not found by any route, and a fund id in a request changes nothing', async () => {
  const ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  const made = await ada.post('/api/documents', {
    kind: 'journal', date: '2026-12-05', reference: 'R', narration: 'Alpha only', send: true, fundId: w.funds.b, fund_id: w.funds.b,
    lines: [{ accountId: w.acc.charges, debit: '5.00' }, { accountId: w.acc.bankA, credit: '5.00' }],
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const { id, version } = made.body.data;
  assert.equal((await db.query('SELECT fund_id FROM documents WHERE id = ?', [id]))[0].fund_id, w.funds.a);
  const ben = await app.person({ username: 'ben', fund: w.funds.b, may: EVERY });
  const whole = { version, reason: 'x', date: '2026-12-05', reference: 'R', narration: 'N', kind: 'journal', lines: [{ accountId: w.acc.charges, debit: '5.00' }, { accountId: w.acc.bankB, credit: '5.00' }] };
  for (const r of routes.filter((x) => x.path.startsWith('/api/documents/:id'))) refused(r, await ben.call(r.method, url(r, id), r.method === 'GET' ? null : whole), 404, 'NOT_FOUND');
  assert.equal((await ben.get(`/api/documents?month=all&fundId=${w.funds.a}`)).body.meta.total, 0);
  const history = await ben.get(`/api/books/history?account=${w.acc.bankA}&fundId=${w.funds.a}`);
  assert.equal(history.status, 404, 'Alpha’s bank account was opened in Beta');
  assert.equal((await ada.get('/api/documents?month=all')).body.meta.total, 1);
});

test('the fund is changed on the session only, to an active fund, and is audited', async () => {
  const who = await app.person({ username: 'mover', fund: w.funds.a, may: EVERY });
  assert.equal((await who.call('PUT', '/api/auth/fund', { fundId: 999 })).status, 422);
  const moved = await who.call('PUT', '/api/auth/fund', { fundId: w.funds.b });
  assert.equal(moved.body.data.fund.name, 'Beta Fund');
  const me = (await who.get('/api/auth/me')).body.data;
  assert.deepEqual([me.fund.name, me.funds.length], ['Beta Fund', 2]);
  const [row] = await db.query("SELECT changes FROM audit_trail WHERE table_name = 'user_sessions' AND username = 'mover'");
  assert.ok(JSON.stringify(row.changes).includes('Beta Fund'));
  assert.deepEqual((await (await fetch(`${app.base}/api/auth/funds`)).json()).data.map((f) => Object.keys(f).join()), ['id,name', 'id,name']);
});
