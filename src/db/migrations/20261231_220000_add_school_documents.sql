-- UP
-- What the school posts is a document of its own kind, so that it is reversed from the school's pages and never past them.
ALTER TABLE documents
  MODIFY kind ENUM('receipt','payment','journal','opening','payroll','investment','school') NOT NULL;

-- DOWN
ALTER TABLE documents
  MODIFY kind ENUM('receipt','payment','journal','opening','payroll','investment') NOT NULL;
