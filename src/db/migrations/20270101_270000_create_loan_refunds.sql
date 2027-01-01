-- UP
-- Loan money above what a member owes, given back to them by cheque. Entered by one person, approved and so posted by another with one
-- document, reversed whole by two. live_cheque is set while it waits or stands: a cheque number is on one of them at a time.
CREATE TABLE loan_refunds (
  id                   INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id              INT UNSIGNED  NOT NULL,
  member_id            INT UNSIGNED  NOT NULL,
  label                VARCHAR(60)   NOT NULL COMMENT 'the service number it was entered for, as it was then',
  bank_account_id      INT UNSIGNED  NOT NULL,
  cheque_number        VARCHAR(20)   NOT NULL,
  cheque_date          DATE          NOT NULL,
  amount               DECIMAL(19,2) NOT NULL,
  status               ENUM('waiting','posted','rejected','reversed') NOT NULL DEFAULT 'waiting',
  receipts_before      INT UNSIGNED  NULL COMMENT 'the member\'s newest receipt when it was posted',
  document_id          INT UNSIGNED  NULL,
  entered_by           INT UNSIGNED  NOT NULL,
  entered_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by           INT UNSIGNED  NULL,
  decided_at           DATETIME      NULL,
  reject_reason        VARCHAR(255)  NULL,
  reversal_by          INT UNSIGNED  NULL COMMENT 'who asked for the reversal; another person approves it',
  reversal_at          DATETIME      NULL,
  reversal_reason      VARCHAR(255)  NULL,
  reversal_refused_by  INT UNSIGNED  NULL,
  reversal_refused     VARCHAR(255)  NULL,
  reversed_by          INT UNSIGNED  NULL,
  reversed_at          DATETIME      NULL,
  reversal_document_id INT UNSIGNED  NULL,
  live_cheque          VARCHAR(20)   NULL,
  version              INT UNSIGNED  NOT NULL DEFAULT 1,
  created_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by           INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_refunds_cheque (bank_account_id, live_cheque),
  UNIQUE KEY uq_loan_refunds_document (document_id),
  UNIQUE KEY uq_loan_refunds_reversal (reversal_document_id),
  KEY idx_loan_refunds_list (fund_id, status, id),
  KEY idx_loan_refunds_member (member_id, fund_id, status),
  CONSTRAINT fk_loan_refunds_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_loan_refunds_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_loan_refunds_bank FOREIGN KEY (bank_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_loan_refunds_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT fk_loan_refunds_reversal FOREIGN KEY (reversal_document_id) REFERENCES documents (id),
  CONSTRAINT fk_loan_refunds_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_loan_refunds_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT fk_loan_refunds_asked FOREIGN KEY (reversal_by) REFERENCES users (id),
  CONSTRAINT fk_loan_refunds_refused FOREIGN KEY (reversal_refused_by) REFERENCES users (id),
  CONSTRAINT fk_loan_refunds_reversed FOREIGN KEY (reversed_by) REFERENCES users (id),
  CONSTRAINT ck_loan_refunds_amount CHECK (amount > 0),
  CONSTRAINT ck_loan_refunds_document CHECK ((document_id IS NOT NULL) = (status IN ('posted', 'reversed'))),
  CONSTRAINT ck_loan_refunds_two CHECK (status NOT IN ('posted', 'reversed') OR decided_by <> entered_by),
  CONSTRAINT ck_loan_refunds_undone CHECK (status <> 'reversed' OR (reversed_by <> reversal_by AND reversal_document_id IS NOT NULL)),
  CONSTRAINT ck_loan_refunds_cheque CHECK (live_cheque <=> IF(status IN ('waiting', 'posted'), cheque_number, NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Loan money above what was owed, given back.';

-- Which receipts a refund was taken from, the oldest first, settled when it is posted. A receipt counts for the member's loans with what
-- is left of it. reversed_at is set when the refund is reversed: the money is the receipt's again.
CREATE TABLE loan_refund_parts (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  refund_id   INT UNSIGNED  NOT NULL,
  receipt_id  INT UNSIGNED  NOT NULL,
  amount      DECIMAL(19,2) NOT NULL,
  reversed_at DATETIME      NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_refund_parts (refund_id, receipt_id),
  KEY idx_loan_refund_parts_receipt (receipt_id, reversed_at, amount),
  CONSTRAINT fk_loan_refund_parts_refund FOREIGN KEY (refund_id) REFERENCES loan_refunds (id),
  CONSTRAINT fk_loan_refund_parts_receipt FOREIGN KEY (receipt_id) REFERENCES loan_receipts (id),
  CONSTRAINT ck_loan_refund_parts_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The receipts a refund was taken from.';

-- DOWN
DROP TABLE loan_refund_parts;
DROP TABLE loan_refunds;
