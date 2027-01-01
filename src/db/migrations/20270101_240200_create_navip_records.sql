-- UP
-- A member's NAVIP record: the day each rank was given, who is paid and where, and the batch it is scheduled in. One a member; a change
-- updates it, and what it was before is kept as a row of its history. It moves no money and needs no approval (F6).
CREATE TABLE navip_records (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id      INT UNSIGNED NOT NULL,
  batch          VARCHAR(30)  NOT NULL,
  beneficiary    VARCHAR(150) NOT NULL,
  bank_id        INT UNSIGNED NULL,
  account_number CHAR(10)     NULL,
  version        INT UNSIGNED NOT NULL DEFAULT 1,
  entered_by     INT UNSIGNED NOT NULL,
  entered_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_by     INT UNSIGNED NULL,
  changed_at     DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by     INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_navip_records_member (member_id),
  KEY idx_navip_records_batch (batch),
  CONSTRAINT fk_navip_records_member FOREIGN KEY (member_id) REFERENCES members (id),
  CONSTRAINT fk_navip_records_bank FOREIGN KEY (bank_id) REFERENCES ref_bank (id),
  CONSTRAINT fk_navip_records_entered FOREIGN KEY (entered_by) REFERENCES users (id),
  CONSTRAINT fk_navip_records_changed FOREIGN KEY (changed_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Navip: a member''s ranks and dates.';

CREATE TABLE navip_record_ranks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  record_id  INT UNSIGNED NOT NULL,
  rank_id    INT UNSIGNED NOT NULL,
  held_from  DATE         NOT NULL COMMENT 'the day the rank was given',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_navip_record_ranks (record_id, rank_id),
  CONSTRAINT fk_navip_record_ranks_record FOREIGN KEY (record_id) REFERENCES navip_records (id),
  CONSTRAINT fk_navip_record_ranks_rank FOREIGN KEY (rank_id) REFERENCES ref_rank (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='The date each rank of a Navip record was given.';

CREATE TABLE navip_record_history (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  record_id      INT UNSIGNED NOT NULL,
  version        INT UNSIGNED NOT NULL,
  batch          VARCHAR(30)  NOT NULL,
  beneficiary    VARCHAR(150) NOT NULL,
  bank_id        INT UNSIGNED NULL,
  account_number CHAR(10)     NULL,
  ranks          TEXT         NOT NULL COMMENT 'rank code and date, in the order of the Rank table',
  was_by         INT UNSIGNED NOT NULL COMMENT 'who saved the version that was replaced',
  was_at         DATETIME     NOT NULL,
  replaced_by    INT UNSIGNED NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_navip_record_history (record_id, version),
  CONSTRAINT fk_navip_record_history_record FOREIGN KEY (record_id) REFERENCES navip_records (id),
  CONSTRAINT fk_navip_record_history_bank FOREIGN KEY (bank_id) REFERENCES ref_bank (id),
  CONSTRAINT fk_navip_record_history_was FOREIGN KEY (was_by) REFERENCES users (id),
  CONSTRAINT fk_navip_record_history_by FOREIGN KEY (replaced_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='What a Navip record was before each change.';

-- DOWN
DROP TABLE navip_record_history;
DROP TABLE navip_record_ranks;
DROP TABLE navip_records;
