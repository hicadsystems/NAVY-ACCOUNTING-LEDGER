-- DEMO funds, chart of accounts and what each demo role may do in Accounting. Every fund, code, account, bank and
-- rate here is made up. On a live system the funds and the chart are entered on the screens. The funds open at July
-- 2026 with nothing posted; npm run demo:books posts made-up documents through the engine, as people would.
-- Insert-only-missing and safe to rerun.

INSERT IGNORE INTO balance_sheet_lines (code, name) VALUES
  ('B10', 'Cash and Bank Balances'), ('B20', 'Investments'), ('B30', 'Loans to Members'), ('B40', 'Debtors'),
  ('L10', 'Members'' Contributions'), ('L20', 'Creditors'), ('C10', 'Accumulated Fund'), ('I10', 'Income'), ('E10', 'Expenses');

INSERT IGNORE INTO main_accounts (code, name, balance_sheet_line_id, kind, short_code)
SELECT d.code, d.name, l.id, d.kind, d.short_code
  FROM (
        SELECT '1010' AS code, 'Cash at Bank' AS name, 'B10' AS line, 'Bank' AS kind, 'BANK' AS short_code
        UNION ALL SELECT '1020', 'NHQ Trustee Accounts', 'B10', 'Bank', 'TRUSTEE'
        UNION ALL SELECT '1210', 'Investments', 'B20', 'Assets', 'INV'
        UNION ALL SELECT '1310', 'Welfare Loans to Members', 'B30', 'GL Account', 'WELOAN'
        UNION ALL SELECT '1320', 'Car Refurbishing Loans to Members', 'B30', 'GL Account', 'CARLOAN'
        UNION ALL SELECT '1410', 'Sundry Debtors', 'B40', 'Customers', 'DEBTORS'
        UNION ALL SELECT '2110', 'NAVIP Members'' Contributions', 'L10', 'GL Account', 'NVPCONT'
        UNION ALL SELECT '2120', 'Dependant Fund Members'' Contributions', 'L10', 'GL Account', 'DPFCONT'
        UNION ALL SELECT '2210', 'Sundry Creditors', 'L20', 'GL Account', 'CREDITORS'
        UNION ALL SELECT '3010', 'Accumulated Fund', 'C10', 'GL Account', 'ACCUM'
        UNION ALL SELECT '4010', 'Investment Income', 'I10', 'Income', 'INVINC'
        UNION ALL SELECT '4020', 'Loan Interest', 'I10', 'Income', 'LOANINT'
        UNION ALL SELECT '4090', 'Other Income', 'I10', 'Income', 'OTHINC'
        UNION ALL SELECT '5010', 'Bank Charges', 'E10', 'Mgt Expenses', 'BANKCHG'
        UNION ALL SELECT '5020', 'Administrative Expenses', 'E10', 'Mgt Expenses', 'ADMIN'
        UNION ALL SELECT '5030', 'Claims Paid', 'E10', 'Tech Expenses', 'CLAIMS'
       ) d
  JOIN balance_sheet_lines l ON l.code = d.line;

