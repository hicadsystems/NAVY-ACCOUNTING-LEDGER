/*
 * Search Screens by the old system's names: every old page and job, with the tab or dialog where it is done now.
 * The old system's spelling mistakes are found too: both what is typed and what is searched are put right first.
 */
const searchKey = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  .replace(/rec(ie|ei)ve?able/g, 'receivable').replace(/reciept/g, 'receipt').replace(/personn?els?/g, 'personnel')
  .replace(/suplus/g, 'surplus').replace(/balsheet/g, 'balancesheet').replace(/cliam/g, 'claim')
  .replace(/registra(?!r)/g, 'registrar').replace(/payp(e|a)?rr?ank/g, 'payperrank');

const act = (name, data = {}) => () => ACT[name]({ dataset: data, value: '' });
const approvedLoans = () => BOOK.loans.some((l) => l.status === 'approved');

// [module, old name, route, how: { may: [screen, action], ui: tab to open, act: dialog to open, also: other names }]
const OLD_JOBS = [
  // Documents
  ['accounts', 'Document Enquiry', 'accounts/documents', { also: ['Receipt Number'] }],
  ['accounts', 'Document Capture', 'accounts/documents', { may: ['accounts.documents', 'add'], act: act('doc-new', { kind: 'receipt' }) }],
  ['accounts', 'Payment Capture', 'accounts/documents', { may: ['accounts.documents', 'add'], act: act('doc-new', { kind: 'payment' }) }],
  ['accounts', 'Document Reversal', 'accounts/documents', { may: ['accounts.documents', 'add'], ui: { docTab: 'posted' }, also: ['Batch Number'] }],
  // Accounts
  ['accounts', 'Chart of Account', 'accounts/chart', { ui: { chartTab: 'accounts' }, also: ['Chart of Account List'] }],
  ['accounts', 'Create Chart of Account', 'accounts/chart', { may: ['accounts.chart', 'add'], ui: { chartTab: 'accounts' }, act: act('account-add') }],
  ['accounts', 'Main Account', 'accounts/chart', { ui: { chartTab: 'mains' }, also: ['Main Account List'] }],
  ['accounts', 'Create Main Account', 'accounts/chart', { may: ['accounts.chart', 'add'], ui: { chartTab: 'mains' }, act: act('main-add') }],
  ['accounts', 'Balance Sheet', 'accounts/chart', { ui: { chartTab: 'lines' }, also: ['Balance Sheet List'] }],
  ['accounts', 'Create Balance Sheet', 'accounts/chart', { may: ['accounts.chart', 'add'], ui: { chartTab: 'lines' }, act: act('bsline-add') }],
  ['accounts', 'Fund Type', 'accounts/funds', { also: ['Fund Type List'] }],
  ['accounts', 'Create Fund Type', 'accounts/funds', { may: ['accounts.funds', 'add'], act: act('fund-add') }],
  // Periods
  ['period', 'Open Balance', 'accounts/opening', {}],
  ['period', 'Open Balance Upload', 'accounts/opening', { may: ['accounts.opening', 'add'], act: () => { if (!BOOK.openings[state.fund]) act('opening-upload')(); }, also: ['Open Balance Application Upload'] }],
  ['period', 'Month End Processing', 'accounts/month-end', { also: ['Month End'] }],
  ['period', 'Year End Processing', 'accounts/year-end', { also: ['Year End', 'Update Year'] }],
  // Personnel
  ['members', 'Active Personnel', 'members', { ui: { memberTab: 'active' }, also: ['Personnels', 'Person'] }],
  ['members', 'In-Active Personnel', 'members', { ui: { memberTab: 'left' }, also: ['Inactive Personels'] }],
  ['members', 'Beneficiary', 'members', {}],
  ['tables', 'Relationship', 'tables/relationship', {}],
  ['tables', 'Create Relationship', 'tables/relationship', { may: ['tables.relationship', 'add'], act: act('row-add') }],
  // Contribution
  ['contributions', 'Contribution Generated', 'contributions/monthly', {}],
  ['contributions', 'Contribution Upload', 'contributions/monthly', { may: ['contributions.monthly', 'add'], act: act('contrib-upload'), also: ['Loan Disc Upload'] }],
  ['payroll', 'Contribution Update', 'payroll/months', { also: ['Update'] }],
  ['contributions', 'Contribution Discrepancy', 'contributions/discrepancies', { also: ['Discrepancy Report', 'Variance'] }],
  ['contributions', 'Pay Per-Rank', 'contributions/rates', { also: ['Payperrank List', 'PFFundRate', 'Contribution Rates'] }],
  ['contributions', 'Create Payperrank', 'contributions/rates', { may: ['contributions.rates', 'add'], act: act('rates-new'), also: ['Create Pay Per-Rank'] }],
  // Loans
  ['loans', 'Loan Register', 'loans', { ui: { lnTab: 'open' } }],
  ['loans', 'Loan Application', 'loans', { may: ['loans.register', 'add'], act: act('loan-new'), also: ['Loan Application Register List', 'Loan Processing'] }],
  ['loans', 'Loan Application Upload', 'loans', { may: ['loans.register', 'add'], act: act('loan-upload'), also: ['Loan Upload'] }],
  ['loans', 'Approve Loan', 'loans', { ui: { lnTab: 'open' }, also: ['Loan Register Approve Loan', 'Loan Approval'] }],
  ['loans', 'Loan Register Progressing', 'loans', { ui: { lnTab: 'paid' } }],
  ['loans', 'Loan Enquiry', 'loans', { ui: { lnTab: 'all' } }],
  ['loans', 'Batch Approval', 'loans/payments', { act: () => { if (approvedLoans() && can('loans.payments', 'add')) act('loan-pay')(); } }],
  ['loans', 'Loan Repayment', 'loans/repayments', { ui: { rpTab: 'all' }, also: ['Loan Repayment Generated', 'Generate Repayment'] }],
  ['loans', 'Loan Repayment Upload', 'loans/repayments', { may: ['loans.repayments', 'add'], act: act('receipt-upload'), also: ['Loan Disc Upload'] }],
  ['loans', 'Loan Discrepancy', 'loans/repayments', { ui: { rpTab: 'discrepancy' }, also: ['Loan Discrepancy Report'] }],
  ['loans', 'Loan Reversal', 'loans/repayments', { may: ['loans.repayments', 'add'], ui: { rpTab: 'all' } }],
  ['payroll', 'Loan Update', 'payroll/months', {}],
  ['loans', 'Loan Type', 'loans/types', { ui: { setupTab: 'types' }, also: ['Loan Type List'] }],
  ['loans', 'Create Loan Type', 'loans/types', { may: ['loans.types', 'add'], ui: { setupTab: 'types' }, act: act('type-edit') }],
  ['loans', 'Review Loan Type', 'loans/types', { ui: { setupTab: 'rates' } }],
  ['loans', 'Loan Per Rank', 'loans/types', { ui: { setupTab: 'limits' }, also: ['LoanPerRank List', 'Create LoanPerRank'] }],
  ['loans', 'Batch List', 'loans/reports', { ui: { lrTab: 'batch' } }],
  ['loans', 'Receivable List', 'loans/reports', { ui: { lrTab: 'receivables' }, also: ['Loan Receivable'] }],
  ['loans', 'Loan Summary', 'loans/reports', { ui: { lrTab: 'summary' }, also: ['Loan Summary List'] }],
  ['loans', 'Loan Position', 'loans/reports', { ui: { lrTab: 'position' }, also: ['Loan Account'] }],
  ['loans', 'Loan Register Report', 'loans/reports', { ui: { lrTab: 'register' } }],
  // Claims
  ['claims', 'Claim Application', 'claims', { may: ['claims.register', 'add'], act: act('claim-new'), also: ['Claim Processing'] }],
  ['claims', 'Claim Application Upload', 'claims', { may: ['claims.register', 'add'], act: act('claim-upload') }],
  ['claims', 'Claim Approval', 'claims', { ui: { clTab: 'open' }, also: ['Pending Claim'] }],
  ['claims', 'Claim Reversal', 'claims', { ui: { clTab: 'paid' } }],
  ['claims', 'Claim Application Approval', 'claims/payments', {}],
  ['claims', 'Claim Type', 'claims/types', { ui: { ctTab: 'types' } }],
  ['claims', 'Claim Report By Date', 'claims/reports', { ui: { crTab: 'schedule' } }],
  ['claims', 'Claim Report By Personnel', 'claims/reports', { ui: { crTab: 'member' } }],
  // Navip
  ['navip', 'Navip', 'navip', { also: ['Payperrank Navip'] }],
  ['navip', 'Navip Report', 'navip/schedule', { ui: { nvBy: 'batch' }, also: ['List'] }],
  ['navip', 'Navip Claim Report By Date', 'navip/schedule', { ui: { nvBy: 'date' } }],
  // Investment
  ['investments', 'Investment Register: Money Market', 'investments', { may: ['investments.register', 'add'], act: act('iv-new', { kind: 'money' }), also: ['Create Investment Register Money Market', 'Investment Register Money Market'] }],
  ['investments', 'Investment Register: Capital Market', 'investments', { may: ['investments.register', 'add'], act: act('iv-new', { kind: 'shares' }), also: ['Create Investment Capital Market', 'Investment Register Capital Market', 'Registra'] }],
  ['investments', 'Outstanding Investment', 'investments', { ui: { ivTab: 'running' } }],
  ['investments', 'Stock List', 'investments/shares', {}],
  // Reports
  ['reports', 'Trial Balance Report', 'accounts/trial-balance', { may: ['accounts.trial', 'view'], ui: { tbMode: 'all' } }],
  ['reports', 'Main Trial Balance Report', 'accounts/trial-balance', { may: ['accounts.trial', 'view'], ui: { tbMode: 'main' } }],
  ['reports', 'Balance Sheet Report', 'reports/balance-sheet', { may: ['reports.statements', 'view'], also: ['Balsheet Report', 'BalanceSheet Report'] }],
  ['reports', 'Surplus & Deficit Report', 'reports/surplus', { may: ['reports.statements', 'view'], also: ['Suplus/Deficit Report', 'Surplus and Deficit'] }],
  ['reports', 'Audit Trail', 'accounts/history', { may: ['accounts.history', 'view'], also: ['Account History'] }],
  // Administration
  ['admin', 'Add User', 'admin/users', { may: ['admin.users', 'add'], act: act('user-add') }],
  ['admin', 'Add Roles', 'admin/roles', { may: ['admin.roles', 'add'], act: act('role-add'), also: ['Add Role'] }],
];

