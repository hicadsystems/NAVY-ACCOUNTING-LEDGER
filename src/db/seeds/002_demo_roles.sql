-- DEMO roles besides Administrator, with the little each may use today. The privilege catalogue
-- comes from the module manifests and is synced before the seed files run; the Administrator
-- (full access) is given every privilege by that sync. A later module's seed grants its own
-- screens. Insert-only-missing and safe to rerun.

INSERT IGNORE INTO roles (name, description, full_access) VALUES
  ('Accountant', 'Enters and checks the accounts', 0),
  ('Approving Officer', 'Approves what another person entered', 0),
  ('Loans Officer', 'Handles members'' loans', 0),
  ('School Officer', 'Handles the school scheme', 0),
  ('Auditor', 'Views everything; changes nothing', 0);

-- Every role opens the dashboard and may read the Static Tables
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view' AND (p.screen = 'dashboard.home' OR p.screen LIKE 'tables.%')
 WHERE r.name IN ('Accountant', 'Approving Officer', 'Loans Officer', 'School Officer', 'Auditor');

-- The Accountant also keeps the Static Tables
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action IN ('add', 'edit', 'delete') AND p.screen LIKE 'tables.%'
 WHERE r.name = 'Accountant';

-- The Auditor views every screen and has no other action
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.action = 'view'
 WHERE r.name = 'Auditor';
