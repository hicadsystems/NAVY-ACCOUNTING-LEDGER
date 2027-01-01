-- UP
-- Claim Type: what can be claimed, the calculation it uses (chosen from a list, never told apart by a name or a code), and the fund it is
-- paid from. A Discharge is paid from every fund the member has a balance in, so it names none. A type is entered by one person and
-- approved by another; a change to an approved type waits the same way, one at a time. One type of a calculation in a fund (one_key).
CREATE TABLE claim_types (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(10)  NOT NULL,
  name            VARCHAR(100) NOT NULL,
  calculation     ENUM('navip','dependant','discharge') NOT NULL,
  fund_id         INT UNSIGNED NULL,
  old_code        VARCHAR(10)  NULL COMMENT 'the old system''s fund code, where there was one',
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  version         INT UNSIGNED NOT NULL DEFAULT 1,
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  one_key         VARCHAR(40)  NULL COMMENT 'the calculation and the fund while it is not rejected',
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_types_code (code),
  UNIQUE KEY uq_claim_types_name (name),
  UNIQUE KEY uq_claim_types_one (one_key),
  CONSTRAINT fk_claim_types_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_claim_types_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claim_types_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_claim_types_fund CHECK ((calculation = 'discharge') = (fund_id IS NULL)),
  CONSTRAINT ck_claim_types_two CHECK (status <> 'approved' OR decided_by IS NULL OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Claim Type: what can be claimed and how it is worked out.';

CREATE TABLE claim_type_changes (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  type_id         INT UNSIGNED NOT NULL,
  name            VARCHAR(100) NOT NULL,
  is_active       TINYINT(1)   NOT NULL,
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_type_id INT UNSIGNED NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_type_changes_waiting (waiting_type_id),
  CONSTRAINT fk_claim_type_changes_type FOREIGN KEY (type_id) REFERENCES claim_types (id),
  CONSTRAINT fk_claim_type_changes_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claim_type_changes_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_claim_type_changes_waiting CHECK (waiting_type_id <=> IF(status = 'waiting', type_id, NULL)),
  CONSTRAINT ck_claim_type_changes_two CHECK (status <> 'approved' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='A change to an approved claim type, waiting or decided.';

-- What a type pays, from a month on, approved by a second person and never changed after: a NAVIP type's addition (per cent on the
-- schedule's sum), a Dependant Fund type's amount for one dependant by rank (N1). The old amounts table had one row, overwritten.
CREATE TABLE claim_sets (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  type_id         INT UNSIGNED NOT NULL,
  from_period     CHAR(6)      NOT NULL,
  addition        DECIMAL(7,4) NULL COMMENT 'per cent, of a NAVIP type only',
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_type_id INT UNSIGNED NULL,
  approved_period CHAR(6)      NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_sets_waiting (waiting_type_id),
  UNIQUE KEY uq_claim_sets_approved (type_id, approved_period),
  CONSTRAINT fk_claim_sets_type FOREIGN KEY (type_id) REFERENCES claim_types (id),
  CONSTRAINT fk_claim_sets_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claim_sets_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_claim_sets_waiting CHECK (waiting_type_id <=> IF(status = 'waiting', type_id, NULL)),
  CONSTRAINT ck_claim_sets_approved CHECK (approved_period <=> IF(status = 'approved', from_period, NULL)),
  CONSTRAINT ck_claim_sets_addition CHECK (addition IS NULL OR (addition >= 0 AND addition <= 100)),
  CONSTRAINT ck_claim_sets_two CHECK (status <> 'approved' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What a claim type pays from a month on.';

CREATE TABLE claim_set_amounts (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  set_id     INT UNSIGNED  NOT NULL,
  rank_id    INT UNSIGNED  NOT NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_set_amounts (set_id, rank_id),
  CONSTRAINT fk_claim_set_amounts_set FOREIGN KEY (set_id) REFERENCES claim_sets (id),
  CONSTRAINT fk_claim_set_amounts_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id),
  CONSTRAINT ck_claim_set_amounts CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What one dependant is paid, by rank, in a set.';

-- The accounts a fund pays claims with: its bank, and Claims Paid to Members, the cost of what is paid above the member's own balance.
-- Chosen on Claim Type and approved by a second person; a new choice waits, the one in force stays until it is approved, and is kept.
CREATE TABLE claim_fund_accounts (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id         INT UNSIGNED NOT NULL,
  bank_account_id INT UNSIGNED NOT NULL,
  cost_account_id INT UNSIGNED NOT NULL,
  status          ENUM('waiting','approved','replaced','rejected') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_fund_id INT UNSIGNED NULL,
  current_fund_id INT UNSIGNED NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_fund_accounts_waiting (waiting_fund_id),
  UNIQUE KEY uq_claim_fund_accounts_current (current_fund_id),
  CONSTRAINT fk_claim_fund_accounts_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_claim_fund_accounts_bank FOREIGN KEY (bank_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_claim_fund_accounts_cost FOREIGN KEY (cost_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_claim_fund_accounts_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claim_fund_accounts_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_claim_fund_accounts_waiting CHECK (waiting_fund_id <=> IF(status = 'waiting', fund_id, NULL)),
  CONSTRAINT ck_claim_fund_accounts_current CHECK (current_fund_id <=> IF(status = 'approved', fund_id, NULL)),
  CONSTRAINT ck_claim_fund_accounts_two CHECK (status IN ('waiting', 'rejected') OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The bank and cost accounts a fund pays claims with.';

-- DOWN
DROP TABLE claim_fund_accounts;
DROP TABLE claim_set_amounts;
DROP TABLE claim_sets;
DROP TABLE claim_type_changes;
DROP TABLE claim_types;
