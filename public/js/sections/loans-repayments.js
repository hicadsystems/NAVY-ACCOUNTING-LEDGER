/*
 * Loan Repayment (#loans/repayments): a month of the loans being repaid, what was due and what payroll and the counter brought;
 * and money received outside payroll, recorded one by one or from a file, which a second person approves.
 *   ?month=&tab=&view=&q=&funds=all     (all optional) keeps what is shown. view=waiting opens on what waits
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field, setFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { searchSelect } from '../ui/search-select.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { getFund } from '../shell/fund.js';
import { amount, attempt, encode, filterRow, mono, note, num, plural, tileRow } from './accounts-common.js';
import { bankAccountBox, date, money, text, valuesOf } from './investments-common.js';
import { ALL, BASE, TWO, excelButton, figure, fundFilter, openLoan, openUpload, printButton, standingPill, statePill, two } from './loans-common.js';
import { openPosted } from './loans-posted.js';

const SCREEN = 'loans.repayments';
const TABS = [['all', 'All'], ['discrepancy', 'Loan Discrepancy'], ['short', 'Short'], ['missed', 'Missed'], ['over', 'Over'], ['matched', 'Matched'], ['not-taken', 'Not Taken Yet'], ['outside', 'Outside Payroll']];
const COUNTED = ['discrepancy', 'short', 'missed', 'over', 'not-taken'];
const back = (period, n) => { const m = Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1 - n; return `${Math.floor(m / 12)}${String((m % 12) + 1).padStart(2, '0')}`; };

export async function mountRepayments(outlet, { info, query = {}, intent = null }) {
  const fund = getFund();
  const wanted = (intent && intent.tab) || (query.view === 'waiting' ? 'outside' : query.tab);
  const now = { month: /^\d{6}$/.test(query.month || '') ? query.month : fund.period, tab: TABS.some(([k]) => k === wanted) ? wanted : 'all', q: query.q || '', funds: query.funds === ALL ? ALL : '' };
  let mayAll = null;
  let left = false;
  const header = h('div');
  const filters = h('div');
  const top = h('div');
  const lists = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.tab, onChange: (key) => { now.tab = key; pickList(); again(); } });
  const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q', value: now.q }, noun: ['row', 'rows'], onChange: (v) => { now.q = v.q; again(); } });
  const month = listView({
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Full Name', render: (r) => two(r.name, r.rank) }, { key: 'type', label: 'Loan Type', render: (r) => two(r.type, r.number) }, { key: 'from', label: 'Comes From', render: (r) => r.from || 'N/A' },
      num('due', 'Due (₦)', (r) => figure(r.due)), num('came', 'Received (₦)', (r) => (r.state === 'not-taken' ? '-' : figure(r.came))), { key: 'state', label: 'Status', render: (r) => statePill(r.state) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/repayments?${encode({ ...now, page })}`), rowKey: (r) => `${r.id || 'over'}-${r.memberId}`,
    onPick: can('loans.register') ? (r) => { if (r.id) openLoan(r, 'repayment'); else toast('This is above what the member owes. It is on no loan: it stands in credit on their loan account, and goes to their next loan.', 'info'); } : null,
    card: { title: (r) => r.name, subtitle: (r) => `${r.serviceNumber} · ${r.type}`, body: (r) => `Due ${figure(r.due)}${r.state === 'not-taken' ? '' : ` · received ${figure(r.came)}`}`, aside: (r) => statePill(r.state) },
    empty: { icon: 'database', title: 'Nothing Here', text: 'No loan has this status for the month.' },
    onLoaded: ({ meta, error }) => { if (!error && !left) { if (now.tab !== 'outside') tb.setCount(meta.total); figures(meta); } },
  });
  const outside = listView({
    columns: [
      { key: 'date', label: 'Date Received', render: (p) => formatDisplayDate(p.date) }, { key: 'reference', label: 'Teller or Receipt No', render: (p) => p.reference }, num('people', 'Members', (p) => String(p.people)), { key: 'by', label: 'Entered By', render: (p) => (p.by ? p.by.name : 'N/A') },
      num('amount', 'Amount (₦)', (p) => amount(p.amount)), { key: 'status', label: 'Status', render: (p) => standingPill(p.standing) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/receipts?${encode({ q: now.q, funds: now.funds, page })}`), onPick: (p) => openPosted('receipts', p, load),
    card: { title: (p) => p.reference, subtitle: (p) => `${formatDisplayDate(p.date)} · ${formatMoney(p.amount)}`, body: (p) => [plural(p.people, 'member'), now.funds ? p.fund : ''].filter(Boolean).join(' · '), aside: (p) => standingPill(p.standing) },
    empty: { icon: 'database', title: 'Nothing Was Received Outside Payroll', text: 'Money paid at the counter is recorded with Record a Repayment.' },
    onLoaded: ({ meta, error }) => { if (!error && !left) { tabs.setCount('outside', meta.counts.waiting); if (now.tab === 'outside') tb.setCount(meta.total); } },
  });
  const waiting = h('div');
  outlet.replaceChildren(header, filters, top, waiting, tabs.el, tb.el, lists);
  pickList();
  drawHeader();
  await load();
  if (intent && intent.open && can(SCREEN, 'add')) (intent.open === 'upload' ? upload : record)();
  return () => { left = true; };

  function pickList() { lists.replaceChildren(now.tab === 'outside' ? outside.el : month.el); }
  function keep() { window.history.replaceState(window.history.state, '', `#loans/repayments?${encode({ ...now, month: now.month === fund.period ? '' : now.month, tab: now.tab === 'all' ? '' : now.tab })}`.replace(/\?$/, '')); }
  function again() { keep(); (now.tab === 'outside' ? outside : month).reload({ resetPage: true }); }
  function record() { openRepayment({ onSaved: load }); }
  function upload() { uploadRepayments(load); }
  async function load() { await Promise.all([month.reload(), outside.reload()]); }

  function drawHeader() {
    const shown = () => encode({ ...now, tab: now.tab === 'outside' ? 'all' : now.tab });
    header.replaceChildren(pageHeader({
      title: info.title, subtitle: 'What payroll and the counter brought against each loan: approving a payroll month updates the loans',
      actions: [excelButton(() => `${BASE}/repayments/excel?${shown()}`, 'NAVY-LEDGER_loan-repayment'), printButton('Print List', 'Loan Repayment', () => `${BASE}/repayments/print?${shown()}`, 'NAVY-LEDGER_loan-repayment'),
        ...(can(SCREEN, 'add') ? [button({ label: 'Loan Repayment Upload', icon: 'upload', onClick: upload }), button({ label: 'Record a Repayment', icon: 'plus', variant: 'primary', onClick: record })] : [])],
    }));
  }
  function figures(meta) {
    if (mayAll !== meta.mayAll) {
      mayAll = meta.mayAll;
      const f = fundFilter({ mayAll, now, keep, load });
      const months = [...new Set([...Array.from({ length: 24 }, (_, n) => back(fund.period, n)), now.month])].sort().reverse();
      filters.replaceChildren(filterRow([{ name: 'month', label: 'Period', options: months.map((m) => ({ value: m, label: monthLabel(m) })), value: now.month }, f.control], (key, value) => {
        if (key === 'fund') { f.change(value); return; }
        now.month = value;
        again();
        if (now.tab === 'outside') month.reload();
      }));
    }
    top.replaceChildren(tileRow([
      statTile({ label: 'Due', value: formatMoney(meta.due), icon: 'sliders-horizontal', tone: 'brand', sub: `${meta.taken} of ${plural(meta.loans, 'loan')} taken in`, money: true }), statTile({ label: 'Received', value: formatMoney(meta.came), icon: 'download', tone: 'secondary', sub: 'Payroll and counter', money: true }),
      statTile({ label: 'Short or Missed', value: String(meta.behind), icon: 'triangle-alert', tone: 'destructive', sub: 'Loans', money: true }),
    ]));
    COUNTED.forEach((k) => tabs.setCount(k, meta.counts[k]));
  }
}

/** Money received outside payroll on one loan. `loan` is chosen already when it opens from the loan's page. */
export async function openRepayment({ loan = null, onSaved = () => {} } = {}) {
  let start;
  try { start = (await api.get(`${BASE}/start`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
  if (!start.bankAccounts.length) { toast('This fund has no bank account set.', 'error'); return; }
  const says = h('p', { className: 'text-sm empty:hidden desk:col-span-2', 'aria-live': 'polite' });
  const titled = (l) => ({ ...l, title: `${l.serviceNumber} · ${l.name} · ${l.type}`, sub: `Owes ${formatMoney(l.owed)}, ${formatMoney(l.monthly)} a month` });
  const tell = (l) => says.replaceChildren(...(l ? ['Owes ', h('b', { text: formatMoney(l.owed) }), `, ${formatMoney(l.monthly)} a month. More than is owed is not taken.`] : []));
  const which = searchSelect({
    name: 'loanId', label: 'Service Number and Loan', value: loan ? titled(loan) : null, placeholder: 'Service number or name', onPick: tell,
    search: async (q) => { const { data } = await api.get(`${BASE}/receipts/loans?${encode({ q })}`); return { more: data.length >= 20, rows: data.map(titled) }; },
  });
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [h('div', { className: TWO }, [
    field({ label: 'Service Number and Loan *', control: which.el, className: 'desk:col-span-2' }), says,
    money('amount', 'Amount'), ...paper(start),
  ]), note('It posts to the books when a second person approves it.', 'quiet')]);
  if (loan) tell(loan);
  const dlg = openDialog({ title: `Record a Repayment · ${start.fund}`, size: 'lg', body: el });
  const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
  el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  async function submit() {
    if (go.disabled) return;
    clearFieldErrors(el);
    const { error } = await attempt(go, () => api.post(`${BASE}/receipts`, { ...valuesOf(el, ['receivedOn']), loanId: which.value() ? which.value().id : '' }));
    if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
    dlg.close();
    toast('Repayment sent for approval. Nothing is posted yet.');
    onSaved();
  }
}
/** The boxes of the paper the money came with. */
const paper = (start) => [date('receivedOn', 'Date Received', start.today < start.last ? start.today : start.last), text('reference', 'Teller or Receipt No', '', { max: 50 }), text('note', 'Note', '', { optional: true }), bankAccountBox(start, 'Received Into')];

async function uploadRepayments(onSaved) {
  let start;
  try { start = (await api.get(`${BASE}/start`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
  openUpload({
    title: 'Loan Repayment Upload', url: `${BASE}/receipts/upload`, template: 'NAVY-LEDGER_loan-repayment-upload_template.xlsx', noun: ['member', 'members'],
    about: 'Money received outside payroll, as the old file has it: service number and amount. The file is one deposit into one bank account. A member with two loans repays the oldest first.',
    columns: [{ label: 'Full Name', render: (x) => two(x.name || 'N/A', x.serviceNumber || x.number) }, { label: 'Amount (₦)', num: true, render: (x) => amount(x.amount) }],
    extra: (r) => {
      const el = h('form', { className: 'space-y-3', novalidate: true, autocomplete: 'off', onSubmit: (e) => e.preventDefault() }, [h('h3', { className: 'text-sm font-semibold text-brand', text: `The Deposit, ${formatMoney(r.amount)}` }), h('div', { className: TWO }, paper(start))]);
      return { el, read: () => { clearFieldErrors(el); return valuesOf(el, ['receivedOn']); }, refused: (error) => { if (error.fields) setFieldErrors(el, error.fields); } };
    },
    save: () => 'Send for Approval', saved: (d) => `${plural(d.saved, 'repayment')} sent for approval.`,
  }, onSaved);
}
