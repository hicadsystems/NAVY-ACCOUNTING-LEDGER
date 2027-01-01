'use strict';

/* The fund and the accounts the school posts to, and the account of each school and of each student on claim. */
const db = require('../../db');
const { personColumns, personJoin } = require('../../shared/person');
const { accountSql } = require('../ledger/ledger.api');

// each part of a set: its column, the table it names and the class it must be of (the bank is a bank account of the fund)
const PARTS = Object.freeze({
  bank: { column: 'bank_account_id', table: 'accounts' }, held: { column: 'held_account_id', table: 'accounts', class: '2' }, premium: { column: 'premium_account_id', table: 'accounts', class: '4' },
  cost: { column: 'cost_account_id', table: 'accounts', class: '5' }, due: { column: 'due_main_id', table: 'main_accounts', class: '1' }, claim: { column: 'claim_main_id', table: 'main_accounts', class: '2' },
});
const NAMES = Object.keys(PARTS).map((k) => `${k}.id AS ${k}_id, ${k}.code AS ${k}_code, ${k}.name AS ${k}_name`).join(', ');
const JOINS = Object.entries(PARTS).map(([k, p]) => `JOIN ${p.table} ${k} ON ${k}.id = s.${p.column}`).join(' ');

/** The row everybody who changes the school's money holds first; with the last numbers given. */
const desk = async (conn) => (await db.query('SELECT * FROM school_desk WHERE id = 1 FOR UPDATE', [], conn))[0];
/** The same, only to propose the next number from. */
const deskNow = async () => (await db.query('SELECT * FROM school_desk WHERE id = 1'))[0];
const updateDesk = (fields, conn) => db.query('UPDATE school_desk SET ? WHERE id = 1', [fields], conn);

/** The last sets, newest first. */
const sets = (conn = null) => db.query(
  `SELECT s.*, f.name AS fund_name, ${NAMES}, ${personColumns('eu', 'entered_user')}, ${personColumns('du', 'decided_user')}
     FROM school_account_sets s JOIN funds f ON f.id = s.fund_id ${JOINS} ${personJoin('eu', 's.entered_by')} ${personJoin('du', 's.decided_by')}
    ORDER BY s.current_one DESC, s.id DESC LIMIT 20`,
  [],
  conn
);
/** The set in force with its fund and the names of its accounts, or null. */
async function current(conn = null) {
  return (await db.query(
    `SELECT s.*, f.name AS fund_name, f.code AS fund_code, f.is_active AS fund_active, ${NAMES} FROM school_account_sets s JOIN funds f ON f.id = s.fund_id ${JOINS} WHERE s.current_one = 1`,
    [],
    conn
  ))[0] || null;
}
const lockSet = async (id, conn) => (await db.query('SELECT * FROM school_account_sets WHERE id = ? FOR UPDATE', [id], conn))[0] || null;
async function insertSet(fundId, v, by, conn) {
  const keys = Object.keys(PARTS);
  return (await db.query(
    `INSERT INTO school_account_sets (fund_id, ${keys.map((k) => PARTS[k].column).join(', ')}, entered_by, created_by, waiting_one) VALUES (?, ${keys.map(() => '?').join(', ')}, ?, ?, 1)`,
    [fundId, ...keys.map((k) => v[k]), by, by],
    conn
  )).insertId;
}
const replaceCurrent = (conn) => db.query("UPDATE school_account_sets SET status = 'replaced', current_one = NULL WHERE current_one = 1", [], conn);
const decide = (id, { status, by, reason = null }, conn) => db.query(
  'UPDATE school_account_sets SET status = ?, decided_by = ?, decided_at = NOW(), reason = ?, waiting_one = NULL, current_one = ? WHERE id = ?',
  [status, by, reason, status === 'approved' ? 1 : null, id],
  conn
);

const funds = (conn = null) => db.query('SELECT id, code, name FROM funds WHERE is_active = 1 ORDER BY name', [], conn);

