/*
 * old names: Search Screens by the old system's names. Every old page and job whose screen is built, with the tab
 * or dialog where it is done now, and the old system's spelling mistakes found as well: what is typed and what is
 * searched are both put right first. A package that builds a screen adds its old names here, from the approved
 * demo's list (docs/design/demo/77-old-names.js).
 *
 *   searchKey(text)   the form two names are compared in
 *   OLD_JOBS          [module, old name, route, { may, intent, also }]
 *     may      [screen, action] the job needs; without it, the page's own view privilege is enough
 *     intent   what the page is asked to do when it opens (core/router.js): { tab, open, mode }
 *     also     other names the old system used for it
 */
export const searchKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')
  .replace(/rec(ie|ei)ve?able/g, 'receivable').replace(/reciept/g, 'receipt').replace(/personn?els?/g, 'personnel')
  .replace(/suplus/g, 'surplus').replace(/balsheet/g, 'balancesheet').replace(/cliam/g, 'claim')
  .replace(/registra(?!r)/g, 'registrar').replace(/payp(e|a)?rr?ank/g, 'payperrank');

const add = (screen) => [screen, 'add'];

export const OLD_JOBS = [
  // Document Processing
  ['accounts', 'Document Enquiry', 'accounts/documents', { also: ['Receipt Number'] }],
  ['accounts', 'Document Capture', 'accounts/documents', { may: add('accounts.documents'), intent: { open: 'receipt' } }],
  ['accounts', 'Payment Capture', 'accounts/documents', { may: add('accounts.documents'), intent: { open: 'payment' } }],
  ['accounts', 'Document Reversal', 'accounts/documents', { may: add('accounts.documents'), intent: { tab: 'posted' }, also: ['Batch Number'] }],
  ['accounts', 'Chart of Account', 'accounts/chart', { intent: { tab: 'accounts' }, also: ['Chart of Account List'] }],
  ['accounts', 'Create Chart of Account', 'accounts/chart', { may: add('accounts.chart'), intent: { tab: 'accounts', open: true } }],
  ['accounts', 'Main Account', 'accounts/chart', { intent: { tab: 'mains' }, also: ['Main Account List'] }],
  ['accounts', 'Create Main Account', 'accounts/chart', { may: add('accounts.chart'), intent: { tab: 'mains', open: true } }],
  ['accounts', 'Balance Sheet', 'accounts/chart', { intent: { tab: 'lines' }, also: ['Balance Sheet List'] }],
  ['accounts', 'Create Balance Sheet', 'accounts/chart', { may: add('accounts.chart'), intent: { tab: 'lines', open: true } }],
  ['accounts', 'Fund Type', 'accounts/funds', { also: ['Fund Type List'] }],
  ['accounts', 'Create Fund Type', 'accounts/funds', { may: add('accounts.funds'), intent: { open: true } }],
  // Personnel: a person's beneficiaries are on their record, so the old Beneficiary page opens the list to pick them
  ['members', 'Active Personnel', 'members', { intent: { tab: 'active' }, also: ['Personnels', 'Person'] }],
  ['members', 'In-Active Personnel', 'members', { intent: { tab: 'left' }, also: ['Inactive Personels'] }],
  ['members', 'Beneficiary', 'members', { may: ['members.beneficiaries', 'view'] }],
  // Contribution
  ['contributions', 'Contribution Generated', 'contributions/monthly', {}],
  ['contributions', 'Contribution Discrepancy', 'contributions/discrepancies', { also: ['Discrepancy Report', 'Variance'] }],
  ['contributions', 'Pay Per-Rank', 'contributions/rates', { also: ['Payperrank List', 'PFFundRate', 'Contribution Rates'] }],
  ['contributions', 'Create Payperrank', 'contributions/rates', { may: add('contributions.rates'), intent: { open: true }, also: ['Create Pay Per-Rank'] }],
  // Payroll: the old Update pages posted what an upload brought; now it is read from payroll
  ['payroll', 'Contribution Update', 'payroll/months', { also: ['Update'] }],
  ['payroll', 'Loan Update', 'payroll/months', {}],
  // Loan Processing
  ['loans', 'Loan Register', 'loans', { intent: { tab: 'approve' } }],
  ['loans', 'Loan Application', 'loans', { may: add('loans.register'), intent: { open: 'new' }, also: ['Loan Application Register List', 'Loan Processing'] }],
  ['loans', 'Loan Application Upload', 'loans', { may: add('loans.register'), intent: { open: 'upload' }, also: ['Loan Upload'] }],
  ['loans', 'Approve Loan', 'loans', { intent: { tab: 'approve' }, also: ['Loan Register Approve Loan', 'Loan Approval'] }],
  ['loans', 'Loan Register Progressing', 'loans', { intent: { tab: 'progressing' } }],
  ['loans', 'Loan Enquiry', 'loans', { intent: { tab: 'all' } }],
  ['loans', 'Batch Approval', 'loans/payments', { intent: { open: 'new' } }],
  ['loans', 'Loan Repayment', 'loans/repayments', { also: ['Loan Repayment Generated', 'Generate Repayment'] }],
  ['loans', 'Loan Repayment Upload', 'loans/repayments', { may: add('loans.repayments'), intent: { open: 'upload' }, also: ['Loan Disc Upload'] }],
  ['loans', 'Loan Discrepancy', 'loans/repayments', { intent: { tab: 'discrepancy' }, also: ['Loan Discrepancy Report'] }],
  ['loans', 'Loan Reversal', 'loans/repayments', { may: add('loans.repayments'), intent: { tab: 'outside' } }],
  ['loans', 'Loan Type', 'loans/types', { intent: { tab: 'types' }, also: ['Loan Type List'] }],
  ['loans', 'Create Loan Type', 'loans/types', { may: add('loans.types'), intent: { tab: 'types', open: true } }],
  ['loans', 'Review Loan Type', 'loans/types', { intent: { tab: 'rates' } }],
  ['loans', 'Loan Per Rank', 'loans/types', { intent: { tab: 'limits' }, also: ['LoanPerRank List', 'Create LoanPerRank'] }],
  ['loans', 'Batch List', 'loans/reports', { intent: { tab: 'batch' } }],
  ['loans', 'Receivable List', 'loans/reports', { intent: { tab: 'receivables' }, also: ['Loan Receivable'] }],
  ['loans', 'Loan Summary', 'loans/reports', { intent: { tab: 'summary' }, also: ['Loan Summary List'] }],
  ['loans', 'Loan Position', 'loans/reports', { intent: { tab: 'position' }, also: ['Loan Account'] }],
  ['loans', 'Loan Register Report', 'loans/reports', { intent: { tab: 'register' } }],
  // Claim Processing
  ['claims', 'Claim Application', 'claims', { may: add('claims.register'), intent: { open: 'new' }, also: ['Claim Processing', 'Claim Register'] }],
  ['claims', 'Claim Application Upload', 'claims', { may: add('claims.register'), intent: { open: 'upload' }, also: ['Claim Upload'] }],
  ['claims', 'Claim Approval', 'claims', { intent: { tab: 'open' }, also: ['Pending Claim'] }],
  ['claims', 'Claim Reversal', 'claims', { intent: { tab: 'paid' } }],
  ['claims', 'Claim Application Approval', 'claims/payments', {}],
  ['claims', 'Claim Type', 'claims/types', { intent: { tab: 'types' } }],
  ['claims', 'Claim Report By Date', 'claims/reports', { intent: { tab: 'schedule' } }],
  ['claims', 'Claim Report By Personnel', 'claims/reports', { intent: { tab: 'member' }, also: ['Personel Claim'] }],
  // Navip
  ['navip', 'Navip', 'navip', { also: ['Navips'] }],
  ['navip', 'Navip Report', 'navip/schedule', { intent: { tab: 'batch' }, also: ['List'] }],
  ['navip', 'Navip Claim Report By Date', 'navip/schedule', { intent: { tab: 'date' } }],
  ['navip', 'Payperrank Navip', 'navip/amounts', {}],
  // Investment Register
  ['investments', 'Investment Register: Money Market', 'investments', { may: add('investments.register'), intent: { open: 'money' }, also: ['Create Investment Register Money Market', 'Investment Register Money Market'] }],
  ['investments', 'Investment Register: Capital Market', 'investments', { may: add('investments.register'), intent: { open: 'shares' }, also: ['Create Investment Capital Market', 'Investment Register Capital Market', 'Registra'] }],
  ['investments', 'Outstanding Investment', 'investments', { intent: { tab: 'running' } }],
  ['investments', 'Stock List', 'investments/shares', {}],
  ['investments', 'Create Stock', 'investments/shares', { may: add('investments.register'), intent: { open: true } }],
  // School
  ['school-students', 'New Student', 'school/students', { may: add('school.students'), intent: { open: 'new' }, also: ['Add Student'] }],
  ['school-students', 'New Student Upload', 'school/students', { may: add('school.students'), intent: { open: 'upload' }, also: ['Student Batch Upload'] }],
  ['school-students', 'Existing Students', 'school/students', { intent: { tab: 'current' } }],
  ['school-students', 'Former Students', 'school/students', { intent: { tab: 'former' }, also: ['Old Student List'] }],
  ['school-students', 'Student on Claim', 'school/students', { intent: { tab: 'claim' } }],
  ['school-payments', 'Print Payment Schedule', 'school/payments', { intent: { tab: 'schedule' }, also: ['Payment Proposal'] }],
  ['school-payments', 'Payment Upload', 'school/payments', { may: add('school.payments'), intent: { tab: 'uploads', open: 'upload' }, also: ['Payment Proposal Upload'] }],
  ['school-payments', 'Print Discrepancy Report', 'school/payments', { intent: { tab: 'differences' } }],
  ['school-payments', 'Payment Update', 'school/payments', { intent: { tab: 'update' } }],
  ['school-payments', 'Defaulter for the Year', 'school/payments', { intent: { tab: 'defaulters' }, also: ['Payment Default Report', 'Defaulters'] }],
  ['school-claims', 'Initiate Claim', 'school/claims', { may: add('school.claims'), intent: { tab: 'claims', open: 'claim' }, also: ['Student Claim Initiation'] }],
  ['school-claims', 'Claim Upload', 'school/claims', { may: add('school.claims'), intent: { tab: 'claims', open: 'claim-upload' } }],
  ['school-claims', 'Claim Payment Proposal', 'school/claims', { intent: { tab: 'claims' }, also: ['Claim Payment', 'Claim List', 'Student Claim Processing'] }],
  ['school-claims', 'Reimbursement Upload', 'school/claims', { may: add('school.claims'), intent: { tab: 'deductions', open: 'reimbursement-upload' }, also: ['Claim Reimbursment', 'Claim Payment Batch Upload'] }],
  ['school-claims', 'Claim School Reimbursement', 'school/claims', { may: add('school.claims'), intent: { tab: 'deductions', open: 'reimbursement' }, also: ['Reimbursment Student Claim'] }],
  ['school-claims', 'Claim Status', 'school/claims', { intent: { tab: 'status' }, also: ['Claim Summary'] }],
  ['school-admin', 'Initiate Term', 'school/admin', { may: ['school.terms', 'view'], intent: { tab: 'term' }, also: ['Migrate to New Term', 'Migreate', 'School Utility'] }],
  ['school-admin', 'New Session Processing', 'school/admin', { may: ['school.terms', 'view'], intent: { tab: 'session' }, also: ['Migrate to New Session', 'Migreate'] }],
  ['school-students', 'Parent', 'school/students', { may: ['school.parents', 'view'], intent: { tab: 'parents' }, also: ['Parents Static Table'] }],
  ['school-students', 'Guardian', 'school/students', { may: ['school.parents', 'view'], intent: { tab: 'guardians' }, also: ['Guardians Static Table'] }],
  ['school-admin', 'School', 'school/admin', { intent: { tab: 'schools' }, also: ['School Record Static Table', 'Add New School'] }],
  ['school-admin', 'School Fee', 'school/admin', { intent: { tab: 'fees' }, also: ['School Fees Static Table'] }],
  ['school-reports', 'Nominal Roll', 'school/reports', { intent: { tab: 'roll' }, also: ['Nominal Role'] }],
  ['school-reports', 'Students Fin Record', 'school/reports', { intent: { tab: 'record' }, also: ['Student Financial Record', 'Claim Payment Summary'] }],
  ['school-reports', 'School Summary Reports', 'school/reports', { intent: { tab: 'summary' }, also: ['School Report'] }],
  // Period Processing
  ['period', 'Open Balance', 'accounts/opening', {}],
  ['period', 'Open Balance Upload', 'accounts/opening', { may: add('accounts.opening'), intent: { open: true }, also: ['Open Balance Application Upload'] }],
  ['period', 'Month End Processing', 'accounts/month-end', { also: ['Month End'] }],
  ['period', 'Year End Processing', 'accounts/year-end', { also: ['Year End', 'Update Year'] }],
  // Static Table
  ['tables', 'Relationship', 'tables/relationship', {}],
  ['tables', 'Create Relationship', 'tables/relationship', { may: add('tables.relationship'), intent: { open: true } }],
  // Reports, with the spellings of the old menu
  ['reports', 'Balance Sheet Report', 'reports/balance-sheet', { also: ['Balsheet Report', 'BalanceSheet Report'] }],
  ['reports', 'Surplus & Deficit Report', 'reports/surplus', { also: ['Suplus/Deficit Report', 'Surplus and Deficit'] }],
  ['reports', 'Trial Balance Report', 'accounts/trial-balance', { intent: { mode: 'all' } }],
  ['reports', 'Main Trial Balance Report', 'accounts/trial-balance', { intent: { mode: 'main' } }],
  ['reports', 'Audit Trail', 'accounts/history', { also: ['Account History'] }],
  // System Administration
  ['admin', 'Add User', 'admin/users', { may: add('admin.users'), intent: { open: true } }],
  ['admin', 'Add Roles', 'admin/roles', { may: add('admin.roles'), intent: { open: true }, also: ['Add Role'] }],
];
