'use strict';

/*
 * What came for each member, batch by batch. Written by credits() (contributions.credits.js) in the transaction that
 * posts it, and by the settling when two records of one member become one.
 */
const db = require('../../db');

const CHUNK = 1000;

/** What a posting brought: its batch, and one of its arrears when it had any. */
async function batchesByKey(sourceKey, conn) {
  return db.query('SELECT id, arrears FROM contribution_batches WHERE source_key = ? FOR UPDATE', [sourceKey], conn);
}

/** A batch whose entry was reversed, taken in again: what it said goes. */
async function removeBatch(id, conn) {
  await db.query('DELETE FROM contribution_receipts WHERE batch_id = ?', [id], conn);
  await db.query('DELETE FROM contribution_batches WHERE id = ?', [id], conn);
}

async function insertBatch({ fundId, period, classCode, sourceKey, by, arrears = false }, conn) {
  return (await db.query('INSERT INTO contribution_batches (fund_id, period, class_code, arrears, source_key, created_by) VALUES (?, ?, ?, ?, ?, ?)', [fundId, period, classCode, arrears ? 1 : 0, sourceKey, by], conn)).insertId;
}

/** rows: [[member id, amount]] */
async function insertReceipts(batchId, rows, conn) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.query('INSERT INTO contribution_receipts (batch_id, member_id, amount) VALUES ?', [rows.slice(i, i + CHUNK).map(([m, a]) => [batchId, m, a])], conn);
  }
}

/** The batches of a fund, or of every fund, of all months or up to and with one: [{ id, fund_id, period, class_code, arrears, source_key }]. */
async function batches({ fundId = null, upTo = null }, conn = null) {
  const where = [];
  const params = [];
  if (fundId) { where.push('fund_id = ?'); params.push(fundId); }
  if (upTo) { where.push('period <= ?'); params.push(upTo); }
  return db.query(`SELECT id, fund_id, period, class_code, arrears, source_key FROM contribution_batches ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`, params, conn);
}

/** Whether one of these batches has something for the member. */
async function sentIn(batchIds, memberId, conn = null) {
  return batchIds.length > 0 && (await db.query('SELECT 1 FROM contribution_receipts WHERE member_id = ? AND batch_id IN (?) LIMIT 1', [memberId, batchIds], conn)).length > 0;
}

/** Two records of one member are one now: what came for the newer is the older's, added up where both had some. */
async function giveReceipts(fromId, toId, conn) {
  await db.query(
    `INSERT INTO contribution_receipts (batch_id, member_id, amount)
     SELECT r.batch_id, ?, r.amount FROM contribution_receipts r WHERE r.member_id = ?
     ON DUPLICATE KEY UPDATE amount = contribution_receipts.amount + r.amount`,
    [toId, fromId],
    conn
  );
  await db.query('DELETE FROM contribution_receipts WHERE member_id = ?', [fromId], conn);
}

module.exports = { batchesByKey, removeBatch, insertBatch, insertReceipts, batches, sentIn, giveReceipts };
