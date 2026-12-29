'use strict';

/*
 * Walk-through of My Profile: the photo (what is refused, how it is kept and served, that the nightly backup holds
 * it), phone and e-mail, two-step sign-in set up again, new recovery codes, where a person is signed in, and that
 * none of it reaches another person's account; then the page itself in a browser, light and dark, on a desktop and a
 * phone.
 *
 *   node tests/e2e/profile-walkthrough.js
 *
 * It needs nothing prepared and can run beside the other walk-throughs: it makes its own database
 * (<DB_NAME>_profile, and <DB_NAME>_profilerestore for the backup) from the migrations and the demo seed, keeps its
 * uploads, mail and backups in a temporary folder, starts its own server on PROFILE_PORT (default 3040), and removes
 * it all again. The database user must be able to create a database; the backup needs mysqldump and mysql (or
 * MYSQLDUMP_PATH and MYSQL_PATH). SHOTS=<dir> saves screenshots there. Exits non-zero when a check fails.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const STARTED = Date.now();
const LIMIT_SECONDS = 300;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-profile-walk-'));
const UPLOADS = path.join(TMP, 'uploads');
const MAIL = path.join(TMP, 'mail');
const BACKUPS = path.join(TMP, 'backups');

// its own database and folders: set before anything reads .env, which never overrides what is set
require('dotenv').config({ path: path.join(ROOT, '.env') });
const MAIN_DB = process.env.DB_NAME || 'navy_ledger';
const DATABASE = `${MAIN_DB}_profile`;
const RESTORE_DB = `${MAIN_DB}_profilerestore`;
Object.assign(process.env, {
  DB_NAME: DATABASE,
  UPLOAD_DIR: UPLOADS,
  MAIL_DIR: MAIL,
  BACKUP_DIR: BACKUPS,
  SMTP_HOST: '',
  NODE_ENV: 'development',
  BACKUP_KEY: process.env.BACKUP_KEY || crypto.randomBytes(32).toString('hex'),
});

const mysql = require('mysql2/promise');
const { chromium, request: playwrightRequest } = require('playwright');
const twoStep = require('../../scripts/dev/two-step');
const config = require('../../src/config');
const db = require('../../src/db');
const backup = require('../../src/shared/backup');
const { jpeg, withExtras, PRIVATE } = require('../fixtures/jpeg');

const PORT = Number(process.env.PROFILE_PORT || 3040);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS || '';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const PASSWORD = 'Ledger@123';
const HEADERS = { 'X-Requested-With': 'navy-ledger' };
const who = (username) => ({ username, password: PASSWORD });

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
const rows = (sql, params = []) => db.query(sql, params);

// ---- the database and the server ---------------------------------------------------------------------------------

async function asServer(work) {
  const { host, port, user, password } = config.db;
  const connection = await mysql.createConnection({ host, port, user, password, allowPublicKeyRetrieval: true });
  try {
    return await work(connection);
  } finally {
    await connection.end();
  }
}
const drop = () => asServer(async (c) => {
  for (const name of [DATABASE, RESTORE_DB]) await c.query(`DROP DATABASE IF EXISTS \`${name}\``);
});

function node(args) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env: process.env, encoding: 'utf8', timeout: 90000 });
  if (r.status !== 0) throw new Error(`node ${args.join(' ')} failed: ${r.stdout}${r.stderr}`);
  return `${r.stdout}${r.stderr}`;
}

let server = null;
function serve() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['src/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
    server = child;
    let out = '';
    const timer = setTimeout(() => reject(new Error(`the server did not start: ${out}`)), 30000);
    const read = (c) => {
      out += c.toString();
      if (/Server listening/.test(out)) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`the server stopped (${code}): ${out}`)); });
  });
}

// ---- the API, each person with cookies of their own --------------------------------------------------------------

const contexts = [];

async function client(userAgent) {
  const context = await playwrightRequest.newContext({ baseURL: BASE, extraHTTPHeaders: HEADERS, ...(userAgent ? { userAgent } : {}) });
  contexts.push(context);
  const read = async (res) => {
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch (_) { /* not JSON */ }
    return { status: res.status(), headers: res.headers(), text, body, data: body && body.data, code: body && body.error ? body.error.code : null };
  };
  const api = {
    context,
    get: async (url) => read(await context.get(url)),
    post: async (url, data) => read(await context.post(url, data === undefined ? {} : { data })),
    put: async (url, data) => read(await context.put(url, { data })),
    del: async (url) => read(await context.delete(url)),
    upload: async (buffer, { name = 'photo.jpg', mimeType = 'image/jpeg', field = 'photo', more = {} } = {}) => read(await context.post('/api/profile/photo', { multipart: { [field]: { name, mimeType, buffer }, ...more } })),
    bytes: async (url) => {
      const res = await context.get(url);
      return { status: res.status(), headers: res.headers(), body: await res.body() };
    },
  };
  return api;
}

