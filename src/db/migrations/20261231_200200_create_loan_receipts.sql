-- UP
-- A repayment outside payroll: money at the counter or into the bank, for one loan or for a list of people from a file. Entered by one
-- person, approved and so posted by another with one document, reversed whole by two.
CREATE TABLE loan_repayments (
  id                   INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id              INT UNSIGNED  NOT NULL,
  origin               ENUM('entered','uploaded') NOT NULL DEFAULT 'entered',
  bank_account_id      INT UNSIGNED  NOT NULL COMMENT 'the fund\'s bank account the money came into',
  received_on          DATE          NOT NULL,
  reference            VARCHAR(50)   NOT NULL COMMENT 'the teller or receipt number',
  note                 VARCHAR(200)  NOT NULL DEFAULT '',
  item_count           INT UNSIGNED  NOT NULL,
  amount               DECIMAL(19,2) NOT NULL,
  status               ENUM('waiting','posted','rejected','reversed') NOT NULL DEFAULT 'waiting',
  document_id          INT UNSIGNED  NULL,
  entered_by           INT UNSIGNED  NOT NULL,
  entered_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by           INT UNSIGNED  NULL,
  decided_at           DATETIME      NULL,
  reject_reason        VARCHAR(255)  NULL,
  reversal_by          INT UNSIGNED  NULL,
  reversal_at          DATETIME      NULL,
  reversal_reason      VARCHAR(255)  NULL,
  reversal_refused_by  INT UNSIGNED  NULL,
  reversal_refused     VARCHAR(255)  NULL,
  reversed_by          INT UNSIGNED  NULL,
  reversed_at          DATETIME      NULL,
  reversal_document_id INT UNSIGNED  NULL,
  live_reference       VARCHAR(50)   NULL,
  version              INT UNSIGNED  NOT NULL DEFAULT 1,
  created_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by           INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_repayments_reference (fund_id, live_reference),
  UNIQUE KEY uq_loan_repayments_document (document_id),
  UNIQUE KEY uq_loan_repayments_reversal (reversal_document_id),
  KEY idx_loan_repayments_list (fund_id, status, id),
  CONSTRAINT fk_loan_repayments_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_loan_repayments_bank FOREIGN KEY (bank_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_loan_repayments_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT fk_loan_repayments_reversal FOREIGN KEY (reversal_document_id) REFERENCES documents (id),
  CONSTRAINT fk_loan_repayments_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_loan_repayments_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT fk_loan_repayments_asked FOREIGN KEY (reversal_by) REFERENCES users (id),
  CONSTRAINT fk_loan_repayments_refused FOREIGN KEY (reversal_refused_by) REFERENCES users (id),
  CONSTRAINT fk_loan_repayments_reversed FOREIGN KEY (reversed_by) REFERENCES users (id),
  CONSTRAINT ck_loan_repayments_amount CHECK (amount > 0 AND item_count > 0),
  CONSTRAINT ck_loan_repayments_document CHECK ((document_id IS NOT NULL) = (status IN ('posted', 'reversed'))),
  CONSTRAINT ck_loan_repayments_two CHECK (status NOT IN ('posted', 'reversed') OR decided_by <> entered_by),
  CONSTRAINT ck_loan_repayments_undone CHECK (status <> 'reversed' OR (reversed_by <> reversal_by AND reversal_document_id IS NOT NULL)),
  CONSTRAINT ck_loan_repayments_reference CHECK (live_reference <=> IF(status IN ('waiting', 'posted'), reference, NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Repayments outside payroll.';

CREATE TABLE loan_repayment_items (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  repayment_id INT UNSIGNED  NOT NULL,
  member_id    INT UNSIGNED  NOT NULL,
  loan_id      INT UNSIGNED  NULL COMMENT 'the loan it was given for; NULL from a file, which names the person alone',
  amount       DECIMAL(19,2) NOT NULL,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loan_repayment_items (repayment_id, id),
  KEY idx_loan_repayment_items_member (member_id),
  CONSTRAINT fk_loan_repayment_items_repayment FOREIGN KEY (repayment_id) REFERENCES loan_repayments (id),
  CONSTRAINT fk_loan_repayment_items_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_loan_repayment_items_loan FOREIGN KEY (loan_id) REFERENCES loans (id),
  CONSTRAINT ck_loan_repayment_items_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Who a repayment is for.';

-- One row for a member who has a loan account in a fund. It is held while anything of theirs changes, so what came is divided by one at
-- a time, and it keeps what stands above everything owed.
CREATE TABLE loan_standings (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id    INT UNSIGNED  NOT NULL,
  member_id  INT UNSIGNED  NOT NULL,
  in_credit  DECIMAL(19,2) NOT NULL DEFAULT 0.00 COMMENT 'received above what was owed: it stands in credit on the member\'s loan account',
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_standings (fund_id, member_id),
  KEY idx_loan_standings_member (member_id),
  CONSTRAINT fk_loan_standings_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_loan_standings_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT ck_loan_standings_credit CHECK (in_credit >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Each member\'s loan account in a fund.';

-- What came for a member's loans, one row for each posting that credited their loan account. live_key is the posting's source key while
-- it stands. A reversed one stays to be read and counts for nothing.
CREATE TABLE loan_receipts (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  fund_id      INT UNSIGNED  NOT NULL,
  member_id    INT UNSIGNED  NOT NULL,
  kind         ENUM('payroll','counter','claim') NOT NULL,
  period       CHAR(6)       NOT NULL COMMENT 'payroll: the month deducted for. Otherwise the month it was received in',
  received_on  DATE          NOT NULL,
  class_code   VARCHAR(20)   NULL COMMENT 'payroll: the class of the month',
  loan_id      INT UNSIGNED  NULL COMMENT 'the loan it was given for, when one was named',
  repayment_id INT UNSIGNED  NULL,
  amount       DECIMAL(19,2) NOT NULL,
  source_key   VARCHAR(120)  CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  live_key     VARCHAR(120)  CHARACTER SET ascii COLLATE ascii_bin NULL,
  document_id  INT UNSIGNED  NULL COMMENT 'a claim of another fund: the document that brought the money into the loan\'s own fund',
  reversed_at  DATETIME      NULL,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by   INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_receipts_document (document_id),
  KEY idx_loan_receipts_key (live_key),
  KEY idx_loan_receipts_member (member_id, fund_id, id),
  KEY idx_loan_receipts_month (fund_id, period, class_code),
  CONSTRAINT fk_loan_receipts_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_loan_receipts_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_loan_receipts_loan FOREIGN KEY (loan_id) REFERENCES loans (id),
  CONSTRAINT fk_loan_receipts_repayment FOREIGN KEY (repayment_id) REFERENCES loan_repayments (id),
  CONSTRAINT fk_loan_receipts_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT ck_loan_receipts_amount CHECK (amount > 0),
  CONSTRAINT ck_loan_receipts_live CHECK (live_key <=> IF(reversed_at IS NULL, source_key, NULL)),
  CONSTRAINT ck_loan_receipts_payroll CHECK ((kind = 'payroll') = (class_code IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What came for members\' loans.';

-- what each pay code brought, and the loan type it named then
CREATE TABLE loan_receipt_codes (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  receipt_id INT UNSIGNED  NOT NULL,
  code       VARCHAR(40)   NOT NULL,
  type_id    INT UNSIGNED  NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_receipt_codes (receipt_id, code),
  CONSTRAINT fk_loan_receipt_codes_receipt FOREIGN KEY (receipt_id) REFERENCES loan_receipts (id),
  CONSTRAINT fk_loan_receipt_codes_type FOREIGN KEY (type_id) REFERENCES loan_types (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The pay codes of a payroll repayment.';

-- How a receipt is divided among the member's loans (loans.divide.js). Worked out from the loans and the receipts that stand, and
-- written again when one of them changes. No loan: above everything owed, in credit.
CREATE TABLE loan_receipt_parts (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  receipt_id INT UNSIGNED  NOT NULL,
  loan_id    INT UNSIGNED  NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_receipt_parts (receipt_id, loan_id),
  KEY idx_loan_receipt_parts_loan (loan_id, receipt_id, amount),
  CONSTRAINT fk_loan_receipt_parts_receipt FOREIGN KEY (receipt_id) REFERENCES loan_receipts (id),
  CONSTRAINT fk_loan_receipt_parts_loan FOREIGN KEY (loan_id) REFERENCES loans (id),
  CONSTRAINT ck_loan_receipt_parts_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='How each receipt is divided among loans.';

-- DOWN
DROP TABLE loan_receipt_parts;
DROP TABLE loan_receipt_codes;
DROP TABLE loan_receipts;
DROP TABLE loan_standings;
DROP TABLE loan_repayment_items;
DROP TABLE loan_repayments;
