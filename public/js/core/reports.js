/*
 * The Reports page's list (#reports): every report of the system whose page is built, by the groups of the approved demo.
 * This is the one place a report is listed: a package that builds one adds its line here, where the comment keeps it.
 *
 *   REPORTS          [{ title, reports: [{ name, what, route, intent }] }]
 *     route          the page it opens, one of nav.js's PAGES; its privilege decides who sees the line
 *     intent         the tab, dialog or indicator it opens on (core/router.js)
 *   openReports()    the same, with only what the person may open, and no empty group
 */
import { PAGES, TABLES, matchPattern } from './nav.js';
import { pageAllowed } from './access.js';

const report = (name, what, route, intent = null) => ({ name, what, route, intent });

export const REPORTS = [
  {
    title: 'Trial Balance and Statements',
    reports: [
      report('Balance Sheet Report', 'Assets, liabilities and funds, against the year before', 'reports/balance-sheet'),
      report('Surplus & Deficit Report', 'Income and expenses by month or year', 'reports/surplus'),
      report('Trial Balance', 'Main ledger, subsidiary ledger or one main account', 'accounts/trial-balance'),
      report('Audit Trail', 'Account History: one account between two months', 'accounts/history'),
      report('Chart of Account', 'The accounts and balance sheet lines', 'accounts/chart', { tab: 'accounts' }),
      report('Document Enquiry', 'Receipts, payments and journals, with vouchers', 'accounts/documents'),
    ],
  },
  {
    title: 'Personnel and Contribution',
    reports: [
      report('Personnel', 'The register and each member’s statement', 'members', { tab: 'active' }),
      report('Contribution Generated', 'What each member gave against what was expected', 'contributions/monthly'),
      report('Discrepancy', 'Short, over, missing and collected twice', 'contributions/discrepancies'),
      report('Pay Per-Rank', 'The amount of each rank', 'contributions/rates'),
      report('Payroll Posting Summary', 'What each payroll month posted', 'payroll/months'),
    ],
  },
  {
    title: 'Loan Processing',
    reports: [
      report('Loan Register', 'Loans by status and date', 'loans/reports', { tab: 'register' }),
      report('Receivable List', 'Principal, interest, months paid and what is owed', 'loans/reports', { tab: 'receivables' }),
      report('Loan Summary', 'Each batch: expected and paid', 'loans/reports', { tab: 'summary' }),
      report('Loans Behind', 'Months paid fewer than months due', 'loans/reports', { tab: 'behind' }),
      report('Loan Position', 'The balance of every loan account', 'loans/reports', { tab: 'position' }),
      report('Batch List', 'The loans of one batch', 'loans/reports', { tab: 'batch' }),
      report('Loan Repayment', 'Due and received, month by month', 'loans/repayments'),
      report('Loan Type and Loan Per Rank', 'Types, rates and limits by rank', 'loans/types'),
    ],
  },
  {
    title: 'Claim Processing and Navip',
    reports: [
      report('Claim Report By Date', 'The payment schedule of a claim type between two dates', 'claims/reports', { tab: 'schedule' }),
      report('Claim Report By Personnel', 'One member’s claims', 'claims/reports', { tab: 'member' }),
      report('Claim Application', 'Claims by status, with what each comes to', 'claims'),
      report('Claim Type', 'The claim types and the amounts by rank', 'claims/types'),
      report('Navip Report', 'The NAVIP schedule of a batch or of dates', 'navip/schedule'),
      report('Navip Pay Per-Rank', 'The NAVIP amounts by rank and month', 'navip/amounts'),
    ],
  },
  {
    title: 'Investment Register',
    reports: [
      report('Investment Register', 'Deposits and shares, with what is due', 'investments'),
      report('Stock List', 'Companies and units held', 'investments/shares'),
    ],
  },
  {
    title: 'School',
    reports: [
      report('Nominal Roll', 'Every student, by school, class, status and parent', 'school/reports', { tab: 'roll' }),
      report('Students Fin Record', 'One student’s claim and payment history', 'school/reports', { tab: 'record' }),
      report('School Summary Reports', 'Strength and students in the scheme', 'school/reports', { tab: 'summary' }),
      report('Print Payment Schedule', 'Who is charged for a term', 'school/payments', { tab: 'schedule' }),
      report('Print Discrepancy Report', 'What a school paid against the schedule', 'school/payments', { tab: 'differences' }),
      report('Defaulter for the Year', 'Who still owes, by session', 'school/payments', { tab: 'defaulters' }),
      report('Claim Payment Proposal', 'Students on claim and what is left', 'school/claims', { tab: 'claims' }),
      report('Claim Status', 'One student’s claim and what was paid from it', 'school/claims', { tab: 'status' }),
      report('School Fee', 'By session, term, category and type', 'school/admin', { tab: 'fees' }),
    ],
  },
  {
    title: 'Administration',
    reports: [
      // one line for them all: it opens the first table the person may see
      { name: 'Static Table', what: 'Ranks, states, local governments, banks, relationships', routes: TABLES.map((t) => `tables/${t.slug}`), intent: null },
      report('System Audit Trail', 'Every action and change', 'admin/audit'),
    ],
  },
];

const allowed = (route) => pageAllowed(PAGES.find((p) => matchPattern(p.pattern, route)));

export const openReports = () => REPORTS.map(({ title, reports }) => ({
  title,
  reports: reports.map((r) => (r.routes ? { ...r, route: r.routes.find(allowed) } : r)).filter((r) => r.route && allowed(r.route)),
})).filter((g) => g.reports.length);
