'use strict';

/* The SQL of the payroll months: what payroll has, what was taken in, its lines, what it posted and what changed since. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { keyOf, words } = require('../../shared/service-number');
const { personColumns, personJoin } = require('../../shared/person');
const { APPLIES } = require('./payroll.match.repo');

const CHUNK = 5000;
const q = (sql, params, conn) => db.query(sql, params, conn);

// ---- what payroll has ----

/** What payroll had for each class, and what each code of it came to. The classes and the codes are kept already. */
async function saveSeen(period, rows, conn) {
  if (!rows.length) return;
  const found = rows.flatMap((r) => r.codes.map((c) => [r.classCode, c]));
  await q(
    `INSERT INTO payroll_seen (class_code, period, state, reason, published_at, navy_lines, navy_total, ippis_lines, ippis_total, seen_at) VALUES ? AS n
     ON DUPLICATE KEY UPDATE state = n.state, reason = n.reason, published_at = n.published_at, navy_lines = n.navy_lines, navy_total = n.navy_total, ippis_lines = n.ippis_lines, ippis_total = n.ippis_total, seen_at = n.seen_at`,
    [rows.map((r) => [r.classCode, period, r.state, r.reason.slice(0, 255), r.publication ? r.publication.publishedAt : null, r.navy.lines, r.navy.total, r.ippis.lines, r.ippis.total, new Date()])], conn
  );
  const ids = found.length ? await codeIds([...new Set(found.map(([, c]) => c.code))], conn) : new Map();
  const seenIds = new Map((await q('SELECT id, class_code FROM payroll_seen WHERE period = ?', [period], conn)).map((r) => [r.class_code, r.id]));
  await q('DELETE c FROM payroll_seen_codes c JOIN payroll_seen s ON s.id = c.seen_id WHERE s.period = ?', [period], conn);
  if (found.length) await q('INSERT INTO payroll_seen_codes (seen_id, code_id, source, line_count, amount) VALUES ?', [found.map(([classCode, c]) => [seenIds.get(classCode), ids.get(c.code), c.source, c.lines, c.amount ?? 0])], conn);
}

/** What a class's own list says of each code: whether it comes from IPPIS, and whether it is in use now (null: not known). A code not in it any more goes. */
async function saveClassCodes(classCode, { flags, active }, conn) {
  const codes = [...flags.keys()].filter((c) => !c.startsWith('PY'));
  if (!codes.length) return;
  const ids = await codeIds(codes, conn);
  await q('INSERT INTO payroll_class_codes (class_code, code_id, by_ippis, active) VALUES ? AS n ON DUPLICATE KEY UPDATE by_ippis = n.by_ippis, active = n.active', [codes.map((c) => [classCode, ids.get(c), flags.get(c), active.get(c)])], conn);
  await q('DELETE FROM payroll_class_codes WHERE class_code = ? AND code_id NOT IN (?)', [classCode, [...ids.values()]], conn);
}

/**
 * Whether each code is in use in payroll now, after a look: `codes` are those of the lists that were read. One of a class whose list could not
 * be read stays what it was there; one in no list is not in use.
 */
async function saveInUse(codes, conn) {
  if (!codes.length) return;
  await q('UPDATE payroll_codes SET active = 0 WHERE code NOT IN (?)', [codes.map((c) => c.code)], conn);
  for (const says of [true, false, null]) { const of = codes.filter((c) => c.active === says).map((c) => c.code); if (of.length) await q('UPDATE payroll_codes SET active = ? WHERE code IN (?)', [says, of], conn); }
  await q('UPDATE payroll_codes c JOIN payroll_class_codes k ON k.code_id = c.id AND k.active = 1 SET c.active = 1', [], conn);
}

/** What payroll had for the ledger when it was looked at: a row for each class, table and code that is matched, and counts. */
const seenForLedger = (period) => q(
  `SELECT s.class_code, x.source, m.goes_to, SUM(x.amount) AS amount FROM payroll_seen s JOIN payroll_seen_codes x ON x.seen_id = s.id
     JOIN (${APPLIES}) m ON m.code_id = x.code_id AND m.goes_to <> 'none'
    WHERE s.period = ? GROUP BY s.class_code, x.source, m.goes_to`, [period, period]
);
/** The classes with a code of the ledger that comes from IPPIS: a Set of their codes. */
const fromIppis = async (period, conn = null) => new Set((await q(`SELECT DISTINCT k.class_code FROM payroll_class_codes k JOIN (${APPLIES}) m ON m.code_id = k.code_id AND m.goes_to <> 'none' WHERE k.by_ippis = 1`, [period], conn)).map((r) => r.class_code));

