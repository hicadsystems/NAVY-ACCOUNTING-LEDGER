'use strict';

/*
 * No route can change a member. The routes are read from the app itself, every one of every module, and each that is
 * not a GET is called as an administrator with everything a member has in the body. Afterwards the register is
 * exactly what it was. Only two things write it: a refresh, from payroll, and the approved settling of a number.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

// a key of this run's own, so that the two-step routes do their work too
process.env.ENCRYPTION_KEY_FILE = '';
process.env.ENCRYPTION_KEY_1 = require('node:crypto').randomBytes(32).toString('hex');
process.env.ENCRYPTION_KEY_CURRENT = '1';
const h = require('./harness').open('memguard');
const { start } = require('./api');

const { db } = h;
let w;
let app;
const REGISTER = ['members', 'member_numbers', 'member_ranks', 'member_family'];
const picture = async () => JSON.stringify(await Promise.all(REGISTER.map((t) => db.query(`SELECT * FROM ${t} ORDER BY id`))));

/** Every route of every module: { method, path }, whatever router or sub-router it is on. */
function everyRoute() {
  const { loadManifests } = require('../../src/modules');
  const path = require('node:path');
  return loadManifests().filter((m) => m.routes).flatMap((m) => {
    const router = require(path.resolve(m.dir, m.routes));
    return router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((method) => ({ key: m.key, method: method.toUpperCase(), path: `${m.basePath}${l.route.path === '/' ? '' : l.route.path}` })));
  });
}

test.before(async () => {
  await h.create();
  w = await h.world();
  await db.query("INSERT INTO member_numbers (member_id, service_number, number_key, until_date) VALUES (1, 'OLD/1', 'OLD1', '2020-01-01')");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_text) VALUES (1, '1901-01-01', 'LT')");
  await db.query("INSERT INTO member_family (member_id, kind, payroll_key, first_name) VALUES (1, 'kin', 'a', 'A')");
  app = await start(h);
});
test.after(async () => { await app.stop(); await h.drop(); });

test('what the member routes may do is this list and nothing more', () => {
  assert.deepEqual(everyRoute().filter((r) => r.key === 'members' && r.method !== 'GET').map((r) => `${r.method} ${r.path}`).sort(), [
    'POST /api/members/:id/beneficiaries/approve', 'POST /api/members/:id/beneficiaries/reject', 'POST /api/members/refresh', 'POST /api/members/refresh/runs/:run/go-on',
    'POST /api/members/settle/:question', 'POST /api/members/settle/:question/approve', 'POST /api/members/settle/:question/refuse', 'PUT /api/members/:id/beneficiaries',
  ]);
});

test('every route that is not a GET, called by an administrator with a whole member in the body, leaves the register as it was', async () => {
  const before = await picture();
  const routes = everyRoute().filter((r) => r.method !== 'GET');
  assert.ok(routes.length > 60, `${routes.length} routes`);
  const body = {
    id: 1, memberId: 1, member_id: 1, service_number: 'XX/1', serviceNumber: 'XX/1', number: 'XX/1', full_name: 'Changed', fullName: 'Changed', name: 'Changed', surname: 'Changed', otherNames: 'Changed', other_names: 'Changed',
    rank: 'ADM', rankId: 1, rank_id: 1, status: 'left', dateLeft: '2020-01-01', date_left: '2020-01-01', bankAccount: '1', accountNumber: '0000000001', phone: '08000000000', email: 'changed@example.test', delete: true,
    rows: [{ name: 'Changed', relationshipId: 1, share: '10' }], members: [{ id: 1, surname: 'Changed' }], answer: 'same', otherId: 2, reason: 'x', version: 1, active: '0', isActive: false, username: 'changed1', roleId: 1,
  };
  let n = 0;
  for (const r of routes) {
    n += 1;
    // a person of their own for each: some routes sign out, lock or change the account that asks
    const admin = await app.person({ username: `admin${n}`, fund: w.funds.a, administrator: true });
    const res = await admin.call(r.method, r.path.replace(/:\w+/g, '1'), body);
    assert.ok(res.status < 500, `${r.method} ${r.path} answered ${res.status}: ${JSON.stringify(res.body)}`);
    assert.equal(await picture(), before, `${r.method} ${r.path} changed the register`);
  }
});

test('there is no way in by the ways one would try', async () => {
  const before = await picture();
  const admin = await app.person({ username: 'tries', fund: w.funds.a, administrator: true });
  for (const [method, url] of [['POST', '/api/members'], ['PUT', '/api/members/1'], ['PATCH', '/api/members/1'], ['DELETE', '/api/members/1'], ['POST', '/api/members/upload'], ['PUT', '/api/members/1/family'], ['DELETE', '/api/members/1/accounts'], ['PUT', '/api/tables/members/1'], ['DELETE', '/api/tables/members/1']]) {
    assert.equal((await admin.call(method, url, { surname: 'X' })).status, 404, `${method} ${url}`);
  }
  assert.equal(await picture(), before);
});
