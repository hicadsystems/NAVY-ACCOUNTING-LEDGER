'use strict';

// The installed app (public/manifest.webmanifest).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('the app has an id of its own, so another Navy app on the same address is not taken for it', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.id, '/navy-accounting-ledger');
});
