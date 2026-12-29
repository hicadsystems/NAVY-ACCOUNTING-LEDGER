'use strict';

/* The SQL of what the register needs first: the accounts of each fund, and the companies of the Stock List. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');
const { accountSql } = require('../ledger/ledger.api');

const PARTS = Object.freeze({ deposit: '1', share: '1', interest: '4', dividend: '4' }); // each account, and the class it must be of
const NAMES = Object.keys(PARTS).map((k) => `${k}.id AS ${k}_id, ${k}.code AS ${k}_code, ${k}.name AS ${k}_name`).join(', ');
const JOINS = Object.keys(PARTS).map((k) => `JOIN accounts ${k} ON ${k}.id = s.${k}_account_id`).join(' ');

/** The set in force, the one that waits and the last rejected one, newest first. */
async function sets(fundId, conn = null) {
  return db.query(
    `SELECT s.*, ${NAMES}, ${personColumns('eu', 'entered_user')}, ${personColumns('du', 'decided_user')}
       FROM investment_accounts s ${JOINS} ${personJoin('eu', 's.entered_by')} ${personJoin('du', 's.decided_by')}
      WHERE s.fund_id = ? ORDER BY s.id DESC LIMIT 20`,
    [fundId],
    conn
  );
}

/** The set in force, held to the end of the transaction: what is approved in a fund goes one after the other. */
async function lockCurrent(fundId, conn) {
  return (await db.query('SELECT * FROM investment_accounts WHERE current_fund_id = ? FOR UPDATE', [fundId], conn))[0] || null;
}
async function current(fundId, conn = null) {
  return (await db.query('SELECT * FROM investment_accounts WHERE current_fund_id = ?', [fundId], conn))[0] || null;
}
async function lockSet(fundId, id, conn) {
  return (await db.query('SELECT * FROM investment_accounts WHERE id = ? AND fund_id = ? FOR UPDATE', [id, fundId], conn))[0] || null;
}

