-- DEMO: what each demo role may do in Claim Processing and Navip. The claim types, the records and the claims are never
-- seeded: npm run demo:claims makes them the way people do. Insert-only-missing and safe to rerun.

-- The Accountant and the Loans Officer enter, the Approving Officer approves, the Auditor looks
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON (p.screen LIKE 'claims.%' OR p.screen LIKE 'navip.%') AND p.action IN ('view', 'add', 'edit')
 WHERE r.name IN ('Accountant', 'Loans Officer');

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON (p.screen LIKE 'claims.%' OR p.screen LIKE 'navip.%') AND p.action IN ('view', 'approve')
 WHERE r.name = 'Approving Officer';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON (p.screen LIKE 'claims.%' OR p.screen LIKE 'navip.%') AND p.action = 'view'
 WHERE r.name = 'Auditor';
