'use strict';

/*
 * The journal's and the balances' SQL. The only file that writes journal_entries, journal_lines, account_balances and
 * ledger_source_keys, and it holds no UPDATE and no DELETE of a journal row: npm run check fails on either.
 *
 * Inside a posting every question whose answer must still hold at the commit is a locking read (FOR UPDATE, FOR
 * SHARE): a plain read may answer from before another posting that has just finished.
 */
const db = require('../../db');
const { CODE, NAME, ORDER, JOIN, IS_RESULT } = require('./ledger.accounts');

// rows sent in one INSERT
const CHUNK = 500;

function* chunks(rows) {
  for (let i = 0; i < rows.length; i += CHUNK) yield rows.slice(i, i + CHUNK);
}

// ---- locks and checks ----

/** The fund's month, locked: postings to it wait for one another, and for month-end. */
async function lockPeriod(fundId, period, conn) {
  const rows = await db.query('SELECT id, period, status FROM fund_periods WHERE fund_id = ? AND period = ? FOR UPDATE', [fundId, period], conn);
  return rows[0] || null;
}

/** The same row held so that it cannot be closed meanwhile, without stopping others who only need it open. */
async function holdPeriod(fundId, period, conn) {
  const rows = await db.query('SELECT id, period, status FROM fund_periods WHERE fund_id = ? AND period = ? FOR SHARE', [fundId, period], conn);
  return rows[0] || null;
}

async function openPeriod(fundId, conn = null) {
  const rows = await db.query("SELECT period FROM fund_periods WHERE fund_id = ? AND status = 'open'", [fundId], conn);
  return rows[0] ? rows[0].period : null;
}

/**
 * The accounts of a posting, held as they are until it commits, always taken in the order of their ids. The members
 * who own them are only read, for their names: a posting and a refresh of the members never wait for each other.
 */
async function accountsForPosting(ids, conn) {
  const rows = [];
  for (const part of chunks([...ids].sort((a, b) => a - b))) {
    rows.push(...await db.query(
      `SELECT a.id, a.fund_id, a.member_id, a.is_active, ${CODE} AS code, ${NAME} AS name, m.is_active AS main_active
         FROM accounts a
         ${JOIN}
        WHERE a.id IN (?)
        ORDER BY a.id
          FOR SHARE OF a, m`,
      [part],
      conn
    ));
  }
  return rows;
}

/** The first account each entry debits: Map(entry id -> { code, name }). */
async function debitedBy(entryIds, conn = null) {
  if (!entryIds.length) return new Map();
  const rows = await db.query(
    `SELECT l.entry_id, a.code, a.name FROM journal_lines l JOIN accounts a ON a.id = l.account_id
      WHERE l.entry_id IN (?) AND l.line_no = (SELECT MIN(f.line_no) FROM journal_lines f WHERE f.entry_id = l.entry_id AND f.debit > 0)`,
    [entryIds], conn
  );
  return new Map(rows.map((r) => [r.entry_id, { code: r.code, name: r.name }]));
}

/** Which funds name these accounts as their bank or trustee account: [{ account_id, fund_id, fund_name }]. */
async function bankOwners(ids, conn) {
  return db.query(
    `(SELECT f.bank_account_id AS account_id, f.id AS fund_id, f.name AS fund_name FROM funds f WHERE f.bank_account_id IN (?) FOR SHARE)
      UNION ALL
     (SELECT f.trustee_account_id, f.id, f.name FROM funds f WHERE f.trustee_account_id IN (?) FOR SHARE)`,
    [ids, ids],
    conn
  );
}

// ---- the source key ----

/** Takes the key: true when it was free, false when a standing entry holds it. */
async function takeSourceKey(key, conn) {
  try {
    await db.query('INSERT INTO ledger_source_keys (source_key) VALUES (?)', [key], conn);
    return true;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return false;
    throw err;
  }
}

async function sourceKeyHolder(key, conn = null, locked = false) {
  const rows = await db.query(
    `SELECT k.entry_id, e.number, e.fund_id
       FROM ledger_source_keys k
       JOIN journal_entries e ON e.id = k.entry_id
      WHERE k.source_key = ? ${locked ? 'FOR SHARE' : ''}`,
    [key],
    conn
  );
  return rows[0] || null;
}

