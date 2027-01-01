'use strict';

/*
 * /api/loans, of the session's fund. Reading a list takes ?funds=all from a person who may work in every fund that lends. Every approval that
 * posts or decides asks Confirm It Is You, and refuses whoever entered it. `version` and `seen` come back as GET gave them.
 *
 *   loans.register
 *   GET  /                          ?tab=approve|progressing|repaid|closed|all&type=&batch=&status=&from=&to=&q=&page=&funds=    (view)
 *   GET  /overview                  the figures, what waits, and whether the register agrees with the ledger                       (view)
 *   GET  /print  /excel             the list, by the same filters       GET /check   the register against the ledger              (view)
 *   GET  /start                     what the forms pick from                                                                       (view)
 *   GET  /members/:id               a member's loans, in the funds of the person asking                                            (view)
 *   GET  /documents/:id             which payment, repayment, refund or claim a document came from                                 (view)
 *   POST /check                     { memberId, typeId, amount, months, effectiveOn, batch }   the tests, keeping nothing          (add)
 *   POST /                          the same and { remarks, notPassed }                                                            (add)
 *   GET  /upload/template           POST /upload/check  /upload    the file in the field `file`; notPassed: how many               (add)
 *   GET  /:id                       the loan: tests, schedule, what came, history, and what may be done                           (view)
 *   GET  /:id/print/:what           application | approval | schedule | card          GET /:id/schedule/excel                     (view)
 *   POST /:id/approve               { version, seen, reason }          /:id/reject { version, reason }                             (approve)
 *   POST /:id/stops                 { version, kind: stop|reactivate|retired, from, why }                                          (add)
 *   POST /:id/stops/approve         { version }                        /:id/stops/reject { version, reason }                       (approve)
 *
 *   loans.payments
 *   GET  /payments                  ?status=&q=&page=&funds=           GET /payments/to-pay    the approved loans not paid          (view)
 *   POST /payments                  { loanIds, batch, bankAccountId, chequeNumber, chequeDate }                                    (add)
 *   GET  /payments/:id              GET /payments/:id/print   /payments/:id/cpo                                                   (view)
 *   POST /payments/:id/approve      { version, seen }  /reject { version, reason }                                                 (approve)
 *   POST /payments/:id/reversal     { version, reason }                                                                            (add)
 *   POST /payments/:id/reversal/approve { version, open }   /reversal/reject { version, reason }                                  (approve)
 *
 *   GET  /refunds                   ?status=&q=&page=&funds=                                                                       (view)
 *   GET  /refunds/credit            the members with money in credit: ?q=&page=&funds=   and /print /excel                         (view)
 *   GET  /refunds/credit/:memberId  what a refund of this member starts from                                                       (view)
 *   POST /refunds                   { memberId, amount, bankAccountId, chequeNumber, chequeDate }                                  (add)
 *   GET  /refunds/:id               /refunds/:id/print   its payment voucher; approve, reject, reversal, reversal/approve, reversal/reject as of a payment
 *
 *   loans.repayments
 *   GET  /repayments                ?month=&tab=all|discrepancy|short|missed|over|matched|not-taken&type=&q=&page=&funds=   and /print /excel   (view)
 *   GET  /receipts                  what was recorded or uploaded: ?status=&q=&page=&funds=   GET /receipts/loans ?q=   those being repaid     (view)
 *   POST /receipts                  { loanId, amount, receivedOn, bankAccountId, reference, note }                                 (add)
 *   GET  /receipts/upload/template  POST /receipts/upload/check  /receipts/upload   with { receivedOn, bankAccountId, reference, note }  (add)
 *   GET  /receipts/:id              and approve, reject, reversal, reversal/approve, reversal/reject as of a payment
 *
 *   loans.types
 *   GET  /types                     types, rates, limits, and what waits       /types/print   /types/limits/print                 (view)
 *   GET  /types/:id                 one, with its changes                                                                          (view)
 *   POST /types                     { code, name, fundId, months, payCodes }   POST /types/rates { typeId, rate, from }            (add)
 *   PUT  /types/:id                 the same without the code, and { active }  POST /types/limits { typeId, amounts }              (edit)
 *   POST /types/:kind/:id/approve   kind: types | rates | limits    /reject { reason }                                             (approve)
 *
 *   loans.reports
 *   GET  /reports  /reports/print  /reports/excel   ?report=receivables|summary|behind|position|register|batch&type=&batch=&year=&only=yes&status=&from=&to=&q=&page=&funds=   (view)
 */
const express = require('express');
const service = require('./loans.service');
const work = require('./loans.work');
const payments = require('./loans.payments');
const repayments = require('./loans.repayments');
const refunds = require('./loans.refunds');
const setup = require('./loans.setup');
const upload = require('./loans.upload');
const print = require('./loans.print');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege } = require('../../middleware/access');
const { parseValidatedExcel } = require('../../middleware/upload');
const { asyncHandler, notFound } = require('../../shared/errors');
const { listAnswer, paging, sendPdf, sendExcel } = require('../../shared/request');

