'use strict';

/* The SQL behind loans.api.js: what a member owes in every fund, and what was taken from a claim. */
const db = require('../../db');

const owing = (memberId, conn = null) => db.query(
  `SELECT l.*, t.code AS type_code, t.name AS type_name, f.code AS fund_code, f.name AS fund_name FROM loans l JOIN loan_types t ON t.id = l.type_id JOIN funds f ON f.id = l.fund_id
    WHERE l.member_id = ? AND l.status = 'paid' ORDER BY f.name, l.paid_on, l.id ${conn ? 'FOR SHARE OF l' : ''}`, [memberId], conn
);
const credits = (memberId, conn = null) => db.query(
  `SELECT s.fund_id, s.in_credit, f.code AS fund_code, f.name AS fund_name FROM loan_standings s JOIN funds f ON f.id = s.fund_id WHERE s.member_id = ? AND s.in_credit > 0 ${conn ? 'FOR SHARE OF s' : ''}`, [memberId], conn
);
const byKey = async (sourceKey, conn) => (await db.query("SELECT * FROM loan_receipts WHERE live_key = ? AND kind = 'claim' FOR UPDATE", [sourceKey], conn))[0] || null;
const keyUsed = async (sourceKey, conn) => (await db.query('SELECT 1 FROM loan_receipts WHERE live_key = ? LIMIT 1 FOR SHARE', [sourceKey], conn)).length > 0;
const setDocument = (sourceKey, documentId, conn) => db.query('UPDATE loan_receipts SET document_id = ? WHERE live_key = ?', [documentId, sourceKey], conn);

module.exports = { owing, credits, byKey, keyUsed, setDocument };
