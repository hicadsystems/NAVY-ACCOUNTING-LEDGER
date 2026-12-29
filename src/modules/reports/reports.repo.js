'use strict';

/* The statements' own SQL: the chart as the balance sheet groups it, and the funds with their months. Reads only. */
const db = require('../../db');

/** Every main account in the order of the sheet, with its balance sheet line; line_id is null when it has none. */
async function mains(conn) {
  return db.query(
    `SELECT m.id, m.code, m.name, l.id AS line_id, l.code AS line_code, l.name AS line_name
       FROM main_accounts m LEFT JOIN balance_sheet_lines l ON l.id = m.balance_sheet_line_id
      ORDER BY l.code IS NULL, l.code, m.code`,
    [],
    conn
  );
}

/** The balance sheet lines no main account is under. */
async function emptyLines(conn) {
  return db.query(
    'SELECT l.id, l.code, l.name FROM balance_sheet_lines l WHERE NOT EXISTS (SELECT 1 FROM main_accounts m WHERE m.balance_sheet_line_id = l.id) ORDER BY l.code',
    [],
    conn
  );
}

/** Every fund, with the first and the latest month of its books (null before it has any). */
async function funds(conn) {
  return db.query(
    `SELECT f.id, f.code, f.name, f.is_active, MIN(p.period) AS first, MAX(p.period) AS last
       FROM funds f LEFT JOIN fund_periods p ON p.fund_id = f.id GROUP BY f.id ORDER BY f.name`,
    [],
    conn
  );
}

module.exports = { mains, emptyLines, funds };
