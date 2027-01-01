'use strict';

/* Which documents came from loans. It needs nothing but the database, so that Documents itself can ask (documents.service.js). */
const db = require('../../db');

/** What a document was posted or reversed by: { what: 'payment'|'repayment'|'refund'|'claim', id, label } or null. */
async function ofDocument(documentId, conn = null) {
  return (await db.query(
    `SELECT 'payment' AS what, id, label FROM loan_payments WHERE document_id = ? OR reversal_document_id = ?
      UNION ALL SELECT 'repayment', id, reference FROM loan_repayments WHERE document_id = ? OR reversal_document_id = ?
      UNION ALL SELECT 'refund', id, label FROM loan_refunds WHERE document_id = ? OR reversal_document_id = ?
      UNION ALL SELECT 'claim', loan_id, source_key FROM loan_receipts WHERE document_id = ? LIMIT 1`,
    Array(7).fill(documentId),
    conn
  ))[0] || null;
}

module.exports = { ofDocument };
