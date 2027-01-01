-- UP
-- What came from the old books: which record here each old one is. It lets the load be run again (scripts/import) without
-- bringing anything in twice, and without taking what a person has since put right for something different.
--   old_key     what the old books know it by: a code, or the old row's number
--   record_id   the record here, in the table of that kind (src/shared/old-records.js says which); it may be gone since
--   brought_in  1 when the load made the record, 0 when it was here already and is the same one
--   fund_code   of a main account: the fund it was given to in the fund file, for the balances that come later
CREATE TABLE old_records (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind       VARCHAR(20)  NOT NULL,
  old_key    VARCHAR(60)  NOT NULL,
  record_id  INT UNSIGNED NOT NULL,
  brought_in TINYINT(1)   NOT NULL,
  fund_code  CHAR(3)      NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_old_records (kind, old_key),
  KEY idx_old_records_record (kind, record_id),
  CONSTRAINT ck_old_records_fund CHECK (fund_code IS NULL OR kind = 'main')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Which record here each one of the old books is.';

-- DOWN
DROP TABLE old_records;
