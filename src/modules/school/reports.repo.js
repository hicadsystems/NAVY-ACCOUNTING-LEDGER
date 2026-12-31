'use strict';

/* What of the school waits for a second person, and the record a document of the school was posted for. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');

// each kind of record: the job, its number and name, the amount, and its joins. `at` and `by` are of the one who asks
const KINDS = [
  { table: 'school_terms', job: "IF(p.kind = 'session', 'session', 'term')", number: 'p.session', name: 'p.term', amount: 'p.charged_total', stands: "'current'" },
  { table: 'school_uploads', job: "'upload'", number: 'p.number', name: "COALESCE(s.full_name, h.name)", amount: 'p.file_total', stands: "'posted'", by: 'COALESCE(p.sent_by, p.entered_by)', at: 'COALESCE(p.sent_at, p.entered_at)', join: 'JOIN school_schools h ON h.id = p.school_id LEFT JOIN school_charges c ON c.id = p.charge_id LEFT JOIN school_students s ON s.id = c.student_id' },
  { table: 'school_claims', job: "'claim'", number: 'p.number', name: 's.full_name', amount: 'p.amount', stands: "'granted'", join: 'JOIN school_students s ON s.id = p.student_id' },
  { table: 'school_deductions', job: 'p.kind', number: 'p.voucher', name: 'COALESCE(h.name, p.file_name)', amount: 'p.total', stands: "'posted'", join: 'LEFT JOIN school_schools h ON h.id = p.school_id' },
];
// one collation for the columns put under one another: some of them are ascii
const text = (sql) => `CONVERT(${sql} USING utf8mb4) COLLATE utf8mb4_unicode_ci`;
const PARTS = KINDS.flatMap((k) => [
  `SELECT ${text(k.job)} AS job, p.id, ${text(k.number)} AS number, ${text(k.name)} AS name, ${k.amount} AS amount, ${k.by || 'p.entered_by'} AS by_id, ${k.at || 'p.entered_at'} AS at, 0 AS reversal FROM ${k.table} p ${k.join || ''} WHERE p.status = 'waiting'`,
  `SELECT ${text(k.job)}, p.id, ${text(k.number)}, ${text(k.name)}, ${k.amount}, p.reversal_by, p.reversal_at, 1 FROM ${k.table} p ${k.join || ''} WHERE p.status = ${k.stands} AND p.reversal_by IS NOT NULL`,
]);
PARTS.push(
  `SELECT ${text("'accounts'")}, a.id, ${text('f.name')}, ${text("''")}, 0.00, a.entered_by, a.created_at, 0 FROM school_account_sets a JOIN funds f ON f.id = a.fund_id WHERE a.status = 'waiting'`,
  `SELECT ${text("'amounts'")}, a.id, ${text("IF(a.kind = 'charge', 'Termly charge', 'Claim sum')")}, ${text("''")}, 0.00, a.entered_by, a.created_at, 0 FROM school_amounts a WHERE a.status = 'waiting'`
);
const waiting = () => db.query(`SELECT w.*, ${personColumns('u', 'entered')} FROM (${PARTS.join(' UNION ALL ')}) w ${personJoin('u', 'w.by_id')} ORDER BY w.at, w.id`);

const ofDocument = async (id) => (await db.query(
  `SELECT * FROM (${KINDS.map((k) => `SELECT ${text(k.job)} AS job, p.id, ${text(k.number)} AS number, ${text(k.name)} AS name FROM ${k.table} p ${k.join || ''} WHERE ? IN (p.document_id, p.reversal_document_id)`).join(' UNION ALL ')}) x LIMIT 1`,
  KINDS.map(() => id)
))[0] || null;

module.exports = { waiting, ofDocument };
