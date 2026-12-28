#!/usr/bin/env node
'use strict';

/*
 * npm run key:generate: writes a new encryption key file where ENCRYPTION_KEY_FILE points (default
 * storage/keys/encryption.key.json), readable by this user only. It never overwrites a key: everything the key
 * encrypted would be lost with it. The key is never printed.
 *
 *   npm run key:generate
 *   npm run key:generate -- --if-missing       says nothing is to do when the file is there (start-up scripts)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../src/config');

const file = config.encryption.keyFile || path.join(config.rootDir, 'storage', 'keys', 'encryption.key.json');
const shown = path.relative(config.rootDir, file) || file;

if (fs.existsSync(file)) {
  if (process.argv.includes('--if-missing')) process.exit(0);
  console.error(`key:generate: ${shown} exists. A key is never overwritten: what it encrypted could not be read again.`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
const body = { current: 1, keys: { 1: crypto.randomBytes(32).toString('hex') }, createdAt: new Date().toISOString() };
fs.writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
console.log(`Encryption key written to ${shown}.`);
if (!config.encryption.keyFile) console.log(`Add to .env:  ENCRYPTION_KEY_FILE=./${shown.split(path.sep).join('/')}`);
console.log('Keep an offline copy with the key custodians (docs/runbooks/keys-mail-and-backups.md). Never commit it.');
