'use strict';

/*
 * Two-step sign-in for the walkthroughs and the User Guide's pictures, on a development database only. Every
 * account asks for a code from an authenticator app, so a script that signs in as one gives the account a secret of
 * its own making (random at each run, never written to a file) and makes the codes from it. It reads .env for the
 * database and the encryption key, exactly as the app does, and refuses to run unless NODE_ENV says development or
 * test.
 *
 *   await enrol(username, ...)     turns two-step sign-in on for the accounts, with this run's secret
 *   await signIn(page, base, who)  signs in through the sign-in page, the code included, and waits for the app
 *   await apiSignIn(context, base, who)  the same through the API, on a Playwright request context
 *   codeFor(secret)                the code of an authenticator app holding `secret`, now
 *   await forgetStep(username)     lets the next code be accepted although one of this 30 seconds already was
 *   await close()                  closes the database connection
 */
const config = require('../../src/config');
const db = require('../../src/db');
const aesGcm = require('../../src/shared/crypto/aes-gcm');
const otp = require('otplib');

if (!config.isDevelopment) throw new Error('scripts/dev/two-step.js is for a development database: set NODE_ENV=development in .env.');

const SECRET = otp.generateSecret({ length: 20 });
const queues = new Map();

const codeFor = (secret = SECRET) => otp.generateSync({ secret });

async function enrol(...usernames) {
  for (const username of usernames) {
    const box = aesGcm.encrypt(SECRET);
    const res = await db.query(
      `UPDATE users SET totp_key_version = ?, totp_iv = ?, totp_tag = ?, totp_ciphertext = ?,
              totp_enabled_at = COALESCE(totp_enabled_at, NOW()), totp_last_step = NULL, failed_attempts = 0, locked_until = NULL
        WHERE username = ?`,
      [box.keyVersion, box.iv, box.tag, box.ciphertext, username]
    );
    if (!res.affectedRows) throw new Error(`No account ${username} to enrol.`);
  }
}

const forgetStep = (username) => db.query('UPDATE users SET totp_last_step = NULL WHERE username = ?', [username]);

// one sign-in of an account at a time: two side by side would spend the same code
async function oneAtATime(username, work) {
  const before = queues.get(username) || Promise.resolve();
  const run = before.then(work, work);
  queues.set(username, run.catch(() => {}));
  return run;
}

async function signIn(page, base, who, { wait = '#app-main h1, #app-main h2' } = {}) {
  await enrol(who.username);
  await page.goto(`${base}/index.html`);
  await page.fill('#username', who.username);
  await page.fill('#password', who.password);
  await page.click('#login-submit');
  await page.waitForSelector('#code-form #code');
  await oneAtATime(who.username, async () => {
    await forgetStep(who.username);
    await page.fill('#code', codeFor());
    // the sign-in page moves on once the server has taken the code
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/auth/login/verify')),
      page.click('#code-submit'),
    ]);
  });
  if (wait) {
    await page.waitForURL(/app\.html/);
    await page.waitForSelector(wait, { timeout: 15000 });
  }
}

const HEADERS = { 'X-Requested-With': 'navy-ledger' };

/** Resolves { first, status, body }: the password step's answer and the final one. */
async function apiSignIn(request, base, who) {
  await enrol(who.username);
  const post = async (url, data) => {
    const res = await request.post(`${base}${url}`, { data, headers: HEADERS });
    return { status: res.status(), body: await res.json().catch(() => null) };
  };
  const first = await post('/api/auth/login', { username: who.username, password: who.password });
  if (first.status !== 200 || first.body.data.step !== '2fa') return { first, ...first };
  return oneAtATime(who.username, async () => {
    await forgetStep(who.username);
    return { first, ...(await post('/api/auth/login/verify', { code: codeFor() })) };
  });
}

const close = () => db.close();

module.exports = { enrol, signIn, apiSignIn, codeFor, forgetStep, close };
