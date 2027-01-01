'use strict';

/*
 * /api/members. The members belong to no fund. NO ROUTE HERE, OR ANYWHERE, ADDS, CHANGES OR REMOVES ONE: they are
 * payroll's (tests/db/members-guard.test.js goes through every route of the app to prove it).
 *
 *   GET  /            ?tab=active|left|all&class=&q=&page=                                   (members.register view)
 *   GET  /print       ?tab=&class=&q=   the whole list on paper                               (members.register view)
 *   GET  /options     ?q=&page=   ten at a time for the search select       (view of members.register, members.refresh, admin.users, loans.register, claims.register or navip.records)
 *   GET  /:id   /:id/family   /:id/accounts   /:id/contributions ?fund=                      (members.register view)
 *   GET  /:id/statement       ?account=&from=&to=&page=                                      (members.register view)
 *   GET  /:id/statement/print ?account=&from=&to=                                            (members.register view)
 *   GET  /:id/documents       ?page=                        (members.register and accounts.documents view)
 *
 *   GET  /refresh     how the last one went, what payroll did not send, whether one asks     (members.refresh view)
 *   GET  /refresh/runs ?page=      GET /refresh/runs/:run/changes ?kind=&page=
 *   POST /refresh     starts one, 202 at once                                                (members.refresh add)
 *   POST /refresh/runs/:run/go-on  answers a run that stopped to ask; Confirm It Is You      (members.refresh approve)
 *   GET  /settle ?page=     POST /settle/:question { answer, otherId, reason, version }      (view; add)
 *   POST /settle/:question/approve { version }   Confirm It Is You     /refuse { reason, version }     (approve)
 *
 *   GET  /:id/beneficiaries         GET /:id/beneficiaries/history ?page=              (members.beneficiaries view)
 *   PUT  /:id/beneficiaries         { rows, inForce, waiting, version }: the whole list, sent for approval  (add or edit)
 *   POST /:id/beneficiaries/approve { waiting, version }  Confirm It Is You     /reject { reason, ... }     (approve)
 */
const express = require('express');
const service = require('./members.service');
const print = require('./members.print');
const runs = require('./members.runs');
const settle = require('./members.settle');
const beneficiaries = require('./beneficiaries.service');
const contributions = require('../contributions/contributions.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');
const { toId, listAnswer, sendPdf } = require('../../shared/request');

const register = requirePrivilege('members.register', 'view');
const refresh = (action) => requirePrivilege('members.refresh', action);
const people = (action) => requirePrivilege('members.beneficiaries', action);
const memberId = async (req) => (await service.find(req.params.id)).id;

const router = express.Router();
router.use(requireAuth);

router.get('/', register, asyncHandler(async (req, res) => listAnswer(res, await service.list(req.query))));
router.get('/print', register, asyncHandler(async (req, res) => sendPdf(res, await print.printList(req.query, req.user))));
router.get('/options', requireAnyPrivilege([['members.register', 'view'], ['members.refresh', 'view'], ['admin.users', 'view'], ['loans.register', 'view'], ['claims.register', 'view'], ['navip.records', 'view']]), asyncHandler(async (req, res) => {
  const { rows, more } = await service.options(req.query);
  res.json({ data: rows, meta: { more } });
}));

router.get('/refresh', refresh('view'), asyncHandler(async (_req, res) => { res.json({ data: await runs.state() }); }));
router.post('/refresh', refresh('add'), asyncHandler(async (req, res) => { res.status(202).json({ data: await runs.begin(req.actor) }); }));
router.get('/refresh/runs', refresh('view'), asyncHandler(async (req, res) => listAnswer(res, await runs.runs(req.query))));
router.get('/refresh/runs/:run/changes', refresh('view'), asyncHandler(async (req, res) => listAnswer(res, await runs.changes(req.params.run, req.query))));
router.post('/refresh/runs/:run/go-on', refresh('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.status(202).json({ data: await runs.begin(req.actor, toId(req.params.run) || -1) }); }));

router.get('/settle', refresh('view'), asyncHandler(async (req, res) => listAnswer(res, await settle.list(req.query, req.user))));
router.post('/settle/:question', refresh('add'), asyncHandler(async (req, res) => { res.json({ data: await settle.propose(req.params.question, req.body, req.user, req.actor) }); }));
router.post('/settle/:question/approve', refresh('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await settle.approve(req.params.question, req.body, req.user, req.actor) }); }));
router.post('/settle/:question/refuse', refresh('approve'), asyncHandler(async (req, res) => { res.json({ data: await settle.refuse(req.params.question, req.body, req.actor) }); }));

router.get('/:id', register, asyncHandler(async (req, res) => { res.json({ data: await service.get(req.params.id, req.user) }); }));
router.get('/:id/family', register, asyncHandler(async (req, res) => { res.json({ data: await service.family(req.params.id) }); }));
router.get('/:id/accounts', register, asyncHandler(async (req, res) => { res.json({ data: await service.accounts(req.params.id) }); }));
router.get('/:id/contributions', register, asyncHandler(async (req, res) => { res.json({ data: await contributions.ofMember(await service.find(req.params.id)) }); }));
router.get('/:id/statement', register, asyncHandler(async (req, res) => listAnswer(res, await service.statement(req.params.id, req.query, req.user.fund))));
router.get('/:id/statement/print', register, asyncHandler(async (req, res) => sendPdf(res, await print.printStatement(req.params.id, req.query, req.user))));
router.get('/:id/documents', register, requirePrivilege('accounts.documents', 'view'), asyncHandler(async (req, res) => listAnswer(res, await service.memberDocuments(req.params.id, req.query))));

router.get('/:id/beneficiaries', people('view'), asyncHandler(async (req, res) => { res.json({ data: await beneficiaries.get(await memberId(req), req.user) }); }));
router.get('/:id/beneficiaries/history', people('view'), asyncHandler(async (req, res) => listAnswer(res, await beneficiaries.history(await memberId(req), req.query))));
router.put('/:id/beneficiaries', requireAnyPrivilege([['members.beneficiaries', 'add'], ['members.beneficiaries', 'edit']]), asyncHandler(async (req, res) => {
  res.json({ data: await beneficiaries.save(await memberId(req), req.body, req.user, req.actor, req.can) });
}));
router.post('/:id/beneficiaries/approve', people('approve'), requireConfirmed(), asyncHandler(async (req, res) => { res.json({ data: await beneficiaries.approve(await memberId(req), req.body, req.user, req.actor) }); }));
router.post('/:id/beneficiaries/reject', people('approve'), asyncHandler(async (req, res) => { res.json({ data: await beneficiaries.reject(await memberId(req), req.body, req.user, req.actor) }); }));

module.exports = router;
