'use strict';

/*
 * Walk-through of the security and e-mail package: start-up refusals, the first sign-in, two-step sign-in, recovery
 * codes, lockout and Unlock, Forgot Password, Reset 2FA, the idle lock, the request header, the headers, the
 * address a request is believed to come from, the throttles, the daily jobs, the first administrator of a production
 * database, and the encrypted backup restored into an empty database.
 *
 *   npm run migrate:fresh && npm run seed
 *   node tests/e2e/security-walkthrough.js
 *
 * It starts its own servers (on SEC_PORT, default 3010, and the two ports after it) against the database of .env,
 * makes its own accounts and keys, and removes them again. The database user must be able to create a database: it
 * makes <DB_NAME>_secprod and <DB_NAME>_secrestore and drops them at the end. It needs mysqldump and mysql (or
 * MYSQLDUMP_PATH and MYSQL_PATH). SHOTS=<dir> saves screenshots there. Exits non-zero when a check fails.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const twoStep = require('../../scripts/dev/two-step');
const config = require('../../src/config');
const db = require('../../src/db');
const jobs = require('../../src/shared/jobs');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT = Number(process.env.SEC_PORT || 3010);
const IDLE_PORT = PORT + 1;
const SPARE_PORT = PORT + 2;
const BASE = `http://127.0.0.1:${PORT}`;
const IDLE_BASE = `http://127.0.0.1:${IDLE_PORT}`;
const SHOTS = process.env.SHOTS || '';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const TAG = String(Date.now()).slice(-6);
const STARTED = Date.now();
const LIMIT_SECONDS = 300;

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-security-'));
const MAIL_DIR = path.join(TMP, 'mail');
const random = (bytes) => crypto.randomBytes(bytes).toString('hex');
// passwords of this run only
const pw = () => `Aa1-${random(8)}`;
const ADMIN = { username: `sec.admin.${TAG}`, password: pw() };
const MANAGER = { username: `sec.manager.${TAG}`, password: pw() };

let failures = 0;
let passes = 0;
function check(ok, label, detail = '') {
  if (ok) {
    passes += 1;
    console.log(`  ok    ${label}${process.env.TRACE ? ` (${((Date.now() - STARTED) / 1000).toFixed(1)} s)` : ''}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? `: ${detail}` : ''}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- servers and scripts -----------------------------------------------------------------------------------------

const servers = [];
const childEnv = (extra) => ({ ...process.env, MAIL_DIR, SMTP_HOST: '', NODE_ENV: 'development', ...extra });

/** Starts the app and waits until it listens. */
function serve(port, extra = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['src/server.js'], { cwd: ROOT, env: childEnv({ PORT: String(port), ...extra }) });
    let out = '';
    const server = {
      child,
      output: () => out,
      stop: () => new Promise((done) => {
        if (child.exitCode !== null || child.signalCode !== null) { done(); return; }
        child.once('exit', done);
        child.kill('SIGKILL');
      }),
    };
    servers.push(server);
    const timer = setTimeout(() => reject(new Error(`the server on ${port} did not start: ${out}`)), 30000);
    const read = (c) => {
      out += c.toString();
      if (/Server listening/.test(out)) { clearTimeout(timer); resolve(server); }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`the server on ${port} stopped (${code}): ${out}`)); });
  });
}

/** Runs a node script to its end: { code, out }. */
function script(args, extra = {}) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env: childEnv(extra), encoding: 'utf8', timeout: 90000 });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

// ---- plain HTTP, with its own cookies ----------------------------------------------------------------------------

/** A client of one server: keeps cookies, sends the app's request header unless told not to. */
function client(port, { host = '127.0.0.1', forwardedFor = null } = {}) {
  const jar = new Map();
  const call = (method, url, body, { headers = {}, appHeader = true, cookies = true } = {}) => new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({
      host,
      port,
      method,
      path: url,
      headers: {
        ...(appHeader ? { 'X-Requested-With': 'navy-ledger' } : {}),
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(cookies && jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
        ...headers,
      },
    }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        const setCookies = res.headers['set-cookie'] || [];
        for (const line of setCookies) {
          const [pair] = line.split(';');
          const at = pair.indexOf('=');
          const value = pair.slice(at + 1);
          if (value) jar.set(pair.slice(0, at), value);
          else jar.delete(pair.slice(0, at));
        }
        let json = null;
        try { json = JSON.parse(text); } catch (_) { /* not JSON */ }
        resolve({ status: res.statusCode, headers: res.headers, setCookies, body: json, text, code: json && json.error ? json.error.code : null });
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error(`${method} ${url} timed out`)));
    if (data) req.write(data);
    req.end();
  });
  return { call, jar, get: (u, o) => call('GET', u, undefined, o), post: (u, b, o) => call('POST', u, b, o) };
}

/** The password step, then the code of the secret given (or this run's own, after enrol). */
async function signInClient(c, who, key) {
  const first = await c.post('/api/auth/login', { username: who.username, password: who.password });
  if (first.status !== 200 || first.body.data.step !== '2fa') return first;
  await twoStep.forgetStep(who.username);
  return c.post('/api/auth/login/verify', { code: twoStep.codeFor(key) });
}

// ---- the database ------------------------------------------------------------------------------------------------

const rows = (sql, params = []) => db.query(sql, params);

