-- UP
-- A claim: entered (Claim Application), approved by a second person (Claim Application Approval), then paid by a payment that a second
-- person approves, which posts it. The figures are the server's own and are worked out again at each step: those kept here are as the
-- claim was last approved, and `seen` says what the working was then. one_key keeps one standing claim of a kind: the member and the
-- type (NAVIP, Discharge), or the member, the type and the dependant (Dependant Fund); it is emptied once the claim is rejected or reversed.
CREATE TABLE claim_uploads (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  file_name   VARCHAR(255) NOT NULL,
  file_hash   CHAR(64)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  batch       VARCHAR(30)  NOT NULL,
  row_count   INT UNSIGNED NOT NULL,
  entered_by  INT UNSIGNED NOT NULL,
  entered_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_uploads_file (file_hash),
  UNIQUE KEY uq_claim_uploads_batch (batch),
  CONSTRAINT fk_claim_uploads_entered FOREIGN KEY (entered_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Claim Application Upload: each file once, each batch once.';

CREATE TABLE claim_payments (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  label         VARCHAR(60)   NOT NULL,
  batch         VARCHAR(30)   NULL,
  cheque_number VARCHAR(20)   NOT NULL,
  cheque_date   DATE          NOT NULL,
  claim_count   INT UNSIGNED  NOT NULL,
  amount        DECIMAL(19,2) NOT NULL COMMENT 'paid to members and beneficiaries, as entered',
  status        ENUM('waiting','posted','rejected') NOT NULL DEFAULT 'waiting',
  version       INT UNSIGNED  NOT NULL DEFAULT 1,
  entered_by    INT UNSIGNED  NOT NULL,
  entered_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by    INT UNSIGNED  NULL,
  decided_at    DATETIME      NULL,
  reject_reason VARCHAR(255)  NULL,
  live_cheque   VARCHAR(20)   NULL COMMENT 'the cheque number while the payment stands',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by    INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_payments_cheque (live_cheque),
  KEY idx_claim_payments_status (status, id),
  CONSTRAINT fk_claim_payments_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claim_payments_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_claim_payments_two CHECK (status = 'waiting' OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='A cheque or schedule paying approved claims.';

CREATE TABLE claims (
  id                  INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  number              VARCHAR(20)   NULL,
  type_id             INT UNSIGNED  NOT NULL,
  fund_id             INT UNSIGNED  NULL COMMENT 'the type''s fund; none for a Discharge',
  member_id           INT UNSIGNED  NOT NULL,
  reason              VARCHAR(40)   NULL COMMENT 'none when the file did not say',
  dependant           VARCHAR(150)  NULL,
  claim_date          DATE          NOT NULL,
  remarks             VARCHAR(255)  NULL,
  batch               VARCHAR(30)   NULL,
  beneficiary         VARCHAR(150)  NULL,
  bank_id             INT UNSIGNED  NULL,
  account_number      CHAR(10)      NULL,
  gross               DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  addition            DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  deducted            DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  due                 DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  file_amount         DECIMAL(19,2) NULL COMMENT 'the amount the uploaded file gave',
  seen                VARCHAR(64)   CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status              ENUM('waiting','approved','paying','paid','rejected','reversed') NOT NULL DEFAULT 'waiting',
  origin              ENUM('entered','upload','brought') NOT NULL DEFAULT 'entered',
  upload_id           INT UNSIGNED  NULL,
  payment_id          INT UNSIGNED  NULL,
  one_key             VARCHAR(200)  NULL,
  version             INT UNSIGNED  NOT NULL DEFAULT 1,
  entered_by          INT UNSIGNED  NOT NULL,
  entered_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_by          INT UNSIGNED  NULL,
  approved_by         INT UNSIGNED  NULL,
  approved_at         DATETIME      NULL,
  rejected_by         INT UNSIGNED  NULL,
  rejected_at         DATETIME      NULL,
  reject_reason       VARCHAR(255)  NULL,
  paid_on             DATE          NULL,
  reversal_by         INT UNSIGNED  NULL,
  reversal_at         DATETIME      NULL,
  reversal_reason     VARCHAR(255)  NULL,
  reversal_refused_by INT UNSIGNED  NULL,
  reversal_refused    VARCHAR(255)  NULL,
  reversed_by         INT UNSIGNED  NULL,
  reversed_at         DATETIME      NULL,
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by          INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claims_number (number),
  UNIQUE KEY uq_claims_one (one_key),
  KEY idx_claims_status (status, claim_date),
  KEY idx_claims_member (member_id),
  KEY idx_claims_date (claim_date),
  KEY idx_claims_batch (batch),
  CONSTRAINT fk_claims_type FOREIGN KEY (type_id) REFERENCES claim_types (id),
  CONSTRAINT fk_claims_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_claims_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_claims_bank FOREIGN KEY (bank_id) REFERENCES ref_bank (id),
  CONSTRAINT fk_claims_upload FOREIGN KEY (upload_id) REFERENCES claim_uploads (id),
  CONSTRAINT fk_claims_payment FOREIGN KEY (payment_id) REFERENCES claim_payments (id),
  CONSTRAINT fk_claims_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_claims_changed FOREIGN KEY (changed_by) REFERENCES users (id),
  CONSTRAINT fk_claims_approved FOREIGN KEY (approved_by) REFERENCES users (id),
  CONSTRAINT fk_claims_rejected FOREIGN KEY (rejected_by) REFERENCES users (id),
  CONSTRAINT fk_claims_reversal FOREIGN KEY (reversal_by) REFERENCES users (id),
  CONSTRAINT fk_claims_refused FOREIGN KEY (reversal_refused_by) REFERENCES users (id),
  CONSTRAINT fk_claims_reversed FOREIGN KEY (reversed_by) REFERENCES users (id),
  CONSTRAINT ck_claims_amounts CHECK (gross >= 0 AND addition >= 0 AND deducted >= 0),
  CONSTRAINT ck_claims_one CHECK (one_key IS NULL OR status NOT IN ('rejected', 'reversed')),
  CONSTRAINT ck_claims_two CHECK (approved_by IS NULL OR origin = 'brought' OR approved_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Claims on the funds: NAVIP, Dependant Fund and Discharge.';

CREATE TABLE claim_payment_items (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id    INT UNSIGNED NOT NULL,
  claim_id      INT UNSIGNED NOT NULL,
  live_claim_id INT UNSIGNED NULL COMMENT 'the claim while the payment stands',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_payment_items (payment_id, claim_id),
  UNIQUE KEY uq_claim_payment_items_live (live_claim_id),
  KEY idx_claim_payment_items_claim (claim_id),
  CONSTRAINT fk_claim_payment_items_payment FOREIGN KEY (payment_id) REFERENCES claim_payments (id),
  CONSTRAINT fk_claim_payment_items_claim FOREIGN KEY (claim_id) REFERENCES claims (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The claims a payment pays.';

-- What paying a claim posted: one document in each fund it touches, and each loan settled out of it (with the key loans knows it by).
CREATE TABLE claim_documents (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  claim_id             INT UNSIGNED NOT NULL,
  fund_id              INT UNSIGNED NOT NULL,
  document_id          INT UNSIGNED NOT NULL,
  reversal_document_id INT UNSIGNED NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_documents_document (document_id),
  KEY idx_claim_documents_claim (claim_id),
  CONSTRAINT fk_claim_documents_claim FOREIGN KEY (claim_id) REFERENCES claims (id),
  CONSTRAINT fk_claim_documents_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_claim_documents_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT fk_claim_documents_reversal FOREIGN KEY (reversal_document_id) REFERENCES documents (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The documents paying a claim posted.';

CREATE TABLE claim_loans (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  claim_id      INT UNSIGNED  NOT NULL,
  loan_id       INT UNSIGNED  NOT NULL,
  from_fund_id  INT UNSIGNED  NOT NULL COMMENT 'the fund of the claim''s money it was taken from',
  amount        DECIMAL(19,2) NOT NULL,
  source_key    VARCHAR(120)  CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  unsettled     TINYINT(1)    NOT NULL DEFAULT 0,
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_loans_key (source_key),
  KEY idx_claim_loans_claim (claim_id),
  KEY idx_claim_loans_loan (loan_id),
  CONSTRAINT fk_claim_loans_claim FOREIGN KEY (claim_id) REFERENCES claims (id),
  CONSTRAINT fk_claim_loans_loan FOREIGN KEY (loan_id) REFERENCES loans (id),
  CONSTRAINT fk_claim_loans_fund FOREIGN KEY (from_fund_id) REFERENCES funds (id),
  CONSTRAINT ck_claim_loans_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Each loan settled out of a claim.';

-- Who was paid, as the payment posted it: the member or the named account, or the approved beneficiaries by their shares (N3).
CREATE TABLE claim_payees (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  claim_id       INT UNSIGNED  NOT NULL,
  position       INT UNSIGNED  NOT NULL,
  name           VARCHAR(150)  NOT NULL,
  relationship   VARCHAR(100)  NULL,
  share          DECIMAL(5,2)  NOT NULL,
  bank_id        INT UNSIGNED  NULL,
  account_number CHAR(10)      NULL,
  amount         DECIMAL(19,2) NOT NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_payees (claim_id, position),
  CONSTRAINT fk_claim_payees_claim FOREIGN KEY (claim_id) REFERENCES claims (id),
  CONSTRAINT fk_claim_payees_bank FOREIGN KEY (bank_id) REFERENCES ref_bank (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Who a paid claim was paid to.';

-- DOWN
DROP TABLE claim_payees;
DROP TABLE claim_loans;
DROP TABLE claim_documents;
DROP TABLE claim_payment_items;
DROP TABLE claims;
DROP TABLE claim_payments;
DROP TABLE claim_uploads;
