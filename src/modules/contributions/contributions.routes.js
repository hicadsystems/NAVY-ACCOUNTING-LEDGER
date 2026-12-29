'use strict';

/*
 * /api/contributions, always the session's fund.
 *
 *   GET  /               ?month=&status=matched|short|over|missing|not-taken&q=&page=   (contributions.monthly view)
 *   GET  /discrepancies  ?month=&q=&page=   short, over, missing, or changed since the month before     (the same)
 *   GET  /rates          the amounts of each rank: in force, waiting and every other set  (contributions.rates view)
 *   POST /rates          { from, amounts: [{ rankId, amount }] }                          (add)
 *   POST /rates/:id/approve   Confirm It Is You       POST /rates/:id/reject { reason }   (approve)
 *
 * A member's own months are on the member's record: /api/members/:id/contributions.
 */
const express = require('express');
const service = require('./contributions.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer } = require('../../shared/request');

const monthly = requirePrivilege('contributions.monthly', 'view');
const rates = (action) => requirePrivilege('contributions.rates', action);
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/', monthly, asyncHandler(async (req, res) => listAnswer(res, await service.monthly(req.fund, req.query))));
router.get('/discrepancies', monthly, asyncHandler(async (req, res) => listAnswer(res, await service.discrepancies(req.fund, req.query))));
router.get('/rates', rates('view'), asyncHandler(async (req, res) => { res.json({ data: await service.rates(req.fund, req.user) }); }));
router.post('/rates', rates('add'), asyncHandler(async (req, res) => { res.status(201).json({ data: await service.enterRates(req.fund, req.body, req.actor) }); }));
router.post('/rates/:id/approve', rates('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await service.approveRates(req.fund, req.params.id, req.actor) }); }));
router.post('/rates/:id/reject', rates('approve'), asyncHandler(async (req, res) => { res.json({ data: await service.rejectRates(req.fund, req.params.id, req.body, req.actor) }); }));

module.exports = router;
