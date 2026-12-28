-- UP
-- What the nightly ledger:check found, a row for each fund and run: the dashboard shows the last one.
CREATE TABLE ledger_checks (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id     INT UNSIGNED NOT NULL,
  checked_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  entries     INT UNSIGNED NOT NULL,
  balances    INT UNSIGNED NOT NULL,
  differences INT UNSIGNED NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_ledger_checks_fund (fund_id, id),
  CONSTRAINT fk_ledger_checks_fund FOREIGN KEY (fund_id) REFERENCES funds (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The nightly check of each fund\'s balances against its journal.';

-- DOWN
DROP TABLE ledger_checks;
