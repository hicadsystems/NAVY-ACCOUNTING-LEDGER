-- DEMO: what each demo role may do in the School. The students are never seeded: npm run demo:school enters them the way
-- people do. Insert-only-missing and safe to rerun.

-- The School Officer enters; another role approves
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'add', 'edit') AND p.screen LIKE 'school.%'
 WHERE r.name = 'School Officer';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('view', 'approve') AND p.screen LIKE 'school.%'
 WHERE r.name = 'Approving Officer';

-- The Auditor views every screen; those of this module are newer than 006
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view'
 WHERE r.name = 'Auditor';
