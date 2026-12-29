-- UP
-- The school's own tables: the schools, their classes, the fees and the sums the scheme works with. A school or class is
-- never deleted once used: it is made inactive. Nothing here posts.
CREATE TABLE school_schools (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code             VARCHAR(8)   NOT NULL,
  name             VARCHAR(150) NOT NULL,
  level            ENUM('primary','secondary') NOT NULL COMMENT 'decides the classes, the fees, the charge and the claim sum',
  address          VARCHAR(255) NULL,
  city             VARCHAR(100) NULL,
  local_government VARCHAR(100) NULL,
  state_id         INT UNSIGNED NULL,
  strength         INT UNSIGNED NULL COMMENT 'the number of students the school says it has, in the scheme or not',
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by       INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_schools_code (code),
  UNIQUE KEY uq_school_schools_name (name),
  CONSTRAINT fk_school_schools_state FOREIGN KEY (state_id) REFERENCES ref_state (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The schools of the scheme.';

-- position: the order within the level. A new session moves each student to the next one (WP9)
CREATE TABLE school_classes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(50)  NOT NULL,
  level      ENUM('primary','secondary') NOT NULL,
  position   TINYINT UNSIGNED NOT NULL,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_classes_name (level, name),
  UNIQUE KEY uq_school_classes_position (level, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The classes of each level, in order.';

INSERT INTO school_classes (name, level, position) VALUES
  ('Primary 1', 'primary', 1), ('Primary 2', 'primary', 2), ('Primary 3', 'primary', 3), ('Primary 4', 'primary', 4), ('Primary 5', 'primary', 5), ('Primary 6', 'primary', 6),
  ('JSS 1', 'secondary', 1), ('JSS 2', 'secondary', 2), ('JSS 3', 'secondary', 3), ('SS 1', 'secondary', 4), ('SS 2', 'secondary', 5), ('SS 3', 'secondary', 6);

-- The school fee of a term, by level, parent's status and day or boarding: one of each. A fee taken from a claim is kept
-- with the claim (WP9), so changing one here changes no past one.
CREATE TABLE school_fees (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  session       CHAR(9)       CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '2026/2027',
  term          TINYINT UNSIGNED NOT NULL COMMENT '1, 2 or 3',
  level         ENUM('primary','secondary') NOT NULL,
  parent_status ENUM('Ratings', 'Officers', 'Civilians') NOT NULL,
  boarding      ENUM('day','boarding') NOT NULL,
  amount        DECIMAL(19,2) NOT NULL,
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by    INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_fees (session, term, level, parent_status, boarding),
  CONSTRAINT ck_school_fees_term CHECK (term BETWEEN 1 AND 3),
  CONSTRAINT ck_school_fees_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='School fees by session, term, level, parent status and type.';

-- The termly charge and the claim sum by level, each from a month on. One approved is never changed: new amounts are a new
-- row with a later month. approved_period and waiting_kind are what makes "one approved a month" and "one waiting" hold.
-- The first two are the old system's own (docs/decisions/Answers.md, S1): nobody entered them, so entered_by is empty.
CREATE TABLE school_amounts (
  id               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  kind             ENUM('charge','claim') NOT NULL,
  from_period      CHAR(6)       NOT NULL,
  primary_amount   DECIMAL(19,2) NOT NULL,
  secondary_amount DECIMAL(19,2) NOT NULL,
  status           ENUM('waiting','approved','rejected') NOT NULL DEFAULT 'waiting',
  entered_by       INT UNSIGNED  NULL,
  entered_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by       INT UNSIGNED  NULL,
  decided_at       DATETIME      NULL,
  reason           VARCHAR(255)  NULL,
  waiting_kind     VARCHAR(10)   NULL,
  approved_period  CHAR(6)       NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by       INT UNSIGNED  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_amounts_waiting (waiting_kind),
  UNIQUE KEY uq_school_amounts_approved (kind, approved_period),
  CONSTRAINT fk_school_amounts_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_school_amounts_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT ck_school_amounts_sums CHECK (primary_amount > 0 AND secondary_amount > 0),
  CONSTRAINT ck_school_amounts_waiting CHECK (waiting_kind <=> IF(status = 'waiting', kind, NULL)),
  CONSTRAINT ck_school_amounts_approved CHECK (approved_period <=> IF(status = 'approved', from_period, NULL)),
  CONSTRAINT ck_school_amounts_two CHECK (status <> 'approved' OR (entered_by IS NULL AND decided_by IS NULL) OR (entered_by IS NOT NULL AND decided_by IS NOT NULL AND decided_by <> entered_by))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The termly charge and the claim sum, by level and month.';

INSERT INTO school_amounts (kind, from_period, primary_amount, secondary_amount, status, approved_period) VALUES
  ('charge', '202601', '500.00', '1000.00', 'approved', '202601'), ('claim', '202601', '200000.00', '400000.00', 'approved', '202601');

-- DOWN
DROP TABLE school_amounts;
DROP TABLE school_fees;
DROP TABLE school_classes;
DROP TABLE school_schools;
