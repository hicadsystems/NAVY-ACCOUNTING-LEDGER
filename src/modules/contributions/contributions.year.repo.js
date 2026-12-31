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
  const groups = new Map();
  const groupOf = (classCode, period) => {
    const key = `${classCode} ${period}`;
    if (!groups.has(key)) groups.set(key, { class_code: classCode, period, ids: [], came: 0 });
    return groups.get(key);
  };
  if (batchIds.length) for (const b of await db.query('SELECT id, class_code, period FROM contribution_batches WHERE id IN (?)', [batchIds], conn)) groupOf(b.class_code, b.period).ids.push(b.id);
  const due = pending ? groupOf(pending.classCode, pending.period) : null;
  const all = [...groups.values()];
  // nobody is in a batch twice, so where a class's month is one batch its rows are its people: counted in the index, and nobody told from another
  const single = all.filter((g) => g !== due && g.ids.length === 1);
  const rows = single.length ? await db.query('SELECT batch_id, COUNT(*) AS came FROM contribution_receipts WHERE batch_id IN (?) GROUP BY batch_id', [single.map((g) => g.ids[0])], conn) : [];
  const n = new Map(rows.map((r) => [r.batch_id, r.came]));
  for (const g of single) g.came = n.get(g.ids[0]) || 0;
  for (const g of all.filter((x) => !single.includes(x))) {
    const add = g === due ? pending : null;
    const own = g.ids.length ? { sql: 'SELECT member_id FROM contribution_receipts WHERE batch_id IN (?)', params: [g.ids] } : null;
    const parts = [own, add && { sql: `SELECT p.member_id FROM (${add.sql}) p`, params: add.params }].filter(Boolean);
    g.came = (await db.query(`SELECT COUNT(DISTINCT member_id) AS came FROM (${parts.map((x) => x.sql).join(' UNION ALL ')}) x`, parts.flatMap((x) => x.params), conn))[0].came;
  }
  return all.filter((g) => g.came).map((g) => ({ class_code: g.class_code, period: g.period, came: g.came })).sort((a, b) => a.period.localeCompare(b.period) || a.class_code.localeCompare(b.class_code));
}

/** How many of each class are due in a month, by the fund's own rule; of those payroll sends, whoever was sent in the years before (Y2): Map(class code -> n). `classes`: null for all. */
async function dueByClass({ first, last, who, sent, classes = null }, conn = null) {
  const due = rules.due({ first, last, who, sent });
  const rows = await db.query(`SELECT m.class_code, COUNT(*) AS n FROM members m WHERE m.class_code IS NOT NULL ${classes ? 'AND m.class_code IN (?)' : ''} AND ${due.sql} GROUP BY m.class_code`, [...(classes ? [classes] : []), ...due.params], conn);
  return new Map(rows.map((r) => [r.class_code, r.n]));
}

/** How many members each class has, left ones too: nobody more can be due in it. Map(class code -> n). */
const sizes = async (conn = null) => new Map((await db.query('SELECT class_code, COUNT(*) AS n FROM members WHERE class_code IS NOT NULL GROUP BY class_code', [], conn)).map((r) => [r.class_code, r.n]));

const classNames = async (conn = null) => new Map((await db.query('SELECT code, name FROM payroll_classes ORDER BY LENGTH(code), code', [], conn)).map((c) => [c.code, c.name]));
/** The batches a member has something in: a Set of ids. */
const batchesOf = async (memberId) => new Set((await db.query('SELECT batch_id FROM contribution_receipts WHERE member_id = ?', [memberId])).map((r) => r.batch_id));

/** The word of the fund on how it collects, held so that two postings of a fund of once a year go one after the other, and how many batches there are of the year at this moment. */
async function holdYear(fundId, year, conn) {
  await db.query('SELECT id FROM fund_collections WHERE fund_id = ? ORDER BY from_year FOR UPDATE', [fundId], conn);
  return (await db.query('SELECT id FROM contribution_batches WHERE fund_id = ? AND period BETWEEN ? AND ? FOR SHARE', [fundId, `${year}01`, `${year}12`], conn)).map((b) => b.id);
}

/*
 * Of a whole service the receipts are read by their batch, from the key that holds the amount too: without the word MySQL reads those of every year,
 * to have them in the order of the members. Of one member it finds them by the member.
 */
const BY_BATCH = 'FORCE INDEX (idx_contribution_receipts_batch)';

