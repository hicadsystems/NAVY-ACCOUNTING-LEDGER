/*
 * Claim Application Approval (#claims/payments): the approved claims not paid yet, made into one payment with its cheque, and every
 * payment with who entered and who decided it. A second person's approval posts it at once, each claim in each fund it is paid from.
 *   ?status=&q=&open=<payment>     (all optional) keeps what is shown; open shows one payment
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney, fromKobo, koboOf } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { closeAllDialogs, openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { getFund } from '../shell/fund.js';
import { askReason, attempt, confirmAnd, encode, lineTable, mono, note, num, ownNote, plural, signed, today } from './accounts-common.js';
import { date, text, valuesOf } from './investments-common.js';
import { LINK, RED, TWO, keepAddress, printButton } from './loans-common.js';
import { BASE, claimLine, counted, documentsView, figure, openClaim, paymentPill, postingsView, two } from './claims-common.js';

const SCREEN = 'claims.payments';
const TABS = [['', 'All'], ['waiting', 'Waiting for Approval'], ['posted', 'Posted'], ['rejected', 'Rejected']];
const SHOWN = 8;
/** Today, or the last day of the open month of the fund in view when today is after it. */
function chequeDay() {
  const t = today();
  const p = getFund() && getFund().period;
  if (!p || t.slice(0, 7).replace('-', '') <= p) return t;
  const y = Number.parseInt(p.slice(0, 4), 10);
  const m = Number.parseInt(p.slice(4), 10);
  return `${p.slice(0, 4)}-${p.slice(4)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

export async function mountClaimPayments(outlet, { info, query = {}, intent = null }) {
  const now = { status: TABS.some(([k]) => k === query.status) ? query.status : '', q: query.q || '' };
  let left = false;
  const header = h('div');
  const ready = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.status, onChange: (key) => { now.status = key; again(); } });
  const tb = toolbar({ search: { placeholder: 'Search payment, batch or cheque', name: 'q', value: now.q }, noun: ['payment', 'payments'], onChange: (v) => { now.q = v.q; again(); } });
  const lv = listView({
    columns: [
      { key: 'label', label: 'Payment', render: (p) => p.label }, { key: 'batch', label: 'Batch No', render: (p) => p.batch || 'N/A' }, { key: 'cheque', label: 'Cheque No', render: (p) => mono(p.cheque) },
      { key: 'chequeDate', label: 'Cheque Date', render: (p) => formatDisplayDate(p.chequeDate) }, num('claims', 'Claims', (p) => String(p.claims)), { key: 'by', label: 'Entered By', render: (p) => (p.enteredBy ? p.enteredBy.name : 'N/A') },
      num('amount', 'Amount (₦)', (p) => figure(p.amount)), { key: 'status', label: 'Status', render: (p) => paymentPill(p.status) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}/payments?${encode({ ...now, page })}`), onPick: (p) => openClaimPayment(p.id, load),
    card: { title: (p) => p.label, subtitle: (p) => `${formatDisplayDate(p.chequeDate)} · ${formatMoney(p.amount)}`, body: (p) => `Cheque ${p.cheque} · ${plural(p.claims, 'claim')}`, aside: (p) => paymentPill(p.status) },
    empty: { icon: 'hand-coins', title: 'No Payments', text: 'Nothing is here with this status.' },
    onLoaded: ({ meta, error }) => { if (error) return; tb.setCount(meta.total); tabs.setCount('waiting', counted(meta.counts && meta.counts.waiting)); },
  });
  outlet.replaceChildren(header, ready, tabs.el, tb.el, lv.el);
  await load();
  if (intent && intent.pay && can(SCREEN, 'add')) form([intent.pay]);
  if (intent && intent.open === 'new' && can(SCREEN, 'add')) form();
  if (query.open) openClaimPayment(query.open, load);
  return () => { left = true; };

  function keep() { keepAddress(outlet, 'claims/payments', now); }
  function again() { keep(); lv.reload({ resetPage: true }); }

  async function load() {
    const { data } = await api.get(`${BASE}/payments/to-pay`);
    if (left) return;
    const may = can(SCREEN, 'add');
    const payable = data.filter((c) => c.ready);
    header.replaceChildren(pageHeader({ title: info.title, subtitle: 'Cheques and batches paying approved claims: approving one posts it at once', actions: may && payable.length ? [button({ label: 'Claim Application Approval', icon: 'hand-coins', variant: 'primary', onClick: () => form() })] : [] }));
    ready.replaceChildren(h('div', { className: 'mb-4', dataset: { ready: String(data.length) } }, card({
      title: 'Approved and Not Yet Paid', padded: false,
      body: data.length ? h('div', {}, [
        ...data.slice(0, SHOWN).map((c) => h('div', { className: 'border-t border-border first:border-t-0' }, [
          claimLine({ ...c, due: c.nowDue }, () => (can('claims.register') ? openClaim(c.id) : may && c.ready && form([c.id]))),
          c.ready ? null : h('p', { className: 'px-4 pb-2 text-xs text-error', text: c.why }),
        ])),
        data.length > SHOWN ? h('p', { className: 'border-t border-border px-4 py-2.5 text-xs text-muted-foreground', text: `And ${data.length - SHOWN} more. The form lists them all.` }) : null,
      ]) : emptyState({ icon: 'circle-check', title: 'Nothing to Pay', text: 'A claim appears here once a second person approves it.' }),
    })));
    await lv.reload();
  }

  async function form(ticked = []) {
    let claims;
    try { claims = (await api.get(`${BASE}/payments/to-pay`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
    if (!claims.some((c) => c.ready)) { toast('No approved claim is ready to be paid.', 'error'); return; }
    const wanted = ticked.map(String);
    const total = h('p', { className: 'text-sm font-semibold', 'aria-live': 'polite' });
    const rows = claims.map((c) => {
      const box = h('input', { type: 'checkbox', className: 'h-4 w-4 flex-none', value: String(c.id), checked: c.ready && (!wanted.length || wanted.includes(String(c.id))), disabled: !c.ready, dataset: { payItem: '' }, 'aria-label': `Pay ${c.name}` });
      return {
        c, box,
        el: h('label', { className: `flex items-center gap-3 border-t border-border px-3 py-2.5 first:border-t-0 phone:min-h-12 ${c.ready ? 'cursor-pointer hover:bg-subtle' : 'opacity-70'}` }, [box, h('span', { className: 'min-w-0 flex-1' }, [
          h('b', { className: 'block break-words text-sm font-semibold', text: `${c.name} · ${c.type}` }),
          h('span', { className: 'block break-words text-xs text-muted-foreground', text: [c.number, c.serviceNumber, c.batch && `batch ${c.batch}`].filter(Boolean).join(' · ') }),
          c.ready ? null : h('span', { className: 'block break-words text-xs text-error', text: c.why }),
        ]), h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(c.nowDue) })]),
      };
    });
    const chosen = () => rows.filter((r) => r.box.checked);
    const says = () => { const list = chosen(); total.textContent = `${plural(list.length, 'claim')} ticked, ${formatMoney(fromKobo(list.reduce((t, r) => t + (koboOf(r.c.nowDue) || 0n), 0n)))}`; };
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: 'One cheque or bank schedule pays the claims ticked, each from its own fund. A second person approves it, and it is posted then.' }),
      h('div', { className: 'flex flex-wrap gap-2' }, [button({ label: 'Tick All', variant: 'ghost', onClick: () => tick(true) }), button({ label: 'Tick None', variant: 'ghost', onClick: () => tick(false) })]),
      h('div', { dataset: { field: '' } }, [h('div', { className: 'max-h-64 overflow-y-auto rounded-card border border-border/70' }, rows.map((r) => r.el)), h('input', { type: 'hidden', name: 'claimIds' }), h('p', { className: 'mt-1 hidden text-xs font-medium text-error', role: 'alert', dataset: { fieldError: '' } })]), total,
      h('div', { className: TWO }, [
        text('batch', 'Batch No', '', { optional: true, max: 30, hint: 'Needed when more than one claim is ticked.' }), text('chequeNumber', 'Cheque No', '', { max: 20 }),
        date('chequeDate', 'Cheque Date', chequeDay(), { hint: 'Each fund posts on this date in its open month; an earlier month posts on the first day of the open one.' }),
      ]),
      note('Each claim is charged and paid as its working says, from its own fund, when a second person approves. Until then nothing is posted.', 'quiet'),
    ]);
    function tick(on) { rows.forEach((r) => { if (r.c.ready) r.box.checked = on; }); says(); }
    el.addEventListener('change', says);
    says();
    const dlg = openDialog({ title: 'Claim Application Approval', size: 'xl', body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      if (go.disabled) return;
      clearFieldErrors(el);
      const v = valuesOf(el, ['chequeDate']);
      const { done, error } = await attempt(go, () => api.post(`${BASE}/payments`, { batch: v.batch, chequeNumber: v.chequeNumber, chequeDate: v.chequeDate, claimIds: chosen().map((r) => r.c.id) }));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Payment sent for approval. Nothing is posted yet.');
      await load();
      openClaimPayment(done.data.id, load);
    }
  }
}

