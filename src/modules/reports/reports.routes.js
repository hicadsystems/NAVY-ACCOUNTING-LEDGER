'use strict';

/*
 * /api/reports, for the session's fund, or with ?funds=all for every fund together: only for a person who may work in
 * every one of them (reports.rules.js). No request names a fund. All of it needs reports.statements view.
 *
 *   GET /balance-sheet   ?upTo=&funds=          /accounts ?line=&members=&page=    /print   /excel
 *   GET /surplus         ?upTo=&mode=&funds=    /accounts ?line=&members=&page=    /print   /excel
 */
const express = require('express');
const service = require('./reports.service');
const print = require('./reports.print');
const { requireAuth } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf, sendExcel } = require('../../shared/request');

const view = requirePrivilege('reports.statements', 'view');
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/balance-sheet', view, asyncHandler(async (req, res) => { res.json({ data: await service.balanceSheet(req.fund, req.query) }); }));
router.get('/balance-sheet/accounts', view, asyncHandler(async (req, res) => listAnswer(res, await service.sheetAccounts(req.fund, req.query))));
router.get('/balance-sheet/print', view, asyncHandler(async (req, res) => sendPdf(res, await print.printSheet(req.fund, req.query, req.user.fullName))));
router.get('/balance-sheet/excel', view, asyncHandler(async (req, res) => sendExcel(res, await print.sheetExcel(req.fund, req.query, req.user.fullName))));
router.get('/surplus', view, asyncHandler(async (req, res) => { res.json({ data: await service.surplusDeficit(req.fund, req.query) }); }));
router.get('/surplus/accounts', view, asyncHandler(async (req, res) => listAnswer(res, await service.surplusAccounts(req.fund, req.query))));
router.get('/surplus/print', view, asyncHandler(async (req, res) => sendPdf(res, await print.printSurplus(req.fund, req.query, req.user.fullName))));
router.get('/surplus/excel', view, asyncHandler(async (req, res) => sendExcel(res, await print.surplusExcel(req.fund, req.query, req.user.fullName))));

module.exports = router;
