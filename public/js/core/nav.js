/*
 * Navigation catalogue: the one list of areas, modules, each module's tabs and
 * every page the router knows. The desktop rail, the module tabs, the phone
 * header, bottom bar and More sheet, the router and (later) the Ctrl K search
 * all read it, so a new screen is added here once.
 *
 *   AREAS     areas in rail order, each with its modules
 *   MODULES   every module, flat, with `href` (its first page)
 *   PAGES     every route pattern with its title, module, tab and screen id
 *   BOTTOM    the phone's bottom bar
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
];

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
        label: 'Accounts',
        short: 'Accounts',
        icon: 'book-open',
        href: 'accounts/documents',
        tabs: [
          { route: 'accounts/documents', label: 'Documents', screen: 'accounts.documents' },
          { route: 'accounts/chart', label: 'Chart of Accounts', screen: 'accounts.chart' },
          { route: 'accounts/history', label: 'Account History', screen: 'accounts.history' },
          { route: 'accounts/trial-balance', label: 'Trial Balance', screen: 'accounts.trial' },
          { route: 'accounts/opening', label: 'Opening Balances', screen: 'accounts.opening' },
          { route: 'accounts/month-end', label: 'Month-End', screen: 'accounts.monthend' },
          { route: 'accounts/year-end', label: 'Year-End', screen: 'accounts.yearend' },
          { route: 'accounts/funds', label: 'Funds', screen: 'accounts.funds' },
        ],
      },
    ],
  },
  {
    key: 'administration',
    label: 'Administration',
    modules: [
      // one tab and page per table (TABLES above); each is its own privilege, screen tables.<slug>
      { key: 'tables', label: 'Static Tables', short: 'Tables', icon: 'database', href: 'tables/rank', tabs: [] },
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

// the Static Tables module's tabs, one per table
AREAS.flatMap((a) => a.modules).find((m) => m.key === 'tables').tabs = TABLES.map((t) => ({ route: `tables/${t.slug}`, label: t.tab, screen: `tables.${t.slug}` }));

export const MODULES = AREAS.flatMap((area) =>
  area.modules.map((m) => ({ tabs: [], ...m, area: area.key }))
);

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
 *   open      true: every signed-in person may open the page, whatever their role (the User Guide)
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
  // Accounts: every page but Funds is about the fund in view (`fund`)
  ...[
    ['documents', 'Documents', 'Documents', 'accounts.documents', 'accounts-documents.js', 'mountDocuments'],
    ['chart', 'Chart of Accounts', 'Chart', 'accounts.chart', 'accounts-chart.js', 'mountChart'],
    ['history', 'Account History', 'History', 'accounts.history', 'accounts-history.js', 'mountHistory'],
    ['trial-balance', 'Trial Balance', 'Trial Balance', 'accounts.trial', 'accounts-trial.js', 'mountTrial'],
    ['opening', 'Opening Balances', 'Opening', 'accounts.opening', 'accounts-opening.js', 'mountOpening'],
    ['month-end', 'Month-End', 'Month-End', 'accounts.monthend', 'accounts-month-end.js', 'mountMonthEnd'],
    ['year-end', 'Year-End', 'Year-End', 'accounts.yearend', 'accounts-year-end.js', 'mountYearEnd'],
    ['funds', 'Funds', 'Funds', 'accounts.funds', 'accounts-funds.js', 'mountFunds'],
  ].map(([route, title, short, screen, file, mount]) => ({
    pattern: `accounts/${route}`, module: 'accounts', tab: `accounts/${route}`, title, short, screen, fund: route !== 'funds', view: { file, mount },
  })),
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

// the phone's bottom bar; an item shows when its page may be opened (More always shows)
export const BOTTOM = [
  { key: 'dashboard', label: 'Home', icon: 'house', href: 'dashboard' },
  { key: 'accounts', label: 'Accounts', icon: 'book-open', href: 'accounts/documents' },
  { key: 'tables', label: 'Tables', icon: 'database', href: 'tables/rank' },
  { key: 'users', label: 'Users', icon: 'users', href: 'admin/users' },
  { key: 'more', label: 'More', icon: 'layout-grid' },
];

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

/** Which bottom bar item a page belongs to on a phone. */
export function bottomKeyFor(info) {
  if (!info) return 'more';
  if (info.path === 'dashboard') return 'dashboard';
  if (info.module && ['accounts', 'tables'].includes(info.module.key)) return info.module.key;
  if (info.tab === 'admin/users') return 'users';
  return 'more';
}
