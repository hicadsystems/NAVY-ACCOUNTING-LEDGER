-- UP
-- How a fund collects its contributions, from a year on (the owner, 31/12/2026: contributions.rules.js, "And how often a fund collects").
-- No row here is every month, so a fund that exists stays as it was until a person changes it on Fund Type.
CREATE TABLE fund_collections (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  fund_id     INT UNSIGNED      NOT NULL,
  from_year   SMALLINT UNSIGNED NOT NULL COMMENT 'the first year it applies to, until a later row',
  how         ENUM('month','year') NOT NULL COMMENT 'due every month, or once in the year',
  usual_month TINYINT UNSIGNED  NULL COMMENT 'once a year: the month it is usually expected from, 1 to 12. Decides what is said, never what is due',
  created_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fund_collections (fund_id, from_year),
  CONSTRAINT fk_fund_collections_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT ck_fund_collections_month CHECK ((how = 'year') = (usual_month IS NOT NULL) AND (usual_month IS NULL OR usual_month BETWEEN 1 AND 12))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='How a fund collects its contributions, from a year on.';

-- a match says whether a contribution code is arrears. Nobody has said it of the ones there are
ALTER TABLE payroll_code_matches
  ADD COLUMN arrears TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'a contribution of an earlier time: posted, and settles nothing' AFTER fund_id,
  ADD CONSTRAINT ck_payroll_matches_arrears CHECK (arrears = 0 OR goes_to = 'contribution');

-- what came as arrears is a batch of its own beside the other of the same posting, so no sum of contributions takes it in unasked
ALTER TABLE contribution_batches
  ADD COLUMN arrears TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'the arrears of its posting' AFTER class_code,
  DROP KEY uq_contribution_batches,
  ADD UNIQUE KEY uq_contribution_batches (source_key, arrears);

-- a month is worked out from what whole batches brought, and once a year from those of a whole year and of the collection before: read from the key alone
ALTER TABLE contribution_receipts
  ADD KEY idx_contribution_receipts_batch (batch_id, member_id, amount);

-- DOWN
ALTER TABLE contribution_receipts
  DROP KEY idx_contribution_receipts_batch;

-- the arrears of a posting go back into its one batch, so that what came for each member still adds up to what was posted
INSERT INTO contribution_receipts (batch_id, member_id, amount)
SELECT o.id, r.member_id, r.amount FROM contribution_batches a JOIN contribution_batches o ON o.source_key = a.source_key AND o.arrears = 0
  JOIN contribution_receipts r ON r.batch_id = a.id WHERE a.arrears = 1
ON DUPLICATE KEY UPDATE amount = contribution_receipts.amount + r.amount;
DELETE r FROM contribution_receipts r JOIN contribution_batches a ON a.id = r.batch_id AND a.arrears = 1 JOIN contribution_batches o ON o.source_key = a.source_key AND o.arrears = 0;
DELETE a FROM contribution_batches a JOIN contribution_batches o ON o.source_key = a.source_key AND o.arrears = 0 WHERE a.arrears = 1;
ALTER TABLE contribution_batches
  DROP KEY uq_contribution_batches,
  DROP COLUMN arrears,
  ADD UNIQUE KEY uq_contribution_batches (source_key);

ALTER TABLE payroll_code_matches
  DROP CONSTRAINT ck_payroll_matches_arrears,
  DROP COLUMN arrears;

DROP TABLE fund_collections;
