'use strict';

/*
 * /api/payroll. A payroll month belongs to no fund: one class's month may post to several.
 *
 *   GET  /months                 ?month=       every class, with where its month stands              (payroll.months view)
 *   GET  /months/print           ?month=       the same on paper                                    (view)
 *   POST /look                   { period }    asks payroll what it has for the month                 (add)
 *   POST /months                 { classCode, period, withoutIppis }   takes it in; asking twice gives the same one. 409 NO_IPPIS when codes of
 *                                the ledger come from IPPIS and it has no line yet, unless withoutIppis: true          (add)
 *   POST /compare                every month that stands, against payroll now     POST /months/:id/compare   one of them  (add)
 *   GET  /months/:id             the month: totals, what it posts or posted, and what may be done with it               (view)
 *   GET  /months/:id/lines       ?list=matched|unmatched|left-out&from=navy|ippis&state=&fund=&q=&page=                (view)
 *   GET  /months/:id/codes       ?unmatched=1   the lines and the sum of each pay code                                  (view)
 *   GET  /months/:id/against     ?fund=&state=short|over|missing&q=&page=   contributions' reckoning of the class       (view)
 *                                state in a fund collected once a year also twice|counted|alone|arrears
 *   GET  /months/:id/credits     ?fund= (to be posted) or ?posting= (posted) &page=   what each member is credited      (view)
 *   GET  /months/:id/differences ?others=1&page=   what payroll changed since                                           (view)
 *   GET  /months/:id/summary|unmatched|discrepancies/print    and    /excel                                             (view)
 *   GET  /documents/:id        the payroll month a posted document came from                                            (view)
 *   POST /months/:id/outside     { total, version }     the total on the IPPIS schedule                                 (add)
 *   POST /months/:id/match       { version }            matches the lines again                                         (add)
 *   POST /months/:id/new-lines   { version }            what came after it was posted, for a supplement                  (add)
 *   POST /months/:id/discard     { version }                                                                            (add)
 *   POST /months/:id/send        { version }     POST /months/:id/supplement  { version }                               (edit)
 *   POST /months/:id/approve     { version, opens, twice, over }   Confirm It Is You  /reject { version, reason }             (approve)
 *                                twice: { fundId: members }, as GET /months/:id gave it. 409 COLLECTED_ALREADY when members are collected from a
 *                                second time in the year and the count is not the one sent
 *                                over: { fundId: amount }, the same way. 409 ABOVE_OWED when more is deducted for loans than the members owe and the
 *                                sum is not the one sent
 *   POST /months/:id/supplement/approve               the same                  /supplement/reject                      (approve)
 *   POST /months/:id/reversal    { version, reason }    asks for the whole month to be reversed                         (edit)
 *   POST /months/:id/reversal/approve                 Confirm It Is You         /reversal/reject                        (approve)
 *
 *   GET  /codes                  ?state=&q=&page=                                                                       (payroll.codes view)
 *   GET  /codes/print            ?state=&q=&inactive=   the whole list on paper                                                  (view)
 *   POST /codes                  { codeId, goesTo, fundId, arrears, from }                                                       (edit)
 *   POST /codes/:id/approve      Confirm It Is You      POST /codes/:id/reject { reason }                               (approve)
 */
const express = require('express');
const months = require('./payroll.months');
const taking = require('./payroll.take');
const changes = require('./payroll.changes');
const work = require('./payroll.approve');
const codes = require('./payroll.codes');
const print = require('./payroll.print');
const lists = require('./payroll.lists');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler, validationError } = require('../../shared/errors');
const { listAnswer, readMonth, sendPdf, sendExcel } = require('../../shared/request');

const may = (action) => requirePrivilege('payroll.months', action);
const mayCodes = (action) => requirePrivilege('payroll.codes', action);
const answer = (work_) => asyncHandler(async (req, res) => { res.json({ data: await work_(req) }); });
const list = (work_) => asyncHandler(async (req, res) => listAnswer(res, await work_(req)));

const router = express.Router();
router.use(requireAuth);

