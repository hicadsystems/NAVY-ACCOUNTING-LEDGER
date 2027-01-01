'use strict';

/* What the school's records say each account should hold, and what in them does not hang together. */
const db = require('../../db');

/** Every account opened for a school or a student, with what the records say stands on it: [{ account_id, code, name, whose, standing }]. */
const standing = (conn = null) => db.query(
  `SELECT a.id AS account_id, a.code, a.name, IF(s.school_id IS NULL, 'student', 'school') AS whose,
          CASE WHEN s.school_id IS NOT NULL THEN COALESCE(d.owed, 0.00) ELSE COALESCE(c.claim_left, 0.00) END AS standing
     FROM school_accounts s JOIN accounts a ON a.id = s.account_id
     LEFT JOIN (SELECT account_id, SUM(amount - paid) AS owed FROM school_charges WHERE is_live = 1 GROUP BY account_id) d ON d.account_id = s.account_id
     LEFT JOIN (SELECT account_id, SUM(amount - used_before - paid_out) AS claim_left FROM school_claims WHERE status = 'granted' GROUP BY account_id) c ON c.account_id = s.account_id
    ORDER BY a.code`,
  [],
  conn
);

// a posted record and its document: the same total, and the document stands exactly while the record does
const PAPERS = [
  ['The term', "CONCAT(p.session, ' term ', p.term)", 'school_terms', "p.status IN ('current', 'past')", 'p.charged_total + p.held_total'], ['', 'p.number', 'school_uploads', "p.status = 'posted'", 'p.applied + p.held'],
  ['', 'p.number', 'school_claims', "p.status = 'granted'", 'p.amount'], ['', 'p.voucher', 'school_deductions', "p.status = 'posted'", 'p.total'],
];
const DOCUMENTS = PAPERS.map(([what, name, table, stands, total]) => `SELECT TRIM(CONCAT('${what} ', ${name})) AS what, d.number, ${total} AS record_total, d.total_debit AS document_total, d.status,
    (${stands}) AS stands FROM ${table} p JOIN documents d ON d.id = p.document_id WHERE d.kind <> 'school' OR d.total_debit <> ${total} OR ((${stands}) <> (d.status = 'posted'))`).join(' UNION ALL ');
const documents = (conn = null) => db.query(DOCUMENTS, [], conn);

