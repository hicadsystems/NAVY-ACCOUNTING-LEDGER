-- UP
-- The chart of accounts: one chart for every fund, each fund with its own balances. A main account's first digit is
-- its class (1 Assets, 2 Liabilities, 3 Capital and Reserves, 4 Income, 5 Expenses). Every row is entered on the
-- screens; none is written here.
CREATE TABLE balance_sheet_lines (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code       VARCHAR(10)  NOT NULL,
  name       VARCHAR(100) NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_balance_sheet_lines_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Where main accounts fall on the balance sheet.';

CREATE TABLE main_accounts (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code                  CHAR(4)      NOT NULL,
  name                  VARCHAR(100) NOT NULL,
  kind                  VARCHAR(20)  NOT NULL,
  short_code            VARCHAR(10)  NULL,
  balance_sheet_line_id INT UNSIGNED NOT NULL,
  is_active             TINYINT(1)   NOT NULL DEFAULT 1,
  created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by            INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_main_accounts_code (code),
  CONSTRAINT fk_main_accounts_line FOREIGN KEY (balance_sheet_line_id) REFERENCES balance_sheet_lines (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Main accounts: headings, never posted to.';

-- DOWN
DROP TABLE main_accounts;
DROP TABLE balance_sheet_lines;
