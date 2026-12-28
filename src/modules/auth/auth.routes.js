'use strict';

/*
 * Sign in (the password, then the code), sign out, who am I, the session lock, setting up two-step sign-in,
 * Confirm It Is You and Forgot Password. Public module: these routes guard themselves (sign in and Forgot Password
 * need no session; the rest need one, locked or not). The session token travels only in its HttpOnly cookie, and
 * the sign-in ticket between the password and the code in its own; neither is ever in a response body.
 *
 * Limits on the routes: a cap on all requests per address to the public ones, a throttle of failed attempts per
 * address (and per account for a signed-in person), and the account lockout on top (auth.service.js).
 */
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authService = require('./auth.service');
const reset = require('./auth.reset');
const throttle = require('./auth.throttle');
const {
  requireAuth, setSessionCookie, clearSessionCookie, setTicketCookie, clearTicketCookie, readTicket,
} = require('../../middleware/auth');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();

const clientKey = (req) => req.ip || 'unknown';
const meta = (req) => ({ ip: req.ip, userAgent: req.headers['user-agent'] || null });
// codes, recovery codes and one-time keys are in an answer once and must not be kept by a cache
const noStore = (res) => res.set('Cache-Control', 'no-store');

// every request to the public sign-in routes, per client address: far above a person's use, a wall for a script
const publicLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests. Please wait 15 minutes and try again.' },
  }),
});

/** Runs a step that counts a wrong answer against the client's address (public routes). */
async function throttled(req, wrongCodes, work) {
  const key = clientKey(req);
  await throttle.checkAddress(key);
  try {
    const result = await work();
    throttle.clear(key);
    return result;
  } catch (err) {
    if (err && wrongCodes.includes(err.code)) throttle.fail(key);
    throw err;
  }
}

/** The same for a signed-in person: counted against the address and against the account. */
async function throttledFor(req, wrongCodes, work) {
  const keys = [clientKey(req), `account:${req.user.id}`];
  keys.forEach((k) => throttle.check(k));
  try {
    const result = await work();
    keys.forEach((k) => throttle.clear(k));
    return result;
  } catch (err) {
    if (err && wrongCodes.includes(err.code)) keys.forEach((k) => throttle.fail(k));
    throw err;
  }
}

// Step 1: user name and password. With two-step sign-in on, the answer is the ticket for step 2 (no session yet);
// without it (a new account, or after Reset 2FA), a session that opens only the set-up steps.
router.post('/login', publicLimit, asyncHandler(async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 50);
  const result = await throttle.serial(`sign-in:${username}`, () => throttled(req, ['INVALID_CREDENTIALS'], () => authService.login(
    { username: req.body?.username, password: req.body?.password, fundId: req.body?.fundId },
    meta(req)
  )));
  noStore(res);
  if (result.step === '2fa') {
    clearSessionCookie(req, res);
    setTicketCookie(req, res, result.ticket);
    return res.json({ data: { step: '2fa', who: result.who } });
  }
  clearTicketCookie(req, res);
  setSessionCookie(req, res, result.token);
  return res.json({ data: { step: result.step, user: result.user } });
}));

// Step 2: the 6-digit code or a recovery code. The session row is made only now.
router.post('/login/verify', publicLimit, asyncHandler(async (req, res) => {
  const ticket = readTicket(req);
  const who = await authService.ticketWho(ticket);
  const result = await throttle.serial(`sign-in:${who.username}`, () => throttled(req, ['INVALID_CODE'], () => authService.verifyCode(
    ticket,
    { code: req.body?.code, recoveryCode: req.body?.recoveryCode },
    meta(req)
  )));
  noStore(res);
  clearTicketCookie(req, res);
  setSessionCookie(req, res, result.token);
  res.json({ data: { step: result.step, user: result.user, recoveryCodesLeft: result.recoveryCodesLeft } });
}));

// Who the code step is for, from the ticket (a reload of the sign-in page in the middle of signing in)
router.get('/login/ticket', asyncHandler(async (req, res) => {
  noStore(res);
  try {
    res.json({ data: { who: await authService.ticketWho(readTicket(req)) } });
  } catch (err) {
    if (err.code !== 'SIGN_IN_EXPIRED') throw err;
    res.json({ data: { who: null } });
  }
}));