/** Classes payroll has that the ledger has not met. The refresh of the members keeps their names. */
async function addClasses(classes, conn) {
  if (classes.length) await q('INSERT IGNORE INTO payroll_classes (code, name) VALUES ?', [classes.map((c) => [c.code.slice(0, 20), (c.name || c.code).slice(0, 100)])], conn);
}

/** Codes with payroll's description and whether they come from IPPIS by its central list; one met only in lines has neither, and never empties what is known. */
async function saveCodes(codes, conn) {
  if (!codes.length) return;
  await q("INSERT INTO payroll_codes (code, description, by_ippis) VALUES ? AS n ON DUPLICATE KEY UPDATE description = IF(n.description = '', payroll_codes.description, n.description), by_ippis = COALESCE(n.by_ippis, payroll_codes.by_ippis)", [codes.map((c) => [c.code.slice(0, 40), (c.name || '').slice(0, 150), c.byIppis ?? null])], conn);
}

/** Codes met in lines: what is known of one stays, and one payroll's lists did not have is not in use. */
async function meetCodes(codes, conn) {
  if (codes.length) await q("INSERT INTO payroll_codes (code, active) VALUES ? AS n ON DUPLICATE KEY UPDATE code = payroll_codes.code", [codes.map((code) => [code.slice(0, 40), 0])], conn);
}

const codeIds = async (codes, conn) => new Map((await q('SELECT id, code FROM payroll_codes WHERE code IN (?)', [codes], conn)).map((c) => [c.code, c.id]));
const seen = (period) => q('SELECT s.*, EXISTS (SELECT 1 FROM payroll_seen_codes x WHERE x.seen_id = s.id) AS has_codes FROM payroll_seen s WHERE s.period = ?', [period]);
const seenPeriods = async () => (await q("SELECT DISTINCT period FROM payroll_seen WHERE state <> 'not-published' UNION SELECT DISTINCT period FROM payroll_months")).map((r) => r.period);
const classes = (conn = null) => q('SELECT code, name FROM payroll_classes ORDER BY LENGTH(code), code', [], conn);
const className = async (code, conn = null) => ((await q('SELECT name FROM payroll_classes WHERE code = ?', [code], conn))[0] || {}).name || code;

// ---- months ----

const PEOPLE = [['t', 'taken'], ['s', 'sent'], ['a', 'approved'], ['r', 'rejected'], ['v', 'reversal'], ['f', 'refused'], ['w', 'reversed'], ['d', 'added']];
const COLUMN = { taken: 'taken_by', sent: 'sent_by', approved: 'approved_by', rejected: 'rejected_by', reversal: 'reversal_by', refused: 'reversal_refused_by', reversed: 'reversed_by', added: 'added_by' };
const MONTH = `SELECT m.*, m.outside_total - m.ippis_total AS gap, k.name AS class_name, ${PEOPLE.map(([al, as]) => personColumns(al, `${as}_user`)).join(', ')}
  FROM payroll_months m JOIN payroll_classes k ON k.code = m.class_code ${PEOPLE.map(([al, as]) => personJoin(al, `m.${COLUMN[as]}`)).join(' ')}`;

/** The months that stand of a period. A class has one, or the two of before 30/12/2026, the navy's first. */
const months = (period) => q('SELECT * FROM payroll_months WHERE period = ? AND live IS NOT NULL ORDER BY live', [period]);
/** What they posted or will post, from each of payroll's tables: [{ month_id, source, amount }]. */
const forLedger = (period) => q("SELECT l.month_id, l.source, SUM(l.amount) AS amount FROM payroll_months m JOIN payroll_lines l ON l.month_id = m.id AND l.state = 'matched' WHERE m.period = ? AND m.live IS NOT NULL GROUP BY l.month_id, l.source", [period]);
const month = async (id, conn = null) => (await q(`${MONTH} WHERE m.id = ?`, [id], conn))[0] || null;
const lock = async (id, conn) => (await q('SELECT m.*, k.name AS class_name FROM payroll_months m JOIN payroll_classes k ON k.code = m.class_code WHERE m.id = ? FOR UPDATE OF m', [id], conn))[0] || null;
/** The class's month that stands, or the first of the two of before 30/12/2026: { id, status, source, class_name, period }. */
const live = async ({ classCode, period }, conn = null) => (await q('SELECT m.id, m.status, m.source, m.period, k.name AS class_name FROM payroll_months m JOIN payroll_classes k ON k.code = m.class_code WHERE m.period = ? AND m.class_code = ? AND m.live IS NOT NULL ORDER BY m.live LIMIT 1', [period, classCode], conn))[0] || null;
/** An old IPPIS month that stood second, beside an old Navy one that is reversed now, is the first: while either stands the class's month is not taken in. */
const takePlace = (m, conn) => q('UPDATE payroll_months SET live = 1 WHERE period = ? AND class_code = ? AND live = 2', [m.period, m.class_code], conn);
/** Whether another month of the same class and period has a posting that stands. There is none while the tables are right; asked before posting. */
const standsElsewhere = async (m, conn) => (await q('SELECT p.id FROM payroll_months o JOIN payroll_postings p ON p.month_id = o.id AND p.reversal_document_id IS NULL WHERE o.period = ? AND o.class_code = ? AND o.id <> ? LIMIT 1', [m.period, m.class_code, m.id], conn)).length > 0;
/** Every month that stands (or one), for comparing with payroll; the newest first. */
const standingMonths = (id = null) => q(`SELECT * FROM payroll_months WHERE live IS NOT NULL ${id ? 'AND id = ?' : ''} ORDER BY period DESC, id`, id ? [id] : []);

