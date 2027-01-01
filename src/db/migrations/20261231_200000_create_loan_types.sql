-- UP
-- What may be borrowed: the loan types, the rate of each from a date, and the most each rank may borrow. Nobody changes any of
-- them alone: a change is entered by one person and approved by another, and what was in force before stays to be read.
CREATE TABLE loan_types (
  id         INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  code       VARCHAR(6)        NOT NULL,
  name       VARCHAR(100)      NOT NULL,
  fund_id    INT UNSIGNED      NOT NULL COMMENT 'the fund that lends: its loan, bank and interest accounts are what a loan posts to',
  months     SMALLINT UNSIGNED NOT NULL COMMENT 'the tenure. A loan already entered keeps its own',
  pay_codes  VARCHAR(200)      NOT NULL DEFAULT '' COMMENT 'the pay codes that name this type, with commas: what they bring goes to its loans first',
  is_active  TINYINT(1)        NOT NULL DEFAULT 1,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_types_code (code),
  KEY idx_loan_types_fund (fund_id),
  CONSTRAINT fk_loan_types_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT ck_loan_types_months CHECK (months BETWEEN 1 AND 360)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Loan types.';

-- a new type, or what a type is to become. waiting_code is only set while it waits: one change of a type at a time
CREATE TABLE loan_type_changes (
  id           INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  type_id      INT UNSIGNED      NULL COMMENT 'NULL: a new type, until it is approved',
  code         VARCHAR(6)        NOT NULL,
  name         VARCHAR(100)      NOT NULL,
  fund_id      INT UNSIGNED      NOT NULL,
  months       SMALLINT UNSIGNED NOT NULL,
  pay_codes    VARCHAR(200)      NOT NULL DEFAULT '',
  is_active    TINYINT(1)        NOT NULL DEFAULT 1,
  status       ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by   INT UNSIGNED      NOT NULL,
  entered_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by   INT UNSIGNED      NULL,
  decided_at   DATETIME          NULL,
  reason       VARCHAR(255)      NULL,
  waiting_code VARCHAR(6)        NULL,
  created_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by   INT UNSIGNED      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_type_changes_waiting (waiting_code),
  KEY idx_loan_type_changes_type (type_id, id),
  CONSTRAINT fk_loan_type_changes_type FOREIGN KEY (type_id) REFERENCES loan_types (id),
  CONSTRAINT fk_loan_type_changes_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_loan_type_changes_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_loan_type_changes_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_loan_type_changes_waiting CHECK (waiting_code <=> IF(status = 'waiting', code, NULL)),
  CONSTRAINT ck_loan_type_changes_two CHECK (status <> 'approved' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='New loan types and changes to them, by two people.';

-- The rate from its review date until a later one. An approved one is never changed. approved_from is set on an approved one only,
-- so a type never has two rates from one day; one review of a type waits at a time.
CREATE TABLE loan_rates (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  type_id         INT UNSIGNED NOT NULL,
  from_date       DATE         NOT NULL COMMENT 'the review date: a loan takes the rate in force on its effective date',
  rate            DECIMAL(7,4) NOT NULL COMMENT 'per cent of the amount, charged once whatever the months',
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_type_id INT UNSIGNED NULL,
  approved_from   DATE         NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_rates_waiting (waiting_type_id),
  UNIQUE KEY uq_loan_rates_approved (type_id, approved_from),
  CONSTRAINT fk_loan_rates_type FOREIGN KEY (type_id) REFERENCES loan_types (id),
  CONSTRAINT fk_loan_rates_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_loan_rates_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_loan_rates_rate CHECK (rate >= 0 AND rate < 100),
  CONSTRAINT ck_loan_rates_waiting CHECK (waiting_type_id <=> IF(status = 'waiting', type_id, NULL)),
  CONSTRAINT ck_loan_rates_approved CHECK (approved_from <=> IF(status = 'approved', from_date, NULL)),
  CONSTRAINT ck_loan_rates_two CHECK (status <> 'approved' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The rate of a loan type, from a date.';

-- Loan Per Rank: a whole set at a time, a limit for each rank of the Rank table. current_type_id is on the one in force.
CREATE TABLE loan_limit_sets (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  type_id         INT UNSIGNED NOT NULL,
  status          ENUM('waiting','approved','rejected','replaced') NOT NULL DEFAULT 'waiting',
  entered_by      INT UNSIGNED NOT NULL,
  entered_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_type_id INT UNSIGNED NULL,
  current_type_id INT UNSIGNED NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_limit_sets_waiting (waiting_type_id),
  UNIQUE KEY uq_loan_limit_sets_current (current_type_id),
  KEY idx_loan_limit_sets_type (type_id, id),
  CONSTRAINT fk_loan_limit_sets_type FOREIGN KEY (type_id) REFERENCES loan_types (id),
  CONSTRAINT fk_loan_limit_sets_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_loan_limit_sets_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_loan_limit_sets_waiting CHECK (waiting_type_id <=> IF(status = 'waiting', type_id, NULL)),
  CONSTRAINT ck_loan_limit_sets_current CHECK (current_type_id <=> IF(status = 'approved', type_id, NULL)),
  CONSTRAINT ck_loan_limit_sets_two CHECK (status NOT IN ('approved', 'replaced') OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The sets of limits of a loan type.';

CREATE TABLE loan_limits (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  set_id     INT UNSIGNED  NOT NULL,
  rank_id    INT UNSIGNED  NOT NULL,
  amount     DECIMAL(19,2) NOT NULL COMMENT '0: this rank may not borrow',
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_limits (set_id, rank_id),
  CONSTRAINT fk_loan_limits_set FOREIGN KEY (set_id) REFERENCES loan_limit_sets (id),
  CONSTRAINT fk_loan_limits_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id),
  CONSTRAINT ck_loan_limits_amount CHECK (amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The most a rank may borrow.';

-- DOWN
DROP TABLE loan_limits;
DROP TABLE loan_limit_sets;
DROP TABLE loan_rates;
DROP TABLE loan_type_changes;
DROP TABLE loan_types;
