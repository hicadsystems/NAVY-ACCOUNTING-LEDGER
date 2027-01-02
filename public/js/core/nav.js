/*
 * Navigation catalogue: the one list of areas, modules, each module's tabs and
 * every page the router knows. The desktop rail, the module tabs, the phone
 * header, bottom bar and More sheet, the router and (later) the Ctrl K search
 * all read it, so a new screen is added here once.
 *
 *   AREAS     areas in rail order, each with its modules
 *   MODULES   every module, flat, with `href` (its first page)
 *   PAGES     every route pattern with its title, module, tab and screen id
 *   BOTTOM    what the phone's bottom bar holds
 *
 * Adding a module's screens: its pages here (with `screen` and `view`), its tabs in AREAS,
 * and its section files in js/sections/. The shell loads each page's `view` itself and checks
 * the person's privileges (core/access.js) for `screen` and `action`; nothing else is edited.
 */

/*
 * The Static Tables: the route tables/<slug>, the tab's label, the page title and the privilege screen
 * tables.<slug>. The same slugs and labels are in src/modules/tables/tables.config.js (the columns and
 * rules live there).
 */
export const TABLES = [
  { slug: 'rank', tab: 'Rank', title: 'Ranks' },
  { slug: 'states', tab: 'States', title: 'States' },
  { slug: 'local-government', tab: 'Local Government', title: 'Local Governments' },
  { slug: 'relationship', tab: 'Relationship', title: 'Relationships' },
  { slug: 'bank', tab: 'Bank', title: 'Banks' },
];

/*
 * The menu, in one list: the areas, the modules and their tabs, by name and in order. The names are the old
 * system's (the approved demo's MENU). Names, order and grouping change here and nowhere else; routes and
 * screen ids are not names and do not move. A module not built yet stays out, and the comment where it goes
 * says what it will be, for the package that adds it.
 *
 *   module: { needs: what the fund in view must have one of for the module to be in the menu (core/access.js), key, label, short (a phone's header and bottom bar), icon, href, tabs: [{ route, label, screen }] }
 */
