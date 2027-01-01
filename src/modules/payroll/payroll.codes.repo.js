'use strict';

/* The SQL of the pay codes and of what each is to the ledger. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');
const { NOT_OURS } = require('./payroll.choices');

const has = (condition) => `EXISTS (SELECT 1 FROM payroll_code_matches x WHERE x.code_id = c.id AND ${condition})`;
// what a code is now: the approved match that no later one has overtaken
const LATEST = "x.status = 'approved' AND NOT EXISTS (SELECT 1 FROM payroll_code_matches y WHERE y.code_id = x.code_id AND y.approved_period > x.approved_period)";
const IS = {
  unmatched: `NOT ${has("x.status = 'approved'")}`,
  waiting: has("x.status = 'waiting'"),
  contribution: has(`${LATEST} AND x.goes_to = 'contribution'`),
  loan: has(`${LATEST} AND x.goes_to = 'loan'`),
  none: has(`${LATEST} AND x.goes_to = 'none'`),
};

// what is on the page unless the others are asked for: in use in a class (or nobody could ask), matched or waiting to be, or met with money in a month
// taken in, codes of pay apart
const LISTED = `(c.active IS NULL OR c.active = 1 OR ${has("x.status IN ('approved', 'waiting')")} OR (LEFT(c.code, 2) NOT IN (?) AND EXISTS (SELECT 1 FROM payroll_month_codes k WHERE k.code_id = c.id)))`;

function filter({ q, state, inactive }) {
  const where = inactive ? [] : [LISTED];
  const params = inactive ? [] : [NOT_OURS];
  if (state) where.push(IS[state]);
  if (q) { where.push('(c.code LIKE ? OR c.description LIKE ?)'); params.push(`%${escapeLike(q)}%`, `%${escapeLike(q)}%`); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

const counts = async ({ inactive }) => (await db.query(`SELECT COUNT(*) AS all_, (SELECT COUNT(DISTINCT l.code_id) FROM payroll_months m JOIN payroll_lines l ON l.month_id = m.id AND l.state = 'no-code' WHERE m.live IS NOT NULL) AS met, ${Object.entries(IS).map(([k, sql]) => `COALESCE(SUM(${sql}), 0) AS ${k}`).join(', ')} FROM payroll_codes c ${inactive ? '' : `WHERE ${LISTED}`}`, [NOT_OURS]))[0]; // met: in lines nobody has matched
async function count(f) {
  const w = filter(f);
  return (await db.query(`SELECT COUNT(*) AS n FROM payroll_codes c ${w.sql}`, w.params))[0].n;
}

/** Those met in lines that nobody has matched come first. */
async function list(f, { limit, offset }) {
  const w = filter(f);
  return db.query(
    `SELECT c.*, COALESCE(u.n, 0) AS unmatched_lines, COALESCE(u.amount, 0) AS unmatched_amount, u.first_period FROM payroll_codes c
       LEFT JOIN (SELECT l.code_id, COUNT(*) AS n, SUM(l.amount) AS amount, MIN(m.period) AS first_period FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id AND m.live IS NOT NULL WHERE l.state = 'no-code' GROUP BY l.code_id) u ON u.code_id = c.id
       ${w.sql} ORDER BY u.n IS NULL, c.code LIMIT ? OFFSET ?`,
    [...w.params, limit, offset]
  );
}

const matchesOf = async (codeIds) => (codeIds.length ? db.query(
  `SELECT x.*, f.name AS fund_name, ${personColumns('e', 'entered_user')}, ${personColumns('d', 'decided_user')} FROM payroll_code_matches x LEFT JOIN funds f ON f.id = x.fund_id
     ${personJoin('e', 'x.entered_by')} ${personJoin('d', 'x.decided_by')} WHERE x.code_id IN (?) ORDER BY x.from_period DESC, x.id DESC`,
  [codeIds]
) : []);
const code = async (id) => (await db.query('SELECT id, code, description FROM payroll_codes WHERE id = ?', [id]))[0] || null;
const funds = () => db.query('SELECT id, name, contribution_main_id IS NOT NULL AS contributions, loan_main_id IS NOT NULL AS loans FROM funds WHERE is_active = 1 ORDER BY id');

/** Whether these codes come from IPPIS, by each class's own list: [{ code_id, class_name, by_ippis }]. */
const flagsOf = async (codeIds) => (codeIds.length ? db.query('SELECT k.code_id, c.name AS class_name, k.by_ippis FROM payroll_class_codes k JOIN payroll_classes c ON c.code = k.class_code WHERE k.code_id IN (?) ORDER BY LENGTH(c.code), c.code', [codeIds]) : []);

async function insert({ codeId, from, goesTo, arrears = false, fundId, by }, conn) {
  return (await db.query("INSERT INTO payroll_code_matches (code_id, from_period, goes_to, arrears, fund_id, status, entered_by, waiting_code_id, created_by) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?, ?)", [codeId, from, goesTo, arrears ? 1 : 0, fundId, by, codeId, by], conn)).insertId;
}
const lock = async (id, conn) => (await db.query('SELECT x.*, c.code, f.name AS fund_name FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id LEFT JOIN funds f ON f.id = x.fund_id WHERE x.id = ? FOR UPDATE OF x', [id], conn))[0] || null;

/** The approved one of the same month gives way. */
async function replace(m, conn) {
  await db.query("UPDATE payroll_code_matches SET status = 'replaced', approved_period = NULL WHERE code_id = ? AND approved_period = ?", [m.code_id, m.from_period], conn);
}
async function decide(id, { status, by, reason = null, period = null }, conn) {
  await db.query('UPDATE payroll_code_matches SET status = ?, decided_by = ?, decided_at = NOW(), reason = ?, waiting_code_id = NULL, approved_period = ? WHERE id = ?', [status, by, reason, period, id], conn);
}

/** What every code is now: [{ code, goes_to, fund_id }]. One with no approved match is not among them. */
const latest = (conn = null) => db.query(`SELECT c.code, x.goes_to, x.fund_id FROM payroll_codes c JOIN payroll_code_matches x ON x.code_id = c.id WHERE ${LATEST}`, [], conn);

module.exports = { latest, counts, count, list, matchesOf, flagsOf, code, funds, insert, lock, replace, decide };
