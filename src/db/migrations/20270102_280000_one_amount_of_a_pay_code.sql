-- UP
-- The owner, 02/01/2027: a pay code belongs to IPPIS or to the Navy and has no other version, and whoever IPPIS has no amount for has the Navy's own. So
-- a person has one amount of a code. Months taken in before kept the other table's lines and held them out. What is not that one amount goes:
-- nothing of it was ever posted. The Navy's own line of somebody IPPIS has none for was held out too, and counts now.
-- A month of before 30/12/2026 has one table alone and is not touched.
DELETE l FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id AND m.source IS NULL
  JOIN payroll_month_codes k ON k.month_id = l.month_id AND k.code_id = l.code_id AND k.source = l.source
 WHERE l.source = 'ippis' AND k.by_ippis = 0 AND l.posting_id IS NULL;
DELETE l FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id AND m.source IS NULL
  JOIN payroll_month_codes k ON k.month_id = l.month_id AND k.code_id = l.code_id AND k.source = l.source
  LEFT JOIN payroll_lines o ON o.month_id = l.month_id AND o.code_id = l.code_id AND o.number_key = l.number_key AND o.source = 'ippis'
 WHERE l.source = 'navy' AND k.by_ippis = 1 AND (o.id IS NOT NULL OR l.state = 'other-side') AND l.posting_id IS NULL;
-- the rest of the rules are asked again before a month is sent or approved, and when it is matched again
UPDATE payroll_lines SET state = CASE WHEN member_id IS NULL THEN 'no-member' WHEN amount <> ROUND(amount, 2) THEN 'fraction' ELSE 'matched' END, updated_at = updated_at WHERE state = 'side-missing';
DELETE k FROM payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id AND m.source IS NULL
 WHERE NOT EXISTS (SELECT 1 FROM payroll_lines l WHERE l.month_id = k.month_id AND l.code_id = k.code_id AND l.source = k.source);
UPDATE payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id AND m.source IS NULL
  JOIN (SELECT month_id, code_id, source, COUNT(*) AS n, SUM(amount) AS total FROM payroll_lines GROUP BY month_id, code_id, source) l ON l.month_id = k.month_id AND l.code_id = k.code_id AND l.source = k.source
   SET k.line_count = l.n, k.amount = l.total, k.updated_at = k.updated_at;
UPDATE payroll_months m LEFT JOIN (
    SELECT month_id, COUNT(*) AS n, SUM(amount) AS total, SUM(source = 'ippis') AS ippis_n, SUM(IF(source = 'ippis', amount, 0)) AS ippis_sum FROM payroll_lines GROUP BY month_id) l ON l.month_id = m.id
   SET m.line_count = COALESCE(l.n, 0), m.line_total = COALESCE(l.total, 0), m.ippis_lines = COALESCE(l.ippis_n, 0), m.ippis_total = COALESCE(l.ippis_sum, 0), m.updated_at = m.updated_at
 WHERE m.source IS NULL;
ALTER TABLE payroll_lines
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction','not-paid') NOT NULL DEFAULT 'new';

-- DOWN
-- The other lines are in payroll still, and come with a month that is taken in again.
ALTER TABLE payroll_lines
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction','not-paid','other-side','side-missing') NOT NULL DEFAULT 'new';
