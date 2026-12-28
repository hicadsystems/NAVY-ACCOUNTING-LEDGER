/*
 * Reports: the balance sheet, the surplus or deficit by month or year, against the year before, each figure
 * opening the accounts behind it; and one place that lists every report of the system.
 */
const REPORTS = [
  ['Trial Balance and Statements', [
    ['Balance Sheet Report', 'Assets, liabilities and funds, against the year before', 'reports/balance-sheet', 'reports.statements'],
    ['Surplus & Deficit Report', 'Income and expenses by month or year', 'reports/surplus', 'reports.statements'],
    ['Trial Balance', 'Main ledger, subsidiary ledger or one main account', 'accounts/trial-balance', 'accounts.trial'],
    ['Trial Balance Report', 'Every account of the subsidiary ledger', 'accounts/trial-balance:all', 'accounts.trial'],
    ['Main Trial Balance Report', 'The main ledger', 'accounts/trial-balance:main', 'accounts.trial'],
    ['Audit Trail', 'Account History: one account between two months', 'accounts/history', 'accounts.history'],
    ['Chart of Account', 'The accounts and balance sheet lines', 'accounts/chart', 'accounts.chart'],
    ['Document Enquiry', 'Receipts, payments and journals, with vouchers', 'accounts/documents', 'accounts.documents'],
  ]],
  ['Personnel and Contribution', [
    ['Personnel', 'The register and each member’s statement', 'members', 'members.register'],
    ['Contribution Generated', 'What each member gave against what was expected', 'contributions/monthly', 'contributions.monthly'],
    ['Discrepancy', 'Short, over and missing contributions', 'contributions/discrepancies', 'contributions.monthly'],
    ['Pay Per-Rank', 'The amount of each rank', 'contributions/rates', 'contributions.rates'],
    ['Payroll Posting Summary', 'What each payroll month posted', 'payroll/months', 'payroll.months'],
  ]],
  ['Loan Processing', [
    ['Loan Register', 'Loans by status and date', 'loans/reports:register', 'loans.reports'],
    ['Receivable List', 'Principal, interest, months paid and what is owed', 'loans/reports:receivables', 'loans.reports'],
    ['Loan Summary', 'Each batch: expected and paid', 'loans/reports:summary', 'loans.reports'],
    ['Loans Behind', 'Months paid fewer than months due', 'loans/reports:behind', 'loans.reports'],
    ['Loan Position', 'The balance of every loan account', 'loans/reports:position', 'loans.reports'],
    ['Batch List', 'The loans of one batch', 'loans/reports:batch', 'loans.reports'],
    ['Loan Repayment', 'Due and received, month by month', 'loans/repayments', 'loans.repayments'],
    ['Loan Type and Loan Per Rank', 'Types, rates and limits by rank', 'loans/types', 'loans.types'],
  ]],
  ['Claim Processing and Navip', [
    ['Claim Report By Date', 'Who is to be paid, by claim type', 'claims/reports:schedule', 'claims.reports'],
    ['Claim Report By Personnel', 'Every claim of one member', 'claims/reports:member', 'claims.reports'],
    ['Claim Amounts by Rank', 'What each rank is paid', 'claims/types', 'claims.types'],
    ['Navip Report', 'By batch or by date, with the working', 'navip/schedule', 'navip.records'],
    ['Navip Pay Per-Rank', 'By rank and effective month', 'navip/amounts', 'navip.records'],
  ]],
  ['Investment Register', [
    ['Investment Register', 'Deposits and shares, with what is due', 'investments', 'investments.register'],
    ['Stock List', 'Companies and units held', 'investments/shares', 'investments.register'],
  ]],
  ['School', [
    ['Nominal Roll', 'Students by school, class, status and parent', 'school/reports:roll', 'school.reports'],
    ['Students Fin Record', 'One student’s charges, payments and claim', 'school/reports:record', 'school.reports'],
    ['School Summary Reports', 'Strength, insured and on claim', 'school/reports:summary', 'school.reports'],
    ['Print Payment Schedule', 'Who is to pay this term', 'school/payments:schedule', 'school.payments'],
    ['Print Discrepancy Report', 'Missing, short, over and unknown', 'school/payments:diffs', 'school.payments'],
    ['Defaulter for the Year', 'Who has not paid', 'school/payments:defaulters', 'school.payments'],
    ['Claim Payment Proposal', 'School fees to be paid from claims', 'school/claims:claims', 'school.claims'],
    ['Claim Status', 'One student’s claim', 'school/claims:status', 'school.claims'],
    ['School Fee', 'By session, term, category and type', 'school/admin:fees', 'school.setup'],
  ]],
  ['Administration', [
    ['Static Table', 'Ranks, states, local governments, banks, relationships', 'tables/rank', 'tables.rank'],
    ['System Audit Trail', 'Every action and change', 'admin/audit', 'admin.audit'],
  ]],
];

