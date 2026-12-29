-- UP
-- Each reading of payroll, and what it changed. A run that was cut off stays 'running' until the next one, which
-- holds the lock and so knows it is dead.
CREATE TABLE member_refreshes (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  status       ENUM('running','done','stopped','failed') NOT NULL DEFAULT 'running',
  started_by   INT UNSIGNED NULL COMMENT 'NULL is the daily job',
  started_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at  DATETIME     NULL,
  allowed_gone INT UNSIGNED NULL COMMENT 'how many a person agreed may go, after a run stopped to ask',
  people       INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'people payroll sent',
  added        INT UNSIGNED NOT NULL DEFAULT 0,
  changed      INT UNSIGNED NOT NULL DEFAULT 0,
  has_left     INT UNSIGNED NOT NULL DEFAULT 0,
  returned     INT UNSIGNED NOT NULL DEFAULT 0,
  renumbered   INT UNSIGNED NOT NULL DEFAULT 0,
  gone         INT UNSIGNED NOT NULL DEFAULT 0,
  problem      VARCHAR(500) NULL,
  missing      JSON         NULL COMMENT 'the tables and columns payroll did not send',
  notices      JSON         NULL COMMENT 'rows that need a look in payroll',
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by   INT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_member_refreshes_status (status, id),
  CONSTRAINT fk_member_refreshes_by FOREIGN KEY (started_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The readings of payroll.';

CREATE TABLE member_refresh_changes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  refresh_id INT UNSIGNED NOT NULL,
  member_id  INT UNSIGNED NOT NULL,
  kind       ENUM('added','changed','left','returned','renumbered','gone') NOT NULL,
  field      VARCHAR(60)  NULL,
  was        VARCHAR(255) NULL,
  is_now     VARCHAR(255) NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_member_refresh_changes (refresh_id, kind, id),
  KEY idx_member_refresh_member (member_id),
  CONSTRAINT fk_refresh_changes_refresh FOREIGN KEY (refresh_id) REFERENCES member_refreshes (id),
  CONSTRAINT fk_refresh_changes_member FOREIGN KEY (member_id) REFERENCES members (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What each reading of payroll changed.';

-- Who a number that disappeared is now, or whether two numbers are one person: never guessed. One person proposes and
-- another approves. One question stands for a member at a time: open_member_id is the member while it does.
CREATE TABLE member_settlements (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id      INT UNSIGNED NOT NULL COMMENT 'the older record, whose id is kept',
  kind           ENUM('gone','double') NOT NULL,
  suggested_id   INT UNSIGNED NULL COMMENT 'someone it may be: shown, never applied by itself',
  refresh_id     INT UNSIGNED NOT NULL,
  status         ENUM('open','proposed','settled','closed') NOT NULL DEFAULT 'open',
  answer         ENUM('same','different') NULL,
  other_id       INT UNSIGNED NULL COMMENT 'the newer record of the same person',
  reason         VARCHAR(255) NULL,
  proposed_by    INT UNSIGNED NULL,
  proposed_at    DATETIME     NULL,
  decided_by     INT UNSIGNED NULL,
  decided_at     DATETIME     NULL,
  refused_by     INT UNSIGNED NULL,
  refused_reason VARCHAR(255) NULL,
  version        INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'so that what is approved is what was seen',
  open_member_id INT UNSIGNED NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by     INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_settlements_open (open_member_id),
  KEY idx_member_settlements_status (status, id),
  CONSTRAINT fk_settlements_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_settlements_suggested FOREIGN KEY (suggested_id) REFERENCES members (id),
  CONSTRAINT fk_settlements_other FOREIGN KEY (other_id) REFERENCES members (id),
  CONSTRAINT fk_settlements_refresh FOREIGN KEY (refresh_id) REFERENCES member_refreshes (id),
  CONSTRAINT fk_settlements_proposed FOREIGN KEY (proposed_by) REFERENCES users (id),
  CONSTRAINT fk_settlements_decided FOREIGN KEY (decided_by) REFERENCES users (id),
  CONSTRAINT fk_settlements_refused FOREIGN KEY (refused_by) REFERENCES users (id),
  CONSTRAINT ck_settlements_open CHECK (open_member_id <=> IF(status IN ('open', 'proposed'), member_id, NULL)),
  CONSTRAINT ck_settlements_two CHECK (decided_by IS NULL OR decided_by <> proposed_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Service numbers to settle.';

INSERT IGNORE INTO settings (setting_key, value, description) VALUES
  ('members.gone_percent', '5', 'A refresh that would mark more than this share of the members as gone stops and asks');

-- DOWN
DELETE FROM settings WHERE setting_key = 'members.gone_percent';
DROP TABLE member_settlements;
DROP TABLE member_refresh_changes;
DROP TABLE member_refreshes;