INSERT IGNORE INTO accounts (main_id, serial, code, name)
SELECT m.id, d.serial, CONCAT(d.main, '-', LPAD(d.serial, 4, '0')), d.name
  FROM (
        SELECT '1010' AS main, 1 AS serial, 'NAVIP Current Account, Demo Marine Bank' AS name
        UNION ALL SELECT '1010', 2, 'Dependant Fund Current Account, Harbour Trust Bank'
        UNION ALL SELECT '1010', 3, 'Welfare Loan Current Account, Demo Marine Bank'
        UNION ALL SELECT '1010', 4, 'Car Refurbishing Account, Anchor Savings Bank'
        UNION ALL SELECT '1020', 1, 'NHQ Trustee: NAVIP'
        UNION ALL SELECT '1020', 2, 'NHQ Trustee: Dependant Fund'
        UNION ALL SELECT '1020', 3, 'NHQ Trustee: Welfare Loan'
        UNION ALL SELECT '1020', 4, 'NHQ Trustee: Car Refurbishing'
        UNION ALL SELECT '1210', 1, 'Money Market Deposits'
        UNION ALL SELECT '1210', 2, 'Shares'
        UNION ALL SELECT '1410', 1, 'Sundry Debtors'
        UNION ALL SELECT '2210', 1, 'Sundry Creditors'
        UNION ALL SELECT '3010', 1, 'Accumulated Fund'
        UNION ALL SELECT '4010', 1, 'Interest on Deposits'
        UNION ALL SELECT '4010', 2, 'Dividends'
        UNION ALL SELECT '4020', 1, 'Interest on Member Loans'
        UNION ALL SELECT '4090', 1, 'Sundry Income'
        UNION ALL SELECT '5010', 1, 'Bank Charges'
        UNION ALL SELECT '5020', 1, 'Stationery and Printing'
        UNION ALL SELECT '5020', 2, 'Office Supplies'
        UNION ALL SELECT '5030', 1, 'Claims Paid to Members'
       ) d
  JOIN main_accounts m ON m.code = d.main;

INSERT IGNORE INTO funds (code, name, started_on, contribution_main_id, contributions_due, loan_main_id, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id)
SELECT d.code, d.name, d.started_on, c.id, d.due, l.id, b.id, t.id, i.id, n.id, s.id
  FROM (
        SELECT 'NVP' AS code, 'NAVIP' AS name, '2026-07-01' AS started_on, '2110' AS contribution, 'everyone' AS due, NULL AS loan, 1 AS own, '4010-0001' AS income
        UNION ALL SELECT 'DPF', 'Dependant Fund', '2026-07-01', '2120', 'sent', NULL, 2, '4010-0001'
        UNION ALL SELECT 'WLF', 'Welfare Loan Fund', '2026-07-01', NULL, 'everyone', '1310', 3, '4020-0001'
        UNION ALL SELECT 'CRF', 'Car Refurbishing Loan Fund', '2026-12-01', NULL, 'everyone', '1320', 4, '4020-0001'
       ) d
  LEFT JOIN main_accounts c ON c.code = d.contribution
  LEFT JOIN main_accounts l ON l.code = d.loan
  JOIN accounts b ON b.code = CONCAT('1010-000', d.own)
  JOIN accounts t ON t.code = CONCAT('1020-000', d.own)
  JOIN accounts i ON i.code = d.income
  JOIN accounts n ON n.code = '4020-0001'
  JOIN accounts s ON s.code = '3010-0001';

-- the first open month, only for a fund that has no month yet: the months after it are opened by month-end
INSERT INTO fund_periods (fund_id, open_fund_id, period, status)
SELECT f.id, f.id, DATE_FORMAT(f.started_on, '%Y%m'), 'open'
  FROM funds f
 WHERE f.code IN ('NVP', 'DPF', 'WLF', 'CRF')
   AND NOT EXISTS (SELECT 1 FROM (SELECT fund_id FROM fund_periods) p WHERE p.fund_id = f.id);

-- both are collected once a year, usually from June: which month it was is found from what comes
INSERT IGNORE INTO fund_collections (fund_id, from_year, how, usual_month)
SELECT id, 2026, 'year', 6 FROM funds WHERE code IN ('NVP', 'DPF');

INSERT IGNORE INTO fund_rates (fund_id, from_period, interest, rate)
SELECT f.id, d.from_period, 'Interest on deposits', d.rate
  FROM (SELECT '202601' AS from_period, 6.50 AS rate UNION ALL SELECT '202501', 6.00) d
  JOIN funds f ON f.code = 'NVP';

-- the Accountant enters, the Approving Officer approves; the Auditor's views come with 002_demo_roles.sql
INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen LIKE 'accounts.%' AND p.action IN ('view', 'add', 'edit', 'delete')
 WHERE r.name = 'Accountant';

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen LIKE 'accounts.%' AND p.action IN ('view', 'approve')
 WHERE r.name = 'Approving Officer';
