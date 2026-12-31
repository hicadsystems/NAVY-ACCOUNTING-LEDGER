/*
 * Loan Reports (#loans/reports): the receivable list, the summary by batch, loans behind, the balance of every loan account, the
 * register by date and the list of one batch, on the screen, on paper and in Excel. The server works each out once.
 *   ?report=&type=&batch=&year=&only=&status=&from=&to=&q=&funds=all     (all optional) keeps what is shown
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { encode, filterRow, mono, num } from './accounts-common.js';
import { ALL, BASE, dateFilter, excelButton, figure, fundFilter, openLoan, printButton, standingPill, two, wrap } from './loans-common.js';

const TABS = [['receivables', 'Receivable List'], ['summary', 'Loan Summary'], ['behind', 'Behind'], ['position', 'Loan Position'], ['register', 'Loan Register'], ['batch', 'Batch List']];
const ABOUT = {
  receivables: 'Months paid and what was repaid are what the money received covers.', summary: 'Expected to date is an instalment for each month up to the one before the open month, less the months a loan was stopped.', behind: 'Loans whose money covers fewer months than are due.',
  position: 'The balance of each member’s loan account as the ledger has it, with its side.', register: 'By the date the application was entered.', batch: 'The loans of one batch, the highest rank first.',
};
const STATUSES = [['waiting', 'Waiting for Approval'], ['failed', 'Did Not Pass a Test'], ['approved', 'Approved, Not Paid'], ['paying', 'Payment Waiting'], ['paid', 'Being Repaid'], ['stopped', 'Stopped'], ['retired', 'Retired'], ['repaid', 'Repaid'], ['rejected', 'Rejected'], ['reversed', 'Payment Reversed']];
const options = (rows) => rows.map(([value, label]) => ({ value, label }));

export async function mountLoanReports(outlet, { info, query = {}, intent = null }) {
  const wanted = (intent && intent.tab) || query.report;
  const now = {
    report: TABS.some(([k]) => k === wanted) ? wanted : 'receivables', type: query.type || '', batch: (intent && intent.batch) || query.batch || '', year: query.year || '', only: query.only === 'yes' ? 'yes' : '', status: query.status || '', from: query.from || '', to: query.to || '', q: query.q || '', funds: query.funds === ALL ? ALL : '',
  };
  const types = (await api.get(`${BASE}/reports?${encode({ report: 'receivables', page: 1 })}`)).meta.types || [];
  let asked = 0;
  const filters = h('div');
  const body = h('div', { dataset: { loanReport: '' } });
  const said = h('p', { className: 'mb-3 text-sm text-muted-foreground' });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.report, onChange: (key) => { Object.assign(now, { report: key, batch: '' }); show(); } });
  const url = (what = '') => `${BASE}/reports${what}?${encode(now)}`;
  const nameOf = () => `NAVY-LEDGER_loan-${now.report}`;
  const excel = h('span', { className: 'contents' });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Receivable list, loan summary and position, batch list and register', actions: [excel] }), tabs.el, filters, said, body);
  await show();

  function keep() { window.history.replaceState(window.history.state, '', `#loans/reports?${encode({ ...now, report: now.report === 'receivables' ? '' : now.report })}`.replace(/\?$/, '')); }

  async function show() {
    keep();
    const mine = asked += 1;
    let first;
    try { first = await api.get(`${url()}&page=1`); } catch (err) {
      if (err.code === 'NOT_EVERY_FUND' && now.funds) { now.funds = ''; await show(); return; }
      throw err;
    }
    if (mine !== asked) return;
    const { meta } = first;
    const title = TABS.find(([k]) => k === now.report)[1];
    excel.replaceChildren(excelButton(() => url('/excel'), nameOf(), 'Excel'), printButton('Print', title, () => url('/print'), nameOf(), 'blue'));
    said.textContent = ABOUT[now.report];
    drawFilters(meta);

    // twelve columns do not fit a page: the rank and the number go under the name, as the approved page has them
    const under = now.report === 'receivables' ? ['rank', 'serviceNumber'] : [];
    const cells = meta.columns.filter((c) => !under.includes(c.key)).map((c, i) => (under.length && c.key === 'name' ? { key: c.key, label: c.label, render: (r) => h('span', { className: 'block font-medium text-foreground' }, [two(r.name, `${r.serviceNumber} · ${r.rank}`)]) } : column(c, i)));
    let start = first; // the first page is here already
    const totals = h('div', { className: 'mt-3 empty:hidden' });
    const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q', value: now.q }, noun: ['row', 'rows'], onChange: (v) => { now.q = v.q; keep(); lv.reload({ resetPage: true }); } });
    const by = (key) => meta.columns.find((c) => c.key === key);
    const lv = listView({
      columns: cells, load: async ({ page }) => { if (start && page === 1) { const r = start; start = null; return r; } return api.get(`${url()}&page=${page}`); },
      onPick: { loan: can('loans.register') ? (r) => openLoan(r, now.report === 'behind' ? 'repayment' : '') : null, batch: (r) => { if (r.id) { Object.assign(now, { report: 'batch', batch: r.id, type: String(r.typeId) }); tabs.setActive('batch'); show(); } }, account: can('members.register') ? (r) => navigate(`members/${r.memberId}`, { tab: 'loans' }) : null }[meta.link],
      card: {
        title: (r) => (now.report === 'summary' ? r.batch : r.name), subtitle: (r) => (now.report === 'position' ? r.code : now.report === 'summary' ? `${r.type} · from ${formatDisplayDate(r.effective)}` : `${r.serviceNumber} · ${r.type || r.rank}`),
        body: (r) => ({ receivables: () => `Owes ${figure(r.owed)} of ${figure(r.total)}`, summary: () => `${r.people === '1' ? '1 person' : `${r.people} people`} · paid ${figure(r.paid)} of ${figure(r.total)}`, behind: () => `${r.paid} of ${r.due} months paid · owes ${figure(r.owed)}`, position: () => r.sided, register: () => formatMoney(r.amount), batch: () => formatMoney(r.amount) })[now.report](),
        aside: (r) => (r.standing && r.standing.label ? standingPill(r.standing) : null),
      },
      empty: { icon: 'chart-column', title: 'Nothing to Show', text: now.report === 'behind' ? 'No loan is behind.' : 'No loan fits what is chosen.' },
      onLoaded: ({ meta: m, error }) => {
        if (error) return;
        tb.setCount(m.total);
        const said_ = Object.entries(m.totals || {}).filter(([k]) => by(k));
        totals.replaceChildren(...(m.total && said_.length ? [h('dl', { className: 'flex flex-wrap gap-x-6 gap-y-1 rounded-card bg-subtle/70 px-4 py-3 text-sm', dataset: { totals: '' } }, said_.map(([k, v]) => h('div', { className: 'flex gap-2' }, [h('dt', { className: 'text-muted-foreground', text: /^Total/.test(by(k).label) ? by(k).label : `Total ${by(k).label}` }), h('dd', { className: 'font-semibold tabular-nums', text: by(k).kind === 'money' ? formatMoney(v) : v })])))] : []));
      },
    });
    const search = ['receivables', 'behind', 'position', 'register', 'batch'].includes(now.report);
    body.replaceChildren(search ? tb.el : '', lv.el, totals);
  }

  function column(c, i) {
    if (c.kind === 'money') return num(c.key, `${c.label} (₦)`, (r) => figure(r[c.key]));
    if (c.kind === 'number' || c.right) return num(c.key, c.right ? `${c.label} (₦)` : c.label, (r) => r[c.key]);
    if (c.kind === 'date') return { key: c.key, label: c.label, render: (r) => formatDisplayDate(r[c.key]) };
    if (c.key === 'status') return { key: c.key, label: c.label, render: (r) => standingPill(r.standing) };
    if (c.code) return { key: c.key, label: c.label, render: (r) => mono(r[c.key]) };
    return { key: c.key, label: c.label, render: (r) => (c.key === 'type' && r.batch && now.report !== 'batch' && now.report !== 'summary' ? two(r.type, `Batch ${r.batch}`) : i === 0 ? r[c.key] : wrap(r[c.key] || '-')) };
  }

  function drawFilters(meta) {
    const r = now.report;
    const fund = fundFilter({ mayAll: meta.mayAll, now, keep, load: show });
    const year = Number.parseInt(meta.year || '0', 10);
    const this_ = new Date().getFullYear();
    const all = { value: ALL, label: 'All Batches' };
    const list = [
      r === 'receivables' ? { name: 'batch', label: 'Batch', options: [all, ...meta.batches.map((b) => ({ value: b, label: b }))], value: now.batch || ALL, className: 'w-44' } : null,
      r === 'batch' && meta.batches.length ? { name: 'batch', label: 'Batch', options: meta.batches.map((b) => ({ value: b, label: b })), value: meta.batch, className: 'w-44' } : null,
      r === 'summary' ? { name: 'year', label: 'Year', options: [...new Set([year, ...Array.from({ length: 10 }, (_, n) => this_ - n)])].sort((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) })), value: String(year), className: 'w-32' } : null,
      r === 'position' ? null : { name: 'type', label: 'Loan Type', options: [{ value: ALL, label: 'All Types' }, ...types.map((t) => ({ value: String(t.id), label: t.name }))], value: now.type || ALL },
      r === 'receivables' ? { name: 'only', label: 'Only Outstanding', options: options([['no', 'No'], ['yes', 'Yes']]), value: now.only || 'no', className: 'w-40' } : null,
      ...(r === 'register' ? [{ name: 'status', label: 'Status', options: [{ value: ALL, label: 'All Statuses' }, ...options(STATUSES)], value: now.status || ALL }, dateFilter('from', 'From', now, show), dateFilter('to', 'To', now, show)] : []),
      fund.control,
    ].filter(Boolean);
    filters.replaceChildren(filterRow(list, (key, value) => {
      if (key === 'fund') { fund.change(value); return; }
      now[key] = value === ALL || value === 'no' ? '' : value;
      if (key === 'type') now.batch = '';
      show();
    }));
  }
}
