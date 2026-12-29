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

// ---- the amounts ----

const SET = `SELECT s.*, ${personColumns('e', 'entered')}, ${personColumns('d', 'decided')} FROM contribution_rate_sets s ${personJoin('e', 's.entered_by')} ${personJoin('d', 's.decided_by')}`;

/** The funds that take contributions: [{ id, code, name, who, open }]. `who` is who is due in it (contributions.rules.js). */
async function funds() {
  return db.query(
    `SELECT f.id, f.code, f.name, f.contributions_due AS who, p.period AS open FROM funds f LEFT JOIN fund_periods p ON p.open_fund_id = f.id
      WHERE f.contribution_main_id IS NOT NULL AND f.is_active = 1 ORDER BY f.id`
  );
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
 * One row for each member who is due an amount or for whom something came: expected, received, the month before, and
 * how the two agree. A member's rank is the last one payroll had given by the end of the month; the first ever brought
 * counts for the months before it too. `taken` is the classes whose month has been taken in: until then nothing is
 * short or missing. NO_MERGE: each member is worked out once, not again wherever `expected` is used.
 *
 *   month   { setId, first, last, who, sent: [batch ids], batches: [ids], taken: [class codes], before: [batch ids], takenBefore: [class codes] }
 *           pending   { sql, params }: a query of member_id and amount, what a payroll month not posted yet would add
 *           only      { classCode, sql, params }: the members of the class, and those whose member_id the query gives
 */
function monthSql({ setId, first, last, who, sent, batches, taken, before, takenBefore, pending = null, only = null }, memberIds = null) {
  const due = rules.due({ first, last, who, sent, pending });
  const none = [0];
  const some = (list) => (list.length ? list : ['']);
  const of = memberIds ? 'AND member_id IN (?)' : '';
  const ofParams = memberIds ? [memberIds] : [];
  return {
    sql: `WITH ranked AS (
        SELECT member_id, rank_id, ROW_NUMBER() OVER (PARTITION BY member_id ORDER BY from_date DESC) AS n FROM member_ranks WHERE from_date <= ? ${of}
      ), came AS (
        SELECT member_id, SUM(amount) AS amount FROM ${pending ? `(SELECT member_id, amount FROM contribution_receipts WHERE batch_id IN (?) UNION ALL ${pending.sql}) x WHERE 1 = 1` : 'contribution_receipts WHERE batch_id IN (?)'} ${of} GROUP BY member_id
      ), prior AS (
        SELECT member_id, SUM(amount) AS amount FROM contribution_receipts WHERE batch_id IN (?) ${of} GROUP BY member_id
      ), whole AS (
        SELECT m.id, m.service_number, m.number_key, m.full_name, m.class_code, k.code AS rank_code, k.name AS rank_name, r.rank_id,
               COALESCE(IF(${due.sql}, t.amount, 0), 0) AS expected, COALESCE(c.amount, 0) AS received,
               (c.amount IS NOT NULL OR m.class_code IN (?)) AS taken,
               IF(b.amount IS NOT NULL OR m.class_code IN (?), COALESCE(b.amount, 0), NULL) AS previous
          FROM members m
          LEFT JOIN ranked r ON r.member_id = m.id AND r.n = 1
          LEFT JOIN ref_rank k ON k.id = r.rank_id
          LEFT JOIN contribution_rates t ON t.set_id = ? AND t.rank_id = r.rank_id
          LEFT JOIN came c ON c.member_id = m.id
          LEFT JOIN prior b ON b.member_id = m.id
         WHERE m.status <> 'joined' ${memberIds ? 'AND m.id IN (?)' : ''} ${only ? `AND (m.class_code = ? OR m.id IN (${only.sql}))` : ''}
      ), rows_ AS (
        SELECT /*+ NO_MERGE(w) */ w.*, IF(w.taken, w.received - w.expected, NULL) AS difference,
               CASE WHEN NOT w.taken THEN 'not-taken' WHEN w.received = 0 THEN 'missing' WHEN w.received < w.expected THEN 'short' WHEN w.received > w.expected THEN 'over' ELSE 'matched' END AS state,
               IF(w.taken AND w.previous IS NOT NULL, w.received - w.previous, NULL) AS moved
          FROM whole w WHERE w.expected > 0 OR w.received > 0
      )`,
    params: [
      last, ...ofParams, batches.length ? batches : none, ...(pending ? pending.params : []), ...ofParams, before.length ? before : none, ...ofParams,
      ...due.params, some(taken), some(takenBefore), setId || 0, ...ofParams, ...(only ? [only.classCode, ...only.params] : []),
    ],
  };
}

const DIFFERENT = "state IN ('short', 'over', 'missing') OR (state = 'matched' AND moved <> 0)";

/** state: one of the five, 'different' for the discrepancies, or ''. */
function monthFilter({ state, q }) {
  const where = [];
  const params = [];
  if (state === 'different') where.push(`(${DIFFERENT})`);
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
  return db.query(`${m.sql} SELECT * FROM rows_ ${w.sql} ORDER BY number_key, id LIMIT ? OFFSET ?`, [...m.params, ...w.params, limit, offset]);
}

/** The whole month: how many at each state, and the sums of what has been taken in. */
async function monthTotals(month) {
  const m = monthSql(month);
  return (await db.query(
    `${m.sql} SELECT COUNT(*) AS members, COALESCE(SUM(state <> 'not-taken'), 0) AS taken, COALESCE(SUM(state = 'matched'), 0) AS matched, COALESCE(SUM(state = 'short'), 0) AS short,
         COALESCE(SUM(state = 'over'), 0) AS over_, COALESCE(SUM(state = 'missing'), 0) AS missing, COALESCE(SUM(${DIFFERENT}), 0) AS different,
         COALESCE(SUM(expected), 0) AS expected_all, COALESCE(SUM(IF(state <> 'not-taken', expected, 0)), 0) AS expected, COALESCE(SUM(received), 0) AS received,
         COALESCE(SUM(difference), 0) AS difference FROM rows_`,
    m.params
  ))[0];
}

/** Members who are due but whose rank has no amount and needs one: [{ rank_name, n }], so that nobody is left out in silence. */
async function withoutAmount({ setId, first, last, who, sent }) {
  const due = rules.due({ first, last, who, sent });
  return db.query(
    `WITH ranked AS (SELECT member_id, rank_id, rank_text, ROW_NUMBER() OVER (PARTITION BY member_id ORDER BY from_date DESC) AS n FROM member_ranks WHERE from_date <= ?)
     SELECT COALESCE(k.name, r.rank_text) AS rank_name, COUNT(*) AS n
       FROM members m LEFT JOIN ranked r ON r.member_id = m.id AND r.n = 1 LEFT JOIN ref_rank k ON k.id = r.rank_id
       LEFT JOIN contribution_rates t ON t.set_id = ? AND t.rank_id = r.rank_id
      WHERE ${due.sql} AND t.id IS NULL AND NOT COALESCE(k.amount_optional, 0) GROUP BY COALESCE(k.name, r.rank_text) ORDER BY n DESC`,
    [last, setId || 0, ...due.params]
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
  funds, mainCode, sets, lockSet, amounts, setFor, ranks, insertSet, approveSet, rejectSet, countMonth, monthRows, monthTotals, withoutAmount, memberMonth, amountFor,
};
