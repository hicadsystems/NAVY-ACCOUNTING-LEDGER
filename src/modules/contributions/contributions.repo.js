'use strict';

/*
 * Contributions' SQL: the amounts of each rank, and what was due and what came for each member of a month. The sums
 * are the database's, in exact decimals.
 */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { keyOf, words } = require('../../shared/service-number');
const { personColumns, personJoin } = require('../../shared/person');
const rules = require('./contributions.rules');
const { yearSql } = require('./contributions.year.repo');

// ---- the amounts ----

const SET = `SELECT s.*, ${personColumns('e', 'entered')}, ${personColumns('d', 'decided')} FROM contribution_rate_sets s ${personJoin('e', 's.entered_by')} ${personJoin('d', 's.decided_by')}`;

/** The funds that take contributions: [{ id, code, name, who, said, open }]. `who` is who is due in it, and `said` how it collects from which year on (contributions.rules.js, howIn). */
async function funds(conn = null) {
  const [all, said] = await Promise.all([
    db.query(
      `SELECT f.id, f.code, f.name, f.contributions_due AS who, p.period AS open FROM funds f LEFT JOIN fund_periods p ON p.open_fund_id = f.id
        WHERE f.contribution_main_id IS NOT NULL AND f.is_active = 1 ORDER BY f.id`, [], conn
    ),
    db.query('SELECT fund_id, from_year, how, usual_month FROM fund_collections ORDER BY fund_id, from_year', [], conn),
  ]);
  return all.map((f) => ({ ...f, said: said.filter((s) => s.fund_id === f.id) }));
}

/** The main account members' contribution accounts hang on: a member's account number is this and the service number. */
async function mainCode(fundId) {
  return (await db.query('SELECT m.code FROM funds f JOIN main_accounts m ON m.id = f.contribution_main_id WHERE f.id = ?', [fundId]))[0].code;
}

async function sets(fundId, conn = null) {
  return db.query(`${SET} WHERE s.fund_id = ? ORDER BY s.from_period DESC, s.id DESC`, [fundId], conn);
}

async function lockSet(fundId, id, conn) {
  return (await db.query('SELECT * FROM contribution_rate_sets WHERE id = ? AND fund_id = ? FOR UPDATE', [id, fundId], conn))[0] || null;
}

async function amounts(setIds, conn = null) {
  if (!setIds.length) return [];
  return db.query('SELECT r.set_id, r.rank_id, k.name AS rank_name, k.code AS rank_code, r.amount FROM contribution_rates r JOIN ref_rank k ON k.id = r.rank_id WHERE r.set_id IN (?) ORDER BY k.sort_order, k.name', [setIds], conn);
}

/** The approved set that applies to a month, or null. */
async function setFor(fundId, period, conn = null) {
  return (await db.query('SELECT id, from_period FROM contribution_rate_sets WHERE fund_id = ? AND approved_period <= ? ORDER BY approved_period DESC LIMIT 1', [fundId, period], conn))[0] || null;
}

const ranks = (conn = null) => db.query('SELECT id, name, code, amount_optional FROM ref_rank WHERE is_active = 1 ORDER BY sort_order, name', [], conn);

async function insertSet({ fundId, from, by }, rows, conn) {
  const { insertId } = await db.query("INSERT INTO contribution_rate_sets (fund_id, waiting_fund_id, from_period, status, entered_by, created_by) VALUES (?, ?, ?, 'waiting', ?, ?)", [fundId, fundId, from, by, by], conn);
  await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES ?', [rows.map((r) => [insertId, r.rankId, r.amount])], conn);
  return insertId;
}

async function approveSet(id, by, conn) {
  await db.query("UPDATE contribution_rate_sets SET status = 'approved', waiting_fund_id = NULL, approved_period = from_period, decided_by = ?, decided_at = NOW() WHERE id = ?", [by, id], conn);
}