async function setupAccounts() {
  await cleanupAccounts();
  const role = async (name, full) => (await rows('INSERT INTO roles (name, description, full_access) VALUES (?, ?, ?)', [name, 'security walk-through', full])).insertId;
  const grant = async (roleId, screen, actions) => {
    for (const action of actions) await rows('INSERT IGNORE INTO role_privileges (role_id, privilege_id) SELECT ?, id FROM privileges WHERE screen = ? AND action = ?', [roleId, screen, action]);
  };
  const user = (who, roleId) => rows('INSERT INTO users (username, password_hash, full_name, email, role_id, is_active) VALUES (?, ?, ?, ?, ?, 1)',
    [who.username, bcrypt.hashSync(who.password, 8), `SEC ${who.username}`, `${who.username}@example.test`, roleId]);
  const [adminRole] = await rows('SELECT id FROM roles WHERE full_access = 1 ORDER BY id LIMIT 1');
  await user(ADMIN, adminRole.id);
  const manager = await role('SEC Manager', 0);
  await grant(manager, 'dashboard.home', ['view']);
  await grant(manager, 'admin.users', ['view', 'add', 'edit']);
  await grant(manager, 'admin.password', ['view', 'edit']);
  await user(MANAGER, manager);
  const plain = await role('SEC Plain', 0);
  await grant(plain, 'dashboard.home', ['view']);
  await twoStep.enrol(ADMIN.username, MANAGER.username);
  return { plainRole: plain };
}

async function cleanupAccounts() {
  await rows("DELETE FROM users WHERE username LIKE 'sec.%'");
  await rows("DELETE FROM roles WHERE name LIKE 'SEC %'");
  await rows("DELETE FROM job_runs WHERE job_name LIKE 'sec.%'");
}

/** A new account as an administrator makes it: { username, password: the one-time one, id }. */
async function newAccount(admin, roleId, username) {
  const res = await admin.post('/api/users', { username, fullName: `SEC ${username}`, email: `${username}@example.test`, roleId });
  if (res.status !== 201) throw new Error(`no account ${username}: ${res.text}`);
  return { username, password: res.body.data.oneTimePassword, id: res.body.data.user.id };
}

/** Takes a new account through its first sign-in by API: its own password, its authenticator, its codes. */
async function setUpByApi(who) {
  const c = client(PORT);
  await c.post('/api/auth/login', { username: who.username, password: who.password });
  const own = pw();
  await c.post('/api/auth/change-password', { currentPassword: who.password, newPassword: own, confirmPassword: own });
  const key = (await c.post('/api/auth/enrol/start')).body.data.key.replace(/\s+/g, '');
  const enrolCode = twoStep.codeFor(key);
  const done = await c.post('/api/auth/enrol', { code: enrolCode });
  return { ...who, password: own, key, enrolCode, recoveryCodes: done.body.data.recoveryCodes, client: c };
}

// ---- start-up ----------------------------------------------------------------------------------------------------

function startUp() {
  console.log('\nStart-up');
  const strong = random(48);
  const refuses = (label, extra, words) => {
    const r = script(['src/server.js'], { PORT: String(SPARE_PORT), ...extra });
    check(r.code !== null && r.code !== 0 && words.test(r.out) && !/Server listening/.test(r.out), `refused: ${label}`, `${r.code} ${r.out.slice(0, 300)}`);
  };
  refuses('NODE_ENV not set, no session key', { NODE_ENV: '', JWT_SECRET: '' }, /NODE_ENV is not set/);
  refuses('NODE_ENV not set, the example session key', { NODE_ENV: '', JWT_SECRET: 'replace-with-a-long-random-string-of-64-characters' }, /NODE_ENV is not set/);
  refuses('production, no session key', { NODE_ENV: 'production', JWT_SECRET: '' }, /strong JWT_SECRET/);
  refuses('production, the example session key', { NODE_ENV: 'production', JWT_SECRET: 'replace-with-a-long-random-string-of-64-characters' }, /strong JWT_SECRET/);
  refuses('production, a short session key', { NODE_ENV: 'production', JWT_SECRET: random(8) }, /strong JWT_SECRET/);
  refuses('another environment name, a short session key', { NODE_ENV: 'staging', JWT_SECRET: random(8) }, /strong JWT_SECRET/);
  const noKey = { NODE_ENV: 'production', JWT_SECRET: strong, ENCRYPTION_KEY_CURRENT: '', ENCRYPTION_KEY_1: '' };
  refuses('production, no encryption key', { ...noKey, ENCRYPTION_KEY_FILE: '' }, /FATAL: No encryption key/);
  refuses('production, the encryption key file missing', { ...noKey, ENCRYPTION_KEY_FILE: path.join(TMP, 'none.json') }, /FATAL: The encryption key file/);
}

// ---- requests ----------------------------------------------------------------------------------------------------

