'use strict';

/*
 * What came for each member, batch by batch. Written by credits() (contributions.credits.js) in the transaction that
 * posts it, and by the settling when two records of one member become one.
 */
const db = require('../../db');

const CHUNK = 1000;

async function batchByKey(sourceKey, conn) {
  return (await db.query('SELECT id, fund_id, period, class_code FROM contribution_batches WHERE source_key = ? FOR UPDATE', [sourceKey], conn))[0] || null;
}

/** A batch whose entry was reversed, taken in again: what it said goes. */
async function removeBatch(id, conn) {
  await db.query('DELETE FROM contribution_receipts WHERE batch_id = ?', [id], conn);
  await db.query('DELETE FROM contribution_batches WHERE id = ?', [id], conn);
}

async function insertBatch({ fundId, period, classCode, sourceKey, by }, conn) {
  return (await db.query('INSERT INTO contribution_batches (fund_id, period, class_code, source_key, created_by) VALUES (?, ?, ?, ?, ?)', [fundId, period, classCode, sourceKey, by], conn)).insertId;
}

/** rows: [[member id, amount]] */
async function insertReceipts(batchId, rows, conn) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.query('INSERT INTO contribution_receipts (batch_id, member_id, amount) VALUES ?', [rows.slice(i, i + CHUNK).map(([m, a]) => [batchId, m, a])], conn);
  }
}

/** The batches of these months of a fund, or of every fund: [{ id, fund_id, period, class_code, source_key }]. */
async function batches({ fundId = null, periods = null }, conn = null) {
  const where = [];
  const params = [];
  if (fundId) { where.push('fund_id = ?'); params.push(fundId); }
  if (periods) { where.push('period IN (?)'); params.push(periods); }
  return db.query(`SELECT id, fund_id, period, class_code, source_key FROM contribution_batches ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`, params, conn);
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

module.exports = { batchByKey, removeBatch, insertBatch, insertReceipts, batches, giveReceipts };
