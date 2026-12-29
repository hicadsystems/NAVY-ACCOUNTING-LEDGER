-- UP
-- Payroll keeps an address of each person (docs/reports/WP6R.md).
ALTER TABLE members ADD COLUMN address VARCHAR(255) NULL AFTER state_of_origin;

-- DOWN
ALTER TABLE members DROP COLUMN address;