async function requests(admin) {
  console.log('\nHeaders, the request header and cookies');
  const page = await client(PORT).get('/index.html');
  const csp = page.headers['content-security-policy'] || '';
  check(page.headers['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(csp), 'never framed', `${page.headers['x-frame-options']} ${csp}`);
  check(/worker-src 'self'(;|$)/.test(csp) && !/worker-src[^;]*blob:/.test(csp), 'no blob: workers', csp);
  check(/camera=\(\)/.test(page.headers['permissions-policy'] || ''), 'Permissions-Policy is sent', page.headers['permissions-policy']);

  const c = client(PORT);
  const bare = await c.post('/api/auth/login', { username: ADMIN.username, password: ADMIN.password }, { appHeader: false });
  check(bare.status === 403 && bare.code === 'REQUEST_NOT_ALLOWED' && !bare.setCookies.length, 'a request without the header is refused', bare.text);
  const signedIn = await admin.post('/api/auth/ping', undefined, { appHeader: false });
  check(signedIn.status === 403 && signedIn.code === 'REQUEST_NOT_ALLOWED', 'also with a signed-in cookie', signedIn.text);

  await twoStep.forgetStep(ADMIN.username);
  const first = await c.post('/api/auth/login', { username: ADMIN.username, password: ADMIN.password });
  const ticket = first.setCookies.find((l) => l.startsWith('navy_ledger_signin=') && !l.startsWith('navy_ledger_signin=;')) || '';
  check(/HttpOnly/i.test(ticket) && /SameSite=Strict/i.test(ticket), 'the ticket between the two steps is HttpOnly and SameSite=Strict', ticket);
  check(!c.jar.has('navy_ledger_session') && (await c.get('/api/auth/me')).status === 401, 'the password alone opens nothing');
  await twoStep.forgetStep(ADMIN.username);
  const second = await c.post('/api/auth/login/verify', { code: twoStep.codeFor() });
  const cookie = second.setCookies.find((l) => l.startsWith('navy_ledger_session=') && !l.startsWith('navy_ledger_session=;')) || '';
  check(/HttpOnly/i.test(cookie) && /SameSite=Strict/i.test(cookie), 'the session cookie is HttpOnly and SameSite=Strict', cookie);
  const token = c.jar.get('navy_ledger_session');
  check(!!token && !second.text.includes(token) && !first.text.includes(token), 'no answer carries the session token');
  const bearer = await client(PORT).get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
  check(bearer.status === 401, 'a bearer token is not accepted', `${bearer.status}`);

  console.log('\nWhere a request comes from');
  const ipOf = async (name) => (await rows("SELECT ip_address AS ip FROM audit_trail WHERE action = 'SIGN IN FAILED' AND user_agent = ? ORDER BY id DESC LIMIT 1", [name]))[0];
  const attempt = (cl, agent) => cl.post('/api/auth/login', { username: `sec.nobody.${TAG}`, password: 'x' }, { headers: { 'User-Agent': agent } });
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && !i.internal && i.family === 'IPv4');
  if (!lan) {
    check(false, 'this machine has an address besides the loopback, to try a spoofed X-Forwarded-For from');
  } else {
    await attempt(client(PORT, { host: lan.address, forwardedFor: '203.0.113.77' }), `spoof-${TAG}`);
    const row = await ipOf(`spoof-${TAG}`);
    check(!!row && row.ip.includes(lan.address) && !row.ip.includes('203.0.113.77'), 'a spoofed X-Forwarded-For from another machine is not believed', JSON.stringify(row));
  }
  await attempt(client(PORT, { forwardedFor: '198.51.100.6, 203.0.113.9' }), `proxy-${TAG}`);
  const viaProxy = await ipOf(`proxy-${TAG}`);
  check(!!viaProxy && viaProxy.ip === '203.0.113.9', 'from the loopback proxy, only the address it added itself is believed', JSON.stringify(viaProxy));
}

// ---- codes used twice, confirmation ------------------------------------------------------------------------------

async function codes(admin, plainRole) {
  console.log('\nA code is accepted once');
  const who = await setUpByApi(await newAccount(admin, plainRole, `sec.codes.${TAG}`));
  check(who.recoveryCodes.length === 10 && new Set(who.recoveryCodes).size === 10, 'ten recovery codes are given once');
  const kept = await rows('SELECT code_hash FROM user_recovery_codes WHERE user_id = ?', [who.id]);
  check(kept.length === 10 && kept.every((r) => /^\$2[aby]\$/.test(r.code_hash)) && !JSON.stringify(kept).includes(who.recoveryCodes[0]), 'they are kept as hashes only', `${kept.length}`);
  const [stored] = await rows('SELECT totp_ciphertext AS c, totp_iv AS iv FROM users WHERE id = ?', [who.id]);
  check(!!stored.c && !String(stored.c).includes(who.key), 'the authenticator secret is kept encrypted');

  const attempt = async (body) => {
    const c = client(PORT);
    await c.post('/api/auth/login', { username: who.username, password: who.password });
    return c.post('/api/auth/login/verify', body);
  };
  const reused = await attempt({ code: who.enrolCode });
  check(reused.status === 422 && reused.code === 'INVALID_CODE', 'the code that set it up does not also sign in', reused.text);
  await twoStep.forgetStep(who.username);
  const code = twoStep.codeFor(who.key);
  const once = await attempt({ code });
  check(once.status === 200, 'a code signs in', once.text);
  const twice = await attempt({ code });
  check(twice.status === 422 && twice.code === 'INVALID_CODE', 'the same code a second time is refused', twice.text);
  const recovery = who.recoveryCodes[0];
  const used = await attempt({ recoveryCode: recovery });
  check(used.status === 200 && used.body.data.recoveryCodesLeft === 9, 'a recovery code signs in, and nine are left', used.text);
  const again = await attempt({ recoveryCode: recovery });
  check(again.status === 422 && again.code === 'INVALID_CODE', 'the same recovery code a second time is refused', again.text);
  const left = (await rows('SELECT COUNT(*) AS n FROM user_recovery_codes WHERE user_id = ? AND used_at IS NULL', [who.id]))[0].n;
  check(Number(left) === 9, 'one code is spent', `${left}`);
}

// ---- the daily jobs ----------------------------------------------------------------------------------------------

async function daily() {
  console.log('\nThe daily jobs');
  for (const n of ['first', 'second']) {
    const r = script(['scripts/cron/daily.js']);
    check(r.code === 0 && /Daily jobs for \d{4}-\d{2}-\d{2}/.test(r.out), `npm run cron:daily, ${n} run of the day`, `${r.code} ${r.out}`);
  }
  const day = '2000-01-01';
  const marker = async (name) => Number((await rows('SELECT COUNT(*) AS n FROM job_runs WHERE job_name = ?', [name]))[0].n);
  let ran = 0;
  let failing = 0;
  let seenAfterCommit = null;
  jobs.register('sec.once', async ({ tx, today }) => {
    ran += 1;
    await tx.query("INSERT INTO job_runs (job_name, run_date, status, started_at) VALUES ('sec.marker', ?, 'done', NOW())", [today]);
    return { note: 'ran', afterCommit: async () => { seenAfterCommit = await marker('sec.marker'); } };
  });
  jobs.register('sec.fails', async ({ tx, today }) => {
    failing += 1;
    await tx.query("INSERT INTO job_runs (job_name, run_date, status, started_at) VALUES ('sec.undone', ?, 'done', NOW())", [today]);
    throw new Error('made to fail');
  });
  const first = await jobs.runDue({ today: day });
  const second = await jobs.runDue({ today: day });
  const of = (results, name) => results.find((r) => r.name === name).status;
  check(ran === 1 && of(first, 'sec.once') === 'done' && of(second, 'sec.once') === 'skipped', 'a job runs once a day however often the daily run is made', `${ran}`);
  check(seenAfterCommit === 1, 'what follows a job runs after its work is committed', `${seenAfterCommit}`);
  check(failing === 2 && of(first, 'sec.fails') === 'failed' && of(second, 'sec.fails') === 'failed', 'a failed job is tried again at the next run', `${failing}`);
  check(await marker('sec.undone') === 0, 'a failed job leaves nothing behind');
}

// ---- a production database: the first administrator, and the backup ----------------------------------------------

async function productionAndBackup() {
  console.log('\nA production database: no demo account, admin:create, admin:unlock');
  const prod = `${config.db.database}_secprod`;
  const empty = `${config.db.database}_secrestore`;
  const server = await mysql.createConnection({ host: config.db.host, port: config.db.port, user: config.db.user, password: config.db.password });
  const q = async (sql, params) => (await server.query(sql, params))[0];
  try {
    for (const name of [prod, empty]) {
      await q('DROP DATABASE IF EXISTS ??', [name]);
      await q('CREATE DATABASE ?? CHARACTER SET utf8mb4', [name]);
    }
    const uploads = path.join(TMP, 'uploads');
    const restored = path.join(TMP, 'restored');
    const backups = path.join(TMP, 'backups');
    const backupKey = random(32);
    const env = {
      NODE_ENV: 'production', JWT_SECRET: random(48), DB_NAME: prod,
      UPLOAD_DIR: uploads, BACKUP_DIR: backups, BACKUP_KEY: backupKey,
    };
    const up = script(['migrate.js', 'up'], env);
    const seed = script(['migrate.js', 'seed'], env);
    check(up.code === 0 && seed.code === 0, 'the migrations and seeds run', `${up.out} ${seed.out}`);
    check(Number((await q(`SELECT COUNT(*) AS n FROM \`${prod}\`.users`))[0].n) === 0, 'no demo account is seeded in production');

    const username = `sec.prod.${TAG}`;
    const created = script(['scripts/admin-create.js', '--username', username, '--name', 'SEC Production', '--email', `${username}@example.test`], env);
    const oneTime = (/^ {4}(\S{12})$/m.exec(created.out) || [])[1];
    check(created.code === 0 && !!oneTime, 'admin:create makes the first administrator and shows a one-time password', `${created.code}`);
    const [made] = await q(`SELECT u.must_change_password AS must, r.full_access AS full FROM \`${prod}\`.users u JOIN \`${prod}\`.roles r ON r.id = u.role_id WHERE u.username = ?`, [username]);
    check(!!made && made.must === 1 && made.full === 1, 'an administrator, who must choose a password', JSON.stringify(made));

    const app = await serve(SPARE_PORT, env);
    const c = client(SPARE_PORT);
    check(app.output().includes('env=production'), 'production starts with a strong session key and the encryption key');
    const login = (password) => c.post('/api/auth/login', { username, password });
    const first = await login(oneTime);
    check(first.status === 200 && first.body.data.step === 'password' && /Secure/i.test(first.setCookies.join()), 'the one-time password signs in to choose a password; the cookie is Secure', first.text);
    let last;
    for (let i = 0; i < 5; i += 1) last = await login('wrong-password-1');
    check(last.status === 423 && last.code === 'ACCOUNT_LOCKED' && (await login(oneTime)).status === 423, 'five wrong passwords lock the account, the right one included', last.text);
    const unlocked = script(['scripts/admin-unlock.js', '--username', username], env);
    check(unlocked.code === 0, 'admin:unlock frees it', unlocked.out);
    check((await login(oneTime)).status === 200, 'and it signs in again');
    await app.stop();

    console.log('\nThe nightly backup and its restore');
    fs.mkdirSync(path.join(uploads, 'letters'), { recursive: true });
    const upload = crypto.randomBytes(200000);
    fs.writeFileSync(path.join(uploads, 'letters', 'scan.bin'), upload);
    const made1 = script(['scripts/cron/backup.js'], env);
    const file = fs.existsSync(backups) ? fs.readdirSync(backups).find((f) => f.endsWith('.tar.gz.enc')) : null;
    check(made1.code === 0 && !!file, 'a backup is made', made1.out);
    if (!file) return;
    const full = path.join(backups, file);
    const bytes = fs.readFileSync(full);
    check(!bytes.includes('CREATE TABLE') && !bytes.includes(username) && bytes.subarray(0, 7).toString() === 'NLBAK1\n', 'it is encrypted');
    check(!made1.out.includes(backupKey), 'its key is never printed');
    const looked = script(['scripts/backup/restore.js', full, '--check'], env);
    check(looked.code === 0 && /1 uploaded files/.test(looked.out), '--check opens it and changes nothing', looked.out);
    const restore = (extra, database = empty) => script(['scripts/backup/restore.js', full, '--database', database, '--uploads', restored], { ...env, ...extra });
    check(restore({ BACKUP_KEY: random(32) }).code === 1, 'another key is refused');
    const broken = Buffer.from(bytes);
    broken[Math.floor(broken.length / 2)] ^= 1;
    const brokenFile = path.join(TMP, 'broken.tar.gz.enc');
    fs.writeFileSync(brokenFile, broken);
    check(script(['scripts/backup/restore.js', brokenFile, '--database', empty, '--uploads', restored], env).code === 1, 'a changed byte is refused');
    check(Number((await q('SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [empty]))[0].n) === 0 && !fs.existsSync(restored), 'and nothing was written by either');
    const back = restore();
    check(back.code === 0, 'it restores into an empty database', back.out);
    const counts = async (name) => {
      const tables = (await q('SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME', [name])).map((r) => r.t);
      const out = [];
      for (const t of tables) out.push(`${t}:${(await q(`SELECT COUNT(*) AS n FROM \`${name}\`.\`${t}\``))[0].n}`);
      return out;
    };
    const [from, to] = [await counts(prod), await counts(empty)];
    check(from.length > 10 && from.join() === to.join(), `every table comes back with its rows (${from.length} tables)`, `${from.join()} / ${to.join()}`);
    const checksum = async (name) => (await q(`CHECKSUM TABLE \`${name}\`.users, \`${name}\`.audit_trail`)).map((r) => String(r.Checksum)).join();
    check(await checksum(prod) === await checksum(empty), 'the accounts and the audit trail are the same, byte for byte');
    const target = path.join(restored, 'letters', 'scan.bin');
    check(fs.existsSync(target) && fs.readFileSync(target).equals(upload), 'the uploaded file comes back');
    check(restore().code === 1, 'a database that has tables is not restored over');

    const failed = script(['scripts/cron/backup.js'], { ...env, MYSQLDUMP_PATH: '/bin/false', NODE_ENV: 'development' });
    const told = mailTo(`${username}@example.test`).filter((m) => /backup FAILED/.test(m));
    check(failed.code === 1 && told.length === 1, 'a backup that fails exits 1 and e-mails the administrator', `${failed.code} ${failed.out}`);
    check(fs.readdirSync(backups).filter((f) => !f.startsWith('.')).length === 1, 'and leaves the earlier backup alone, with no half-made file');
  } finally {
    for (const name of [prod, empty]) await q('DROP DATABASE IF EXISTS ??', [name]);
    await server.end();
  }
}

// ---- e-mail written to the folder --------------------------------------------------------------------------------

/** The messages written for an address, oldest first, with the soft line breaks joined. */
function mailTo(address) {
  if (!fs.existsSync(MAIL_DIR)) return [];
  return fs.readdirSync(MAIL_DIR)
    .map((f) => path.join(MAIL_DIR, f))
    .sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs)
    .map((f) => fs.readFileSync(f, 'utf8').replace(/=\r?\n/g, ''))
    .filter((m) => m.includes(`To: ${address}`));
}

async function codeFromMail(address) {
  for (let i = 0; i < 50; i += 1) {
    const found = mailTo(address).map((m) => (/^ {4}(\d{6})\r?$/m.exec(m) || [])[1]).filter(Boolean);
    if (found.length) return { code: found[found.length - 1], message: mailTo(address).pop() };
    await sleep(100);
  }
  return { code: null, message: '' };
}

// ---- the screens -------------------------------------------------------------------------------------------------

async function open(browser, { viewport, theme }) {
  const phone = viewport.width < 700;
  // no service worker: the installable walkthrough, run at the same time, moves a file's time and every open page
  // of this checkout would offer the new version over a dialog's buttons
  const context = await browser.newContext({ viewport, colorScheme: theme, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  // the refusals this walk-through provokes show in the console as failed loads; anything else is an error
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (401|403|422|423|429)/.test(m.text())) errors.push(m.text()); });
  return { context, page, errors };
}

