-- UP
-- Payroll keeps an address of each person and no branch (docs/reports/WP6R.md): the branch was never filled.
ALTER TABLE members ADD COLUMN address VARCHAR(255) NULL AFTER state_of_origin, DROP COLUMN branch;

-- DOWN
ALTER TABLE members ADD COLUMN branch VARCHAR(100) NULL AFTER command, DROP COLUMN address;
