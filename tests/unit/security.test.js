'use strict';

// keys made for this run; set before anything reads .env (which never overrides what is set)
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ENCRYPTION_KEY_FILE = '';
process.env.ENCRYPTION_KEY_CURRENT = '2';
process.env.ENCRYPTION_KEY_1 = crypto.randomBytes(32).toString('hex');
process.env.ENCRYPTION_KEY_2 = crypto.randomBytes(32).toString('hex');

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PassThrough } = require('stream');
const aesGcm = require('../../src/shared/crypto/aes-gcm');
const { tarWriter, readEntries, splitName } = require('../../src/shared/backup/tar');
const backup = require('../../src/shared/backup');
const { requestHeaderCheck, trustLoopbackProxy } = require('../../src/middleware/protect');
const { requireConfirmed } = require('../../src/middleware/auth');
const accessRules = require('../../src/modules/access/access.rules');

test('a value is encrypted under the current key, with a fresh IV, and comes back', () => {
  const a = aesGcm.encrypt('JBSWY3DPEHPK3PXP');
  const b = aesGcm.encrypt('JBSWY3DPEHPK3PXP');
  assert.equal(a.keyVersion, 2);
  assert.ok(!a.iv.equals(b.iv) && !a.ciphertext.equals(b.ciphertext));
  assert.ok(!a.ciphertext.toString('utf8').includes('JBSWY3DP'));
  assert.equal(aesGcm.decrypt(a), 'JBSWY3DPEHPK3PXP');
});

test('a changed byte, tag or key version does not decrypt', () => {
  const box = aesGcm.encrypt('secret');
  const flip = (buf) => { const out = Buffer.from(buf); out[0] ^= 1; return out; };
  for (const bad of [{ ciphertext: flip(box.ciphertext) }, { tag: flip(box.tag) }, { iv: flip(box.iv) }, { keyVersion: 1 }, { keyVersion: 9 }]) {
    assert.throws(() => aesGcm.decrypt({ ...box, ...bad }), /could not be decrypted/);
  }
});

test('the backup key may not be an encryption key', () => {
  assert.throws(() => aesGcm.backupCipher(Buffer.from(process.env.ENCRYPTION_KEY_1, 'hex')), /of its own/);
  assert.throws(() => aesGcm.backupCipher(crypto.randomBytes(16)), /64 hex/);
  assert.ok(aesGcm.backupCipher(crypto.randomBytes(32)).cipher);
});

test('the archive holds its files under short and long names, and refuses a path that climbs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-tar-'));
  try {
    const long = `uploads/${'f'.repeat(90)}/${'n'.repeat(60)}.pdf`;
    const stream = new PassThrough();
    const file = path.join(dir, 'a.tar');
    const out = fs.createWriteStream(file);
    stream.pipe(out);
    const tar = tarWriter(stream);
    await tar.addBuffer('manifest.json', Buffer.from('{}'));
    await tar.addBuffer(long, Buffer.from('letter'));
    await tar.finish();
    stream.end();
    await new Promise((resolve) => out.on('close', resolve));
    assert.deepEqual(readEntries(file).map((e) => [e.name, e.size]), [['manifest.json', 2], [long, 6]]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  for (const bad of ['../x', 'uploads/../../etc/passwd', '/etc/passwd', 'a//b', '', 'x'.repeat(101)]) {
    assert.throws(() => splitName(bad), /cannot hold/, bad);
  }
});

test('only the backups older than the keep days are removed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-prune-'));
  try {
    const now = new Date('2026-12-28T02:00:00Z');
    const days = (n) => backup.fileName(new Date(now.getTime() - n * 86400000));
    for (const name of [days(1), days(13), days(15), 'notes.txt']) fs.writeFileSync(path.join(dir, name), 'x');
    assert.deepEqual(backup.prune(dir, 14, now), [days(15)]);
    assert.deepEqual(fs.readdirSync(dir).sort(), [days(1), days(13), 'notes.txt'].sort());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const run = (middleware, req) => new Promise((resolve) => {
  const res = { set() {} };
  middleware(req, res, (err) => resolve(err ? err.code : 'passed'));
});

test('a change without the app’s request header is refused; a read is not', async () => {
  const req = (method, header) => ({ method, get: () => header });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(await run(requestHeaderCheck, req(method, undefined)), 'REQUEST_NOT_ALLOWED');
    assert.equal(await run(requestHeaderCheck, req(method, 'XMLHttpRequest')), 'REQUEST_NOT_ALLOWED');
    assert.equal(await run(requestHeaderCheck, req(method, 'navy-ledger')), 'passed');
  }
  assert.equal(await run(requestHeaderCheck, req('GET', undefined)), 'passed');
});

test('only a proxy on this machine is believed about where a request comes from', () => {
  const express = require('express');
  const app = express();
  trustLoopbackProxy(app);
  const trusts = app.get('trust proxy fn');
  assert.ok(trusts('127.0.0.1', 0) && trusts('::1', 0) && trusts(undefined, 0));
  assert.ok(!trusts('10.0.0.5', 0) && !trusts('203.0.113.4', 0) && !trusts('192.168.1.1', 0));
});

test('a sensitive action needs a confirmation no older than its minutes', async () => {
  const guard = requireConfirmed(5);
  const req = (ago) => ({ user: { confirmedSecondsAgo: ago } });
  assert.equal(await run(guard, req(0)), 'passed');
  assert.equal(await run(guard, req(299)), 'passed');
  for (const ago of [300, 3600, null, undefined, -10]) assert.equal(await run(guard, req(ago)), 'REAUTH_REQUIRED', String(ago));
});

test('a person reaches no role or account that holds more than their own', () => {
  const holder = { fullAccess: false, privileges: new Set(['admin.users:view', 'admin.users:edit']) };
  const own = [{ screen: 'admin.users', action: 'view' }];
  const more = [...own, { screen: 'tables.rank', action: 'add' }];
  assert.deepEqual(accessRules.missing(holder, more), [{ screen: 'tables.rank', action: 'add' }]);
  assert.ok(accessRules.withinReach(holder, false, own));
  assert.ok(!accessRules.withinReach(holder, false, more));
  // the Administrator role is out of reach whatever its grants say, and nobody signed in is within none
  assert.ok(!accessRules.withinReach(holder, true, own));
  assert.ok(!accessRules.withinReach(null, false, []));
  const admin = { fullAccess: true, privileges: new Set() };
  assert.ok(accessRules.withinReach(admin, true, more));
  assert.deepEqual(accessRules.missing(admin, more), []);
});
