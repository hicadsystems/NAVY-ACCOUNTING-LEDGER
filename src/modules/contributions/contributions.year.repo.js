'use strict';

/*
 * The SQL of a fund collected once a year (contributions.rules.js, Y1 to Y8): who came in each month of a year, and a month of it member by
 * member. The columns are contributions.repo.js's, so that a list, its counts and its sums are asked in one way for either kind of fund.
 */
const db = require('../../db');
const rules = require('./contributions.rules');

const orNone = (list) => (list.length ? list : [0]);
const orBlank = (list) => (list.length ? list : ['']);

/** How many people of each class have something in each month: [{ class_code, period, came }]. `pending`: { classCode, period, sql, params }, a payroll month not posted yet. */
async function cameByClass(batchIds, pending = null, conn = null) {
  if (!batchIds.length && !pending) return [];
  return db.query(
    `SELECT class_code, period, COUNT(DISTINCT member_id) AS came FROM (
        SELECT b.class_code, b.period, r.member_id FROM contribution_batches b JOIN contribution_receipts r ON r.batch_id = b.id WHERE b.id IN (?)
        ${pending ? `UNION ALL SELECT ?, ?, p.member_id FROM (${pending.sql}) p` : ''}) x GROUP BY class_code, period ORDER BY period, class_code`,
    [orNone(batchIds), ...(pending ? [pending.classCode, pending.period, ...pending.params] : [])], conn
  );
}

/** How many of each class are due in a month, by the fund's own rule; of those payroll sends, whoever was sent in the years before (Y2): Map(class code -> n). `classes`: null for all. */
async function dueByClass({ first, last, who, sent, classes = null }, conn = null) {
  const due = rules.due({ first, last, who, sent });
  const rows = await db.query(`SELECT m.class_code, COUNT(*) AS n FROM members m WHERE m.class_code IS NOT NULL ${classes ? 'AND m.class_code IN (?)' : ''} AND ${due.sql} GROUP BY m.class_code`, [...(classes ? [classes] : []), ...due.params], conn);
  return new Map(rows.map((r) => [r.class_code, r.n]));
}

const classNames = async (conn = null) => new Map((await db.query('SELECT code, name FROM payroll_classes ORDER BY LENGTH(code), code', [], conn)).map((c) => [c.code, c.name]));
/** The batches a member has something in: a Set of ids. */
const batchesOf = async (memberId) => new Set((await db.query('SELECT batch_id FROM contribution_receipts WHERE member_id = ?', [memberId])).map((r) => r.batch_id));

/** Of the people in `own` (batches) or `pending` (a query of member_id), those who have something in `others` too, by the first month of those: [{ period, members }]. */
async function again({ own, others, pending = null }, conn = null) {
  if (!others.length || (!own.length && !pending)) return [];
  return db.query(
    `SELECT o.period, COUNT(*) AS members FROM (
        SELECT DISTINCT member_id FROM (SELECT member_id FROM contribution_receipts WHERE batch_id IN (?) ${pending ? `UNION ALL SELECT p.member_id FROM (${pending.sql}) p` : ''}) n) x
       JOIN (SELECT r.member_id, MIN(b.period) AS period FROM contribution_batches b JOIN contribution_receipts r ON r.batch_id = b.id WHERE b.id IN (?) GROUP BY r.member_id) o ON o.member_id = x.member_id
      GROUP BY o.period ORDER BY o.period`,
    [orNone(own), ...(pending ? pending.params : []), others], conn
  );
}
/** The word of the fund on how it collects, held so that two postings of a fund of once a year go one after the other, and how many batches there are of the year at this moment. */
async function holdYear(fundId, year, conn) {
  await db.query('SELECT id FROM fund_collections WHERE fund_id = ? ORDER BY from_year FOR UPDATE', [fundId], conn);
  return (await db.query('SELECT id FROM contribution_batches WHERE fund_id = ? AND period BETWEEN ? AND ? FOR SHARE', [fundId, `${year}01`, `${year}12`], conn)).map((b) => b.id);
}

