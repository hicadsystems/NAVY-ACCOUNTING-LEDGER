'use strict';

/*
 * /api/profile: the signed-in person's own account (profile.service.js). The module is public to the loader because
 * no privilege is needed, so it guards itself: every route asks for a session, and none takes a user id.
 *
 * A changed e-mail, setting up two-step sign-in again and new recovery codes ask Confirm It Is You first. Wrong
 * codes count against the address and the account (auth.throttle), as on the sign-in page.
 */
const express = require('express');
const service = require('./profile.service');
const photo = require('./profile.photo');
const throttle = require('../auth/auth.throttle');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();

const noStore = (res) => res.set('Cache-Control', 'no-store');

const confirmed = requireConfirmed();
/** Has the person confirmed who they are lately? For a route that needs it only for some changes. */
const isConfirmed = (req) => new Promise((resolve, reject) => {
  confirmed(req, null, (err) => {
    if (!err) resolve(true);
    else if (err.code === 'REAUTH_REQUIRED') resolve(false);
    else reject(err);
  });
});

// A picture: to anyone signed in (the lock screen shows one's own while locked). Kept by the browser for good,
// privately: a new picture has a new address.
router.get('/photos/:name', requireAuth.allowLocked, asyncHandler(async (req, res, next) => {
  const file = await service.photoFile(req.user, req.params.name);
  res.sendFile(file, {
    cacheControl: false,
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  }, (err) => {
    if (!err || res.headersSent) return;
    if (err.code === 'ENOENT') res.status(404).json({ error: { code: 'NOT_FOUND', message: 'There is no such photo.' } });
    else next(err);
  });
}));

router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ data: await service.get(req.user) });
}));

router.put('/contact', asyncHandler(async (req, res) => {
  res.json({ data: await service.saveContact(req.user, req.actor, req.body || {}, { confirmed: await isConfirmed(req) }) });
}));

router.post('/photo', photo.parseUpload, asyncHandler(async (req, res) => {
  res.json({ data: await service.savePhoto(req.user, req.actor, req.file && req.file.buffer) });
}));

router.delete('/photo', asyncHandler(async (req, res) => {
  res.json({ data: await service.removePhoto(req.user, req.actor) });
}));

router.get('/sessions', asyncHandler(async (req, res) => {
  noStore(res);
  const r = await service.listSessions(req.user, req.query);
  res.json({ data: r.items, meta: { page: r.page, pageSize: r.pageSize, total: r.total, totalPages: r.totalPages } });
}));

router.post('/sessions/end-others', asyncHandler(async (req, res) => {
  res.json({ data: await service.endOtherSessions(req.user, req.actor) });
}));

router.post('/sessions/:ref/end', asyncHandler(async (req, res) => {
  res.json({ data: await service.endSession(req.user, req.actor, req.params.ref) });
}));

router.post('/two-step/start', confirmed, asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ data: await service.startTwoStep(req.user, req.actor) });
}));

router.post('/two-step/confirm', confirmed, asyncHandler(async (req, res) => {
  const keys = [req.ip || 'unknown', `account:${req.user.id}`];
  keys.forEach((k) => throttle.check(k));
  try {
    res.json({ data: await service.confirmTwoStep(req.user, req.actor, req.body || {}) });
    keys.forEach((k) => throttle.clear(k));
  } catch (err) {
    if (err.code === 'INVALID_CODE') keys.forEach((k) => throttle.fail(k));
    throw err;
  }
}));

router.post('/recovery-codes', confirmed, asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ data: await service.newRecoveryCodes(req.user, req.actor) });
}));

module.exports = router;
