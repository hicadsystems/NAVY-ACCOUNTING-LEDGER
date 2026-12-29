'use strict';

const express = require('express');
const lookupsService = require('./lookups.service');
const { TABLES } = require('../tables/tables.config');
const { requireAuth } = require('../../middleware/auth');
const { requireAnyPrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();

router.use(requireAuth);
// the lists are read by the screens that pick from them: the Static Tables, and a member's beneficiaries
router.use(requireAnyPrivilege([...TABLES.map((t) => [`tables.${t.slug}`, 'view']), ['members.beneficiaries', 'view']]));

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ data: await lookupsService.getAllLookups() });
  })
);

router.get(
  '/lgas',
  asyncHandler(async (req, res) => {
    res.json({ data: await lookupsService.getLocalGovernments(req.query.stateId) });
  })
);

module.exports = router;
