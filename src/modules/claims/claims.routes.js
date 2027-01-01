'use strict';

/*
 * /api/claims. Every approval that posts or decides asks Confirm It Is You, and refuses whoever entered it and whoever the claim is about.
 * `version` and `seen` come back as GET gave them.
 *
 *   claims.register
 *   GET  /                          ?tab=open|paid|closed|all&status=&type=&member=&batch=&from=&to=&q=&sort=&page=             (view)
 *   GET  /overview  /start          the figures; what the forms choose from                                                    (view)
 *   GET  /print  /excel             the list, by the same filters       GET /check   every paid claim against its documents        (view)
 *   GET  /members/:id               a member, as the form needs them: bank, dependants, beneficiaries, claims                  (view)
 *   GET  /documents/:id             which claim a document came from                                                           (view)
 *   POST /work-out                  { typeId, memberId, reason, dependant, date, beneficiary, bankId, accountNumber }   keeps nothing (add)
 *   POST /                          the same and { remarks }                                                                   (add)
 *   GET  /upload/template           POST /upload/check  /upload    the file in the field `file`                                (add)
 *   GET  /:id                       the claim, its working now, what it posted                                                 (view)
 *   GET  /:id/print/:what           calculation | voucher                                                                     (view)
 *   POST /:id/approve               { version, seen }          /:id/reject { version, reason }                                (approve)
 *
 *   claims.payments
 *   GET  /payments  /payments/to-pay     GET /payments/:id     GET /payments/:id/print                                         (view)
 *   POST /payments                  { claimIds, batch, chequeNumber, chequeDate }                                              (add)
 *   POST /payments/:id/approve      { version, seen }          /payments/:id/reject { version, reason }                       (approve)
 *   POST /:id/reversal              { version, reason }                                                                        (add)
 *   POST /:id/reversal/approve      { version }                /:id/reversal/reject { version, reason }                       (approve)
 *
 *   claims.types
 *   GET  /types  /types/print  /types/accounts/options?q=                                                                      (view)
 *   POST /types                     { code, name, calculation, fundId, oldCode }     POST /types/sets { typeId, from, addition | amounts }   (add)
 *   POST /types/accounts            { fundId, bankAccountId, costAccountId }                                                   (add)
 *   PUT  /types/:id                 { name, active }                                                                           (edit)
 *   POST /types/:kind/:id/approve   kind: types | changes | sets | accounts        /reject { reason }                          (approve)
 *
 *   claims.reports
 *   GET  /reports  /reports/print  /reports/excel     ?report=schedule|member&type=&status=&from=&to=&member=&page=          (view)
 *
 *   navip.records                                       navip.reports
 *   GET  /navip  ?batch=&q=&page=   (view)               GET /navip/report  /navip/report/print  /navip/report/excel  ?batch= | ?from=&to=   (view)
 *   GET  /navip/rates               (view)               the NAVIP fund's Pay Per-Rank, a month at a time
 *   GET  /navip/:member  /navip/:member/print           (view)
 *   PUT  /navip/:member             { version, batch, beneficiary, bankId, accountNumber, dates }   add for a new record, edit for a change
 */
const express = require('express');
const service = require('./claims.service');
const work = require('./claims.work');
const payments = require('./claims.payments');
const setup = require('./claims.setup');
const navip = require('./claims.navip');
const upload = require('./claims.upload');
const print = require('./claims.print');
const checks = require('./claims.check');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { parseValidatedExcel } = require('../../middleware/upload');
const { asyncHandler, notFound, forbidden } = require('../../shared/errors');
const { listAnswer, sendPdf, sendExcel } = require('../../shared/request');
const navipRepo = require('./claims.navip.repo');

const may = (screen, action) => requirePrivilege(screen.includes('.') ? screen : `claims.${screen}`, action);
const answer = (of, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await of(req) }); });
const list = (of) => asyncHandler(async (req, res) => listAnswer(res, await of(req)));
const pdf = (of) => asyncHandler(async (req, res) => sendPdf(res, await of(req)));
const excel = (of) => asyncHandler(async (req, res) => sendExcel(res, await of(req)));

const router = express.Router();
router.use(requireAuth, requireFund);

// ---- Claim Type ----

router.get('/types', may('types', 'view'), answer((req) => setup.all(req.fund, req.user)));
router.get('/types/print', may('types', 'view'), pdf((req) => print.types(req.fund, req.user)));
router.get('/types/accounts/options', may('types', 'view'), answer((req) => setup.accountOptions(req.query)));
router.post('/types', may('types', 'add'), answer((req) => setup.enterType(req.body, req.actor), 201));
router.post('/types/sets', may('types', 'add'), answer((req) => setup.enterSet(req.fund, req.body, req.actor), 201));
router.post('/types/accounts', may('types', 'add'), answer((req) => setup.enterAccounts(req.body, req.actor), 201));
router.put('/types/:id', may('types', 'edit'), answer((req) => setup.changeType(req.params.id, req.body, req.actor)));
const kindOf = (req) => { if (!setup.KINDS[req.params.kind]) throw notFound('That is not there.'); return req.params.kind; };
router.post('/types/:kind/:id/approve', may('types', 'approve'), requireConfirmed(), answer((req) => setup.approve(kindOf(req), req.params.id, req.actor)));
router.post('/types/:kind/:id/reject', may('types', 'approve'), answer((req) => setup.reject(kindOf(req), req.params.id, req.body, req.actor)));