async function giveSourceKey(key, entryId, conn) {
  await db.query('UPDATE ledger_source_keys SET entry_id = ? WHERE source_key = ?', [entryId, key], conn);
}

/** Frees what a reversed entry was posted for, so it can be posted again. */
async function freeSourceKey(entryId, conn) {
  const res = await db.query('DELETE FROM ledger_source_keys WHERE entry_id = ?', [entryId], conn);
  return res.affectedRows;
}

// ---- the writes ----

async function insertEntry(e, conn) {
  const res = await db.query(
    `INSERT INTO journal_entries
       (fund_id, period, entry_date, kind, number, reference, narration, total, source_key, reverses_id, reason, entered_by, approved_by, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [e.fundId, e.period, e.date, e.kind, e.number, e.reference, e.narration, e.total, e.sourceKey, e.reversesId, e.reason, e.enteredBy, e.approvedBy, e.approvedBy],
    conn
  );
  return res.insertId;
}

/** lines: [{ accountId, debit, credit, memo }], amounts as decimal text. */
async function insertLines(entryId, e, lines, conn) {
  const rows = lines.map((l, i) => [entryId, i + 1, e.fundId, e.period, e.date, l.accountId, l.debit, l.credit, l.memo]);
  for (const part of chunks(rows)) {
    await db.query(
      'INSERT INTO journal_lines (entry_id, line_no, fund_id, period, entry_date, account_id, debit, credit, memo) VALUES ?',
      [part],
      conn
    );
  }
}

/** Adds to the month's movements. movements: [{ accountId, debit, credit }], one per account, in account order. */
async function addMovements(fundId, period, movements, conn) {
  const rows = movements.map((m) => [fundId, m.accountId, period, m.debit, m.credit]);
  for (const part of chunks(rows)) {
    await db.query(
      `INSERT INTO account_balances (fund_id, account_id, period, debit, credit) VALUES ? AS moved
       ON DUPLICATE KEY UPDATE debit = account_balances.debit + moved.debit, credit = account_balances.credit + moved.credit`,
      [part],
      conn
    );
  }
}

/** The next number of a fund's documents with this prefix in this year. The counter row stays locked to the commit. */
async function nextNumber(fundId, prefix, year, conn) {
  await db.query(
    `INSERT INTO document_numbers (fund_id, prefix, year, last_number) VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE last_number = last_number + 1`,
    [fundId, prefix, year],
    conn
  );
  const rows = await db.query('SELECT last_number FROM document_numbers WHERE fund_id = ? AND prefix = ? AND year = ? FOR UPDATE', [fundId, prefix, year], conn);
  return rows[0].last_number;
}

// ---- reading the journal ----

const ENTRY = `e.id, e.fund_id, e.period, e.entry_date, e.kind, e.number, e.reference, e.narration, e.total, e.source_key,
       e.reverses_id, e.reason, e.entered_by, e.approved_by, e.created_at`;

async function findEntry(id, conn = null, locked = false) {
  const rows = await db.query(`SELECT ${ENTRY} FROM journal_entries e WHERE e.id = ? ${locked ? 'FOR SHARE' : ''}`, [id], conn);
  return rows[0] || null;
}

async function entryLines(entryId, conn = null) {
  return db.query('SELECT line_no, account_id, debit, credit, memo FROM journal_lines WHERE entry_id = ? ORDER BY line_no', [entryId], conn);
}

/** The fund's latest postings, newest first. */
async function latestEntries(fundId, limit, conn = null) {
  return db.query(
    `SELECT ${ENTRY} FROM journal_entries e WHERE e.fund_id = ? ORDER BY e.entry_date DESC, e.id DESC LIMIT ?`,
    [fundId, limit],
    conn
  );
}

async function hasEntries(fundId, conn = null) {
  const rows = await db.query('SELECT 1 FROM journal_entries WHERE fund_id = ? LIMIT 1', [fundId], conn);
  return rows.length > 0;
}

async function userName(id, conn = null) {
  const rows = await db.query('SELECT username FROM users WHERE id = ?', [id], conn);
  return rows[0] ? rows[0].username : null;
}

// ---- balances ----

/** Movements of one account over a range of months, as decimal text. from may be null (from the beginning). */
async function movement(fundId, accountId, from, to, conn = null) {
  const rows = await db.query(
    `SELECT COALESCE(SUM(debit), 0.00) AS debit, COALESCE(SUM(credit), 0.00) AS credit
       FROM account_balances
      WHERE fund_id = ? AND account_id = ? AND period <= ? ${from ? 'AND period >= ?' : ''}`,
    from ? [fundId, accountId, to, from] : [fundId, accountId, to],
    conn
  );
  return rows[0];
}

const HISTORY = `journal_lines l
      WHERE l.fund_id = ? AND l.account_id = ? AND l.entry_date BETWEEN ? AND ?`;

async function countHistory(fundId, accountId, first, last, conn = null) {
  const rows = await db.query(`SELECT COUNT(*) AS n FROM ${HISTORY}`, [fundId, accountId, first, last], conn);
  return rows[0].n;
}

/** What the lines before a page add up to: the balance the page starts from. */
async function sumBefore(fundId, accountId, first, last, offset, conn = null) {
  const rows = await db.query(
    `SELECT COALESCE(SUM(debit), 0.00) AS debit, COALESCE(SUM(credit), 0.00) AS credit
       FROM (SELECT l.debit, l.credit FROM ${HISTORY} ORDER BY l.entry_date, l.id LIMIT ?) earlier`,
    [fundId, accountId, first, last, offset],
    conn
  );
  return rows[0];
}

/** One page of an account's lines, oldest first, each with its entry. The page is found in the index, then joined. */
async function historyPage(fundId, accountId, first, last, limit, offset, conn = null) {
  return db.query(
    `SELECT p.id, p.debit, p.credit, l.memo, e.id AS entry_id, e.entry_date, e.kind, e.number, e.narration, e.reference
       FROM (SELECT l.id, l.debit, l.credit FROM ${HISTORY} ORDER BY l.entry_date, l.id LIMIT ? OFFSET ?) p
       JOIN journal_lines l ON l.id = p.id
       JOIN journal_entries e ON e.id = l.entry_id
      ORDER BY e.entry_date, p.id`,
    [fundId, accountId, first, last, limit, offset],
    conn
  );
}

/*
 * The entries that closed a year, and the reversals of such an entry, are of kind 'closing' and nothing else is: that one word is
 * how a report leaves them out. Their lines taken away again, in the shape of account_balances: `ofLines` says which.
 */
const closingsAway = (ofLines) => `SELECT l.fund_id, l.account_id, l.period, -l.debit AS debit, -l.credit AS credit
                      FROM journal_entries c JOIN journal_lines l ON l.entry_id = c.id WHERE c.kind = 'closing' AND ${ofLines}`;

// each account's balance at the end of a month, those at nil left out: debits less credits. beforeClosing: as it was before the year of
// that month was closed; what closed the years before it stays in
const net = (fundId, upTo, beforeClosing) => {
  const kept = 'SELECT b.account_id, b.debit, b.credit FROM account_balances b WHERE b.fund_id = ? AND b.period <= ?';
  return {
    sql: `(SELECT b.account_id, SUM(b.debit) - SUM(b.credit) AS balance
                FROM (${kept}${beforeClosing ? ` UNION ALL SELECT x.account_id, x.debit, x.credit FROM (${closingsAway('c.fund_id = ? AND c.period = ?')}) x` : ''}) b
               GROUP BY b.account_id
              HAVING balance <> 0) n`,
    params: beforeClosing ? [fundId, upTo, fundId, upTo] : [fundId, upTo],
  };
};
const SIDES = `SUM(IF(n.balance > 0, n.balance, 0.00)) AS debit, SUM(IF(n.balance < 0, -n.balance, 0.00)) AS credit`;

/** { debit, credit, accounts, mains }: the trial balance's totals, of the fund or of one main account. */
async function trialTotals(fundId, upTo, { mainId = null, beforeClosing = false } = {}, conn = null) {
  const n = net(fundId, upTo, beforeClosing);
  const rows = await db.query(
    `SELECT COALESCE(SUM(IF(n.balance > 0, n.balance, 0.00)), 0.00) AS debit, COALESCE(SUM(IF(n.balance < 0, -n.balance, 0.00)), 0.00) AS credit,
            COUNT(*) AS accounts, COUNT(DISTINCT a.main_id) AS mains
       FROM ${n.sql} JOIN accounts a ON a.id = n.account_id ${mainId ? 'WHERE a.main_id = ?' : ''}`,
    mainId ? [...n.params, mainId] : n.params,
    conn
  );
  return rows[0];
}

/** Accounts with a balance, in chart order; of one main account when mainId is given. */
async function trialAccounts(fundId, upTo, { mainId = null, beforeClosing = false, limit, offset = 0 }, conn = null) {
  const n = net(fundId, upTo, beforeClosing);
  return db.query(
    `SELECT a.id, ${CODE} AS code, ${NAME} AS name,
            IF(n.balance > 0, n.balance, 0.00) AS debit, IF(n.balance < 0, -n.balance, 0.00) AS credit
       FROM ${n.sql}
       JOIN accounts a ON a.id = n.account_id
       ${JOIN}
      ${mainId ? 'WHERE a.main_id = ?' : ''}
      ORDER BY ${ORDER} LIMIT ? OFFSET ?`,
    mainId ? [...n.params, mainId, limit, offset] : [...n.params, limit, offset],
    conn
  );
}

/** By main account: the debit balances and the credit balances under each added up apart, never netted. */
async function trialMains(fundId, upTo, { beforeClosing = false, limit, offset = 0 }, conn = null) {
  const n = net(fundId, upTo, beforeClosing);
  return db.query(
    `SELECT m.id, m.code, m.name, ${SIDES}
       FROM ${n.sql}
       JOIN accounts a ON a.id = n.account_id
       ${JOIN}
      GROUP BY m.id, m.code, m.name
      ORDER BY m.code LIMIT ? OFFSET ?`,
    [...n.params, limit, offset],
    conn
  );
}

/** Balances of the given accounts (all of them when ids is null) at the end of a month: [{ account_id, balance }]. */
async function balancesOf(fundId, upTo, ids, conn = null) {
  if (ids && !ids.length) return [];
  return db.query(
    `SELECT account_id, SUM(debit) - SUM(credit) AS balance FROM account_balances
      WHERE fund_id = ? AND period <= ? ${ids ? 'AND account_id IN (?)' : ''} GROUP BY account_id`,
    ids ? [fundId, upTo, ids] : [fundId, upTo],
    conn
  );
}

/** Net balance under each main account, at the end of a month: [{ main_id, balance }]. */
async function balancesByMain(fundId, upTo, conn = null) {
  return db.query(
    `SELECT a.main_id, SUM(b.debit) - SUM(b.credit) AS balance
       FROM account_balances b JOIN accounts a ON a.id = b.account_id
      WHERE b.fund_id = ? AND b.period <= ? GROUP BY a.main_id`,
    [fundId, upTo],
    conn
  );
}

/** One account's, or one main account's, balance in every fund: [{ fund_id, balance }]. */
async function balancesByFund({ accountId = null, mainId = null }, conn = null) {
  return db.query(
    accountId
      ? 'SELECT fund_id, SUM(debit) - SUM(credit) AS balance FROM account_balances WHERE account_id = ? GROUP BY fund_id'
      : `SELECT b.fund_id, SUM(b.debit) - SUM(b.credit) AS balance
           FROM account_balances b JOIN accounts a ON a.id = b.account_id WHERE a.main_id = ? GROUP BY b.fund_id`,
    [accountId || mainId],
    conn
  );
}

/** Movement by account of one class (the main account's first digit) over a range of months, those at nil and what closed a year left out. */
async function classMovement(fundId, first, from, to, conn = null) {
  return db.query(
    `SELECT a.id, ${CODE} AS code, ${NAME} AS name, SUM(b.debit) - SUM(b.credit) AS balance
       FROM (SELECT fund_id, account_id, period, debit, credit FROM account_balances WHERE fund_id = ? AND period BETWEEN ? AND ?
             UNION ALL ${closingsAway('c.fund_id = ? AND c.period BETWEEN ? AND ?')}) b
       JOIN accounts a ON a.id = b.account_id
       ${JOIN}
      WHERE m.code LIKE ?
      GROUP BY a.id
     HAVING balance <> 0
      ORDER BY ${ORDER}`,
    [fundId, from, to, fundId, from, to, `${first}%`],
    conn
  );
}

// ---- closing a year ----

/**
 * The income and expense accounts of a fund that are not at nil at the end of a month, in chart order: debits less credits of all
 * their months, and `earlier` the part of it from before the month `from`. active is 0 for one nothing can be posted to.
 */
async function resultsAt(fundId, from, upTo, conn = null) {
  return db.query(
    `SELECT a.id, m.code AS main_code, ${CODE} AS code, ${NAME} AS name, a.is_active AND m.is_active AS active,
            SUM(b.debit) - SUM(b.credit) AS balance, SUM(IF(b.period < ?, b.debit - b.credit, 0.00)) AS earlier
       FROM account_balances b JOIN accounts a ON a.id = b.account_id ${JOIN}
      WHERE b.fund_id = ? AND b.period <= ? AND ${IS_RESULT}
      GROUP BY a.id HAVING balance <> 0 ORDER BY ${ORDER}`,
    [from, fundId, upTo],
    conn
  );
}

/**
 * The years these funds have closed: [{ fund_id, period, entry_id, number, moved }]. moved is what went to the Surplus Account, a
 * deficit below zero; entry_id and number are null for a year that had nothing to close.
 */
async function yearsClosed(fundIds, conn = null) {
  if (!fundIds.length) return [];
  return db.query(
    `SELECT p.fund_id, p.period, e.id AS entry_id, e.number, COALESCE(SUM(IF(${IS_RESULT}, l.debit - l.credit, 0.00)), 0.00) AS moved
       FROM fund_periods p
       LEFT JOIN journal_entries e ON e.fund_id = p.fund_id AND e.kind = 'closing' AND e.period = p.period AND e.reverses_id IS NULL
                                  AND NOT EXISTS (SELECT 1 FROM journal_entries r WHERE r.reverses_id = e.id)
       LEFT JOIN journal_lines l ON l.entry_id = e.id
       LEFT JOIN accounts a ON a.id = l.account_id
       LEFT JOIN main_accounts m ON m.id = a.main_id
      WHERE p.year_end = 1 AND p.fund_id IN (?)
      GROUP BY p.id, e.id ORDER BY p.period DESC, p.fund_id`,
    [fundIds],
    conn
  );
}

// ---- movements over several ranges of months at once, for the statements ----

/*
 * What a statement reads: debits less credits of each range of months, for one fund or several, all in one question.
 * ranges: [{ from, to, except }], both months given; except, when there, are funds whose postings that range leaves out. For range i the row has net<i>, exact decimal text, and posted<i>, 1 when
 * anything at all was posted in it. withoutClosings: as if no year had been closed.
 */
const latest = (ranges) => ranges.reduce((last, r) => (r.to > last ? r.to : last), ranges[0].to);
const moved = (fundIds, ranges, withoutClosings = false) => {
  const within = (r) => `b.period BETWEEN ? AND ?${r.except.length ? ' AND b.fund_id NOT IN (?)' : ''}`;
  const asked = (r) => [r.from, r.to, ...(r.except.length ? [r.except] : [])];
  // what closed a year is taken away again line for line, so an account that had nothing else adds up to nothing on either side
  const kept = withoutClosings
    ? `(SELECT fund_id, account_id, period, debit, credit FROM account_balances WHERE fund_id IN (?) AND period <= ? UNION ALL ${closingsAway('c.fund_id IN (?) AND c.period <= ?')}) b`
    : 'account_balances b WHERE b.fund_id IN (?) AND b.period <= ?';
  const of = [fundIds, latest(ranges)];
  return {
    sql: `(SELECT b.fund_id, b.account_id, ${ranges.map((r, i) => `SUM(IF(${within(r)}, b.debit - b.credit, 0.00)) AS net${i}, SUM(IF(${within(r)}, b.debit + b.credit, 0.00)) > 0 AS posted${i}`).join(', ')}
           FROM ${kept} GROUP BY b.fund_id, b.account_id) n`,
    params: [...ranges.flatMap((r) => [...asked(r), ...asked(r)]), ...of, ...(withoutClosings ? of : [])],
  };
};
const summed = (ranges) => ranges.map((_, i) => `SUM(n.net${i}) AS net${i}, MAX(n.posted${i}) AS posted${i}`).join(', ');
const anyNet = (ranges) => `(${ranges.map((_, i) => `n.net${i} <> 0`).join(' OR ')})`;
const anyPosted = (ranges) => `(${ranges.map((_, i) => `n.posted${i}`).join(' OR ')})`;

/** By main account. */
async function movedByMain(fundIds, ranges, withoutClosings, conn = null) {
  const n = moved(fundIds, ranges, withoutClosings);
  return db.query(`SELECT a.main_id, ${summed(ranges)} FROM ${n.sql} JOIN accounts a ON a.id = n.account_id GROUP BY a.main_id`, n.params, conn);
}

/**
 * The accounts under some main accounts, in chart order: each ordinary account of each fund, and the members' accounts of
 * a main account as one row (account_id null). `live` is how many accounts of the row are not at nil in every range.
 */
async function movedByAccount(fundIds, mainIds, ranges, withoutClosings, conn = null) {
  const n = moved(fundIds, ranges, withoutClosings);
  return db.query(
    `SELECT m.id AS main_id, m.code AS main_code, m.name AS main_name, IF(a.member_id IS NULL, a.id, NULL) AS account_id,
            IF(a.member_id IS NULL, n.fund_id, NULL) AS fund_id, MAX(a.code) AS code, MAX(a.name) AS name,
            COUNT(*) AS accounts, SUM(IF(${anyNet(ranges)}, 1, 0)) AS live, ${summed(ranges)}
       FROM ${n.sql} JOIN accounts a ON a.id = n.account_id JOIN main_accounts m ON m.id = a.main_id
      WHERE a.main_id IN (?) AND ${anyPosted(ranges)}
      GROUP BY 1, 2, 3, 4, 5
      ORDER BY m.code, account_id, fund_id`,
    [...n.params, mainIds],
    conn
  );
}

/** The members' accounts under one main account added up: { accounts, live, net0, ... }. */
async function movedMembersTotal(fundIds, mainId, ranges, withoutClosings, conn = null) {
  const n = moved(fundIds, ranges, withoutClosings);
  return (await db.query(
    `SELECT COUNT(*) AS accounts, COALESCE(SUM(IF(${anyNet(ranges)}, 1, 0)), 0) AS live, ${ranges.map((_, i) => `COALESCE(SUM(n.net${i}), 0.00) AS net${i}`).join(', ')}
       FROM ${n.sql} JOIN accounts a ON a.id = n.account_id
      WHERE a.main_id = ? AND a.member_id IS NOT NULL AND ${anyPosted(ranges)}`,
    [...n.params, mainId],
    conn
  ))[0];
}

/** A page of them, those at nil in every range left out. */
async function movedMembers(fundIds, mainId, ranges, withoutClosings, limit, offset, conn = null) {
  const n = moved(fundIds, ranges, withoutClosings);
  return db.query(
    `SELECT a.id AS account_id, n.fund_id, ${CODE} AS code, ${NAME} AS name, ${ranges.map((_, i) => `n.net${i}, n.posted${i}`).join(', ')}
       FROM ${n.sql} JOIN accounts a ON a.id = n.account_id ${JOIN}
      WHERE a.main_id = ? AND a.member_id IS NOT NULL AND ${anyNet(ranges)}
      ORDER BY ${ORDER} LIMIT ? OFFSET ?`,
    [...n.params, mainId, limit, offset],
    conn
  );
}

/** Whether an account has ever been posted to. */
async function isPosted(accountId, conn = null) {
  const rows = await db.query('SELECT 1 FROM account_balances WHERE account_id = ? LIMIT 1', [accountId], conn);
  return rows.length > 0;
}

// ---- a member's account ----

async function fundMains(fundId, conn = null) {
  const rows = await db.query('SELECT id, name, contribution_main_id, loan_main_id FROM funds WHERE id = ?', [fundId], conn);
  return rows[0] || null;
}

async function findMemberAccount(fundId, mainId, memberId, conn = null, locked = false) {
  const rows = await db.query(
    `SELECT id FROM accounts WHERE fund_id = ? AND main_id = ? AND member_id = ? ${locked ? 'FOR SHARE' : ''}`,
    [fundId, mainId, memberId],
    conn
  );
  return rows[0] ? rows[0].id : null;
}

/** The new account's id, or null when another request has just opened it. */
async function insertMemberAccount(fundId, mainId, memberId, createdBy, conn) {
  try {
    const res = await db.query(
      'INSERT INTO accounts (main_id, fund_id, member_id, created_by) VALUES (?, ?, ?, ?)',
      [mainId, fundId, memberId, createdBy],
      conn
    );
    return res.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return null;
    throw err;
  }
}

/** The accounts of these members under one main account: [{ id, member_id }]. */
async function memberAccounts(fundId, mainId, memberIds, conn = null, locked = false) {
  if (!memberIds.length) return [];
  return db.query(`SELECT id, member_id FROM accounts WHERE fund_id = ? AND main_id = ? AND member_id IN (?) ORDER BY id ${locked ? 'FOR SHARE' : ''}`, [fundId, mainId, memberIds], conn);
}

/** Opens one for each of these members; one that another request has just opened stays as it is. How many are new. */
async function insertMemberAccounts(fundId, mainId, memberIds, createdBy, conn) {
  const res = await db.query(
    'INSERT INTO accounts (main_id, fund_id, member_id, created_by) VALUES ? ON DUPLICATE KEY UPDATE id = id',
    [memberIds.map((id) => [mainId, fundId, id, createdBy])],
    conn
  );
  return res.affectedRows;
}

// ---- two records of one member joined ----

/** Every account of a member, held until the end of the transaction, with the other member's of the same kind. */
async function lockMemberAccounts(memberId, otherId, conn) {
  await db.query('SELECT id FROM accounts WHERE member_id IN (?) ORDER BY id FOR UPDATE', [[memberId, otherId]], conn);
  return db.query(
    `SELECT a.id, a.fund_id, a.main_id, o.id AS other_id
       FROM accounts a LEFT JOIN accounts o ON o.fund_id = a.fund_id AND o.main_id = a.main_id AND o.member_id = ?
      WHERE a.member_id = ? ORDER BY a.id FOR UPDATE`,
    [otherId, memberId],
    conn
  );
}

async function giveAccount(accountId, memberId, conn) {
  await db.query('UPDATE accounts SET member_id = ? WHERE id = ?', [memberId, accountId], conn);
}

async function closeAccount(accountId, conn) {
  await db.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [accountId], conn);
}

/** An account's movements, read as they are now and held. */
async function lockedMovements(fundId, accountId, conn) {
  return db.query('SELECT debit, credit FROM account_balances WHERE fund_id = ? AND account_id = ? FOR UPDATE', [fundId, accountId], conn);
}

/** Which of these source keys a standing entry holds. */
async function standingKeys(keys, conn = null) {
  if (!keys.length) return [];
  return (await db.query('SELECT source_key FROM ledger_source_keys WHERE source_key IN (?) AND entry_id IS NOT NULL', [keys], conn)).map((r) => r.source_key);
}

/** The accounts of members: [{ id, fund_id, main_id, member_id, code, name, active, kind, fund_name }]. */
async function accountsOfMembers(memberIds, conn = null) {
  return db.query(
    `SELECT a.id, a.fund_id, a.member_id, a.is_active, ${CODE} AS code, m.name AS main_name, f.name AS fund_name, f.code AS fund_code,
            CASE WHEN f.contribution_main_id = a.main_id THEN 'contribution' WHEN f.loan_main_id = a.main_id THEN 'loan' ELSE 'other' END AS type
       FROM accounts a ${JOIN} JOIN funds f ON f.id = a.fund_id WHERE a.member_id IN (?) ORDER BY f.name, m.code, a.is_active DESC, a.id`,
    [memberIds],
    conn
  );
}

module.exports = {
  lockMemberAccounts, giveAccount, closeAccount, lockedMovements, standingKeys, accountsOfMembers,
  lockPeriod, holdPeriod, openPeriod, accountsForPosting, bankOwners,
  takeSourceKey, sourceKeyHolder, giveSourceKey, freeSourceKey,
  insertEntry, insertLines, addMovements, nextNumber,
  findEntry, entryLines, debitedBy, latestEntries, hasEntries, userName,
  movement, countHistory, sumBefore, historyPage, trialTotals, trialAccounts, trialMains,
  balancesOf, balancesByMain, balancesByFund, classMovement, resultsAt, yearsClosed, movedByMain, movedByAccount, movedMembersTotal, movedMembers, isPosted,
  fundMains, findMemberAccount, insertMemberAccount, memberAccounts, insertMemberAccounts,
};