/** Signs in with this run's authenticator key, which it first puts on the account. */
async function signIn(username, { userAgent } = {}) {
  const api = await client(userAgent);
  await twoStep.enrol(username);
  const first = await api.post('/api/auth/login', { username, password: PASSWORD });
  if (first.status !== 200) throw new Error(`${username} could not sign in: ${first.text}`);
  await twoStep.forgetStep(username);
  const second = await api.post('/api/auth/login/verify', { code: twoStep.codeFor() });
  if (second.status !== 200) throw new Error(`${username} could not sign in: ${second.text}`);
  return api;
}

const auditOf = (username, field) => rows(
  `SELECT action, record_id, changes FROM audit_trail WHERE username = ? AND CAST(changes AS CHAR) LIKE ? ORDER BY id`,
  [username, `%${field}%`]
);
const account = async (username) => (await rows('SELECT * FROM users WHERE username = ?', [username]))[0];
const storedPhotos = () => (fs.existsSync(path.join(UPLOADS, 'photos')) ? fs.readdirSync(path.join(UPLOADS, 'photos')) : []);
const mails = () => (fs.existsSync(MAIL) ? fs.readdirSync(MAIL).sort().map((f) => fs.readFileSync(path.join(MAIL, f), 'utf8')) : []);

/** Pictures drawn by the browser itself: real files for the server to judge. */
async function pictures(browser) {
  const page = await browser.newPage();
  const draw = async (width, height, type, colour) => Buffer.from((await page.evaluate(([w, h, t, c]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const x = canvas.getContext('2d');
    x.fillStyle = c;
    x.fillRect(0, 0, w, h);
    x.fillStyle = 'gold';
    x.beginPath();
    x.arc(w / 2, h * 0.4, Math.min(w, h) / 5, 0, 7);
    x.fill();
    x.fillRect(w / 4, h * 0.66, w / 2, h / 3);
    return canvas.toDataURL(t, 0.9).split(',')[1];
  }, [width, height, type, colour])), 'base64');
  const made = {
    jpeg: await draw(512, 512, 'image/jpeg', 'teal'),
    other: await draw(256, 256, 'image/jpeg', 'purple'),
    wide: await draw(600, 400, 'image/jpeg', 'teal'),
    png: await draw(512, 512, 'image/png', 'teal'),
    camera: await draw(900, 600, 'image/png', 'seagreen'),
    webp: await draw(300, 500, 'image/webp', 'steelblue'),
  };
  await page.close();
  return made;
}

/** A JPEG without its APP2 segments (the colour profile), everything else as it was. */
function withoutProfile(picture) {
  const parts = [picture.subarray(0, 2)];
  let i = 2;
  while (picture[i + 1] !== 0xda) {
    const end = i + 2 + picture.readUInt16BE(i + 2);
    if (picture[i + 1] !== 0xe2) parts.push(picture.subarray(i, end));
    i = end;
  }
  return Buffer.concat([...parts, picture.subarray(i)]);
}

/** A request made by hand, carrying what a camera or an editor writes into a file: none of it is stored. */
async function metadata(browser, ada, pics) {
  const page = await browser.newPage();
  const drawn = (picture) => page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return { width: img.naturalWidth, pixel: Array.from(canvas.getContext('2d').getImageData(5, 5, 1, 1).data).join(',') };
  }, picture.toString('base64'));
  const cases = [
    ['a picture from the page', withExtras(pics.jpeg), withoutProfile(pics.jpeg)],
    ['a baseline picture', jpeg(128, 128, { extras: true }), jpeg(128, 128)],
    ['a progressive picture, with some between its scans', jpeg(128, 128, { extras: true, progressive: true }), jpeg(128, 128, { progressive: true })],
  ];
  for (const [what, sent, clean] of cases) {
    const saved = await ada.upload(sent);
    const kept = saved.status === 200 ? (await ada.bytes(saved.data.photo)).body : Buffer.alloc(0);
    const held = PRIVATE.filter((word) => kept.includes(word));
    check(PRIVATE.some((word) => sent.includes(word)) && kept.equals(clean) && !held.length, `no location, comment or thumbnail is kept from ${what}`, `${saved.status} ${held}`);
    const [before, after] = [await drawn(sent), kept.length ? await drawn(kept).catch((e) => ({ error: e.message })) : {}];
    check(after.width === before.width && after.pixel === before.pixel, `and it draws as it did`, JSON.stringify([before, after]));
  }
  const damaged = await ada.upload(jpeg(128, 128).subarray(0, -2));
  check(damaged.status === 422 && damaged.code === 'INVALID_PHOTO', 'refused: a damaged picture', `${damaged.status} ${damaged.text}`);
  await page.close();
}

// ---- the photo ---------------------------------------------------------------------------------------------------

