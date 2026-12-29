'use strict';

/*
 * The payroll app itself, started from its own folder with settings of its own and asked over HTTP as a browser asks it. No file of it
 * is changed and no settings file of it is read: everything comes from here, and its mail, SMS and storage settings are empty.
 *
 *   start(site)        the office or the online payroll, on its MySQL server; { url, stop }
 *   signIn(app, person, classCode)     an operator with the second step done; { get, post, put, form }
 *
 * The second step begins with a code sent by e-mail. Nothing is mailed here, so the ticket that code would have earned is
 * made with the app's own key and library, and the rest (the authenticator, the class) goes through the app.
 */
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const { CLASSES, payroll, dir } = require('./settings');
const { secrets } = require('./secrets');

const fromPayroll = createRequire(path.join(payroll, 'server.js'));
const { APP_USER } = require('./databases');
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function settingsOf(site, name) {
  const keys = secrets();
  const own = path.join(dir, name);
  for (const folder of ['uploads', 'documents']) fs.mkdirSync(path.join(own, folder), { recursive: true });
  const db = Object.fromEntries(['OFFICERS', 'WOFFICERS', 'RATINGS', 'RATINGS_A', 'RATINGS_B', 'JUNIOR_TRAINEE'].map((k, i) => [`MYSQL_DB_${k}`, CLASSES[i].database]));
  return {
    PATH: process.env.PATH, HOME: own, NODE_ENV: 'development', PORT: String(site.web), SERVER_MODE: 'localhost', DB_TYPE: 'mysql', PUPPETEER_SKIP_DOWNLOAD: '1', REDIS_ENABLED: 'false',
    MYSQL_HOST: site.host, MYSQL_PORT: String(site.port), MYSQL_USER: APP_USER, MYSQL_PASSWORD: keys.database, ...db,
    JWT_SECRET: keys.jwt, JWT_REFRESH_SECRET: keys.jwt, REFRESH_SECRET: keys.jwt, MFA_KEY: keys.mfa, AUDIT_KEY: keys.mfa, AUDIT_HEAD_FILE: path.join(own, 'audit-head'),
    SYNC_UPLOAD_DIR: path.join(own, 'uploads'), DOCUMENT_STORAGE_DIR: path.join(own, 'documents'), SYNC_PRIVATE_KEY: keys.website.privateKey,
  };
}

async function start(site, name) {
  const env = settingsOf(site, name);
  const log = fs.openSync(path.join(dir, `${name}.log`), 'a');
  const child = spawn(process.execPath, ['server.js'], { cwd: payroll, env, stdio: ['ignore', log, log] });
  const url = `http://127.0.0.1:${site.web}`;
  const stop = () => new Promise((resolve) => {
    if (child.exitCode !== null) { resolve(); return; }
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => child.kill('SIGKILL'), 4000).unref();
  });
  for (let i = 0; i < 120; i += 1) {
    if (child.exitCode !== null) throw new Error(`The payroll app stopped as it started: see ${path.join(dir, `${name}.log`)}`);
    try {
      const res = await fetch(`${url}/health`);
      if (res.status < 500) return { url, stop, name, site };
    } catch { /* not listening yet */ }
    await wait(500);
  }
  await stop();
  throw new Error('The payroll app did not answer within a minute.');
}

function client(url, token) {
  const ask = async (method, route, body, { form = false, quiet = false } = {}) => {
    const headers = { authorization: `Bearer ${token}` };
    let sent;
    if (Buffer.isBuffer(body)) { headers['content-type'] = 'application/octet-stream'; sent = body; } else if (form) sent = body;
    else if (body !== undefined) { headers['content-type'] = 'application/json'; sent = JSON.stringify(body); }
    const res = await fetch(`${url}${route}`, { method, headers, body: sent });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* a page or a file */ }
    if (!res.ok && !quiet) throw new Error(`${method} ${route}: ${res.status} ${String(text).slice(0, 400)}`);
    return quiet ? { status: res.status, data } : data;
  };
  return { get: (r, o) => ask('GET', r, undefined, o), post: (r, b, o) => ask('POST', r, b, o), put: (r, b, o) => ask('PUT', r, b, o), form: (r, b, o) => ask('POST', r, b, { ...o, form: true }) };
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function code(key) {
  const bits = [...key].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map((b) => Number.parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', secret).update(counter).digest();
  const o = h[19] & 15; // eslint-disable-line no-bitwise
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0'); // eslint-disable-line no-bitwise
}

async function signIn(app, person, classCode) {
  const keys = secrets();
  const file = path.join(dir, `${app.name}-sessions.json`);
  const held = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  if (held[person]) {
    const kept = client(app.url, held[person]);
    if ((await kept.get('/payded-validation/stage', { quiet: true })).status === 200) return kept;
  }
  const before = await client(app.url, '').post('/auth/users/pre-login', { user_id: person, password: secrets().people });
  const anon = client(app.url, before.token);
  const ticket = fromPayroll('jsonwebtoken').sign({ user_id: person }, crypto.createHmac('sha256', keys.mfa).update('enrol ticket').digest(), { expiresIn: '15m' });
  const totp = await anon.post('/auth/mfa/totp/start', { ticket });
  const second = await anon.post('/auth/mfa/totp/confirm', { ticket, code: code(totp.key) });
  const inside = await client(app.url, second.token).post('/api/users/login', { user_id: person, payroll_class: CLASSES.find((c) => c.code === classCode).name });
  fs.writeFileSync(file, JSON.stringify({ ...held, [person]: inside.token }), { mode: 0o600 });
  return client(app.url, inside.token);
}

const passwordHash = () => fromPayroll('./utils/legacyPassword').hashPassword(secrets().people);
const forgetSessions = (name) => fs.rmSync(path.join(dir, `${name}-sessions.json`), { force: true });

module.exports = { start, signIn, passwordHash, forgetSessions };