const dialogOf = (page) => page.locator('#overlay-root [role="dialog"]').last();
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const alertOf = (page, re) => page.getByRole('alert').filter({ hasText: re }).first().waitFor({ timeout: 10000 });
const sheetText = (page) => page.locator('main').innerText();

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

async function passwordStep(page, who, password = who.password, base = BASE) {
  await page.goto(`${base}/index.html`);
  await page.fill('#username', who.username);
  await page.fill('#password', password);
  await page.click('#login-submit');
}

const inApp = async (page) => {
  await page.waitForURL(/app\.html/);
  await page.waitForSelector('#app-main h1', { timeout: 15000 });
};

async function codeSignIn(page, who, base = BASE) {
  await passwordStep(page, who, who.password, base);
  await page.waitForSelector('#code-form #code');
  await twoStep.forgetStep(who.username);
  await page.fill('#code', twoStep.codeFor(who.key));
  await page.click('#code-submit');
  await inApp(page);
}

async function accountMenu(page, item) {
  const phone = page.viewportSize().width < 700;
  await page.click(phone ? '#phone-header button[aria-label="Account"]' : '#rail button[aria-haspopup="menu"]');
  await page.getByRole('menuitem', { name: item }).click();
}

async function signOut(page) {
  await accountMenu(page, 'Sign Out');
  const confirm = page.locator('#overlay-root [role="dialog"]').getByRole('button', { name: 'Sign Out' });
  const asked = await Promise.race([confirm.waitFor().then(() => true, () => false), page.waitForURL(/index\.html/).then(() => false, () => false)]);
  if (asked) await confirm.click();
  await page.waitForSelector('#username');
}

