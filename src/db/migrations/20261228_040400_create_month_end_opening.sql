-- UP
-- Closing a month: one person asks, another approves. One request waits per fund at a time: waiting_fund_id is the fund
-- while it waits and NULL after, unique, and tied to the status by the check (as fund_periods.open_fund_id is).
CREATE TABLE month_end_requests (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id         INT UNSIGNED NOT NULL,
  period          CHAR(6)      NOT NULL,
  status          ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  requested_by    INT UNSIGNED NOT NULL,
  requested_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by      INT UNSIGNED NULL,
  decided_at      DATETIME     NULL,
  reason          VARCHAR(255) NULL,
  waiting_fund_id INT UNSIGNED NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_month_end_waiting (waiting_fund_id),
  KEY idx_month_end_fund (fund_id, period),
  CONSTRAINT fk_month_end_period FOREIGN KEY (fund_id, period) REFERENCES fund_periods (fund_id, period),
  CONSTRAINT fk_month_end_requested FOREIGN KEY (requested_by) REFERENCES users (id),
  CONSTRAINT fk_month_end_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_month_end_waiting CHECK (waiting_fund_id <=> IF(status = 'waiting', fund_id, NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Requests to close a month.';

-- The balances the books start from: one file waiting or loaded per fund, so they load once:
-- live_fund_id is the fund until the file is rejected and NULL then, unique, and tied to the status by the check.
CREATE TABLE opening_balances (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id      INT UNSIGNED  NOT NULL,
  file_name    VARCHAR(150)  NOT NULL,
  status       ENUM('waiting','loaded','rejected') NOT NULL DEFAULT 'waiting',
  total        DECIMAL(19,2) NOT NULL COMMENT 'the total of each side',
  entered_by   INT UNSIGNED  NOT NULL,
  entered_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by   INT UNSIGNED  NULL,
  decided_at   DATETIME      NULL,
  reason       VARCHAR(255)  NULL,
  document_id  INT UNSIGNED  NULL,
  live_fund_id INT UNSIGNED  NULL,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by   INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_opening_balances_live (live_fund_id),
  KEY idx_opening_balances_fund (fund_id),
  CONSTRAINT fk_opening_balances_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_opening_balances_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_opening_balances_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT fk_opening_balances_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT ck_opening_balances_live CHECK (live_fund_id <=> IF(status = 'rejected', NULL, fund_id))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Opening balances uploaded for a fund.';

CREATE TABLE opening_balance_lines (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  opening_id INT UNSIGNED  NOT NULL,
  row_no     INT UNSIGNED  NOT NULL COMMENT 'the row of the file',
  account_id INT UNSIGNED  NOT NULL,
  debit      DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  credit     DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_opening_balance_lines (opening_id, row_no),
  CONSTRAINT fk_opening_lines_opening FOREIGN KEY (opening_id) REFERENCES opening_balances (id) ON DELETE CASCADE,
  CONSTRAINT fk_opening_lines_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT ck_opening_lines_side CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The rows of an opening balances file.';

-- DOWN
DROP TABLE opening_balance_lines;
DROP TABLE opening_balances;
DROP TABLE month_end_requests;
