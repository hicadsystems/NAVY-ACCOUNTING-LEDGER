-- UP
-- Opening balances worked out from payroll's history (scripts/import), beside those of a file. A batch of payroll's waits while the accounts
-- office adds what it does not hold (banks, investments, what else is owed); the fund's own balance is what is left, kept up at each change.
--   origin        file: as uploaded, never changed. payroll: it can be added to while it waits, and replaced by newer figures
--   figures_hash  the figures as the load worked them out, so that running it again changes nothing
--   part          of a line: file; or member, unnamed (numbers that are no member's, in one sum), own (the fund's own balance), office
ALTER TABLE opening_balances
  ADD COLUMN origin       ENUM('file','payroll') NOT NULL DEFAULT 'file' AFTER file_name,
  ADD COLUMN figures_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER origin,
  ADD COLUMN version      INT UNSIGNED NOT NULL DEFAULT 1 AFTER status,
  ADD CONSTRAINT ck_opening_balances_origin CHECK ((origin = 'payroll') = (figures_hash IS NOT NULL));

ALTER TABLE opening_balance_lines
  ADD COLUMN part       ENUM('file','member','unnamed','own','office') NOT NULL DEFAULT 'file' AFTER account_id,
  ADD COLUMN entered_by INT UNSIGNED NULL COMMENT 'who added an office line' AFTER part,
  ADD CONSTRAINT fk_opening_lines_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  ADD CONSTRAINT ck_opening_lines_entered CHECK ((part = 'office') = (entered_by IS NOT NULL));

-- Everyone who had a hand in a batch: none of them approves it.
CREATE TABLE opening_hands (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  opening_id INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_opening_hands (opening_id, user_id),
  CONSTRAINT fk_opening_hands_opening FOREIGN KEY (opening_id) REFERENCES opening_balances (id) ON DELETE CASCADE,
  CONSTRAINT fk_opening_hands_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Who entered or changed opening balances that wait.';

-- The running loans behind the members' loan balances of a batch. They go into the loan register when the batch is approved, in the same
-- transaction; until then no page of loans has them, and a batch that is rejected or replaced leaves none.
CREATE TABLE opening_loans (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  opening_id   INT UNSIGNED  NOT NULL,
  member_id    INT UNSIGNED  NOT NULL,
  type_id      INT UNSIGNED  NOT NULL,
  number       VARCHAR(60)   NULL COMMENT 'the old register''s application number, where there is one',
  amount       DECIMAL(19,2) NOT NULL,
  rate         DECIMAL(7,4)  NOT NULL,
  months       SMALLINT UNSIGNED NOT NULL,
  owed         DECIMAL(19,2) NOT NULL,
  effective_on DATE          NOT NULL,
  first_period CHAR(6)       NOT NULL,
  batch        VARCHAR(20)   NOT NULL DEFAULT '',
  remarks      VARCHAR(200)  NOT NULL DEFAULT '',
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_opening_loans_opening (opening_id),
  KEY idx_opening_loans_member (member_id),
  CONSTRAINT fk_opening_loans_opening FOREIGN KEY (opening_id) REFERENCES opening_balances (id) ON DELETE CASCADE,
  CONSTRAINT fk_opening_loans_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_opening_loans_type FOREIGN KEY (type_id) REFERENCES loan_types (id),
  CONSTRAINT ck_opening_loans_owed CHECK (owed > 0 AND amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The loans of opening balances that wait.';

-- DOWN
DROP TABLE opening_loans;
DROP TABLE opening_hands;
ALTER TABLE opening_balance_lines
  DROP CONSTRAINT ck_opening_lines_entered,
  DROP FOREIGN KEY fk_opening_lines_entered,
  DROP COLUMN entered_by,
  DROP COLUMN part;
ALTER TABLE opening_balances
  DROP CONSTRAINT ck_opening_balances_origin,
  DROP COLUMN version,
  DROP COLUMN figures_hash,
  DROP COLUMN origin;
