'use strict';

const express = require('express');
const usersService = require('./users.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();

router.use(requireAuth);

// A one-time password is in the answer once and must not be kept by a cache.
const noStore = (res) => res.set('Cache-Control', 'no-store');

// GET /api/users?q=&roleId=&active=1|0&page=1
router.get('/', requirePrivilege('admin.users', 'view'), asyncHandler(async (req, res) => {
  const r = await usersService.list(req.query, req.actor);
  res.json({ data: r.items, meta: { page: r.page, pageSize: r.pageSize, total: r.total, totalPages: r.totalPages } });
}));

router.get('/meta', requirePrivilege('admin.users', 'view'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.meta(req.actor) });
}));

// Manage Password: one account by user name
router.get('/lookup', requirePrivilege('admin.password', 'view'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.lookup(req.query.q, req.actor) });
}));

router.get('/:id', requirePrivilege('admin.users', 'view'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.get(req.params.id, req.actor) });
}));

router.post('/', requirePrivilege('admin.users', 'add'), asyncHandler(async (req, res) => {
  noStore(res);
  res.status(201).json({ data: await usersService.create(req.body || {}, req.actor) });
}));

router.put('/:id', requirePrivilege('admin.users', 'edit'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.update(req.params.id, req.body || {}, req.actor) });
}));

router.post('/:id/deactivate', requirePrivilege('admin.users', 'edit'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.setActive(req.params.id, false, req.actor) });
}));

router.post('/:id/reactivate', requirePrivilege('admin.users', 'edit'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.setActive(req.params.id, true, req.actor) });
}));

router.post('/:id/reset-password', requirePrivilege('admin.password', 'edit'), asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ data: await usersService.resetPassword(req.params.id, req.actor) });
}));

// a lost phone: removes the person's second step, so the administrator confirms who they are first
router.post('/:id/reset-2fa', requirePrivilege('admin.password', 'edit'), requireConfirmed(), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.resetTwoFactor(req.params.id, req.actor) });
}));

router.post('/:id/unlock', requirePrivilege('admin.users', 'edit'), asyncHandler(async (req, res) => {
  res.json({ data: await usersService.unlock(req.params.id, req.actor) });
}));

module.exports = router;
