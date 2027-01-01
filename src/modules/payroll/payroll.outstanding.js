'use strict';

/*
 * For Contribution: the classes payroll still has something to bring for, by month. A class's month brings everything at once, the navy's
 * lines and the IPPIS lines, so once it is posted whoever gave nothing is missing. Two are not done though they are posted: a month taken in
 * before its IPPIS lines had come (no_ippis), and one of before 30/12/2026 whose other month, of the navy or of IPPIS, is not posted.
 * Map(period -> Set of class codes), of `period` alone or of every month.
 */
const db = require('../../db');

async function outstanding({ period = null } = {}, conn = null) {
  const of = period ? 'AND s.period = ?' : '';
  const rows = await db.query(
    `SELECT s.period, s.class_code FROM payroll_seen s
       LEFT JOIN payroll_months m ON m.period = s.period AND m.class_code = s.class_code AND m.live = 1
       LEFT JOIN payroll_months o ON o.period = s.period AND o.class_code = s.class_code AND o.live = 2
      WHERE s.state = 'ready' AND (m.id IS NULL OR m.status <> 'posted' OR (o.id IS NULL AND ((m.source = 'navy' AND s.ippis_lines > 0) OR (m.source = 'ippis' AND s.navy_lines > 0)))) ${of}
     UNION
     SELECT s.period, s.class_code FROM payroll_months s WHERE s.live IS NOT NULL AND (s.status IN ('checking', 'waiting') OR s.no_ippis = 1) ${of}`,
    period ? [period, period] : [],
    conn
  );
  const out = new Map();
  for (const r of rows) out.set(r.period, (out.get(r.period) || new Set()).add(r.class_code));
  return out;
}

/**
 * For Loan Repayment: the classes whose month is posted with every loan repayment in it, as 'class:period', of `period` alone or of one class.
 * A month with loan lines still to be posted, from before loans had joined, is not among them.
 */
async function loansTaken({ period = null, classCode = null } = {}, conn = null) {
  const rows = await db.query(
    `SELECT m.class_code, m.period FROM payroll_months m WHERE m.live IS NOT NULL AND m.status = 'posted' ${period ? 'AND m.period = ?' : ''} ${classCode ? 'AND m.class_code = ?' : ''}
        AND NOT EXISTS (SELECT 1 FROM payroll_lines l WHERE l.month_id = m.id AND l.state = 'loan')
        AND NOT EXISTS (SELECT 1 FROM payroll_lines l JOIN payroll_code_matches k ON k.id = l.match_id WHERE l.month_id = m.id AND l.state = 'matched' AND l.posting_id IS NULL AND k.goes_to = 'loan')`,
    [period, classCode].filter(Boolean), conn
  );
  return new Set(rows.map((r) => `${r.class_code}:${r.period}`));
}

module.exports = { outstanding, loansTaken };
