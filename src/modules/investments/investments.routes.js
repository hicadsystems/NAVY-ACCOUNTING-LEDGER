'use strict';

/*
 * /api/investments, of the session's fund. Reading takes ?funds=all from a person who may work in every fund. Everything
 * is under the one screen investments.register.
 *
 *   GET  /                    ?tab=running|due|waiting|closed|all&kind=money|shares&stock=&from=&to=&q=&page=&funds=    (view)
 *   GET  /overview            the figures over the list, what waits, and whether the register agrees with the ledger      (view)
 *   GET  /print  /excel       the list, by the same filters                                                              (view)
 *   GET  /check               the register against the ledger's investment accounts, account by account                 (view)
 *   GET  /start               what the forms pick from, and what each bank account holds                                 (view)
 *   GET  /compare             ?amount=&rate=&from=&to=   simple interest of a 365-day year, for comparison only           (view)
 *   GET  /documents/:id       the investment a posted document came from                                                 (view)
 *   GET  /accounts            the accounts the fund's investments post to                                                (view)
 *   POST /accounts            { deposit, share, interest, dividend }                                                     (edit)
 *   POST /accounts/:id/approve   Confirm It Is You        /accounts/:id/reject { reason }                                 (approve)
 *   GET  /stocks  /stocks/print  /stocks/excel            the companies, and what is held of each                        (view)
 *   POST /stocks              { code, name }              (add)       PUT /stocks/:id { name, active }                     (edit)
 *   POST /                    { kind: money|shares, date, voucher, amount, bankAccountId, ... }                           (add)
 *   GET  /:id                 all that happened to it, and what approving would post                                     (view)
 *   POST /:id/events          { version, kind: interest|dividend|taken-back|rolled-over, date, reference, ... }           (add)
 *   POST /:id/approve         { version, seen }   Confirm It Is You       /:id/reject { version, reason }                 (approve)
 *   POST /:id/reversal        { version, eventId, reason }    asks for the last thing posted to be reversed                (edit)
 *   POST /:id/reversal/approve   { version, open }   Confirm It Is You    /:id/reversal/reject { version, reason }       (approve)
 */
const express = require('express');
const service = require('./investments.service');
const work = require('./investments.work');
const setup = require('./investments.setup');
const print = require('./investments.print');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf, sendExcel } = require('../../shared/request');

const may = (action) => requirePrivilege('investments.register', action);
const answer = (of, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await of(req) }); });
const pdf = (of) => asyncHandler(async (req, res) => sendPdf(res, await of(req.fund, req.query, req.user)));
const excel = (of) => asyncHandler(async (req, res) => sendExcel(res, await of(req.fund, req.query, req.user)));

const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.list(req.fund, req.query))));
router.get('/overview', may('view'), answer((req) => service.overview(req.fund, req.query, req.user)));
router.get('/print', may('view'), pdf(print.register));
router.get('/excel', may('view'), excel(print.registerExcel));
router.get('/check', may('view'), answer(async (req) => service.check((await service.scopeOf(req.fund, req.query)).fundIds)));
router.get('/start', may('view'), answer((req) => service.start(req.fund)));
router.get('/compare', may('view'), answer((req) => service.compare(req.query)));
router.get('/documents/:id', may('view'), answer((req) => service.ofDocument(req.fund, req.params.id)));

router.get('/accounts', may('view'), answer((req) => setup.accounts(req.fund, req.user)));
router.post('/accounts', may('edit'), answer((req) => setup.enterAccounts(req.fund, req.body, req.actor), 201));
router.post('/accounts/:id/approve', may('approve'), requireConfirmed(), answer((req) => setup.approveAccounts(req.fund, req.params.id, req.actor)));
router.post('/accounts/:id/reject', may('approve'), answer((req) => setup.rejectAccounts(req.fund, req.params.id, req.body, req.actor)));

router.get('/stocks', may('view'), answer(async (req) => setup.stocks((await service.scopeOf(req.fund, req.query)).fundIds)));
router.get('/stocks/print', may('view'), pdf(print.stockList));
router.get('/stocks/excel', may('view'), excel(print.stockExcel));
router.post('/stocks', may('add'), answer((req) => setup.createStock(req.body, req.actor), 201));
router.put('/stocks/:id', may('edit'), answer((req) => setup.updateStock(req.params.id, req.body, req.actor)));

router.post('/', may('add'), answer((req) => work.place(req.fund, req.body, req.actor), 201));
router.get('/:id', may('view'), answer((req) => service.get(req.fund, req.params.id, req.user)));
router.post('/:id/events', may('add'), answer((req) => work.enter(req.fund, req.params.id, req.body, req.actor), 201));
router.post('/:id/approve', may('approve'), requireConfirmed(), answer((req) => work.approve(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/reject', may('approve'), answer((req) => work.reject(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/reversal', may('edit'), answer((req) => work.askReversal(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/reversal/approve', may('approve'), requireConfirmed(), answer((req) => work.approveReversal(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/reversal/reject', may('approve'), answer((req) => work.rejectReversal(req.fund, req.params.id, req.body, req.actor)));

module.exports = router;
