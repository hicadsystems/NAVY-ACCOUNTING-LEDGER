'use strict';

/*
 * AES-256-GCM: the ONLY code that encrypts and decrypts with the encryption key (the key itself comes from
 * key-provider.js). Used for the two-step sign-in secrets; a later package that must keep a value secret uses it too.
 *
 *   encrypt(plaintext)  -> { keyVersion, iv, tag, ciphertext }   (iv 12 bytes, tag 16 bytes, Buffers)
 *   decrypt({ keyVersion, iv, tag, ciphertext })  -> the plaintext (a string)
 *
 * The nightly backup is encrypted here too, as a stream, with BACKUP_KEY: a key of its own, never the encryption key
 * (a backup key equal to an encryption key is refused, so a stolen backup never carries what opens its secrets).
 *   backupCipher(key)              -> { iv, cipher }   (cipher: a Transform; cipher.getAuthTag() after it ends)
 *   backupDecipher(key, iv, tag)   -> a Transform that fails at its end if anything was changed
 *
 * Every encryption has a fresh random IV. A changed ciphertext, tag or IV fails to decrypt (GCM authenticates
 * it); the error says only that the value could not be decrypted. Plaintext is never logged.
 */
const crypto = require('crypto');
const keyProvider = require('./key-provider');

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

function encrypt(plaintext) {
  if (typeof plaintext !== 'string') throw new TypeError('encrypt() takes a string.');
  const keyVersion = keyProvider.currentVersion();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, keyProvider.getKey(keyVersion), iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return { keyVersion, iv, tag: cipher.getAuthTag(), ciphertext };
}

function decrypt({ keyVersion, iv, tag, ciphertext }) {
  const asBuffer = (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v || []));
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, keyProvider.getKey(keyVersion), asBuffer(iv), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(asBuffer(tag));
    return Buffer.concat([decipher.update(asBuffer(ciphertext)), decipher.final()]).toString('utf8');
  } catch (_) {
    throw new Error('The value could not be decrypted (wrong key version, or the stored value was changed).');
  }
}

/** The backup key must be 32 bytes and must not be an encryption key. */
function checkBackupKey(key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('BACKUP_KEY must be 64 hex characters (32 bytes).');
  let used = [];
  try { used = keyProvider.describeSource().versions.map((v) => keyProvider.getKey(v)); } catch (_) { used = []; }
  if (used.some((k) => crypto.timingSafeEqual(k, key))) {
    throw new Error('BACKUP_KEY is the encryption key. A backup must have a key of its own: make a new one.');
  }
}

function backupCipher(key) {
  checkBackupKey(key);
  const iv = crypto.randomBytes(IV_BYTES);
  return { iv, cipher: crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES }) };
}

function backupDecipher(key, iv, tag) {
  checkBackupKey(key);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return decipher;
}

module.exports = { encrypt, decrypt, backupCipher, backupDecipher, IV_BYTES, TAG_BYTES };
