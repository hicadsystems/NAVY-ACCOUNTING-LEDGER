'use strict';

/*
 * What the ledger makes of the lines of a month, worked out by the database for all of them at once: whose they are, where
 * their code goes, and which are held out. Lines already posted are never touched. Run it with the month's row locked.
 *
 *   matched          to be posted (or posted)          no-member, no-code     nobody's number, a code nobody has matched
 *   not-ours, not-paid, loan, repeated, not-above-zero, fraction              held out (payroll.choices.js says why)
 */
const db = require('../../db');
const loans = require('./payroll.loans');

/** The match of each code that applies to a month: the approved one with the latest month not after it. SQL with one `?` pair. */
const APPLIES = `SELECT id, code_id, goes_to, fund_id FROM (
    SELECT c.id, c.code_id, c.goes_to, c.fund_id, ROW_NUMBER() OVER (PARTITION BY c.code_id ORDER BY c.approved_period DESC) AS n
      FROM payroll_code_matches c WHERE c.source = ? AND c.approved_period <= ?) a WHERE a.n = 1`;

async function match(month, conn) {
  const { id, source, period } = month;
  const run = (sql, params) => db.query(sql, params, conn);

  // 1. each line by itself. A former number that was two people's is nobody's
  await run(
    `UPDATE payroll_lines l
       LEFT JOIN members m ON m.number_key = l.number_key
       LEFT JOIN (SELECT n.number_key, MIN(n.member_id) AS member_id FROM member_numbers n JOIN members o ON o.id = n.member_id AND o.status <> 'joined'
                   GROUP BY n.number_key HAVING COUNT(DISTINCT n.member_id) = 1) f ON f.number_key = l.number_key
       LEFT JOIN (${APPLIES}) c ON c.code_id = l.code_id
        SET l.member_id = COALESCE(m.id, f.member_id), l.former = (m.id IS NULL AND f.member_id IS NOT NULL), l.match_id = c.id, l.fund_id = c.fund_id, l.repeats_id = NULL,
            l.state = CASE WHEN c.id IS NULL THEN 'no-code' WHEN c.goes_to = 'none' THEN 'not-ours' WHEN l.unpaid THEN 'not-paid'
                           WHEN COALESCE(m.id, f.member_id) IS NULL THEN 'no-member' WHEN c.goes_to = 'loan' AND NOT ? THEN 'loan'
                           WHEN l.amount <> ROUND(l.amount, 2) THEN 'fraction' ELSE 'matched' END
      WHERE l.month_id = ? AND l.posting_id IS NULL`,
    [source, period, loans.ready, id]
  );

  // 2. one member under two numbers in this month: the number in use stands, and so does what is posted
  await run(
    `UPDATE payroll_lines l JOIN (
        SELECT id, FIRST_VALUE(number_key) OVER w AS kept_key, FIRST_VALUE(id) OVER w AS kept_id FROM payroll_lines
         WHERE month_id = ? AND state = 'matched' AND member_id IN (SELECT member_id FROM payroll_lines WHERE month_id = ? AND former = 1)
        WINDOW w AS (PARTITION BY member_id, code_id ORDER BY posting_id IS NULL, former, id)) k ON k.id = l.id
        SET l.state = 'repeated', l.repeats_id = k.kept_id
      WHERE k.kept_key <> l.number_key AND l.posting_id IS NULL`,
    [id, id]
  );

  // 3. the same source, month, member and code in another class: posted, waiting, or taken in before this one
  await run(
    `UPDATE payroll_lines l
       JOIN payroll_lines o ON o.member_id = l.member_id AND o.code_id = l.code_id AND o.state = 'matched'
       JOIN payroll_months p ON p.id = o.month_id AND p.live = 1 AND p.source = ? AND p.period = ? AND p.id <> ? AND (p.status <> 'checking' OR p.id < ?)
        SET l.state = 'repeated', l.repeats_id = o.id
      WHERE l.month_id = ? AND l.state = 'matched' AND l.posting_id IS NULL`,
    [source, period, id, id, id]
  );

  // 4. what a member's lines give a fund, added up, has to be above zero
  await run(
    `UPDATE payroll_lines l JOIN payroll_code_matches c ON c.id = l.match_id JOIN (
        SELECT s.member_id, s.fund_id, k.goes_to FROM payroll_lines s JOIN payroll_code_matches k ON k.id = s.match_id
         WHERE s.month_id = ? AND s.state = 'matched' AND s.posting_id IS NULL GROUP BY s.member_id, s.fund_id, k.goes_to HAVING SUM(s.amount) <= 0) z
         ON z.member_id = l.member_id AND z.fund_id = l.fund_id AND z.goes_to = c.goes_to
        SET l.state = 'not-above-zero'
      WHERE l.month_id = ? AND l.state = 'matched' AND l.posting_id IS NULL`,
    [id, id]
  );
}

/** How the lines stand: [{ state, fund_id, posted, line_count, amount }]. */
async function standing(monthId, conn = null) {
  return db.query(
    `SELECT state, fund_id, posting_id IS NOT NULL AS posted, COUNT(*) AS line_count, SUM(amount) AS amount FROM payroll_lines WHERE month_id = ?
      GROUP BY state, fund_id, posting_id IS NOT NULL`,
    [monthId], conn
  );
}

/** The codes that are not for the ledger in a month, approved so: a Set of their ids. */
async function notOurs({ source, period }, conn) {
  return new Set((await db.query(`SELECT code_id FROM (${APPLIES}) z WHERE goes_to = 'none'`, [source, period], conn)).map((r) => r.code_id));
}

/** One value for how every line not posted stands now: it differs when any of them has moved. */
async function markOf(monthId, conn) {
  const [r] = await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(CRC32(CONCAT_WS('|', id, state, COALESCE(member_id, 0), COALESCE(match_id, 0)))), 0) AS mark FROM payroll_lines WHERE month_id = ? AND posting_id IS NULL", [monthId], conn);
  return `${r.n}/${r.mark}`;
}

module.exports = { notOurs, markOf, APPLIES, match, standing };
