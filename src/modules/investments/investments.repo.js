'use strict';

/* The register's SQL. A list takes the ids of the funds it is of; one investment is always looked for in its fund. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

const JOINS = `JOIN funds f ON f.id = i.fund_id LEFT JOIN ref_bank b ON b.id = i.bank_id
       LEFT JOIN investment_stocks s ON s.id = i.stock_id LEFT JOIN ref_bank g ON g.id = i.registrar_id
       LEFT JOIN investment_events w ON w.busy_investment_id = i.id`;
const COLUMNS = `i.*, f.name AS fund_name, f.code AS fund_code, b.name AS bank_name, s.name AS stock_name, s.code AS stock_code, g.name AS registrar_name,
       w.kind AS waiting_kind, w.status AS waiting_status`;
const NOW = { toSqlString: () => 'NOW()' };

// ---- the list ----

const SOON = "i.kind = 'money' AND i.status = 'running' AND i.due_on <= ?";
const TABS = {
  running: () => ["i.status = 'running'", []],
  due: (f) => [SOON, [f.dueBy]],
  waiting: () => ['w.id IS NOT NULL', []],
  closed: () => ["i.status IN ('taken-back', 'rolled-over', 'rejected', 'reversed')", []],
  all: () => ['1 = 1', []],
};

function filter(f) {
  const [tab, tabParams] = TABS[f.tab](f);
  const where = ['i.fund_id IN (?)', tab];
  const params = [f.fundIds, ...tabParams];
  if (f.kind) { where.push('i.kind = ?'); params.push(f.kind); }
  if (f.stockId) { where.push('i.stock_id = ?'); params.push(f.stockId); }
  if (f.from) { where.push('i.placed_on >= ?'); params.push(f.from); }
  if (f.to) { where.push('i.placed_on <= ?'); params.push(f.to); }
  if (f.q) {
    const any = `%${escapeLike(f.q)}%`;
    where.push('(i.voucher LIKE ? OR b.name LIKE ? OR s.name LIKE ? OR s.code LIKE ? OR i.remark LIKE ?)');
    params.push(any, any, any, any, any);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

/** How many, and their sums: { n, amount, principal }. */
async function totals(f, conn = null) {
  const { sql, params } = filter(f);
  return (await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(i.amount), 0.00) AS amount, COALESCE(SUM(i.principal), 0.00) AS principal, COALESCE(SUM(i.status = 'running'), 0) AS running FROM investments i ${JOINS} ${sql}`, params, conn))[0];
}

async function list(f, limit, offset, conn = null) {
  const { sql, params } = filter(f);
  const order = f.tab === 'closed' ? 'i.closed_on DESC, i.id DESC' : f.tab === 'all' ? 'i.placed_on DESC, i.id DESC' : 'i.due_on IS NULL, i.due_on, i.id';
  return db.query(`SELECT ${COLUMNS} FROM investments i ${JOINS} ${sql} ORDER BY ${f.byFund ? 'f.name, i.fund_id, ' : ''}${order} LIMIT ? OFFSET ?`, [...params, limit, offset], conn);
}

/** What came of these investments: Map of id to { interest, returned, bank }. */
async function cameOf(ids, conn = null) {
  if (!ids.length) return new Map();
  const rows = await db.query(
    `SELECT e.investment_id, SUM(e.interest) AS interest, SUM(IF(e.kind IN ('taken-back', 'rolled-over'), e.principal, 0.00)) AS returned,
            GROUP_CONCAT(DISTINCT IF(e.document_id IS NULL OR (e.kind = 'rolled-over' AND e.rolled = e.principal AND e.interest_added = 1), NULL, a.name) ORDER BY a.name SEPARATOR ', ') AS bank
       FROM investment_events e JOIN accounts a ON a.id = e.bank_account_id
      WHERE e.investment_id IN (?) AND e.status = 'posted' AND e.kind <> 'placing' GROUP BY e.investment_id`,
    [ids],
    conn
  );
  return new Map(rows.map((r) => [r.investment_id, r]));
}

/** The tiles, of these funds: what is on deposit, in shares and due. */
async function standingTotals(fundIds, dueBy, conn = null) {
  return (await db.query(
    `SELECT COALESCE(SUM(i.kind = 'money'), 0) AS deposits, COALESCE(SUM(IF(i.kind = 'money', i.principal, 0.00)), 0.00) AS deposited,
            COALESCE(SUM(i.kind = 'shares'), 0) AS holdings, COALESCE(SUM(IF(i.kind = 'shares', i.principal, 0.00)), 0.00) AS held,
            COALESCE(SUM(${SOON}), 0) AS due, COALESCE(SUM(IF(${SOON}, i.principal, 0.00)), 0.00) AS due_amount
       FROM investments i WHERE i.fund_id IN (?) AND i.status = 'running'`,
    [dueBy, dueBy, fundIds],
    conn
  ))[0];
}

/** Interest and dividends posted in these months. */
async function income(fundIds, from, to, conn = null) {
  return (await db.query(
    `SELECT COALESCE(SUM(e.interest), 0.00) AS total FROM documents d JOIN investment_events e ON e.document_id = d.id
      WHERE d.fund_id IN (?) AND d.kind = 'investment' AND d.status = 'posted' AND d.period BETWEEN ? AND ?`,
    [fundIds, from, to],
    conn
  ))[0].total;
}

async function waitingCount(fundIds, conn = null) {
  return (await db.query('SELECT COUNT(*) AS n FROM investment_events e JOIN investments i ON i.id = e.busy_investment_id WHERE i.fund_id IN (?)', [fundIds], conn))[0].n;
}

/** What waits for a second person, the oldest first: an event, or its reversal. */
async function waiting(fundIds, limit, conn = null) {
  return db.query(
    `SELECT e.id AS event_id, e.kind AS event_kind, e.status AS event_status, e.principal AS event_principal, e.interest, e.entered_by, e.entered_at, e.reversal_by, e.reversal_at,
            ${COLUMNS}, ${personColumns('eu', 'entered_user')}, ${personColumns('ru', 'asked_user')}
       FROM investment_events e JOIN investments i ON i.id = e.busy_investment_id ${JOINS}
       ${personJoin('eu', 'e.entered_by')} ${personJoin('ru', 'e.reversal_by')}
      WHERE i.fund_id IN (?) ORDER BY COALESCE(e.reversal_at, e.entered_at), e.id LIMIT ?`,
    [fundIds, limit],
    conn
  );
}

// ---- one investment ----

async function find(fundId, id, conn = null) {
  return (await db.query(`SELECT ${COLUMNS} FROM investments i ${JOINS} WHERE i.id = ? AND i.fund_id = ?`, [id, fundId], conn))[0] || null;
}

/** The row, locked to the end of the transaction. The names beside it are read by find(), once it is held. */
async function lock(fundId, id, conn) {
  return (await db.query('SELECT * FROM investments WHERE id = ? AND fund_id = ? FOR UPDATE', [id, fundId], conn))[0] || null;
}

/** The deposit a rolled one became, locked. */
async function lockMade(id, conn) {
  const [e] = await db.query("SELECT new_investment_id FROM investment_events WHERE investment_id = ? AND kind = 'rolled-over' AND status = 'posted' FOR SHARE", [id], conn);
  return e ? (await db.query('SELECT * FROM investments WHERE id = ? FOR UPDATE', [e.new_investment_id], conn))[0] : null;
}

const PEOPLE = [['eu', 'entered_user', 'e.entered_by'], ['du', 'decided_user', 'e.decided_by'], ['au', 'asked_user', 'e.reversal_by'], ['fu', 'refused_user', 'e.reversal_refused_by'], ['ru', 'reversed_user', 'e.reversed_by']];
const EVENT = `SELECT e.*, a.code AS bank_account_code, a.name AS bank_account_name, d.number AS document_number, d.document_date, d.total_debit AS document_amount,
              r.number AS reversal_number, r.document_date AS reversal_date, n.voucher AS new_voucher, n.status AS new_status, n.amount AS new_amount,
              ${PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')}
         FROM investment_events e JOIN accounts a ON a.id = e.bank_account_id
         LEFT JOIN documents d ON d.id = e.document_id LEFT JOIN documents r ON r.id = e.reversal_document_id
         LEFT JOIN investments n ON n.id = e.new_investment_id
         ${PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')}`;

const events = (investmentId, conn = null) => db.query(`${EVENT} WHERE e.investment_id = ? ORDER BY e.id`, [investmentId], conn);

/** The deposit a rolled one came from. */
async function parentOf(id, conn = null) {
  return (await db.query('SELECT i.id, i.voucher, e.id AS event_id, e.status, e.reversal_by FROM investment_events e JOIN investments i ON i.id = e.investment_id WHERE e.new_investment_id = ?', [id], conn))[0] || null;
}

async function ofDocument(fundId, documentId, conn = null) {
  return (await db.query('SELECT i.id, i.voucher FROM investment_events e JOIN investments i ON i.id = e.investment_id WHERE i.fund_id = ? AND (e.document_id = ? OR e.reversal_document_id = ?) LIMIT 1', [fundId, documentId, documentId], conn))[0] || null;
}

async function voucherTaken(voucher, conn = null) {
  return (await db.query(
    `SELECT 1 FROM investments WHERE live_voucher = ?
      UNION ALL SELECT 1 FROM investment_events WHERE status = 'waiting' AND kind = 'rolled-over' AND reference = ? LIMIT 1`,
    [voucher, voucher],
    conn
  )).length > 0;
}

const FIELDS = ['fund_id', 'kind', 'origin', 'voucher', 'live_voucher', 'bank_id', 'stock_id', 'registrar_id', 'units', 'remark', 'cheque_number', 'placed_on', 'due_on', 'rate', 'amount', 'principal', 'account_id', 'status', 'created_by'];
async function insert(values, conn) {
  const row = { origin: 'placed', live_voucher: values.voucher, principal: '0.00', status: 'waiting', ...values, remark: values.remark || '', cheque_number: values.cheque_number || '' };
  return (await db.query(`INSERT INTO investments (${FIELDS.join(', ')}) VALUES (?)`, [FIELDS.map((k) => row[k] ?? null)], conn)).insertId;
}

/** Changes the row and its version. */
async function update(id, values, conn) {
  await db.query('UPDATE investments SET ?, version = version + 1 WHERE id = ?', [{ ...values, updated_at: NOW }, id], conn);
}

const EVENT_FIELDS = ['investment_id', 'kind', 'event_date', 'reference', 'principal', 'rolled', 'interest', 'interest_added', 'bank_account_id', 'new_due_on', 'new_rate', 'entered_by', 'created_by', 'busy_investment_id'];
async function insertEvent(values, conn) {
  const row = { principal: '0.00', rolled: '0.00', interest: '0.00', interest_added: 0, busy_investment_id: values.investment_id, created_by: values.entered_by, ...values };
  return (await db.query(`INSERT INTO investment_events (${EVENT_FIELDS.join(', ')}) VALUES (?)`, [EVENT_FIELDS.map((k) => row[k] ?? null)], conn)).insertId;
}
const updateEvent = (id, values, conn) => db.query('UPDATE investment_events SET ? WHERE id = ?', [values, id], conn);

// ---- what a form picks from ----

/** A fund's bank accounts: the one it names as its Bank Account, and those it may post to under a main account of the sub type Bank. */
async function bankAccounts(fundId, conn = null) {
  return db.query(
    `SELECT a.id, a.code, a.name, a.id = f.bank_account_id AS own
       FROM accounts a JOIN main_accounts m ON m.id = a.main_id JOIN funds f ON f.id = ?
      WHERE a.member_id IS NULL AND a.is_active = 1 AND m.is_active = 1 AND (a.id = f.bank_account_id OR m.kind = 'Bank')
        AND NOT EXISTS (SELECT 1 FROM funds o WHERE o.id <> f.id AND a.id IN (o.bank_account_id, o.trustee_account_id) AND a.id NOT IN (f.bank_account_id, f.trustee_account_id))
      ORDER BY a.id <> f.bank_account_id, a.code`,
    [fundId],
    conn
  );
}

const banks = (conn = null) => db.query('SELECT id, name FROM ref_bank WHERE is_active = 1 ORDER BY sort_order, name', [], conn);
async function bank(id, conn = null) {
  return (await db.query('SELECT id, name FROM ref_bank WHERE id = ? AND is_active = 1', [id], conn))[0] || null;
}

module.exports = {
  NOW, totals, list, cameOf, standingTotals, income, waitingCount, waiting, find, lock, lockMade, events, parentOf, ofDocument, voucherTaken,
  insert, update, insertEvent, updateEvent, bankAccounts, banks, bank,
};