const may = (screen, action) => requirePrivilege(`loans.${screen}`, action);
const answer = (of, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await of(req) }); });
const list = (of) => asyncHandler(async (req, res) => listAnswer(res, await of(req)));
const pdf = (of) => asyncHandler(async (req, res) => sendPdf(res, await of(req)));
const excel = (of) => asyncHandler(async (req, res) => sendExcel(res, await of(req)));
// a table worked out once, on paper or in Excel
const paper = (of) => pdf(async (req) => print.onPaper(await of(req), req.user));
const sheet = (of) => excel(async (req) => print.inExcel(await of(req), req.user));

const router = express.Router();
router.use(requireAuth, requireFund);

// ---- Loan Type ----

router.get('/types', may('types', 'view'), answer((req) => setup.all(req.user)));
router.get('/types/print', may('types', 'view'), paper((req) => print.types(req.user)));
router.get('/types/limits/print', may('types', 'view'), paper((req) => print.limits(req.user)));
router.get('/types/:id', may('types', 'view'), answer((req) => setup.get(req.params.id, req.user)));
router.post('/types', may('types', 'add'), answer((req) => setup.enterType(null, req.body, req.actor), 201));
router.post('/types/rates', may('types', 'add'), answer((req) => setup.enterRate(req.body, req.actor), 201));
router.post('/types/limits', may('types', 'edit'), answer((req) => setup.enterLimits(req.body, req.actor), 201));
router.put('/types/:id', may('types', 'edit'), answer((req) => setup.enterType(req.params.id, req.body, req.actor)));
const kindOf = (req) => { if (!['types', 'rates', 'limits'].includes(req.params.kind)) throw notFound('That is not there.'); return req.params.kind; };
router.post('/types/:kind/:id/approve', may('types', 'approve'), requireConfirmed(), answer((req) => setup.approve(kindOf(req), req.params.id, req.actor)));
router.post('/types/:kind/:id/reject', may('types', 'approve'), answer((req) => setup.reject(kindOf(req), req.params.id, req.body, req.actor)));

// ---- Loan Reports ----

const PAGE = 25;
router.get('/reports', may('reports', 'view'), asyncHandler(async (req, res) => {
  const { rows, scope, ...r } = await print.report(req.fund, req.query);
  const p = paging(rows.length, req.query.page, PAGE);
  listAnswer(res, { ...p, rows: rows.slice(p.offset, p.offset + p.pageSize), meta: { report: r.key, fund: scope.name, mayAll: scope.mayAll, columns: r.columns, totals: r.totals, link: r.link, batches: r.batches, batch: r.batch, year: r.year, types: r.types } });
}));
router.get('/reports/print', may('reports', 'view'), paper((req) => print.report(req.fund, req.query)));
router.get('/reports/excel', may('reports', 'view'), sheet((req) => print.report(req.fund, req.query)));

// ---- Batch Approval, refunds, and repayments outside payroll: the same steps ----

/** The steps of what one person enters and another posts. */
function steps(path, screen, kind, module_) {
  router.get(`${path}/:id`, may(screen, 'view'), answer((req) => service.postedOne(kind, req.fund, req.params.id, req.user)));
  router.post(`${path}/:id/approve`, may(screen, 'approve'), requireConfirmed(), answer((req) => module_.approve(req.fund, req.params.id, req.body, req.actor, req.user)));
  router.post(`${path}/:id/reject`, may(screen, 'approve'), answer((req) => module_.reject(req.fund, req.params.id, req.body, req.actor, req.user)));
  router.post(`${path}/:id/reversal`, may(screen, 'add'), answer((req) => module_.askReversal(req.fund, req.params.id, req.body, req.actor)));
  router.post(`${path}/:id/reversal/approve`, may(screen, 'approve'), requireConfirmed(), answer((req) => module_.approveReversal(req.fund, req.params.id, req.body, req.actor, req.user)));
  router.post(`${path}/:id/reversal/reject`, may(screen, 'approve'), answer((req) => module_.rejectReversal(req.fund, req.params.id, req.body, req.actor, req.user)));
}

router.get('/payments', may('payments', 'view'), list((req) => service.postedList('payments', req.fund, req.query)));
router.get('/payments/to-pay', may('payments', 'view'), answer((req) => service.toPay(req.fund)));
router.post('/payments', may('payments', 'add'), answer((req) => payments.enter(req.fund, req.body, req.actor), 201));
router.get('/payments/:id/print', may('payments', 'view'), paper((req) => print.paymentList(req.fund, req.params.id, req.user)));
router.get('/payments/:id/cpo', may('payments', 'view'), excel((req) => print.cpoFile(req.fund, req.params.id, req.user)));
steps('/payments', 'payments', 'payments', payments);

