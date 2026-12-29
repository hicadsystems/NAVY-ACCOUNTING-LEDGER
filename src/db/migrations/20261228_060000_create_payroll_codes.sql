-- UP
-- Payroll's pay codes, and what each is to the ledger. A code is never deleted: one that payroll drops stays.
CREATE TABLE payroll_codes (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(40)  NOT NULL,
  description VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'payroll\'s own; empty for a code met only in lines',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_codes (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Pay codes of payroll.';

-- What a code is for one source from a month on, entered by one person and approved by another. An approved one is
-- never changed; another for the same month takes its place ('replaced'). waiting_code_id and approved_period are only
-- set while the row waits, or stands: one of each code and source waits, and one stands for a month.
CREATE TABLE payroll_code_matches (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code_id         INT UNSIGNED NOT NULL,
  source          ENUM('navy','ippis') NOT NULL,
  from_period     CHAR(6)      NOT NULL,
  goes_to         ENUM('contribution','loan','none') NOT NULL COMMENT 'none: not for the ledger',
  fund_id         INT UNSIGNED NULL,
  status          ENUM('waiting','approved','rejected','replaced') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL COMMENT 'why it was rejected',
  waiting_code_id INT UNSIGNED NULL,
  approved_period CHAR(6)      NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_matches_waiting (waiting_code_id, source),
  UNIQUE KEY uq_payroll_matches_approved (code_id, source, approved_period),
  CONSTRAINT fk_payroll_matches_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id),
  CONSTRAINT fk_payroll_matches_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_payroll_matches_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_matches_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_payroll_matches_fund CHECK ((goes_to = 'none') = (fund_id IS NULL)),
  CONSTRAINT ck_payroll_matches_waiting CHECK (waiting_code_id <=> IF(status = 'waiting', code_id, NULL)),
  CONSTRAINT ck_payroll_matches_approved CHECK (approved_period <=> IF(status = 'approved', from_period, NULL)),
  CONSTRAINT ck_payroll_matches_two CHECK (status NOT IN ('approved', 'replaced') OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What each pay code is to the ledger, from a month on.';

-- DOWN
DROP TABLE payroll_code_matches;
DROP TABLE payroll_codes;
