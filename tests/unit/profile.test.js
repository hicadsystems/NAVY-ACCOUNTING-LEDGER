'use strict';

// keys and a folder made for this run; set before anything reads .env (which never overrides what is set)
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-profile-'));
process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIR = dir;
process.env.ENCRYPTION_KEY_FILE = '';
process.env.ENCRYPTION_KEY_CURRENT = '1';
process.env.ENCRYPTION_KEY_1 = crypto.randomBytes(32).toString('hex');

const test = require('node:test');
const assert = require('node:assert/strict');
const otp = require('otplib');
const db = require('../../src/db');
const mail = require('../../src/shared/mail');
const { photoUrl } = require('../../src/shared/account-photo');
const aesGcm = require('../../src/shared/crypto/aes-gcm');
const authRepo = require('../../src/modules/auth/auth.repo');
const repo = require('../../src/modules/profile/profile.repo');
const photo = require('../../src/modules/profile/profile.photo');
const service = require('../../src/modules/profile/profile.service');
const { deviceName } = require('../../src/modules/profile/profile.device');
const { cleanJpeg } = require('../../src/modules/profile/profile.jpeg');
const { jpeg, PRIVATE } = require('../fixtures/jpeg');

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

// ---- the picture check ----

test('only a whole, square JPEG of a sensible size is a picture', () => {
  assert.deepEqual(photo.readPhoto(jpeg(512, 512)), { side: 512, data: jpeg(512, 512) });
  const png = Buffer.from('89504e470d0a1a0a0000000d494844520000020000000200', 'hex');
  const refused = {
    png,
    svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"/>'),
    gif: Buffer.from('GIF89a'),
    webp: Buffer.from('RIFF0000WEBPVP8 '),
    html: Buffer.from('<!doctype html><script>alert(1)</script>'),
    'start of a JPEG only': Buffer.from([0xff, 0xd8, 0xff]),
    'a page after the JPEG mark': Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('<svg onload=alert(1)>'), Buffer.from([0xff, 0xd9])]),
    'not square': jpeg(512, 400),
    'too small': jpeg(32, 32),
    'too wide': jpeg(4000, 4000),
    'cut short': jpeg(512, 512).subarray(0, 20),
    'something after its end': jpeg(512, 512, { tail: Buffer.from('<script>') }),
    'over 5 MB': Buffer.concat([jpeg(512, 512).subarray(0, -2), Buffer.alloc(photo.MAX_BYTES), Buffer.from([0xff, 0xd9])]),
    nothing: Buffer.alloc(0),
    'no file': undefined,
  };
  for (const [what, buffer] of Object.entries(refused)) {
    assert.throws(() => photo.readPhoto(buffer), (err) => err.code === 'INVALID_PHOTO' && err.status === 422, what);
  }
});

// ---- what is stored has no metadata ----