export const AREAS = [
  {
    key: 'overview',
    label: 'Overview',
    modules: [
      { key: 'dashboard', label: 'Dashboard', short: 'Home', icon: 'layout-dashboard', href: 'dashboard', tabs: [] },
    ],
  },
  {
    key: 'accounting',
    label: 'Accounting',
    modules: [
      {
        key: 'accounts',
        label: 'Document Processing',
        short: 'Documents',
        icon: 'book-open',
        href: 'accounts/documents',
        tabs: [
          { route: 'accounts/documents', label: 'Document Enquiry', screen: 'accounts.documents' },
          { route: 'accounts/chart', label: 'Chart of Account', screen: 'accounts.chart' },
          { route: 'accounts/history', label: 'Account History', screen: 'accounts.history' },
          { route: 'accounts/trial-balance', label: 'Trial Balance', screen: 'accounts.trial' },
          { route: 'accounts/funds', label: 'Fund Type', screen: 'accounts.funds' },
        ],
      },
      {
        key: 'members',
        label: 'Personnel',
        short: 'Personnel',
        icon: 'users',
        href: 'members',
        tabs: [
          { route: 'members', label: 'Personnel', screen: 'members.register' },
          { route: 'members/refresh', label: 'Refresh From Payroll', screen: 'members.refresh' },
        ],
      },
      {
        key: 'contributions',
        needs: ['contributions'],
        label: 'Contribution',
        short: 'Contribution',
        icon: 'database',
        href: 'contributions/monthly',
        tabs: [
          { route: 'contributions/monthly', label: 'Contribution Generated', screen: 'contributions.monthly' },
          { route: 'contributions/discrepancies', label: 'Discrepancy', screen: 'contributions.monthly' },
          { route: 'contributions/rates', label: 'Pay Per-Rank', screen: 'contributions.rates' },
        ],
      },
      {
        key: 'payroll',
        needs: ['contributions', 'loans'],
        label: 'Payroll',
        short: 'Payroll',
        icon: 'refresh-cw',
        href: 'payroll/months',
        tabs: [
          { route: 'payroll/months', label: 'Months', screen: 'payroll.months' },
          { route: 'payroll/codes', label: 'Pay Codes', screen: 'payroll.codes' },
        ],
      },
    ],
  },
  {
    key: 'benefits',
    label: 'Benefits',
    modules: [
      {
        key: 'loans',
        needs: ['loans'],
        label: 'Loan Processing',
        short: 'Loans',
        icon: 'hand-coins',
        href: 'loans',
        tabs: [
          { route: 'loans', label: 'Loan Register', screen: 'loans.register' },
          { route: 'loans/payments', label: 'Batch Approval', screen: 'loans.payments' },
          { route: 'loans/repayments', label: 'Loan Repayment', screen: 'loans.repayments' },
          { route: 'loans/refunds', label: 'Loan Refund', screen: 'loans.payments' },
          { route: 'loans/types', label: 'Loan Type', screen: 'loans.types' },
          { route: 'loans/reports', label: 'Reports', screen: 'loans.reports' },
        ],
      },
      {
        key: 'claims',
        needs: ['contributions', 'loans'],
        label: 'Claim Processing',
        short: 'Claims',
        icon: 'file-text',
        href: 'claims',
        tabs: [
          { route: 'claims', label: 'Claim Application', screen: 'claims.register' },
          { route: 'claims/payments', label: 'Claim Application Approval', screen: 'claims.payments' },
          { route: 'claims/types', label: 'Claim Type', screen: 'claims.types' },
          { route: 'claims/reports', label: 'Claim Report', screen: 'claims.reports' },
        ],
      },
      {
        key: 'navip',
        needs: ['navip'],
        label: 'Navip',
        short: 'Navip',
        icon: 'shield-user',
        href: 'navip',
        tabs: [
          { route: 'navip', label: 'Navip', screen: 'navip.records' },
          { route: 'navip/schedule', label: 'Navip Report', screen: 'navip.reports' },
          { route: 'navip/amounts', label: 'Pay Per-Rank', screen: 'navip.records' },
        ],
      },
      {
        key: 'investments',
        label: 'Investment Register',
        short: 'Investment',
        icon: 'trending-up',
        href: 'investments',
        tabs: [
          { route: 'investments', label: 'Investment Register', screen: 'investments.register' },
          { route: 'investments/shares', label: 'Stock List', screen: 'investments.register' },
        ],
      },
    ],
  },
  {
    key: 'school',
    label: 'School',
    modules: [
      // its pages are lines of the menu, and their records keep the line they were opened from
      { key: 'school', needs: ['school'], label: 'Overview', short: 'School', icon: 'school', href: 'school', tabs: [] },
      { key: 'school-students', needs: ['school'], label: 'Student Records', short: 'Students', icon: 'graduation-cap', href: 'school/students', tabs: [] },
      { key: 'school-payments', needs: ['school'], label: 'Payment Processing', short: 'Payments', icon: 'banknote', href: 'school/payments', tabs: [] },
      { key: 'school-claims', needs: ['school'], label: 'Student Claims', short: 'Claims', icon: 'file-text', href: 'school/claims', tabs: [] },
      { key: 'school-admin', needs: ['school'], label: 'School Administration', short: 'School Admin', icon: 'sliders-horizontal', href: 'school/admin', tabs: [] },
      { key: 'school-reports', needs: ['school'], label: 'School Reports', short: 'Reports', icon: 'chart-column', href: 'school/reports', tabs: [] },
    ],
  },
  {
    key: 'period-reports',
    label: 'Period and Reports',
    modules: [
      {
        key: 'period',
        label: 'Period Processing',
        short: 'Periods',
        icon: 'calendar-check',
        href: 'accounts/opening',
        tabs: [
          { route: 'accounts/opening', label: 'Open Balance', screen: 'accounts.opening' },
          { route: 'accounts/month-end', label: 'Month End Processing', screen: 'accounts.monthend' },
          { route: 'accounts/year-end', label: 'Year End Processing', screen: 'accounts.yearend' },
        ],
      },
      // what the page lists is in core/reports.js
      { key: 'reports', label: 'Reports', short: 'Reports', icon: 'chart-column', href: 'reports', tabs: [] },
    ],
  },
  {
    key: 'administration',
    label: 'Administration',
    modules: [
      // one tab and page per table (TABLES above); each is its own privilege, screen tables.<slug>
      { key: 'tables', label: 'Static Table', short: 'Tables', icon: 'database', href: 'tables/rank', tabs: [] },
      {
        key: 'admin',
        label: 'System Administration',
        short: 'Admin',
        icon: 'shield-user',
        href: 'admin/users',
        tabs: [
          { route: 'admin/users', label: 'Manage Users', icon: 'users', screen: 'admin.users' },
          { route: 'admin/roles', label: 'Manage Roles', icon: 'shield-user', screen: 'admin.roles' },
          { route: 'admin/password', label: 'Manage Password', icon: 'key-round', screen: 'admin.password' },
          { route: 'admin/audit', label: 'Audit Trail', icon: 'history', screen: 'admin.audit' },
          { route: 'admin/settings', label: 'Settings', icon: 'sliders-horizontal', screen: 'admin.settings' },
        ],
      },
    ],
  },
];