router.get('/refunds', may('payments', 'view'), list((req) => service.postedList('refunds', req.fund, req.query)));
router.get('/refunds/credit', may('payments', 'view'), list((req) => service.creditList(req.fund, req.query)));
router.get('/refunds/credit/print', may('payments', 'view'), paper((req) => print.inCredit(req.fund, req.query)));
router.get('/refunds/credit/excel', may('payments', 'view'), sheet((req) => print.inCredit(req.fund, req.query)));
router.get('/refunds/credit/:memberId', may('payments', 'view'), answer((req) => service.refundStart(req.fund, req.params.memberId)));
router.post('/refunds', may('payments', 'add'), answer((req) => refunds.enter(req.fund, req.body, req.actor), 201));
router.get('/refunds/:id/print', may('payments', 'view'), pdf((req) => print.refundVoucher(req.fund, req.params.id, req.user)));
steps('/refunds', 'payments', 'refunds', refunds);

router.get('/repayments', may('repayments', 'view'), list((req) => service.month(req.fund, req.query)));
router.get('/repayments/print', may('repayments', 'view'), paper((req) => print.month(req.fund, req.query)));
router.get('/repayments/excel', may('repayments', 'view'), sheet((req) => print.month(req.fund, req.query)));
router.get('/receipts', may('repayments', 'view'), list((req) => service.postedList('repayments', req.fund, req.query)));
router.get('/receipts/loans', may('repayments', 'view'), answer((req) => service.repayable(req.fund, req.query)));
router.post('/receipts', may('repayments', 'add'), answer((req) => repayments.enter(req.fund, req.body, req.actor), 201));
router.get('/receipts/upload/template', may('repayments', 'add'), excel((req) => upload.repaymentTemplate(req.fund)));
router.post('/receipts/upload/check', may('repayments', 'add'), parseValidatedExcel, answer((req) => upload.checkRepayments(req.fund, req.file)));
router.post('/receipts/upload', may('repayments', 'add'), parseValidatedExcel, answer((req) => upload.saveRepayments(req.fund, req.file, req.body, req.actor), 201));
steps('/receipts', 'repayments', 'repayments', repayments);

// ---- Loan Register ----

router.get('/', may('register', 'view'), list((req) => service.list(req.fund, req.query)));
router.get('/overview', may('register', 'view'), answer((req) => service.overview(req.fund, req.query)));
router.get('/print', may('register', 'view'), paper((req) => print.register(req.fund, req.query)));
router.get('/excel', may('register', 'view'), sheet((req) => print.register(req.fund, req.query)));
router.get('/check', may('register', 'view'), answer(async (req) => service.check((await service.scopeOf(req.fund, req.query)).fundIds)));
router.get('/start', may('register', 'view'), answer((req) => service.start(req.fund)));
router.get('/members/:id', may('register', 'view'), answer((req) => service.ofMember(req.params.id)));
router.get('/documents/:id', may('register', 'view'), answer((req) => service.documentOf(req.params.id)));
router.get('/upload/template', may('register', 'add'), excel((req) => upload.template(req.fund)));
router.post('/upload/check', may('register', 'add'), parseValidatedExcel, answer((req) => upload.check(req.fund, req.file)));
router.post('/upload', may('register', 'add'), parseValidatedExcel, answer((req) => upload.save(req.fund, req.file, req.body, req.actor), 201));
router.post('/check', may('register', 'add'), answer((req) => work.check(req.fund, req.body)));
router.post('/', may('register', 'add'), answer((req) => work.apply(req.fund, req.body, req.actor), 201));
router.get('/:id', may('register', 'view'), answer((req) => service.get(req.fund, req.params.id, req.user)));
router.get('/:id/print/:what', may('register', 'view'), pdf((req) => { if (!print.PAPERS.includes(req.params.what)) throw notFound('There is no such paper.'); return print.paper(req.fund, req.params.id, req.params.what, req.user); }));
router.get('/:id/schedule/excel', may('register', 'view'), excel((req) => print.scheduleExcel(req.fund, req.params.id, req.user)));
router.post('/:id/approve', may('register', 'approve'), requireConfirmed(), answer((req) => work.approve(req.fund, req.params.id, req.body, req.actor, req.user)));
router.post('/:id/reject', may('register', 'approve'), answer((req) => work.reject(req.fund, req.params.id, req.body, req.actor, req.user)));
router.post('/:id/stops', may('register', 'add'), answer((req) => work.enterStop(req.fund, req.params.id, req.body, req.actor), 201));
router.post('/:id/stops/approve', may('register', 'approve'), requireConfirmed(), answer((req) => work.approveStop(req.fund, req.params.id, req.body, req.actor, req.user)));
router.post('/:id/stops/reject', may('register', 'approve'), answer((req) => work.rejectStop(req.fund, req.params.id, req.body, req.actor, req.user)));

module.exports = router;