/** Manage Users, the account of `username` opened in its dialog. */
async function openAccount(page, username) {
  const phone = page.viewportSize().width < 700;
  // a fresh load, so no dialog of an earlier step is still open over the list
  await page.goto('about:blank');
  await page.goto(`${BASE}/app.html#admin/users`);
  await page.waitForSelector('#app-main h1');
  await page.locator('#app-main input[type="search"]').fill(username);
  const row = (phone ? page.locator('#app-main .desk\\:hidden > div > button') : page.locator('#app-main table tbody tr[tabindex]')).filter({ hasText: username }).first();
  await row.click();
  await dialogOf(page).getByText(username).first().waitFor();
  return dialogOf(page);
}

async function screens(browser, admin, plainRole, viewport, theme) {
  const phone = viewport.width < 700;
  const where = `${phone ? 'phone' : 'desktop'}-${theme}`;
  console.log(`\nThe screens, ${phone ? 'phone' : 'desktop'}, ${theme}`);
  const username = `sec.${phone ? 'p' : 'd'}${theme[0]}.${TAG}`;
  const email = `${username}@example.test`;
  const account = await newAccount(admin, plainRole, username);
  const who = { username, id: account.id, password: pw() };

  const person = await open(browser, { viewport, theme });
  const { page } = person;
  const fits = async (label) => check(await noSideScroll(page), `${label}: no sideways scroll`);

  // ---- the first sign-in, to the end
  await page.goto(`${BASE}/index.html`);
  await shot(page, `01-sign-in-${where}`);
  await passwordStep(page, account);
  await page.waitForSelector('#password-form');
  await fits('Choose Your Password');
  await shot(page, `02-password-${where}`);
  await page.fill('#setup-current', account.password);
  await page.fill('#setup-new', who.password);
  await page.fill('#setup-confirm', who.password);
  await page.click('#password-submit');
  await page.waitForSelector('#enrol-form');
  await page.locator('#enrol-qr').waitFor();
  await fits('Set Up Two-Step Sign-In');
  await shot(page, `03-enrol-${where}`);
  who.key = (await page.locator('#enrol-key').innerText()).replace(/\s+/g, '');
  await page.fill('#enrol-code', '000000' === twoStep.codeFor(who.key) ? '111111' : '000000');
  await page.click('#enrol-submit');
  await alertOf(page, /code is not right/);
  check(true, 'enrolment: a wrong code is refused');
  await page.fill('#enrol-code', twoStep.codeFor(who.key));
  await page.click('#enrol-submit');
  await page.waitForSelector('#recovery-codes');
  const recovery = await page.locator('[data-recovery-code]').allInnerTexts();
  await fits('Recovery codes');
  await shot(page, `04-codes-${where}`);
  await page.click('#codes-submit');
  await alertOf(page, /Tick/);
  check(/index\.html/.test(page.url()), 'the app does not open until the codes are saved');
  await page.check('#codes-saved');
  await page.click('#codes-submit');
  await inApp(page);
  check(recovery.length === 10, 'a new account’s first sign-in goes through to the app', `${recovery.length}`);
  await signOut(page);

  // ---- a code, then a recovery code, each once
  await passwordStep(page, who);
  await page.waitForSelector('#code-form');
  await fits('Two-Step Check');
  await shot(page, `05-code-${where}`);
  await twoStep.forgetStep(who.username);
  const code = twoStep.codeFor(who.key);
  await page.fill('#code', code);
  await page.click('#code-submit');
  await inApp(page);
  check(true, 'the password and a code sign in');
  await signOut(page);
  await passwordStep(page, who);
  await page.waitForSelector('#code-form');
  await page.fill('#code', code);
  await page.click('#code-submit');
  await alertOf(page, /code is not right/);
  check(true, 'the same code again is refused on the screen');
  await page.click('#recovery-toggle');
  await page.fill('#recovery-code', recovery[0]);
  await page.click('#code-submit');
  await page.waitForSelector('#recovery-used-form');
  check(/9 recovery codes left/.test(await sheetText(page)), 'a recovery code signs in and says how many are left');
  await shot(page, `06-recovery-used-${where}`);
  await page.click('#recovery-continue');
  await inApp(page);
  await signOut(page);
  await passwordStep(page, who);
  await page.waitForSelector('#code-form');
  await page.click('#recovery-toggle');
  await page.fill('#recovery-code', recovery[0]);
  await page.click('#code-submit');
  await alertOf(page, /recovery code is not right/);
  check(true, 'the same recovery code again is refused on the screen');

  // ---- lockout and Unlock
  await page.click('#code-back');
  await page.waitForSelector('#username');
  for (let i = 0; i < 5; i += 1) {
    await page.fill('#username', who.username);
    await page.fill('#password', `wrong-${i}-password`);
    await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/auth/login')), page.click('#login-submit')]);
    await page.waitForFunction(() => !document.querySelector('#login-submit').disabled);
  }
  await alertOf(page, /locked until \d\d:\d\d/);
  check(true, 'five wrong passwords lock the account, and the screen says until when');
  await shot(page, `07-locked-${where}`);
  await page.fill('#password', who.password);
  await page.click('#login-submit');
  await alertOf(page, /locked until/);
  check((await page.locator('#code-form').count()) === 0, 'the right password is refused while it is locked');

  const office = await open(browser, { viewport, theme });
  await codeSignIn(office.page, { ...ADMIN });
  let dlg = await openAccount(office.page, who.username);
  check(/Locked Until/i.test(await dlg.innerText()), 'Manage Users shows that the account is locked');
  await shot(office.page, `08-account-locked-${where}`);
  await dlg.getByRole('button', { name: 'Unlock' }).click();
  await office.page.locator('#toast-root [role]', { hasText: /unlocked/ }).first().waitFor();
  check(true, 'Unlock frees the account');
  await codeSignIn(page, who);
  check(true, 'and the person signs in again');
  await signOut(page);

  // ---- Forgot Password: two-step sign-in is still asked
  await page.click('#forgot-link');
  await page.fill('#forgot-username', who.username);
  await page.click('#forgot-submit');
  await page.waitForSelector('#reset-code', { state: 'visible' });
  check(/still need your 2FA code/.test(await sheetText(page)), 'Forgot Password says two-step sign-in stays on');
  await shot(page, `09-reset-${where}`);
  const sent = await codeFromMail(email);
  check(!!sent.code && sent.message.includes('NIGERIAN NAVY NON-PROFIT FUNDS (NPF)') && /text\/plain/.test(sent.message) && /text\/html/.test(sent.message) && !/https?:\/\//.test(sent.message), 'the code arrives in the shared layout, text and HTML, with no link');
  who.password = pw();
  await page.fill('#reset-code', sent.code || '000000');
  await page.fill('#reset-new', who.password);
  await page.fill('#reset-confirm', who.password);
  await page.click('#reset-submit');
  await page.waitForSelector('#username', { state: 'visible' });
  await passwordStep(page, who);
  await page.waitForSelector('#code-form');
  check(true, 'after a password reset the code of two-step sign-in is still asked');
  await twoStep.forgetStep(who.username);
  await page.fill('#code', twoStep.codeFor(who.key));
  await page.click('#code-submit');
  await inApp(page);

  // ---- Reset 2FA: the administrator confirms who they are; the person's sessions end
  await rows('UPDATE user_sessions s JOIN users u ON u.id = s.user_id SET s.confirmed_at = NOW() - INTERVAL 1 HOUR WHERE u.username = ? AND s.ended_at IS NULL', [ADMIN.username]);
  dlg = await openAccount(office.page, who.username);
  await dlg.getByRole('button', { name: 'Reset 2FA' }).click();
  await office.page.locator('#overlay-root [role="dialog"]', { hasText: 'Reset 2FA' }).last().getByRole('button', { name: 'Reset 2FA' }).click();
  const confirm = office.page.locator('#overlay-root [role="dialog"]', { hasText: 'Confirm It Is You' }).last();
  await confirm.waitFor();
  check(true, 'Reset 2FA asks the administrator to confirm who they are');
  await shot(office.page, `10-confirm-${where}`);
  await confirm.locator('input[name="password"]').fill('not-the-password-1');
  await confirm.getByRole('button', { name: 'Confirm' }).click();
  await confirm.getByText(/Wrong password/).waitFor();
  check(true, 'a wrong password does not confirm');
  await confirm.locator('input[name="password"]').fill(ADMIN.password);
  await confirm.getByRole('button', { name: 'Confirm' }).click();
  await office.page.locator('#toast-root [role]', { hasText: /Two-step sign-in reset/ }).first().waitFor();
  check(true, 'confirmed, Reset 2FA is done');
  const ended = await page.evaluate(async () => (await fetch('/api/auth/me', { credentials: 'include' })).status);
  check(ended === 401, 'Reset 2FA ends the person’s sessions', `${ended}`);
  await passwordStep(page, who);
  await page.waitForSelector('#enrol-form');
  check((await page.locator('#code-form').count()) === 0, 'at the next sign-in they set two-step sign-in up again');
  who.key = (await page.locator('#enrol-key').innerText()).replace(/\s+/g, '');
  await page.fill('#enrol-code', twoStep.codeFor(who.key));
  await page.click('#enrol-submit');
  await page.waitForSelector('#recovery-codes');
  await page.check('#codes-saved');
  await page.click('#codes-submit');
  await inApp(page);
  check(true, 'and get in with the new one');

  // ---- a lesser role and an administrator
  const lesser = await open(browser, { viewport, theme });
  await codeSignIn(lesser.page, { ...MANAGER });
  dlg = await openAccount(lesser.page, ADMIN.username);
  const buttons = await dlg.getByRole('button', { name: /Edit|Reset Password|Reset 2FA|Unlock|Deactivate/ }).count();
  check(buttons === 0 && /Only an administrator/.test(await dlg.innerText()), 'a lesser role is offered nothing on an administrator’s account', `${buttons}`);
  await shot(lesser.page, `11-administrator-${where}`);
  const [target] = await rows('SELECT id FROM users WHERE username = ?', [ADMIN.username]);
  const tried = await lesser.page.evaluate(async (id) => {
    const res = await fetch(`/api/users/${id}/deactivate`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'navy-ledger' } });
    return { status: res.status, body: await res.json() };
  }, target.id);
  check(tried.status === 403 && tried.body.error.code === 'ADMINISTRATORS_ONLY', 'and the server refuses a change all the same', JSON.stringify(tried.body));

  // ---- the idle lock (a second server that locks after six seconds)
  const idle = await open(browser, { viewport, theme });
  await codeSignIn(idle.page, who, IDLE_BASE);
  await idle.page.locator('#lock-pass').waitFor({ timeout: 20000 });
  check(true, 'an idle session locks');
  const locked = await idle.page.evaluate(async () => (await fetch('/api/lookups', { credentials: 'include' })).status);
  check(locked === 423, 'the server refuses a locked session', `${locked}`);
  await shot(idle.page, `12-locked-screen-${where}`);
  await idle.page.fill('#lock-pass', who.password);
  await idle.page.locator('#lock-card button[type="submit"]').click();
  await idle.page.locator('#lock-pass').waitFor({ state: 'hidden' });
  check(true, 'the password unlocks it');

  const errors = [...person.errors, ...office.errors, ...lesser.errors, ...idle.errors];
  check(errors.length === 0, 'no browser errors', errors.join(' | '));
  for (const w of [person, office, lesser, idle]) await w.context.close();
}

