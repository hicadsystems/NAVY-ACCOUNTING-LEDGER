-- UP
-- Bank: a Static Table. Its codes are the ones payroll uses, once they are known.
CREATE TABLE ref_bank (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(150) NOT NULL,
  code       VARCHAR(20)  NULL,
  branch     VARCHAR(100) NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ref_bank_name (name),
  UNIQUE KEY uq_ref_bank_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Who receives what is due to a member: the one thing about a member that is entered here. A change is a whole new
-- set that waits; approving it puts it in the place of the one in force, which is kept. One of each at a time.
CREATE TABLE beneficiary_sets (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id         INT UNSIGNED NOT NULL,
  status            ENUM('waiting','approved','replaced','rejected') NOT NULL DEFAULT 'waiting',
  version           INT UNSIGNED NOT NULL DEFAULT 1,
  entered_by        INT UNSIGNED NOT NULL,
  entered_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_by        INT UNSIGNED NULL,
  decided_by        INT UNSIGNED NULL,
  decided_at        DATETIME     NULL,
  reason            VARCHAR(255) NULL,
  replaced_at       DATETIME     NULL,
  waiting_member_id INT UNSIGNED NULL,
  current_member_id INT UNSIGNED NULL,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by        INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_beneficiary_sets_waiting (waiting_member_id),
  UNIQUE KEY uq_beneficiary_sets_current (current_member_id),
  KEY idx_beneficiary_sets_member (member_id, id),
  CONSTRAINT fk_beneficiary_sets_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_beneficiary_sets_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_beneficiary_sets_changed FOREIGN KEY (changed_by) REFERENCES users (id),
  CONSTRAINT fk_beneficiary_sets_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_beneficiary_sets_waiting CHECK (waiting_member_id <=> IF(status = 'waiting', member_id, NULL)),
  CONSTRAINT ck_beneficiary_sets_current CHECK (current_member_id <=> IF(status = 'approved', member_id, NULL)),
  CONSTRAINT ck_beneficiary_sets_two CHECK (status IN ('waiting', 'rejected') OR (decided_by <> entered_by AND (changed_by IS NULL OR decided_by <> changed_by)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The sets of beneficiaries of a member: waiting, in force and past.';

CREATE TABLE beneficiaries (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  set_id          INT UNSIGNED NOT NULL,
  position        INT UNSIGNED NOT NULL,
  name            VARCHAR(150) NOT NULL,
  relationship_id INT UNSIGNED NOT NULL,
  share           DECIMAL(5,2) NOT NULL COMMENT 'per cent',
  phone           VARCHAR(30)  NULL,
  address         VARCHAR(255) NULL,
  bank_id         INT UNSIGNED NULL,
  account_number  CHAR(10)     NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_beneficiaries (set_id, position),
  CONSTRAINT fk_beneficiaries_set FOREIGN KEY (set_id) REFERENCES beneficiary_sets (id) ON DELETE CASCADE,
  CONSTRAINT fk_beneficiaries_relationship FOREIGN KEY (relationship_id) REFERENCES ref_relationship (id),
  CONSTRAINT fk_beneficiaries_bank FOREIGN KEY (bank_id) REFERENCES ref_bank (id),
  CONSTRAINT ck_beneficiaries_share CHECK (share > 0 AND share <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The people of a set, and the share of each.';

-- DOWN
DROP TABLE beneficiaries;
DROP TABLE beneficiary_sets;
DROP TABLE ref_bank;
