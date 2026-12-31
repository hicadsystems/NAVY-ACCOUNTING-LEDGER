/* The route, render(), the fund in view, the demo's own controls and the events of the accounts screens. */
const VIEWS = {
  dashboard: viewDashboard, members: viewMembers, 'members/refresh': viewRefresh, profile: viewProfile,
  'accounts/documents': viewDocuments, 'accounts/chart': viewChart, 'accounts/history': viewHistory, 'accounts/trial-balance': viewTrial, 'accounts/opening': viewOpening, 'accounts/month-end': viewMonthEnd, 'accounts/year-end': viewYearEnd, 'accounts/funds': viewFunds,
  'contributions/monthly': viewMonthly, 'contributions/discrepancies': viewDiscrepancies, 'contributions/rates': viewRates,
  'payroll/months': viewMonths, 'payroll/codes': viewCodes,
  'admin/users': viewUsers, 'admin/roles': viewRoles, 'admin/password': viewPassword, 'admin/audit': viewAudit, 'admin/settings': viewSettings,
  loans: viewLoans, 'loans/payments': viewLoanPayments, 'loans/repayments': viewRepayments, 'loans/types': viewLoanTypes, 'loans/reports': viewLoanReports,
  claims: viewClaims, 'claims/payments': viewClaimPayments, 'claims/types': viewClaimTypes, 'claims/reports': viewClaimReports,
  navip: viewNavip, 'navip/schedule': viewNavipSchedule, 'navip/amounts': viewNavipAmounts,
  investments: viewInvestments, 'investments/shares': viewStocks,
  reports: viewReports, 'reports/balance-sheet': viewBalanceSheet, 'reports/surplus': viewSurplus,
  school: viewSchool, 'school/students': viewStudents, 'school/payments': viewSchoolPayments, 'school/claims': viewSchoolClaims, 'school/admin': viewSchoolAdmin, 'school/reports': viewSchoolReports,
};
function viewFor(r) {
  if (r.startsWith('tables/') && TABLES[r.slice(7)]) return () => viewTable(r.slice(7));
  const member = /^members\/(\d+)$/.exec(r);
  if (member) return () => viewMember(member[1]);
  const batch = /^payroll\/batch\/(\d+)$/.exec(r);
  if (batch) return () => viewBatch(batch[1]);
  const record = /^(loans|claims|navip)\/(\d+)$/.exec(r);
  if (record) return () => ({ loans: viewLoan, claims: viewClaim, navip: viewNavipRecord }[record[1]])(record[2]);
  const school = /^school\/(students|payments|claims)\/(\d+)$/.exec(r);
  if (school) return () => ({ students: viewStudent, payments: viewPaymentBatch, claims: viewSchoolClaim }[school[1]])(school[2]);
  return VIEWS[r] || null;
}

const stateBanner = () => (state.pageState === 'normal' ? '' : `<div class="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-dashed border-warning bg-warning-soft px-3 py-2 text-xs text-warning" role="note"><span class="min-w-0 flex-1">Layout demo: showing the <b>${STATES.find(([k]) => k === state.pageState)[1]}</b> state of each page.</span>${b('Back to Normal', 'ghost', 'data-act="retry"')}</div>`);

const fundItems = () => BOOK.funds.map((f) => `<button type="button" role="menuitem" data-act="fund-set" data-id="${f.id}" class="${menuItem}"><span class="flex h-5 w-5 flex-none items-center justify-center">${f.id === state.fund ? ic('check', 'icon text-brand') : ''}</span><span class="min-w-0 flex-1"><b class="block truncate font-semibold">${esc(f.name)}</b><span class="block text-xs text-muted-foreground">Open month: ${esc(openMonth(f))}</span></span></button>`).join('');
function renderFund() {
  const f = fundNow();
  $('#fund-box').innerHTML = `<button type="button" data-act="fund-menu" aria-haspopup="menu" aria-label="Fund: ${esc(f.name)}. Open month ${esc(openMonth(f))}. Change fund" class="flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-brand/30 bg-brand/10 pl-3 pr-2 text-sm hover:border-brand">
      ${ic('database', 'icon text-brand')}<b class="font-semibold">${esc(f.name)}</b><span class="text-muted-foreground">Open: ${esc(openMonth(f))}</span>${ic('chevron-down', 'icon text-muted-foreground')}</button>
    <div id="fund-menu" role="menu" class="absolute left-0 top-full z-40 mt-1 hidden w-72 rounded-card border border-border/70 bg-popover p-1 text-popover-foreground shadow-pop">${fundItems()}</div>`;
}

