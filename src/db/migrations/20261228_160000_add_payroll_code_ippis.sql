-- UP
-- Whether payroll says a code comes through IPPIS (py_elementtype.ipis).
ALTER TABLE payroll_codes
  ADD COLUMN by_ippis TINYINT(1) NULL COMMENT 'payroll\'s own word; NULL when it does not say' AFTER description;

-- DOWN
ALTER TABLE payroll_codes DROP COLUMN by_ippis;
