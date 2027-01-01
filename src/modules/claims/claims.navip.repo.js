'use strict';

/* The SQL of Navip: each member's record of ranks and dates, its history, and the amounts by rank of the fund (Pay Per-Rank, read only). */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

const MEMBER = `m.id AS member_id, m.service_number, m.full_name, m.rank_id, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code, m.joined_on, m.date_left, m.bank_code, m.bank_account,
                m.status AS member_status`;
const RECORD = `SELECT r.*, ${MEMBER}, b.name AS bank_name, b.code AS bank_code_of, ${personColumns('eu', 'entered_user')}, ${personColumns('cu', 'changed_user')}
                  FROM navip_records r JOIN members m ON m.id = r.member_id LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN ref_bank b ON b.id = r.bank_id
                  ${personJoin('eu', 'r.entered_by')} ${personJoin('cu', 'r.changed_by')}`;

function filter(f) {
  const where = ['1 = 1'];
  const params = [];
  if (f.batch) { where.push('r.batch = ?'); params.push(f.batch); }
  if (f.from) { where.push('DATE(r.entered_at) >= ?'); params.push(f.from); }
  if (f.to) { where.push('DATE(r.entered_at) <= ?'); params.push(f.to); }
  if (f.q) { const any = `%${escapeLike(f.q)}%`; where.push('(m.service_number LIKE ? OR m.full_name LIKE ? OR r.beneficiary LIKE ? OR r.batch LIKE ?)'); params.push(any, any, any, any); }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}
const count = async (f, conn = null) => { const { sql, params } = filter(f); return (await db.query(`SELECT COUNT(*) AS n FROM navip_records r JOIN members m ON m.id = r.member_id ${sql}`, params, conn))[0].n; };
const list = async (f, limit, offset, conn = null) => { const { sql, params } = filter(f); return db.query(`${RECORD} ${sql} ORDER BY r.batch DESC, k.sort_order IS NULL, k.sort_order DESC, m.full_name, r.id LIMIT ? OFFSET ?`, [...params, limit, offset], conn); };
const batches = (conn = null) => db.query('SELECT batch, COUNT(*) AS n FROM navip_records GROUP BY batch ORDER BY batch DESC LIMIT 200', [], conn);

const ofMember = async (memberId, conn = null) => (await db.query(`${RECORD} WHERE r.member_id = ?${conn ? ' FOR UPDATE' : ''}`, [memberId], conn))[0] || null;
const member = async (memberId, conn = null) => (await db.query(`SELECT ${MEMBER} FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id WHERE m.id = ?`, [memberId], conn))[0] || null;
/** The ranks and dates of records, in the order of the Rank table. */
const ranksOf = async (recordIds, conn = null) => (recordIds.length ? db.query(
  `SELECT x.record_id, x.rank_id, x.held_from, k.code, k.name, k.sort_order FROM navip_record_ranks x JOIN ref_rank k ON k.id = x.rank_id WHERE x.record_id IN (?) ORDER BY x.record_id, k.sort_order, k.id`, [recordIds], conn
) : []);
const history = (recordId, conn = null) => db.query(
  `SELECT h.*, b.name AS bank_name, ${personColumns('wu', 'was_user')}, ${personColumns('ru', 'replaced_user')} FROM navip_record_history h LEFT JOIN ref_bank b ON b.id = h.bank_id ${personJoin('wu', 'h.was_by')} ${personJoin('ru', 'h.replaced_by')}
    WHERE h.record_id = ? ORDER BY h.version DESC LIMIT 50`, [recordId], conn
);

const insert = async (v, conn) => (await db.query('INSERT INTO navip_records SET ?', [{ ...v, created_by: v.entered_by }], conn)).insertId;
const update = (id, v, conn) => db.query('UPDATE navip_records SET ?, version = version + 1, changed_at = NOW() WHERE id = ?', [v, id], conn);
const insertHistory = (v, conn) => db.query('INSERT INTO navip_record_history SET ?', [v], conn);
async function putRanks(recordId, rows, conn) {
  await db.query('DELETE FROM navip_record_ranks WHERE record_id = ?', [recordId], conn);
  if (rows.length) await db.query('INSERT INTO navip_record_ranks (record_id, rank_id, held_from) VALUES ?', [rows.map((r) => [recordId, r.rankId, r.from])], conn);
}

// ---- the fund's amounts by rank, read as Pay Per-Rank keeps them ----

/** The approved sets of a fund: [{ from, amounts: Map(rank id -> decimal text) }]. */
async function payPerRank(fundId, conn = null) {
  const sets = await db.query("SELECT id, from_period FROM contribution_rate_sets WHERE fund_id = ? AND status = 'approved' ORDER BY from_period", [fundId], conn);
  const rates = sets.length ? await db.query('SELECT set_id, rank_id, amount FROM contribution_rates WHERE set_id IN (?)', [sets.map((s) => s.id)], conn) : [];
  return sets.map((s) => ({ id: s.id, from: s.from_period, amounts: new Map(rates.filter((r) => r.set_id === s.id).map((r) => [r.rank_id, r.amount])) }));
}
/** What the fund said of its collection, year by year (fund_collections), as contributions.rules howIn takes it. */
const collections = (fundId, conn = null) => db.query('SELECT from_year, how, usual_month FROM fund_collections WHERE fund_id = ?', [fundId], conn);
const banks = (conn = null) => db.query('SELECT id, code, name FROM ref_bank WHERE is_active = 1 ORDER BY sort_order, name', [], conn);
const bank = async (id, conn = null) => (await db.query('SELECT id, code, name FROM ref_bank WHERE id = ?', [id], conn))[0] || null;

module.exports = { count, list, batches, ofMember, member, ranksOf, history, insert, update, insertHistory, putRanks, payPerRank, collections, banks, bank };
