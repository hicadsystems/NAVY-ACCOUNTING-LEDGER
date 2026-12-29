-- UP
-- The member register: a read-only copy of payroll. Only a refresh and the settling of a number write these tables
-- (src/modules/members/members.refresh.repo.js); no screen, route or upload changes a member.

-- payroll's classes: the usual names until payroll sends its own
CREATE TABLE payroll_classes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code       VARCHAR(20)  NOT NULL,
  name       VARCHAR(100) NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payroll_classes_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Payroll classes, by payroll\'s own code.';

INSERT INTO payroll_classes (code, name) VALUES
  ('1', 'Officers'), ('2', 'Warrant Officers'), ('3', 'Rate A'), ('4', 'Rate B'), ('5', 'Rate C'), ('6', 'Trainees');

-- Everything points at id, never at a service number, which payroll can change. number_key is the number without
-- space / - . _ and in capitals: what numbers are matched by. A record joined to an older one (its number had
-- changed) stays, points at that one and gives up its key.
CREATE TABLE members (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  service_number  VARCHAR(50)  NOT NULL COMMENT 'as payroll writes it',
  number_key      VARCHAR(50)  NULL,
  full_name       VARCHAR(255) NOT NULL COMMENT 'surname and other names, written by the refresh',
  surname         VARCHAR(100) NULL,
  other_names     VARCHAR(150) NULL,
  rank_text       VARCHAR(100) NULL COMMENT 'the rank as payroll writes it',
  rank_id         INT UNSIGNED NULL COMMENT 'the same rank in the Rank table, when it is there',
  class_code      VARCHAR(20)  NULL,
  grade_level     VARCHAR(50)  NULL,
  grade_type      VARCHAR(50)  NULL,
  bank_code       VARCHAR(50)  NULL,
  bank_account    VARCHAR(50)  NULL,
  location        VARCHAR(100) NULL,
  command         VARCHAR(100) NULL,
  branch          VARCHAR(100) NULL,
  gender          VARCHAR(20)  NULL,
  birth_date      DATE         NULL,
  joined_on       DATE         NULL,
  promoted_on     DATE         NULL,
  phone           VARCHAR(50)  NULL,
  email           VARCHAR(150) NULL,
  state_of_origin VARCHAR(100) NULL,
  payroll_status  VARCHAR(50)  NULL,
  exit_type       VARCHAR(50)  NULL,
  date_left       DATE         NULL,
  status          ENUM('active','left','joined') NOT NULL DEFAULT 'active',
  in_payroll      TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '0 once a refresh no longer finds the number',
  gone_on         DATE         NULL COMMENT 'the day it was no longer found',
  joined_into_id  INT UNSIGNED NULL COMMENT 'the older record of the same person',
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by      INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_members_number (number_key),
  KEY idx_members_list (status, full_name),
  KEY idx_members_name (full_name),
  KEY idx_members_class (class_code),
  CONSTRAINT fk_members_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id),
  CONSTRAINT fk_members_joined FOREIGN KEY (joined_into_id) REFERENCES members (id),
  CONSTRAINT ck_members_joined CHECK ((status = 'joined') = (number_key IS NULL) AND (status = 'joined') = (joined_into_id IS NOT NULL)),
  CONSTRAINT ck_members_gone CHECK ((in_payroll = 0) = (gone_on IS NOT NULL) OR status = 'joined')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Members, copied from payroll.';

CREATE TABLE member_numbers (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id      INT UNSIGNED NOT NULL,
  service_number VARCHAR(50)  NOT NULL,
  number_key     VARCHAR(50)  NOT NULL,
  until_date     DATE         NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_numbers (member_id, number_key),
  KEY idx_member_numbers_key (number_key),
  CONSTRAINT fk_member_numbers_member FOREIGN KEY (member_id) REFERENCES members (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The service numbers a member had before.';

-- What a member owes for a past month follows the rank of that month, so a change of rank keeps the one before it
CREATE TABLE member_ranks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id  INT UNSIGNED NOT NULL,
  from_date  DATE         NOT NULL COMMENT 'the day a refresh first brought it',
  rank_id    INT UNSIGNED NULL,
  rank_text  VARCHAR(100) NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_ranks (member_id, from_date),
  CONSTRAINT fk_member_ranks_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_member_ranks_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The ranks payroll has given a member, by the day each came.';

CREATE TABLE member_family (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id    INT UNSIGNED NOT NULL,
  kind         ENUM('spouse','child','kin') NOT NULL,
  payroll_key  VARCHAR(190) NOT NULL COMMENT 'what tells one row of payroll from another',
  first_name   VARCHAR(100) NULL,
  last_name    VARCHAR(100) NULL,
  relationship VARCHAR(100) NULL,
  phone        VARCHAR(50)  NULL,
  kin_type     VARCHAR(50)  NULL,
  birth_date   DATE         NULL,
  married_on   DATE         NULL,
  active_text  VARCHAR(20)  NULL COMMENT 'payroll\'s own mark',
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_family (member_id, kind, payroll_key),
  CONSTRAINT fk_member_family_member FOREIGN KEY (member_id) REFERENCES members (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Spouses, children and next of kin, copied from payroll.';

-- the member ids the accounts already carry point at real members from now on
ALTER TABLE accounts
  ADD CONSTRAINT fk_accounts_member FOREIGN KEY (member_id) REFERENCES members (id);

-- a user account may belong to one member, and a member has one account at most
ALTER TABLE users
  ADD COLUMN member_id INT UNSIGNED NULL AFTER role_id,
  ADD UNIQUE KEY uq_users_member (member_id),
  ADD CONSTRAINT fk_users_member FOREIGN KEY (member_id) REFERENCES members (id);

-- DOWN
ALTER TABLE users
  DROP FOREIGN KEY fk_users_member;
ALTER TABLE users
  DROP KEY uq_users_member,
  DROP COLUMN member_id;
ALTER TABLE accounts
  DROP FOREIGN KEY fk_accounts_member;
DROP TABLE member_family;
DROP TABLE member_ranks;
DROP TABLE member_numbers;
DROP TABLE members;
DROP TABLE payroll_classes;