// a page's own tabs move as the module's tabs do: the open one comes to the middle of a row that overflows
function showOpenTab() {
  document.querySelectorAll('#view [role="tablist"]').forEach((strip) => {
    const on = strip.querySelector('[aria-selected="true"]');
    if (!on || strip.scrollWidth <= strip.clientWidth) return;
    const [row, tab] = [strip, on].map((el) => el.getBoundingClientRect());
    strip.scrollLeft += tab.left - row.left - (row.width - tab.width) / 2;
  });
}

function render() {
  route = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const view = viewFor(route);
  if (!view) { location.replace('#dashboard'); return; }
  const info = pageInfo(route);
  let html;
  if (state.pageState === 'denied' || (info.screen && !can(info.screen))) html = deniedView(info.title);
  else if (state.pageState === 'loading') html = loadingView(info.title);
  else if (state.pageState === 'error') html = errorView(info.title);
  else html = view();
  $('#view').innerHTML = stateBanner() + html;
  showOpenTab();
  renderRail(route);
  const detail = DETAIL.find(([re]) => re.test(route));
  renderTabs(detail ? detail[1] : route);
  renderPhoneHeader(route);
  renderBottomBar(route);
  renderFund();
  document.title = `${info.title} · NAVY ACCOUNTING LEDGER`;
}
window.addEventListener('hashchange', () => { closeDialog(); closePalette(); closePicks(); state.found = null; render(); $('#page').scrollTop = 0; });

// ---- the demo's own controls: who is signed in, and which state the pages show -------------------------
function demoControls() {
  openDialog({
    title: 'Demo Controls', size: 'sm',
    body: `<div class="space-y-4"><p class="text-sm text-muted-foreground">These belong to the layout demo, not to the system.</p>
      ${field('Signed In As', `<select name="demo-user" data-demo="user" class="${INPUT}" aria-label="Signed in as">${USERS.map((u) => `<option value="${u.username}"${u.username === ME.username ? ' selected' : ''}>${esc(u.fullName)} · ${esc(u.role)}</option>`).join('')}</select>`, { hint: 'What may be opened and approved follows the role.' })}
      <div><div class="${LABEL}">Page State</div><div class="flex flex-wrap gap-1.5">${STATES.map(([k, t]) => `<button type="button" data-act="demo-state" data-to="${k}" aria-pressed="${state.pageState === k}" class="rounded-full px-3 py-1.5 text-xs font-semibold phone:h-tap phone:px-4 phone:text-sm ${state.pageState === k ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground hover:bg-subtle'}">${t}</button>`).join('')}</div></div></div>`,
    foot: b('Close', 'primary', 'data-act="close"'),
  });
}

function fundSet(id) {
  state.fund = id;
  ['histAcct', 'tbMain', 'docMonth', 'stFund', 'lnFund', 'ivFund'].forEach((k) => delete state.ui[k]);
  state.page = {};
  closeDialog();
  $('#fund-menu')?.classList.add('hidden');
  // as the app: said over the whole page, then the dashboard
  const said = document.createElement('div');
  const show = (mark, tone, title, text) => { said.innerHTML = `<div class="flex w-full max-w-xs flex-col items-center gap-3 rounded-dialog bg-background px-6 py-8 text-center text-foreground shadow-pop"><span class="flex h-12 w-12 items-center justify-center rounded-full ${tone}">${mark}</span><p class="text-base font-semibold">${esc(title)}</p><p class="text-sm text-muted-foreground">${esc(text)}</p></div>`; };
  said.className = 'fixed inset-0 z-[70] flex items-center justify-center bg-scrim p-6 backdrop-blur-sm';
  said.setAttribute('role', 'status');
  show(ic('loader-circle', 'icon h-6 w-6 animate-spin'), 'bg-brand/10 text-brand', `Changing to ${fundNow().name}`, 'Please wait.');
  document.body.appendChild(said);
  setTimeout(() => {
    show(ic('check', 'icon h-6 w-6'), 'bg-success-soft text-success', `Now working in ${fundNow().name}`, `Open month: ${openMonth(fundNow())}`);
    if (location.hash === '#dashboard') render(); else location.hash = '#dashboard';
  }, 900);
  setTimeout(() => said.remove(), 1700);
}

