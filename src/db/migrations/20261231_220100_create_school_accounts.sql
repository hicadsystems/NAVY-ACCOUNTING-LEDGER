-- UP
-- One row, held while anything of the school's money is entered, approved or reversed, so that these go one after the
-- other; and the last numbers given.
CREATE TABLE school_desk (
  id            TINYINT UNSIGNED NOT NULL DEFAULT 1,
  claims        INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT 'the last claim number given',
  vouchers      INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT 'the last voucher number proposed and taken',
  uploads       INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT 'the last upload number of upload_month',
  upload_month  CHAR(4)          NOT NULL DEFAULT '' COMMENT '2612',
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT ck_school_desk_one CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='One row: held by whoever changes the school\'s money.';
INSERT INTO school_desk (id) VALUES (1);

-- The fund the school belongs to and the accounts it posts to, entered by one person and approved by another. Another set
-- takes the place of the one in force, which is kept. waiting_one and current_one are 1 only while a set waits, or stands:
-- one of each. The two main accounts hold an account for each school and for each student on claim (school_accounts).
CREATE TABLE school_account_sets (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  fund_id            INT UNSIGNED NOT NULL,
  bank_account_id    INT UNSIGNED NOT NULL,
  held_account_id    INT UNSIGNED NOT NULL COMMENT 'money received that no charge takes',
  premium_account_id INT UNSIGNED NOT NULL COMMENT 'premium income',
  cost_account_id    INT UNSIGNED NOT NULL COMMENT 'claims, a cost',
  due_main_id        INT UNSIGNED NOT NULL COMMENT 'premiums due: an account under it for each school',
  claim_main_id      INT UNSIGNED NOT NULL COMMENT 'claim balances: an account under it for each student on claim',
  status             ENUM('waiting','approved','rejected','replaced') NOT NULL DEFAULT 'waiting',
  entered_by         INT UNSIGNED NOT NULL,
  entered_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by         INT UNSIGNED NULL,
  decided_at         DATETIME     NULL,
  reason             VARCHAR(255) NULL COMMENT 'why it was rejected',
  waiting_one        TINYINT(1)   NULL,
  current_one        TINYINT(1)   NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by         INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_account_sets_waiting (waiting_one),
  UNIQUE KEY uq_school_account_sets_current (current_one),
  CONSTRAINT fk_school_account_sets_fund FOREIGN KEY (fund_id) REFERENCES funds (id),
  CONSTRAINT fk_school_account_sets_bank FOREIGN KEY (bank_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_account_sets_held FOREIGN KEY (held_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_account_sets_premium FOREIGN KEY (premium_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_account_sets_cost FOREIGN KEY (cost_account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_account_sets_due FOREIGN KEY (due_main_id) REFERENCES main_accounts (id),
  CONSTRAINT fk_school_account_sets_claim FOREIGN KEY (claim_main_id) REFERENCES main_accounts (id),
  CONSTRAINT fk_school_account_sets_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_school_account_sets_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_school_account_sets_mains CHECK (due_main_id <> claim_main_id),
  CONSTRAINT ck_school_account_sets_waiting CHECK (waiting_one <=> IF(status = 'waiting', 1, NULL)),
  CONSTRAINT ck_school_account_sets_current CHECK (current_one <=> IF(status = 'approved', 1, NULL)),
  CONSTRAINT ck_school_account_sets_two CHECK (status IN ('waiting', 'rejected') OR decided_by <> entered_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The fund and the accounts the school posts to.';

-- The account opened for a school's premiums due, and for a student's claim: one of each under a main account.
CREATE TABLE school_accounts (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id INT UNSIGNED NOT NULL,
  main_id    INT UNSIGNED NOT NULL,
  school_id  INT UNSIGNED NULL,
  student_id INT UNSIGNED NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_accounts_account (account_id),
  UNIQUE KEY uq_school_accounts_school (main_id, school_id),
  UNIQUE KEY uq_school_accounts_student (main_id, student_id),
  CONSTRAINT fk_school_accounts_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_accounts_main FOREIGN KEY (main_id) REFERENCES main_accounts (id),
  CONSTRAINT fk_school_accounts_school FOREIGN KEY (school_id) REFERENCES school_schools (id),
  CONSTRAINT fk_school_accounts_student FOREIGN KEY (student_id) REFERENCES school_students (id),
  CONSTRAINT ck_school_accounts_whose CHECK ((school_id IS NULL) <> (student_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The ledger account of each school and of each student on claim.';

-- DOWN
DROP TABLE school_accounts;
DROP TABLE school_account_sets;
DROP TABLE school_desk;