async function photos(browser, pics) {
  console.log('\nThe photo');
  const anonymous = await client();
  check((await anonymous.get('/api/profile')).status === 401, 'My Profile needs a sign-in');
  const ada = await signIn('accountant');
  const ben = await signIn('auditor');

  const mine = await ada.get('/api/profile');
  check(mine.status === 200 && mine.data.username === 'accountant' && mine.data.photo === null && mine.headers['cache-control'] === 'no-store', 'it answers with one’s own account', mine.text);
  check(!/password|totp|hash|secret/i.test(mine.text), 'and no password or secret', mine.text);

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><script>alert(1)</script></svg>');
  const refused = [
    ['a PNG', pics.png, {}],
    ['an SVG named as a JPEG', svg, {}],
    ['an SVG', svg, { name: 'p.svg', mimeType: 'image/svg+xml' }],
    ['a picture that is not square', pics.wide, {}],
    ['a file over 5 MB', Buffer.concat([pics.jpeg.subarray(0, -2), Buffer.alloc(5 * 1024 * 1024), Buffer.from([0xff, 0xd9])]), {}],
    ['a page carried after the picture', Buffer.concat([pics.jpeg, Buffer.from('<script>alert(1)</script>')]), {}],
  ];
  for (const [what, buffer, options] of refused) {
    const res = await ada.upload(buffer, options);
    check(res.status === 422 && res.code === 'INVALID_PHOTO', `refused: ${what}`, `${res.status} ${res.text.slice(0, 200)}`);
  }
  const benId = (await account('auditor')).id;
  const sneaky = await ada.upload(pics.jpeg, { more: { userId: String(benId) } });
  check(sneaky.status === 400, 'refused: an upload that names another account', `${sneaky.status} ${sneaky.text}`);
  check(storedPhotos().length === 0 && !(await account('auditor')).photo_file && !(await account('accountant')).photo_file, 'nothing was kept');

  await metadata(browser, ada, pics);

  const saved = await ada.upload(pics.jpeg);
  check(saved.status === 200 && /^\/api\/profile\/photos\/[a-f0-9]{32}\.jpg$/.test(saved.data.photo), 'a square JPEG is saved under a random name', saved.text);
  const first = saved.data.photo;
  const served = await ada.bytes(first);
  check(served.status === 200 && served.body.equals(withoutProfile(pics.jpeg)), 'and served as sent, less the colour profile the canvas puts in');
  check(served.headers['content-type'] === 'image/jpeg' && served.headers['x-content-type-options'] === 'nosniff' && served.headers['cache-control'] === 'private, max-age=31536000, immutable',
    'as a JPEG, not sniffed, cached privately', JSON.stringify(served.headers));
  check((await anonymous.bytes(first)).status === 401, 'not to someone who is not signed in');
  check((await ben.bytes(first)).status === 200, 'to another signed-in person');
  const publicly = await anonymous.bytes(`/uploads/photos/${first.split('/').pop()}`);
  check(!publicly.body.equals(served.body) && !storedPhotos().some((f) => fs.existsSync(path.join(ROOT, 'public', f))), 'and it is not a public file');
  check(storedPhotos().length === 1, 'one file is kept');

  const changed = await ada.upload(pics.other);
  const second = changed.data.photo;
  check(changed.status === 200 && second !== first, 'a new photo has a new address');
  check(storedPhotos().length === 1 && storedPhotos()[0] === second.split('/').pop() && (await ada.bytes(first)).status === 404, 'the old file goes', storedPhotos().join(' '));
  for (const bad of ['/api/profile/photos/..%2F..%2F.env', '/api/profile/photos/%2Fetc%2Fpasswd', `/api/profile/photos/${'0'.repeat(32)}.jpg`]) {
    check((await ada.bytes(bad)).status === 404, `no other file is reached: ${bad.slice(20, 50)}`);
  }

  const none = await ben.del('/api/profile/photo');
  check(none.status === 409 && none.code === 'NO_PHOTO' && storedPhotos().length === 1, 'removing acts on one’s own only: another person has none to remove', none.text);

  const me = await ada.get('/api/auth/me');
  check(me.data.user.photo === second, 'the account menu and lock screen are told of it');
  const admin = await signIn('admin');
  const listed = (await admin.get('/api/users?q=accountant')).data.find((u) => u.username === 'accountant');
  check(!!listed && listed.photo === second, 'Users is told of it');
  const trail = await admin.get('/api/audit?user=accountant&table=users');
  check(trail.data.some((e) => e.photo === second), 'the audit trail shows who with it', trail.text.slice(0, 300));
  const photoRows = await auditOf('accountant', 'Photo');
  // five pictures were saved: the three sent with metadata, the first, and the one that replaced it
  check(photoRows.length === 5 && !JSON.stringify(photoRows).includes(second.split('/').pop().slice(0, 32)), 'each change is audited, without the picture or its file', JSON.stringify(photoRows));

  // a locked session: the lock screen's own picture only
  const bens = (await ben.upload(pics.jpeg)).data.photo;
  await ada.post('/api/auth/lock', { reason: 'manual' });
  check((await ada.bytes(second)).status === 200 && (await ada.bytes(bens)).status === 423 && (await ada.get('/api/profile')).status === 423, 'a locked session sees its own picture and nothing else');
  await ada.post('/api/auth/unlock', { password: PASSWORD });
  return { admin, photo: second };
}

