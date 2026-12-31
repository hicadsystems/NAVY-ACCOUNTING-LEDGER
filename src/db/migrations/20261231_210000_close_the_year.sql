-- UP
-- Close the Year (A5, docs/legacy/sql/what-the-procedures-say.md): December closes together with its year. The balances of the fund's income and
-- expense accounts go to its Surplus Account in one document of a kind of its own, dated 31 December.

-- the kind is added to whatever kinds are there, so that another package's kinds stay whichever of the two runs first
SET @kinds = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents' AND COLUMN_NAME = 'kind');
SET @kinds = CONCAT('ALTER TABLE documents MODIFY kind ', LEFT(@kinds, CHAR_LENGTH(@kinds) - 1), ',''closing'') NOT NULL');
PREPARE add_kind FROM @kinds;
EXECUTE add_kind;
DEALLOCATE PREPARE add_kind;

-- the entries that close years are few, and read by every statement
ALTER TABLE journal_entries
  ADD KEY idx_journal_entries_kind (kind, fund_id);

-- a December closed with its year says so, and names what was posted: nothing when income and expense stood at nil.
-- One closed before this, as a month only, says 0: its income and expenses go to the Surplus Account with the next year that is closed
ALTER TABLE fund_periods
  ADD COLUMN year_end            TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'closed together with its year' AFTER closed_at,
  ADD COLUMN closing_document_id INT UNSIGNED NULL COMMENT 'the document that closed the year; NULL when there was nothing to post' AFTER year_end,
  ADD UNIQUE KEY uq_fund_periods_closing (closing_document_id),
  ADD CONSTRAINT fk_fund_periods_closing FOREIGN KEY (closing_document_id) REFERENCES documents (id),
  ADD CONSTRAINT ck_fund_periods_year_end CHECK ((year_end = 0 AND closing_document_id IS NULL) OR (year_end = 1 AND status = 'closed' AND period LIKE '____12'));

-- a December that was sent as a month only is sent again, from Year End Processing, where the one who sends it sees what will be posted
INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'month_end_requests', CONCAT(f.code, ' ', r.period),
       JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'waiting', 'to', 'rejected'),
                  JSON_OBJECT('field', 'reason', 'from', NULL, 'to', 'December closes with the year now. Send it again from Year End Processing.'))
  FROM month_end_requests r JOIN funds f ON f.id = r.fund_id WHERE r.status = 'waiting' AND r.period LIKE '____12' ORDER BY r.id;
UPDATE month_end_requests SET status = 'rejected', waiting_fund_id = NULL, decided_at = NOW(), reason = 'December closes with the year now. Send it again from Year End Processing.'
 WHERE status = 'waiting' AND period LIKE '____12';

-- run again after its way back: the years that were closed are marked again. The journal kept them
UPDATE documents d JOIN journal_entries e ON e.id = d.entry_id AND e.kind = 'closing' AND e.reverses_id IS NULL SET d.kind = 'closing';
UPDATE fund_periods p
  JOIN journal_entries e ON e.fund_id = p.fund_id AND e.period = p.period AND e.kind = 'closing' AND e.reverses_id IS NULL
  JOIN documents d ON d.entry_id = e.id AND d.status = 'posted'
   SET p.year_end = 1, p.closing_document_id = d.id WHERE p.status = 'closed';

-- DOWN
-- What was posted stays posted: a document that closed a year becomes a journal, and the journal keeps its kind. A year that was closed with nothing to
-- post is a closed December like any other.
ALTER TABLE fund_periods
  DROP CONSTRAINT ck_fund_periods_year_end,
  DROP FOREIGN KEY fk_fund_periods_closing,
  DROP KEY uq_fund_periods_closing,
  DROP COLUMN closing_document_id,
  DROP COLUMN year_end;

ALTER TABLE journal_entries
  DROP KEY idx_journal_entries_kind;

UPDATE documents SET kind = 'journal' WHERE kind = 'closing';
SET @kinds = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents' AND COLUMN_NAME = 'kind');
SET @kinds = CONCAT('ALTER TABLE documents MODIFY kind ', REPLACE(@kinds, ',''closing''', ''), ' NOT NULL');
PREPARE drop_kind FROM @kinds;
EXECUTE drop_kind;
DEALLOCATE PREPARE drop_kind;
