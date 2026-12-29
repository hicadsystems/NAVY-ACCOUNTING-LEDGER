-- UP
-- Payroll leaves the last deductions of people it no longer pays among its lines. They are taken in, named and never posted.
ALTER TABLE payroll_lines
  ADD COLUMN unpaid TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'payroll paid this person nothing in the month' AFTER amount,
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction','not-paid') NOT NULL DEFAULT 'new';

-- DOWN
UPDATE payroll_lines SET state = 'not-ours' WHERE state = 'not-paid';
ALTER TABLE payroll_lines
  DROP COLUMN unpaid,
  MODIFY COLUMN state ENUM('new','matched','no-member','no-code','not-ours','loan','repeated','not-above-zero','fraction') NOT NULL DEFAULT 'new';