/** The accounts a part may be, of the fund: in use, no fund's bank or trustee account, and none under one of its members' main accounts. */
const choices = (fundId, conn = null) => db.query(
  `SELECT a.id, a.code, a.name, LEFT(m.code, 1) AS class
     FROM accounts a JOIN main_accounts m ON m.id = a.main_id
    WHERE a.member_id IS NULL AND a.is_active = 1 AND m.is_active = 1 AND ${accountSql.OF_FUND} AND LEFT(m.code, 1) IN ('2', '4', '5') AND m.kind <> 'Bank'
      AND NOT EXISTS (SELECT 1 FROM funds f WHERE a.id IN (f.bank_account_id, f.trustee_account_id))
      AND NOT EXISTS (SELECT 1 FROM funds f WHERE m.id IN (f.contribution_main_id, f.loan_main_id))
      AND NOT EXISTS (SELECT 1 FROM school_accounts s WHERE s.account_id = a.id)
    ORDER BY a.code`,
  [fundId, fundId],
  conn
);
/** The main accounts that may hold the schools' and the students' accounts: those with no account but the school's own. */
const mainChoices = (conn = null) => db.query(
  `SELECT m.id, m.code, m.name, LEFT(m.code, 1) AS class FROM main_accounts m
    WHERE m.is_active = 1 AND LEFT(m.code, 1) IN ('1', '2') AND m.kind <> 'Bank'
      AND NOT EXISTS (SELECT 1 FROM funds f WHERE m.id IN (f.contribution_main_id, f.loan_main_id))
      AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.main_id = m.id AND NOT EXISTS (SELECT 1 FROM school_accounts s WHERE s.account_id = a.id))
    ORDER BY m.code`,
  [],
  conn
);

/** Whether anything of the school stands posted or brought in: the fund and the two main accounts then stay. */
async function stands(conn = null) {
  const [r] = await db.query(
    `SELECT EXISTS (SELECT 1 FROM school_charges WHERE is_live = 1) OR EXISTS (SELECT 1 FROM school_uploads WHERE status = 'posted' AND document_id IS NOT NULL)
         OR EXISTS (SELECT 1 FROM school_claims WHERE status = 'granted') OR EXISTS (SELECT 1 FROM school_held_brought) AS yes`,
    [],
    conn
  );
  return !!r.yes;
}

/** The account the school posts to that is this one, or is under this main account: { code }, or null. */
async function use({ accountId = null, mainId = null }, conn = null) {
  const named = ['bank', 'held', 'premium', 'cost'].map((k) => `SELECT ${PARTS[k].column} AS id FROM school_account_sets WHERE status IN ('approved', 'waiting')`)
    // money held stays on the account it was posted to, whichever is chosen now, and is taken from there when it is used
    .concat("SELECT held_account_id FROM school_uploads WHERE status = 'posted' AND held > 0", 'SELECT account_id FROM school_held_brought').join(' UNION ');
  const found = (await db.query(
    `SELECT a.code FROM accounts a WHERE ${accountId ? 'a.id' : 'a.main_id'} = ? AND (a.id IN (${named}) OR EXISTS (SELECT 1 FROM school_accounts s WHERE s.account_id = a.id)) ORDER BY a.code LIMIT 1`,
    [accountId || mainId],
    conn
  ))[0];
  if (found || accountId) return found || null;
  return (await db.query("SELECT m.code FROM school_account_sets s JOIN main_accounts m ON m.id IN (s.due_main_id, s.claim_main_id) WHERE m.id = ? AND s.status IN ('approved', 'waiting') LIMIT 1", [mainId], conn))[0] || null;
}
/** The main accounts whose accounts are opened by the school alone, by id. */
async function ownMains(conn = null) {
  return new Set((await db.query(
    "SELECT due_main_id AS id FROM school_account_sets WHERE status IN ('approved', 'waiting') UNION SELECT claim_main_id FROM school_account_sets WHERE status IN ('approved', 'waiting') UNION SELECT main_id FROM school_accounts",
    [],
    conn
  )).map((r) => r.id));
}

// ---- the account of each school and of each student on claim ----

/** `whose`: 'school_id' or 'student_id'. Map of its id to the account's id under this main account. */
async function opened(mainId, whose, ids, conn = null) {
  if (!ids.length) return new Map();
  return new Map((await db.query(`SELECT ${whose === 'school_id' ? 'school_id' : 'student_id'} AS id, account_id FROM school_accounts WHERE main_id = ? AND ${whose === 'school_id' ? 'school_id' : 'student_id'} IN (?)`, [mainId, ids], conn)).map((r) => [r.id, r.account_id]));
}
const keepOpened = (row, by, conn) => db.query('INSERT INTO school_accounts (account_id, main_id, school_id, student_id, created_by) VALUES (?, ?, ?, ?, ?)', [row.accountId, row.mainId, row.schoolId || null, row.studentId || null, by], conn);

/** Accounts by id: { id, code, name }. */
async function names(ids, conn = null) {
  if (!ids.length) return new Map();
  return new Map((await db.query('SELECT id, code, name FROM accounts WHERE id IN (?)', [ids], conn)).map((a) => [a.id, a]));
}

module.exports = {
  PARTS, desk, deskNow, updateDesk, sets, current, lockSet, insertSet, replaceCurrent, decide, funds, choices, mainChoices, stands, use, ownMains, opened, keepOpened, names,
};
