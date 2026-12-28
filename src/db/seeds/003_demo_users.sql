-- DEMO accounts, one for each role. Made-up people. The password of every one is Ledger@123
-- (README, "Demo accounts"). Never use them on a live system: deactivate them or change their
-- passwords. Insert-only-missing and safe to rerun.

INSERT IGNORE INTO users (username, password_hash, full_name, email, phone, role_id)
SELECT d.username,
       '$2a$10$qRBuc/B2AMH3SefjgY9RFuZPTi6X/wRoa8rjGnkh2DGbxwvqJhXra',
       d.full_name, d.email, d.phone, r.id
  FROM (
        SELECT 'admin' AS username, 'Adaeze Nwankwo' AS full_name, 'admin@example.test' AS email, '08000000001' AS phone, 'Administrator' AS role_name
        UNION ALL SELECT 'accountant', 'Ibrahim Danjuma', 'accountant@example.test', '08000000002', 'Accountant'
        UNION ALL SELECT 'approver', 'Funmilayo Adebayo', 'approver@example.test', '08000000003', 'Approving Officer'
        UNION ALL SELECT 'loans', 'Chinedu Okeke', 'loans@example.test', '08000000004', 'Loans Officer'
        UNION ALL SELECT 'school', 'Hadiza Bello', 'school@example.test', '08000000005', 'School Officer'
        UNION ALL SELECT 'auditor', 'Tamuno Briggs', 'auditor@example.test', '08000000006', 'Auditor'
       ) d
  JOIN roles r ON r.name = d.role_name;
