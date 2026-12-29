-- DEMO: what each demo role may do in the Investment Register, and made-up companies. The accounts, the deposits and the
-- shares are never seeded: npm run demo:investments makes them the way people do. Insert-only-missing and safe to rerun.

-- The Accountant enters, the Approving Officer approves, the Auditor looks
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen = 'investments.register' AND p.action IN ('view', 'add', 'edit')
 WHERE r.name = 'Accountant';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen = 'investments.register' AND p.action IN ('view', 'approve')
 WHERE r.name = 'Approving Officer';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen = 'investments.register' AND p.action = 'view'
 WHERE r.name = 'Auditor';

INSERT IGNORE INTO investment_stocks (code, name) VALUES
  ('DEMCEM', 'Demo Cement Plc'), ('HARBHD', 'Harbour Trust Holdings Plc'), ('MARFOOD', 'Marine Foods Demo Plc');
