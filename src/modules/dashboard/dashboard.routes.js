'use strict';

/* GET /api/dashboard (dashboard.home view): the session's fund's figures, or { fund: null } before there is one. */
const express = require('express');
const service = require('./dashboard.service');
const { requireAuth } = require('../../middleware/auth');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();
router.use(requireAuth);
router.get('/', requirePrivilege('dashboard.home', 'view'), asyncHandler(async (req, res) => { res.json({ data: await service.get(req.user) }); }));

module.exports = router;