function viewReports() {
  const q = (state.q.reports || '').trim().toLowerCase();
  const groups = (isEmpty() ? [] : REPORTS).map(([title, list_]) => [title, list_.filter(([n, d, , screen]) => can(screen) && `${n} ${d} ${title}`.toLowerCase().includes(q))]).filter(([, l]) => l.length);
  const count = groups.reduce((n, [, l]) => n + l.length, 0);
  return pageHeader('Reports', 'Every report of the system in one place')
    + toolbar('reports', 'Search reports', count, ['report', 'reports'])
    + (groups.map(([title, list_]) => `<section class="mb-5"><h2 class="mb-2 text-2xs font-semibold uppercase tracking-widest text-muted-foreground">${esc(title)}</h2><div class="grid grid-cols-3 gap-3 phone:grid-cols-1">${list_.map(([name, what, href]) => {
      const [route_, tab] = href.split(':');
      const inner = `<span class="flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-brand/10 text-brand">${ic('chart-column')}</span><span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(name)}</b><span class="block text-xs text-muted-foreground">${esc(what)}</span></span>`;
      return href ? `<a href="#${route_}" ${tab ? `data-act="${route_ === 'accounts/trial-balance' ? 'tb-go' : 'report-go'}" data-tab="${tab}" data-to="${route_}"` : ''} class="${CARD} flex items-start gap-3 p-3 transition hover:shadow-pop">${inner}${ic('chevron-right', 'icon flex-none text-muted-foreground')}</a>` : `<div class="${CARD} flex items-start gap-3 p-3 opacity-60">${inner}${pill('Later', 'neutral')}</div>`;
    }).join('')}</div></section>`).join('') || `<div class="${CARD}">${empty('search', 'No Report Matches')}</div>`);
}

// ---- which months and funds ------------------------------------------------------------------------------
const statementPeriods = () => [...MONTHS].reverse();
const statementFund = () => (state.ui.stFund === undefined ? state.fund : state.ui.stFund);
const statementFundPicker = () => picker('stFund', [['ALL', 'All Funds Together'], ...BOOK.funds.map((f) => [f.id, f.name])], statementFund(), 'Fund');
const statementFundName = (f) => (f === 'ALL' ? 'All Funds' : fundName(f));
const PRIOR_NOTE = 'The year before is shown from the old books’ figures, brought in with the balances. This demo’s journal starts at 01/07/2026, so 2026 counts July onwards.';
// a column's amount; a figure that is nil is a dash
const figure = (v) => (v ? (v < 0n ? `(${money.format(-v, { symbol: false })})` : money.format(v, { symbol: false })) : '-');

