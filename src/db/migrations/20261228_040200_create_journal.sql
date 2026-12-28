-- UP
-- The journal and the balances. Only src/modules/ledger writes them (npm run check holds the code to it). A journal
-- row is inserted and never changed or deleted, so these two tables have no updated_at.
CREATE TABLE journal_entries (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id     INT UNSIGNED  NOT NULL,
  period      CHAR(6)       NOT NULL,
  entry_date  DATE          NOT NULL,
  kind        VARCHAR(20)   NOT NULL,
  number      VARCHAR(12)   NOT NULL,
  reference   VARCHAR(50)   NOT NULL,
  narration   VARCHAR(200)  NOT NULL,
  total       DECIMAL(19,2) NOT NULL COMMENT 'the total of each side',
  source_key  VARCHAR(120)  CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'what it was posted for; the live keys are in ledger_source_keys',
  reverses_id INT UNSIGNED  NULL COMMENT 'the entry this one reverses; unique, so an entry is reversed once',
  reason      VARCHAR(255)  NULL,
  entered_by  INT UNSIGNED  NOT NULL,
  approved_by INT UNSIGNED  NOT NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'when it was posted',
  created_by  INT UNSIGNED  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_journal_entries_number (fund_id, number),
  UNIQUE KEY uq_journal_entries_reverses (reverses_id),
  KEY idx_journal_entries_latest (fund_id, entry_date, id),
  KEY idx_journal_entries_source (source_key),
  CONSTRAINT fk_journal_entries_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_journal_entries_period FOREIGN KEY (fund_id, period) REFERENCES fund_periods (fund_id, period),
  CONSTRAINT fk_journal_entries_reverses FOREIGN KEY (reverses_id) REFERENCES journal_entries (id),
  CONSTRAINT fk_journal_entries_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_journal_entries_approved FOREIGN KEY (approved_by) REFERENCES users (id),
  CONSTRAINT ck_journal_entries_total CHECK (total > 0),
  CONSTRAINT ck_journal_entries_two_people CHECK (entered_by <> approved_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Postings. Inserted only by the posting engine; never changed, never deleted.';

-- fund, period and date are the entry's own, repeated so that a history and the check read one table
CREATE TABLE journal_lines (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  entry_id   INT UNSIGNED  NOT NULL,
  line_no    SMALLINT UNSIGNED NOT NULL,
  fund_id    INT UNSIGNED  NOT NULL,
  period     CHAR(6)       NOT NULL,
  entry_date DATE          NOT NULL,
  account_id INT UNSIGNED  NOT NULL,
  debit      DECIMAL(19,2) NOT NULL,
  credit     DECIMAL(19,2) NOT NULL,
  memo       VARCHAR(200)  NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_journal_lines (entry_id, line_no),
  KEY idx_journal_lines_history (fund_id, account_id, entry_date, id, debit, credit),
  KEY idx_journal_lines_month (fund_id, period, account_id, debit, credit),
  CONSTRAINT fk_journal_lines_entry FOREIGN KEY (entry_id) REFERENCES journal_entries (id),
  CONSTRAINT fk_journal_lines_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT ck_journal_lines_side CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The lines of a posting: each a debit or a credit.';

-- What moved on an account in a month, kept with every posting. A balance is the sum of the months up to it, debits
-- less credits. npm run ledger:check works every row out again from the journal.
CREATE TABLE account_balances (
  fund_id    INT UNSIGNED  NOT NULL,
  account_id INT UNSIGNED  NOT NULL,
  period     CHAR(6)       NOT NULL,
  debit      DECIMAL(19,2) NOT NULL,
  credit     DECIMAL(19,2) NOT NULL,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (fund_id, account_id, period),
  KEY idx_account_balances_account (account_id),
  CONSTRAINT fk_account_balances_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_account_balances_account FOREIGN KEY (account_id) REFERENCES accounts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Movements per fund, account and month. Written only by the posting engine.';

-- The live source keys: one row per posting that stands. The primary key is what makes a second posting for the same
-- thing impossible; a reversal deletes the row, so what was reversed can be posted again.
CREATE TABLE ledger_source_keys (
  source_key VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entry_id   INT UNSIGNED NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (source_key),
  UNIQUE KEY uq_ledger_source_keys_entry (entry_id),
  CONSTRAINT fk_ledger_source_keys_entry FOREIGN KEY (entry_id) REFERENCES journal_entries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What has been posted and stands. Written only by the posting engine.';

-- The last number given to a fund's documents of one kind in a year. A number is never given twice.
CREATE TABLE document_numbers (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  fund_id     INT UNSIGNED      NOT NULL,
  prefix      VARCHAR(2)        NOT NULL,
  year        SMALLINT UNSIGNED NOT NULL,
  last_number INT UNSIGNED      NOT NULL,
  created_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_document_numbers (fund_id, prefix, year),
  CONSTRAINT fk_document_numbers_fund FOREIGN KEY (fund_id) REFERENCES funds (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Document number counters.';

-- DOWN
DROP TABLE document_numbers;
DROP TABLE ledger_source_keys;
DROP TABLE account_balances;
DROP TABLE journal_lines;
DROP TABLE journal_entries;