// the Static Table module's tabs, one per table
AREAS.flatMap((a) => a.modules).find((m) => m.key === 'tables').tabs = TABLES.map((t) => ({ route: `tables/${t.slug}`, label: t.tab, screen: `tables.${t.slug}` }));

export const MODULES = AREAS.flatMap((area) =>
  area.modules.map((m) => ({ tabs: [], ...m, area: area.key }))
);

// a tab's name in the menu, by its route
const nameOf = (route) => MODULES.flatMap((m) => m.tabs).find((t) => t.route === route).label;

export function findModule(key) {
  return MODULES.find((m) => m.key === key) || null;
}

/*
 * Every route. `pattern` segments starting with ':' are parameters.
 *   module    the module highlighted in the rail
 *   tab       the module tab highlighted (a record or form keeps its list's tab)
 *   title     page title (string, or a function of the params)
 *   subtitle  one line under the title (hidden on phones)
 *   short     the phone header's title (defaults to the module's short name)
 *   back      a route: the phone header shows a back arrow to it instead of the crest
 *   screen    the screen id (module.screen): the privilege key, with `action`
 *   action    the privilege needed to open the page (default 'view')
 *   fund      true: the page is about the fund in view; without one it says so (app-shell.js)
 *   open      true: every signed-in person may open the page, whatever their role (the User Guide, Reports)
 *   view      { file, mount, props }: the section file in js/sections/, the function it
 *             exports to draw the page (mount(outlet, { params, query, info, ...props })),
 *             and extra options for it. The shell imports it when the page opens.
 */
