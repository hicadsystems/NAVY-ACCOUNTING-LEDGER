'use strict';

const db = require('../../db');

/*
 * The lists the forms pick from: { name in the bundle: table }. Every row of each is read in dropdown
 * order, flagged active or not: the active ones fill the dropdowns, the inactive ones are kept apart so
 * a record that still holds one can show it.
 */
const LISTS = Object.freeze({
  ranks: 'ref_rank',
  states: 'ref_state',
  relationships: 'ref_relationship',
  banks: 'ref_bank',
});

async function fetchList(table) {
  return db.query(`SELECT id, name, code, is_active AS isActive FROM ${table} ORDER BY sort_order ASC, name ASC`);
}

/** Every local government, or one state's; active and inactive, flagged. */
async function fetchLocalGovernments(stateId = null) {
  return db.query(
    `SELECT id, state_id AS stateId, name, code, is_active AS isActive
       FROM ref_local_government
      ${stateId ? 'WHERE state_id = ?' : ''}
      ORDER BY state_id ASC, sort_order ASC, name ASC`,
    stateId ? [stateId] : []
  );
}

module.exports = {
  LISTS,
  fetchList,
  fetchLocalGovernments,
};