async function rejectSet(id, by, reason, conn) {
  await db.query("UPDATE contribution_rate_sets SET status = 'rejected', waiting_fund_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, id], conn);
}

// ---- a month ----

/*
 * A fund of once a year has its own query (contributions.year.repo.js), with the same columns; `month.yearly` says which.
 *
 * One row for each member who is due an amount or for whom something came: expected, received, the month before, and
 * how the two agree. A member's rank is the last one payroll had given by the end of the month; the first ever brought
 * counts for the months before it too. `taken` is the classes whose month has been taken in: until then nothing is
 * short or missing. NO_MERGE: each member is worked out once, not again wherever `expected` is used.
 *
 *   month   { setId, first, last, who, sent: [batch ids], batches: [ids], late: [ids], taken: [class codes], before: [batch ids], takenBefore: [class codes] }
 *           late      the batches of arrears: they are shown, and nothing is set against them
 *           pending   { sql, params, arrears: { sql, params } or null }: queries of member_id and amount, what a payroll month not posted yet would add
 *           only      { classCode, sql, params }: the members of the class, and those whose member_id the query gives
 */
function monthSql(month, memberIds = null) {
  if (month.yearly) return yearSql(month, memberIds);
  const { setId, first, last, who, sent, batches, late, taken, before, takenBefore, pending = null, only = null } = month;
  const due = rules.due({ first, last, who, sent, pending });
  const none = [0];
  const some = (list) => (list.length ? list : ['']);
  const of = memberIds ? 'AND member_id IN (?)' : '';
  const ofParams = memberIds ? [memberIds] : [];
  // the arrears are only asked for where there can be any
  const arrears = [
    ...(late.length ? [{ sql: 'SELECT member_id, amount FROM contribution_receipts WHERE batch_id IN (?)', params: [late] }] : []),
    ...(pending && pending.arrears ? [pending.arrears] : []),
  ];
  return {
    sql: `WITH ranked AS (
        SELECT member_id, rank_id, ROW_NUMBER() OVER (PARTITION BY member_id ORDER BY from_date DESC) AS n FROM member_ranks WHERE from_date <= ? ${of}
      ), came AS (
        SELECT member_id, SUM(amount) AS amount FROM ${pending ? `(SELECT member_id, amount FROM contribution_receipts WHERE batch_id IN (?) UNION ALL ${pending.sql}) x WHERE 1 = 1` : 'contribution_receipts WHERE batch_id IN (?)'} ${of} GROUP BY member_id
      ), prior AS (
        SELECT member_id, SUM(amount) AS amount FROM contribution_receipts WHERE batch_id IN (?) ${of} GROUP BY member_id
      ), ${arrears.length ? `late AS (
        SELECT member_id, SUM(amount) AS amount FROM (${arrears.map((a) => a.sql).join(' UNION ALL ')}) y WHERE 1 = 1 ${of} GROUP BY member_id
      ), ` : ''}whole AS (
        SELECT m.id, m.service_number, m.number_key, m.full_name, m.class_code, k.code AS rank_code, k.name AS rank_name, r.rank_id,
               COALESCE(IF(${due.sql}, t.amount, 0), 0) AS expected, COALESCE(c.amount, 0) AS received, ${arrears.length ? 'COALESCE(a.amount, 0)' : '0.00'} AS arrears,
               (c.amount IS NOT NULL OR m.class_code IN (?)) AS taken,
               IF(b.amount IS NOT NULL OR m.class_code IN (?), COALESCE(b.amount, 0), NULL) AS previous
          FROM members m
          LEFT JOIN ranked r ON r.member_id = m.id AND r.n = 1
          LEFT JOIN ref_rank k ON k.id = r.rank_id
          LEFT JOIN contribution_rates t ON t.set_id = ? AND t.rank_id = r.rank_id
          LEFT JOIN came c ON c.member_id = m.id
          LEFT JOIN prior b ON b.member_id = m.id
          ${arrears.length ? 'LEFT JOIN late a ON a.member_id = m.id' : ''}
         WHERE m.status <> 'joined' ${memberIds ? 'AND m.id IN (?)' : ''} ${only ? `AND (m.class_code = ? OR m.id IN (${only.sql}))` : ''}
      ), rows_ AS (
        SELECT /*+ NO_MERGE(w) */ w.*, w.received AS came, IF(w.taken, w.received - w.expected, NULL) AS difference, 0 AS again, 0 AS within, NULL AS again_from, NULL AS at_,
               CASE ${arrears.length ? "WHEN w.expected = 0 AND w.received = 0 THEN 'arrears' " : ''}WHEN NOT w.taken THEN 'not-taken' WHEN w.received = 0 THEN 'missing' WHEN w.received < w.expected THEN 'short' WHEN w.received > w.expected THEN 'over' ELSE 'matched' END AS state,
               IF(w.taken AND w.previous IS NOT NULL, w.received - w.previous, NULL) AS moved
          FROM whole w WHERE w.expected > 0 OR w.received > 0${arrears.length ? ' OR w.arrears > 0' : ''}
      )`,
    params: [
      last, ...ofParams, batches.length ? batches : none, ...(pending ? pending.params : []), ...ofParams, before.length ? before : none, ...ofParams,
      ...arrears.flatMap((a) => a.params), ...(arrears.length ? ofParams : []),
      ...due.params, some(taken), some(takenBefore), setId || 0, ...ofParams, ...(only ? [only.classCode, ...only.params] : []),
    ],
  };
}

// collected twice, and a line of somebody whose class is not collected or who was not due in it, are of a fund of once a year
const DIFFERENT = "state IN ('short', 'over', 'missing', 'alone') OR again = 1 OR (state = 'matched' AND moved <> 0)";

/** state: one of them ('twice' is everybody collected from twice, whatever else they are), 'different' for the discrepancies, or ''. */
function monthFilter({ state, q }) {
  const where = [];
  const params = [];
  if (state === 'different') where.push(`(${DIFFERENT})`);
  else if (state === 'twice') where.push('again = 1');
  else if (state) { where.push('state = ?'); params.push(state); }
  if (q) {
    const names = words(q);
    const parts = [`(${names.map(() => 'full_name LIKE ?').join(' AND ') || 'FALSE'})`];
    params.push(...names.map((w) => `%${escapeLike(w)}%`));
    if (keyOf(q)) { parts.push('number_key LIKE ?'); params.push(`%${escapeLike(keyOf(q))}%`); }
    where.push(`(${parts.join(' OR ')})`);
  }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function countMonth(month, f) {
  const m = monthSql(month);
  const w = monthFilter(f);
  return (await db.query(`${m.sql} SELECT COUNT(*) AS n FROM rows_ ${w.sql}`, [...m.params, ...w.params]))[0].n;
}

async function monthRows(month, f, { limit, offset }) {
  const m = monthSql(month);
  const w = monthFilter(f);
  // whoever is collected from twice comes first of what is different
  return db.query(`${m.sql} SELECT * FROM rows_ ${w.sql} ORDER BY ${month.yearly && f.state === 'different' ? 'again DESC, ' : ''}number_key, id LIMIT ? OFFSET ?`, [...m.params, ...w.params, limit, offset]);
}

/** The whole month: how many at each state, and the sums of what has been taken in. In a fund of once a year also `again_from`: [{ period, members }], from which month those collected from twice were collected first. */
async function monthTotals(month) {
  const m = monthSql(month);
  const others = month.yearly ? [...new Set(month.year.map((b) => b.period))].filter((p) => p !== month.period).sort() : [];
  const totals = (await db.query(
    `${m.sql} SELECT COUNT(*) AS members, COALESCE(SUM(state <> 'not-taken'), 0) AS taken, COALESCE(SUM(state = 'matched'), 0) AS matched, COALESCE(SUM(state = 'short'), 0) AS short,
         COALESCE(SUM(state = 'over'), 0) AS over_, COALESCE(SUM(state = 'missing'), 0) AS missing, COALESCE(SUM(${DIFFERENT}), 0) AS different,
         COALESCE(SUM(again), 0) AS twice, COALESCE(SUM(within), 0) AS within, COALESCE(SUM(state = 'alone'), 0) AS alone, COALESCE(SUM(state = 'counted'), 0) AS counted, COALESCE(SUM(arrears > 0), 0) AS arrears_members, COALESCE(SUM(arrears), 0) AS arrears, COALESCE(SUM(came), 0) AS came,
         COALESCE(SUM(expected), 0) AS expected_all, COALESCE(SUM(IF(state <> 'not-taken', expected, 0)), 0) AS expected, COALESCE(SUM(IF(expected IS NULL, 0, received)), 0) AS received,
         COALESCE(SUM(difference), 0) AS difference${others.map((p, i) => `, COALESCE(SUM(again = 1 AND again_from = ?), 0) AS again_${i}`).join('')} FROM rows_`,
    [...m.params, ...others]
  ))[0];
  return { ...totals, again_from: others.map((period, i) => ({ period, members: Number.parseInt(totals[`again_${i}`], 10) })).filter((a) => a.members) };
}

/** Of those collected from twice, how many come to no more than what is due: monthTotals' `within` alone. */
async function monthWithin(month) {
  const m = monthSql(month);
  return Number.parseInt((await db.query(`${m.sql} SELECT COALESCE(SUM(within), 0) AS n FROM rows_`, m.params))[0].n, 10);
}

/** Members who are due but whose rank has no amount and needs one: [{ rank_name, n }], so that nobody is left out in silence. `classes`: of these alone. */
async function withoutAmount({ setId, first, last, who, sent, classes = null }) {
  if (classes && !classes.length) return [];
  const due = rules.due({ first, last, who, sent });
  return db.query(
    `WITH ranked AS (SELECT member_id, rank_id, rank_text, ROW_NUMBER() OVER (PARTITION BY member_id ORDER BY from_date DESC) AS n FROM member_ranks WHERE from_date <= ?)
     SELECT COALESCE(k.name, r.rank_text) AS rank_name, COUNT(*) AS n
       FROM members m LEFT JOIN ranked r ON r.member_id = m.id AND r.n = 1 LEFT JOIN ref_rank k ON k.id = r.rank_id
       LEFT JOIN contribution_rates t ON t.set_id = ? AND t.rank_id = r.rank_id
      WHERE ${due.sql} ${classes ? 'AND m.class_code IN (?)' : ''} AND t.id IS NULL AND NOT COALESCE(k.amount_optional, 0) GROUP BY COALESCE(k.name, r.rank_text) ORDER BY n DESC`,
    [last, setId || 0, ...due.params, ...(classes ? [classes] : [])]
  );
}

/** One member's month (the ids of the record and of what was joined to it have one row between them). */
async function memberMonth(month, memberId) {
  const m = monthSql(month, [memberId]);
  return (await db.query(`${m.sql} SELECT * FROM rows_`, m.params))[0] || null;
}

/** What each fund's approved set gives for a rank in a month. */
async function amountFor(setId, rankId) {
  const r = setId && rankId ? (await db.query('SELECT amount FROM contribution_rates WHERE set_id = ? AND rank_id = ?', [setId, rankId]))[0] : null;
  return r ? r.amount : null;
}

module.exports = {
  funds, mainCode, sets, lockSet, amounts, setFor, ranks, insertSet, approveSet, rejectSet, countMonth, monthRows, monthTotals, monthWithin, withoutAmount, memberMonth, amountFor,
};