async function backupHolds(photoAddress) {
  console.log('\nThe nightly backup');
  const name = photoAddress.split('/').pop();
  const out = node(['scripts/cron/backup.js']);
  const file = fs.readdirSync(BACKUPS).find((f) => backup.FILE_RE.test(f));
  check(!!file, 'the nightly job makes a backup', out);
  const holds = (await backup.inspect(path.join(BACKUPS, file))).entries.map((e) => e.name);
  check(holds.includes(`uploads/photos/${name}`), 'it holds the photo', holds.join(' '));
  await asServer((c) => c.query(`CREATE DATABASE \`${RESTORE_DB}\``));
  const back = path.join(TMP, 'restored');
  await backup.restore(path.join(BACKUPS, file), { database: RESTORE_DB, uploadsDir: back });
  const restored = path.join(back, 'photos', name);
  check(fs.existsSync(restored) && fs.readFileSync(restored).equals(fs.readFileSync(path.join(UPLOADS, 'photos', name))), 'and a restore puts it back, byte for byte');
  const [row] = await rows(`SELECT photo_file FROM \`${RESTORE_DB}\`.users WHERE username = 'accountant'`);
  check(row.photo_file === name, 'with the account that shows it');
}

// ---- contact details ---------------------------------------------------------------------------------------------

async function contact() {
  console.log('\nPhone and e-mail');
  const ada = await signIn('accountant');
  const before = await account('accountant');
  const benBefore = await account('auditor');
  const mailBefore = mails().length;

  const phone = await ada.put('/api/profile/contact', { phone: '08031234567', email: before.email, fullName: 'Someone Else', username: 'root', roleId: 1, id: benBefore.id });
  const after = await account('accountant');
  check(phone.status === 200 && after.phone === '08031234567' && after.full_name === before.full_name && after.role_id === before.role_id,
    'a phone number saves; name, user name and role are not read', phone.text);
  check(mails().length === mailBefore, 'with no notice');

  const unconfirmed = await ada.put('/api/profile/contact', { phone: after.phone, email: 'new.address@example.test' });
  check(unconfirmed.status === 403 && unconfirmed.code === 'REAUTH_REQUIRED' && (await account('accountant')).email === before.email, 'a new e-mail asks Confirm It Is You', unconfirmed.text);
  await ada.post('/api/auth/confirm', { password: PASSWORD });
  const bad = await ada.put('/api/profile/contact', { phone: 'x', email: 'nobody' });
  check(bad.status === 422 && !!bad.body.error.fields.phone && !!bad.body.error.fields.email, 'a wrong phone or e-mail is refused by field', bad.text);
  const changed = await ada.put('/api/profile/contact', { phone: after.phone, email: 'new.address@example.test' });
  check(changed.status === 200 && (await account('accountant')).email === 'new.address@example.test', 'and saves once confirmed', changed.text);
  await sleep(300);
  const sent = mails().slice(mailBefore);
  check(sent.length === 1 && sent[0].includes(before.email) && !sent[0].includes('new.address@example.test'), 'a notice goes to the old address, without the new one', `${sent.length}`);
  const trail = await auditOf('accountant', 'new.address@example.test');
  check(trail.length === 1 && trail[0].record_id === 'accountant', 'the change is audited', JSON.stringify(trail));
  const benAfter = await account('auditor');
  check(benAfter.email === benBefore.email && benAfter.phone === benBefore.phone, 'another account is untouched');
}

// ---- where I am signed in ----------------------------------------------------------------------------------------

