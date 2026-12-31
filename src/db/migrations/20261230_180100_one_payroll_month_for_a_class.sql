-- UP
-- One payroll month for a class: both of payroll's tables in it, each line with the one it was found in (the owner, 30/12/2026). What was
-- posted before, when Navy Payroll and IPPIS each had its own month, keeps its months (`source` says which), lines and documents as they
-- are, and stands against posting the class's month again until it is reversed. A month not posted yet is only a copy: it is discarded and
-- taken in again.

-- what the way back put aside of months that already were one (empty, but for a database that went back and comes forward again)
CREATE TABLE IF NOT EXISTS payroll_kept_months (month_id INT UNSIGNED NOT NULL PRIMARY KEY, ippis_lines INT UNSIGNED NOT NULL, ippis_total DECIMAL(21,4) NOT NULL, no_ippis TINYINT(1) NOT NULL, added_by INT UNSIGNED NULL, added_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';
CREATE TABLE IF NOT EXISTS payroll_kept_lines (line_id INT UNSIGNED NOT NULL PRIMARY KEY, source ENUM('navy','ippis') NOT NULL, state VARCHAR(20) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';
CREATE TABLE IF NOT EXISTS payroll_kept_codes (month_id INT UNSIGNED NOT NULL, code_id INT UNSIGNED NOT NULL, source ENUM('navy','ippis') NOT NULL, by_ippis TINYINT(1) NULL, active TINYINT(1) NULL, line_count INT UNSIGNED NOT NULL, amount DECIMAL(21,4) NOT NULL, PRIMARY KEY (month_id, code_id, source)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';

-- months being checked or waiting go; they are taken in again
INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'DELETE', 'payroll_months', LEFT(CONCAT(IF(m.source = 'navy', 'Navy Payroll', 'IPPIS'), ', ', c.name, ', ', m.period), 100),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', m.status, 'to', NULL), JSON_OBJECT('field', 'lines', 'from', m.line_count, 'to', NULL), JSON_OBJECT('field', 'total', 'from', CAST(m.line_total AS CHAR), 'to', NULL),
                  JSON_OBJECT('field', 'reason', 'from', NULL, 'to', 'A class has one payroll month now, so it is taken in again'))
  FROM payroll_months m JOIN payroll_classes c ON c.code = m.class_code WHERE m.status IN ('checking', 'waiting') ORDER BY m.id;
DELETE d FROM payroll_differences d JOIN payroll_months m ON m.id = d.month_id WHERE m.status IN ('checking', 'waiting');
DELETE k FROM payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id WHERE m.status IN ('checking', 'waiting');
DELETE l FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id WHERE m.status IN ('checking', 'waiting');
DELETE FROM payroll_months WHERE status IN ('checking', 'waiting');

-- a supplement that waits is of a month kept as it was: nothing more is posted to it
INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'payroll_months', LEFT(CONCAT(IF(m.source = 'navy', 'Navy Payroll', 'IPPIS'), ', ', c.name, ', ', m.period), 100),
       JSON_ARRAY(JSON_OBJECT('field', CONCAT('supplement ', s.number), 'from', 'waiting', 'to', 'rejected'), JSON_OBJECT('field', 'reason', 'from', NULL, 'to', 'A class has one payroll month now. Reverse this one and take the month in again.'))
  FROM payroll_supplements s JOIN payroll_months m ON m.id = s.month_id JOIN payroll_classes c ON c.code = m.class_code
 WHERE s.status = 'waiting' AND m.id NOT IN (SELECT month_id FROM payroll_kept_months) ORDER BY s.id;
UPDATE payroll_supplements SET status = 'rejected', waiting_month_id = NULL, decided_at = NOW(), reason = 'A class has one payroll month now. Reverse this one and take the month in again.'
 WHERE status = 'waiting' AND month_id NOT IN (SELECT month_id FROM payroll_kept_months);

ALTER TABLE payroll_months
  DROP CONSTRAINT ck_payroll_months_live,
  MODIFY COLUMN source ENUM('navy','ippis') NULL COMMENT 'NULL: the class\'s one month. navy, ippis: of before 30/12/2026, when each had its own',
  MODIFY COLUMN live TINYINT NULL DEFAULT 1 COMMENT '1, or 2 for an old IPPIS month beside the old Navy one; NULL once reversed',
  ADD COLUMN ippis_lines INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'of the lines, those of the IPPIS table' AFTER line_total,
  ADD COLUMN ippis_total DECIMAL(21,4) NOT NULL DEFAULT 0 AFTER ippis_lines,
  ADD COLUMN no_ippis TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'taken in although codes of the ledger come from IPPIS and it had no line' AFTER ippis_total,
  ADD COLUMN added_by INT UNSIGNED NULL COMMENT 'who took in lines that came after it was posted' AFTER reject_reason,
  ADD COLUMN added_at DATETIME NULL AFTER added_by,
  ADD CONSTRAINT fk_payroll_months_added FOREIGN KEY (added_by) REFERENCES users (id);
UPDATE payroll_months SET ippis_lines = line_count, ippis_total = line_total, updated_at = updated_at WHERE source = 'ippis';
UPDATE payroll_months m JOIN payroll_kept_months k ON k.month_id = m.id
   SET m.source = NULL, m.ippis_lines = k.ippis_lines, m.ippis_total = k.ippis_total, m.no_ippis = k.no_ippis, m.added_by = k.added_by, m.added_at = k.added_at, m.updated_at = m.updated_at;
UPDATE payroll_months m JOIN payroll_months n ON n.period = m.period AND n.class_code = m.class_code AND n.live = 1 AND n.id <> m.id SET m.live = 2, m.updated_at = m.updated_at WHERE m.source = 'ippis' AND m.live = 1;
ALTER TABLE payroll_months
  DROP KEY uq_payroll_months_live,
  ADD UNIQUE KEY uq_payroll_months_live (period, class_code, live),
  ADD CONSTRAINT ck_payroll_months_live CHECK ((status = 'reversed') = (live IS NULL) AND (live IS NULL OR live = 1 OR (live = 2 AND source <=> 'ippis')));

-- each line with the table it was found in, and two more reasons to hold one out
ALTER TABLE payroll_lines
  ADD COLUMN source ENUM('navy','ippis') NOT NULL DEFAULT 'navy' COMMENT 'which of payroll\'s two tables it was found in' AFTER month_id,
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction','not-paid','other-side','side-missing') NOT NULL DEFAULT 'new',
  DROP KEY idx_payroll_lines_sums,
  ADD KEY idx_payroll_lines_sums (month_id, state, fund_id, posting_id, source, amount);
UPDATE payroll_lines l JOIN payroll_months m ON m.id = l.month_id SET l.source = 'ippis', l.updated_at = l.updated_at WHERE m.source = 'ippis';
UPDATE payroll_lines l JOIN payroll_kept_lines k ON k.line_id = l.id SET l.source = k.source, l.state = IF(l.state = 'not-ours', k.state, l.state), l.updated_at = l.updated_at;
ALTER TABLE payroll_lines ALTER COLUMN source DROP DEFAULT;

ALTER TABLE payroll_month_codes
  ADD COLUMN source ENUM('navy','ippis') NOT NULL DEFAULT 'navy' COMMENT 'which of payroll\'s two tables' AFTER code_id,
  ADD COLUMN by_ippis TINYINT(1) NULL COMMENT 'whether the class\'s own list said Yes to IPPIS when the month was taken in; NULL: a month of before 30/12/2026' AFTER source,
  ADD COLUMN active TINYINT(1) NULL COMMENT 'whether the code was in use in payroll at that moment: a fact, and nothing rests on it. NULL: not known' AFTER by_ippis,
  DROP KEY uq_payroll_month_codes,
  ADD UNIQUE KEY uq_payroll_month_codes (month_id, code_id, source);
UPDATE payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id SET k.source = 'ippis', k.updated_at = k.updated_at WHERE m.source = 'ippis';
DELETE c FROM payroll_month_codes c JOIN payroll_kept_months k ON k.month_id = c.month_id;
INSERT INTO payroll_month_codes (month_id, code_id, source, by_ippis, active, line_count, amount) SELECT k.month_id, k.code_id, k.source, k.by_ippis, k.active, k.line_count, k.amount FROM payroll_kept_codes k JOIN payroll_months m ON m.id = k.month_id;
ALTER TABLE payroll_month_codes ALTER COLUMN source DROP DEFAULT;

-- what stands posted: once for a member, a month and a code, whichever table it came from
ALTER TABLE payroll_posted
  MODIFY COLUMN source ENUM('navy','ippis') NOT NULL COMMENT 'which of payroll\'s two tables it came from',
  ADD COLUMN place TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 stands against another. 1 and up: the same deduction posted once more before the two were one, or under two records of a member' AFTER code_id;
UPDATE payroll_posted p JOIN payroll_posted n ON n.member_id = p.member_id AND n.period = p.period AND n.code_id = p.code_id AND n.source = 'navy' SET p.place = 1, p.updated_at = p.updated_at WHERE p.source = 'ippis';
ALTER TABLE payroll_posted
  DROP KEY uq_payroll_posted,
  ADD UNIQUE KEY uq_payroll_posted (member_id, period, code_id, place);

ALTER TABLE payroll_differences
  ADD COLUMN was_source ENUM('navy','ippis') NULL COMMENT 'which of payroll\'s two tables it came from' AFTER was,
  ADD COLUMN now_source ENUM('navy','ippis') NULL COMMENT 'which one it comes from now' AFTER is_now;
UPDATE payroll_differences d JOIN payroll_months m ON m.id = d.month_id
   SET d.was_source = IF(d.was IS NULL, NULL, COALESCE(m.source, 'navy')), d.now_source = IF(d.is_now IS NULL, NULL, COALESCE(m.source, 'navy')), d.updated_at = d.updated_at;

-- what payroll had when it was looked at: one row for a class
ALTER TABLE payroll_seen
  ADD COLUMN navy_lines INT UNSIGNED NULL AFTER published_at,
  ADD COLUMN navy_total DECIMAL(21,4) NULL AFTER navy_lines,
  ADD COLUMN ippis_lines INT UNSIGNED NULL AFTER navy_total,
  ADD COLUMN ippis_total DECIMAL(21,4) NULL AFTER ippis_lines;
UPDATE payroll_seen SET navy_lines = line_count, navy_total = line_total, updated_at = updated_at WHERE source = 'navy';
UPDATE payroll_seen n JOIN payroll_seen i ON i.period = n.period AND i.class_code = n.class_code AND i.source = 'ippis'
   SET n.ippis_lines = i.line_count, n.ippis_total = i.line_total, n.updated_at = n.updated_at,
       n.reason = CASE WHEN n.state IN ('not-published', 'not-ready') THEN n.reason WHEN i.state IN ('not-published', 'not-ready') OR (n.state = 'none' AND i.state = 'ready') THEN i.reason ELSE n.reason END,
       n.state = CASE WHEN 'not-published' IN (n.state, i.state) THEN 'not-published' WHEN 'not-ready' IN (n.state, i.state) THEN 'not-ready' WHEN 'ready' IN (n.state, i.state) THEN 'ready' ELSE 'none' END
 WHERE n.source = 'navy';
DELETE i FROM payroll_seen i JOIN (SELECT period, class_code FROM payroll_seen WHERE source = 'navy') n ON n.period = i.period AND n.class_code = i.class_code WHERE i.source = 'ippis';
UPDATE payroll_seen SET ippis_lines = line_count, ippis_total = line_total, updated_at = updated_at WHERE source = 'ippis';
ALTER TABLE payroll_seen
  DROP KEY uq_payroll_seen,
  DROP COLUMN source,
  DROP COLUMN line_count,
  DROP COLUMN line_total,
  ADD UNIQUE KEY uq_payroll_seen (period, class_code);

-- the class's own Yes or No for each code, and what each code had, when payroll was last looked at. Nothing is posted from here
CREATE TABLE payroll_class_codes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  class_code VARCHAR(20)  NOT NULL,
  code_id    INT UNSIGNED NOT NULL,
  by_ippis   TINYINT(1)   NOT NULL COMMENT 'only Yes is 1',
  active     TINYINT(1)   NULL COMMENT 'whether it is in use in the class now; NULL: this system may not read it',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_class_codes (class_code, code_id),
  CONSTRAINT fk_payroll_class_codes_class FOREIGN KEY (class_code) REFERENCES payroll_classes (code),
  CONSTRAINT fk_payroll_class_codes_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Whether a class\'s pay code comes from IPPIS and is in use, as payroll last said.';
ALTER TABLE payroll_codes ADD COLUMN active TINYINT(1) NULL COMMENT 'in use in a class of payroll when it was last looked at; NULL: not known yet' AFTER by_ippis;
CREATE TABLE payroll_seen_codes (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  seen_id    INT UNSIGNED  NOT NULL,
  code_id    INT UNSIGNED  NOT NULL,
  source     ENUM('navy','ippis') NOT NULL,
  line_count INT UNSIGNED  NOT NULL,
  amount     DECIMAL(21,4) NOT NULL COMMENT 'without the lines of people payroll paid nothing',
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_seen_codes (seen_id, code_id, source),
  CONSTRAINT fk_payroll_seen_codes_seen FOREIGN KEY (seen_id) REFERENCES payroll_seen (id) ON DELETE CASCADE,
  CONSTRAINT fk_payroll_seen_codes_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What each pay code had when payroll was last looked at.';

DROP TABLE payroll_kept_codes;
DROP TABLE payroll_kept_lines;
DROP TABLE payroll_kept_months;

-- DOWN
-- A month that is one becomes a Navy month here, with all its lines and documents; what only the one month knows is put aside, so that
-- coming forward again gives it back. What it took from IPPIS stays posted as IPPIS, so the old way cannot post it again. One that is not posted goes.
CREATE TABLE payroll_kept_months (month_id INT UNSIGNED NOT NULL PRIMARY KEY, ippis_lines INT UNSIGNED NOT NULL, ippis_total DECIMAL(21,4) NOT NULL, no_ippis TINYINT(1) NOT NULL, added_by INT UNSIGNED NULL, added_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';
CREATE TABLE payroll_kept_lines (line_id INT UNSIGNED NOT NULL PRIMARY KEY, source ENUM('navy','ippis') NOT NULL, state VARCHAR(20) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';
CREATE TABLE payroll_kept_codes (month_id INT UNSIGNED NOT NULL, code_id INT UNSIGNED NOT NULL, source ENUM('navy','ippis') NOT NULL, by_ippis TINYINT(1) NULL, active TINYINT(1) NULL, line_count INT UNSIGNED NOT NULL, amount DECIMAL(21,4) NOT NULL, PRIMARY KEY (month_id, code_id, source)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Put aside by the way back.';

INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'DELETE', 'payroll_months', LEFT(CONCAT(c.name, ', ', m.period), 100), JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', m.status, 'to', NULL), JSON_OBJECT('field', 'lines', 'from', m.line_count, 'to', NULL))
  FROM payroll_months m JOIN payroll_classes c ON c.code = m.class_code WHERE m.status IN ('checking', 'waiting') ORDER BY m.id;
DELETE d FROM payroll_differences d JOIN payroll_months m ON m.id = d.month_id WHERE m.status IN ('checking', 'waiting');
DELETE k FROM payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id WHERE m.status IN ('checking', 'waiting');
DELETE l FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id WHERE m.status IN ('checking', 'waiting');
DELETE FROM payroll_months WHERE status IN ('checking', 'waiting');

INSERT INTO payroll_kept_months SELECT id, ippis_lines, ippis_total, no_ippis, added_by, added_at FROM payroll_months WHERE source IS NULL;
INSERT INTO payroll_kept_lines SELECT l.id, l.source, l.state FROM payroll_lines l JOIN payroll_months m ON m.id = l.month_id WHERE m.source IS NULL AND (l.source = 'ippis' OR l.state IN ('other-side', 'side-missing'));
INSERT INTO payroll_kept_codes SELECT k.month_id, k.code_id, k.source, k.by_ippis, k.active, k.line_count, k.amount FROM payroll_month_codes k JOIN payroll_months m ON m.id = k.month_id WHERE m.source IS NULL;

DROP TABLE payroll_seen_codes;
DROP TABLE payroll_class_codes;
ALTER TABLE payroll_codes DROP COLUMN active;

ALTER TABLE payroll_seen
  ADD COLUMN source ENUM('navy','ippis') NOT NULL DEFAULT 'navy' AFTER id,
  ADD COLUMN line_count INT UNSIGNED NULL AFTER published_at,
  ADD COLUMN line_total DECIMAL(21,4) NULL AFTER line_count,
  DROP KEY uq_payroll_seen,
  ADD UNIQUE KEY uq_payroll_seen (period, class_code, source);
INSERT INTO payroll_seen (source, class_code, period, state, reason, published_at, line_count, line_total, seen_at)
  SELECT 'ippis', class_code, period, CASE WHEN state NOT IN ('ready', 'none') THEN state WHEN COALESCE(ippis_lines, 0) > 0 THEN 'ready' ELSE 'none' END,
         CASE WHEN state NOT IN ('ready', 'none') THEN reason WHEN COALESCE(ippis_lines, 0) > 0 THEN '' ELSE 'Payroll has no line for this class in this month.' END, published_at, ippis_lines, ippis_total, seen_at FROM payroll_seen WHERE source = 'navy';
UPDATE payroll_seen SET line_count = navy_lines, line_total = navy_total, updated_at = updated_at,
       reason = CASE WHEN state NOT IN ('ready', 'none') THEN reason WHEN COALESCE(navy_lines, 0) > 0 THEN '' ELSE 'Payroll has no line for this class in this month.' END,
       state = CASE WHEN state NOT IN ('ready', 'none') THEN state WHEN COALESCE(navy_lines, 0) > 0 THEN 'ready' ELSE 'none' END WHERE source = 'navy';
ALTER TABLE payroll_seen
  ALTER COLUMN source DROP DEFAULT,
  DROP COLUMN navy_lines, DROP COLUMN navy_total, DROP COLUMN ippis_lines, DROP COLUMN ippis_total;

ALTER TABLE payroll_differences DROP COLUMN was_source, DROP COLUMN now_source;

-- two rows of one deduction and table become one
UPDATE payroll_posted p JOIN (SELECT MIN(id) AS id, SUM(amount) AS amount FROM payroll_posted GROUP BY member_id, period, source, code_id HAVING COUNT(*) > 1) t ON t.id = p.id SET p.amount = t.amount, p.updated_at = p.updated_at;
DELETE p FROM payroll_posted p JOIN (SELECT member_id, period, source, code_id, MIN(id) AS id FROM payroll_posted GROUP BY member_id, period, source, code_id) t ON t.member_id = p.member_id AND t.period = p.period AND t.source = p.source AND t.code_id = p.code_id AND t.id <> p.id;
ALTER TABLE payroll_posted
  DROP KEY uq_payroll_posted,
  DROP COLUMN place,
  MODIFY COLUMN source ENUM('navy','ippis') NOT NULL,
  ADD UNIQUE KEY uq_payroll_posted (member_id, period, source, code_id);

CREATE TEMPORARY TABLE summed_codes AS SELECT month_id, code_id, SUM(line_count) AS line_count, SUM(amount) AS amount FROM payroll_kept_codes GROUP BY month_id, code_id;
DELETE c FROM payroll_month_codes c JOIN payroll_kept_months k ON k.month_id = c.month_id;
ALTER TABLE payroll_month_codes
  DROP KEY uq_payroll_month_codes,
  DROP COLUMN source,
  DROP COLUMN by_ippis,
  DROP COLUMN active,
  ADD UNIQUE KEY uq_payroll_month_codes (month_id, code_id);
INSERT INTO payroll_month_codes (month_id, code_id, line_count, amount) SELECT month_id, code_id, line_count, amount FROM summed_codes;
DROP TEMPORARY TABLE summed_codes;

UPDATE payroll_lines SET state = 'not-ours', updated_at = updated_at WHERE state IN ('other-side', 'side-missing');
ALTER TABLE payroll_lines
  DROP KEY idx_payroll_lines_sums,
  DROP COLUMN source,
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction','not-paid') NOT NULL DEFAULT 'new',
  ADD KEY idx_payroll_lines_sums (month_id, state, fund_id, posting_id, amount);

ALTER TABLE payroll_months DROP CONSTRAINT ck_payroll_months_live;
UPDATE payroll_months SET source = 'navy', updated_at = updated_at WHERE source IS NULL;
ALTER TABLE payroll_months
  DROP KEY uq_payroll_months_live,
  ADD UNIQUE KEY uq_payroll_months_live (period, class_code, source, live);
UPDATE payroll_months SET live = 1, updated_at = updated_at WHERE live = 2;
ALTER TABLE payroll_months
  DROP FOREIGN KEY fk_payroll_months_added,
  DROP COLUMN added_by, DROP COLUMN added_at, DROP COLUMN no_ippis, DROP COLUMN ippis_total, DROP COLUMN ippis_lines,
  MODIFY COLUMN live TINYINT NULL DEFAULT 1,
  MODIFY COLUMN source ENUM('navy','ippis') NOT NULL,
  ADD CONSTRAINT ck_payroll_months_live CHECK (live <=> IF(status = 'reversed', NULL, 1));
