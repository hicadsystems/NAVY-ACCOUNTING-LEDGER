'use strict';

/*
 * /api/books, always in the session's fund.
 *
 *   GET /history         ?account=&from=&to=&page=        GET /history/print         (accounts.history view)
 *   GET /trial-balance   ?upTo=(202612, or 202612-before: before its year was closed)&mode=main|all|one&main=&page=   /print   /excel      (accounts.trial view)
 *   GET /months          the fund's months, the open one first                       (any accounting screen)
 */
const express = require('express');
const service = require('./books.service');
const { requireAuth } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf, sendExcel } = require('../../shared/request');

const history = requirePrivilege('accounts.history', 'view');
const trial = requirePrivilege('accounts.trial', 'view');
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/months', requireAnyPrivilege([['accounts.documents', 'view'], ['accounts.history', 'view'], ['accounts.trial', 'view']]), asyncHandler(async (req, res) => { res.json({ data: await service.months(req.fund) }); }));
router.get('/history', history, asyncHandler(async (req, res) => listAnswer(res, await service.history(req.fund, req.query))));
router.get('/history/print', history, asyncHandler(async (req, res) => sendPdf(res, await service.printHistory(req.fund, req.query, req.user.fullName))));
router.get('/trial-balance', trial, asyncHandler(async (req, res) => listAnswer(res, await service.trialBalance(req.fund, req.query))));
router.get('/trial-balance/print', trial, asyncHandler(async (req, res) => sendPdf(res, await service.printTrial(req.fund, req.query, req.user.fullName))));
router.get('/trial-balance/excel', trial, asyncHandler(async (req, res) => sendExcel(res, await service.trialExcel(req.fund, req.query, req.user.fullName))));

module.exports = router;