async function sessions() {
  console.log('\nWhere I am signed in');
  await rows('UPDATE user_sessions SET ended_at = NOW() WHERE ended_at IS NULL');
  const here = await signIn('accountant', { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36' });
  const phone = await signIn('accountant', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1' });
  const laptop = await signIn('accountant', { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Edg/130.0' });
  const other = await signIn('auditor');

  const list = await here.get('/api/profile/sessions');
  check(list.status === 200 && list.data.length === 3 && list.body.meta.pageSize === 25 && list.data.filter((s) => s.current).length === 1 && list.data[0].current, 'one’s own open sessions, this one first', list.text);
  check(list.data.map((s) => s.device).sort().join() === ['Chrome on Windows', 'Edge on Windows', 'Safari on iPhone'].join(), 'each named by its browser and system', list.data.map((s) => s.device).join());
  const ids = await rows('SELECT id FROM user_sessions WHERE ended_at IS NULL');
  const token = (await here.context.storageState()).cookies.find((c) => c.name === 'navy_ledger_session').value;
  check(ids.every((s) => !list.text.includes(s.id)) && !list.text.includes(token), 'no session id or token is shown');

  const theirRef = (await other.get('/api/profile/sessions')).data[0].ref;
  const guessed = [theirRef, ids[0].id, '1', 'x'.repeat(22)];
  let held = true;
  for (const ref of guessed) {
    const res = await here.post(`/api/profile/sessions/${ref}/end`);
    if (res.status !== 404) held = false;
  }
  check(held && (await other.get('/api/auth/me')).status === 200, 'another person’s session cannot be signed out by guessing');
  const own = await here.post(`/api/profile/sessions/${list.data[0].ref}/end`);
  check(own.status === 409 && own.code === 'CURRENT_SESSION', 'this session is not ended from the list', own.text);

  const phoneRef = list.data.find((s) => s.device === 'Safari on iPhone').ref;
  const ended = await here.post(`/api/profile/sessions/${phoneRef}/end`);
  check(ended.status === 200 && (await phone.get('/api/auth/me')).status === 401 && (await laptop.get('/api/auth/me')).status === 200, 'one is signed out, and only that one', ended.text);
  const all = await here.post('/api/profile/sessions/end-others');
  check(all.status === 200 && all.data.ended === 1 && (await laptop.get('/api/auth/me')).status === 401 && (await here.get('/api/auth/me')).status === 200, 'then all the others', all.text);
  check((await other.get('/api/auth/me')).status === 200, 'another person stays signed in');
  const trail = await auditOf('accountant', 'Session');
  check(trail.filter((r) => r.action === 'SIGN OUT').length === 2, 'both are audited', JSON.stringify(trail));
}

// ---- two-step sign-in and recovery codes -------------------------------------------------------------------------

async function twoStepAgain() {
  console.log('\nTwo-step sign-in set up again, and recovery codes');
  const ada = await signIn('accountant');
  const early = await ada.post('/api/profile/two-step/start');
  check(early.status === 403 && early.code === 'REAUTH_REQUIRED', 'setting up again asks Confirm It Is You', early.text);
  check((await ada.post('/api/profile/recovery-codes')).code === 'REAUTH_REQUIRED', 'so do new recovery codes');
  await ada.post('/api/auth/confirm', { password: PASSWORD });

  const nothing = await ada.post('/api/profile/two-step/confirm', { code: '123456' });
  check(nothing.status === 409, 'there is nothing to confirm before a new set-up is started', nothing.text);
  const started = await ada.post('/api/profile/two-step/start');
  const key = started.data.key.replace(/\s+/g, '');
  check(started.status === 200 && started.data.qr.startsWith('data:image/png') && started.headers['cache-control'] === 'no-store', 'a new key and its picture, not to be cached', started.text.slice(0, 200));
  // without enrol(), which would put this run's key back on the account
  const stillOld = await client();
  await stillOld.post('/api/auth/login', { username: 'accountant', password: PASSWORD });
  await twoStep.forgetStep('accountant');
  stillOld.signedIn = await stillOld.post('/api/auth/login/verify', { code: twoStep.codeFor() });
  check(stillOld.signedIn.status === 200, 'the old authenticator still signs in until the new one is confirmed', stillOld.signedIn.text);

  const wrongCode = twoStep.codeFor(key) === '000000' ? '111111' : '000000';
  const wrong = await ada.post('/api/profile/two-step/confirm', { code: wrongCode });
  check(wrong.status === 422 && wrong.code === 'INVALID_CODE', 'a wrong code does not turn it on', wrong.text);
  const right = await ada.post('/api/profile/two-step/confirm', { code: twoStep.codeFor(key) });
  check(right.status === 200, 'the new authenticator’s code does', right.text);

  const attempt = async (body) => {
    const c = await client();
    await c.post('/api/auth/login', { username: 'accountant', password: PASSWORD });
    await twoStep.forgetStep('accountant');
    return c.post('/api/auth/login/verify', body);
  };
  const old = await attempt({ code: twoStep.codeFor() });
  check(old.status === 422, 'the old authenticator no longer signs in', old.text);
  const fresh = await attempt({ code: twoStep.codeFor(key) });
  check(fresh.status === 200, 'the new one does', fresh.text);

  const one = await ada.post('/api/profile/recovery-codes');
  const two = await ada.post('/api/profile/recovery-codes');
  check(one.status === 200 && two.status === 200 && new Set([...one.data.recoveryCodes, ...two.data.recoveryCodes]).size === 20 && two.headers['cache-control'] === 'no-store', 'ten new codes each time, not to be cached', two.text);
  const kept = await rows('SELECT code_hash FROM user_recovery_codes WHERE user_id = (SELECT id FROM users WHERE username = ?)', ['accountant']);
  check(kept.length === 10 && kept.every((r) => r.code_hash.startsWith('$2')), 'kept as ten hashes', `${kept.length}`);
  check((await attempt({ recoveryCode: one.data.recoveryCodes[0] })).status === 422, 'the old codes are dead');
  check((await attempt({ recoveryCode: two.data.recoveryCodes[0] })).status === 200, 'a new one signs in');
  check((await ada.get('/api/profile')).data.recoveryCodesLeft === 9, 'and nine are left');

  const everything = JSON.stringify(await rows('SELECT changes FROM audit_trail'));
  const secrets = [key, PASSWORD, ...one.data.recoveryCodes, ...two.data.recoveryCodes];
  check(/Two-step sign-in/.test(everything) && /Recovery codes/.test(everything) && secrets.every((s) => !everything.includes(s)), 'both are audited, and no key, code or password is in the trail');
}

// ---- the screens -------------------------------------------------------------------------------------------------

async function open(browser, { viewport, theme, username = 'accountant' }) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  await context.addInitScript((t) => {
    if (!window.localStorage.getItem('ledger-theme')) window.localStorage.setItem('ledger-theme', t);
  }, theme);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await twoStep.signIn(page, BASE, who(username));
  return { context, page, errors };
}

const dialogOf = (page) => page.locator('#overlay-root [role="dialog"]').last();
const noSideScroll = (page) => page.evaluate(() => {
  const box = document.getElementById('app-main');
  return document.documentElement.scrollWidth <= window.innerWidth && box.scrollWidth <= box.clientWidth;
});
async function shot(page, name, { full = false } = {}) {
  if (!SHOTS) return;
  // let a dialog finish rising and a toast go
  await page.waitForTimeout(400);
  if (full) {
    const size = page.viewportSize();
    const height = await page.evaluate(() => {
      const box = document.getElementById('page');
      return box ? window.innerHeight + box.scrollHeight - box.clientHeight : window.innerHeight;
    });
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    await page.setViewportSize(size);
    return;
  }
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}
const noToasts = (page) => page.evaluate(() => { const r = document.getElementById('toast-root'); if (r) r.replaceChildren(); });
const toasted = (page, text) => page.locator('#toast-root').getByText(text, { exact: true }).waitFor();

async function toProfile(page, phone) {
  if (phone) await page.locator('#phone-header button').last().click();
  else await page.locator('#rail').getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'My Profile' }).waitFor();
}

async function screens(browser, pics, viewport, theme) {
  const phone = viewport.width < 700;
  const where = `${phone ? 'phone' : 'desktop'}-${theme}`;
  console.log(`\nThe page, ${where}`);
  await rows("UPDATE users SET photo_file = NULL, email = 'accountant@example.test', phone = '08000000002' WHERE username = 'accountant'");
  await rows('UPDATE user_sessions SET ended_at = NOW() WHERE ended_at IS NULL');
  const second = await signIn('accountant', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1' });
  await signIn('accountant', { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Edg/130.0' });
  const person = await open(browser, { viewport, theme });
  const { page } = person;

  await toProfile(page, phone);
  await shot(page, `01-account-menu-${where}`);
  await page.getByRole('menuitem', { name: 'My Profile' }).click();
  await page.locator('[data-session="current"]').first().waitFor({ state: 'attached' });
  check((await page.locator('#app-main h1').innerText()) === 'My Profile', 'the account menu opens My Profile');
  check(await noSideScroll(page), 'no sideways scroll');
  const panels = await page.locator('#app-main [data-panel] h2').allInnerTexts();
  check(panels.join('|') === 'My Contact Details|My Member Record|Sign-In and Security|Light or Dark|Where I Am Signed In', 'its panels', panels.join('|'));
  check((await page.locator('#app-main [data-panel="member"]').innerText()).includes('No member is linked to this account.'), 'an account of no member says so');
  check((await page.locator('[data-panel="photo"]').innerText()).includes('accountant') && (await page.locator('[data-panel="photo"] img').count()) === 0, 'initials while there is no photo');
  await shot(page, `02-profile-${where}`, { full: true });

  // the photo
  await page.getByRole('button', { name: 'Upload Photo' }).click();
  await shot(page, `03-upload-${where}`);
  const file = page.locator('#overlay-root input[type="file"]');
  await file.setInputFiles({ name: 'scanned-form.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a form') });
  await dialogOf(page).getByRole('alert').getByText('scanned-form.pdf is not a picture. Choose a JPG, PNG or WebP.').waitFor();
  check(true, 'a file that is not a picture is said to be so');
  await file.setInputFiles({ name: 'drawing.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
  await dialogOf(page).getByRole('alert').getByText('drawing.jpg is not a picture. Choose a JPG, PNG or WebP.').waitFor();
  check(true, 'whatever its name says');
  await shot(page, `04-upload-refused-${where}`);
  const source = phone ? { name: 'me.webp', mimeType: 'image/webp', buffer: pics.webp } : { name: 'me.png', mimeType: 'image/png', buffer: pics.camera };
  await file.setInputFiles(source);
  const area = dialogOf(page).locator('[data-crop]');
  await area.waitFor();
  const placed = () => area.locator('img').evaluate((img) => [img.style.left, img.style.top, img.style.width].map(parseFloat));
  const start = await placed();
  await area.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const moved = await placed();
  check(moved[0] > start[0] && moved[1] > start[1], 'the arrow keys move the picture', `${start} ${moved}`);
  await page.waitForTimeout(350);
  const box = await area.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 900, box.y + box.height / 2 + 900, { steps: 3 });
  await page.mouse.up();
  const dragged = await placed();
  check(Math.abs(dragged[0]) < 0.5 && Math.abs(dragged[1]) < 0.5, 'dragging stops where the picture still covers the circle', `${dragged}`);
  await dialogOf(page).locator('input[type="range"]').fill('2');
  check((await placed())[2] > start[2], 'Zoom makes it larger');
  await shot(page, `05-crop-${where}`);
  await dialogOf(page).getByRole('button', { name: 'Use Photo' }).click();
  await toasted(page, 'Photo saved.');
  const address = `/api/profile/photos/${(await account('accountant')).photo_file}`;
  const shown = () => page.evaluate((src) => Array.from(document.querySelectorAll(`img[src="${src}"]`)).filter((i) => i.offsetParent && i.complete && i.naturalWidth === 512).length, address);
  await page.waitForFunction((src) => Array.from(document.querySelectorAll(`img[src="${src}"]`)).every((i) => i.complete), address);
  check((await shown()) === 2, 'the photo shows on the page and in the account button, 512 pixels square', `${await shown()}`);
  await noToasts(page);
  await shot(page, `06-photo-saved-${where}`);

  // light or dark, from the page
  const other = theme === 'dark' ? 'Light' : 'Dark';
  await page.locator('[data-panel="appearance"]').getByRole('button', { name: other }).click();
  const now = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  check(now === other.toLowerCase() && (await page.locator(`[data-mode="${now}"]`).getAttribute('aria-pressed')) === 'true', `the page switches to ${other.toLowerCase()}`);
  await page.locator(`[data-mode="${theme}"]`).click();

  // contact details
  await page.locator('#app-main input[name="email"]').fill('ibrahim@example.test');
  await page.locator('[data-panel="contact"]').getByRole('button', { name: 'Save' }).click();
  await dialogOf(page).getByText('Change the e-mail of this account to ibrahim@example.test.', { exact: false }).waitFor();
  await shot(page, `07-confirm-email-${where}`);
  await dialogOf(page).locator('input[name="password"]').fill(PASSWORD);
  await dialogOf(page).getByRole('button', { name: 'Change E-mail' }).click();
  await toasted(page, 'Saved.');
  check((await account('accountant')).email === 'ibrahim@example.test', 'a changed e-mail is confirmed, then saved');
  await noToasts(page);

  // two-step sign-in
  await page.getByRole('button', { name: 'Set Up Again' }).click();
  await dialogOf(page).locator('input[name="password"]').fill(PASSWORD);
  await dialogOf(page).getByRole('button', { name: 'Continue' }).click();
  await dialogOf(page).locator('[data-key]').waitFor();
  const key = (await dialogOf(page).locator('[data-key]').innerText()).replace(/\s+/g, '');
  await shot(page, `08-two-step-${where}`);
  await dialogOf(page).getByRole('button', { name: 'Turn On' }).click();
  await dialogOf(page).getByText('Enter the 6 digits from the app.').waitFor();
  await dialogOf(page).locator('input[name="code"]').fill(twoStep.codeFor(key));
  await dialogOf(page).getByRole('button', { name: 'Turn On' }).click();
  await toasted(page, 'Two-step sign-in is set up on your new phone.');
  check(true, 'two-step sign-in is set up again from the page');
  await noToasts(page);

  // recovery codes
  await page.getByRole('button', { name: 'Make New Codes' }).click();
  await dialogOf(page).locator('input[name="password"]').fill(PASSWORD);
  await dialogOf(page).getByRole('button', { name: 'Make New Codes' }).click();
  await dialogOf(page).locator('[data-codes]').waitFor();
  await page.keyboard.press('Escape');
  check((await dialogOf(page).locator('[data-codes] li').count()) === 10, 'ten codes show, and Esc does not lose them');
  await shot(page, `09-recovery-codes-${where}`);
  await dialogOf(page).getByRole('button', { name: 'I Have Saved Them' }).click();
  await page.getByText('10 of 10 not used.', { exact: false }).waitFor();
  await noToasts(page);

  // where I am signed in
  const list = page.locator('[data-panel="sessions"]');
  const visible = (state) => list.locator(`[data-session="${state}"]:visible`);
  check((await visible('current').count()) === 1 && (await visible('other').count()) === 2, 'three sessions are listed');
  await list.scrollIntoViewIfNeeded();
  await shot(page, `10-sessions-${where}`);
  await visible('other').filter({ hasText: 'Safari on iPhone' }).getByRole('button', { name: 'Sign Out' }).click();
  await shot(page, `11-sign-out-one-${where}`);
  await dialogOf(page).getByRole('button', { name: 'Sign Out' }).click();
  await toasted(page, 'Signed out on that device.');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('[data-session="other"]')).filter((n) => n.offsetParent).length === 1);
  check((await second.get('/api/auth/me')).status === 401, 'that device is signed out');
  await noToasts(page);
  await list.getByRole('button', { name: 'Sign Out All Others' }).click();
  await dialogOf(page).getByRole('button', { name: 'Sign Out' }).click();
  await toasted(page, 'Signed out on every other device.');
  await page.waitForFunction(() => !document.querySelector('[data-session="other"]'));
  check(await list.getByRole('button', { name: 'Sign Out All Others' }).isHidden(), 'and then the others, leaving this one');
  await noToasts(page);

  // the lock screen shows the photo
  await toProfile(page, phone);
  await page.getByRole('menuitem', { name: 'Lock Screen' }).click();
  const face = page.locator('#lock-card img');
  await face.waitFor();
  await page.waitForFunction(() => { const i = document.querySelector('#lock-card img'); return i && i.complete && i.naturalWidth > 0; });
  check(true, 'the lock screen shows the photo while locked');
  await shot(page, `12-lock-screen-${where}`);
  await page.fill('#lock-pass', PASSWORD);
  await page.locator('#lock-card button[type="submit"]').click();
  await page.locator('#lock-pass').waitFor({ state: 'hidden' });

  if (!phone) {
    await page.keyboard.press('Control+h');
    const panel = page.locator('[data-guide-panel]');
    await panel.getByText('Your Profile Page', { exact: false }).first().waitFor();
    check(true, 'Ctrl+H opens the guide at My Profile');
    await shot(page, `13-guide-panel-${where}`);
    await page.keyboard.press('Escape');
  }

  // removing it
  await page.getByRole('button', { name: 'Remove Photo' }).click();
  await shot(page, `14-remove-photo-${where}`);
  await dialogOf(page).getByRole('button', { name: 'Remove' }).click();
  await toasted(page, 'Photo removed.');
  check((await page.locator(`img[src="${address}"]`).count()) === 0 && !(await account('accountant')).photo_file, 'removing it brings the initials back');
  await noToasts(page);

  check(!person.errors.length, 'no browser errors', person.errors.join(' | '));
  await person.context.close();
}

/** The photo where other people see it: Users and the audit trail. */
async function elsewhere(browser, pics, viewport, theme) {
  const phone = viewport.width < 700;
  const where = `${phone ? 'phone' : 'desktop'}-${theme}`;
  console.log(`\nUsers and the audit trail, ${where}`);
  const ada = await signIn('accountant');
  const address = (await ada.upload(pics.jpeg)).data.photo;
  const person = await open(browser, { viewport, theme, username: 'admin' });
  const { page } = person;
  const seen = async () => {
    const img = page.locator(`#app-main img[src="${address}"]:visible`).first();
    await img.waitFor();
    await page.waitForFunction((src) => Array.from(document.querySelectorAll(`#app-main img[src="${src}"]`)).every((i) => i.complete && i.naturalWidth > 0), address);
    return true;
  };
  await page.goto(`${BASE}/app.html#admin/users`);
  check(await seen(), 'Users shows the photo beside the name');
  check(await noSideScroll(page), 'no sideways scroll');
  await shot(page, `15-users-${where}`);
  await page.goto(`${BASE}/app.html#admin/audit`);
  check(await seen(), 'the audit trail shows it beside who did it');
  check(await noSideScroll(page), 'no sideways scroll');
  await shot(page, `16-audit-${where}`);
  check(!person.errors.length, 'no browser errors', person.errors.join(' | '));
  await person.context.close();
}

async function main() {
  let browser = null;
  try {
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    await drop();
    await asServer((c) => c.query(`CREATE DATABASE \`${DATABASE}\``));
    node(['migrate.js', 'up']);
    node(['migrate.js', 'seed']);
    await serve();
    browser = await chromium.launch();
    const pics = await pictures(browser);

    const { photo } = await photos(browser, pics);
    await backupHolds(photo);
    await contact();
    await sessions();
    await twoStepAgain();
    for (const [viewport, theme] of [[DESKTOP, 'light'], [DESKTOP, 'dark'], [PHONE, 'light'], [PHONE, 'dark']]) {
      await screens(browser, pics, viewport, theme);
      await elsewhere(browser, pics, viewport, theme);
    }
  } catch (err) {
    check(false, 'the walk-through runs to its end', err.stack || err.message);
  } finally {
    if (browser) await browser.close();
    for (const c of contexts) await c.dispose().catch(() => {});
    if (server) server.kill('SIGKILL');
    await twoStep.close();
    await drop().catch((err) => check(false, 'its databases are dropped again', err.message));
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  const seconds = (Date.now() - STARTED) / 1000;
  check(seconds <= LIMIT_SECONDS, `the walk-through runs within ${LIMIT_SECONDS / 60} minutes`, `${seconds.toFixed(1)} s`);
  console.log(`\n${passes} passed, ${failures} failed`);
  console.log(`Total time: ${seconds.toFixed(1)} s`);
  process.exit(failures ? 1 : 0);
}

// stopped from outside (a time limit, Ctrl C): the server it started goes too
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (server) server.kill('SIGKILL');
    process.exit(1);
  });
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
