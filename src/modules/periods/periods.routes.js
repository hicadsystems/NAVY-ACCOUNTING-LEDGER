'use strict';

/*
 * /api/periods, always the session's fund.
 *
 *   GET  /month-end          the open month, its checks and the request that waits  (accounts.monthend view)
 *   GET  /closed ?page=      the closed months                                      (accounts.monthend view)
 *   POST /month-end          sends the open month for closing, not December         (accounts.monthend add)
 *   POST /month-end/approve  closes it and opens the next; Confirm It Is You        (accounts.monthend approve)
 *   POST /month-end/reject   { reason }                                             (accounts.monthend approve)
 *   GET  /year-end           the year's figures, what closing it posts, its checks  (accounts.yearend view)
 *   POST /year-end           { stamp } sends the year for closing, with December    (accounts.yearend add)
 *   POST /year-end/approve   { stamp } posts the document, closes December, opens
 *                            January; Confirm It Is You                             (accounts.yearend approve)
 *   POST /year-end/reject    { reason }                                             (accounts.yearend approve)
 *   GET  /years ?page=       the closed years      /:year, /:year/print one of them (accounts.yearend view)
 */
const express = require('express');
const service = require('./periods.service');
const years = require('./periods.year');
const print = require('./periods.print');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf } = require('../../shared/request');

const may = (action) => requirePrivilege('accounts.monthend', action);
const mayYear = (action) => requirePrivilege('accounts.yearend', action);
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/month-end', may('view'), asyncHandler(async (req, res) => { res.json({ data: await service.monthEnd(req.fund, req.user) }); }));
router.get('/closed', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.closedMonths(req.fund, req.query))));
router.post('/month-end', may('add'), asyncHandler(async (req, res) => { await service.sendMonth(req.fund, req.actor); res.status(201).json({ data: { sent: true } }); }));
router.post('/month-end/approve', may('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await service.approveMonth(req.fund, req.actor) }); }));
router.post('/month-end/reject', may('approve'), asyncHandler(async (req, res) => { await service.reject(req.fund, req.body, req.actor); res.json({ data: { rejected: true } }); }));
router.get('/year-end', mayYear('view'), asyncHandler(async (req, res) => { res.json({ data: await years.yearEnd(req.fund, req.user) }); }));
router.post('/year-end', mayYear('add'), asyncHandler(async (req, res) => { await years.send(req.fund, req.body, req.actor); res.status(201).json({ data: { sent: true } }); }));
router.post('/year-end/approve', mayYear('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await years.approve(req.fund, req.body, req.actor) }); }));
router.post('/year-end/reject', mayYear('approve'), asyncHandler(async (req, res) => { await years.reject(req.fund, req.body, req.actor); res.json({ data: { rejected: true } }); }));
router.get('/years', mayYear('view'), asyncHandler(async (req, res) => listAnswer(res, await years.closedYears(req.fund, req.query))));
router.get('/years/:year', mayYear('view'), asyncHandler(async (req, res) => { res.json({ data: await years.closedYear(req.fund, req.params.year) }); }));
router.get('/years/:year/print', mayYear('view'), asyncHandler(async (req, res) => sendPdf(res, await print.printYear(req.fund, req.params.year, req.user.fullName))));

module.exports = router;