// one statement as rows that open their accounts
function statementTable(groups, periods, footers, labelOf) {
  const head = `<div class="grid grid-cols-[minmax(0,1fr)_9rem_9rem] items-end gap-3 border-b-2 border-border px-4 py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground phone:grid-cols-[minmax(0,1fr)_6rem_6rem] phone:gap-2 phone:px-3"><span></span><span class="text-right">${esc(labelOf(periods[0]))}</span><span class="text-right">${esc(labelOf(periods[1]))}</span></div>`;
  const amounts = (a, cls = '') => a.map((v) => `<span class="text-right tabular-nums phone:text-xs ${cls}">${figure(v)}</span>`).join('');
  const grid = 'grid grid-cols-[minmax(0,1fr)_9rem_9rem] items-center gap-3 px-4 phone:grid-cols-[minmax(0,1fr)_6rem_6rem] phone:gap-2 phone:px-3';
  const body = groups.map((g) => `<div class="border-b border-border"><div class="${grid} bg-subtle/70 py-2 text-sm font-semibold"><span>${esc(g.title)}</span><span></span><span></span></div>
    ${g.lines.map((l) => `<button type="button" data-act="fig-open" data-code="${esc(l.code)}" class="${grid} w-full border-t border-border/60 py-2 text-left text-sm transition-colors hover:bg-subtle phone:min-h-12"><span class="flex min-w-0 items-center gap-1.5"><span class="min-w-0 flex-1 break-words">${esc(l.name)}</span>${ic('chevron-right', 'icon flex-none text-muted-foreground')}</span>${amounts(l.amounts)}</button>`).join('') || `<p class="px-4 py-2 text-sm text-muted-foreground">Nothing.</p>`}
    <div class="${grid} border-t border-border py-2 text-sm font-semibold"><span>Total ${esc(g.title)}</span>${amounts(g.total)}</div></div>`).join('');
  return `<div class="${CARD} overflow-hidden">${head}${body}${footers.map(([label, values, strong]) => `<div class="${grid} py-2.5 text-sm ${strong ? 'bg-brand/5 font-bold' : 'font-semibold'}"><span>${esc(label)}</span>${amounts(values)}</div>`).join('')}</div>`;
}

function sheetData() {
  const fund = statementFund();
  const p = state.ui.bsMonth || '202612';
  const sheet = balanceSheet(BOOK, fund, p);
  return { fund, p, sheet, groups: sheet.groups.map((g) => ({ title: g.title, lines: g.lines, total: g.amounts })) };
}
function viewBalanceSheet() {
  const d = sheetData();
  const zero = isEmpty() || d.groups.every((g) => !g.lines.length);
  const balanced = d.sheet.assets.every((v, i) => v === d.sheet.funded[i]);
  return backLink('reports', 'Reports')
    + pageHeader('Balance Sheet Report', `${statementFundName(d.fund)} at the end of ${period.label(d.p)}, against ${period.label(yearBefore(d.p))}`, zero ? '' : b('Print', 'blue', 'data-act="bs-print"', 'printer') + b('Excel', 'outline', 'data-act="download" data-what="the balance sheet as a spreadsheet"', 'download'))
    + filterRow(picker('bsMonth', monthOptions(statementPeriods()), d.p, 'Period') + statementFundPicker())
    + (zero ? `<div class="${CARD}">${empty('chart-column', 'Nothing to Show', 'No balances for this fund and month.')}</div>`
      : statementTable(d.groups, d.sheet.periods, [['Total Liabilities, Fund and Surplus', d.sheet.funded, true]], period.label)
        + `<div class="mt-3">${warnLine(balanced ? 'Assets equal liabilities, accumulated fund and surplus in both columns.' : 'The sheet does not balance.', balanced ? 'success' : 'error')}</div>`
        + `<div class="mt-3 space-y-2">${waitingLine(PRIOR_NOTE)}${openRule('A6', 'The old report lists each balance sheet line with debit and credit columns. The grouping and order here are by line; a sample of the report the Navy files would settle it.')}</div>`);
}

function surplusData() {
  const fund = statementFund();
  const mode = state.ui.spMode || 'year';
  const p = state.ui.spMonth || '202612';
  const s = surplusStatement(BOOK, fund, p, mode);
  const label = (at) => (mode === 'month' ? period.label(at) : `To ${period.label(at)}`);
  return { fund, mode, p, s, label, groups: [{ title: 'Income', lines: s.income, total: s.incomeTotal }, { title: 'Expenses', lines: s.expenses, total: s.expenseTotal }] };
}
function viewSurplus() {
  const d = surplusData();
  const zero = isEmpty() || (!d.s.income.length && !d.s.expenses.length);
  return backLink('reports', 'Reports')
    + pageHeader('Surplus & Deficit Report', `${statementFundName(d.fund)}, ${d.mode === 'month' ? period.label(d.p) : `the year to ${period.label(d.p)}`}, against the year before`, zero ? '' : b('Print', 'blue', 'data-act="sp-print"', 'printer') + b('Excel', 'outline', 'data-act="download" data-what="the statement as a spreadsheet"', 'download'))
    + filterRow(picker('spMode', [['month', 'One Month'], ['year', 'Year to Date']], d.mode, 'Show', 'w-40') + picker('spMonth', monthOptions(statementPeriods()), d.p, 'Period') + statementFundPicker())
    + (zero ? `<div class="${CARD}">${empty('chart-column', 'Nothing to Show', 'No income or expense for this fund and month.')}</div>`
      : statementTable(d.groups, d.s.periods, [['Surplus / (Deficit)', d.s.surplus, true]], d.label) + `<div class="mt-3">${waitingLine(PRIOR_NOTE)}</div>`);
}

