/*
 * Loan Refund (#loans/refunds): the members deducted more than their loans came to, and what is given back to them by cheque.
 * A refund starts from the member's row, is entered by one person, and is approved and posted by another.
 *   ?tab=&q=&funds=all     (all optional) keeps what is shown. The first tab is who has money in credit, the others the refunds
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { changeFund, getFund } from '../shell/fund.js';
import { amount, attempt, encode, filterRow, mono, note, num } from './accounts-common.js';
import { bankAccountBox, date, money, text, valuesOf } from './investments-common.js';
import { ALL, BASE, TWO, excelButton, fundFilter, keepAddress, printButton, standingPill, two, wrap } from './loans-common.js';
import { openPosted } from './loans-posted.js';

const SCREEN = 'loans.payments';
const TABS = [['credit', 'In Credit'], ['waiting', 'Waiting for Approval'], ['posted', 'Posted'], ['rejected', 'Rejected'], ['reversed', 'Reversed']];
const NAME = 'NAVY-LEDGER_loan-money-in-credit';
/** Why no refund starts from this row, or ''. */
const stopped = (r) => (r.loan ? r.loan.says : r.free === '0.00' ? 'All of it waits to be refunded already.' : '');

export async function mountRefunds(outlet, { info, query = {} }) {
  const now = { tab: TABS.some(([k]) => k === query.tab) ? query.tab : 'credit', q: query.q || '', funds: query.funds === ALL ? ALL : '' };
  const may = can(SCREEN, 'add');
  let mayAll = null;
  let left = false;
  const header = h('div');
  const filters = h('div');
  const lists = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.tab, onChange: (key) => { now.tab = key; pickList(); again(); } });
  const tb = toolbar({ search: { placeholder: 'Search name, number or cheque', name: 'q', value: now.q }, noun: ['row', 'rows'], onChange: (v) => { now.q = v.q; again(); } });
  const credit = listView({
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Full Name', render: (r) => two(r.name, now.funds ? r.fund : r.rank) }, { key: 'since', label: 'In Credit Since', render: (r) => formatDisplayDate(r.since) },
      num('credit', 'In Credit (₦)', (r) => amount(r.credit)), num('waiting', 'Waiting to Be Refunded (₦)', (r) => amount(r.waiting) || '0.00'),
      { key: 'refund', label: 'Refund', render: (r) => (stopped(r) ? wrap(stopped(r), 'min-w-[12rem]') : may ? button({ label: 'Refund', icon: 'hand-coins', variant: 'ghost', onClick: (e) => { e.stopPropagation(); form(r); } }) : 'Can Be Refunded') },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/refunds/credit?${encode({ q: now.q, funds: now.funds, page })}`), rowKey: (r) => `${r.fundId}-${r.memberId}`, onPick: may ? (r) => form(r) : null,
    card: { title: (r) => r.name, subtitle: (r) => `${r.serviceNumber} · since ${formatDisplayDate(r.since)}`, body: (r) => stopped(r) || [now.funds ? r.fund : '', r.waiting === '0.00' ? '' : `${formatMoney(r.waiting)} waits`].filter(Boolean).join(' · '), aside: (r) => h('span', { className: 'whitespace-nowrap text-sm font-semibold tabular-nums', text: amount(r.credit) }) },
    empty: { icon: 'circle-check', title: 'No Money in Credit', text: 'A member deducted more than their loans came to is listed here.' },
    onLoaded: ({ meta, error }) => { if (!error && !left) { tabs.setCount('credit', meta.total); if (now.tab === 'credit') tb.setCount(meta.total); drawFilters(meta.mayAll); } },
  });
  const refunds = listView({
    columns: [
      { key: 'date', label: 'Cheque Date', render: (p) => formatDisplayDate(p.date) }, { key: 'name', label: 'Full Name', render: (p) => two(p.name, p.serviceNumber) }, { key: 'cheque', label: 'Cheque No', render: (p) => mono(p.cheque) },
      { key: 'by', label: 'Entered By', render: (p) => (p.by ? p.by.name : 'N/A') }, num('amount', 'Amount (₦)', (p) => amount(p.amount)), { key: 'status', label: 'Status', render: (p) => standingPill(p.standing) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/refunds?${encode({ status: now.tab === 'credit' ? 'waiting' : now.tab, q: now.q, funds: now.funds, page })}`), onPick: (p) => openPosted('refunds', p, load),
    card: { title: (p) => p.name, subtitle: (p) => `${formatDisplayDate(p.date)} · ${formatMoney(p.amount)}`, body: (p) => [`Cheque ${p.cheque}`, now.funds ? p.fund : ''].filter(Boolean).join(' · '), aside: (p) => standingPill(p.standing) },
    empty: { icon: 'hand-coins', title: 'No Refunds', text: 'Nothing is here with this status.' },
    onLoaded: ({ meta, error }) => { if (!error && !left) { tabs.setCount('waiting', meta.counts.waiting); if (now.tab !== 'credit') tb.setCount(meta.total); } },
  });
  outlet.replaceChildren(header, filters, tabs.el, tb.el, lists);
  pickList();
  const shown = () => encode({ q: now.q, funds: now.funds });
  header.replaceChildren(pageHeader({
    title: info.title, subtitle: 'Money deducted above what a member owed, given back by cheque: one person enters, another approves and posts',
    actions: [excelButton(() => `${BASE}/refunds/credit/excel?${shown()}`, NAME), printButton('Print List', 'Loan Money in Credit', () => `${BASE}/refunds/credit/print?${shown()}`, NAME)],
  }));
  await load();
  if (query.open) openPosted('refunds', { id: query.open }, load);
  return () => { left = true; };

  function pickList() { lists.replaceChildren(now.tab === 'credit' ? credit.el : refunds.el); }
  function keep() { keepAddress(outlet, 'loans/refunds', { ...now, tab: now.tab === 'credit' ? '' : now.tab }); }
  function again() { keep(); (now.tab === 'credit' ? credit : refunds).reload({ resetPage: true }); }
  async function load() { await Promise.all([credit.reload(), refunds.reload()]); }
  function drawFilters(all) {
    if (mayAll === all) return;
    mayAll = all;
    const fund = fundFilter({ mayAll, now, keep, load });
    filters.replaceChildren(filterRow([fund.control], (_, value) => fund.change(value)));
  }

  async function form(row) {
    if (stopped(row)) { toast(stopped(row), 'info'); return; }
    if (row.fundId !== getFund().id) { await changeFund(row.fundId, { stay: true }); if (row.fundId !== getFund().id) return; }
    let start;
    try { start = (await api.get(`${BASE}/refunds/credit/${row.memberId}`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); await load(); return; }
    if (stopped(start)) { toast(stopped(start), 'info'); await load(); return; }
    if (!start.bankAccounts.length) { toast('This fund has no bank account set.', 'error'); return; }
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      facts([['Full Name', start.name], ['Service Number', start.serviceNumber], ['In Credit', `${formatMoney(start.credit)}, since ${formatDisplayDate(start.since)}`], ...(start.waiting === '0.00' ? [] : [['Waiting to Be Refunded', formatMoney(start.waiting)]])]),
      h('div', { className: TWO }, [money('amount', 'Amount', start.free, { hint: `All of it, or a part. Not more than ${formatMoney(start.free)}.` }), text('chequeNumber', 'Cheque No', '', { max: 6, inputmode: 'numeric', hint: '6 digits' }), date('chequeDate', 'Cheque Date', start.today < start.last ? start.today : start.last), bankAccountBox(start, 'Bank')]),
      note('The member’s loan account is debited and the bank credited when a second person approves. Until then nothing is posted.', 'quiet'),
    ]);
    const dlg = openDialog({ title: `Loan Refund · ${start.fund}`, size: 'lg', body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      if (go.disabled) return;
      clearFieldErrors(el);
      const { done, error } = await attempt(go, () => api.post(`${BASE}/refunds`, { ...valuesOf(el, ['chequeDate']), memberId: start.memberId }));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Refund sent for approval. Nothing is posted yet.');
      await load();
      openPosted('refunds', { id: done.data.id }, load);
    }
  }
}
