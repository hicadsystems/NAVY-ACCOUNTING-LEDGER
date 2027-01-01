'use strict';

/*
 * /api/school. The records belong to no fund; what is posted goes to the fund chosen under Accounts, whatever fund the session is in.
 *
 *   GET  /overview                                    the counts of the records                   (school.home view)
 *   GET  /options                                     what the forms choose from                  (any screen of the school)
 *   GET  /students  ?tab=current|former|link &q &schoolId &page     /students/print               (school.students view)
 *   GET  /students/:id     GET /students/:id/proposals     who an old parent name might be        (school.students view)
 *   POST /students         PUT /students/:id          with the version it was opened at           (school.students add | edit)
 *   POST /students/:id/status { to: 'left' | 'back', on, reason }    /students/:id/parent         (school.students edit)
 *   GET  /upload/template     POST /upload/check  /upload    the file in the field `file`         (school.students add)
 *   GET  /members  ?q      GET /members/:id/children    a parent from the register                (school.students view)
 *   GET  /parents  /guardians  ?q &page     GET /people  ?q     GET /people/:id                   (school.parents view)
 *   POST /people { role }  PUT /people/:id                                                        (school.parents add | edit)
 *   GET  /schools  /classes  /fees  /amounts          /schools and /fees also /print and /export  (school.setup view)
 *   POST /schools  /classes  /fees  /amounts          PUT /schools/:id  /classes/:id  /fees/:id   (school.setup add | edit)
 *   POST /schools/:id/use  /classes/:id/use { active }                                            (school.setup edit)
 *   POST /amounts/:id/approve   Confirm It Is You     /amounts/:id/reject { reason }              (school.setup approve)
 *   GET  /accounts  /accounts/choices ?fund=    POST /accounts    /accounts/:id/approve | reject  (school.setup view | edit | approve)
 *   GET  /terms  /terms/preview ?starts=         POST /terms                                      (school.terms view | add)
 *   GET  /payments/options  /schedule  /standing  /uploads  /uploads/:id (/lines /matches)  /differences  /defaulters (/:id)
 *                                                                                                 (school.payments view)
 *   POST /payments/check  /uploads  /uploads/:id/lines/:line  /send  /aside  /defaulters  /defaulters/:id/pay  (school.payments add)
 *   GET  /claims  /claims/options  /claims/:id  /claims/of/:student  /deductions  /deductions/:id (school.claims view)
 *   POST /claims  /claims/upload(/check)  /deductions  /deductions/upload(/check)                 (school.claims add)
 *   Each of /terms, /payments/uploads, /claims and /deductions: POST /:id/reversal (add); /:id/approve and
 *   /:id/reversal/approve (approve, Confirm It Is You); /:id/reject and /:id/reversal/reject (approve)
 *   GET  /find ?q=             a student, by number or name                    (students, claims, payments or reports view)
 *   GET  /check                   the records beside the ledger                                   (school.home view)
 *   GET  /documents/:id           the record a document was posted for                            (any screen of the school)
 *   GET  /reports/students/:id    a student's claim and payment history (students or reports view), also /print (school.reports view)
 *   GET  /reports/roll  /reports/summary              each also /print and /export                (school.reports view)
 */
