'use strict';

process.env.NODE_ENV = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { compose } = require('../../src/shared/mail/layout');

const ROOT = path.resolve(__dirname, '..', '..');

test('a message has the NPF name, the rows, a plain text part, and nothing unescaped or linked', () => {
  const m = compose({
    subject: 'A <subject>\r\nBcc: someone@example.test',
    title: 'Posted',
    intro: 'A voucher was posted.',
    rows: [['Payee', '<img src=x onerror=alert(1)> & Sons'], ['Note', '']],
  });
  assert.ok(!/[\r\n]/.test(m.subject), 'a subject stays one line');
  for (const part of [m.text, m.html]) {
    assert.ok(part.includes('NIGERIAN NAVY NON-PROFIT FUNDS (NPF)'));
    assert.ok(part.includes('A voucher was posted.'));
    assert.ok(part.includes('N/A'));
  }
  assert.ok(!m.html.includes('<img') && m.html.includes('&lt;img'));
  assert.ok(m.html.includes('max-width:600px'));
  assert.ok(!/<a\s|href=|https?:/i.test(m.html), 'no link');
});

/** send() in a process of its own, so the environment it reads is the one given here. */
function send(env) {
  const code = `const mail = require('./src/shared/mail');
    mail.send({ to: 'a@example.test', ...mail.compose({ subject: 'S', intro: 'BODY-TEXT' }), attachments: [{ filename: 'r.txt', content: 'ATTACHED' }] })
      .then((r) => process.stdout.write('\\nRESULT ' + JSON.stringify(r)));`;
  const r = spawnSync(process.execPath, ['-e', code], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000 });
  const out = `${r.stdout}${r.stderr}`;
  return { out, result: JSON.parse((/RESULT (.*)$/m.exec(r.stdout) || [null, 'null'])[1]) };
}

test('development writes the message to a file; production with no server says so and sends nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-mail-'));
  try {
    const dev = send({ NODE_ENV: 'development', SMTP_HOST: '', MAIL_DIR: dir });
    assert.equal(dev.result.sent, true);
    const [file] = fs.readdirSync(dir);
    const eml = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.ok(eml.includes('To: a@example.test') && eml.includes('filename=r.txt'));
    assert.ok(!dev.out.includes('BODY-TEXT'), 'the body is not logged');

    const empty = path.join(dir, 'production');
    const prod = send({ NODE_ENV: 'production', JWT_SECRET: 'x1'.repeat(32), SMTP_HOST: '', MAIL_DIR: empty });
    assert.deepEqual(prod.result, { sent: false, reason: 'no mail server' });
    assert.ok(/SMTP_HOST is not set/.test(prod.out) && !prod.out.includes('BODY-TEXT'));
    assert.ok(!fs.existsSync(empty));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a mail server that cannot be reached does not throw', () => {
  const r = send({ NODE_ENV: 'development', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1' });
  assert.deepEqual(r.result, { sent: false, reason: 'send failed' });
});
