'use strict';

const lookupsRepo = require('./lookups.repo');
const { badRequest } = require('../../shared/errors');

const strip = ({ isActive, ...rest }) => rest;
const activeOf = (rows) => rows.filter((r) => r.isActive).map(strip);
const inactiveOf = (rows) => rows.filter((r) => !r.isActive).map(strip);

/** Every dropdown list: the active rows, and under `inactive` the rest of any list that has some. */
async function getAllLookups() {
  const entries = Object.entries(lookupsRepo.LISTS);
  const results = await Promise.all([
    ...entries.map(([, table]) => lookupsRepo.fetchList(table)),
    lookupsRepo.fetchLocalGovernments(),
  ]);
  const bundle = { inactive: {} };
  [...entries.map(([key]) => key), 'localGovernments'].forEach((key, i) => {
    bundle[key] = activeOf(results[i]);
    const off = inactiveOf(results[i]);
    if (off.length) bundle.inactive[key] = off;
  });
  return bundle;
}

/** The active local governments of one state, or of all. */
async function getLocalGovernments(stateIdRaw) {
  if (!stateIdRaw) return activeOf(await lookupsRepo.fetchLocalGovernments());
  const stateId = Number.parseInt(stateIdRaw, 10);
  if (!Number.isFinite(stateId) || stateId <= 0) {
    throw badRequest('stateId must be a positive integer.');
  }
  return activeOf(await lookupsRepo.fetchLocalGovernments(stateId));
}

module.exports = {
  getAllLookups,
  getLocalGovernments,
};