// ---- the throttles (last: they stop an address for a quarter of an hour) ----------------------------------------

async function throttles(server) {
  console.log('\nThrottles');
  const address = `198.51.100.${1 + (Number(TAG) % 250)}`;
  await rows('DELETE FROM audit_trail WHERE ip_address = ?', [address]);
  const guess = (i) => client(PORT, { forwardedFor: address }).post('/api/auth/login', { username: `sec.guess.${TAG}.${i}`, password: 'x' });
  let last;
  for (let i = 0; i < 25; i += 1) last = await guess(i);
  check(last.status === 401, '25 refused sign-ins from an address are answered', last.text);
  check((await guess(25)).status === 429, 'the next is stopped');
  await server.stop();
  await serve(PORT);
  const after = await guess(26);
  check(after.status === 429 && after.code === 'TOO_MANY_ATTEMPTS', 'and is still stopped after a restart of the app', after.text);

  const flood = `203.0.113.${1 + (Number(TAG) % 250)}`;
  const c = client(PORT, { forwardedFor: flood });
  let stopped = 0;
  for (let i = 1; i <= 320 && !stopped; i += 1) {
    const r = await c.post('/api/auth/login/verify', { code: '000000' });
    if (r.status === 429) stopped = i;
  }
  check(stopped === 301, 'the public sign-in routes have a rate limit of 300 in 15 minutes for an address', `${stopped}`);
}

