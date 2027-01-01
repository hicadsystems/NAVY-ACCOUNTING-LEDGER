'use strict';

/*
 * /api/opening (screen accounts.opening), always the session's fund.
 *
 *   GET  /  ?page=     where the fund stands, and the balances that wait       (view)
 *   GET  /template     the Excel file to fill                                  (add)
 *   POST /check        the file (field `file`): every mistake, nothing saved   (add)
 *   POST /             the same file again: checked again, sent for approval   (add)
 *   POST /approve      loads it; Confirm It Is You       POST /reject { reason }   (approve)
 *   while balances worked out from payroll's history wait ({ version } as the page has it, here and for /approve):
 *   POST /lines { accountId, side, amount, version }    DELETE /lines/:id             what the office adds   (add)
 *   GET  /accounts ?q= the accounts it may add                                                              (add)
 */
const express = require('express');
const service = require('./opening.service');
const documents = require('../documents/documents.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { parseValidatedExcel } = require('../../middleware/upload');
const { asyncHandler } = require('../../shared/errors');
const { sendExcel } = require('../../shared/request');

const may = (action) => requirePrivilege('accounts.opening', action);
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/', may('view'), asyncHandler(async (req, res) => { res.json({ data: await service.state(req.fund, req.user, req.query) }); }));
router.get('/template', may('add'), asyncHandler(async (req, res) => sendExcel(res, await service.template(req.fund))));
router.post('/check', may('add'), parseValidatedExcel, asyncHandler(async (req, res) => { res.json({ data: await service.check(req.fund, req.file) }); }));
router.post('/', may('add'), parseValidatedExcel, asyncHandler(async (req, res) => { await service.send(req.fund, req.file, req.actor); res.status(201).json({ data: { sent: true } }); }));
router.post('/approve', may('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await service.approve(req.fund, req.user, req.actor, req.body || {}) }); }));
router.get('/accounts', may('add'), asyncHandler(async (req, res) => { res.json({ data: await documents.accountOptions(req.fund, { ...req.query, usable: '1' }) }); }));
router.post('/lines', may('add'), asyncHandler(async (req, res) => { res.status(201).json({ data: await service.add(req.fund, req.body, req.actor) }); }));
router.delete('/lines/:id', may('add'), asyncHandler(async (req, res) => { res.json({ data: await service.remove(req.fund, req.params.id, req.body || {}, req.actor) }); }));
router.post('/reject', may('approve'), asyncHandler(async (req, res) => { await service.reject(req.fund, req.body, req.actor); res.json({ data: { rejected: true } }); }));

module.exports = router;
