-- DEMO: which demo roles read the statements. Insert-only-missing and safe to rerun.

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view' AND p.screen = 'reports.statements'
 WHERE r.name IN ('Accountant', 'Approving Officer', 'Auditor');
