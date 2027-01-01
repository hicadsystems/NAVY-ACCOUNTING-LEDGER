-- UP
-- The terms, each begun once: started by one person, approved by another. The columns named live_ and the two of one hold a
-- value only while the row counts, and are what makes "one of each term", "one move from a term", "one present" and "one
-- waiting" hold. A term of before the program is brought in, with nobody's name on it.
CREATE TABLE school_terms (
  id                   INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  session              CHAR(9)       CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '2026/2027',
  term                 TINYINT UNSIGNED NOT NULL COMMENT '1, 2 or 3',
  starts_on            DATE          NOT NULL,
  kind                 ENUM('first','term','session','brought') NOT NULL COMMENT 'session: a new session also moves the classes up',
  from_term_id         INT UNSIGNED  NULL COMMENT 'the term it was moved from',
  status               ENUM('waiting','current','past','rejected','reversed') NOT NULL DEFAULT 'waiting',
  charged              INT UNSIGNED  NOT NULL DEFAULT 0 COMMENT 'the students charged',
  charged_total        DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  moved                INT UNSIGNED  NOT NULL DEFAULT 0 COMMENT 'the students moved up a class',
  graduated            INT UNSIGNED  NOT NULL DEFAULT 0 COMMENT 'the students who left from the last class',
  entered_by           INT UNSIGNED  NULL COMMENT 'NULL: brought in',
  entered_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by           INT UNSIGNED  NULL,
  decided_at           DATETIME      NULL,
  reject_reason        VARCHAR(255)  NULL,
  document_id          INT UNSIGNED  NULL COMMENT 'NULL also when there was nobody to charge',
  reversal_by          INT UNSIGNED  NULL COMMENT 'who asked for the reversal; a second person approves it',
  reversal_at          DATETIME      NULL,
  reversal_reason      VARCHAR(255)  NULL,
  reversal_refused_by  INT UNSIGNED  NULL,
  reversal_refused     VARCHAR(255)  NULL COMMENT 'why the last one asked for was refused',
  reversed_by          INT UNSIGNED  NULL,
  reversed_at          DATETIME      NULL,
  reversal_document_id INT UNSIGNED  NULL,
  version              INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT 'goes up with every change: what is approved is what was seen',
  created_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by           INT UNSIGNED  NULL,
  live_session         CHAR(9)       CHARACTER SET ascii COLLATE ascii_bin NULL,
  live_from_id         INT UNSIGNED  NULL,
  current_one          TINYINT(1)    NULL,
  waiting_one          TINYINT(1)    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_terms_live (live_session, term),
  UNIQUE KEY uq_school_terms_from (live_from_id),
  UNIQUE KEY uq_school_terms_current (current_one),
  UNIQUE KEY uq_school_terms_waiting (waiting_one),
  UNIQUE KEY uq_school_terms_document (document_id),
  UNIQUE KEY uq_school_terms_reversal (reversal_document_id),
  CONSTRAINT fk_school_terms_document FOREIGN KEY (document_id) REFERENCES documents (id),
  CONSTRAINT fk_school_terms_reversal FOREIGN KEY (reversal_document_id) REFERENCES documents (id),
  CONSTRAINT fk_school_terms_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_school_terms_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT fk_school_terms_asked FOREIGN KEY (reversal_by) REFERENCES users (id),
  CONSTRAINT fk_school_terms_refused FOREIGN KEY (reversal_refused_by) REFERENCES users (id),
  CONSTRAINT fk_school_terms_reversed FOREIGN KEY (reversed_by) REFERENCES users (id),
  CONSTRAINT fk_school_terms_from FOREIGN KEY (from_term_id) REFERENCES school_terms (id),
  CONSTRAINT ck_school_terms_term CHECK (term BETWEEN 1 AND 3),
  CONSTRAINT ck_school_terms_from CHECK ((kind IN ('term', 'session')) = (from_term_id IS NOT NULL)),
  CONSTRAINT ck_school_terms_live CHECK (live_session <=> IF(status IN ('waiting', 'current', 'past'), session, NULL) AND live_from_id <=> IF(status IN ('waiting', 'current', 'past'), from_term_id, NULL)),
  CONSTRAINT ck_school_terms_one CHECK (current_one <=> IF(status = 'current', 1, NULL) AND waiting_one <=> IF(status = 'waiting', 1, NULL)),
  CONSTRAINT ck_school_terms_two CHECK (status NOT IN ('current', 'past', 'reversed') OR (kind = 'brought' AND entered_by IS NULL) OR decided_by <> entered_by),
  CONSTRAINT ck_school_terms_undone CHECK (status <> 'reversed' OR (reversed_by <> reversal_by AND (reversal_document_id IS NULL) = (document_id IS NULL)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The terms of the scheme, each begun once.';

-- Who a new session moved, so that it can be put back whole: up to to_class_id, or out of the school when that is empty.
CREATE TABLE school_term_students (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  term_id       INT UNSIGNED NOT NULL,
  student_id    INT UNSIGNED NOT NULL,
  from_class_id INT UNSIGNED NOT NULL,
  to_class_id   INT UNSIGNED NULL,
  was           ENUM('active','on_claim') NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by    INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_term_students (term_id, student_id),
  CONSTRAINT fk_school_term_students_term FOREIGN KEY (term_id) REFERENCES school_terms (id),
  CONSTRAINT fk_school_term_students_student FOREIGN KEY (student_id) REFERENCES school_students (id),
  CONSTRAINT fk_school_term_students_from FOREIGN KEY (from_class_id) REFERENCES school_classes (id),
  CONSTRAINT fk_school_term_students_to FOREIGN KEY (to_class_id) REFERENCES school_classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The students a new session moved.';

-- What a student is charged for a term: once. account_id is the school's own account it was posted to. `paid` is
-- brought_paid and what the posted uploads applied to it. is_live is 0 once the term that charged it is reversed.
-- A defaulter owes the whole of what is not paid, and may still pay.
CREATE TABLE school_charges (
  id                  INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  term_id             INT UNSIGNED  NOT NULL,
  student_id          INT UNSIGNED  NOT NULL,
  school_id           INT UNSIGNED  NOT NULL COMMENT 'the school the student was in when charged',
  account_id          INT UNSIGNED  NOT NULL,
  origin              ENUM('charged','brought') NOT NULL DEFAULT 'charged' COMMENT 'brought: it stood before the program, so nothing was posted for it here',
  amount              DECIMAL(19,2) NOT NULL,
  paid                DECIMAL(19,2) NOT NULL DEFAULT 0.00,
  brought_paid        DECIMAL(19,2) NOT NULL DEFAULT 0.00 COMMENT 'of paid, what was paid before the program',
  is_live             TINYINT(1)    NOT NULL DEFAULT 1,
  defaulter_on        DATE          NULL,
  defaulter_reason    VARCHAR(255)  NULL,
  defaulter_by        INT UNSIGNED  NULL,
  defaulter_upload_id INT UNSIGNED  NULL COMMENT 'the upload that recorded it, when one did',
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by          INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_charges (term_id, student_id),
  KEY idx_school_charges_school (term_id, school_id, is_live),
  KEY idx_school_charges_student (student_id, is_live),
  KEY idx_school_charges_defaulter (defaulter_on, is_live),
  KEY idx_school_charges_account (account_id, is_live),
  CONSTRAINT fk_school_charges_term FOREIGN KEY (term_id) REFERENCES school_terms (id),
  CONSTRAINT fk_school_charges_student FOREIGN KEY (student_id) REFERENCES school_students (id),
  CONSTRAINT fk_school_charges_school FOREIGN KEY (school_id) REFERENCES school_schools (id),
  CONSTRAINT fk_school_charges_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT fk_school_charges_defaulter FOREIGN KEY (defaulter_by) REFERENCES users (id),
  CONSTRAINT ck_school_charges_sums CHECK (amount > 0 AND brought_paid >= 0 AND paid >= brought_paid AND paid <= amount),
  CONSTRAINT ck_school_charges_live CHECK (is_live = 1 OR paid = 0),
  CONSTRAINT ck_school_charges_defaulter CHECK ((defaulter_on IS NULL) = (defaulter_reason IS NULL) AND (defaulter_on IS NOT NULL OR (defaulter_by IS NULL AND defaulter_upload_id IS NULL)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The termly charge of each student.';

-- what a new session and a claim write in a student's history
ALTER TABLE school_student_events
  MODIFY kind ENUM('enrolled','changed','linked','left','returned','promoted','claim') NOT NULL;

-- DOWN
DELETE FROM school_student_events WHERE kind IN ('promoted', 'claim');
ALTER TABLE school_student_events
  MODIFY kind ENUM('enrolled','changed','linked','left','returned') NOT NULL;
DROP TABLE school_charges;
DROP TABLE school_term_students;
DROP TABLE school_terms;