export const PAGES = [
  { pattern: 'dashboard', module: 'dashboard', title: 'Dashboard', short: 'Home', screen: 'dashboard.home', view: { file: 'dashboard.js', mount: 'mountDashboard' } },
  // the User Guide: open to every signed-in person (`open`); the server cuts what it sends to their privileges
  { pattern: 'guide', title: 'User Guide', subtitle: 'How to use NAVY ACCOUNTING LEDGER', short: 'User Guide', screen: 'guide', open: true, view: { file: 'guide.js', mount: 'mountGuide' } },
  { pattern: 'guide/:section', title: 'User Guide', subtitle: 'How to use NAVY ACCOUNTING LEDGER', short: 'User Guide', screen: 'guide', open: true, view: { file: 'guide.js', mount: 'mountGuide' } },
  // My Profile, from the account menu: every signed-in person, and only ever their own account
  { pattern: 'profile', title: 'My Profile', subtitle: 'Your own account', short: 'Profile', screen: 'account.profile', open: true, view: { file: 'profile.js', mount: 'mountProfile' } },
  // Document Processing and Period Processing: every page but Fund Type is about the fund in view (`fund`).
  // The title is the tab's name in the menu above; `short` is the phone header's.
  ...[
    ['accounts', 'documents', 'Documents', 'accounts.documents', 'accounts-documents.js', 'mountDocuments'],
    ['accounts', 'chart', 'Chart', 'accounts.chart', 'accounts-chart.js', 'mountChart'],
    ['accounts', 'history', 'History', 'accounts.history', 'accounts-history.js', 'mountHistory'],
    ['accounts', 'trial-balance', 'Trial Balance', 'accounts.trial', 'accounts-trial.js', 'mountTrial'],
    ['accounts', 'funds', 'Fund Type', 'accounts.funds', 'accounts-funds.js', 'mountFunds'],
    ['period', 'opening', 'Open Balance', 'accounts.opening', 'accounts-opening.js', 'mountOpening'],
    ['period', 'month-end', 'Month End', 'accounts.monthend', 'accounts-month-end.js', 'mountMonthEnd'],
    ['period', 'year-end', 'Year End', 'accounts.yearend', 'accounts-year-end.js', 'mountYearEnd'],
  ].map(([module, route, short, screen, file, mount]) => ({
    pattern: `accounts/${route}`, module, tab: `accounts/${route}`, title: nameOf(`accounts/${route}`), short, screen, fund: route !== 'funds', view: { file, mount },
  })),
  // Personnel: the members belong to no fund; a record keeps its list's tab. Contribution is about the fund in view.
  { pattern: 'members', module: 'members', tab: 'members', title: 'Personnel', short: 'Personnel', screen: 'members.register', view: { file: 'members.js', mount: 'mountMembers' } },
  { pattern: 'members/refresh', module: 'members', tab: 'members/refresh', title: 'Refresh From Payroll', short: 'Refresh', screen: 'members.refresh', view: { file: 'members-refresh.js', mount: 'mountRefresh' } },
  { pattern: 'members/:id', module: 'members', tab: 'members', title: 'Personnel', short: 'Personnel', back: 'members', screen: 'members.register', view: { file: 'members-record.js', mount: 'mountMember' } },
  ...[
    ['monthly', 'Generated', 'contributions.monthly', 'contributions.js', 'mountMonthly'],
    ['discrepancies', 'Discrepancy', 'contributions.monthly', 'contributions.js', 'mountDiscrepancies'],
    ['rates', 'Pay Per-Rank', 'contributions.rates', 'contributions-rates.js', 'mountRates'],
  ].map(([route, short, screen, file, mount]) => ({
    pattern: `contributions/${route}`, module: 'contributions', tab: `contributions/${route}`, title: nameOf(`contributions/${route}`), short, screen, fund: true, view: { file, mount },
  })),
  // Payroll: a month belongs to no fund, for one class's month may post to several. A month keeps its list's tab
  { pattern: 'payroll/months', module: 'payroll', tab: 'payroll/months', title: 'Payroll Months', short: 'Payroll', screen: 'payroll.months', view: { file: 'payroll-months.js', mount: 'mountPayrollMonths' } },
  { pattern: 'payroll/months/:id', module: 'payroll', tab: 'payroll/months', title: 'Payroll Month', short: 'Payroll Month', back: 'payroll/months', screen: 'payroll.months', view: { file: 'payroll-month.js', mount: 'mountPayrollMonth' } },
  { pattern: 'payroll/codes', module: 'payroll', tab: 'payroll/codes', title: 'Pay Codes', short: 'Pay Codes', screen: 'payroll.codes', view: { file: 'payroll-codes.js', mount: 'mountPayrollCodes' } },
  // Loans are about the fund in view; the lists may show every fund that lends. One loan keeps the register's tab
  { pattern: 'loans', module: 'loans', tab: 'loans', title: 'Loan Register', short: 'Loans', screen: 'loans.register', fund: true, view: { file: 'loans.js', mount: 'mountLoans' } },
  ...[
    ['payments', 'Batch Approval', 'Batch Approval', 'loans.payments', 'loans-payments.js', 'mountLoanPayments'],
    ['repayments', 'Loan Repayment', 'Repayment', 'loans.repayments', 'loans-repayments.js', 'mountRepayments'],
    ['refunds', 'Loan Refund', 'Refund', 'loans.payments', 'loans-refunds.js', 'mountRefunds'],
    ['types', 'Loan Type', 'Loan Type', 'loans.types', 'loans-types.js', 'mountLoanTypes'],
    ['reports', 'Loan Reports', 'Loan Reports', 'loans.reports', 'loans-reports.js', 'mountLoanReports'],
  ].map(([route, title, short, screen, file, mount]) => ({ pattern: `loans/${route}`, module: 'loans', tab: `loans/${route}`, title, short, screen, fund: true, view: { file, mount } })),
  { pattern: 'loans/:id', module: 'loans', tab: 'loans', title: 'Loan', short: 'Loan', back: 'loans', screen: 'loans.register', fund: true, view: { file: 'loans-record.js', mount: 'mountLoan' } },
  // Claims are of every fund: a claim type names its own, and a Discharge is paid from several. One claim keeps the register's tab
  { pattern: 'claims', module: 'claims', tab: 'claims', title: 'Claim Application', short: 'Claims', screen: 'claims.register', view: { file: 'claims.js', mount: 'mountClaims' } },
  ...[
    ['payments', 'Claim Application Approval', 'Payments', 'claims.payments', 'claims-payments.js', 'mountClaimPayments'],
    ['types', 'Claim Type', 'Claim Type', 'claims.types', 'claims-types.js', 'mountClaimTypes'],
    ['reports', 'Claim Report', 'Claim Report', 'claims.reports', 'claims-reports.js', 'mountClaimReports'],
  ].map(([route, title, short, screen, file, mount]) => ({ pattern: `claims/${route}`, module: 'claims', tab: `claims/${route}`, title, short, screen, view: { file, mount } })),
  { pattern: 'claims/:id', module: 'claims', tab: 'claims', title: 'Claim', short: 'Claim', back: 'claims', screen: 'claims.register', view: { file: 'claims-record.js', mount: 'mountClaim' } },
  // Navip: a member's record of ranks and dates, the schedule, and the NAVIP fund's amounts. A record keeps the list's tab
  { pattern: 'navip', module: 'navip', tab: 'navip', title: 'Navip', short: 'Navip', screen: 'navip.records', view: { file: 'navip.js', mount: 'mountNavip' } },
  { pattern: 'navip/schedule', module: 'navip', tab: 'navip/schedule', title: 'Navip Report', short: 'Navip Report', screen: 'navip.reports', view: { file: 'navip-report.js', mount: 'mountNavipReport' } },
  { pattern: 'navip/amounts', module: 'navip', tab: 'navip/amounts', title: 'Navip Pay Per-Rank', short: 'Pay Per-Rank', screen: 'navip.records', view: { file: 'navip-amounts.js', mount: 'mountNavipAmounts' } },
  { pattern: 'navip/:id', module: 'navip', tab: 'navip', title: 'Navip', short: 'Navip', back: 'navip', screen: 'navip.records', view: { file: 'navip-record.js', mount: 'mountNavipRecord' } },
  // Investments are about the fund in view; the list may show every fund. One investment keeps its list's tab
  { pattern: 'investments', module: 'investments', tab: 'investments', title: 'Investment Register', short: 'Investment', screen: 'investments.register', fund: true, view: { file: 'investments.js', mount: 'mountInvestments' } },
  { pattern: 'investments/shares', module: 'investments', tab: 'investments/shares', title: 'Stock List', short: 'Stock List', screen: 'investments.register', fund: true, view: { file: 'investments-stocks.js', mount: 'mountStocks' } },
  { pattern: 'investments/:id', module: 'investments', tab: 'investments', title: 'Investment', short: 'Investment', back: 'investments', screen: 'investments.register', fund: true, view: { file: 'investments-record.js', mount: 'mountInvestment' } },
  // School: the records belong to no fund. A student, an upload and a claim keep their list's line of the menu
  { pattern: 'school', module: 'school', title: 'School Overview', short: 'School', screen: 'school.home', view: { file: 'school.js', mount: 'mountSchool' } },
  { pattern: 'school/students', module: 'school-students', title: 'Student Records', short: 'Students', screen: 'school.students', view: { file: 'school-students.js', mount: 'mountStudents' } },
  { pattern: 'school/students/:id', module: 'school-students', title: 'Student Records', short: 'Students', back: 'school/students', screen: 'school.students', view: { file: 'school-student.js', mount: 'mountStudent' } },
  { pattern: 'school/payments', module: 'school-payments', title: 'Payment Processing', short: 'Payments', screen: 'school.payments', view: { file: 'school-payments.js', mount: 'mountPayments' } },
  { pattern: 'school/payments/:id', module: 'school-payments', title: 'Payment Update', short: 'Payment', back: 'school/payments', screen: 'school.payments', view: { file: 'school-payment.js', mount: 'mountPayment' } },
  { pattern: 'school/claims', module: 'school-claims', title: 'Student Claims', short: 'Claims', screen: 'school.claims', view: { file: 'school-claims.js', mount: 'mountClaims' } },
  { pattern: 'school/claims/:id', module: 'school-claims', title: 'Claim', short: 'Claim', back: 'school/claims', screen: 'school.claims', view: { file: 'school-claim.js', mount: 'mountClaim' } },
  { pattern: 'school/admin', module: 'school-admin', title: 'School Administration', short: 'School Admin', screen: 'school.setup', orScreen: 'school.terms', view: { file: 'school-admin.js', mount: 'mountSchoolAdmin' } },
  { pattern: 'school/reports', module: 'school-reports', title: 'School Reports', short: 'Reports', screen: 'school.reports', view: { file: 'school-reports.js', mount: 'mountSchoolReports' } },
  // Reports: the list is open to everyone and shows each person only what they may open (core/reports.js)
  { pattern: 'reports', module: 'reports', title: 'Reports', subtitle: 'Every report of the system in one place', short: 'Reports', screen: 'reports.list', open: true, view: { file: 'reports.js', mount: 'mountReports' } },
  { pattern: 'reports/balance-sheet', module: 'reports', title: 'Balance Sheet Report', short: 'Balance Sheet', back: 'reports', screen: 'reports.statements', fund: true, view: { file: 'reports-statements.js', mount: 'mountBalanceSheet' } },
  { pattern: 'reports/surplus', module: 'reports', title: 'Surplus & Deficit Report', short: 'Surplus & Deficit', back: 'reports', screen: 'reports.statements', fund: true, view: { file: 'reports-statements.js', mount: 'mountSurplus' } },
  ...TABLES.map((t) => ({
    pattern: `tables/${t.slug}`,
    module: 'tables',
    tab: `tables/${t.slug}`,
    title: t.title,
    subtitle: 'Reference values the other screens pick from',
    short: t.tab,
    screen: `tables.${t.slug}`,
    view: { file: 'static-table.js', mount: 'mountStaticTable', props: { slug: t.slug } },
  })),
  { pattern: 'admin/users', module: 'admin', tab: 'admin/users', title: 'Manage Users', subtitle: 'Accounts that can sign in', short: 'Users', screen: 'admin.users', view: { file: 'admin-users.js', mount: 'mountAdminUsers' } },
  { pattern: 'admin/roles', module: 'admin', tab: 'admin/roles', title: 'Manage Roles', subtitle: 'What each role may open and change', short: 'Roles', screen: 'admin.roles', view: { file: 'admin-roles.js', mount: 'mountAdminRoles' } },
  { pattern: 'admin/password', module: 'admin', tab: 'admin/password', title: 'Manage Password', subtitle: 'Reset a password for someone who cannot sign in', short: 'Password', screen: 'admin.password', view: { file: 'admin-password.js', mount: 'mountAdminPassword' } },
  { pattern: 'admin/audit', module: 'admin', tab: 'admin/audit', title: 'Audit Trail', subtitle: 'Every action and change, newest first', short: 'Audit', screen: 'admin.audit', view: { file: 'admin-audit.js', mount: 'mountAdminAudit' } },
  { pattern: 'admin/settings', module: 'admin', tab: 'admin/settings', title: 'Settings', subtitle: 'Values the business may change', short: 'Settings', screen: 'admin.settings', view: { file: 'admin-settings.js', mount: 'mountAdminSettings' } },
];

