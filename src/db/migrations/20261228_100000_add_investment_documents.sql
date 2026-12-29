-- UP
-- What an investment posts is a document of its own kind, so that it is reversed from the register and never past it.
ALTER TABLE documents
  MODIFY kind ENUM('receipt','payment','journal','opening','payroll','investment') NOT NULL;

-- DOWN
ALTER TABLE documents
  MODIFY kind ENUM('receipt','payment','journal','opening','payroll') NOT NULL;