// Sign Out works from the lock screen too; an expired session just clears the cookie.
router.post('/logout', (req, res, next) => {
  requireAuth.allowLocked(req, res, async (err) => {
    try {
      if (!err && req.user) await authService.signOut(req.user, req.actor);
      clearSessionCookie(req, res);
      clearTicketCookie(req, res);
      res.json({ data: { loggedOut: true } });
    } catch (e) {
      next(e);
    }
  });
});

// For the sign-in page: is a session open, and has it a set-up step left? Always 200, so a signed-out visit logs no
// error.
router.get('/status', (req, res, next) => {
  requireAuth.allowLocked(req, res, (err) => {
    if (err && !(err.status === 401)) return next(err);
    const signedIn = !err && !!req.user;
    return res.json({ data: { signedIn, setupStep: signedIn ? req.user.setupStep : null } });
  });
});

router.get('/me', requireAuth.allowLocked, asyncHandler(async (req, res) => {
  res.json({ data: { ...authService.describeSession(req.user), funds: await authService.listFunds() } });
}));

// The funds to choose from on the sign-in page: ids and names, nothing else
router.get('/funds', publicLimit, asyncHandler(async (_req, res) => {
  res.json({ data: (await authService.listFunds()).map(({ id, name }) => ({ id, name })) });
}));

// The fund the session works in (the top bar)
router.put('/fund', requireAuth, asyncHandler(async (req, res) => {
  res.json({ data: { fund: await authService.changeFund(req.user, req.actor, req.body?.fundId) } });
}));

// Keeps an active session open while the person works without calling the server.
router.post('/ping', requireAuth.allowSetup, (_req, res) => {
  res.json({ data: { ok: true } });
});

// Change Password (account menu, and the first step of a new or reset account's set-up)
router.post('/change-password', requireAuth.allowSetup, asyncHandler(async (req, res) => {
  const result = await throttledFor(req, ['WRONG_PASSWORD'], () => authService.changePassword(req.user, req.actor, req.body || {}));
  res.json({ data: result });
}));

// Setting up two-step sign-in: the key and its QR picture, then the first code turns it on and returns the ten
// recovery codes, once.
router.post('/enrol/start', requireAuth.allowSetup, asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ data: await authService.startEnrolment(req.user, req.actor) });
}));

router.post('/enrol', requireAuth.allowSetup, asyncHandler(async (req, res) => {
  const result = await throttledFor(req, ['INVALID_CODE'], () => authService.confirmEnrolment(req.user, req.actor, req.body || {}));
  noStore(res);
  res.json({ data: result });
}));

// Confirm It Is You: the password or a code stamps the session (middleware/auth.js, requireConfirmed)
router.post('/confirm', requireAuth, asyncHandler(async (req, res) => {
  const result = await throttledFor(req, ['WRONG_PASSWORD', 'INVALID_CODE'], () => authService.confirmIdentity(req.user, req.actor, req.body || {}));
  noStore(res);
  res.json({ data: result });
}));

router.post('/lock', requireAuth.allowLocked, asyncHandler(async (req, res) => {
  const result = await authService.lockSession(req.user, req.body?.reason, req.actor);
  res.json({ data: result });
}));

router.post('/unlock', requireAuth.allowLocked, asyncHandler(async (req, res) => {
  const keys = [clientKey(req), `account:${req.user.id}`];
  keys.forEach((k) => throttle.check(k));
  try {
    const result = await authService.unlockSession(req.user, req.body?.password, req.actor);
    keys.forEach((k) => throttle.clear(k));
    res.json({ data: result });
  } catch (err) {
    if (err && err.code === 'WRONG_PASSWORD' && req.body?.password) keys.forEach((k) => throttle.fail(k));
    throw err;
  }
}));

// Forgot Password: ask for a code (the same answer for every user name), then the code and a new password. Public
// and throttled; a stopped client gets the same answer with nothing sent. Neither touches two-step sign-in.
router.post('/forgot-password', publicLimit, asyncHandler(async (req, res) => {
  const key = clientKey(req);
  noStore(res);
  try {
    throttle.check(key);
  } catch (err) {
    if (err && err.code === 'TOO_MANY_ATTEMPTS') {
      return res.json({ data: await reset.throttledAnswer() });
    }
    throw err;
  }
  throttle.fail(key);
  const result = await reset.requestCode(req.body?.username, meta(req));
  return res.json({ data: result });
}));

router.post('/reset-password', publicLimit, asyncHandler(async (req, res) => {
  const result = await throttled(req, ['INVALID_CODE'], () => reset.resetPassword(req.body || {}, meta(req)));
  noStore(res);
  res.json({ data: result });
}));

module.exports = router;
