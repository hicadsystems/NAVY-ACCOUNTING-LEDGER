'use strict';

/*
 * What the ledger makes of the lines of a month, worked out by the database for all of them at once: whose they are, where
 * their code goes, which of payroll's two tables it comes from, and which are held out. Lines already posted are never touched. Run it
 * with the month's row locked. Never for a month of before 30/12/2026 (one that has a `source`).
 *
 *   matched          to be posted (or posted)          no-member, no-code     nobody's number, a code nobody has matched
 *   not-ours, not-paid, other-side, side-missing, loan, repeated, not-above-zero, fraction
 *                    held out (payroll.choices.js says why, and what the rule is)
 */
const db = require('../../db');
const loans = require('./payroll.loans');
const { NOT_OURS } = require('./payroll.choices');

/** The match of each code that applies to a month: the approved one with the latest month not after it. SQL with one `?`. */
const APPLIES = `SELECT id, code_id, goes_to, fund_id FROM (
    SELECT c.id, c.code_id, c.goes_to, c.fund_id, ROW_NUMBER() OVER (PARTITION BY c.code_id ORDER BY c.approved_period DESC) AS n
      FROM payroll_code_matches c WHERE c.approved_period <= ?) a WHERE a.n = 1`;

/** THE RULE (payroll.choices.js): a line counts when it is in the table its code comes from, by the Yes or No kept with the month. `l` a line, `k` its row of payroll_month_codes. */
const COUNTS = "(l.source = 'ippis') = k.by_ippis";
// a line that counts in its own month, before it is asked whether it is there twice
const COUNTED = ['matched', 'no-member', 'loan', 'fraction'];
const IS_COUNTED = `o.state IN (${COUNTED.map((s) => `'${s}'`).join(', ')})`;
// another class's month of the same period that comes before this one. SQL with `?` for the period and twice for this month
const EARLIER = "p.live IS NOT NULL AND p.period = ? AND p.id <> ? AND (p.status <> 'checking' OR p.id < ?)";

