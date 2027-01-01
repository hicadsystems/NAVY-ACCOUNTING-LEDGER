'use strict';

/* The SQL of the loan types, their rates by date and the limits of each rank, with the changes that wait. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');
const { brought } = require('../../shared/old-records');

const PEOPLE = `${personColumns('eu', 'entered_user')}, ${personColumns('du', 'decided_user')}`;
const people = (t) => `${personJoin('eu', `${t}.entered_by`)} ${personJoin('du', `${t}.decided_by`)}`;

// ---- types ----

const TYPE = `SELECT t.*, f.name AS fund_name, f.code AS fund_code, f.is_active AS fund_active, k.code AS loan_code, k.name AS loan_name, i.code AS interest_code, i.name AS interest_name,
              b.code AS bank_code, b.name AS bank_name, u.code AS trustee_code, u.name AS trustee_name, (SELECT COUNT(*) FROM loans l WHERE l.type_id = t.id) AS loans
         FROM loan_types t JOIN funds f ON f.id = t.fund_id LEFT JOIN main_accounts k ON k.id = f.loan_main_id JOIN accounts i ON i.id = f.interest_account_id
         JOIN accounts b ON b.id = f.bank_account_id JOIN accounts u ON u.id = f.trustee_account_id`;
const types = (conn = null) => db.query(`${TYPE} ORDER BY t.name, t.id`, [], conn);
const type = async (id, conn = null) => (await db.query(`${TYPE} WHERE t.id = ?`, [id], conn))[0] || null;
const lockType = async (id, conn) => (await db.query('SELECT * FROM loan_types WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
const codeTaken = async (code, conn = null) => (await db.query('SELECT 1 FROM loan_types WHERE code = ? LIMIT 1', [code], conn)).length > 0;
const insertType = async (v, conn) => (await db.query('INSERT INTO loan_types (code, name, fund_id, months, pay_codes, is_active, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', [v.code, v.name, v.fund_id, v.months, v.pay_codes, v.is_active, v.entered_by], conn)).insertId;
const updateType = (id, v, conn) => db.query('UPDATE loan_types SET ? WHERE id = ?', [{ name: v.name, fund_id: v.fund_id, months: v.months, pay_codes: v.pay_codes, is_active: v.is_active }, id], conn);

/** The funds that lend: those with a loan main account. */
const funds = (conn = null) => db.query('SELECT id, code, name FROM funds WHERE is_active = 1 AND loan_main_id IS NOT NULL ORDER BY name', [], conn);
const fund = async (id, conn = null) => (await db.query('SELECT id, code, name, loan_main_id, bank_account_id, interest_account_id, is_active FROM funds WHERE id = ?', [id], conn))[0] || null;

const CHANGE = `SELECT c.*, f.name AS fund_name, ${brought('loan_type', 'c.id')} AS brought, ${PEOPLE} FROM loan_type_changes c JOIN funds f ON f.id = c.fund_id ${people('c')}`;
const changesWaiting = (conn = null) => db.query(`${CHANGE} WHERE c.status = 'waiting' ORDER BY c.id`, [], conn);
const changesOf = (typeId, conn = null) => db.query(`${CHANGE} WHERE c.type_id = ? ORDER BY c.id DESC LIMIT 50`, [typeId], conn);
const insertChange = async (v, conn) => (await db.query('INSERT INTO loan_type_changes SET ?', [{ ...v, waiting_code: v.code, created_by: v.entered_by }], conn)).insertId;

// ---- rates ----

const rates = (conn = null) => db.query(`SELECT r.*, ${brought('loan_rate', 'r.id')} AS brought, ${PEOPLE} FROM loan_rates r ${people('r')} WHERE r.status <> 'rejected' ORDER BY r.type_id, r.from_date DESC, r.id DESC`, [], conn);
/** The approved ones of a type, as rules.rateOn takes them. */
const approvedRates = (typeId, conn = null) => db.query(`SELECT id, from_date, rate FROM loan_rates WHERE type_id = ? AND approved_from IS NOT NULL${conn ? ' FOR SHARE' : ''}`, [typeId], conn);
const insertRate = async (v, conn) => (await db.query('INSERT INTO loan_rates SET ?', [{ ...v, waiting_type_id: v.type_id, created_by: v.entered_by }], conn)).insertId;

// ---- limits ----

const limitSets = (conn = null) => db.query(`SELECT s.*, ${brought('loan_limits', 's.id')} AS brought, ${PEOPLE} FROM loan_limit_sets s ${people('s')} WHERE s.status IN ('waiting', 'approved') ORDER BY s.type_id, s.id`, [], conn);
const limitsOf = (setIds, conn = null) => (setIds.length ? db.query('SELECT set_id, rank_id, amount FROM loan_limits WHERE set_id IN (?)', [setIds], conn) : []);
/** The most a rank may borrow of a type, or null when no limit is set for it. */
const limitFor = async (typeId, rankId, conn = null) => ((await db.query(`SELECT l.amount FROM loan_limit_sets s JOIN loan_limits l ON l.set_id = s.id WHERE s.current_type_id = ? AND l.rank_id = ?${conn ? ' FOR SHARE' : ''}`, [typeId, rankId], conn))[0] || {}).amount || null;
const ranks = (conn = null) => db.query('SELECT id, name, code, sort_order FROM ref_rank WHERE is_active = 1 ORDER BY sort_order, id', [], conn);
async function insertLimits(typeId, amounts, by, conn) {
  const id = (await db.query('INSERT INTO loan_limit_sets (type_id, entered_by, created_by, waiting_type_id) VALUES (?, ?, ?, ?)', [typeId, by, by, typeId], conn)).insertId;
  await db.query('INSERT INTO loan_limits (set_id, rank_id, amount) VALUES ?', [amounts.map(([rankId, amount]) => [id, rankId, amount])], conn);
  return id;
}
const replaceLimits = (typeId, conn) => db.query("UPDATE loan_limit_sets SET status = 'replaced', current_type_id = NULL WHERE current_type_id = ?", [typeId], conn);

// ---- the second person ----

// what else is set when a row of each table is approved
const TABLES = Object.freeze({
  loan_type_changes: { waiting: 'waiting_code', approved: () => ({}) },
  loan_rates: { waiting: 'waiting_type_id', approved: (r) => ({ approved_from: r.from_date }) },
  loan_limit_sets: { waiting: 'waiting_type_id', approved: (r) => ({ current_type_id: r.type_id }) },
});
const lock = async (table, id, conn) => (await db.query('SELECT * FROM ?? WHERE id = ? FOR UPDATE', [table, id], conn))[0] || null;
const decide = (table, row, { status, by, reason = null, more = {} }, conn) => db.query('UPDATE ?? SET ?, decided_at = NOW() WHERE id = ?', [table, { status, decided_by: by, reason, [TABLES[table].waiting]: null, ...(status === 'approved' ? TABLES[table].approved(row) : {}), ...more }, row.id], conn);

module.exports = {
  types, type, lockType, codeTaken, insertType, updateType, funds, fund, changesWaiting, changesOf, insertChange, rates, approvedRates, insertRate, limitSets, limitsOf, limitFor, ranks, insertLimits, replaceLimits, lock, decide,
};