// the accounts behind one figure
function figureDialog(code) {
  const onSheet = route === 'reports/balance-sheet';
  const d = onSheet ? sheetData() : surplusData();
  const line = d.groups.flatMap((g) => g.lines).find((l) => l.code === code);
  const periods = onSheet ? d.sheet.periods : d.s.periods;
  const label = onSheet ? period.label : d.label;
  const members = (a) => a.acct.length === 4;
  const accounts = line.accounts.filter((a) => a.amounts.some((v) => v !== 0n));
  openDialog({
    title: line.name, size: 'lg',
    body: `<div class="space-y-3"><p class="text-sm text-muted-foreground">${esc(statementFundName(d.fund))} · the accounts that make the figure</p>${lineTable({
      columns: [['Description', (a) => (members(a) ? `<span class="block font-medium">${esc(a.name)}</span><span class="block text-xs text-muted-foreground">${esc(a.acct)} · every member’s account</span>` : `<span class="block font-medium">${esc(a.name)}</span><span class="block font-mono text-xs text-muted-foreground">${esc(a.acct)}</span>`)], [label(periods[0]), (a) => figure(a.amounts[0]), 'num'], [label(periods[1]), (a) => figure(a.amounts[1]), 'num'], ['', (a) => (d.fund === 'ALL' ? '' : `<button type="button" data-act="fig-account" data-acct="${a.acct}" data-fund="${d.fund}" class="${btn.ghost}">${members(a) ? 'Accounts' : 'History'}</button>`)]],
      rows: accounts, foot: ['Total', figure(line.amounts[0]), figure(line.amounts[1]), ''],
      phone: (a) => ({ title: a.name, subtitle: a.acct, amounts: [[label(periods[0]), figure(a.amounts[0])], [label(periods[1]), figure(a.amounts[1])]] }),
    })}
    <div class="space-y-1 desk:hidden">${d.fund === 'ALL' ? '' : accounts.map((a) => `<button type="button" data-act="fig-account" data-acct="${a.acct}" data-fund="${d.fund}" class="${btn.outline} w-full">${members(a) ? 'Member Accounts of' : 'History of'} ${esc(a.acct)}</button>`).join('')}</div>
    ${d.fund === 'ALL' ? '<p class="text-xs text-muted-foreground">Choose one fund to open an account’s history.</p>' : ''}</div>`,
    foot: cancel('Close'),
  });
}

Object.assign(PART_ACT, {
  'report-go': (el) => {
    const key = { 'loans/reports': 'lrTab', 'claims/reports': 'crTab', 'school/reports': 'schRepTab', ...tabKeys }[el.dataset.to];
    state.ui[key] = el.dataset.tab;
    if (location.hash === `#${el.dataset.to}`) render();
  },
  'fig-open': (el) => figureDialog(el.dataset.code),
  'fig-account': (el) => {
    closeDialog();
    state.fund = el.dataset.fund;
    if (el.dataset.acct.length === 4) { state.ui.tbMode = 'one'; state.ui.tbMain = el.dataset.acct; location.hash = '#accounts/trial-balance'; return; }
    state.ui.histAcct = el.dataset.acct;
    location.hash = '#accounts/history';
  },
  'bs-print': () => { const d = sheetData(); showPdf('Balance Sheet', ...balanceSheetData(BOOK, d.fund, d.p)); },
  'sp-print': () => { const d = surplusData(); showPdf('Surplus and Deficit', ...surplusPrintData(BOOK, d.fund, d.p, d.mode)); },
});
