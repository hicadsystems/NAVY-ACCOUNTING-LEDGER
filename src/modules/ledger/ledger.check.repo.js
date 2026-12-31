'use strict';

/*
 * The questions ledger.check.js asks, and what the nightly check keeps. The questions only read. Each takes the scope: { fundId } or {} for every fund, and with
 * `period` one month only: what is kept for that month, and the entries dated in it.
 */
const db = require('../../db');
const { CODE, NAME, JOIN, IS_RESULT } = require('./ledger.accounts');

const quote = (v) => db.getPool().escape(v);
const ofFund = (alias, { fundId, period }, month = null) => [
  fundId ? `AND ${alias}fund_id = ${quote(fundId)}` : '',
  period && month === 'period' ? `AND ${alias}period = ${quote(period)}` : '',
  period && month && month !== 'period' ? `AND ${alias}${month} BETWEEN ${quote(`${period.slice(0, 4)}-${period.slice(4)}-01`)} AND LAST_DAY(${quote(`${period.slice(0, 4)}-${period.slice(4)}-01`)})` : '',
].join(' ');

/** Months whose kept movements are not what the journal adds up to, whichever side is missing. */
async function movements(scope, conn) {
  const journal = `(SELECT fund_id, account_id, period, SUM(debit) AS debit, SUM(credit) AS credit
                      FROM journal_lines WHERE 1 = 1 ${ofFund('', scope, 'period')} GROUP BY fund_id, account_id, period)`;
  return db.query(
    `SELECT d.*, f.name AS fund, ${CODE} AS code, ${NAME} AS name
       FROM (SELECT j.fund_id, j.account_id, j.period, j.debit AS journal_debit, j.credit AS journal_credit,
                    COALESCE(b.debit, 0.00) AS kept_debit, COALESCE(b.credit, 0.00) AS kept_credit
               FROM ${journal} j
               LEFT JOIN account_balances b ON b.fund_id = j.fund_id AND b.account_id = j.account_id AND b.period = j.period
              WHERE b.fund_id IS NULL OR b.debit <> j.debit OR b.credit <> j.credit
              UNION ALL
             SELECT b.fund_id, b.account_id, b.period, 0.00, 0.00, b.debit, b.credit
               FROM account_balances b
               LEFT JOIN ${journal} j ON j.fund_id = b.fund_id AND j.account_id = b.account_id AND j.period = b.period
              WHERE j.fund_id IS NULL AND (b.debit <> 0 OR b.credit <> 0) ${ofFund('b.', scope, 'period')}) d
       JOIN funds f ON f.id = d.fund_id
       JOIN accounts a ON a.id = d.account_id
       ${JOIN}
      ORDER BY f.name, code, d.period`,
    [],
    conn
  );
}

/** Entries that do not balance, have fewer than two lines, or whose total is not their lines'. */
async function entries(scope, conn) {
  return db.query(
    `SELECT e.id, e.number, e.total, f.name AS fund, COUNT(l.id) AS line_count,
            COALESCE(SUM(l.debit), 0.00) AS debit, COALESCE(SUM(l.credit), 0.00) AS credit
       FROM journal_entries e
       JOIN funds f ON f.id = e.fund_id
       LEFT JOIN journal_lines l ON l.entry_id = e.id
      WHERE 1 = 1 ${ofFund('e.', scope, 'entry_date')}
      GROUP BY e.id
     HAVING line_count < 2 OR debit <> credit OR debit <> e.total
      ORDER BY e.id`,
    [],
    conn
  );
}

/** Lines whose fund, month or date is not their entry's, or whose month is not the month of the date. */
async function strayLines(scope, conn) {
  return db.query(
    `SELECT e.number, l.line_no, f.name AS fund
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.entry_id
       JOIN funds f ON f.id = e.fund_id
      WHERE (l.fund_id <> e.fund_id OR l.period <> e.period OR l.entry_date <> e.entry_date OR e.period <> DATE_FORMAT(e.entry_date, '%Y%m'))
            ${ofFund('e.', scope, 'entry_date')}
      ORDER BY l.id`,
    [],
    conn
  );
}

/** Reversals that are not exactly the opposite of what they reverse, line by line. */
async function reversals(scope, conn) {
  return db.query(
    `SELECT DISTINCT r.number, o.number AS original, f.name AS fund
       FROM journal_entries r
       JOIN journal_entries o ON o.id = r.reverses_id
       JOIN funds f ON f.id = r.fund_id
       LEFT JOIN journal_lines ol ON ol.entry_id = o.id
       LEFT JOIN journal_lines rl ON rl.entry_id = r.id AND rl.line_no = ol.line_no
      WHERE (r.fund_id <> o.fund_id OR r.total <> o.total OR o.reverses_id IS NOT NULL
             OR rl.id IS NULL OR rl.account_id <> ol.account_id OR rl.debit <> ol.credit OR rl.credit <> ol.debit)
            ${ofFund('r.', scope, 'entry_date')}
      ORDER BY r.number`,
    [],
    conn
  );
}