async function insertSet(fundId, values, by, conn) {
  return (await db.query(
    `INSERT INTO investment_accounts (fund_id, deposit_account_id, share_account_id, interest_account_id, dividend_account_id, entered_by, created_by, waiting_fund_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [fundId, values.deposit, values.share, values.interest, values.dividend, by, by, fundId],
    conn
  )).insertId;
}
const replaceCurrent = (fundId, conn) => db.query("UPDATE investment_accounts SET status = 'replaced', current_fund_id = NULL WHERE current_fund_id = ?", [fundId], conn);
const decide = (id, fundId, { status, by, reason = null }, conn) => db.query(
  'UPDATE investment_accounts SET status = ?, decided_by = ?, decided_at = NOW(), reason = ?, waiting_fund_id = NULL, current_fund_id = ? WHERE id = ?',
  [status, by, reason, status === 'approved' ? fundId : null, id],
  conn
);

/**
 * The ordinary accounts a part may be: of its class, in use, open to the fund, and no fund's bank or trustee account nor
 * one under a main account of the sub type Bank.
 */
async function choices(fundId, conn = null) {
  return db.query(
    `SELECT a.id, a.code, a.name, LEFT(m.code, 1) AS class
       FROM accounts a JOIN main_accounts m ON m.id = a.main_id
      WHERE a.member_id IS NULL AND a.is_active = 1 AND m.is_active = 1 AND ${accountSql.OF_FUND} AND LEFT(m.code, 1) IN ('1', '4') AND m.kind <> 'Bank'
        AND NOT EXISTS (SELECT 1 FROM funds f WHERE a.id IN (f.bank_account_id, f.trustee_account_id))
        AND NOT EXISTS (SELECT 1 FROM funds f WHERE m.id IN (f.contribution_main_id, f.loan_main_id))
      ORDER BY a.code`,
    [fundId, fundId],
    conn
  );
}

/** The accounts in this set, by id: { id, code, name }. */
async function names(ids, conn = null) {
  if (!ids.length) return new Map();
  return new Map((await db.query('SELECT id, code, name FROM accounts WHERE id IN (?)', [ids], conn)).map((a) => [a.id, a]));
}

/** The account a fund's investments post to that is this one, or is under this main account: { fund, code }, or null. */
async function use({ accountId = null, mainId = null }, conn = null) {
  return (await db.query(
    `SELECT f.name AS fund, a.code FROM accounts a
       JOIN (SELECT fund_id, deposit_account_id AS account_id FROM investment_accounts WHERE status IN ('approved', 'waiting')
             UNION SELECT fund_id, share_account_id FROM investment_accounts WHERE status IN ('approved', 'waiting')
             UNION SELECT fund_id, interest_account_id FROM investment_accounts WHERE status IN ('approved', 'waiting')
             UNION SELECT fund_id, dividend_account_id FROM investment_accounts WHERE status IN ('approved', 'waiting')
             UNION SELECT fund_id, account_id FROM investments WHERE status = 'running') u ON u.account_id = a.id
       JOIN funds f ON f.id = u.fund_id
      WHERE ${accountId ? 'a.id' : 'a.main_id'} = ? ORDER BY f.name LIMIT 1`,
    [accountId || mainId],
    conn
  ))[0] || null;
}

// ---- the check: what stands in the register against the ledger ----

/** The accounts investments ever stood on, by fund, and what stands on each now: [{ fund_id, fund_name, account_id, code, name, standing, live }]. */
async function standingByAccount(fundIds, conn = null) {
  return db.query(
    `SELECT u.fund_id, f.name AS fund_name, u.account_id, a.code, a.name,
            (SELECT COALESCE(SUM(i.principal), 0.00) FROM investments i WHERE i.fund_id = u.fund_id AND i.account_id = u.account_id) AS standing
       FROM (SELECT fund_id, deposit_account_id AS account_id FROM investment_accounts WHERE status IN ('approved', 'replaced')
             UNION SELECT fund_id, share_account_id FROM investment_accounts WHERE status IN ('approved', 'replaced')
             UNION SELECT fund_id, account_id FROM investments WHERE account_id IS NOT NULL) u
       JOIN funds f ON f.id = u.fund_id JOIN accounts a ON a.id = u.account_id
      WHERE u.fund_id IN (?) ORDER BY f.name, a.code`,
    [fundIds],
    conn
  );
}

/** Investments whose own story does not come to what stands of them, and events whose document is not as they say. */
async function broken(fundIds, conn = null) {
  return db.query(
    `SELECT f.name AS fund_name, i.voucher, i.principal,
            IF(i.status IN ('waiting', 'rejected', 'reversed'), 0.00, i.amount - COALESCE(t.returned, 0.00)) AS told, COALESCE(t.wrong, 0) AS wrong
       FROM investments i JOIN funds f ON f.id = i.fund_id
       LEFT JOIN (SELECT e.investment_id, SUM(IF(e.status = 'posted' AND e.kind IN ('taken-back', 'rolled-over'), e.principal, 0.00)) AS returned,
                         SUM(e.document_id IS NOT NULL AND NOT (d.fund_id = x.fund_id AND d.status = e.status AND (e.kind = 'rolled-over' OR d.total_debit = e.principal + e.interest))) AS wrong
                    FROM investment_events e JOIN investments x ON x.id = e.investment_id LEFT JOIN documents d ON d.id = e.document_id GROUP BY e.investment_id) t ON t.investment_id = i.id
      WHERE i.fund_id IN (?)
     HAVING i.principal <> told OR wrong > 0
      ORDER BY f.name, i.id LIMIT 200`,
    [fundIds],
    conn
  );
}

const funds = (conn = null) => db.query('SELECT id, code, name, is_active FROM funds ORDER BY name', [], conn);

// ---- the companies ----

const HELD = `LEFT JOIN (SELECT stock_id, SUM(units) AS units, SUM(principal) AS cost, COUNT(*) AS holdings FROM investments
                          WHERE status = 'running' AND kind = 'shares' AND fund_id IN (?) GROUP BY stock_id) h ON h.stock_id = s.id`;
const stocks = (fundIds, conn = null) => db.query(
  `SELECT s.id, s.code, s.name, s.is_active, COALESCE(h.units, 0) AS units, COALESCE(h.cost, 0.00) AS cost, COALESCE(h.holdings, 0) AS holdings FROM investment_stocks s ${HELD} ORDER BY s.name, s.code`,
  [fundIds],
  conn
);
const stockChoices = (conn = null) => db.query('SELECT id, code, name FROM investment_stocks WHERE is_active = 1 ORDER BY name, code', [], conn);
async function stock(id, conn = null) {
  return (await db.query('SELECT * FROM investment_stocks WHERE id = ?', [id], conn))[0] || null;
}
async function lockStock(id, conn) {
  return (await db.query('SELECT * FROM investment_stocks WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
}
const insertStock = async (values, by, conn) => (await db.query('INSERT INTO investment_stocks (code, name, created_by) VALUES (?, ?, ?)', [values.code, values.name, by], conn)).insertId;
const updateStock = (id, values, conn) => db.query('UPDATE investment_stocks SET ? WHERE id = ?', [values, id], conn);

module.exports = {
  PARTS, sets, lockCurrent, current, lockSet, insertSet, replaceCurrent, decide, choices, names, use, standingByAccount, broken, funds,
  stocks, stockChoices, stock, lockStock, insertStock, updateStock,
};
