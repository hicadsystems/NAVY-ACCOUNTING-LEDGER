-- DEMO: what each demo role may do in Payroll. The pay codes and the months are never seeded: npm run demo:members makes
-- them the way people do, from the made-up payroll. Insert-only-missing and safe to rerun.

-- The Accountant takes in and sends, and enters pay codes; another role approves
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'add', 'edit') AND p.screen IN ('payroll.months', 'payroll.codes')
 WHERE r.name = 'Accountant';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'approve') AND p.screen IN ('payroll.months', 'payroll.codes')
 WHERE r.name = 'Approving Officer';

-- The Auditor views every screen; those of this module are newer than 005
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view'
 WHERE r.name = 'Auditor';