Object.assign(ACT, PART_ACT, {
  'fund-menu': () => { if (window.matchMedia('(max-width: 760px)').matches) ACT['fund-sheet'](); else $('#fund-menu').classList.toggle('hidden'); },
  'fund-sheet': () => openDialog({ title: 'Change Fund', size: 'sm', body: `<p class="mb-2 text-sm text-muted-foreground">You work in one fund at a time.</p>${fundItems()}` }),
  'fund-set': (el) => fundSet(el.dataset.id),
  'demo-controls': () => { $('#account-menu')?.classList.add('hidden'); demoControls(); },
  'demo-state': (el) => { state.pageState = el.dataset.to; closeDialog(); render(); },
  // the print list of a static table, as the app's own template makes it
  print: () => {
    const slug = route.slice(7);
    const t = TABLES[slug];
    const [, , title] = TABLE_TABS.find(([s]) => s === slug);
    showPdf(`${title} List`, 'static-table-list', {
      title: title.toUpperCase(), orientation: 'portrait', subtitle: `${plural(t.rows.length, 'entry', 'entries')}  |  Printed ${printedOn}`,
      facts: [{ label: 'List', value: title }, { label: 'Search', value: state.q[slug] || 'None' }, { label: 'Status', value: 'All' }],
      table: { columns: [{ label: 'No', kind: 'index', w: '6%' }, ...t.cols.map((c, j) => ({ label: c, key: `c${j}`, kind: j === 0 ? 'name' : 'text' }))], rows: t.rows.map((r) => Object.fromEntries(r.map((v, j) => [`c${j}`, v]))) },
    });
  },
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-pick]')) closePicks();
  const menu = $('#fund-menu');
  if (menu && !e.target.closest('#fund-box')) menu.classList.add('hidden');
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset) return;
  if (el.dataset.pickInput !== undefined) { closePicks(el.closest('[data-pick]')); searchPick(el); return; }
  if (el.dataset.lineField && editing) { editing.lines[Number(el.dataset.i)][el.dataset.lineField] = el.value; refreshTotals(); return; }
  if (el.dataset.docField && editing) editing[el.dataset.docField] = el.value;
});
document.addEventListener('focusin', (e) => { if (e.target.dataset && e.target.dataset.pickInput !== undefined) e.target.select(); });
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el.dataset) return;
  if (el.dataset.ui) {
    if (String(state.ui[el.dataset.ui]) === el.value) return;
    state.ui[el.dataset.ui] = el.value;
    state.page = {};
    setTimeout(render, 0);
  } else if (el.dataset.then && ACT[el.dataset.then]) ACT[el.dataset.then](el);
  else if (el.dataset.demo === 'user' && el.value !== ME.username) {
    signInAs(el.value);
    setTimeout(() => { render(); demoControls(); }, 0);
  }
});
document.addEventListener('submit', (e) => { if (e.target.id === 'confirm-form') { e.preventDefault(); confirmGo(); } });

function start() {
  // the walkthrough reads the books through this, to prove what an action did and did not post
  window.ledgerDemo = { BOOK, trialBalance, loanBalance, chargeFigures, claimLeft };
  const q = new URLSearchParams(location.search);
  if (q.get('user')) signInAs(q.get('user'));
  if (BOOK.fund(q.get('fund'))) state.fund = q.get('fund');
  if (STATES.some(([k]) => k === q.get('state'))) state.pageState = q.get('state');
  render();
  if (framed || q.get('user')) $('#login').classList.add('hidden'); else showLogin();
}
