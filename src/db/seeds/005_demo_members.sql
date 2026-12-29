-- DEMO banks, and what each demo role may do in Personnel and Contribution. The members themselves are never seeded:
-- they come from payroll (npm run payroll:made-up makes one to read in development). Insert-only-missing and safe to
-- rerun.

INSERT IGNORE INTO ref_bank (name, code, branch, sort_order) VALUES
  ('Demo Marine Bank', '01', 'Apapa', 1),
  ('Harbour Trust Bank', '02', 'Marina', 2),
  ('Anchor Savings Bank', '03', 'Wuse', 3),
  ('Lagoon Commercial Bank', '04', 'Victoria Island', 4);

-- The Accountant enters and asks; another role approves
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'add', 'edit')
       AND p.screen IN ('members.register', 'members.refresh', 'members.beneficiaries', 'contributions.monthly', 'contributions.rates')
 WHERE r.name = 'Accountant';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'approve')
       AND p.screen IN ('members.register', 'members.refresh', 'members.beneficiaries', 'contributions.monthly', 'contributions.rates')
 WHERE r.name = 'Approving Officer';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view' AND p.screen = 'members.register'
 WHERE r.name IN ('Loans Officer', 'School Officer');

-- The Auditor views every screen; those of this module are newer than 002
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view'
 WHERE r.name = 'Auditor';
