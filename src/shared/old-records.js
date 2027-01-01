'use strict';

/*
 * Which record here each one of the old books is (the table old_records). The load of the old books keeps it, and a page
 * asks it whether to say "Brought in from the old system".
 *
 *   known('student', conn)                     Map(old key → { id, recordId, broughtIn, fund, there }); `there`: the record still is
 *   keep('student', rows, by, conn)            rows: [{ oldKey, recordId, broughtIn, fund }]
 *   giveFund(id, fund, conn)                   another fund for a main account
 *   brought(kind, 'c.id')                      SQL: whether the load made the record of that id
 */
const db = require('../db');

const BROUGHT = 'Brought in from the old system';
// the table a kind's record_id is a row of
const TABLES = Object.freeze({
  bank: 'ref_bank', rank: 'ref_rank', state: 'ref_state', lga: 'ref_local_government',
  line: 'balance_sheet_lines', main: 'main_accounts', account: 'accounts',
  loan_type: 'loan_type_changes', loan_rate: 'loan_rates', loan_limits: 'loan_limit_sets',
  school: 'school_schools', class: 'school_classes', fee: 'school_fees', person: 'school_people', student: 'school_students', claim: 'school_claims', old_claim: 'claims',
});

async function known(kind, conn) {
  const rows = await db.query(
    'SELECT o.id, o.old_key, o.record_id, o.brought_in, o.fund_code, t.id AS there FROM old_records o LEFT JOIN ?? t ON t.id = o.record_id WHERE o.kind = ?',
    [TABLES[kind], kind],
    conn
  );
  return new Map(rows.map((r) => [r.old_key, { id: r.id, recordId: r.record_id, broughtIn: !!r.brought_in, fund: r.fund_code, there: r.there !== null }]));
}

async function keep(kind, rows, by, conn) {
  if (!TABLES[kind]) throw new Error(`No table is known for ${kind}.`);
  for (let i = 0; i < rows.length; i += 1000) {
    await db.query(
      `INSERT INTO old_records (kind, old_key, record_id, brought_in, fund_code, created_by) VALUES ? AS n
         ON DUPLICATE KEY UPDATE record_id = n.record_id, brought_in = n.brought_in, fund_code = n.fund_code`,
      [rows.slice(i, i + 1000).map((r) => [kind, r.oldKey, r.recordId, r.broughtIn ? 1 : 0, r.fund || null, by])],
      conn
    );
  }
}
const giveFund = (id, fund, conn) => db.query('UPDATE old_records SET fund_code = ? WHERE id = ?', [fund, id], conn);

const brought = (kind, column) => `EXISTS (SELECT 1 FROM old_records o WHERE o.kind = '${kind}' AND o.record_id = ${column} AND o.brought_in = 1)`;

module.exports = { BROUGHT, known, keep, giveFund, brought };