/** One payment of claims in a dialog: its claims, what approving posts, what it posted, and the steps the person may take. */
export async function openClaimPayment(id, onChange = () => {}) {
  const url = `${BASE}/payments/${encodeURIComponent(id)}`;
  let p;
  try { p = (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); return; }
  const dlg = openDialog({ title: `Claim Application Approval · ${p.label}`, size: '2xl' });
  draw();

  async function load() {
    onChange();
    try { p = (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); dlg.close(); return; }
    draw();
  }

  function draw() {
    const w = p.willPost;
    const open = can('claims.register') ? (c) => h('button', { type: 'button', className: `${LINK} text-left`, text: c.name, onClick: () => { closeAllDialogs(); openClaim(c.id); } }) : (c) => c.name;
    dlg.setBody(h('div', { className: 'space-y-4', dataset: { payment: p.status } }, [
      h('div', { className: 'flex flex-wrap items-center gap-2' }, [paymentPill(p.status), h('span', { className: 'text-sm text-muted-foreground', text: `${plural(p.claims, 'claim')} · ${formatMoney(p.amount)}` })]),
      p.status === 'waiting' && p.own ? ownNote('this payment') : null,
      p.status === 'waiting' && p.aboutMe ? note('A claim of your own is in this payment, so another person must approve it.', 'person') : null,
      p.status === 'waiting' && !p.own && !p.aboutMe && !can(SCREEN, 'approve') ? note('Waiting for someone who may approve.', 'quiet') : null,
      p.rejectReason ? note(`Rejected by ${p.decidedBy ? p.decidedBy.name : 'someone'}: ${p.rejectReason}. The claims are approved and not paid again.`, 'error') : null,
      facts([['Payment', p.label], ['Batch No', p.batch], ['Cheque No', p.cheque], ['Cheque Date', formatDisplayDate(p.chequeDate)], ['Claims', String(p.claims)], ['Amount', formatMoney(p.amount)], ['Entered By', signed(p.enteredBy, p.enteredAt)],
        ...(p.decidedBy ? [[p.status === 'rejected' ? 'Rejected By' : 'Approved By', signed(p.decidedBy, p.decidedAt)]] : [])]),
      lineTable({
        columns: [{ label: 'Full Name', render: (c) => h('span', { className: 'block' }, [open(c), h('span', { className: 'block text-xs text-muted-foreground', text: `${c.serviceNumber} · ${c.rank || ''}` })]) }, { label: 'Claim Type', render: (c) => two(c.type, c.number) }, { label: 'Amount Due (₦)', num: true, render: (c) => figure(c.due) }],
        rows: p.claimList, foot: ['Total', '', figure(p.amount)], phone: (c) => ({ title: open(c), subtitle: `${c.serviceNumber} · ${c.type} · ${c.number}`, amounts: [['Amount Due', figure(c.due)]] }),
      }),
      w ? willPost(w) : null,
      p.documents ? card({ title: 'Postings', padded: false, body: documentsView(p.documents.map((d) => ({ ...d, about: (p.claimList.find((c) => c.id === d.claimId) || {}).number })), load) }) : null,
    ]));
    footer();
  }

  function willPost(w) {
    return h('div', { className: 'space-y-3', dataset: { posts: '' } }, [
      h('h3', { className: 'text-sm font-semibold text-brand', text: 'What Approval Posts' }),
      w.problem ? note(w.problem, 'error') : null,
      ...w.claims.map((x) => h('div', { className: 'space-y-2 rounded-card border border-border/70 p-3' }, [
        h('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [h('b', { className: 'text-sm font-semibold', text: `${x.number} · ${x.name}` }), h('span', { className: 'text-sm font-medium tabular-nums', text: formatMoney(x.due) })]),
        x.changed ? note('Its figures changed since it was approved. What is shown is worked out again just now.') : null,
        postingsView(x.postings, x.dates),
      ])),
      h('div', { className: 'flex justify-between gap-3 rounded-card bg-subtle/70 px-4 py-3 text-sm font-semibold' }, [h('span', { text: 'Paid in All' }), h('span', { className: 'tabular-nums', text: formatMoney(w.total) })]),
    ]);
  }

  function footer() {
    const list = [button({ label: 'Close', onClick: () => dlg.close() }), printButton('Print', 'Claim Payment Schedule', () => `${url}/print`, `NAVY-LEDGER_claim-payment_${p.label}`.replace(/[^A-Za-z0-9_-]+/g, '-'))];
    if (p.status === 'waiting' && can(SCREEN, 'approve')) {
      const own = p.own || p.aboutMe;
      const stopped = !p.willPost || !!p.willPost.problem;
      if (!own) list.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }));
      list.push(button({ label: 'Approve and Post', icon: 'shield-check', variant: 'primary', disabled: own || stopped, onClick: () => approve(list) }));
    }
    dlg.setFooter(list);
  }

  async function approve(buttons) {
    const about = `payment ${p.label}, ${formatMoney(p.willPost.total)}, ${plural(p.claims, 'claim')}`;
    let answer = null;
    if (await confirmAnd({ reason: `Approve and post: ${about}. What is posted cannot be edited.`, confirmLabel: 'Approve and Post', buttons, work: async () => { answer = (await api.post(`${url}/approve`, { version: p.version, seen: p.willPost.seen })).data; } })) toast(answer.documents && answer.documents.length ? `Approved and posted as ${answer.documents.join(', ')}.` : 'Approved and posted.');
    await load();
  }
  async function reject() {
    if (await askReason({ title: 'Reject', text: 'Nothing is posted. The claims stay approved and can be paid again.', label: 'Reject', work: (reason) => api.post(`${url}/reject`, { version: p.version, reason }) })) toast('Rejected.', 'info');
    await load();
  }
}
