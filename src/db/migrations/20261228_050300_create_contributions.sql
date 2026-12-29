-- UP
-- What each rank gives a fund each month, from a month on. A set is never changed once approved: new amounts are a new
-- set with a later month, so a past month keeps its amount. approved_period is the month of an approved set and NULL
-- otherwise, so two approved sets never start in one month; one set of a fund waits at a time.
CREATE TABLE contribution_rate_sets (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id         INT UNSIGNED NOT NULL,
  from_period     CHAR(6)      NOT NULL,
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_fund_id INT UNSIGNED NULL,
  approved_period CHAR(6)      NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rate_sets_waiting (waiting_fund_id),
  UNIQUE KEY uq_rate_sets_approved (fund_id, approved_period),
  CONSTRAINT fk_rate_sets_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_rate_sets_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_rate_sets_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_rate_sets_waiting CHECK (waiting_fund_id <=> IF(status = 'waiting', fund_id, NULL)),
  CONSTRAINT ck_rate_sets_approved CHECK (approved_period <=> IF(status = 'approved', from_period, NULL)),
  CONSTRAINT ck_rate_sets_two CHECK (status <> 'approved' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The sets of contribution amounts of a fund.';

CREATE TABLE contribution_rates (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  set_id     INT UNSIGNED  NOT NULL,
  rank_id    INT UNSIGNED  NOT NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_contribution_rates (set_id, rank_id),
  CONSTRAINT fk_contribution_rates_set FOREIGN KEY (set_id) REFERENCES contribution_rate_sets (id),
  CONSTRAINT fk_contribution_rates_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id),
  CONSTRAINT ck_contribution_rates_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The amount of each rank in a set.';

-- What was taken in for a month, by the payroll link: a batch for each source key it posts with, and each member's
-- part. A batch counts while the ledger holds its key: once the entry is reversed the key is free and the money is
-- not received, without anything here being changed.
CREATE TABLE contribution_batches (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id    INT UNSIGNED NOT NULL,
  period     CHAR(6)      NOT NULL COMMENT 'the month the contributions are for',
  class_code VARCHAR(20)  NOT NULL COMMENT 'the payroll class taken in',
  source_key VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_contribution_batches (source_key),
  KEY idx_contribution_batches_month (fund_id, period),
  CONSTRAINT fk_contribution_batches_fund FOREIGN KEY (fund_id) REFERENCES funds (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The months of contributions taken in.';

CREATE TABLE contribution_receipts (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  batch_id   INT UNSIGNED  NOT NULL,
  member_id  INT UNSIGNED  NOT NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_contribution_receipts (batch_id, member_id),
  KEY idx_contribution_receipts_member (member_id),
  CONSTRAINT fk_contribution_receipts_batch FOREIGN KEY (batch_id) REFERENCES contribution_batches (id),
  CONSTRAINT fk_contribution_receipts_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT ck_contribution_receipts CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What came for each member in a batch.';

-- DOWN
DROP TABLE contribution_receipts;
DROP TABLE contribution_batches;
DROP TABLE contribution_rates;
DROP TABLE contribution_rate_sets;