async function match(month, conn) {
  const { id, period } = month;
  const run = (sql, params) => db.query(sql, params, conn);
  const pay = [0, ...(await run('SELECT id FROM payroll_codes WHERE LEFT(code, 2) IN (?)', [NOT_OURS])).map((c) => c.id)]; // codes that are no deductions

  // 1. each line by itself. A former number that was two people's is nobody's. The month's lines first, by an index none of this changes:
  //    each is then written as it is read, in two thirds of the time
  await run(
    `UPDATE payroll_lines l FORCE INDEX (idx_payroll_lines_code)
       STRAIGHT_JOIN payroll_month_codes k ON k.month_id = l.month_id AND k.code_id = l.code_id AND k.source = l.source
       LEFT JOIN members m ON m.number_key = l.number_key
       LEFT JOIN (SELECT n.number_key, MIN(n.member_id) AS member_id FROM member_numbers n JOIN members o ON o.id = n.member_id AND o.status <> 'joined'
                   GROUP BY n.number_key HAVING COUNT(DISTINCT n.member_id) = 1) f ON f.number_key = l.number_key
       LEFT JOIN (${APPLIES}) c ON c.code_id = l.code_id
        SET l.member_id = COALESCE(m.id, f.member_id), l.former = (m.id IS NULL AND f.member_id IS NOT NULL), l.match_id = c.id, l.fund_id = c.fund_id, l.repeats_id = NULL,
            l.state = CASE WHEN c.id IS NULL THEN IF(l.code_id IN (?), 'not-ours', 'no-code') WHEN c.goes_to = 'none' THEN 'not-ours' WHEN l.unpaid THEN 'not-paid'
                           WHEN NOT (${COUNTS}) THEN IF(l.state = 'other-side', 'other-side', 'side-missing')
                           WHEN COALESCE(m.id, f.member_id) IS NULL THEN 'no-member' WHEN c.goes_to = 'loan' AND NOT ? THEN 'loan'
                           WHEN l.amount <> ROUND(l.amount, 2) THEN 'fraction' ELSE 'matched' END
      WHERE l.month_id = ? AND l.posting_id IS NULL`,
    [period, pay, loans.ready, id]
  );

  // 2. of those in the table their code does not come from: whoever has the line that counts too, as the same member, under the same
  //    number, or in another class's month (payroll moved them), has nothing missing. The first of the three decides every one of them again; one
  //    that was held out beside the line that counts and still is was left alone above, so it is not written twice
  await run(
    `UPDATE payroll_lines l LEFT JOIN payroll_lines o FORCE INDEX (idx_payroll_lines_member) ON o.member_id = l.member_id AND o.code_id = l.code_id AND ${IS_COUNTED} AND o.month_id = l.month_id
        SET l.state = IF(o.id IS NULL, 'side-missing', 'other-side')
      WHERE l.month_id = ? AND l.state IN ('side-missing', 'other-side') AND l.posting_id IS NULL`, [id]
  );
  const other = (join, params, more = '') => run(`UPDATE payroll_lines l STRAIGHT_JOIN ${join} SET l.state = 'other-side'${more} WHERE l.month_id = ? AND l.state = 'side-missing' AND l.posting_id IS NULL`, [...params, id]);
  // a state at a time: only then does the index lead straight to the number
  for (const state of COUNTED) await other('payroll_lines o FORCE INDEX (idx_payroll_lines_list) ON o.month_id = l.month_id AND o.state = ? AND o.number_key = l.number_key AND o.code_id = l.code_id', [state]);
  await other(`payroll_lines o ON o.member_id = l.member_id AND o.code_id = l.code_id AND ${IS_COUNTED} STRAIGHT_JOIN payroll_months p ON p.id = o.month_id AND ${EARLIER}`, [period, id, id], ', l.repeats_id = o.id');

  // 3. one member under two numbers in this month: the number in use stands, and so does what is posted
  await run(
    `UPDATE payroll_lines l JOIN (
        SELECT id, FIRST_VALUE(number_key) OVER w AS kept_key, FIRST_VALUE(id) OVER w AS kept_id FROM payroll_lines
         WHERE month_id = ? AND state = 'matched' AND member_id IN (SELECT member_id FROM payroll_lines WHERE month_id = ? AND former = 1)
        WINDOW w AS (PARTITION BY member_id, code_id ORDER BY posting_id IS NULL, former, id)) k ON k.id = l.id
        SET l.state = 'repeated', l.repeats_id = k.kept_id
      WHERE k.kept_key <> l.number_key AND l.posting_id IS NULL`,
    [id, id]
  );

  // 4. the same month, member and code in another class, from whichever table: posted, waiting, or taken in before this one
  await run(
    `UPDATE payroll_lines l
       JOIN payroll_lines o ON o.member_id = l.member_id AND o.code_id = l.code_id AND o.state = 'matched'
       JOIN payroll_months p ON p.id = o.month_id AND ${EARLIER}
        SET l.state = 'repeated', l.repeats_id = o.id
      WHERE l.month_id = ? AND l.state = 'matched' AND l.posting_id IS NULL`,
    [period, id, id, id]
  );

  // 5. what a member's lines give a fund, added up, has to be above zero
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

/** How the lines stand: [{ state, source, fund_id, posted, line_count, amount }]. Added up in the order of idx_payroll_lines_sums first, so that every line is read once and none is sorted. */
async function standing(monthId, conn = null) {
  return db.query(
    `SELECT state, source, fund_id, posting_id IS NOT NULL AS posted, CAST(SUM(n) AS SIGNED) AS line_count, SUM(amount) AS amount
       FROM (SELECT state, fund_id, posting_id, source, COUNT(*) AS n, SUM(amount) AS amount FROM payroll_lines WHERE month_id = ? GROUP BY state, fund_id, posting_id, source) z
      GROUP BY state, source, fund_id, posting_id IS NOT NULL`,
    [monthId], conn
  );
}

/** Where each code goes in a month: Map(code id -> 'contribution', 'loan' or 'none'), with those of pay that nobody has matched ('none') and without the others. */
async function goesTo(period, conn = null) {
  const pay = await db.query('SELECT id FROM payroll_codes WHERE LEFT(code, 2) IN (?)', [NOT_OURS], conn);
  return new Map([...pay.map((c) => [c.id, 'none']), ...(await db.query(`SELECT code_id, goes_to FROM (${APPLIES}) z`, [period], conn)).map((r) => [r.code_id, r.goes_to])]);
}

/** One value for how every line not posted stands now: it differs when any of them has moved. */
async function markOf(monthId, conn) {
  const [r] = await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(CRC32(CONCAT_WS('|', id, state, COALESCE(member_id, 0), COALESCE(match_id, 0)))), 0) AS mark FROM payroll_lines WHERE month_id = ? AND posting_id IS NULL", [monthId], conn);
  return `${r.n}/${r.mark}`;
}

module.exports = { goesTo, markOf, APPLIES, COUNTS, match, standing };