const express = require('express');
const students = require('./students.service');
const people = require('./people.service');
const setup = require('./setup.service');
const upload = require('./upload.service');
const reports = require('./reports.service');
const accounts = require('./accounts.service');
const terms = require('./terms.service');
const payments = require('./payments.service');
const claims = require('./claims.service');
const deductions = require('./deductions.service');
const money = require('./money.reports');
const { check } = require('./check.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { parseValidatedExcel } = require('../../middleware/upload');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendExcel, sendPdf, toId } = require('../../shared/request');

const router = express.Router();
router.use(requireAuth);

const may = (screen, action) => requirePrivilege(`school.${screen}`, action);
const anyOf = (...screens) => requireAnyPrivilege(screens.map((s) => [`school.${s}`, 'view']));
const who = (req) => ({ user: req.user, actor: req.actor });
/** A route that answers what `work` gives. */
const json = (work, status = 200) => asyncHandler(async (req, res) => { res.status(status).json({ data: await work(req) }); });
const list = (work) => asyncHandler(async (req, res) => listAnswer(res, await work(req)));
const pdf = (work) => asyncHandler(async (req, res) => sendPdf(res, await work(req)));
const xlsx = (work) => asyncHandler(async (req, res) => sendExcel(res, await work(req)));

router.get('/overview', may('home', 'view'), json((req) => reports.overview(req.user)));
router.get('/options', anyOf('home', 'students', 'parents', 'setup', 'reports', 'payments', 'claims', 'terms'), json(() => setup.options()));

router.get('/students', may('students', 'view'), list((req) => students.list(req.query)));
router.get('/students/print', may('students', 'view'), pdf((req) => reports.printStudents(req.query, req.user.fullName)));
router.get('/students/:id', may('students', 'view'), json((req) => students.get(req.params.id)));
router.get('/students/:id/proposals', may('students', 'view'), json((req) => students.proposals(req.params.id)));
router.post('/students', may('students', 'add'), json((req) => students.create(req.body, who(req)), 201));
router.put('/students/:id', may('students', 'edit'), json((req) => students.update(req.params.id, req.body, who(req))));
router.post('/students/:id/status', may('students', 'edit'), json((req) => students.setStatus(req.params.id, req.body || {}, who(req))));
router.post('/students/:id/parent', may('students', 'edit'), json((req) => students.linkParent(req.params.id, req.body || {}, who(req))));

router.get('/upload/template', may('students', 'add'), xlsx(() => upload.template()));
router.post('/upload/check', may('students', 'add'), parseValidatedExcel, json((req) => upload.check(req.file)));
router.post('/upload', may('students', 'add'), parseValidatedExcel, json((req) => upload.save(req.file, who(req)), 201));

router.get('/members', may('students', 'view'), json((req) => students.memberOptions(req.query)));
router.get('/members/:id/children', may('students', 'view'), json((req) => students.ofMember(req.params.id)));

router.get('/parents', may('parents', 'view'), list((req) => people.list('parents', req.query)));
router.get('/guardians', may('parents', 'view'), list((req) => people.list('guardians', req.query)));
router.get('/people', anyOf('parents', 'students'), json((req) => people.options(req.query)));
router.get('/people/:id', may('parents', 'view'), json((req) => people.get(req.params.id)));
router.post('/people', may('parents', 'add'), json((req) => people.create(req.body, who(req)), 201));
router.put('/people/:id', may('parents', 'edit'), json((req) => people.update(req.params.id, req.body, who(req))));

router.get('/schools', may('setup', 'view'), list((req) => setup.schools(req.query)));
router.get('/schools/print', may('setup', 'view'), pdf((req) => reports.printSchools(req.query, req.user.fullName)));
router.get('/schools/export', may('setup', 'view'), xlsx((req) => reports.exportSchools(req.query, req.user.fullName)));
router.post('/schools', may('setup', 'add'), json((req) => setup.createSchool(req.body, req.actor), 201));
router.put('/schools/:id', may('setup', 'edit'), json((req) => setup.updateSchool(req.params.id, req.body, req.actor)));
router.post('/schools/:id/use', may('setup', 'edit'), json((req) => setup.useSchool(req.params.id, req.body, req.actor)));
router.get('/classes', may('setup', 'view'), json(() => setup.classes()));
router.post('/classes', may('setup', 'add'), json((req) => setup.createClass(req.body, req.actor), 201));
router.put('/classes/:id', may('setup', 'edit'), json((req) => setup.updateClass(req.params.id, req.body, req.actor)));
router.post('/classes/:id/use', may('setup', 'edit'), json((req) => setup.useClass(req.params.id, req.body, req.actor)));
router.get('/fees', may('setup', 'view'), json((req) => setup.fees(req.query)));
router.get('/fees/print', may('setup', 'view'), pdf((req) => reports.printFees(req.query, req.user.fullName)));
router.get('/fees/export', may('setup', 'view'), xlsx((req) => reports.exportFees(req.query, req.user.fullName)));
router.post('/fees', may('setup', 'add'), json((req) => setup.createFee(req.body, req.actor), 201));
router.put('/fees/:id', may('setup', 'edit'), json((req) => setup.updateFee(req.params.id, req.body, req.actor)));
router.get('/amounts', may('setup', 'view'), json((req) => setup.amounts(req.user)));
router.post('/amounts', may('setup', 'add'), json((req) => setup.enterAmounts(req.body, req.actor), 201));
router.post('/amounts/:id/approve', may('setup', 'approve'), requireConfirmed(), json((req) => setup.approveAmounts(req.params.id, req.actor)));
router.post('/amounts/:id/reject', may('setup', 'approve'), json((req) => setup.rejectAmounts(req.params.id, req.body, req.actor)));

router.get('/accounts', may('setup', 'view'), json((req) => accounts.accounts(req.user)));
router.get('/accounts/choices', may('setup', 'edit'), json((req) => accounts.choices(req.query.fund)));
router.post('/accounts', may('setup', 'edit'), json((req) => accounts.enter(req.body, req.actor), 201));
router.post('/accounts/:id/approve', may('setup', 'approve'), requireConfirmed(), json((req) => accounts.approve(req.params.id, req.actor)));
router.post('/accounts/:id/reject', may('setup', 'approve'), json((req) => accounts.reject(req.params.id, req.body, req.actor)));

router.get('/terms', may('terms', 'view'), json((req) => terms.overview(req.user)));
router.get('/terms/preview', may('terms', 'view'), json((req) => terms.propose(req.query)));
router.post('/terms', may('terms', 'add'), json((req) => terms.enter(req.body, req.actor), 201));

router.get('/payments/options', may('payments', 'view'), json(() => payments.options()));
router.get('/payments/schedule', may('payments', 'view'), list((req) => payments.schedule(req.query)));
router.get('/payments/schedule/print', may('payments', 'view'), pdf((req) => money.printSchedule(req.query, req.user.fullName)));
router.get('/payments/schedule/export', may('payments', 'view'), xlsx((req) => money.exportSchedule(req.query, req.user.fullName)));
router.get('/payments/standing', may('payments', 'view'), json((req) => payments.standing(req.query)));
router.get('/payments/template', may('payments', 'add'), xlsx(() => payments.template()));
router.post('/payments/check', may('payments', 'add'), parseValidatedExcel, json((req) => payments.check(req.file, req.body)));
router.get('/payments/uploads', may('payments', 'view'), list((req) => payments.uploads(req.query)));
router.post('/payments/uploads', may('payments', 'add'), parseValidatedExcel, json((req) => payments.save(req.file, req.body, req.actor), 201));
router.get('/payments/uploads/:id', may('payments', 'view'), json((req) => payments.get(req.params.id, req.user)));
router.get('/payments/uploads/:id/lines', may('payments', 'view'), list((req) => payments.uploadLines(req.params.id, req.query)));
router.get('/payments/uploads/:id/matches', may('payments', 'add'), json((req) => payments.matches(req.params.id, req.query)));
router.post('/payments/uploads/:id/lines/:line', may('payments', 'add'), json((req) => payments.settle(req.params.id, req.params.line, req.body, req.actor)));
router.post('/payments/uploads/:id/send', may('payments', 'add'), json((req) => payments.send(req.params.id, req.body, req.actor)));
router.post('/payments/uploads/:id/aside', may('payments', 'add'), json((req) => payments.setAside(req.params.id, req.body, req.actor)));
router.get('/payments/differences', may('payments', 'view'), list((req) => payments.lines(req.query)));
router.get('/payments/differences/print', may('payments', 'view'), pdf((req) => money.printDifferences(req.query, req.user.fullName)));
router.get('/payments/differences/export', may('payments', 'view'), xlsx((req) => money.exportDifferences(req.query, req.user.fullName)));
router.get('/payments/defaulters', may('payments', 'view'), list((req) => payments.defaulters(req.query)));
router.get('/payments/defaulters/print', may('payments', 'view'), pdf((req) => money.printDefaulters(req.query, req.user.fullName)));
router.get('/payments/defaulters/export', may('payments', 'view'), xlsx((req) => money.exportDefaulters(req.query, req.user.fullName)));
router.get('/payments/defaulters/:id', may('payments', 'view'), json((req) => payments.defaulter(req.params.id)));
router.post('/payments/defaulters', may('payments', 'add'), json((req) => payments.recordSchool(req.body || {}, req.actor)));
router.post('/payments/defaulters/:id/pay', may('payments', 'add'), json((req) => payments.payLate(req.params.id, req.body, req.actor), 201));

router.get('/claims', may('claims', 'view'), list((req) => claims.list(req.query)));
router.get('/claims/options', may('claims', 'view'), json(() => claims.options()));
router.get('/claims/print', may('claims', 'view'), pdf((req) => money.printClaims(req.query, req.user.fullName)));
router.get('/claims/export', may('claims', 'view'), xlsx((req) => money.exportClaims(req.query, req.user.fullName)));
router.get('/claims/preview', may('claims', 'add'), json((req) => claims.propose(req.query.studentId)));
router.get('/claims/template', may('claims', 'add'), xlsx(() => claims.template()));
router.post('/claims/upload/check', may('claims', 'add'), parseValidatedExcel, json((req) => claims.check(req.file)));
router.post('/claims/upload', may('claims', 'add'), parseValidatedExcel, json((req) => claims.save(req.file, req.body, req.actor), 201));
router.get('/claims/of/:id', may('claims', 'view'), json((req) => claims.ofStudent(req.params.id)));
router.get('/claims/of/:id/print', may('claims', 'view'), pdf((req) => money.printClaimSummary(req.params.id, req.user.fullName)));
router.get('/claims/:id', may('claims', 'view'), json((req) => claims.get(req.params.id, req.user)));
router.post('/claims', may('claims', 'add'), json((req) => claims.enter(req.body, req.actor), 201));

router.get('/deductions', may('claims', 'view'), list((req) => deductions.list(req.query)));
router.get('/deductions/preview', may('claims', 'add'), json((req) => deductions.propose(req.query)));
router.get('/deductions/template', may('claims', 'add'), xlsx(() => deductions.template()));
router.post('/deductions/upload/check', may('claims', 'add'), parseValidatedExcel, json((req) => deductions.check(req.file)));
router.post('/deductions/upload', may('claims', 'add'), parseValidatedExcel, json((req) => deductions.save(req.file, req.body, req.actor), 201));
router.get('/deductions/:id', may('claims', 'view'), json((req) => deductions.get(req.params.id, req.user)));
router.post('/deductions', may('claims', 'add'), json((req) => deductions.enter(req.body || {}, req.actor), 201));

// the second person, and the reversal: the same for each of the four
for (const [path, screen, of] of [['/terms', 'terms', terms], ['/payments/uploads', 'payments', payments], ['/claims', 'claims', claims], ['/deductions', 'claims', deductions]]) {
  // a term concerns every child of the scheme, so nobody is kept from it for their own; the others need to know who asks
  const second = (req) => (of === terms ? req.actor : who(req));
  router.post(`${path}/:id/approve`, may(screen, 'approve'), requireConfirmed(), json((req) => of.approve(req.params.id, req.body, second(req))));
  router.post(`${path}/:id/reject`, may(screen, 'approve'), json((req) => of.reject(req.params.id, req.body, req.actor)));
  router.post(`${path}/:id/reversal`, may(screen, 'add'), json((req) => of.askReversal(req.params.id, req.body, req.actor)));
  router.post(`${path}/:id/reversal/approve`, may(screen, 'approve'), requireConfirmed(), json((req) => of.approveReversal(req.params.id, req.body, second(req))));
  router.post(`${path}/:id/reversal/reject`, may(screen, 'approve'), json((req) => of.refuseReversal(req.params.id, req.body, req.actor)));
}

router.get('/find', anyOf('students', 'claims', 'payments', 'reports'), json((req) => students.find(req.query)));
router.get('/check', may('home', 'view'), json(() => check()));
router.get('/documents/:id', anyOf('home', 'payments', 'claims', 'terms'), json((req) => money.ofDocument(toId(req.params.id) || 0, req.user)));
router.get('/reports/students/:id', anyOf('reports', 'students'), json((req) => money.studentMoney(req.params.id)));
router.get('/reports/students/:id/print', may('reports', 'view'), pdf((req) => money.printStudentMoney(req.params.id, req.user.fullName)));

router.get('/reports/roll', may('reports', 'view'), list((req) => reports.roll(req.query)));
router.get('/reports/roll/print', may('reports', 'view'), pdf((req) => reports.printRoll(req.query, req.user.fullName)));
router.get('/reports/roll/export', may('reports', 'view'), xlsx((req) => reports.exportRoll(req.query, req.user.fullName)));
router.get('/reports/summary', may('reports', 'view'), json(() => reports.summary()));
router.get('/reports/summary/print', may('reports', 'view'), pdf((req) => reports.printSummary(req.user.fullName)));
router.get('/reports/summary/export', may('reports', 'view'), xlsx((req) => reports.exportSummary(req.user.fullName)));

module.exports = router;
