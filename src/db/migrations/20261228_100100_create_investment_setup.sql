-- UP
-- The companies whose shares are bought. One that is used is made inactive, never deleted.
CREATE TABLE investment_stocks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code       VARCHAR(10)  NOT NULL,
  name       VARCHAR(150) NOT NULL,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_investment_stocks_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The Stock List: companies whose shares are bought.';

-- The accounts a fund's investments post to, entered by one person and approved by another. Another set takes the place
-- of the one in force, which is kept. waiting_fund_id and current_fund_id are only set while a set waits, or stands:
-- one of each for a fund.
CREATE TABLE investment_accounts (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id             INT UNSIGNED NOT NULL,
  deposit_account_id  INT UNSIGNED NOT NULL,
  share_account_id    INT UNSIGNED NOT NULL,
  interest_account_id INT UNSIGNED NOT NULL,
  dividend_account_id INT UNSIGNED NOT NULL,
  status              ENUM('waiting','approved','rejected','replaced') NOT NULL DEFAULT 'waiting',
  entered_by          INT UNSIGNED NOT NULL,
  entered_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by          INT UNSIGNED NULL,
  decided_at          DATETIME     NULL,
  reason              VARCHAR(255) NULL COMMENT 'why it was rejected',
  waiting_fund_id     INT UNSIGNED NULL,
  current_fund_id     INT UNSIGNED NULL,
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by          INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_investment_accounts_waiting (waiting_fund_id),
  UNIQUE KEY uq_investment_accounts_current (current_fund_id),
  KEY idx_investment_accounts_fund (fund_id, id),
  CONSTRAINT fk_investment_accounts_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_investment_accounts_deposit FOREIGN KEY (deposit_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_investment_accounts_share FOREIGN KEY (share_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_investment_accounts_interest FOREIGN KEY (interest_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_investment_accounts_dividend FOREIGN KEY (dividend_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_investment_accounts_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_investment_accounts_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_investment_accounts_waiting CHECK (waiting_fund_id <=> IF(status = 'waiting', fund_id, NULL)),
  CONSTRAINT ck_investment_accounts_current CHECK (current_fund_id <=> IF(status = 'approved', fund_id, NULL)),
  CONSTRAINT ck_investment_accounts_two CHECK (status IN ('waiting', 'rejected') OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The accounts each fund\'s investments post to.';

-- DOWN
DROP TABLE investment_accounts;
DROP TABLE investment_stocks;