router.get('/months', may('view'), answer((req) => months.overview(req.query)));
router.get('/months/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await lists.printMonths(req.query, req.user))));
router.post('/look', may('add'), answer((req) => {
  const period = readMonth(req.body && req.body.period, null, 'period');
  if (!period) throw validationError('Choose the month.', { period: 'Choose the month.' });
  return taking.lookAt(period);
}));
router.post('/months', may('add'), answer((req) => taking.take(req.body, req.actor)));
router.post('/compare', may('add'), answer((req) => changes.compareAll(req.actor)));
router.post('/months/:id/compare', may('add'), answer((req) => changes.compareOne(req.params.id, req.actor)));

router.get('/months/:id', may('view'), answer((req) => months.get(req.params.id, req.user)));
router.get('/documents/:id', may('view'), answer((req) => months.ofDocument(req.params.id)));
router.get('/months/:id/lines', may('view'), list((req) => months.lines(req.params.id, req.query)));
router.get('/months/:id/codes', may('view'), answer(async (req) => (await months.codes(req.params.id, req.query)).rows));
router.get('/months/:id/against', may('view'), list((req) => months.against(req.params.id, req.query)));
router.get('/months/:id/credits', may('view'), list((req) => months.credits(req.params.id, req.query)));
router.get('/months/:id/differences', may('view'), list((req) => months.differences(req.params.id, req.query)));
router.get('/months/:id/summary/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await print.summary(req.params.id, req.user))));
router.get('/months/:id/summary/excel', may('view'), asyncHandler(async (req, res) => sendExcel(res, await print.summaryExcel(req.params.id, req.user))));
router.get('/months/:id/unmatched/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await print.unmatched(req.params.id, req.user))));
router.get('/months/:id/unmatched/excel', may('view'), asyncHandler(async (req, res) => sendExcel(res, await print.unmatchedExcel(req.params.id, req.user))));
router.get('/months/:id/discrepancies/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await print.discrepancies(req.params.id, req.query, req.user))));
router.get('/months/:id/discrepancies/excel', may('view'), asyncHandler(async (req, res) => sendExcel(res, await print.discrepanciesExcel(req.params.id, req.query, req.user))));

router.post('/months/:id/outside', may('add'), answer((req) => work.outside(req.params.id, req.body, req.actor)));
router.post('/months/:id/match', may('add'), answer((req) => work.matchAgain(req.params.id, req.body, req.actor)));
router.post('/months/:id/new-lines', may('add'), answer((req) => changes.takeNewLines(req.params.id, req.body, req.actor)));
router.post('/months/:id/discard', may('add'), answer((req) => work.discard(req.params.id, req.body, req.actor)));
router.post('/months/:id/send', may('edit'), answer((req) => work.send(req.params.id, req.body, req.actor)));
router.post('/months/:id/approve', may('approve'), requireConfirmed(), answer((req) => work.approve(req.params.id, req.body, req.actor)));
router.post('/months/:id/reject', may('approve'), answer((req) => work.reject(req.params.id, req.body, req.actor)));
router.post('/months/:id/supplement', may('edit'), answer((req) => work.sendSupplement(req.params.id, req.body, req.actor)));
router.post('/months/:id/supplement/approve', may('approve'), requireConfirmed(), answer((req) => work.approveSupplement(req.params.id, req.body, req.actor)));
router.post('/months/:id/supplement/reject', may('approve'), answer((req) => work.rejectSupplement(req.params.id, req.body, req.actor)));
router.post('/months/:id/reversal', may('edit'), answer((req) => work.askReversal(req.params.id, req.body, req.actor)));
router.post('/months/:id/reversal/approve', may('approve'), requireConfirmed(), answer((req) => work.approveReversal(req.params.id, req.body, req.actor)));
router.post('/months/:id/reversal/reject', may('approve'), answer((req) => work.rejectReversal(req.params.id, req.body, req.actor)));

router.get('/codes', mayCodes('view'), list((req) => codes.list(req.query, req.user)));
router.get('/codes/print', mayCodes('view'), asyncHandler(async (req, res) => sendPdf(res, await lists.printCodes(req.query, req.user))));
router.post('/codes', mayCodes('edit'), answer((req) => codes.enter(req.body, req.actor)));
router.post('/codes/:id/approve', mayCodes('approve'), requireConfirmed(), answer((req) => codes.approve(req.params.id, req.actor)));
router.post('/codes/:id/reject', mayCodes('approve'), answer((req) => codes.reject(req.params.id, req.body, req.actor)));

module.exports = router;
