/*
 * Batch Approval (#loans/payments): the approved loans not paid yet, made into one payment with its cheque, and every payment
 * with who entered and who approved it.
 *   ?status=&q=&funds=all     (all optional) keeps what is shown
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { amount, attempt, encode, filterRow, mono, note, num, plural } from './accounts-common.js';
import { bankAccountBox, date, text, valuesOf } from './investments-common.js';
import { ALL, BASE, TWO, fundFilter, openLoan, standingPill } from './loans-common.js';
import { openPosted } from './loans-posted.js';

const SCREEN = 'loans.payments';
const TABS = [['', 'All'], ['waiting', 'Waiting for Approval'], ['posted', 'Posted'], ['rejected', 'Rejected'], ['reversed', 'Reversed']];
const SHOWN = 8;

export async function mountLoanPayments(outlet, { info, query = {}, intent = null }) {
  const now = { status: TABS.some(([k]) => k === query.status) ? query.status : '', q: query.q || '', funds: query.funds === ALL ? ALL : '' };
  let mayAll = false;
  const header = h('div');
  const filters = h('div');
  const ready = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.status, onChange: (key) => { now.status = key; again(); } });
  const tb = toolbar({ search: { placeholder: 'Search batch or cheque', name: 'q', value: now.q }, noun: ['payment', 'payments'], onChange: (v) => { now.q = v.q; again(); } });
  const lv = listView({
    columns: [
      { key: 'date', label: 'Date', render: (p) => formatDisplayDate(p.date) }, { key: 'label', label: 'Payment', render: (p) => p.label }, { key: 'cheque', label: 'Cheque No', render: (p) => mono(p.cheque) }, num('loans', 'Loans', (p) => String(p.loans)),
      { key: 'by', label: 'Entered By', render: (p) => (p.by ? p.by.name : 'N/A') }, num('amount', 'Amount (₦)', (p) => amount(p.amount)), { key: 'status', label: 'Status', render: (p) => standingPill(p.standing) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/payments?${encode({ ...now, page })}`), onPick: (p) => openPosted('payments', p, load),
    card: { title: (p) => p.label, subtitle: (p) => `${formatDisplayDate(p.date)} · ${formatMoney(p.amount)}`, body: (p) => [`Cheque ${p.cheque}`, now.funds ? p.fund : ''].filter(Boolean).join(' · '), aside: (p) => standingPill(p.standing) },
    empty: { icon: 'hand-coins', title: 'No Payments', text: 'Nothing is here with this status.' },
    onLoaded: ({ meta, error }) => {
      if (error) return;
      tb.setCount(meta.total);
      tabs.setCount('waiting', meta.counts.waiting);
      mayAll = meta.mayAll;
      drawFilters();
    },
  });
  outlet.replaceChildren(header, filters, ready, tabs.el, tb.el, lv.el);
  await load();
  if (intent && intent.pay) form([intent.pay]);
  if (intent && intent.open === 'new' && can(SCREEN, 'add')) form();
  if (query.open) openPosted('payments', { id: query.open }, load);

  function drawFilters() {
    if (filters.dataset.mayAll === String(mayAll)) return;
    filters.dataset.mayAll = String(mayAll);
    const fund = fundFilter({ mayAll, now, keep, load });
    filters.replaceChildren(filterRow([fund.control], (_, value) => fund.change(value)));
  }
  function keep() { window.history.replaceState(window.history.state, '', `#loans/payments?${encode(now)}`.replace(/\?$/, '')); }
  function again() { keep(); lv.reload({ resetPage: true }); }

  async function load() {
    const { data } = await api.get(`${BASE}/payments/to-pay`);
    const may = can(SCREEN, 'add');
    header.replaceChildren(pageHeader({ title: info.title, subtitle: 'Approved loans paid by cheque: one person prepares, another approves and posts', actions: may && data.length ? [button({ label: 'Batch Approval', icon: 'plus', variant: 'primary', onClick: () => form() })] : [] }));
    ready.replaceChildren(h('div', { className: 'mb-4', dataset: { ready: String(data.length) } }, card({
      title: 'Approved and Not Yet Paid', padded: false,
      body: data.length ? h('div', {}, [
        ...data.slice(0, SHOWN).map((l) => h('button', { type: 'button', className: 'flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0 hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/15', onClick: () => (can('loans.register') ? openLoan(l) : may && form([l.id])) }, [
          h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block break-words text-sm font-semibold', text: l.name }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: [l.serviceNumber, l.type, l.batch && `batch ${l.batch}`].filter(Boolean).join(' · ') })]),
          h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(l.amount) }),
        ])),
        data.length > SHOWN ? h('p', { className: 'border-t border-border px-4 py-2.5 text-xs text-muted-foreground', text: `And ${data.length - SHOWN} more. The form lists them all.` }) : null,
      ]) : emptyState({ icon: 'circle-check', title: 'Nothing to Pay', text: 'A loan appears here once its application is approved.' }),
    })));
    await lv.reload();
  }

  async function form(ticked = []) {
    let start;
    let loans;
    try { [start, loans] = (await Promise.all([api.get(`${BASE}/start`), api.get(`${BASE}/payments/to-pay`)])).map((r) => r.data); } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
    if (!loans.length) { toast('No approved loan waits to be paid.', 'error'); return; }
    const batches = [...new Set(loans.map((l) => l.batch).filter(Boolean))];
    const total = h('p', { className: 'text-sm font-semibold', 'aria-live': 'polite' });
    const rows = loans.map((l) => {
      const box = h('input', { type: 'checkbox', className: 'h-4 w-4 flex-none', value: String(l.id), checked: ticked.includes(l.id), dataset: { payItem: '' }, 'aria-label': `Pay ${l.name}` });
      return { l, box, el: h('label', { className: 'flex cursor-pointer items-center gap-3 border-t border-border px-3 py-2 first:border-t-0 hover:bg-subtle' }, [box, h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block break-words text-sm font-semibold', text: l.name }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: [l.serviceNumber, l.type, l.batch && `batch ${l.batch}`].filter(Boolean).join(' · ') })]), h('span', { className: 'whitespace-nowrap text-sm tabular-nums', text: formatMoney(l.amount) })]) };
    });
    const chosen = () => rows.filter((r) => r.box.checked);
    const whole = (list) => list.reduce((t, r) => t + BigInt(r.l.amount.replace('.', '')), 0n);
    const says = () => { const list = chosen(); const t = String(whole(list)).padStart(3, '0'); total.textContent = `${plural(list.length, 'loan')} ticked, ${formatMoney(`${t.slice(0, -2)}.${t.slice(-2)}`)}`; };
    const all = h('div', { className: 'flex flex-wrap gap-2' }, [button({ label: 'Tick All', variant: 'ghost', onClick: () => tick(() => true) }), ...batches.map((b) => button({ label: `Batch ${b}`, variant: 'ghost', onClick: () => tick((l) => l.batch === b, b) }))]);
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      all, h('div', { dataset: { field: '' } }, [h('div', { className: 'max-h-64 overflow-y-auto rounded-card border border-border/70' }, rows.map((r) => r.el)), h('input', { type: 'hidden', name: 'loanIds' }), h('p', { className: 'mt-1 hidden text-xs font-medium text-error', role: 'alert', dataset: { fieldError: '' } })]), total,
      h('div', { className: TWO }, [text('batch', 'Batch No', '', { optional: true, max: 20, hint: 'Needed when more than one loan is paid.' }), text('chequeNumber', 'Cheque No', '', { max: 6, inputmode: 'numeric', hint: '6 digits' }), date('chequeDate', 'Cheque Date', start.today < start.last ? start.today : start.last, { hint: 'Deductions begin the month after.' }), bankAccountBox(start, 'Bank')]),
      note('Each member is charged the amount and its interest, the bank pays the amount, and the interest is income, when a second person approves. Until then nothing is posted.', 'quiet'),
    ]);
    function tick(which, batch = '') { rows.forEach((r) => { r.box.checked = which(r.l); }); if (batch) el.querySelector('[name="batch"]').value = batch; says(); }
    el.addEventListener('change', says);
    says();
    const dlg = openDialog({ title: `Batch Approval · ${start.fund}`, size: 'xl', body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      if (go.disabled) return;
      clearFieldErrors(el);
      const { done, error } = await attempt(go, () => api.post(`${BASE}/payments`, { ...valuesOf(el, ['chequeDate']), loanIds: chosen().map((r) => r.l.id) }));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Payment sent for approval. Nothing is posted yet.');
      await load();
      openPosted('payments', { id: done.data.id }, load);
    }
  }
}
