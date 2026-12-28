'use strict';

/*
 * /api/periods, always the session's fund.
 *
 *   GET  /month-end          the open month, its checks and the request that waits  (accounts.monthend view)
 *   GET  /closed ?page=      the closed months                                      (accounts.monthend view)
 *   POST /month-end          sends the open month for closing                       (accounts.monthend add)
 *   POST /month-end/approve  closes it and opens the next; Confirm It Is You        (accounts.monthend approve)
 *   POST /month-end/reject   { reason }                                             (accounts.monthend approve)
 *   GET  /year-end           the year's figures                                     (accounts.yearend view)
 */
const express = require('express');
const service = require('./periods.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer } = require('../../shared/request');

const may = (action) => requirePrivilege('accounts.monthend', action);
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/month-end', may('view'), asyncHandler(async (req, res) => { res.json({ data: await service.monthEnd(req.fund, req.user) }); }));
router.get('/closed', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.closedMonths(req.fund, req.query))));
router.post('/month-end', may('add'), asyncHandler(async (req, res) => { await service.send(req.fund, req.actor); res.status(201).json({ data: { sent: true } }); }));
router.post('/month-end/approve', may('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await service.approve(req.fund, req.actor) }); }));
router.post('/month-end/reject', may('approve'), asyncHandler(async (req, res) => { await service.reject(req.fund, req.body, req.actor); res.json({ data: { rejected: true } }); }));
router.get('/year-end', requirePrivilege('accounts.yearend', 'view'), asyncHandler(async (req, res) => { res.json({ data: await service.yearEnd(req.fund) }); }));

module.exports = router;