/** The markers of a JPEG's segments, in order, the scans' picture data passed over. */
function markers(buf) {
  const out = [];
  for (let i = 2; i + 1 < buf.length;) {
    if (buf[i] !== 0xff || buf[i + 1] === 0x00 || (buf[i + 1] >= 0xd0 && buf[i + 1] <= 0xd7) || buf[i + 1] === 0xff) { i += 1; continue; }
    out.push(buf[i + 1]);
    if (buf[i + 1] === 0xd9) break;
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return out;
}

test('location, XMP, comments and thumbnails are dropped, and the picture is left as it was', () => {
  for (const options of [{}, { progressive: true }, { restart: 32 }, { adobe: true }]) {
    const sent = jpeg(128, 128, { ...options, extras: true });
    for (const word of PRIVATE) assert.ok(sent.includes(word), `the test picture holds ${word}`);
    const { data } = photo.readPhoto(sent);
    for (const word of PRIVATE) assert.ok(!data.includes(word), `${word} is gone`);
    // byte for byte the picture made without any of it: nothing the picture needs was touched
    assert.deepEqual(data, jpeg(128, 128, options), JSON.stringify(options));
    assert.ok(markers(data).every((m) => m !== 0xfe && (m < 0xe0 || m === 0xe0 || m === 0xee)), 'no APPn but JFIF and Adobe, no comment');
  }
  assert.deepEqual(markers(photo.readPhoto(jpeg(128, 128, { progressive: true, extras: true })).data),
    [0xe0, 0xdb, 0xc2, 0xc4, 0xc4, 0xda, 0xda, 0xd9], 'both scans stay, nothing between them');
});

test('a damaged picture is refused', () => {
  // without the extras: the thumbnail inside them has markers of its own, and these cases mean the picture's
  const good = jpeg(128, 128);
  assert.ok(cleanJpeg(good), 'whole, it is accepted');
  const at = (marker) => good.indexOf(Buffer.from([0xff, marker]));
  const changed = (offset, ...values) => { const b = Buffer.from(good); Buffer.from(values).copy(b, offset); return b; };
  const without = (marker) => Buffer.concat([good.subarray(0, at(marker)), good.subarray(at(marker) + 2 + good.readUInt16BE(at(marker) + 2))]);
  const twice = Buffer.concat([good.subarray(0, at(0xc0)), good.subarray(at(0xc0), at(0xc0) + 13), good.subarray(at(0xc0))]);
  const damaged = {
    'no end': good.subarray(0, -2),
    'cut inside a segment': Buffer.concat([good.subarray(0, at(0xdb) + 10), Buffer.from([0xff, 0xd9])]),
    'a length past the end': changed(at(0xdb) + 2, 0xff, 0xf0),
    'a length of nothing': changed(at(0xdb) + 2, 0x00, 0x01),
    'bytes between two segments': Buffer.concat([good.subarray(0, at(0xdb)), Buffer.from('junk'), good.subarray(at(0xdb))]),
    'a marker that means nothing': changed(at(0xdb) + 1, 0x42),
    'a frame no browser draws': changed(at(0xc0) + 1, 0xc9),
    'two frames': twice,
    'no frame': without(0xc0),
    'no quantisation table': without(0xdb),
    'no picture data': Buffer.concat([good.subarray(0, at(0xda) + 10), Buffer.from([0xff, 0xd9])]),
    'no scan': Buffer.concat([good.subarray(0, at(0xda)), Buffer.from([0xff, 0xd9])]),
  };
  for (const [what, buffer] of Object.entries(damaged)) {
    assert.equal(cleanJpeg(buffer), null, what);
    assert.throws(() => photo.readPhoto(buffer), { code: 'INVALID_PHOTO', status: 422 }, what);
  }
});

test('a picture is stored under a random name, and no other name is a path', async () => {
  const name = await photo.write(jpeg(128, 128));
  assert.match(name, /^[a-f0-9]{32}\.jpg$/);
  assert.equal(photo.pathOf(name), path.join(dir, 'photos', name));
  assert.equal(photoUrl({ photo_file: name }), `/api/profile/photos/${name}`);
  assert.equal(photoUrl({ photo_file: null }), null);
  for (const bad of ['../../.env', `../photos/${name}`, 'a.jpg', `${name}.svg`, '', null]) {
    assert.equal(photo.pathOf(bad), null, String(bad));
    assert.equal(photoUrl({ photo_file: bad }), null, String(bad));
  }
  await photo.remove(name);
  assert.ok(!fs.existsSync(path.join(dir, 'photos', name)));
});

// ---- the service, on a stand-in for the database ----

const actor = (user) => ({ userId: user.id, username: user.username, ip: '127.0.0.1', userAgent: 'test' });
const ada = { id: 1, username: 'ada', sessionId: 'a'.repeat(32) };
const ben = { id: 2, username: 'ben', sessionId: 'b'.repeat(32) };

/** Two accounts with their sessions; every write is noted. */
function fakeStore(t) {
  const accounts = new Map([
    [1, { id: 1, username: 'ada', full_name: 'Ada Obi', phone: null, email: 'ada@old.example', photo_file: null, codes_left: 7 }],
    [2, { id: 2, username: 'ben', full_name: 'Ben Ade', phone: null, email: 'ben@old.example', photo_file: null, codes_left: 10 }],
  ]);
  const sessions = [
    { id: ada.sessionId, userId: 1, user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0' },
    { id: 'c'.repeat(32), userId: 1, user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Safari/605.1' },
    { id: ben.sessionId, userId: 2, user_agent: 'Mozilla/5.0 (Macintosh) Firefox/130.0' },
  ];
  const writes = [];
  const audited = [];
  const sent = [];
  t.mock.method(db, 'transaction', async (work) => work({
    connection: {},
    query: async (sql, params) => {
      audited.push({ action: params[2], recordId: params[4], changes: params[5] ? JSON.parse(params[5]) : null });
      return { insertId: audited.length };
    },
  }));
  t.mock.method(mail, 'send', async (message) => { sent.push(message); return { delivered: true }; });
  t.mock.method(authRepo, 'lockUser', async () => {});
  t.mock.method(authRepo, 'replaceRecoveryCodes', async (userId, hashes) => { writes.push(['codes', userId, hashes]); });
  t.mock.method(repo, 'findAccount', async (userId) => ({ ...accounts.get(userId) }));
  t.mock.method(repo, 'updateContact', async (userId, next) => { writes.push(['contact', userId, next]); Object.assign(accounts.get(userId), next); });
  t.mock.method(repo, 'setPhoto', async (userId, name) => { writes.push(['photo', userId, name]); accounts.get(userId).photo_file = name; });
  t.mock.method(repo, 'findPhotoOwner', async (name) => [...accounts.values()].find((a) => a.photo_file === name)?.id ?? null);
  t.mock.method(repo, 'lockOpenSessions', async (userId) => sessions.filter((s) => s.userId === userId));
  t.mock.method(repo, 'endSession', async (userId, sessionId) => { writes.push(['end', userId, sessionId]); return 1; });
  return { accounts, sessions, writes, audited, sent };
}

test('a changed e-mail needs Confirm It Is You, is audited, and the OLD address is told', async (t) => {
  const store = fakeStore(t);
  const body = { email: 'ada@new.example', phone: '' };
  await assert.rejects(service.saveContact(ada, actor(ada), body), { code: 'REAUTH_REQUIRED', status: 403 });
  assert.deepEqual([store.writes, store.audited, store.sent], [[], [], []]);

  await service.saveContact(ada, actor(ada), body, { confirmed: true });
  assert.deepEqual(store.writes, [['contact', 1, { phone: null, email: 'ada@new.example' }]]);
  assert.deepEqual(store.audited, [{ action: 'UPDATE', recordId: 'ada', changes: [{ field: 'email', from: 'ada@old.example', to: 'ada@new.example' }] }]);
  assert.equal(store.sent.length, 1);
  assert.equal(store.sent[0].to, 'ada@old.example');
  assert.ok(!`${store.sent[0].text}${store.sent[0].html}`.includes('ada@new.example'), 'the notice does not give the new address away');
});

test('a phone number alone needs no confirmation; name, user name, role and id are never read', async (t) => {
  const store = fakeStore(t);
  await service.saveContact(ada, actor(ada), {
    phone: '+234 800 000 0000', email: 'ada@old.example', id: 2, userId: 2, fullName: 'Someone Else', username: 'ben', roleId: 1,
  });
  assert.deepEqual(store.writes, [['contact', 1, { phone: '+234 800 000 0000', email: 'ada@old.example' }]]);
  assert.equal(store.sent.length, 0);
  assert.equal(store.accounts.get(2).email, 'ben@old.example');
  await assert.rejects(service.saveContact(ada, actor(ada), { phone: 'call me', email: 'nobody' }, { confirmed: true }),
    (err) => err.code === 'VALIDATION_ERROR' && !!err.fields.phone && !!err.fields.email);
});

test('only one’s own open session can be signed out, however the reference is guessed', async (t) => {
  const store = fakeStore(t);
  const theirs = service.sessionRef(ben.sessionId);
  for (const ref of [theirs, ben.sessionId, 'c'.repeat(32), '1', '']) {
    await assert.rejects(service.endSession(ada, actor(ada), ref), { code: 'SESSION_NOT_FOUND', status: 404 }, ref);
  }
  await assert.rejects(service.endSession(ada, actor(ada), service.sessionRef(ada.sessionId)), { code: 'CURRENT_SESSION' });
  assert.deepEqual(store.writes, []);
  assert.ok(!service.sessionRef(ada.sessionId).includes(ada.sessionId.slice(0, 8)));

  await service.endSession(ada, actor(ada), service.sessionRef('c'.repeat(32)));
  assert.deepEqual(store.writes, [['end', 1, 'c'.repeat(32)]]);
  assert.equal(store.audited[0].action, 'SIGN OUT');
  assert.match(store.audited[0].changes[0].to, /Safari on iPhone/);

  store.writes.length = 0;
  assert.deepEqual(await service.endOtherSessions(ben, actor(ben)), { ended: 0 });
  assert.deepEqual(await service.endOtherSessions(ada, actor(ada)), { ended: 1 });
  assert.deepEqual(store.writes, [['end', 1, 'c'.repeat(32)]]);
});

test('a photo is saved on one’s own account, the old file goes, and a locked session sees only its own', async (t) => {
  const store = fakeStore(t);
  const stored = (name) => fs.existsSync(path.join(dir, 'photos', name));
  const nameOf = (url) => url.split('/').pop();

  const first = nameOf((await service.savePhoto(ada, actor(ada), jpeg(256, 256, { extras: true }))).photo);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'photos', first)), jpeg(256, 256), 'what is stored has no metadata');
  const second = nameOf((await service.savePhoto(ada, actor(ada), jpeg(512, 512))).photo);
  assert.ok(!stored(first) && stored(second));
  const bens = nameOf((await service.savePhoto(ben, actor(ben), jpeg(512, 512))).photo);
  assert.ok(stored(second), 'another person’s upload leaves it');
  assert.ok(!JSON.stringify(store.audited).includes(second.slice(0, 32)), 'the trail holds no file name');

  await assert.rejects(service.savePhoto(ada, actor(ada), Buffer.from('<svg/>')), { code: 'INVALID_PHOTO' });
  assert.equal(store.accounts.get(1).photo_file, second);

  assert.equal(await service.photoFile(ada, bens), photo.pathOf(bens));
  const locked = { ...ada, locked: true, lockReason: 'idle' };
  assert.equal(await service.photoFile(locked, second), photo.pathOf(second));
  await assert.rejects(service.photoFile(locked, bens), { code: 'SESSION_LOCKED' });
  await assert.rejects(service.photoFile({ ...ada, setupStep: 'password' }, bens), { status: 403 });
  await assert.rejects(service.photoFile(ada, first), { status: 404 }, 'a replaced photo is not served');
  await assert.rejects(service.photoFile(ada, '../../.env'), { status: 404 });

  await service.removePhoto(ada, actor(ada));
  assert.ok(!stored(second) && stored(bens));
  await assert.rejects(service.removePhoto(ada, actor(ada)), { code: 'NO_PHOTO' });
});

