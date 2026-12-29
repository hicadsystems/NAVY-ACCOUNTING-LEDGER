'use strict';

/*
 * /api/school. The records belong to no fund.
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
 *   GET  /reports/roll  /reports/summary              each also /print and /export                (school.reports view)
 */
const express = require('express');
const students = require('./students.service');
const people = require('./people.service');
const setup = require('./setup.service');
const upload = require('./upload.service');
const reports = require('./reports.service');
const { requireAuth, requireConfirmed } = require('../../middleware/auth');
const { requirePrivilege, requireAnyPrivilege } = require('../../middleware/access');
const { parseValidatedExcel } = require('../../middleware/upload');
const { asyncHandler } = require('../../shared/errors');
const { listAnswer, sendExcel, sendPdf } = require('../../shared/request');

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

router.get('/overview', may('home', 'view'), json(() => reports.overview()));
router.get('/options', anyOf('home', 'students', 'parents', 'setup', 'reports'), json(() => setup.options()));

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

router.get('/reports/roll', may('reports', 'view'), list((req) => reports.roll(req.query)));
router.get('/reports/roll/print', may('reports', 'view'), pdf((req) => reports.printRoll(req.query, req.user.fullName)));
router.get('/reports/roll/export', may('reports', 'view'), xlsx((req) => reports.exportRoll(req.query, req.user.fullName)));
router.get('/reports/summary', may('reports', 'view'), json(() => reports.summary()));
router.get('/reports/summary/print', may('reports', 'view'), pdf((req) => reports.printSummary(req.user.fullName)));
router.get('/reports/summary/export', may('reports', 'view'), xlsx((req) => reports.exportSummary(req.user.fullName)));

module.exports = router;