/** The months of some batches as numbers, the earliest the lowest, so that a year of receipts is compared by number: { place, params } the number of a receipt, { month, months } the month of a number again; of(batch id) and periodOf(number) the same here. */
function placesOf(list) {
  if (!list.length) return { place: 'NULL', params: [], month: (n) => `ELT(${n}, NULL)`, months: [], of: () => null, periodOf: () => null };
  const sorted = [...list].sort((a, b) => a.period.localeCompare(b.period));
  return { place: 'NULLIF(FIELD(batch_id, ?), 0)', params: [sorted.map((b) => b.id)], month: (n) => `ELT(${n}, ?)`, months: [sorted.map((b) => b.period)], of: (id) => sorted.findIndex((b) => b.id === id) + 1, periodOf: (n) => sorted[n - 1].period };
}

/** Of the people in `own` (batch ids) or `pending` (a query of member_id), those who have something in `others` ({ id, period }) too, by the first month of those: [{ period, members }]. */
async function again({ own, others, pending = null }, conn = null) {
  if (!others.length || (!own.length && !pending)) return [];
  const at = placesOf(others);
  const mine = [
    ...(own.length ? [{ sql: 'SELECT member_id FROM contribution_receipts WHERE batch_id IN (?)', params: [own] }] : []),
    ...(pending ? [{ sql: `SELECT p.member_id FROM (${pending.sql}) p`, params: pending.params }] : []),
  ];
  const rows = await db.query(
    `SELECT o.first_, COUNT(*) AS members FROM (SELECT DISTINCT member_id FROM (${mine.map((x) => x.sql).join(' UNION ALL ')}) n) x
       JOIN (SELECT member_id, MIN(${at.place}) AS first_ FROM contribution_receipts ${BY_BATCH} WHERE batch_id IN (?) GROUP BY member_id) o ON o.member_id = x.member_id GROUP BY o.first_`,
    [...mine.flatMap((x) => x.params), ...at.params, others.map((b) => b.id)], conn
  );
  // two batches of one month are one month
  const byMonth = new Map();
  for (const r of rows) byMonth.set(at.periodOf(r.first_), (byMonth.get(at.periodOf(r.first_)) || 0) + r.members);
  return [...byMonth].map(([period, members]) => ({ period, members })).sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * What came for each member in a year: came (in the month), received (in all of it), again_from (the first other month with something) and own_at (the month
 * they were collected in).
 */
function cameSql({ period, year, collecting, pending, pendingCollects }, memberIds) {
  const here = orNone(year.filter((b) => b.period === period).map((b) => b.id));
  const ids = orNone(year.map((b) => b.id));
  const again = placesOf(year.filter((b) => b.period !== period));
  const from = `contribution_receipts ${memberIds ? '' : BY_BATCH}`;
  const of = memberIds ? 'AND member_id IN (?)' : '';
  const ofParams = memberIds ? [memberIds] : [];
  if (!pending) {
    const at = placesOf(collecting);
    return {
      sql: `SELECT member_id, SUM(IF(batch_id IN (?), amount, 0)) AS came, SUM(amount) AS received, ${again.month(`MIN(${again.place})`)} AS again_from, ${at.month(`MIN(${at.place})`)} AS own_at
          FROM ${from} WHERE batch_id IN (?) ${of} GROUP BY member_id`,
      params: [here, ...again.params, ...again.months, ...at.params, ...at.months, ids, ...ofParams],
    };
  }
  // what is about to be posted has no batch yet, so it stands among them as number 0
  const at = placesOf(pendingCollects ? [...collecting, { id: 0, period }] : collecting);
  return {
    sql: `SELECT member_id, SUM(IF(now_, amount, 0)) AS came, SUM(amount) AS received, ${again.month('MIN(other)')} AS again_from, ${at.month('MIN(own)')} AS own_at FROM (
            SELECT member_id, amount, batch_id IN (?) AS now_, ${again.place} AS other, ${at.place} AS own FROM ${from} WHERE batch_id IN (?) ${of}
            UNION ALL SELECT p.member_id, p.amount, 1, NULL, ? FROM (${pending.sql}) p WHERE 1 = 1 ${of}) x GROUP BY member_id`,
    params: [...again.months, ...at.months, here, ...again.params, ...at.params, ids, ...ofParams, pendingCollects ? at.of(0) : null, ...pending.params, ...ofParams],
  };
}

/**
 * A month of a year: a row for each member who is due and whose class was collected in it, and for whoever has something in it.
 *
 *   y   { period, collected: [{ classCode, period }], times: [{ period, setId, first, last }], late: [batch ids], year, collecting: [{ id, period }], taken: [class codes],
 *         who, sent: [batch ids of the years before], before: [ids], takenBefore: [class codes], pending, pendingCollects, only }
 *     times        each month a class was collected in, and this one, with the amounts that apply to it
 *     late         the arrears of the month                             year        what stands in the whole year, arrears apart
 *     collecting   the batches that were a class's collection           before      what stood in the year of the collection before
 *
 * at_ is the month the member's class was collected in: the one they were collected in themselves, else that of the class they are in now (Y3).
 * came is what came in the month, received what came in the whole year. The amount, the difference and the state of the year are given in the
 * month of the collection alone. In the others: twice, counted (it counts for the collection), alone (nothing it could count for), arrears.
 */
function yearSql(y, memberIds = null) {
  const { period, collected, times, late, year, collecting, taken, before, takenBefore, pending = null, pendingCollects = false, only = null } = y;
  const due = rules.dueInYear({ who: y.who, sent: y.sent });
  const of = memberIds ? 'AND member_id IN (?)' : '';
  const ofParams = memberIds ? [memberIds] : [];
  const classes = collected.length ? collected : [{ classCode: '', period: '' }];
  const arrears = [{ sql: 'SELECT member_id, amount FROM contribution_receipts WHERE batch_id IN (?)', params: [orNone(late)] }, ...(pending && pending.arrears ? [pending.arrears] : [])];
  const came = cameSql({ period, year, collecting, pending, pendingCollects }, memberIds);
  return {
    sql: `WITH classes AS (
        ${classes.map(() => 'SELECT ? AS class_code, ? AS period').join(' UNION ALL ')}
      ), times AS (
        ${times.map(() => 'SELECT ? AS period, ? AS set_id, CAST(? AS DATE) AS first_day, CAST(? AS DATE) AS last_day').join(' UNION ALL ')}
      ), came AS (
        ${came.sql}
      ), late AS (
        SELECT member_id, SUM(amount) AS amount FROM (${arrears.map((a) => a.sql).join(' UNION ALL ')}) z WHERE 1 = 1 ${of} GROUP BY member_id
      ), prior AS (
        SELECT member_id, SUM(amount) AS amount FROM contribution_receipts ${memberIds ? '' : BY_BATCH} WHERE batch_id IN (?) ${of} GROUP BY member_id
      ), people AS (
        SELECT m.id, m.service_number, m.number_key, m.full_name, m.class_code, COALESCE(c.own_at, g.period) AS at_, COALESCE(c.came, 0) AS came, COALESCE(c.received, 0) AS received, c.again_from,
               COALESCE(a.amount, 0) AS arrears, t.set_id, COALESCE(c.own_at, g.period) IS NOT NULL AND ${due.sql} AS due,
               (SELECT r.rank_id FROM member_ranks r WHERE r.member_id = m.id AND r.from_date <= t.last_day ORDER BY r.member_id DESC, r.from_date DESC LIMIT 1) AS rank_id
          FROM members m LEFT JOIN came c ON c.member_id = m.id LEFT JOIN classes g ON g.class_code = m.class_code LEFT JOIN late a ON a.member_id = m.id
          JOIN times t ON t.period = COALESCE(c.own_at, g.period, ?)
         WHERE m.status <> 'joined' ${memberIds ? 'AND m.id IN (?)' : ''} ${only ? `AND (m.class_code = ? OR m.id IN (${only.sql}))` : ''} AND (c.came > 0 OR a.amount > 0 OR COALESCE(c.own_at, g.period) = ?)
      ), whole AS (
        SELECT /*+ NO_MERGE(t) */ t.id, t.service_number, t.number_key, t.full_name, t.class_code, k.code AS rank_code, k.name AS rank_name, t.rank_id, t.at_, ? AS at_month,
               IF(t.due, COALESCE(s.amount, 0), 0) AS amount_due, t.came, t.received, t.arrears,
               IF(t.came > 0, t.again_from, NULL) AS again_from, (t.received > 0 OR t.class_code IN (?)) AS taken,
               IF(b.amount IS NOT NULL OR t.class_code IN (?), COALESCE(b.amount, 0), NULL) AS earlier
          FROM people t
          LEFT JOIN ref_rank k ON k.id = t.rank_id
          LEFT JOIN contribution_rates s ON s.set_id = t.set_id AND s.rank_id = t.rank_id
          LEFT JOIN prior b ON b.member_id = t.id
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
      ...classes.flatMap((c) => [c.classCode, c.period]), ...times.flatMap((t) => [t.period, t.setId || 0, t.first, t.last]), ...came.params,
      ...arrears.flatMap((a) => a.params), ...ofParams, orNone(before), ...ofParams,
      ...due.params, period, ...ofParams, ...(only ? [only.classCode, ...only.params] : []), period,
      period, orBlank(taken), orBlank(takenBefore),
    ],
  };
}

module.exports = { cameByClass, dueByClass, sizes, classNames, batchesOf, again, holdYear, yearSql };
