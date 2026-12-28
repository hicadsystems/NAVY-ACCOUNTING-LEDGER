'use strict';

/*
 * The protections that sit in front of every route (app.js):
 *
 *   trustLoopbackProxy(app)  X-Forwarded-For and X-Forwarded-Proto are believed only from a proxy on this machine
 *                            (nginx on the loopback, or a unix socket). Never `1`: that believes whoever connects, so
 *                            a caller could name any address and walk round the throttle and the audit trail.
 *   permissionsPolicy        the browser features this app never uses, switched off for its pages
 *   requestHeaderCheck       the request header check against cross-site requests: every change must carry
 *                            X-Requested-With, which another site's page cannot add without the browser first
 *                            asking this server (it never says yes). The session cookie is SameSite=Strict too.
 */
const { AppError } = require('../shared/errors');

const REQUEST_HEADER = 'x-requested-with';
const REQUEST_VALUE = 'navy-ledger';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

const POLICY = [
  'camera', 'microphone', 'geolocation', 'payment', 'usb', 'serial', 'bluetooth', 'accelerometer', 'gyroscope',
  'magnetometer', 'midi', 'display-capture', 'screen-wake-lock',
].map((feature) => `${feature}=()`).join(', ');

function trustLoopbackProxy(app) {
  app.set('trust proxy', 'loopback');
  const loopback = app.get('trust proxy fn');
  // a connection over a unix socket has no address: it can only come from this machine
  app.set('trust proxy', (address, hop) => !address || loopback(address, hop));
}

function permissionsPolicy(_req, res, next) {
  res.set('Permissions-Policy', POLICY);
  next();
}

function requestHeaderCheck(req, _res, next) {
  if (SAFE.has(req.method) || req.get(REQUEST_HEADER) === REQUEST_VALUE) return next();
  return next(new AppError(403, 'REQUEST_NOT_ALLOWED', 'This request did not come from the app. Reload the page and try again.'));
}

module.exports = { trustLoopbackProxy, permissionsPolicy, requestHeaderCheck, REQUEST_HEADER, REQUEST_VALUE };