async function main() {
  let browser = null;
  try {
    startUp();
    const server = await serve(PORT);
    await serve(IDLE_PORT, { SESSION_IDLE_MINUTES: '0.1', SESSION_SERVER_GRACE_SECONDS: '20' });
    const { plainRole } = await setupAccounts();
    const admin = client(PORT);
    const signedIn = await signInClient(admin, ADMIN);
    check(signedIn.status === 200, 'the walk-through’s administrator signs in', signedIn.text);

    await requests(admin);
    await codes(admin, plainRole);
    await daily();
    await productionAndBackup();
    browser = await chromium.launch();
    for (const [vp, theme] of [[DESKTOP, 'light'], [DESKTOP, 'dark'], [PHONE, 'light'], [PHONE, 'dark']]) {
      await screens(browser, admin, plainRole, vp, theme);
    }
    await throttles(server);
  } catch (err) {
    check(false, 'the walk-through runs to its end', err.stack || err.message);
  } finally {
    if (browser) await browser.close();
    for (const s of servers) await s.stop();
    await cleanupAccounts().catch((err) => check(false, 'the throw-away accounts and roles are removed again', err.message));
    await twoStep.close();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= LIMIT_SECONDS, `the walk-through runs within ${LIMIT_SECONDS / 60} minutes`, `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed`);
  console.log(`Total time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

// stopped from outside (a time limit, Ctrl C): the servers it started go too
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const s of servers) s.child.kill('SIGKILL');
    process.exit(1);
  });
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
