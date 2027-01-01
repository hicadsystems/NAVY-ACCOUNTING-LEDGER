'use strict';

/* The SQL of Claim Type: the types and their changes, what each pays from a month on, and the accounts a fund pays claims with. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');

const NOW = { toSqlString: () => 'NOW()' };
const PEOPLE = `${personColumns('eu', 'entered_user')}, ${personColumns('du', 'decided_user')}`;
const people = (t) => `${personJoin('eu', `${t}.entered_by`)} ${personJoin('du', `${t}.decided_by`)}`;

// ---- types ----

const TYPE = `SELECT t.*, f.name AS fund_name, f.code AS fund_code, ${PEOPLE}, (SELECT COUNT(*) FROM claims c WHERE c.type_id = t.id) AS claims
                FROM claim_types t LEFT JOIN funds f ON f.id = t.fund_id ${people('t')}`;
const types = (conn = null) => db.query(`${TYPE} WHERE t.status <> 'rejected' ORDER BY t.status = 'waiting' DESC, t.name, t.id`, [], conn);
const type = async (id, conn = null) => (await db.query(`${TYPE} WHERE t.id = ?`, [id], conn))[0] || null;
const lockType = async (id, conn) => (await db.query('SELECT * FROM claim_types WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const insertType = async (v, conn) => (await db.query('INSERT INTO claim_types SET ?', [{ ...v, one_key: `${v.calculation}:${v.fund_id || 0}`, created_by: v.entered_by }], conn)).insertId;
const updateType = (id, v, conn) => db.query('UPDATE claim_types SET ?, version = version + 1 WHERE id = ?', [{ ...v, ...(v.status === 'rejected' ? { one_key: null } : {}) }, id], conn);

const CHANGE = `SELECT c.*, t.code, t.calculation, t.fund_id, f.name AS fund_name, ${PEOPLE} FROM claim_type_changes c JOIN claim_types t ON t.id = c.type_id LEFT JOIN funds f ON f.id = t.fund_id ${people('c')}`;
const changesWaiting = (conn = null) => db.query(`${CHANGE} WHERE c.status = 'waiting' ORDER BY c.id`, [], conn);
const lockChange = async (id, conn) => (await db.query('SELECT * FROM claim_type_changes WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const insertChange = async (v, conn) => (await db.query('INSERT INTO claim_type_changes SET ?', [{ ...v, waiting_type_id: v.type_id, created_by: v.entered_by }], conn)).insertId;
const decideChange = (id, v, conn) => db.query('UPDATE claim_type_changes SET ?, waiting_type_id = NULL WHERE id = ?', [v, id], conn);

// ---- what a type pays ----

const SET = `SELECT s.*, t.name AS type_name, t.calculation, t.fund_id, ${PEOPLE} FROM claim_sets s JOIN claim_types t ON t.id = s.type_id ${people('s')}`;
const sets = (conn = null) => db.query(`${SET} WHERE s.status <> 'rejected' ORDER BY s.type_id, s.from_period DESC, s.id DESC`, [], conn);
/** The approved sets of a type, as rules.inForce takes them, with their amounts. */
async function approvedSets(typeId, conn = null) {
  const rows = await db.query(`SELECT id, from_period, addition FROM claim_sets WHERE type_id = ? AND status = 'approved'${conn ? ' FOR SHARE' : ''}`, [typeId], conn);
  const amounts = await setAmounts(rows.map((r) => r.id), conn);
  return rows.map((r) => ({ id: r.id, from: r.from_period, addition: r.addition, amounts: new Map(amounts.filter((a) => a.set_id === r.id).map((a) => [a.rank_id, a.amount])) }));
}
const setAmounts = async (setIds, conn = null) => (setIds.length ? db.query('SELECT set_id, rank_id, amount FROM claim_set_amounts WHERE set_id IN (?)', [setIds], conn) : []);
const lockSet = async (id, conn) => (await db.query('SELECT * FROM claim_sets WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const insertSet = async (v, conn) => (await db.query('INSERT INTO claim_sets SET ?', [{ ...v, waiting_type_id: v.type_id, created_by: v.entered_by }], conn)).insertId;
const insertAmounts = (setId, rows, conn) => (rows.length ? db.query('INSERT INTO claim_set_amounts (set_id, rank_id, amount) VALUES ?', [rows.map((r) => [setId, r.rankId, r.amount])], conn) : null);
const decideSet = (id, v, conn) => db.query('UPDATE claim_sets SET ?, waiting_type_id = NULL WHERE id = ?', [v, id], conn);
const periodTaken = async (typeId, period, conn) => (await db.query("SELECT 1 FROM claim_sets WHERE type_id = ? AND approved_period = ? LIMIT 1", [typeId, period], conn)).length > 0;

// ---- the accounts a fund pays claims with ----

const ACCOUNTS = `SELECT c.*, f.name AS fund_name, f.code AS fund_code, b.code AS bank_code, b.name AS bank_name, k.code AS cost_code, k.name AS cost_name, ${PEOPLE}
                    FROM claim_fund_accounts c JOIN funds f ON f.id = c.fund_id JOIN accounts b ON b.id = c.bank_account_id JOIN accounts k ON k.id = c.cost_account_id ${people('c')}`;
const accountChoices = (conn = null) => db.query(`${ACCOUNTS} WHERE c.status IN ('approved', 'waiting') ORDER BY f.name, c.status`, [], conn);
/** The accounts in force of each fund: Map(fund id -> row). */
const accountsInForce = async (fundIds, conn = null) => new Map((fundIds.length ? await db.query(`${ACCOUNTS} WHERE c.status = 'approved' AND c.fund_id IN (?)`, [fundIds], conn) : []).map((r) => [r.fund_id, r]));
const lockAccounts = async (id, conn) => (await db.query('SELECT * FROM claim_fund_accounts WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const insertAccounts = async (v, conn) => (await db.query('INSERT INTO claim_fund_accounts SET ?', [{ ...v, waiting_fund_id: v.fund_id, created_by: v.entered_by }], conn)).insertId;
async function putInForce(row, by, conn) {
  await db.query("UPDATE claim_fund_accounts SET status = 'replaced', current_fund_id = NULL WHERE fund_id = ? AND status = 'approved'", [row.fund_id], conn);
  await db.query("UPDATE claim_fund_accounts SET status = 'approved', waiting_fund_id = NULL, current_fund_id = fund_id, decided_by = ?, decided_at = NOW() WHERE id = ?", [by, row.id], conn);
}
const rejectAccounts = (id, by, reason, conn) => db.query("UPDATE claim_fund_accounts SET status = 'rejected', waiting_fund_id = NULL, decided_by = ?, decided_at = NOW(), reason = ? WHERE id = ?", [by, reason, id], conn);

// ---- lists the forms choose from ----

const funds = (conn = null) => db.query('SELECT id, code, name, contribution_main_id, loan_main_id, bank_account_id FROM funds WHERE is_active = 1 ORDER BY name', [], conn);
const fund = async (id, conn = null) => (await db.query('SELECT id, code, name, contribution_main_id, loan_main_id, bank_account_id, is_active FROM funds WHERE id = ?', [id], conn))[0] || null;
const ranks = (conn = null) => db.query('SELECT id, code, name, sort_order FROM ref_rank ORDER BY sort_order, id', [], conn);
/** An ordinary account of the fund: not a member's. */
const account = async (id, conn = null) => (await db.query('SELECT a.id, a.code, a.name, a.is_active, m.code AS main_code FROM accounts a JOIN main_accounts m ON m.id = a.main_id WHERE a.id = ? AND a.member_id IS NULL', [id], conn))[0] || null;
const accountOptions = (q, conn = null) => db.query(
  `SELECT a.id, a.code, a.name FROM accounts a WHERE a.member_id IS NULL AND a.is_active = 1 AND (? = '' OR a.code LIKE ? OR a.name LIKE ?) ORDER BY a.code LIMIT 30`, [q, `${q}%`, `%${q}%`], conn
);

module.exports = {
  NOW, types, type, lockType, insertType, updateType, changesWaiting, lockChange, insertChange, decideChange, sets, approvedSets, setAmounts, lockSet, insertSet, insertAmounts, decideSet, periodTaken,
  accountChoices, accountsInForce, lockAccounts, insertAccounts, putInForce, rejectAccounts, funds, fund, ranks, account, accountOptions,
};
