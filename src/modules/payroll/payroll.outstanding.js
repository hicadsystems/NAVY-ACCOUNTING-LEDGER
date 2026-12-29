'use strict';

/*
 * For Contribution: the classes payroll still has something to bring for, by month. A class may be paid by the navy's
 * payroll and by IPPIS, so once one of the two is posted nobody can yet be called missing: what they gave may be in the
 * other. Map(period -> Set of class codes), of `period` alone or of every month; `except` leaves one month of one source out.
 */
const db = require('../../db');

async function outstanding({ period = null, except = null } = {}, conn = null) {
  const of = `${period ? 'AND s.period = ?' : ''} ${except ? 'AND NOT (s.period = ? AND s.class_code = ? AND s.source = ?)' : ''}`;
  const params = [...(period ? [period] : []), ...(except ? [except.period, except.classCode, except.source] : [])];
  const rows = await db.query(
    `SELECT s.period, s.class_code FROM payroll_seen s
       LEFT JOIN payroll_months m ON m.period = s.period AND m.class_code = s.class_code AND m.source = s.source AND m.live = 1
      WHERE s.state = 'ready' AND (m.id IS NULL OR m.status <> 'posted') ${of}
     UNION
     SELECT s.period, s.class_code FROM payroll_months s WHERE s.live = 1 AND s.status IN ('checking', 'waiting') ${of}`,
    [...params, ...params],
    conn
  );
  const out = new Map();
  for (const r of rows) out.set(r.period, (out.get(r.period) || new Set()).add(r.class_code));
  return out;
}

module.exports = { outstanding };
