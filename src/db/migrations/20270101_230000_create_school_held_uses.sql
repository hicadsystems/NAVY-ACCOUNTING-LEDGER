-- UP
-- Money held, paid above or below the charge, pays the student's next charge (the owner, 01/01/2027). Nothing posted before
-- is changed: what an upload holds stays in its rows, and each use of it is a row here.

-- Money of a student that was held before the program, brought in with the old records. Nothing was posted for it here.
CREATE TABLE school_held_brought (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  student_id INT UNSIGNED  NOT NULL,
  account_id INT UNSIGNED  NOT NULL COMMENT 'the account the opening balances hold it on',
  amount     DECIMAL(19,2) NOT NULL,
  reason     VARCHAR(255)  NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  KEY idx_school_held_brought_student (student_id),
  CONSTRAINT fk_school_held_brought_student FOREIGN KEY (student_id) REFERENCES school_students (id),
  CONSTRAINT fk_school_held_brought_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT ck_school_held_brought_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Money of a student held before the program.';

-- Which row of an upload, or which money brought in, paid how much of which charge. It is posted in the document of the term
-- that made the charge, and no longer counts (is_live 0) once that term is reversed.
CREATE TABLE school_held_uses (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  term_id    INT UNSIGNED  NOT NULL COMMENT 'the term whose document posted it',
  charge_id  INT UNSIGNED  NOT NULL,
  line_id    INT UNSIGNED  NULL COMMENT 'the row of the upload that held it',
  brought_id INT UNSIGNED  NULL COMMENT 'or the money brought in',
  account_id INT UNSIGNED  NOT NULL COMMENT 'the account it was held on, debited',
  amount     DECIMAL(19,2) NOT NULL,
  is_live    TINYINT(1)    NOT NULL DEFAULT 1,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_held_uses_line (charge_id, line_id),
  UNIQUE KEY uq_school_held_uses_brought (charge_id, brought_id),
  KEY idx_school_held_uses_term (term_id, is_live),
  KEY idx_school_held_uses_line (line_id, is_live),
  KEY idx_school_held_uses_brought (brought_id, is_live),
  CONSTRAINT fk_school_held_uses_term FOREIGN KEY (term_id) REFERENCES school_terms (id),
  CONSTRAINT fk_school_held_uses_charge FOREIGN KEY (charge_id) REFERENCES school_charges (id),
  CONSTRAINT fk_school_held_uses_line FOREIGN KEY (line_id) REFERENCES school_upload_lines (id),
  CONSTRAINT fk_school_held_uses_brought FOREIGN KEY (brought_id) REFERENCES school_held_brought (id),
  CONSTRAINT fk_school_held_uses_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT ck_school_held_uses_amount CHECK (amount > 0),
  CONSTRAINT ck_school_held_uses_from CHECK ((line_id IS NULL) <> (brought_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What money held paid of which charge.';

-- of what is paid of a charge, the part that money held paid
ALTER TABLE school_charges
  ADD COLUMN held_paid DECIMAL(19,2) NOT NULL DEFAULT 0.00 COMMENT 'of paid, what money held paid when the charge was made' AFTER brought_paid,
  ADD CONSTRAINT ck_school_charges_held CHECK (held_paid >= 0 AND paid >= brought_paid + held_paid);

ALTER TABLE school_terms
  ADD COLUMN held_students INT UNSIGNED  NOT NULL DEFAULT 0 COMMENT 'the students whose money held paid of the charge' AFTER charged_total,
  ADD COLUMN held_total    DECIMAL(19,2) NOT NULL DEFAULT 0.00 COMMENT 'what it paid, in the same document' AFTER held_students;

-- DOWN
-- Refused once money held paid a charge or was brought in: the charges would no longer say what paid them.
SET @kept = (SELECT COUNT(*) FROM school_held_uses) + (SELECT COUNT(*) FROM school_held_brought);
SET @stop = IF(@kept = 0, 'DO 0', 'SELECT 1 FROM refused_because_money_held_was_used_or_brought_in');
PREPARE stop_when_used FROM @stop;
EXECUTE stop_when_used;
DEALLOCATE PREPARE stop_when_used;
ALTER TABLE school_terms DROP COLUMN held_total, DROP COLUMN held_students;
ALTER TABLE school_charges DROP CONSTRAINT ck_school_charges_held, DROP COLUMN held_paid;
DROP TABLE school_held_uses;
DROP TABLE school_held_brought;
