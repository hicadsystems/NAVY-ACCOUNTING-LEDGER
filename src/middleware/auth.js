'use strict';

/*
 * Who is signed in. The session cookie carries a JWT naming the session row; requireAuth loads the
 * session, the user, their role and privileges on every request (so a role change or a deactivated
 * account takes effect at once) into req.user, and the actor for the audit trail into req.actor.
 *
 *   requireAuth               refuses a locked session with 423 SESSION_LOCKED
 *   requireAuth.allowLocked   lets a locked session through (unlock, sign out, me, lock)
 *   requireAuth.allowSetup    lets a session through that has still to finish its setup: choose its own password
 *                             (a new or reset account) and then set up two-step sign-in (a new account, or after
 *                             Reset 2FA). Only Change Password, the set-up routes and ping use it; every other
 *                             route answers 403 PASSWORD_CHANGE_REQUIRED or TWO_FACTOR_SETUP_REQUIRED until it is done
 *
 *   requireConfirmed(minutes)  after requireAuth: Confirm It Is You. Refuses with 403 REAUTH_REQUIRED unless the
 *                             person gave their password or a code (POST /api/auth/confirm) within `minutes`: a
 *                             number, an async function of req that returns one, or nothing for the setting
 *                             auth.confirm_minutes. The screens ask and try again by themselves (core/api.js).
 *                             Put it on a sensitive action: approving, posting, reversing, closing a period.
 *
 * The session travels in its cookie only (no Authorization header), so SameSite and the request header check in
 * app.js cover every request.
 */
const jwt = require('jsonwebtoken');
const config = require('../config');
const settings = require('../shared/settings');
const { unauthorized, forbidden, AppError } = require('../shared/errors');
const { actorFrom } = require('../shared/audit');
const authService = require('../modules/auth/auth.service');

const COOKIE_NAME = 'navy_ledger_session';
// the sign-in ticket between the password and the code: its own short-lived cookie, sent only to /api/auth
const TICKET_COOKIE = 'navy_ledger_signin';
const EIGHT_HOURS_SECONDS = 8 * 60 * 60;
const TICKET_SECONDS = authService.TICKET_MINUTES * 60;

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch (_) {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

// HttpOnly and SameSite=Strict always; Secure in production and on any HTTPS request
function cookie(req, value, maxAge, { name = COOKIE_NAME, path = '/' } = {}) {
  const parts = [`${name}=${value}`, `Path=${path}`, `Max-Age=${maxAge}`, 'HttpOnly', 'SameSite=Strict'];
  if (config.isProduction || req.secure) parts.push('Secure');
  return parts.join('; ');
}

// appended, so one answer can set the session and clear the sign-in ticket together
function setSessionCookie(req, res, token) {
  res.append('Set-Cookie', cookie(req, encodeURIComponent(token), EIGHT_HOURS_SECONDS));
}

function clearSessionCookie(req, res) {
  res.append('Set-Cookie', cookie(req, '', 0));
}

const TICKET = { name: TICKET_COOKIE, path: '/api/auth' };

function setTicketCookie(req, res, ticket) {
  res.append('Set-Cookie', cookie(req, encodeURIComponent(ticket), TICKET_SECONDS, TICKET));
}

function clearTicketCookie(req, res) {
  res.append('Set-Cookie', cookie(req, '', 0, TICKET));
}

const readTicket = (req) => parseCookies(req.headers.cookie)[TICKET_COOKIE] || null;

const extractToken = (req) => parseCookies(req.headers.cookie)[COOKIE_NAME] || null;

function authenticate({ allowLocked, allowSetup = allowLocked }) {
  return async function authMiddleware(req, _res, next) {
    const token = extractToken(req);
    if (!token) {
      return next(unauthorized('Your session has expired or you are not signed in.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret);
    } catch (_) {
      return next(unauthorized('Invalid or expired session. Please sign in again.'));
    }

    try {
      req.user = await authService.resolveSession(payload, {
        ip: req.ip,
        userAgent: req.headers['user-agent'] || null,
      });
      req.actor = actorFrom(req);
      if (req.user.locked && !allowLocked) {
        return next(authService.lockedError(req.user.lockReason));
      }
      // a new or reset account chooses its own password, then sets up two-step sign-in, before anything else opens
      if (req.user.setupStep && !allowSetup) {
        return next(req.user.setupStep === 'password'
          ? forbidden('You must choose a new password before you continue.', 'PASSWORD_CHANGE_REQUIRED')
          : forbidden('Set up two-step sign-in before you continue.', 'TWO_FACTOR_SETUP_REQUIRED'));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

const requireAuth = authenticate({ allowLocked: false });
requireAuth.allowLocked = authenticate({ allowLocked: true });
// not locked, but may be a session that has still to choose its password or set up two-step sign-in
requireAuth.allowSetup = authenticate({ allowLocked: false, allowSetup: true });

function requireConfirmed(minutes) {
  return async function confirmedMiddleware(req, _res, next) {
    try {
      if (!req.user) return next(unauthorized());
      let limit = typeof minutes === 'function' ? await minutes(req) : minutes;
      if (limit === undefined) limit = await settings.number('auth.confirm_minutes');
      const ago = req.user.confirmedSecondsAgo;
      if (ago === null || ago === undefined || ago < 0 || ago >= Number(limit) * 60) {
        return next(new AppError(403, 'REAUTH_REQUIRED', 'Confirm it is you to continue: enter your password or a code.'));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  COOKIE_NAME,
  TICKET_COOKIE,
  requireAuth,
  requireConfirmed,
  extractToken,
  setSessionCookie,
  clearSessionCookie,
  setTicketCookie,
  clearTicketCookie,
  readTicket,
};
