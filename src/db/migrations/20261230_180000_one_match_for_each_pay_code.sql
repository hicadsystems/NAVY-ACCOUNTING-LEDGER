-- UP
-- A pay code is matched once, not once for the navy's payroll and once for IPPIS (the owner, 30/12/2026). Where the two said the same the
-- earliest stays. Where they differed the one stays that payroll's own Yes or No for IPPIS names; when payroll does not say, neither
-- stays and the code is Not Matched again, so nothing is guessed. What does not stay is kept as history. Each change is in the audit trail.
ALTER TABLE payroll_code_matches
  MODIFY COLUMN source ENUM('navy','ippis') NULL COMMENT 'which of the two it was entered for, while each had its own; NULL since 30/12/2026',
  ADD COLUMN merged ENUM('approved','waiting') NULL COMMENT 'what it was until the two became one' AFTER approved_period;

-- the codes both have something approved for: `lead_ippis` is whose word stays, 1 for IPPIS and 0 for the navy
CREATE TEMPORARY TABLE one_match AS
SELECT a.code_id, a.kinds, COALESCE(a.by_ippis, IF(a.navy = a.ippis AND a.navy = COALESCE(t.twins, 0), 0, NULL)) AS lead_ippis
  FROM (SELECT x.code_id, c.by_ippis, SUM(x.source = 'navy') AS navy, SUM(x.source = 'ippis') AS ippis, COUNT(DISTINCT x.goes_to, COALESCE(x.fund_id, 0)) AS kinds
          FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id WHERE x.status = 'approved' GROUP BY x.code_id, c.by_ippis HAVING navy > 0 AND ippis > 0) a
  LEFT JOIN (SELECT n.code_id, COUNT(*) AS twins FROM payroll_code_matches n JOIN payroll_code_matches i ON i.code_id = n.code_id AND i.approved_period = n.approved_period
                AND i.goes_to = n.goes_to AND i.fund_id <=> n.fund_id AND i.source = 'ippis' WHERE n.source = 'navy' GROUP BY n.code_id) t ON t.code_id = a.code_id;

UPDATE payroll_code_matches x
  JOIN one_match o ON o.code_id = x.code_id
  JOIN (SELECT m.id, ROW_NUMBER() OVER (PARTITION BY m.code_id ORDER BY m.from_period, IF(c.by_ippis = 1, m.source = 'navy', m.source = 'ippis'), m.id) AS n
          FROM payroll_code_matches m JOIN payroll_codes c ON c.id = m.code_id WHERE m.status = 'approved') r ON r.id = x.id
   SET x.status = 'replaced', x.approved_period = NULL, x.merged = 'approved'
 WHERE x.status = 'approved' AND CASE WHEN o.kinds = 1 THEN r.n > 1 WHEN o.lead_ippis IS NOT NULL THEN (x.source = 'ippis') <> o.lead_ippis ELSE TRUE END;

INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'payroll_code_matches', LEFT(CONCAT(c.code, ' ', IF(x.source = 'navy', 'Navy Payroll', 'IPPIS')), 100),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'approved', 'to', 'replaced'),
                  JSON_OBJECT('field', 'reason', 'from', NULL, 'to', CASE WHEN o.kinds = 1 THEN 'A pay code is matched once now, and both said the same'
                    WHEN c.by_ippis IS NOT NULL THEN CONCAT('A pay code is matched once now, and payroll says this one comes from ', IF(c.by_ippis = 1, 'IPPIS', 'the navy'))
                    WHEN o.lead_ippis IS NOT NULL THEN 'A pay code is matched once now, and both said the same'
                    ELSE 'A pay code is matched once now. The two differed and payroll does not say which it is: match it again' END))
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id JOIN one_match o ON o.code_id = x.code_id WHERE x.merged = 'approved' ORDER BY x.id;

-- one waits for a code. The one entered for where payroll says the code does not come from is turned down, and so are two that differ when payroll does not say
CREATE TEMPORARY TABLE one_waiting AS
SELECT x.code_id, c.by_ippis, COUNT(*) AS waiting, COUNT(DISTINCT x.goes_to, COALESCE(x.fund_id, 0), x.from_period) AS kinds
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id WHERE x.status = 'waiting' GROUP BY x.code_id, c.by_ippis;

UPDATE payroll_code_matches x JOIN one_waiting o ON o.code_id = x.code_id
   SET x.status = 'rejected', x.waiting_code_id = NULL, x.merged = 'waiting', x.decided_at = NOW(), x.reason = 'A pay code is matched once now. Enter it again if it is still wanted.'
 WHERE x.status = 'waiting' AND CASE WHEN o.by_ippis IS NOT NULL THEN (x.source = 'ippis') <> o.by_ippis WHEN o.waiting = 1 THEN FALSE WHEN o.kinds = 1 THEN x.source = 'ippis' ELSE TRUE END;

INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'payroll_code_matches', LEFT(CONCAT(c.code, ' ', IF(x.source = 'navy', 'Navy Payroll', 'IPPIS')), 100),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'waiting', 'to', 'rejected'), JSON_OBJECT('field', 'reason', 'from', NULL, 'to', x.reason))
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id WHERE x.merged = 'waiting' ORDER BY x.id;

DROP TEMPORARY TABLE one_match;
DROP TEMPORARY TABLE one_waiting;

ALTER TABLE payroll_code_matches
  DROP KEY uq_payroll_matches_waiting,
  DROP KEY uq_payroll_matches_approved,
  ADD UNIQUE KEY uq_payroll_matches_waiting (waiting_code_id),
  ADD UNIQUE KEY uq_payroll_matches_approved (code_id, approved_period);

-- DOWN
-- What was merged comes back, but not for a code somebody has entered anew since. A match entered since goes to the one of the two payroll names (the navy when it does not say).
ALTER TABLE payroll_code_matches
  ADD KEY idx_payroll_matches_code (code_id),
  DROP KEY uq_payroll_matches_waiting,
  DROP KEY uq_payroll_matches_approved;
UPDATE payroll_code_matches x LEFT JOIN (SELECT DISTINCT code_id FROM payroll_code_matches WHERE source IS NULL) s ON s.code_id = x.code_id
   SET x.status = 'approved', x.approved_period = x.from_period WHERE x.merged = 'approved' AND x.status = 'replaced' AND s.code_id IS NULL;
UPDATE payroll_code_matches x LEFT JOIN (SELECT DISTINCT code_id FROM payroll_code_matches WHERE source IS NULL) s ON s.code_id = x.code_id
   SET x.status = 'waiting', x.waiting_code_id = x.code_id, x.decided_at = NULL, x.reason = NULL WHERE x.merged = 'waiting' AND s.code_id IS NULL;
UPDATE payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id SET x.source = IF(c.by_ippis = 1, 'ippis', 'navy') WHERE x.source IS NULL;
ALTER TABLE payroll_code_matches
  DROP COLUMN merged,
  MODIFY COLUMN source ENUM('navy','ippis') NOT NULL,
  ADD UNIQUE KEY uq_payroll_matches_waiting (waiting_code_id, source),
  ADD UNIQUE KEY uq_payroll_matches_approved (code_id, source, approved_period),
  DROP KEY idx_payroll_matches_code;