// the screens of the menu, under the names it shows
const SEARCH_AS = { Members: 'Personnel', 'Reports · Balance Sheet': 'Reports · Balance Sheet Report', 'Reports · Surplus and Deficit': 'Reports · Surplus & Deficit Report' };
const searchScreens = () => [
  ...screens().map(([label, href, icon]) => [SEARCH_AS[label] || label.replace(/^Tables · /, 'Static Table · ').replace(/^Admin · /, 'System Administration · '), href, icon]),
  ...['members', 'period'].flatMap((k) => tabsFor(k).map(([href, tab]) => [`${MODULES[k].label} · ${tab}`, href, MODULES[k].icon])),
];
const mayDo = (route_, how) => (how.may ? can(...how.may) : can(pageInfo(route_).screen));

// what a search shows: the best match first, one line for each name
function searchFound(typed) {
  const q = searchKey(typed);
  const jobs = OLD_JOBS.map(([k, name, route_, how], i) => [`${MODULES[k].label} · ${name}`, `job:${i}`, MODULES[k].icon, how.also || [], mayDo(route_, how)]).filter((j) => j[4]);
  // the School's jobs are listed with its screens (42-school.js)
  jobs.push(...schoolSearch().map(([label, href, icon, also]) => [label, href, icon, also ? [also] : []]));
  const rank = ([label, , , also = []]) => {
    const name = searchKey(label.split(' · ').pop());
    if (name === q) return 0;
    if (also.some((x) => searchKey(x) === q)) return 1;
    if (name.startsWith(q)) return 2;
    if (searchKey(label).includes(q)) return 3;
    return also.some((x) => searchKey(x).includes(q)) ? 4 : 9;
  };
  const seen = new Set();
  return [...jobs, ...searchScreens()].map((x) => [rank(x), x]).filter(([r]) => r < 9).sort((a, c) => a[0] - c[0])
    .map(([, x]) => x).filter(([label]) => !seen.has(searchKey(label)) && seen.add(searchKey(label)));
}

// open the page on the tab the old name belongs to, then its dialog
function openJob(i) {
  const [, , route_, how] = OLD_JOBS[i];
  Object.assign(state.ui, how.ui || {});
  state.page = {};
  state.q = {};
  const then = () => { if (how.act) how.act(); };
  if (location.hash === `#${route_}`) { closeDialog(); render(); then(); return; }
  // after the router's own listener, which closes whatever is open
  window.addEventListener('hashchange', then, { once: true });
  location.hash = `#${route_}`;
}