// ---- Navip ----

router.get('/navip', may('navip.records', 'view'), list((req) => navip.list(req.fund, req.query)));
router.get('/navip/rates', may('navip.records', 'view'), answer((req) => print.navipRates(req.fund, req.query)));
router.get('/navip/report', may('navip.reports', 'view'), asyncHandler(async (req, res) => listAnswer(res, await print.navipReport(req.fund, req.query))));
router.get('/navip/report/print', may('navip.reports', 'view'), pdf((req) => print.navipSchedule(req.fund, req.query, req.user)));
router.get('/navip/report/excel', may('navip.reports', 'view'), excel((req) => print.navipScheduleExcel(req.fund, req.query, req.user)));
router.get('/navip/:member', may('navip.records', 'view'), answer((req) => navip.get(req.fund, req.params.member, req.user)));
router.get('/navip/:member/print', may('navip.records', 'view'), pdf((req) => print.navipOne(req.fund, req.params.member, req.user)));
router.put('/navip/:member', requireAnyPrivilege([['navip.records', 'add'], ['navip.records', 'edit']]), asyncHandler(async (req, res, next) => {
  // a first record asks add; a change asks edit
  const had = await navipRepo.ofMember(Number.parseInt(req.params.member, 10) || 0);
  if (!req.can('navip.records', had ? 'edit' : 'add')) return next(forbidden());
  return res.json({ data: await navip.save(req.params.member, req.body, req.actor) });
}));

// ---- Claim Report ----

router.get('/reports', may('reports', 'view'), list((req) => print.report(req.query)));
router.get('/reports/print', may('reports', 'view'), pdf((req) => print.reportPaper(req.fund, req.query, req.user)));
router.get('/reports/excel', may('reports', 'view'), excel((req) => print.reportExcel(req.fund, req.query, req.user)));

// ---- Claim Application Approval: the payments ----

router.get('/payments', may('payments', 'view'), list((req) => service.paymentList(req.query)));
router.get('/payments/to-pay', may('payments', 'view'), answer(() => service.toPay()));
router.post('/payments', may('payments', 'add'), answer((req) => payments.enter(req.body, req.actor), 201));
router.get('/payments/:id', may('payments', 'view'), answer((req) => service.payment(req.params.id, req.user)));
router.get('/payments/:id/print', may('payments', 'view'), pdf((req) => print.paymentSchedule(req.fund, req.params.id, req.user)));
router.post('/payments/:id/approve', may('payments', 'approve'), requireConfirmed(), answer((req) => payments.approve(req.params.id, req.body, req.actor, req.user)));
router.post('/payments/:id/reject', may('payments', 'approve'), answer((req) => payments.reject(req.params.id, req.body, req.actor, req.user)));

// ---- Claim Application ----

router.get('/', may('register', 'view'), list((req) => service.list(req.query)));
router.get('/overview', may('register', 'view'), answer(() => service.overview()));
router.get('/start', may('register', 'view'), answer((req) => service.start(req.fund)));
router.get('/print', may('register', 'view'), pdf((req) => print.register(req.fund, req.query, req.user)));
router.get('/excel', may('register', 'view'), excel((req) => print.registerExcel(req.fund, req.query, req.user)));
router.get('/check', may('register', 'view'), answer(() => checks.check()));
router.get('/members/:id', requireAnyPrivilege([['claims.register', 'view'], ['members.register', 'view']]), answer((req) => service.memberFor(req.params.id)));
router.get('/documents/:id', requireAnyPrivilege([['claims.register', 'view'], ['accounts.documents', 'view']]), answer((req) => service.documentOf(req.params.id)));
router.get('/upload/template', may('register', 'add'), excel(() => upload.template()));
router.post('/upload/check', may('register', 'add'), parseValidatedExcel, answer((req) => upload.check(req.file)));
router.post('/upload', may('register', 'add'), parseValidatedExcel, answer((req) => upload.save(req.file, req.body, req.actor), 201));
router.post('/work-out', may('register', 'add'), answer((req) => work.check(req.body)));
router.post('/', may('register', 'add'), answer((req) => work.apply(req.body, req.actor), 201));
router.get('/:id', may('register', 'view'), answer((req) => service.get(req.params.id, req.user)));
router.get('/:id/print/:what', may('register', 'view'), pdf((req) => { if (!print.PAPERS.includes(req.params.what)) throw notFound('There is no such paper.'); return print.claimPaper(req.fund, req.params.id, req.params.what, req.user); }));
router.post('/:id/approve', may('register', 'approve'), requireConfirmed(), answer((req) => work.approve(req.params.id, req.body, req.actor, req.user)));
router.post('/:id/reject', may('register', 'approve'), answer((req) => work.reject(req.params.id, req.body, req.actor, req.user)));
router.post('/:id/reversal', may('payments', 'add'), answer((req) => payments.askReversal(req.params.id, req.body, req.actor)));
router.post('/:id/reversal/approve', may('payments', 'approve'), requireConfirmed(), answer((req) => payments.approveReversal(req.params.id, req.body, req.actor, req.user)));
router.post('/:id/reversal/reject', may('payments', 'approve'), answer((req) => payments.rejectReversal(req.params.id, req.body, req.actor, req.user)));

module.exports = router;
