-- UP
-- A pay code is matched once, not once for the navy's payroll and once for IPPIS (the owner, 30/12/2026). Where the two said the same the
-- earliest stays. Where they differed the one stays that payroll names: IPPIS's when payroll says Yes to IPPIS for the code, and the navy's in every
-- other case (the owner, 31/12/2026). What does not stay is kept as history. Each change is in the audit trail.
ALTER TABLE payroll_code_matches
  MODIFY COLUMN source ENUM('navy','ippis') NULL COMMENT 'which of the two it was entered for, while each had its own; NULL since 30/12/2026',
  ADD COLUMN merged ENUM('approved','waiting') NULL COMMENT 'what it was until the two became one' AFTER approved_period;

-- the codes both have something approved for: `is_ippis` is whose word stays
CREATE TEMPORARY TABLE one_match AS
SELECT x.code_id, c.by_ippis <=> 1 AS is_ippis, COUNT(DISTINCT x.goes_to, COALESCE(x.fund_id, 0)) AS kinds
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id WHERE x.status = 'approved' GROUP BY x.code_id, c.by_ippis HAVING COUNT(DISTINCT x.source) = 2;

UPDATE payroll_code_matches x
  JOIN one_match o ON o.code_id = x.code_id
  JOIN (SELECT m.id, ROW_NUMBER() OVER (PARTITION BY m.code_id ORDER BY m.from_period, IF(c.by_ippis = 1, m.source = 'navy', m.source = 'ippis'), m.id) AS n
          FROM payroll_code_matches m JOIN payroll_codes c ON c.id = m.code_id WHERE m.status = 'approved') r ON r.id = x.id
   SET x.status = 'replaced', x.approved_period = NULL, x.merged = 'approved'
 WHERE x.status = 'approved' AND IF(o.kinds = 1, r.n > 1, (x.source = 'ippis') <> o.is_ippis);

INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'payroll_code_matches', LEFT(CONCAT(c.code, ' ', IF(x.source = 'navy', 'Navy Payroll', 'IPPIS')), 100),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'approved', 'to', 'replaced'),
                  JSON_OBJECT('field', 'reason', 'from', NULL, 'to', IF(o.kinds = 1, 'A pay code is matched once now, and both said the same',
                    CONCAT('A pay code is matched once now, and this one comes from ', IF(o.is_ippis, 'IPPIS', 'the navy')))))
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id JOIN one_match o ON o.code_id = x.code_id WHERE x.merged = 'approved' ORDER BY x.id;

-- one waits for a code: the one entered for where the code does not come from is turned down
UPDATE payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id
   SET x.status = 'rejected', x.waiting_code_id = NULL, x.merged = 'waiting', x.decided_at = NOW(), x.reason = 'A pay code is matched once now. Enter it again if it is still wanted.'
 WHERE x.status = 'waiting' AND (x.source = 'ippis') <> (c.by_ippis <=> 1);

INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'payroll_code_matches', LEFT(CONCAT(c.code, ' ', IF(x.source = 'navy', 'Navy Payroll', 'IPPIS')), 100),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'waiting', 'to', 'rejected'), JSON_OBJECT('field', 'reason', 'from', NULL, 'to', x.reason))
  FROM payroll_code_matches x JOIN payroll_codes c ON c.id = x.code_id WHERE x.merged = 'waiting' ORDER BY x.id;

DROP TEMPORARY TABLE one_match;

ALTER TABLE payroll_code_matches
  DROP KEY uq_payroll_matches_waiting,
  DROP KEY uq_payroll_matches_approved,
  ADD UNIQUE KEY uq_payroll_matches_waiting (waiting_code_id),
  ADD UNIQUE KEY uq_payroll_matches_approved (code_id, approved_period);

-- DOWN
-- What was merged comes back, but not for a code somebody has entered anew since. A match entered since goes to the one of the two payroll names (the navy unless it says Yes to IPPIS).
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
