-- UP
-- Funds, the accounts postings go to, each fund's months and its interest rates.
CREATE TABLE funds (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code       CHAR(3)      NOT NULL,
  name       VARCHAR(100) NOT NULL,
  started_on DATE         NOT NULL,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_funds_code (code),
  UNIQUE KEY uq_funds_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Funds: each with its own books and open month.';

-- An ordinary account has a serial under its main account, and its code (MMMM-NNNN) never changes. A member's account
-- hangs on a fund's control main account and is found by the member's id, never by a service number, which can change;
-- member_id gets its foreign key with the members table.
CREATE TABLE accounts (
  id         INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  main_id    INT UNSIGNED      NOT NULL,
  serial     SMALLINT UNSIGNED NULL,
  code       CHAR(9)           NULL,
  name       VARCHAR(150)      NULL,
  fund_id    INT UNSIGNED      NULL COMMENT 'member accounts only: the fund whose account it is',
  member_id  INT UNSIGNED      NULL,
  is_active  TINYINT(1)        NOT NULL DEFAULT 1,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_code (code),
  UNIQUE KEY uq_accounts_serial (main_id, serial),
  UNIQUE KEY uq_accounts_member (fund_id, main_id, member_id),
  KEY idx_accounts_member (member_id),
  CONSTRAINT fk_accounts_main FOREIGN KEY (main_id) REFERENCES main_accounts (id),
  CONSTRAINT fk_accounts_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT ck_accounts_shape CHECK (
    (member_id IS NULL AND fund_id IS NULL AND serial IS NOT NULL AND code IS NOT NULL AND name IS NOT NULL)
    OR (member_id IS NOT NULL AND fund_id IS NOT NULL AND serial IS NULL AND code IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Accounts postings go to.';

-- The accounts a fund names. A control main account (contributions or loans) belongs to one fund.
ALTER TABLE funds
  ADD COLUMN contribution_main_id INT UNSIGNED NULL AFTER started_on,
  ADD COLUMN loan_main_id         INT UNSIGNED NULL AFTER contribution_main_id,
  ADD COLUMN bank_account_id      INT UNSIGNED NOT NULL AFTER loan_main_id,
  ADD COLUMN trustee_account_id   INT UNSIGNED NOT NULL AFTER bank_account_id,
  ADD COLUMN income_account_id    INT UNSIGNED NOT NULL AFTER trustee_account_id,
  ADD COLUMN interest_account_id  INT UNSIGNED NOT NULL AFTER income_account_id,
  ADD COLUMN surplus_account_id   INT UNSIGNED NOT NULL AFTER interest_account_id,
  ADD UNIQUE KEY uq_funds_contribution (contribution_main_id),
  ADD UNIQUE KEY uq_funds_loan (loan_main_id),
  ADD CONSTRAINT fk_funds_contribution FOREIGN KEY (contribution_main_id) REFERENCES main_accounts (id),
  ADD CONSTRAINT fk_funds_loan FOREIGN KEY (loan_main_id) REFERENCES main_accounts (id),
  ADD CONSTRAINT fk_funds_bank FOREIGN KEY (bank_account_id) REFERENCES accounts (id),
  ADD CONSTRAINT fk_funds_trustee FOREIGN KEY (trustee_account_id) REFERENCES accounts (id),
  ADD CONSTRAINT fk_funds_income FOREIGN KEY (income_account_id) REFERENCES accounts (id),
  ADD CONSTRAINT fk_funds_interest FOREIGN KEY (interest_account_id) REFERENCES accounts (id),
  ADD CONSTRAINT fk_funds_surplus FOREIGN KEY (surplus_account_id) REFERENCES accounts (id);

-- A fund's months: one open at a time, closed in order, never opened again. open_fund_id is the fund while the month is
-- open and NULL after: it is unique, and the check ties it to the status, so the database itself allows one open month.
-- It is an ordinary column on purpose: a dump by MariaDB's client cannot be loaded into MySQL with a generated one.
CREATE TABLE fund_periods (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id      INT UNSIGNED NOT NULL,
  period       CHAR(6)      NOT NULL,
  status       ENUM('open','closed') NOT NULL DEFAULT 'open',
  requested_by INT UNSIGNED NULL,
  approved_by  INT UNSIGNED NULL,
  closed_at    DATETIME     NULL,
  open_fund_id INT UNSIGNED NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by   INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fund_periods (fund_id, period),
  UNIQUE KEY uq_fund_periods_open (open_fund_id),
  CONSTRAINT fk_fund_periods_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_fund_periods_requested FOREIGN KEY (requested_by) REFERENCES users (id),
  CONSTRAINT fk_fund_periods_approved FOREIGN KEY (approved_by) REFERENCES users (id),
  CONSTRAINT ck_fund_periods_open CHECK (open_fund_id <=> IF(status = 'open', fund_id, NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Each fund\'s months: open or closed. The row a posting and month-end both lock.';

CREATE TABLE fund_rates (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id     INT UNSIGNED NOT NULL,
  from_period CHAR(6)      NOT NULL,
  interest    VARCHAR(100) NOT NULL,
  rate        DECIMAL(7,4) NOT NULL COMMENT 'per cent a year',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fund_rates (fund_id, interest, from_period),
  CONSTRAINT fk_fund_rates_fund FOREIGN KEY (fund_id) REFERENCES funds (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='A fund\'s interest rates, kept for reference: nothing reads them yet.';

-- DOWN
DROP TABLE fund_rates;
DROP TABLE fund_periods;
ALTER TABLE funds
  DROP FOREIGN KEY fk_funds_contribution, DROP FOREIGN KEY fk_funds_loan, DROP FOREIGN KEY fk_funds_bank,
  DROP FOREIGN KEY fk_funds_trustee, DROP FOREIGN KEY fk_funds_income, DROP FOREIGN KEY fk_funds_interest,
  DROP FOREIGN KEY fk_funds_surplus;
DROP TABLE accounts;
DROP TABLE funds;