const CHECKS = [
  ['A charge is not what was paid of it', `SELECT CONCAT(s.full_name, ', ', s.reg_number, ', ', t.session, ' term ', t.term) AS what, c.paid AS has, c.brought_paid + c.held_paid + COALESCE(l.applied, 0.00) AS told
     FROM school_charges c JOIN school_students s ON s.id = c.student_id JOIN school_terms t ON t.id = c.term_id
     LEFT JOIN (SELECT l.charge_id, SUM(l.applied) AS applied FROM school_upload_lines l JOIN school_uploads u ON u.id = l.upload_id AND u.status = 'posted' WHERE l.charge_id IS NOT NULL GROUP BY l.charge_id) l ON l.charge_id = c.id
    WHERE c.paid <> c.brought_paid + c.held_paid + COALESCE(l.applied, 0.00)`],
  ['What money held paid of a charge is not the sum of its uses', `SELECT CONCAT(s.full_name, ', ', s.reg_number, ', ', t.session, ' term ', t.term) AS what, c.held_paid AS has, COALESCE(x.used, 0.00) AS told
     FROM school_charges c JOIN school_students s ON s.id = c.student_id JOIN school_terms t ON t.id = c.term_id LEFT JOIN (SELECT charge_id, SUM(amount) AS used FROM school_held_uses WHERE is_live = 1 GROUP BY charge_id) x ON x.charge_id = c.id
    WHERE c.held_paid <> COALESCE(x.used, 0.00)`],
  ['Money held was used for another student, in another term, from another account, or after it no longer stood', `SELECT CONCAT(s.full_name, ', ', s.reg_number, ', ', t.session, ' term ', t.term) AS what, x.amount AS has, COALESCE(l.held, b.amount) AS told
     FROM school_held_uses x JOIN school_charges c ON c.id = x.charge_id JOIN school_students s ON s.id = c.student_id JOIN school_terms t ON t.id = x.term_id
     LEFT JOIN school_upload_lines l ON l.id = x.line_id LEFT JOIN school_uploads u ON u.id = l.upload_id LEFT JOIN school_held_brought b ON b.id = x.brought_id
    WHERE x.is_live = 1 AND (c.term_id <> x.term_id OR c.is_live = 0 OR t.status NOT IN ('current', 'past') OR NOT (COALESCE(l.student_id, b.student_id) <=> c.student_id) OR x.account_id <> COALESCE(u.held_account_id, b.account_id) OR COALESCE(u.status, 'posted') <> 'posted')`],
  ['More was used than was held', `SELECT CONCAT(s.full_name, ', ', s.reg_number) AS what, SUM(x.amount) AS has, MAX(COALESCE(l.held, b.amount)) AS told FROM school_held_uses x LEFT JOIN school_upload_lines l ON l.id = x.line_id LEFT JOIN school_held_brought b ON b.id = x.brought_id
     JOIN school_students s ON s.id = COALESCE(l.student_id, b.student_id) WHERE x.is_live = 1 GROUP BY x.line_id, x.brought_id, s.id, s.full_name, s.reg_number HAVING SUM(x.amount) > MAX(COALESCE(l.held, b.amount))`],
  ['A term is not the sum of the money held it used', `SELECT CONCAT(t.session, ' term ', t.term) AS what, t.held_total AS has, COALESCE(x.total, 0.00) AS told FROM school_terms t LEFT JOIN (SELECT term_id, SUM(amount) AS total FROM school_held_uses WHERE is_live = 1 GROUP BY term_id) x ON x.term_id = t.id
    WHERE t.status IN ('current', 'past') AND t.held_total <> COALESCE(x.total, 0.00)`],
  ['A claim is not what was paid from it', `SELECT CONCAT(c.number) AS what, c.paid_out AS has, COALESCE(r.total, 0.00) AS told FROM school_claims c
     LEFT JOIN (SELECT r.claim_id, SUM(r.amount) AS total FROM school_deduction_rows r JOIN school_deductions d ON d.id = r.deduction_id AND d.status = 'posted' GROUP BY r.claim_id) r ON r.claim_id = c.id WHERE c.paid_out <> COALESCE(r.total, 0.00)`],
  ['An upload is not the sum of its rows', `SELECT u.number AS what, u.applied + u.held AS has, SUM(l.applied + l.held) AS told FROM school_uploads u JOIN school_upload_lines l ON l.upload_id = u.id WHERE u.status = 'posted' GROUP BY u.id, u.number, u.applied, u.held HAVING u.applied <> SUM(l.applied) OR u.held <> SUM(l.held)`],
  ['A deduction is not the sum of its rows', `SELECT d.voucher AS what, d.total AS has, SUM(r.amount) AS told FROM school_deductions d JOIN school_deduction_rows r ON r.deduction_id = d.id WHERE d.status = 'posted' GROUP BY d.id, d.voucher, d.total HAVING d.total <> SUM(r.amount)`],
  ['A term is not the sum of its charges', `SELECT CONCAT(t.session, ' term ', t.term) AS what, t.charged_total AS has, COALESCE(c.total, 0.00) AS told FROM school_terms t LEFT JOIN (SELECT term_id, SUM(amount) AS total FROM school_charges WHERE is_live = 1 GROUP BY term_id) c ON c.term_id = t.id
    WHERE t.status IN ('current', 'past') AND t.charged_total <> COALESCE(c.total, 0.00)`],
  ['A student is On Claim with nothing left of a claim, or something is left and the student is Active', `SELECT CONCAT(s.full_name, ', ', s.reg_number) AS what, NULL AS has, NULL AS told FROM school_students s LEFT JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' AND c.amount > c.used_before + c.paid_out WHERE (s.status = 'on_claim') <> (c.id IS NOT NULL) AND s.status <> 'left'`],
];
/** [{ why, what, has, told }], what is wrong inside the records themselves. */
async function broken(conn = null) {
  const found = [];
  for (const [why, sql] of CHECKS) found.push(...(await db.query(`${sql} LIMIT 200`, [], conn)).map((r) => ({ why, ...r })));
  return found;
}

module.exports = { standing, documents, broken };