test('the old authenticator key stays until the new one’s first code is entered', async (t) => {
  const store = fakeStore(t);
  let waiting = null;
  let adopted = null;
  t.mock.method(repo, 'setNextTotp', async (userId, sessionId, box) => { waiting = { userId, sessionId, box }; });
  t.mock.method(repo, 'findNextTotp', async (userId, sessionId) => (waiting && waiting.userId === userId && waiting.sessionId === sessionId
    ? { totp_key_version: waiting.box.keyVersion, totp_iv: waiting.box.iv, totp_tag: waiting.box.tag, totp_ciphertext: waiting.box.ciphertext }
    : null));
  t.mock.method(repo, 'adoptNextTotp', async (userId) => { adopted = userId; waiting = null; });

  const made = await service.startTwoStep(ada, actor(ada));
  assert.match(made.qr, /^data:image\/png;base64,/);
  const secret = made.key.replace(/ /g, '');
  assert.equal(aesGcm.decrypt(waiting.box), secret, 'kept encrypted');
  assert.ok(!JSON.stringify(store.audited).includes(secret));

  // another person, or another of one's own sessions, has nothing to confirm
  const code = otp.generateSync({ secret });
  await assert.rejects(service.confirmTwoStep(ben, actor(ben), { code }), { code: 'ENROLMENT_NOT_STARTED' });
  await assert.rejects(service.confirmTwoStep({ ...ada, sessionId: 'c'.repeat(32) }, actor(ada), { code }), { code: 'ENROLMENT_NOT_STARTED' });
  await assert.rejects(service.confirmTwoStep(ada, actor(ada), { code: code === '000000' ? '111111' : '000000' }), { code: 'INVALID_CODE' });
  assert.equal(adopted, null);

  await service.confirmTwoStep(ada, actor(ada), { code: otp.generateSync({ secret }) });
  assert.equal(adopted, 1);
});

test('new recovery codes replace one’s own, and only their hashes are kept', async (t) => {
  const store = fakeStore(t);
  const { recoveryCodes } = await service.newRecoveryCodes(ada, actor(ada));
  assert.equal(new Set(recoveryCodes).size, 10);
  const [[, userId, hashes]] = store.writes;
  assert.equal(userId, 1);
  assert.equal(hashes.length, 10);
  assert.ok(hashes.every((h) => h.startsWith('$2')));
  const trail = JSON.stringify(store.audited);
  assert.ok(recoveryCodes.every((c) => !trail.includes(c)));
  assert.match(trail, /7 not used/);
});

test('a session is named by its browser and system, not by the whole user agent', () => {
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0'), 'Edge on Windows');
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'), 'Chrome on Android');
  assert.equal(deviceName(null), 'Unknown Device');
});
