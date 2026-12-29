'use strict';

/* The keys and passwords of a rehearsal: made here, by chance, the first time, kept in its own folder and gone with it. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { dir } = require('./settings');

const chance = () => crypto.randomBytes(32).toString('hex');

function secrets() {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'secrets.json');
  if (!fs.existsSync(file)) {
    const website = crypto.generateKeyPairSync('x25519', { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    fs.writeFileSync(file, JSON.stringify({ jwt: chance(), mfa: chance(), database: chance(), people: chance(), reader: chance(), website }), { mode: 0o600 });
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

module.exports = { secrets };