// The phone's bottom bar: Home, then the first three of these modules the person may open, then More (which
// always shows and holds every module). A module not built yet is passed over.
export const BOTTOM = { home: { key: 'dashboard', label: 'Home', icon: 'house', href: 'dashboard' }, modules: ['accounts', 'members', 'payroll', 'school', 'school-students', 'tables'], count: 3, more: { key: 'more', label: 'More', icon: 'layout-grid' } };

/** Splits "#a/b?x=1" into its clean path, segments and query. */
export function parseHash(hash) {
  const clean = String(hash || '').replace(/^#\/?/, '').trim() || 'dashboard';
  const [path, queryPart] = clean.split('?');
  return { path, segments: path.split('/').filter(Boolean), query: Object.fromEntries(new URLSearchParams(queryPart || '')) };
}

/** Matches one pattern ("guide/:section") against a path: its params, or null. */
export function matchPattern(pattern, path) {
  const segments = String(path || '').split('/').filter(Boolean);
  const parts = pattern.split('/').filter(Boolean);
  if (parts.length !== segments.length) return null;
  const params = {};
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i].startsWith(':')) params[parts[i].slice(1)] = decodeURIComponent(segments[i]);
    else if (parts[i] !== segments[i]) return null;
  }
  return params;
}

/** Matches a route path against PAGES: { page, params } or null. */
export function matchPage(path) {
  for (const page of PAGES) {
    const params = matchPattern(page.pattern, path);
    if (params) return { page, params };
  }
  return null;
}

const resolve = (v, params) => (typeof v === 'function' ? v(params) : v);

/**
 * Everything the shell needs to draw a page: its module, tabs, titles and back link.
 * `path` is the hash path ("tables/states").
 */
export function describe(path) {
  const hit = matchPage(path);
  if (!hit) return null;
  const { page, params } = hit;
  const moduleKey = resolve(page.module, params);
  const mod = findModule(moduleKey);
  const title = resolve(page.title, params);
  return {
    path,
    page,
    params,
    module: mod,
    tabs: mod ? mod.tabs : [],
    tab: page.tab || null,
    title,
    subtitle: resolve(page.subtitle, params) || '',
    short: resolve(page.short, params) || (mod ? mod.label : title),
    back: page.back || null,
    screen: page.screen,
  };
}
