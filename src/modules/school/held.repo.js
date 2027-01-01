'use strict';

/*
 * Money held: received for a student above or below a charge, and not applied. It comes from a row of a posted upload, or was
 * brought in with the old records, and each use of it is a row of school_held_uses. What is left is never kept: it is what
 * was held less the uses that count.
 *
 * A row is a student's own when its student is known, by the number in the file or because a person matched it. Money of a row
 * nobody matched (student_id NULL) belongs to no student, and stays held.
 */
const db = require('../../db');

const USED = (column) => `(SELECT ${column} AS of_id, SUM(amount) AS used FROM school_held_uses WHERE is_live = 1 AND ${column} IS NOT NULL GROUP BY ${column})`;
/** Everything held that counts: [line_id or brought_id, student_id, account_id, amount, used]. Oldest first is by brought, then by upload. */
const HELD = `SELECT 0 AS late, NULL AS line_id, b.id AS brought_id, NULL AS upload_id, b.student_id, b.account_id, b.amount, COALESCE(x.used, 0.00) AS used FROM school_held_brought b LEFT JOIN ${USED('brought_id')} x ON x.of_id = b.id
  UNION ALL SELECT 1, l.id, NULL, u.id, l.student_id, u.held_account_id, l.held, COALESCE(x.used, 0.00) FROM school_uploads u JOIN school_upload_lines l ON l.upload_id = u.id AND l.held > 0 LEFT JOIN ${USED('line_id')} x ON x.of_id = l.id WHERE u.status = 'posted' AND u.held > 0`;
const ORDER = 'late, upload_id, line_id, brought_id';

/** What is left for the students a term may charge, the oldest first: [{ line_id, brought_id, account_id, student_id, held_left, school_id, class_id, level }]. */
const ready = (conn = null) => db.query(
  `SELECT k.line_id, k.brought_id, k.account_id, k.student_id, k.amount - k.used AS held_left, s.school_id, s.class_id, h.level
     FROM (${HELD}) k JOIN school_students s ON s.id = k.student_id JOIN school_schools h ON h.id = s.school_id
    WHERE k.used < k.amount AND s.status = 'active' ORDER BY k.student_id, ${ORDER}`,
  [],
  conn
);

/** `uses`: [{ studentId, lineId, broughtId, accountId, amount }], to the charges the term just made. Returns how many were written. */
async function use(termId, uses, by, conn) {
  const charges = new Map((await db.query('SELECT id, student_id FROM school_charges WHERE term_id = ? AND is_live = 1', [termId], conn)).map((c) => [c.student_id, c.id]));
  let written = 0;
  for (let i = 0; i < uses.length; i += 500) {
    written += (await db.query(
      'INSERT INTO school_held_uses (term_id, charge_id, line_id, brought_id, account_id, amount, created_by) VALUES ?',
      [uses.slice(i, i + 500).map((u) => [termId, charges.get(u.studentId) || null, u.lineId, u.broughtId, u.accountId, u.amount, by])],
      conn
    )).affectedRows;
  }
  await db.query(
    `UPDATE school_charges c JOIN (SELECT charge_id, SUM(amount) AS used FROM school_held_uses WHERE term_id = ? AND is_live = 1 GROUP BY charge_id) x ON x.charge_id = c.id
        SET c.paid = c.paid + x.used, c.held_paid = x.used`,
    [termId],
    conn
  );
  return written;
}
/** What the term used, by the account it was held on and the account of the school whose charge it paid: [{ held_id, due_id, total }]. */
const used = (termId, conn = null) => db.query(
  'SELECT x.account_id AS held_id, c.account_id AS due_id, SUM(x.amount) AS total FROM school_held_uses x JOIN school_charges c ON c.id = x.charge_id WHERE x.term_id = ? AND x.is_live = 1 GROUP BY x.account_id, c.account_id ORDER BY MIN(c.id), x.account_id',
  [termId],
  conn
);
/** The term reversed: the money is held again, for the same students. */
async function putBack(termId, conn) {
  await db.query('UPDATE school_held_uses SET is_live = 0 WHERE term_id = ?', [termId], conn);
  await db.query('UPDATE school_charges SET paid = paid - held_paid, held_paid = 0.00 WHERE term_id = ? AND held_paid > 0', [termId], conn);
}

/** The last term that used money this upload held, and how much: { session, term, total }, or null. */
const usedBy = async (uploadId, conn = null) => (await db.query(
  `SELECT t.session, t.term, SUM(x.amount) AS total FROM school_upload_lines l JOIN school_held_uses x ON x.line_id = l.id AND x.is_live = 1 JOIN school_terms t ON t.id = x.term_id
    WHERE l.upload_id = ? GROUP BY t.id, t.session, t.term ORDER BY t.session DESC, t.term DESC LIMIT 1`,
  [uploadId],
  conn
))[0] || null;

/** What one student's money held was, the oldest first: [{ source, line_id, brought_id, upload_id, number, session, term, state, reason, amount, used }]. */
const ofStudent = (studentId, conn = null) => db.query(
  `SELECT k.line_id, k.brought_id, k.upload_id, k.amount, k.used, u.number, t.session, t.term, l.state, b.reason FROM (${HELD}) k
     LEFT JOIN school_upload_lines l ON l.id = k.line_id LEFT JOIN school_uploads u ON u.id = k.upload_id LEFT JOIN school_terms t ON t.id = u.term_id LEFT JOIN school_held_brought b ON b.id = k.brought_id
    WHERE k.student_id = ? ORDER BY ${ORDER.replace(/\w+/g, 'k.$&')}`,
  [studentId],
  conn
);
/** What a student's money held paid: [{ line_id, brought_id, session, term, amount }]. */
const usesOf = (studentId, conn = null) => db.query(
  'SELECT x.line_id, x.brought_id, x.amount, t.session, t.term FROM school_held_uses x JOIN school_charges c ON c.id = x.charge_id JOIN school_terms t ON t.id = x.term_id WHERE c.student_id = ? AND x.is_live = 1 ORDER BY t.session, t.term, x.id',
  [studentId],
  conn
);

const bring = (rows, by, conn) => db.query('INSERT INTO school_held_brought (student_id, account_id, amount, reason, created_by) VALUES ?', [rows.map((r) => [r.studentId, r.accountId, r.amount, r.reason, by])], conn);

/**
 * What each account of money held should hold: [{ account_id, code, name, standing, of_students, of_nobody }]. The account chosen now is there
 * with nothing too, and one whose uploads were all reversed: nothing of the school stands on it then.
 */
const standing = (conn = null) => db.query(
  `SELECT a.id AS account_id, a.code, a.name, COALESCE(SUM(k.amount - k.used), 0.00) AS standing, COALESCE(SUM(IF(k.student_id IS NULL, 0.00, k.amount - k.used)), 0.00) AS of_students, COALESCE(SUM(IF(k.student_id IS NULL, k.amount - k.used, 0.00)), 0.00) AS of_nobody
     FROM (SELECT held_account_id AS id FROM school_account_sets WHERE current_one = 1 UNION SELECT held_account_id FROM school_uploads WHERE held_account_id IS NOT NULL UNION SELECT account_id FROM school_held_brought) w
     JOIN accounts a ON a.id = w.id LEFT JOIN (${HELD}) k ON k.account_id = a.id GROUP BY a.id, a.code, a.name ORDER BY a.code`,
  [],
  conn
);

module.exports = { ready, use, used, putBack, usedBy, ofStudent, usesOf, bring, standing };
