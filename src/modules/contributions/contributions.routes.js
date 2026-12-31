'use strict';

/*
 * /api/contributions, always the session's fund.
 *
 *   GET  /               ?month=&status=matched|short|over|missing|not-taken&q=&page=   (contributions.monthly view)
 *                       in a fund collected once a year also twice|counted|alone|arrears, and meta.year: what is said of the year (contributions.rules.js)
 *   GET  /discrepancies  ?month=&q=&page=   short, over, missing, or changed since the month before     (the same)
 *   GET  /print   /discrepancies/print      the same lists on paper, every row of them                          (the same)
 *   GET  /rates          the amounts of each rank: in force, waiting and every other set  (contributions.rates view)
 *   POST /rates          { from, amounts: [{ rankId, amount }] }                          (add)
 *   POST /rates/:id/approve   Confirm It Is You       POST /rates/:id/reject { reason }   (approve)
 *   GET  /rates/:id/print     approved amounts on paper                                  (contributions.rates view)
 *
 * Opening one of the three pages in a fund that takes no contributions is no mistake: the lists and the rates then
 * answer { data: null, meta: { takesNone: true } }. Printing or entering anything there is refused (NO_CONTRIBUTIONS).
 *
 * A member's own months are on the member's record: /api/members/:id/contributions.
 */
const express = require('express');
const service = require('./contributions.service');
const print = require('./contributions.print');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf } = require('../../shared/request');

const monthly = requirePrivilege('contributions.monthly', 'view');
const rates = (action) => requirePrivilege('contributions.rates', action);
const router = express.Router();
router.use(requireAuth, requireFund);
const page = asyncHandler(async (req, res, next) => { if (await service.takesAny(req.fund)) next(); else res.json({ data: null, meta: { takesNone: true } }); });

router.get('/', monthly, page, asyncHandler(async (req, res) => listAnswer(res, await service.monthly(req.fund, req.query))));
router.get('/discrepancies', monthly, page, asyncHandler(async (req, res) => listAnswer(res, await service.discrepancies(req.fund, req.query))));
router.get('/print', monthly, asyncHandler(async (req, res) => sendPdf(res, await print.printMonth(req.fund, req.query, req.user.fullName))));
router.get('/discrepancies/print', monthly, asyncHandler(async (req, res) => sendPdf(res, await print.printDiscrepancies(req.fund, req.query, req.user.fullName))));
router.get('/rates/:id/print', rates('view'), asyncHandler(async (req, res) => sendPdf(res, await print.printRates(req.fund, req.params.id, req.user))));
router.get('/rates', rates('view'), page, asyncHandler(async (req, res) => { res.json({ data: await service.rates(req.fund, req.user) }); }));
router.post('/rates', rates('add'), asyncHandler(async (req, res) => { res.status(201).json({ data: await service.enterRates(req.fund, req.body, req.actor) }); }));
router.post('/rates/:id/approve', rates('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await service.approveRates(req.fund, req.params.id, req.actor) }); }));
router.post('/rates/:id/reject', rates('approve'), asyncHandler(async (req, res) => { res.json({ data: await service.rejectRates(req.fund, req.params.id, req.body, req.actor) }); }));

module.exports = router;