/**
 * A month of a year: a row for each member who is due and whose class was collected in it, and for whoever has something in it.
 *
 *   y   { period, collected: [{ classCode, period }], times: [{ period, setId, first, last }], own, late, year, collecting: [batch ids], taken: [class codes],
 *         who, sent: [batch ids of the years before], before: [ids], takenBefore: [class codes], pending, pendingCollects, only }
 *     times        each month a class was collected in, and this one, with the amounts that apply to it
 *     own, late    what stands in the month, and its arrears            year        what stands in the whole year, arrears apart
 *     collecting   the batches that were a class's collection           before      what stood in the year of the collection before
 *
 * at_ is the month the member's class was collected in: the one they were collected in themselves, else that of the class they are in now (Y3).
 * came is what came in the month, received what came in the whole year. The amount, the difference and the state of the year are given in the
 * month of the collection alone. In the others: twice, counted (it counts for the collection), alone (nothing it could count for), arrears.
 */
function yearSql(y, memberIds = null) {
  const { period, collected, times, own, late, year, collecting, taken, before, takenBefore, pending = null, pendingCollects = false, only = null } = y;
  const due = rules.dueInYear({ who: y.who, sent: y.sent });
  const of = memberIds ? 'AND member_id IN (?)' : '';
  const ofParams = memberIds ? [memberIds] : [];
  const classes = collected.length ? collected : [{ classCode: '', period: '' }];
  const arrears = [{ sql: 'SELECT member_id, amount FROM contribution_receipts WHERE batch_id IN (?)', params: [orNone(late)] }, ...(pending && pending.arrears ? [pending.arrears] : [])];
  return {
    sql: `WITH classes AS (
        ${classes.map(() => 'SELECT ? AS class_code, ? AS period').join(' UNION ALL ')}
      ), times AS (
        ${times.map(() => 'SELECT ? AS period, ? AS set_id, CAST(? AS DATE) AS first_day, CAST(? AS DATE) AS last_day').join(' UNION ALL ')}
      ), ranked AS (
        SELECT r.member_id, t.period, r.rank_id, ROW_NUMBER() OVER (PARTITION BY r.member_id, t.period ORDER BY r.from_date DESC) AS n
          FROM times t JOIN member_ranks r ON r.from_date <= t.last_day ${memberIds ? 'AND r.member_id IN (?)' : ''}
      ), came AS (
        SELECT member_id, SUM(IF(now_, amount, 0)) AS came, SUM(amount) AS received, MIN(IF(now_, NULL, period)) AS again_from, MIN(own_at) AS own_at FROM (
            SELECT r.member_id, r.amount, b.period = ? AS now_, b.period, IF(b.id IN (?), b.period, NULL) AS own_at
              FROM contribution_batches b JOIN contribution_receipts r ON r.batch_id = b.id WHERE b.id IN (?)
            ${pending ? `UNION ALL SELECT p.member_id, p.amount, 1, ?, ${pendingCollects ? '?' : 'NULL'} FROM (${pending.sql}) p` : ''}) x WHERE 1 = 1 ${of} GROUP BY member_id
      ), late AS (
        SELECT member_id, SUM(amount) AS amount FROM (${arrears.map((a) => a.sql).join(' UNION ALL ')}) z WHERE 1 = 1 ${of} GROUP BY member_id
      ), prior AS (
        SELECT member_id, SUM(amount) AS amount FROM contribution_receipts WHERE batch_id IN (?) ${of} GROUP BY member_id
      ), people AS (
        SELECT m.id, COALESCE(c.own_at, g.period) AS at_, c.came, c.received, c.again_from, a.amount AS arrears
          FROM members m LEFT JOIN came c ON c.member_id = m.id LEFT JOIN classes g ON g.class_code = m.class_code LEFT JOIN late a ON a.member_id = m.id
         WHERE m.status <> 'joined' ${memberIds ? 'AND m.id IN (?)' : ''} ${only ? `AND (m.class_code = ? OR m.id IN (${only.sql}))` : ''} AND (c.came > 0 OR a.amount > 0 OR COALESCE(c.own_at, g.period) = ?)
      ), whole AS (
        SELECT m.id, m.service_number, m.number_key, m.full_name, m.class_code, k.code AS rank_code, k.name AS rank_name, r.rank_id, c.at_, ? AS at_month,
               IF(c.at_ IS NOT NULL AND ${due.sql}, COALESCE(s.amount, 0), 0) AS amount_due, COALESCE(c.came, 0) AS came, COALESCE(c.received, 0) AS received, COALESCE(c.arrears, 0) AS arrears,
               IF(c.came > 0, c.again_from, NULL) AS again_from, (COALESCE(c.received, 0) > 0 OR m.class_code IN (?)) AS taken,
               IF(b.amount IS NOT NULL OR m.class_code IN (?), COALESCE(b.amount, 0), NULL) AS earlier
          FROM people c JOIN members m ON m.id = c.id
          JOIN times t ON t.period = COALESCE(c.at_, ?)
          LEFT JOIN ranked r ON r.member_id = m.id AND r.period = t.period AND r.n = 1
          LEFT JOIN ref_rank k ON k.id = r.rank_id
          LEFT JOIN contribution_rates s ON s.set_id = t.set_id AND s.rank_id = r.rank_id
          LEFT JOIN prior b ON b.member_id = m.id
      ), stands AS (
        SELECT /*+ NO_MERGE(w) */ w.*, COALESCE(w.at_ = w.at_month AND (w.amount_due > 0 OR w.came > 0), 0) AS here FROM whole w WHERE w.came > 0 OR w.arrears > 0 OR w.amount_due > 0
      ), rows_ AS (
        SELECT s.id, s.service_number, s.number_key, s.full_name, s.class_code, s.rank_code, s.rank_name, s.rank_id, s.at_, s.at_month, s.came, s.received, s.arrears, s.again_from, s.amount_due,
               s.again_from IS NOT NULL AS again, COALESCE(s.again_from IS NOT NULL AND s.received <= s.amount_due, 0) AS within,
               IF(s.here, s.amount_due, NULL) AS expected, IF(s.here AND s.taken, s.received - s.amount_due, NULL) AS difference,
               CASE WHEN s.here AND NOT s.taken THEN 'not-taken' WHEN s.here AND s.received = 0 THEN 'missing' WHEN s.here AND s.received < s.amount_due THEN 'short'
                    WHEN s.here AND s.received > s.amount_due THEN 'over' WHEN s.here THEN 'matched' WHEN s.came = 0 THEN 'arrears'
                    WHEN s.again_from IS NOT NULL THEN 'twice' WHEN s.amount_due > 0 THEN 'counted' ELSE 'alone' END AS state,
               IF(s.here, s.earlier, NULL) AS previous, IF(s.here AND s.taken AND s.earlier IS NOT NULL, s.received - s.earlier, NULL) AS moved
          FROM stands s
      )`,
    params: [
      ...classes.flatMap((c) => [c.classCode, c.period]), ...times.flatMap((t) => [t.period, t.setId || 0, t.first, t.last]), ...ofParams,
      period, orNone(collecting), orNone(year), ...(pending ? [period, ...(pendingCollects ? [period] : []), ...pending.params] : []), ...ofParams,
      ...arrears.flatMap((a) => a.params), ...ofParams, orNone(before), ...ofParams,
      ...ofParams, ...(only ? [only.classCode, ...only.params] : []), period,
      period, ...due.params, orBlank(taken), orBlank(takenBefore), period,
    ],
  };
}

module.exports = { cameByClass, dueByClass, classNames, batchesOf, again, holdYear, yearSql };
