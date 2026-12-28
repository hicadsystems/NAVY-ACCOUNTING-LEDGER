'use strict';

/*
 * /api/funds (screen accounts.funds). Setting funds up is the one part of the accounts that needs no fund to work in.
 *
 *   GET  /          ?q=&page=                       (view)     GET  /print       the list as a PDF      (view)
 *   GET  /choices   what the form's dropdowns offer (add, edit)
 *   GET  /:id       (view)     POST /   (add)      PUT /:id   (edit)      POST /:id/rates   (edit)
 */
const express = require('express');
const service = require('./funds.service');
const { requireAuth } = require('../../middleware/auth');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf } = require('../../shared/request');

const SCREEN = 'accounts.funds';
const router = express.Router();
router.use(requireAuth);

router.get('/', requirePrivilege(SCREEN, 'view'), asyncHandler(async (req, res) => listAnswer(res, await service.list(req.query))));
router.get('/print', requirePrivilege(SCREEN, 'view'), asyncHandler(async (req, res) => sendPdf(res, await service.printList(req.query, req.user.fullName))));
router.get('/choices', requireAnyPrivilege([[SCREEN, 'add'], [SCREEN, 'edit']]), asyncHandler(async (_req, res) => { res.json({ data: await service.choices() }); }));
router.get('/:id', requirePrivilege(SCREEN, 'view'), asyncHandler(async (req, res) => { res.json({ data: await service.get(req.params.id) }); }));
router.post('/', requirePrivilege(SCREEN, 'add'), asyncHandler(async (req, res) => { res.status(201).json({ data: await service.create(req.body, req.user, req.actor) }); }));
router.put('/:id', requirePrivilege(SCREEN, 'edit'), asyncHandler(async (req, res) => { res.json({ data: await service.update(req.params.id, req.body, req.actor) }); }));
router.post('/:id/rates', requirePrivilege(SCREEN, 'edit'), asyncHandler(async (req, res) => { res.status(201).json({ data: await service.addRate(req.params.id, req.body, req.actor) }); }));

module.exports = router;
