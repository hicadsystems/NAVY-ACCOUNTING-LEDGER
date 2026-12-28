'use strict';

/*
 * /api/chart (screen accounts.chart). The chart is one for every fund; the balances beside it are the session's fund's.
 *
 *   GET /accounts, /mains, /members   ?q=&page=   (view)      GET /lines, /choices      (view)
 *   GET /accounts/:id, /mains/:id                 (view)      GET /print/:tab ?q=       the tab as a PDF (view)
 *   POST /accounts, /mains, /lines (add)   PUT .../:id (edit)   DELETE .../:id (delete): 409 IN_USE when used
 */
const express = require('express');
const service = require('./chart.service');
const { requireAuth } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf } = require('../../shared/request');

const may = (action) => requirePrivilege('accounts.chart', action);
const answer = (work, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await work(req) }); });
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/accounts', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.listAccounts(req.fund, req.query))));
router.get('/mains', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.listMains(req.fund, req.query))));
router.get('/members', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.listMembers(req.fund, req.query))));
router.get('/lines', may('view'), answer((req) => service.listLines(req.fund)));
router.get('/choices', may('view'), answer(() => service.choices()));
router.get('/print/:tab', may('view'), asyncHandler(async (req, res) => sendPdf(res, await service.printTab(req.fund, req.params.tab, req.query, req.user.fullName))));

router.get('/accounts/:id', may('view'), answer((req) => service.getAccount(req.params.id)));
router.post('/accounts', may('add'), answer((req) => service.createAccount(req.body, req.actor), 201));
router.put('/accounts/:id', may('edit'), answer((req) => service.updateAccount(req.params.id, req.body, req.actor)));
router.delete('/accounts/:id', may('delete'), answer((req) => service.removeAccount(req.params.id, req.actor)));

router.get('/mains/:id', may('view'), answer((req) => service.getMain(req.params.id)));
router.post('/mains', may('add'), answer((req) => service.createMain(req.body, req.actor), 201));
router.put('/mains/:id', may('edit'), answer((req) => service.updateMain(req.params.id, req.body, req.actor)));
router.delete('/mains/:id', may('delete'), answer((req) => service.removeMain(req.params.id, req.actor)));

router.post('/lines', may('add'), answer((req) => service.createLine(req.body, req.actor), 201));
router.put('/lines/:id', may('edit'), answer((req) => service.updateLine(req.params.id, req.body, req.actor)));
router.delete('/lines/:id', may('delete'), answer((req) => service.removeLine(req.params.id, req.actor)));

module.exports = router;
