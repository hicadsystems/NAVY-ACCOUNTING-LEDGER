-- UP
-- Receipts, payments and journals (and the documents opening balances and payroll make). A document may be changed
-- until it is approved; approving it posts it, and what is posted is the journal entry, never this row.
CREATE TABLE documents (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id         INT UNSIGNED  NOT NULL,
  kind            ENUM('receipt','payment','journal','opening','payroll') NOT NULL,
  number          VARCHAR(12)   NOT NULL,
  period          CHAR(6)       NOT NULL,
  document_date   DATE          NOT NULL,
  reference       VARCHAR(50)   NOT NULL,
  narration       VARCHAR(200)  NOT NULL,
  status          ENUM('draft','waiting','rejected','posted','reversed') NOT NULL DEFAULT 'draft',
  total_debit     DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  total_credit    DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  version         INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT 'goes up with every change: what is approved is what was seen',
  entered_by      INT UNSIGNED  NOT NULL,
  entered_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_by      INT UNSIGNED  NOT NULL COMMENT 'who last changed it; may not approve it either',
  changed_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_by         INT UNSIGNED  NULL,
  sent_at         DATETIME      NULL,
  approved_by     INT UNSIGNED  NULL,
  approved_at     DATETIME      NULL,
  rejected_by     INT UNSIGNED  NULL,
  rejected_at     DATETIME      NULL,
  reject_reason   VARCHAR(255)  NULL,
  reverses_id     INT UNSIGNED  NULL COMMENT 'the document this one reverses; unique, so one reversal at a time',
  reversal_reason VARCHAR(255)  NULL,
  entry_id        INT UNSIGNED  NULL COMMENT 'its posting',
  request_key     CHAR(36)      CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'made by the form: a repeated request makes one document',
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_documents_number (fund_id, number),
  UNIQUE KEY uq_documents_reverses (reverses_id),
  UNIQUE KEY uq_documents_entry (entry_id),
  UNIQUE KEY uq_documents_request (request_key),
  KEY idx_documents_list (fund_id, document_date, id),
  KEY idx_documents_month (fund_id, period, status),
  KEY idx_documents_status (fund_id, status, document_date, id),
  CONSTRAINT fk_documents_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_documents_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_documents_changed FOREIGN KEY (changed_by) REFERENCES users (id),
  CONSTRAINT fk_documents_sent FOREIGN KEY (sent_by) REFERENCES users (id),
  CONSTRAINT fk_documents_approved FOREIGN KEY (approved_by) REFERENCES users (id),
  CONSTRAINT fk_documents_rejected FOREIGN KEY (rejected_by) REFERENCES users (id),
  CONSTRAINT fk_documents_reverses FOREIGN KEY (reverses_id) REFERENCES documents (id),
  CONSTRAINT fk_documents_entry FOREIGN KEY (entry_id) REFERENCES journal_entries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Receipts, payments, journals and the documents of opening balances and payroll.';

CREATE TABLE document_lines (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  document_id INT UNSIGNED      NOT NULL,
  line_no     SMALLINT UNSIGNED NOT NULL,
  account_id  INT UNSIGNED      NOT NULL,
  debit       DECIMAL(19,2)     NOT NULL DEFAULT 0.00,
  credit      DECIMAL(19,2)     NOT NULL DEFAULT 0.00,
  memo        VARCHAR(200)      NULL,
  created_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_document_lines (document_id, line_no),
  KEY idx_document_lines_account (account_id, document_id),
  CONSTRAINT fk_document_lines_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE CASCADE,
  CONSTRAINT fk_document_lines_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT ck_document_lines_sign CHECK (debit >= 0 AND credit >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The lines of a document, as entered.';

-- DOWN
DROP TABLE document_lines;
DROP TABLE documents;