async function insertMonth(m, conn) {
  return (await q(
    `INSERT INTO payroll_months (class_code, period, read_from, package_id, run_id, published_at, mark, line_count, line_total, ippis_lines, ippis_total, no_ippis, net_total, staff_count, published_net, published_staff, taken_by, created_by)
     VALUES (?)`,
    [[m.classCode, m.period, m.from, m.publication.packageId, m.publication.runId, m.publication.publishedAt, m.mark, m.lineCount, m.lineTotal, m.ippisLines, m.ippisTotal, m.noIppis ? 1 : 0, m.net, m.staff, m.publication.net, m.publication.staff, m.by, m.by]], conn
  )).insertId;
}

/** rows: [[source, number, key, name or null, code id, amount, unpaid]] */
async function insertLines(monthId, rows, conn) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await q('INSERT INTO payroll_lines (month_id, source, payroll_number, number_key, payroll_name, code_id, amount, unpaid) VALUES ?', [rows.slice(i, i + CHUNK).map((r) => [monthId, ...r])], conn);
  }
}

/** The codes of a month, table by table, from its lines, each with what payroll said of it when they were read: `says` is Map(code id -> { byIppis, active }). */
async function saveMonthCodes(monthId, says, conn) {
  await q('DELETE FROM payroll_month_codes WHERE month_id = ?', [monthId], conn);
  await q('INSERT INTO payroll_month_codes (month_id, code_id, source, by_ippis, line_count, amount) SELECT month_id, code_id, source, 0, COUNT(*), SUM(amount) FROM payroll_lines WHERE month_id = ? GROUP BY month_id, code_id, source', [monthId], conn);
  const set = async (column, is) => { const ids = [...says].filter(([, s]) => is(s)).map(([id]) => id); if (ids.length) await q(`UPDATE payroll_month_codes SET ${column} WHERE month_id = ? AND code_id IN (?)`, [monthId, ids], conn); };
  await set('by_ippis = 1', (s) => s.byIppis === true);
  await set('active = 1', (s) => s.active === true);
  await set('active = 0', (s) => s.active === false);
}

/** Changes a month's own row; its version goes up. */
async function update(id, set, conn) {
  const keys = Object.keys(set);
  await q(`UPDATE payroll_months SET ${keys.map((k) => `${k} = ${set[k] === NOW ? 'NOW()' : '?'}`).join(', ')}${keys.length ? ', ' : ''}version = version + 1 WHERE id = ?`, [...keys.map((k) => set[k]).filter((v) => v !== NOW), id], conn);
}
const NOW = Symbol('now');

async function remove(id, conn) {
  for (const t of ['payroll_differences', 'payroll_month_codes', 'payroll_lines']) await q(`DELETE FROM ${t} WHERE month_id = ?`, [id], conn);
  await q('DELETE FROM payroll_months WHERE id = ?', [id], conn);
}

// ---- lines ----

const LINES = `FROM payroll_lines l JOIN payroll_codes c ON c.id = l.code_id LEFT JOIN members m ON m.id = l.member_id`;

