-- UP
-- What payroll had for each class, source and month when it was last looked at. Nothing is posted from here.
CREATE TABLE payroll_seen (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  source       ENUM('navy','ippis') NOT NULL,
  class_code   VARCHAR(20)   NOT NULL,
  period       CHAR(6)       NOT NULL,
  state        ENUM('ready','none','not-ready','not-published') NOT NULL,
  reason       VARCHAR(255)  NOT NULL DEFAULT '',
  published_at VARCHAR(40)   NULL COMMENT 'as payroll writes it',
  line_count   INT UNSIGNED  NULL,
  line_total   DECIMAL(21,4) NULL,
  seen_at      DATETIME      NOT NULL,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_seen (period, class_code, source),
  CONSTRAINT fk_payroll_seen_class FOREIGN KEY (class_code) REFERENCES payroll_classes (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What payroll had when it was last looked at.';

-- One class's month of one source, taken in from payroll: checked, sent for approval, posted, and reversed whole when
-- it has to be. `live` is 1 until then and NULL after, so a month stands once and can be taken in again once reversed.
CREATE TABLE payroll_months (
  id                  INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  source              ENUM('navy','ippis') NOT NULL,
  class_code          VARCHAR(20)   NOT NULL,
  period              CHAR(6)       NOT NULL,
  status              ENUM('checking','waiting','posted','reversed') NOT NULL DEFAULT 'checking',
  live                TINYINT       NULL DEFAULT 1,
  version             INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT 'goes up with every change: what is approved is what was seen',
  read_from           ENUM('history','working','ippis') NOT NULL COMMENT 'closed months, the month being worked on, or the IPPIS lines',
  package_id          VARCHAR(64)   NOT NULL,
  run_id              VARCHAR(64)   NULL,
  published_at        VARCHAR(40)   NOT NULL COMMENT 'as payroll writes it',
  mark                VARCHAR(100)  NOT NULL COMMENT 'a short sum over payroll\'s lines, to see whether they changed',
  line_count          INT UNSIGNED  NOT NULL,
  line_total          DECIMAL(21,4) NOT NULL,
  net_total           DECIMAL(21,4) NULL COMMENT 'the net pay in payroll\'s own lines',
  staff_count         INT UNSIGNED  NULL COMMENT 'the staff in them',
  published_net       DECIMAL(21,4) NULL COMMENT 'the net pay payroll published',
  published_staff     INT UNSIGNED  NULL,
  outside_total       DECIMAL(19,2) NULL COMMENT 'the total on the IPPIS schedule, typed in',
  outside_by          INT UNSIGNED  NULL,
  taken_by            INT UNSIGNED  NOT NULL,
  taken_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_by             INT UNSIGNED  NULL,
  sent_at             DATETIME      NULL,
  approved_by         INT UNSIGNED  NULL,
  approved_at         DATETIME      NULL,
  rejected_by         INT UNSIGNED  NULL,
  rejected_at         DATETIME      NULL,
  reject_reason       VARCHAR(255)  NULL,
  payroll_state       ENUM('same','changed','withdrawn') NOT NULL DEFAULT 'same' COMMENT 'payroll now, against what was taken in',
  payroll_state_at    DATETIME      NULL COMMENT 'when that was first seen',
  compared_at         DATETIME      NULL,
  compare_problem     VARCHAR(255)  NULL,
  reversal_by         INT UNSIGNED  NULL COMMENT 'who asked for the reversal; the second person approves it',
  reversal_at         DATETIME      NULL,
  reversal_reason     VARCHAR(255)  NULL,
  reversal_refused_by INT UNSIGNED  NULL,
  reversal_refused    VARCHAR(255)  NULL COMMENT 'why the last one asked for was rejected',
  reversed_by         INT UNSIGNED  NULL,
  reversed_at         DATETIME      NULL,
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by          INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_months_live (period, class_code, source, live),
  KEY idx_payroll_months_status (status, period),
  CONSTRAINT fk_payroll_months_class FOREIGN KEY (class_code) REFERENCES payroll_classes (code),
  CONSTRAINT fk_payroll_months_outside FOREIGN KEY (outside_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_taken FOREIGN KEY (taken_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_sent FOREIGN KEY (sent_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_approved FOREIGN KEY (approved_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_rejected FOREIGN KEY (rejected_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_reversal FOREIGN KEY (reversal_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_refused FOREIGN KEY (reversal_refused_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_months_reversed FOREIGN KEY (reversed_by) REFERENCES users (id),
  CONSTRAINT ck_payroll_months_live CHECK (live <=> IF(status = 'reversed', NULL, 1)),
  CONSTRAINT ck_payroll_months_two CHECK (status NOT IN ('posted', 'reversed') OR (approved_by <> taken_by AND approved_by <> sent_by)),
  CONSTRAINT ck_payroll_months_reversal CHECK (status <> 'reversed' OR reversed_by <> reversal_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Payroll months taken in.';

-- Lines left out of a posted month and right now, posted later in one go: the 1st, 2nd... supplement of the month
CREATE TABLE payroll_supplements (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  month_id         INT UNSIGNED NOT NULL,
  number           INT UNSIGNED NOT NULL,
  status           ENUM('waiting','posted','rejected') NOT NULL DEFAULT 'waiting',
  waiting_month_id INT UNSIGNED NULL,
  sent_by          INT UNSIGNED NOT NULL,
  sent_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by       INT UNSIGNED NULL,
  decided_at       DATETIME     NULL,
  reason           VARCHAR(255) NULL,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by       INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_supplements (month_id, number),
  UNIQUE KEY uq_payroll_supplements_waiting (waiting_month_id),
  CONSTRAINT fk_payroll_supplements_month FOREIGN KEY (month_id) REFERENCES payroll_months (id),
  CONSTRAINT fk_payroll_supplements_sent FOREIGN KEY (sent_by) REFERENCES users (id),
  CONSTRAINT fk_payroll_supplements_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_payroll_supplements_waiting CHECK (waiting_month_id <=> IF(status = 'waiting', month_id, NULL)),
  CONSTRAINT ck_payroll_supplements_two CHECK (status <> 'posted' OR decided_by <> sent_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Supplements of a posted payroll month.';

-- The document a month (or a supplement of it) posted in one fund
CREATE TABLE payroll_postings (
  id                   INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  month_id             INT UNSIGNED  NOT NULL,
  supplement_id        INT UNSIGNED  NULL,
  fund_id              INT UNSIGNED  NOT NULL,
  source_key           VARCHAR(120)  CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  document_id          INT UNSIGNED  NOT NULL,
  member_count         INT UNSIGNED  NOT NULL,
  amount               DECIMAL(19,2) NOT NULL,
  reversal_document_id INT UNSIGNED  NULL,
  created_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by           INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_postings_document (document_id),
  UNIQUE KEY uq_payroll_postings_reversal (reversal_document_id),
  CONSTRAINT fk_payroll_postings_month FOREIGN KEY (month_id) REFERENCES payroll_months (id),
  CONSTRAINT fk_payroll_postings_supplement FOREIGN KEY (supplement_id) REFERENCES payroll_supplements (id),
  CONSTRAINT fk_payroll_postings_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_payroll_postings_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT fk_payroll_postings_reversed FOREIGN KEY (reversal_document_id) REFERENCES documents (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What payroll months posted, fund by fund.';

-- Every line of the month that is not zero, as payroll had it, and what the ledger makes of it. The figures and the
-- number are never changed; what it is matched to is, until it is posted.
CREATE TABLE payroll_lines (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  month_id       INT UNSIGNED  NOT NULL,
  payroll_number VARCHAR(50)   NOT NULL COMMENT 'the service number as payroll writes it',
  number_key     VARCHAR(50)   NOT NULL,
  payroll_name   VARCHAR(255)  NULL COMMENT 'payroll\'s name for a number that was no member\'s when it was taken in',
  code_id        INT UNSIGNED  NOT NULL,
  amount         DECIMAL(19,4) NOT NULL,
  state          ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction') NOT NULL DEFAULT 'new',
  member_id      INT UNSIGNED  NULL,
  former         TINYINT(1)    NOT NULL DEFAULT 0 COMMENT 'matched by a number the member had before',
  match_id       INT UNSIGNED  NULL COMMENT 'what said where the code goes',
  fund_id        INT UNSIGNED  NULL,
  repeats_id     INT UNSIGNED  NULL COMMENT 'the line this one repeats',
  posting_id     INT UNSIGNED  NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_payroll_lines_list (month_id, state, number_key),
  KEY idx_payroll_lines_sums (month_id, state, fund_id, posting_id, amount),
  KEY idx_payroll_lines_member (member_id, code_id, state),
  KEY idx_payroll_lines_code (month_id, code_id),
  CONSTRAINT fk_payroll_lines_month FOREIGN KEY (month_id) REFERENCES payroll_months (id),
  CONSTRAINT fk_payroll_lines_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id),
  CONSTRAINT fk_payroll_lines_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_payroll_lines_match FOREIGN KEY (match_id) REFERENCES payroll_code_matches (id),
  CONSTRAINT fk_payroll_lines_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_payroll_lines_repeats FOREIGN KEY (repeats_id) REFERENCES payroll_lines (id) ON DELETE SET NULL,
  CONSTRAINT fk_payroll_lines_posting FOREIGN KEY (posting_id) REFERENCES payroll_postings (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The lines of payroll months taken in.';

CREATE TABLE payroll_month_codes (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  month_id   INT UNSIGNED  NOT NULL,
  code_id    INT UNSIGNED  NOT NULL,
  line_count INT UNSIGNED  NOT NULL,
  amount     DECIMAL(21,4) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_month_codes (month_id, code_id),
  CONSTRAINT fk_payroll_month_codes_month FOREIGN KEY (month_id) REFERENCES payroll_months (id),
  CONSTRAINT fk_payroll_month_codes_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The lines and the sum of each pay code in a month taken in.';

-- What stands posted, one row for each source, month, member and pay code, whatever the class: a transfer or a changed
-- number cannot bring the same deduction in twice. The rows go when the month is reversed.
CREATE TABLE payroll_posted (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  source     ENUM('navy','ippis') NOT NULL,
  period     CHAR(6)       NOT NULL,
  member_id  INT UNSIGNED  NOT NULL,
  code_id    INT UNSIGNED  NOT NULL,
  posting_id INT UNSIGNED  NOT NULL,
  amount     DECIMAL(19,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_posted (member_id, period, source, code_id),
  KEY idx_payroll_posted_posting (posting_id, member_id),
  CONSTRAINT fk_payroll_posted_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_payroll_posted_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id),
  CONSTRAINT fk_payroll_posted_posting FOREIGN KEY (posting_id) REFERENCES payroll_postings (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The deductions posted from payroll, each once.';

-- Payroll now against a posted month: the lines that differ
CREATE TABLE payroll_differences (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  month_id       INT UNSIGNED  NOT NULL,
  payroll_number VARCHAR(50)   NOT NULL,
  number_key     VARCHAR(50)   NOT NULL,
  code_id        INT UNSIGNED  NOT NULL,
  was            DECIMAL(19,4) NULL COMMENT 'NULL: payroll had no such line',
  is_now         DECIMAL(19,4) NULL COMMENT 'NULL: payroll has it no more',
  ours           TINYINT(1)    NOT NULL COMMENT '0: the code is not for the ledger',
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_payroll_differences_list (month_id, ours, number_key),
  CONSTRAINT fk_payroll_differences_month FOREIGN KEY (month_id) REFERENCES payroll_months (id),
  CONSTRAINT fk_payroll_differences_code FOREIGN KEY (code_id) REFERENCES payroll_codes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What payroll changed after a month was posted.';

-- DOWN
DROP TABLE payroll_differences;
DROP TABLE payroll_posted;
DROP TABLE payroll_month_codes;
DROP TABLE payroll_lines;
DROP TABLE payroll_postings;
DROP TABLE payroll_supplements;
DROP TABLE payroll_months;
DROP TABLE payroll_seen;