/** Standing entries without their source key, and reversed ones that still hold it. */
async function sourceKeys(scope, conn) {
  return db.query(
    `SELECT e.number, f.name AS fund, r.id IS NOT NULL AS reversed, k.source_key AS held
       FROM journal_entries e
       JOIN funds f ON f.id = e.fund_id
       LEFT JOIN journal_entries r ON r.reverses_id = e.id
       LEFT JOIN ledger_source_keys k ON k.entry_id = e.id
      WHERE ((r.id IS NULL AND (k.source_key IS NULL OR k.source_key <> e.source_key)) OR (r.id IS NOT NULL AND k.source_key IS NOT NULL))
            ${ofFund('e.', scope, 'entry_date')}
      ORDER BY e.id`,
    [],
    conn
  );
}

/** Documents whose status and posting do not agree. */
async function documents(scope, conn) {
  return db.query(
    `SELECT d.number, d.status, f.name AS fund
       FROM documents d
       JOIN funds f ON f.id = d.fund_id
       LEFT JOIN journal_entries e ON e.id = d.entry_id
       LEFT JOIN journal_entries r ON r.reverses_id = d.entry_id
      WHERE ((d.status IN ('posted', 'reversed')) <> (e.id IS NOT NULL)
             OR (e.id IS NOT NULL AND (e.fund_id <> d.fund_id OR e.number <> d.number OR e.total <> d.total_debit))
             OR (d.status = 'reversed') <> (r.id IS NOT NULL))
            ${ofFund('d.', scope, 'document_date')}
      ORDER BY d.id`,
    [],
    conn
  );
}

/** Closed years whose income and expense accounts are not all at nil: held is their balances added up without their sign. */
async function closedYears(scope, conn) {
  return db.query(
    `SELECT f.name AS fund, x.period, SUM(ABS(x.balance)) AS held
       FROM (SELECT p.fund_id, p.period, b.account_id, SUM(b.debit) - SUM(b.credit) AS balance
               FROM fund_periods p
               JOIN account_balances b ON b.fund_id = p.fund_id AND b.period <= p.period
               JOIN accounts a ON a.id = b.account_id
               JOIN main_accounts m ON m.id = a.main_id
              WHERE p.year_end = 1 AND ${IS_RESULT} ${ofFund('p.', scope, 'period')}
              GROUP BY p.fund_id, p.period, b.account_id HAVING balance <> 0) x
       JOIN funds f ON f.id = x.fund_id
      GROUP BY f.name, x.period ORDER BY f.name, x.period`,
    [],
    conn
  );
}

/** Standing entries that closed a year whose month does not name the document that did. */
async function strayClosings(scope, conn) {
  return db.query(
    `SELECT f.name AS fund, e.number, e.period
       FROM journal_entries e
       JOIN funds f ON f.id = e.fund_id
       LEFT JOIN journal_entries r ON r.reverses_id = e.id
       LEFT JOIN documents d ON d.entry_id = e.id
       LEFT JOIN fund_periods p ON p.fund_id = e.fund_id AND p.period = e.period AND p.year_end = 1 AND p.closing_document_id = d.id
      WHERE e.kind = 'closing' AND e.reverses_id IS NULL AND r.id IS NULL AND p.id IS NULL ${ofFund('e.', scope, 'entry_date')}
      ORDER BY e.id`,
    [],
    conn
  );
}

async function counts(scope, conn) {
  const rows = await db.query(
    `SELECT (SELECT COUNT(*) FROM journal_entries e WHERE 1 = 1 ${ofFund('e.', scope)}) AS entries,
            (SELECT COUNT(*) FROM journal_lines l WHERE 1 = 1 ${ofFund('l.', scope)}) AS line_count,
            (SELECT COUNT(*) FROM account_balances b WHERE 1 = 1 ${ofFund('b.', scope)}) AS balances`,
    [],
    conn
  );
  return rows[0];
}

async function fundIds(conn) {
  return (await db.query('SELECT id FROM funds ORDER BY id', [], conn)).map((f) => f.id);
}

/** Keeps what the nightly check found in a fund. */
async function keep(fundId, { entries: made, balances, problems }, conn) {
  await db.query('INSERT INTO ledger_checks (fund_id, entries, balances, differences) VALUES (?, ?, ?, ?)', [fundId, made, balances, problems.length], conn);
}

/** The last nightly check of a fund: { checked_at, differences }, or null when none has run. */
async function last(fundId, conn = null) {
  return (await db.query('SELECT checked_at, differences FROM ledger_checks WHERE fund_id = ? ORDER BY id DESC LIMIT 1', [fundId], conn))[0] || null;
}

/** Active administrators with an e-mail address: who the daily check writes to. */
async function administrators(conn = null) {
  return db.query(
    `SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.full_access = 1 AND u.is_active = 1 AND u.email IS NOT NULL AND u.email <> '' ORDER BY u.id`,
    [],
    conn
  );
}

module.exports = { movements, entries, strayLines, reversals, sourceKeys, documents, closedYears, strayClosings, counts, fundIds, keep, last, administrators };
