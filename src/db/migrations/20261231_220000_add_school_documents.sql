-- UP
-- What the school posts is a document of its own kind, so that it is reversed from the school's pages and never past them.
-- The kind is added to whatever kinds are there, so that another package's kinds stay whichever of the two runs first.
SET @kinds = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents' AND COLUMN_NAME = 'kind');
SET @kinds = CONCAT('ALTER TABLE documents MODIFY kind ', LEFT(@kinds, CHAR_LENGTH(@kinds) - 1), ',''school'') NOT NULL');
PREPARE add_kind FROM @kinds;
EXECUTE add_kind;
DEALLOCATE PREPARE add_kind;

-- DOWN
SET @kinds = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents' AND COLUMN_NAME = 'kind');
SET @kinds = CONCAT('ALTER TABLE documents MODIFY kind ', REPLACE(@kinds, ',''school''', ''), ' NOT NULL');
PREPARE remove_kind FROM @kinds;
EXECUTE remove_kind;
DEALLOCATE PREPARE remove_kind;
