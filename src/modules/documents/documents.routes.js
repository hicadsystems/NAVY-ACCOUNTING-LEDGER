'use strict';

/*
 * /api/documents (screen accounts.documents), always in the session's fund. A document of another fund is not found.
 *
 *   GET  /            ?month=YYYYMM|all&kind=&status=&q=&page=        (view)
 *   GET  /print       ?month=&kind=&status=&q=   the whole list on paper  (view)
 *   GET  /start       the open month and the bank account             (add)
 *   GET  /accounts    ?q=&page=&usable=1    the account box, 10 a time (add or edit, or Account History's view)
 *   GET  /:id         GET /:id/lines ?page=     GET /:id/print        (view)
 *   POST /            { kind, date, reference, narration, lines, send, requestKey }        (add)
 *   PUT  /:id         the same, with version                          (edit)
 *   DELETE /:id       { version }                                     (delete)
 *   POST /:id/send    { version }                                     (add)
 *   POST /:id/reject  { version, reason }                             (approve)
 *   POST /:id/approve { version }              Confirm It Is You      (approve)
 *   POST /:id/reverse { version, date, reason } Confirm It Is You     (add)
 */
const express = require('express');
const service = require('./documents.service');
const { printList, printVoucher } = require('./documents.print');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requireFund } = require('../../middleware/fund');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendPdf } = require('../../shared/request');

const SCREEN = 'accounts.documents';
const may = (action) => requirePrivilege(SCREEN, action);
const answer = (work, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await work(req) }); });
const router = express.Router();
router.use(requireAuth, requireFund);

router.get('/', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.list(req.fund, req.query))));
router.get('/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await printList(req.fund, req.query, req.user.fullName))));
router.get('/start', may('add'), answer((req) => service.start(req.fund)));
router.get('/accounts', requireAnyPrivilege([[SCREEN, 'add'], [SCREEN, 'edit'], ['accounts.history', 'view']]), answer((req) => service.accountOptions(req.fund, req.query)));
router.get('/:id', may('view'), answer((req) => service.get(req.fund, req.params.id, req.user)));
router.get('/:id/lines', may('view'), asyncHandler(async (req, res) => listAnswer(res, await service.moreLines(req.fund, req.params.id, req.query.page))));
router.get('/:id/print', may('view'), asyncHandler(async (req, res) => sendPdf(res, await printVoucher(req.fund, req.params.id, req.user.fullName))));

// what was done, then the document as it now is
const after = (work, status) => answer(async (req) => {
  const done = await work(req);
  return service.get(req.fund, done.id, req.user);
}, status);
router.post('/', may('add'), after((req) => service.create(req.fund, req.body, req.actor), 201));
router.put('/:id', may('edit'), after((req) => service.update(req.fund, req.params.id, req.body, req.actor)));
router.delete('/:id', may('delete'), answer((req) => service.discard(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/send', may('add'), after((req) => service.send(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/reject', may('approve'), after((req) => service.reject(req.fund, req.params.id, req.body, req.actor)));
router.post('/:id/approve', may('approve'), requireConfirmed(), after((req) => service.approve(req.fund, req.params.id, req.body, req.user, req.actor)));
router.post('/:id/reverse', may('add'), requireConfirmed(), after((req) => service.reverse(req.fund, req.params.id, req.body, req.actor), 201));

module.exports = router;
