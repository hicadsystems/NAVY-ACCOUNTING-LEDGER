-- UP
-- Parents and guardians who are not members. One person may be the parent of one student and the guardian of another.
CREATE TABLE school_people (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  surname         VARCHAR(100) NOT NULL,
  other_names     VARCHAR(150) NOT NULL,
  relationship_id INT UNSIGNED NOT NULL,
  phone           VARCHAR(30)  NOT NULL,
  email           VARCHAR(150) NULL,
  address         VARCHAR(255) NULL,
  is_parent       TINYINT(1)   NOT NULL DEFAULT 0,
  is_guardian     TINYINT(1)   NOT NULL DEFAULT 0,
  version         INT UNSIGNED NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_people (surname, other_names, phone),
  CONSTRAINT fk_school_people_relationship FOREIGN KEY (relationship_id) REFERENCES ref_relationship (id),
  CONSTRAINT ck_school_people_role CHECK (is_parent = 1 OR is_guardian = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Civilian parents and guardians.';

-- A student has one parent (a member or a civilian), or a guardian when no parent is recorded, or nobody yet: an old record
-- holds a parent's name only, and waits under To Link for a person to choose who it is.
--   reg_key       the registration number without spaces and in capitals: what makes it unique
--   child_key     the row of the member's children in payroll, when the child was picked there
--   birth_date    or, where only an age is known (an old file), the age and the day it was true
--   given_status  the parent's status as given, while no parent is linked; a linked parent's is worked out
--   status        on_claim is set by an approved claim and by nothing else (WP9)
CREATE TABLE school_students (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  reg_number      VARCHAR(30)  NOT NULL,
  reg_key         VARCHAR(30)  NOT NULL,
  surname         VARCHAR(100) NOT NULL,
  first_name      VARCHAR(100) NOT NULL,
  middle_name     VARCHAR(100) NULL,
  full_name       VARCHAR(305) NOT NULL COMMENT 'surname, first and middle name, written with them',
  gender          ENUM('female','male') NOT NULL,
  birth_date      DATE         NULL,
  age_given       TINYINT UNSIGNED NULL,
  age_given_on    DATE         NULL,
  phone           VARCHAR(30)  NULL,
  email           VARCHAR(150) NULL,
  school_id       INT UNSIGNED NOT NULL,
  class_id        INT UNSIGNED NOT NULL,
  class_category  VARCHAR(50)  NULL,
  boarding        ENUM('day','boarding') NOT NULL,
  member_id       INT UNSIGNED NULL,
  child_key       VARCHAR(190) NULL,
  parent_id       INT UNSIGNED NULL,
  guardian_id     INT UNSIGNED NULL,
  old_parent_name VARCHAR(255) NULL,
  given_status    ENUM('Ratings', 'Officers', 'Civilians') NULL,
  status          ENUM('active','on_claim','left') NOT NULL DEFAULT 'active',
  enrolled_on     DATE         NOT NULL,
  left_on         DATE         NULL,
  left_reason     ENUM('graduated','suspended','expelled','death','absconded') NULL,
  version         INT UNSIGNED NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_students_reg (reg_key),
  UNIQUE KEY uq_school_students_child (member_id, child_key),
  UNIQUE KEY uq_school_students_member (member_id, first_name, birth_date),
  UNIQUE KEY uq_school_students_parent (parent_id, first_name, birth_date),
  KEY idx_school_students_list (status, full_name),
  KEY idx_school_students_name (full_name),
  KEY idx_school_students_school (school_id, status),
  CONSTRAINT fk_school_students_school FOREIGN KEY (school_id) REFERENCES school_schools (id),
  CONSTRAINT fk_school_students_class FOREIGN KEY (class_id) REFERENCES school_classes (id),
  CONSTRAINT fk_school_students_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_school_students_parent FOREIGN KEY (parent_id) REFERENCES school_people (id),
  CONSTRAINT fk_school_students_guardian FOREIGN KEY (guardian_id) REFERENCES school_people (id),
  CONSTRAINT ck_school_students_parent CHECK ((member_id IS NOT NULL) + (parent_id IS NOT NULL) + (guardian_id IS NOT NULL) <= 1),
  CONSTRAINT ck_school_students_child CHECK (child_key IS NULL OR member_id IS NOT NULL),
  CONSTRAINT ck_school_students_age CHECK ((birth_date IS NOT NULL AND age_given IS NULL AND age_given_on IS NULL) OR (birth_date IS NULL AND age_given IS NOT NULL AND age_given_on IS NOT NULL)),
  CONSTRAINT ck_school_students_left CHECK ((status = 'left') = (left_on IS NOT NULL) AND (status = 'left') = (left_reason IS NOT NULL)),
  CONSTRAINT ck_school_students_dates CHECK (left_on IS NULL OR left_on >= enrolled_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The students of the school scheme.';

-- What happened to a student, in the words shown. It is added to and never changed.
CREATE TABLE school_student_events (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id  INT UNSIGNED NOT NULL,
  kind        ENUM('enrolled','changed','linked','left','returned') NOT NULL,
  happened_on DATE         NOT NULL,
  what        TEXT         NOT NULL,
  reason      VARCHAR(255) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_school_student_events (student_id, happened_on),
  CONSTRAINT fk_school_student_events_student FOREIGN KEY (student_id) REFERENCES school_students (id),
  CONSTRAINT fk_school_student_events_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The history of each student.';

-- DOWN
DROP TABLE school_student_events;
DROP TABLE school_students;
DROP TABLE school_people;