function lineFilter(monthId, { states, source = null, fundId = null, unposted = false, q: text = '' }) {
  const where = ['l.month_id = ?', 'l.state IN (?)'];
  const params = [monthId, states];
  if (source) { where.push('l.source = ?'); params.push(source); }
  if (fundId) { where.push('l.fund_id = ?'); params.push(fundId); }
  if (unposted) where.push('l.posting_id IS NULL');
  if (text) {
    const names = words(text);
    const parts = ['c.code LIKE ?', `(${names.map(() => 'm.full_name LIKE ?').join(' AND ') || 'FALSE'})`, `(${names.map(() => 'l.payroll_name LIKE ?').join(' AND ') || 'FALSE'})`];
    const like = names.map((w) => `%${escapeLike(w)}%`);
    params.push(`${escapeLike(text)}%`, ...like, ...like);
    if (keyOf(text)) { parts.push('l.number_key LIKE ?', 'm.number_key LIKE ?'); params.push(`%${escapeLike(keyOf(text))}%`, `%${escapeLike(keyOf(text))}%`); }
    where.push(`(${parts.join(' OR ')})`);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

async function countLines(monthId, f) {
  const w = lineFilter(monthId, f);
  return (await q(`SELECT COUNT(*) AS n ${f.q ? LINES : 'FROM payroll_lines l'} ${w.sql}`, w.params))[0].n;
}

/** Lines, one state after another as `f.states` has them, each by number: read state by state, because each of them lies in that order in its index. */
async function lines(monthId, f, { limit, offset }) {
  const w = lineFilter(monthId, f);
  const counts = f.states.length > 1 && offset ? new Map((await q(`SELECT l.state, COUNT(*) AS n ${f.q ? LINES : 'FROM payroll_lines l'} ${w.sql} GROUP BY l.state`, w.params)).map((r) => [r.state, r.n])) : new Map();
  const parts = [];
  const params = [];
  let skip = offset;
  f.states.forEach((state, i) => {
    const n = counts.get(state) || 0;
    if (counts.size && skip >= n) { skip -= n; return; }
    const own = lineFilter(monthId, { ...f, states: [state] });
    parts.push(`(SELECT ${i} AS part, l.* ${f.q ? LINES : 'FROM payroll_lines l'} ${own.sql} ORDER BY l.number_key, l.id LIMIT ? OFFSET ?)`);
    params.push(...own.params, limit, skip);
    skip = 0;
  });
  if (!parts.length) return [];
  const all = parts.join(' UNION ALL ');
  const whole = !offset && limit > 1000; // every line, for Excel: there is no page to cut out of them, so they are put in order once and not twice
  return q(
    `SELECT x.*, c.code, c.description, m.service_number, m.full_name, f.name AS fund_name, k.goes_to, o.payroll_number AS other_number, oc.name AS other_class, om.id AS other_month
       FROM (${whole ? all : `SELECT * FROM (${all}) u ORDER BY u.part, u.number_key, u.id LIMIT ?`}) x
       JOIN payroll_codes c ON c.id = x.code_id LEFT JOIN members m ON m.id = x.member_id LEFT JOIN funds f ON f.id = x.fund_id LEFT JOIN payroll_code_matches k ON k.id = x.match_id
       LEFT JOIN payroll_lines o ON o.id = x.repeats_id LEFT JOIN payroll_months om ON om.id = o.month_id LEFT JOIN payroll_classes oc ON oc.code = om.class_code
      ORDER BY x.part, x.number_key, x.id${whole ? ' LIMIT ?' : ''}`,
    [...params, limit]
  );
}

const codeFlags = (monthId, conn) => q('SELECT DISTINCT code_id, by_ippis, active FROM payroll_month_codes WHERE month_id = ?', [monthId], conn);
const lineTotals = async (monthId, conn) => (await q("SELECT COUNT(*) AS `lines`, COALESCE(SUM(amount), 0) AS total, CAST(COALESCE(SUM(source = 'ippis'), 0) AS SIGNED) AS ippis_lines, COALESCE(SUM(IF(source = 'ippis', amount, 0)), 0) AS ippis_total FROM payroll_lines WHERE month_id = ?", [monthId], conn))[0];

/** Of a month's lines for the ledger, the navy's own of codes that come from IPPIS: whoever IPPIS has no line for. { line_count, amount } */
const navyForIppis = async (monthId) => (await q(
  `SELECT COUNT(*) AS line_count, COALESCE(SUM(l.amount), 0) AS amount FROM payroll_month_codes k JOIN payroll_lines l ON l.month_id = k.month_id AND l.code_id = k.code_id AND l.source = 'navy' AND l.state = 'matched'
    WHERE k.month_id = ? AND k.source = 'navy' AND k.by_ippis = 1`, [monthId]
))[0];

/**
 * Each code of a month once: the sum of its lines, where it comes from, and where it goes now. Of one that comes from IPPIS, `navy_lines` and
 * `navy_amount` are the navy's own among them. `unmatched` alone, or all.
 */
async function monthCodes(monthId, { unmatched = false } = {}) {
  return q(
    `SELECT c.id, c.code, c.description, k.source, k.by_ippis, k.line_count, k.amount, k.navy_lines, k.navy_amount, IF(l.match_id IS NULL AND NOT l.unknown, 'none', x.goes_to) AS goes_to, k.active, f.name AS fund_name
       FROM (SELECT code_id, IF(MAX(by_ippis) = 1, 'ippis', MIN(source)) AS source, MAX(by_ippis) AS by_ippis, MAX(active) AS active, CAST(SUM(line_count) AS SIGNED) AS line_count, SUM(amount) AS amount,
                    CAST(SUM(IF(by_ippis = 1 AND source = 'navy', line_count, 0)) AS SIGNED) AS navy_lines, SUM(IF(by_ippis = 1 AND source = 'navy', amount, 0)) AS navy_amount
               FROM payroll_month_codes WHERE month_id = ? GROUP BY code_id) k JOIN payroll_codes c ON c.id = k.code_id
       LEFT JOIN (SELECT code_id, MIN(match_id) AS match_id, MAX(state = 'no-code') AS unknown FROM payroll_lines WHERE month_id = ? GROUP BY code_id) l ON l.code_id = k.code_id
       LEFT JOIN payroll_code_matches x ON x.id = l.match_id LEFT JOIN funds f ON f.id = x.fund_id
      ${unmatched ? 'WHERE l.match_id IS NULL AND l.unknown' : ''} ORDER BY c.code`,
    [monthId, monthId]
  );
}

// ---- what is to be posted, and what was ----

/** What each fund would be credited: [{ fund_id, members, line_count, amount, ... }], in the order of the funds. */
async function toPost(monthId, conn = null) {
  return q(
    `SELECT x.*, f.code AS fund_code, f.name AS fund_name, f.trustee_account_id, p.period AS open FROM (
        SELECT fund_id, COUNT(DISTINCT member_id) AS members, COUNT(*) AS line_count, CAST(SUM(amount) AS DECIMAL(19,2)) AS amount, CAST(SUM(IF(source = 'ippis', amount, 0)) AS DECIMAL(19,2)) AS ippis
          FROM payroll_lines WHERE month_id = ? AND state = 'matched' AND posting_id IS NULL GROUP BY fund_id) x
       JOIN funds f ON f.id = x.fund_id LEFT JOIN fund_periods p ON p.open_fund_id = f.id ORDER BY f.id`,
    [monthId], conn
  );
}

/*
 * What a member's contribution lines come to, the arrears apart (contributions.rules.js, Y7): x.own the lines of codes that are not arrears, x.late
 * those that are. A side that comes to nought or less joins the other, so that both together are what is posted and nothing below zero is kept.
 */
const PARTS = Object.freeze({ own: 'IF(x.own <= 0, 0, IF(x.late <= 0, x.own + x.late, x.own))', late: 'IF(x.late <= 0, 0, IF(x.own <= 0, x.own + x.late, x.late))' });

/** The credits of a fund, a row for each member and kind: [{ member_id, goes_to, service_number, full_name, amount, arrears }]. arrears: how much of the amount. */
async function credits(monthId, fundId, { limit = 1000000, offset = 0, postingId = null } = {}, conn = null) {
  return q(
    `SELECT x.member_id, x.goes_to, x.own + x.late AS amount, CAST(${PARTS.late} AS DECIMAL(19,2)) AS arrears, m.service_number, m.full_name FROM (
        SELECT l.member_id, k.goes_to, CAST(SUM(IF(k.arrears, 0, l.amount)) AS DECIMAL(19,2)) AS own, CAST(SUM(IF(k.arrears, l.amount, 0)) AS DECIMAL(19,2)) AS late, MIN(l.number_key) AS first_key FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id
         WHERE l.month_id = ? AND l.state = 'matched' AND l.fund_id = ? AND ${postingId ? 'l.posting_id = ?' : 'l.posting_id IS NULL'}
         GROUP BY l.member_id, k.goes_to ORDER BY first_key, l.member_id LIMIT ? OFFSET ?) x JOIN members m ON m.id = x.member_id ORDER BY x.first_key, x.member_id`,
    [monthId, fundId, ...(postingId ? [postingId] : []), limit, offset], conn
  );
}

/** What a fund's lines of a month bring, as contributions' queries take it, and whose they are: { pending: { sql, params, arrears }, members }. pending.arrears: null where the fund has no code that is arrears. */
async function forContributions(monthId, fundId, conn = null) {
  const params = [monthId, fundId];
  const lines = "FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id WHERE l.month_id = ? AND l.fund_id = ? AND l.state = 'matched' AND l.posting_id IS NULL AND k.goes_to = 'contribution'";
  const any = (await q('SELECT 1 FROM payroll_code_matches WHERE fund_id = ? AND arrears = 1 LIMIT 1', [fundId], conn)).length > 0;
  const part = (side) => ({ sql: `SELECT x.member_id, CAST(${PARTS[side]} AS DECIMAL(19,2)) AS amount FROM (SELECT l.member_id, SUM(IF(k.arrears, 0, l.amount)) AS own, SUM(IF(k.arrears, l.amount, 0)) AS late ${lines} GROUP BY l.member_id) x WHERE ${PARTS[side]} > 0`, params });
  return {
    pending: any ? { ...part('own'), arrears: part('late') } : { sql: `SELECT l.member_id, CAST(l.amount AS DECIMAL(19,2)) AS amount ${lines}`, params, arrears: null },
    members: { sql: "SELECT l.member_id FROM payroll_lines l WHERE l.month_id = ? AND l.fund_id = ? AND l.state = 'matched'", params },
  };
}

/** The arrears among a month's lines, by fund and whether they are posted: [{ fund_id, posted, members, amount }]. */
async function arrearsOf(monthId) {
  const late = (await q('SELECT id FROM payroll_code_matches WHERE arrears = 1')).map((r) => r.id);
  if (!late.length) return [];
  return q(
    `SELECT fund_id, posting_id IS NOT NULL AS posted, COUNT(DISTINCT member_id) AS members, CAST(SUM(amount) AS DECIMAL(19,2)) AS amount FROM payroll_lines
      WHERE month_id = ? AND state = 'matched' AND match_id IN (?) GROUP BY fund_id, posting_id IS NOT NULL ORDER BY fund_id`, [monthId, late]
  );
}

/** The funds a month's contributions belong to: [{ id, code, name }]. */
async function fundsOf(monthId) {
  return q(
    `SELECT f.id, f.code, f.name FROM funds f WHERE f.id IN (SELECT l.fund_id FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id
       WHERE l.month_id = ? AND l.state = 'matched' AND k.goes_to = 'contribution') ORDER BY f.id`,
    [monthId]
  );
}

/** What each loan code gave, for the loans: [{ member_id, code, amount }]. */
async function byCode(monthId, fundId, goesTo, conn) {
  return q(
    `SELECT l.member_id, c.code, CAST(SUM(l.amount) AS DECIMAL(19,2)) AS amount FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id JOIN payroll_codes c ON c.id = l.code_id
      WHERE l.month_id = ? AND l.state = 'matched' AND l.fund_id = ? AND l.posting_id IS NULL AND k.goes_to = ? GROUP BY l.member_id, c.code`,
    [monthId, fundId, goesTo], conn
  );
}

/** The loan repayments of a fund not posted yet, a row a member: [{ member_id, amount, service_number, full_name }]. */
async function loanItems(monthId, fundId, conn = null) {
  return q(
    `SELECT x.member_id, x.amount, m.service_number, m.full_name FROM (SELECT l.member_id, CAST(SUM(l.amount) AS DECIMAL(19,2)) AS amount FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id
        WHERE l.month_id = ? AND l.state = 'matched' AND l.fund_id = ? AND l.posting_id IS NULL AND k.goes_to = 'loan' GROUP BY l.member_id) x JOIN members m ON m.id = x.member_id ORDER BY m.number_key, m.id`,
    [monthId, fundId], conn
  );
}

/** Keeps what a fund's document posted: its lines are its own from now on, and stand once for each member and code. */
async function addPosting({ monthId, supplementId = null, fundId, sourceKey, documentId, members, amount, by }, { period }, conn) {
  const { insertId } = await q('INSERT INTO payroll_postings (month_id, supplement_id, fund_id, source_key, document_id, member_count, amount, created_by) VALUES (?)', [[monthId, supplementId, fundId, sourceKey, documentId, members, amount, by]], conn);
  await q(
    `INSERT INTO payroll_posted (source, period, member_id, code_id, posting_id, amount)
     SELECT source, ?, member_id, code_id, ?, SUM(amount) FROM payroll_lines WHERE month_id = ? AND fund_id = ? AND state = 'matched' AND posting_id IS NULL GROUP BY member_id, code_id, source`,
    [period, insertId, monthId, fundId], conn
  );
  await q("UPDATE payroll_lines SET posting_id = ? WHERE month_id = ? AND fund_id = ? AND state = 'matched' AND posting_id IS NULL", [insertId, monthId, fundId], conn);
  return insertId;
}

async function postings(monthId, conn = null) {
  return q(
    `SELECT p.*, (SELECT COALESCE(CAST(SUM(l.amount) AS DECIMAL(19,2)), 0) FROM payroll_lines l WHERE l.month_id = p.month_id AND l.state = 'matched' AND l.fund_id = p.fund_id AND l.posting_id = p.id AND l.source = 'ippis') AS ippis,
            f.name AS fund_name, f.code AS fund_code, d.entry_id, d.number, d.period, d.document_date, d.narration, r.number AS reversal_number, s.number AS supplement
       FROM payroll_postings p JOIN funds f ON f.id = p.fund_id JOIN documents d ON d.id = p.document_id LEFT JOIN documents r ON r.id = p.reversal_document_id
       LEFT JOIN payroll_supplements s ON s.id = p.supplement_id WHERE p.month_id = ? ORDER BY COALESCE(s.number, 0), p.fund_id`,
    [monthId], conn
  );
}

/**
 * A reversed posting stands no more: the same deductions may be posted again. One that was posted once more under another posting (`place`,
 * migration 20261230_180100) still stands there, and takes its place against a third.
 */
async function markReversed(postingId, reversalId, conn) {
  await q('UPDATE payroll_postings SET reversal_document_id = ? WHERE id = ?', [reversalId, postingId], conn);
  const next = await q(
    `SELECT MIN(o.id) AS id FROM payroll_posted p JOIN payroll_posted o ON o.member_id = p.member_id AND o.period = p.period AND o.code_id = p.code_id AND o.place > 0 AND o.posting_id <> p.posting_id
      WHERE p.posting_id = ? AND p.place = 0 GROUP BY p.member_id, p.period, p.code_id`, [postingId], conn
  );
  await q('DELETE FROM payroll_posted WHERE posting_id = ?', [postingId], conn);
  if (next.length) await q('UPDATE payroll_posted SET place = 0 WHERE id IN (?)', [next.map((r) => r.id)], conn);
}

/** How a fund's accounts are written on paper: Map(fund id -> { trustee_code, trustee_name, contribution_main, loan_main }). */
async function accountsOf(fundIds) {
  if (!fundIds.length) return new Map();
  const rows = await q(
    `SELECT f.id, a.code AS trustee_code, a.name AS trustee_name, c.code AS contribution_main, n.code AS loan_main FROM funds f LEFT JOIN accounts a ON a.id = f.trustee_account_id
       LEFT JOIN main_accounts c ON c.id = f.contribution_main_id LEFT JOIN main_accounts n ON n.id = f.loan_main_id WHERE f.id IN (?)`,
    [fundIds]
  );
  return new Map(rows.map((r) => [r.id, r]));
}

async function monthOfDocument(documentId) {
  return (await q(
    `SELECT m.id, m.source, m.period, c.name AS class_name FROM payroll_postings p JOIN payroll_months m ON m.id = p.month_id JOIN payroll_classes c ON c.code = m.class_code WHERE ? IN (p.document_id, p.reversal_document_id)`,
    [documentId]
  ))[0] || null;
}

// ---- supplements ----

async function supplements(monthId, conn = null) {
  return q(`SELECT s.*, ${personColumns('e', 'sent_user')}, ${personColumns('d', 'decided_user')} FROM payroll_supplements s ${personJoin('e', 's.sent_by')} ${personJoin('d', 's.decided_by')} WHERE s.month_id = ? ORDER BY s.number`, [monthId], conn);
}
async function insertSupplement(monthId, by, conn) {
  const [{ n }] = await q('SELECT COALESCE(MAX(number), 0) + 1 AS n FROM payroll_supplements WHERE month_id = ?', [monthId], conn);
  await q("INSERT INTO payroll_supplements (month_id, number, status, waiting_month_id, sent_by, created_by) VALUES (?, ?, 'waiting', ?, ?, ?)", [monthId, n, monthId, by, by], conn);
  return n;
}
async function decideSupplement(id, { status, by, reason = null }, conn) {
  await q('UPDATE payroll_supplements SET status = ?, waiting_month_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?', [status, by, reason, id], conn);
}

// ---- payroll again ----

async function saveDifferences(monthId, rows, conn) {
  await q('DELETE FROM payroll_differences WHERE month_id = ?', [monthId], conn);
  for (let i = 0; i < rows.length; i += CHUNK) await q('INSERT INTO payroll_differences (month_id, payroll_number, number_key, code_id, was, was_source, is_now, now_source, ours) VALUES ?', [rows.slice(i, i + CHUNK).map((r) => [monthId, ...r])], conn);
}

/**
 * The lines as they were taken in, by number and code, without those of people payroll did not pay:
 * [{ number_key, payroll_number, code_id, source, amount, ours }].
 */
async function taken(m, conn = null) {
  return q(
    `SELECT l.number_key, MIN(l.payroll_number) AS payroll_number, l.code_id, l.source, SUM(l.amount) AS amount, MAX(l.state <> 'not-ours') AS ours, MAX(l.posting_id IS NOT NULL) AS posted FROM payroll_lines l
      WHERE l.month_id = ? AND l.unpaid = 0 GROUP BY l.number_key, l.code_id, l.source`,
    [m.id], conn
  );
}

/** What counts of these people in the other classes' months here, of the same month: [{ number_key, code_id, amount }]. */
async function inOtherClasses(m, keys, conn) {
  if (!keys.length) return [];
  return q(
    `SELECT l.number_key, l.code_id, SUM(l.amount) AS amount FROM payroll_months o JOIN payroll_lines l ON l.month_id = o.id
      WHERE o.live IS NOT NULL AND o.period = ? AND o.class_code <> ? AND l.unpaid = 0 AND l.state <> 'repeated' AND l.number_key IN (?) GROUP BY o.id, l.number_key, l.code_id`,
    [m.period, m.class_code, keys], conn
  );
}

/** Takes the lines out that are not posted, where nothing of the same number and code is: what payroll has now takes their place. Answers what stays: a Set of 'number key|code id'. */
async function removeOpenLines(monthId, conn) {
  const kept = await q('SELECT DISTINCT number_key, code_id FROM payroll_lines WHERE month_id = ? AND posting_id IS NOT NULL', [monthId], conn);
  await q(
    `DELETE l FROM payroll_lines l LEFT JOIN (SELECT DISTINCT number_key, code_id FROM payroll_lines WHERE month_id = ? AND posting_id IS NOT NULL) p ON p.number_key = l.number_key AND p.code_id = l.code_id
      WHERE l.month_id = ? AND l.posting_id IS NULL AND p.code_id IS NULL`, [monthId, monthId], conn
  );
  return new Set(kept.map((r) => `${r.number_key}|${r.code_id}`));
}

// a difference whose own line is posted. A posted line is always a matched one, so the lines are found by number; by their code alone MySQL reads every line of the code each time
const IS_POSTED = `EXISTS (SELECT 1 FROM payroll_lines l FORCE INDEX (idx_payroll_lines_list) WHERE l.month_id = d.month_id AND l.state = 'matched' AND l.number_key = d.number_key AND l.code_id = d.code_id AND l.posting_id IS NOT NULL)`;

/** posted: of ours, those with a line that is posted. While there is none, what came can be taken in without reversing. */
async function differenceCounts(monthId) {
  const [r] = await q(
    `SELECT COALESCE(SUM(d.ours), 0) AS ours, COUNT(*) AS n, COALESCE(SUM(d.ours AND ${IS_POSTED}), 0) AS posted
       FROM payroll_differences d WHERE d.month_id = ?`, [monthId]
  );
  return { ours: Number.parseInt(r.ours, 10), others: r.n - Number.parseInt(r.ours, 10), posted: Number.parseInt(r.posted, 10) };
}

async function differences(monthId, { ours }, { limit, offset }) {
  return q(
    `SELECT d.*, c.code, c.description, COALESCE(m.full_name, o.full_name) AS full_name,
            ${IS_POSTED} AS posted
       FROM (SELECT * FROM payroll_differences WHERE month_id = ? AND ours = ? ORDER BY number_key, id LIMIT ? OFFSET ?) d
       JOIN payroll_codes c ON c.id = d.code_id LEFT JOIN members m ON m.number_key = d.number_key
       LEFT JOIN members o ON m.id IS NULL AND o.id = (SELECT MIN(n.member_id) FROM member_numbers n WHERE n.number_key = d.number_key)
      ORDER BY d.number_key, d.id`,
    [monthId, ours ? 1 : 0, limit, offset]
  );
}

// ---- two records of one member ----

/** What was the newer record's is the older's (members.settle.js). Two rows of one deduction in one posting become one; in two, each stays, one behind the other. */
async function giveLines(fromId, toId, conn) {
  await q('UPDATE payroll_lines SET member_id = ? WHERE member_id = ?', [toId, fromId], conn);
  await q('UPDATE payroll_posted t JOIN payroll_posted f ON f.member_id = ? AND f.period = t.period AND f.code_id = t.code_id AND f.posting_id = t.posting_id SET t.amount = t.amount + f.amount WHERE t.member_id = ?', [fromId, toId], conn);
  await q('DELETE f FROM payroll_posted f JOIN payroll_posted t ON t.member_id = ? AND t.period = f.period AND t.code_id = f.code_id AND t.posting_id = f.posting_id WHERE f.member_id = ?', [toId, fromId], conn);
  await q(
    `UPDATE payroll_posted f LEFT JOIN (SELECT period, code_id, MAX(place) + 1 AS free FROM payroll_posted WHERE member_id = ? GROUP BY period, code_id) t ON t.period = f.period AND t.code_id = f.code_id
        SET f.place = f.place + COALESCE(t.free, 0), f.member_id = ? WHERE f.member_id = ?`, [toId, toId, fromId], conn
  );
}

module.exports = {
  NOW, saveSeen, saveClassCodes, saveInUse, meetCodes, seenForLedger, fromIppis, forLedger, standsElsewhere, takePlace, saveMonthCodes, codeFlags, lineTotals, removeOpenLines, addClasses, saveCodes, codeIds, seen, seenPeriods, classes, className, months, month, lock, live, standingMonths, insertMonth, insertLines, update, remove,
  countLines, lines, monthCodes, navyForIppis, toPost, credits, forContributions, arrearsOf, fundsOf, byCode, loanItems, addPosting, postings, accountsOf, monthOfDocument, markReversed, supplements, insertSupplement, decideSupplement,
  saveDifferences, taken, inOtherClasses, differenceCounts, differences, giveLines,
};
