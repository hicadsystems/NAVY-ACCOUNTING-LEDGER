'use strict';

/*
 * The running app for the tests of this folder: the real routes over HTTP on a free port, and people signed in to it
 * by a session row of their own (the sign-in itself is tested elsewhere).
 *
 *   const app = await require('./api').start(h);
 *   const ada = await app.person({ username: 'ada', fund, may: ['accounts.documents:view'] });
 *   await ada.get('/api/documents');   { status, body }     ada.post(url, body), ada.put, ada.del, ada.file(url, buffer)
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

async function start(h) {
  // eslint-disable-next-line global-require
  const app = require('../../src/app');
  // eslint-disable-next-line global-require
  const config = require('../../src/config');
  // eslint-disable-next-line global-require
  const { privilegeCatalogue } = require('../../src/modules');
  // eslint-disable-next-line global-require
  await require('../../src/modules/access/access.service').syncCatalogue(privilegeCatalogue());
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const { db } = h;

  async function signIn(userId, username, fundId, { confirmed = true } = {}) {
    const sid = crypto.randomBytes(16).toString('hex');
    await db.query('INSERT INTO user_sessions (id, user_id, fund_id, confirmed_at) VALUES (?, ?, ?, IF(?, NOW(), NULL))', [sid, userId, fundId, confirmed]);
    const token = jwt.sign({ sub: userId, sid, username }, config.jwt.secret, { expiresIn: '1h' });
    const call = async (method, url, body, headers = {}) => {
      const form = body instanceof FormData;
      const res = await fetch(`${base}${url}`, {
        method, redirect: 'manual',
        headers: { cookie: `navy_ledger_session=${token}`, 'x-requested-with': 'navy-ledger', ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body ? (form ? body : JSON.stringify(body)) : undefined,
      });
      const type = res.headers.get('content-type') || '';
      return { status: res.status, type, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
    };
    return {
      userId, username, sid, call,
      get: (url, headers) => call('GET', url, null, headers), post: (url, body = {}, headers) => call('POST', url, body, headers), put: (url, body) => call('PUT', url, body), del: (url, body) => call('DELETE', url, body),
      file: (url, buffer, name = 'opening.xlsx') => { const f = new FormData(); f.append('file', new Blob([buffer]), name); return call('POST', url, f); },
      lock: () => db.query('UPDATE user_sessions SET locked_at = NOW(), lock_reason = ? WHERE id = ?', ['manual', sid]),
      as: (fund) => signIn(userId, username, fund),
    };
  }

  /** A new account whose role has exactly these privileges ('screen:action'), signed in and working in `fund`. */
  async function person({ username, fund, may = [], confirmed = true, memberId = null, administrator = false }) {
    const role = (await db.query('INSERT INTO roles (name, full_access) VALUES (?, ?)', [`Role ${username}`, administrator ? 1 : 0])).insertId;
    if (administrator) await db.query('INSERT INTO role_privileges (role_id, privilege_id) SELECT ?, id FROM privileges', [role]);
    for (const p of may) {
      const [screen, action] = p.split(':');
      const res = await db.query('INSERT INTO role_privileges (role_id, privilege_id) SELECT ?, id FROM privileges WHERE screen = ? AND action = ?', [role, screen, action]);
      if (!res.affectedRows) throw new Error(`No privilege ${p}`);
    }
    const id = (await db.query(
      "INSERT INTO users (username, full_name, password_hash, role_id, member_id, must_change_password, totp_enabled_at) VALUES (?, ?, 'x', ?, ?, 0, NOW())",
      [username, `${username} person`, role, memberId]
    )).insertId;
    return signIn(id, username, fund, { confirmed });
  }

  const stop = () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); });
  return { base, person, stop };
}

const ACCOUNTS = ['documents:view,add,edit,delete,approve', 'chart:view,add,edit,delete', 'history:view', 'trial:view', 'opening:view,add,approve', 'monthend:view,add,approve', 'yearend:view,add,approve', 'funds:view,add,edit'];
const PERSONNEL = ['members.register:view', 'members.refresh:view,add,approve', 'members.beneficiaries:view,add,edit,approve', 'contributions.monthly:view', 'contributions.rates:view,add,approve', 'payroll.months:view,add,edit,approve', 'payroll.codes:view,edit,approve', 'investments.register:view,add,edit,approve'];
const LOANS = ['loans.register:view,add,approve', 'loans.payments:view,add,approve', 'loans.repayments:view,add,approve', 'loans.types:view,add,edit,approve', 'loans.reports:view'];
const SCHOOL = ['school.home:view', 'school.students:view,add,edit', 'school.parents:view,add,edit', 'school.setup:view,add,edit,approve', 'school.payments:view,add,approve', 'school.claims:view,add,approve', 'school.terms:view,add,approve', 'school.reports:view'];
/** Every accounting, personnel, investment, loan and school privilege: whoever has them all is stopped by the rules alone. */
const EVERY = [...ACCOUNTS.flatMap((s) => { const [screen, actions] = s.split(':'); return actions.split(',').map((a) => `accounts.${screen}:${a}`); }),
  ...[...PERSONNEL, ...LOANS, ...SCHOOL].flatMap((s) => { const [screen, actions] = s.split(':'); return actions.split(',').map((a) => `${screen}:${a}`); }), 'reports.statements:view', 'dashboard.home:view'];

module.exports = { start, EVERY };
