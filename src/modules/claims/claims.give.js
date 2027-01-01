'use strict';

/*
 * When two member records are found to be one person (members.settle.js), the newer gives the older its claims and its NAVIP record.
 * It is refused, with what to do, when the two would then hold what a member may hold once: two NAVIP records, two standing claims of
 * one kind (or for one dependant), or a Discharge beside any other standing claim.
 *
 *   giveClaims(tx, fromId, toId)    in the caller's transaction
 */
const db = require('../../db');
const { conflict } = require('../../shared/errors');

const STANDING = "status NOT IN ('rejected', 'reversed')";

async function giveClaims(tx, fromId, toId) {
  const conn = tx.connection;
  const records = await db.query('SELECT member_id FROM navip_records WHERE member_id IN (?, ?) FOR UPDATE', [fromId, toId], conn);
  if (records.length > 1) throw conflict('Both have a Navip record. Keep one: change the other’s dates to match on Navip, then ask the administrator to remove it, and settle the numbers again.', 'TWO_NAVIP_RECORDS');
  const standing = await db.query(`SELECT c.id, c.member_id, c.one_key, t.calculation FROM claims c JOIN claim_types t ON t.id = c.type_id WHERE c.member_id IN (?, ?) AND c.${STANDING} FOR UPDATE`, [fromId, toId], conn);
  const given = standing.filter((c) => c.member_id === fromId);
  const kept = standing.filter((c) => c.member_id === toId);
  const keyAfter = (c) => { const [type, , ...rest] = c.one_key.split(':'); return [type, String(toId), ...rest].join(':'); }; // type:member[:dependant]
  const clash = given.some((c) => kept.some((k) => k.one_key === keyAfter(c)))
    || (given.length && kept.length && [...given, ...kept].some((c) => c.calculation === 'discharge'));
  if (clash) throw conflict('Both have a standing claim that a member may have once. Reject or reverse one of them on Claim Application first.', 'TWO_CLAIMS');
  for (const c of given) await db.query('UPDATE claims SET member_id = ?, one_key = ?, version = version + 1 WHERE id = ?', [toId, keyAfter(c), c.id], conn);
  await db.query(`UPDATE claims SET member_id = ?, version = version + 1 WHERE member_id = ? AND NOT (${STANDING})`, [toId, fromId], conn);
  await db.query('UPDATE navip_records SET member_id = ? WHERE member_id = ?', [toId, fromId], conn);
}

module.exports = { giveClaims };
