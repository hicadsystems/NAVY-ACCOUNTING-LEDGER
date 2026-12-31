/*
 * Pay Per-Rank (#contributions/rates): what each rank gives the fund in view a month, or a year in a fund collected once a year, and from which month. New
 * amounts wait for a second person; approved ones are never changed, so a past month keeps its amount.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field, selectInput, setFieldErrors, textInput } from '../ui/field.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { getFund } from '../shell/fund.js';
import { monthLabel } from '../core/dates.js';
import { NO_CLEAR, askReason, attempt, confirmAnd, lineTable, mono, note, signed } from './accounts-common.js';
import { noContributions } from './contributions.js';
import { whoLine } from './contributions-common.js';

const SCREEN = 'contributions.rates';
const STATE = { waiting: ['Waiting for Approval', 'warning'], rejected: ['Rejected', 'error'], 'in-force': ['In Force', 'success'], 'to-come': ['To Come', 'info'], past: ['Past', 'neutral'] };
const AHEAD = 12; // months one can choose, from the open one
const plain = (v) => (v === undefined || v === null ? '-' : formatMoney(v, { symbol: false }));

/** The open month and those after it: [{ value: '202612', label }]. */
function monthsFrom(period) {
  let year = Number.parseInt(period.slice(0, 4), 10);
  let month = Number.parseInt(period.slice(4), 10);
  return Array.from({ length: AHEAD }, () => {
    const code = `${year}${String(month).padStart(2, '0')}`;
    if (month === 12) { month = 1; year += 1; } else month += 1;
    return { value: code, label: monthLabel(code) };
  });
}

export async function mountRates(outlet, { info, intent = null }) {
  const fund = getFund();
  let r;
  await load();
  // Search Screens: Create Pay Per-Rank opens the form
  if (r && intent && intent.open && can(SCREEN, 'add') && !r.waiting) form();

  async function load() {
    r = (await api.get('/api/contributions/rates')).data;
    if (!r) { noContributions(outlet, info.title); return; }
    const now = r.inForce;
    const each = r.how === 'year' ? 'Each Year' : 'Each Month';
    const paper = now || r.waiting || r.sets.find((s) => s.state === 'to-come') || null; // what the page's own Print gives
    const print = (s, variant = 'blue') => button({ label: 'Print', icon: 'printer', variant, disabled: !s, onClick: () => openPdfPreview({ url: `/api/contributions/rates/${s.id}/print`, title: `Pay Per-Rank from ${s.fromLabel}`, filename: `NAVY-LEDGER_${fund.code}_pay-per-rank_${s.from}.pdf` }) });
    outlet.replaceChildren(
      pageHeader({
        title: info.title, subtitle: `${fund.name}: the ${r.how === 'year' ? 'yearly' : 'monthly'} amount of each rank`,
        actions: [!r.waiting && can(SCREEN, 'add') ? button({ label: 'Create Pay Per-Rank', icon: 'plus', variant: 'primary', onClick: () => form() }) : null, print(paper)].filter(Boolean),
      }),
      whoLine(r.who, r.how),
      r.waiting ? waitingCard(r.waiting, print) : h('div'),
      h('div', { className: 'grid grid-cols-5 items-start gap-4 phone:grid-cols-1' }, [
        h('div', { className: 'col-span-3 min-w-0 phone:col-span-1', dataset: { inForce: '' } }, card({
          title: now ? `In Force from ${now.fromLabel}` : 'In Force',
          body: lineTable({
            columns: [{ label: 'Rank', render: (a) => a.rank }, { label: 'Code', render: (a) => mono(a.code) }, { label: `${each} (₦)`, num: true, render: (a) => (a.amount === null ? h('span', { className: 'text-muted-foreground', text: 'None due' }) : plain(a.amount)) }],
            rows: now ? now.amounts : [], none: `No amounts are in force in ${monthLabel(r.period)}.`, phone: (a) => ({ title: a.rank, amounts: [[each, a.amount === null ? 'None due' : formatMoney(a.amount)]] }),
          }),
        })),
        h('div', { className: 'col-span-2 min-w-0 phone:col-span-1' }, [
          card({ title: 'All Sets of Amounts', padded: false, body: r.sets.length ? r.sets.map(setRow) : emptyState({ icon: 'sliders-horizontal', title: 'No Amounts Yet', text: 'Nothing is expected of anyone until amounts are approved.' }) }),
        ]),
      ])
    );

    function setRow(s) {
      return h('button', { type: 'button', className: 'flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left first:border-t-0 hover:bg-subtle', onClick: () => open(s, print) }, [
        h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: `From ${s.fromLabel}` }), h('span', { className: 'block text-xs text-muted-foreground', text: `Entered by ${s.enteredBy ? s.enteredBy.name : 'someone'}` })]),
        pill(...STATE[s.state]),
      ]);
    }
  }

  function waitingCard(s, print) {
    const buttons = [];
    if (can(SCREEN, 'approve')) {
      buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
      if (!s.own) buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', onClick: approve }));
    }
    async function approve() {
      const ok = await confirmAnd({ reason: `Approve the new contribution amounts of ${fund.name} from ${s.fromLabel}. Approved amounts are never changed.`, confirmLabel: 'Approve', buttons, work: () => api.post(`/api/contributions/rates/${s.id}/approve`) });
      if (ok) toast('New amounts approved.');
      await load();
    }
    async function reject() {
      if (await askReason({ title: 'Reject Amounts', text: 'The amounts in force stay.', label: 'Reject', work: (reason) => api.post(`/api/contributions/rates/${s.id}/reject`, { reason }) })) toast('Amounts rejected.', 'info');
      await load();
    }
    return h('section', { className: 'mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4', dataset: { waiting: '' } }, [
      h('p', { className: 'text-sm font-semibold text-warning', text: `New amounts from ${s.fromLabel} are waiting for approval` }),
      h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm text-warning' }, ['Entered by ', signed(s.enteredBy, s.enteredAt), s.own ? h('span', { text: 'You entered these amounts, so another person must approve them.' }) : null]),
      h('div', { className: 'flex flex-wrap justify-end gap-2' }, [button({ label: 'See Them', icon: 'eye', onClick: () => open(s, print) }), ...buttons]),
    ]);
  }

  /** One set beside the approved one it follows. */
  function open(s, print = null) {
    const before = r.sets.find((x) => ['in-force', 'past', 'to-come'].includes(x.state) && x.from < s.from);
    const was = (a) => { const b = before && before.amounts.find((x) => x.rankId === a.rankId); return plain(b && b.amount); };
    const approved = ['in-force', 'past', 'to-come'].includes(s.state);
    const dlg = openDialog({ title: `Amounts from ${s.fromLabel}`, size: 'lg', body: h('div', { className: 'space-y-4' }, [
      s.state === 'rejected' ? note(`Rejected by ${s.decidedBy ? s.decidedBy.name : 'someone'}: ${s.reason}`, 'error') : null,
      facts([['Fund', fund.name], ['Entered By', signed(s.enteredBy, s.enteredAt)], ['Approved By', approved ? signed(s.decidedBy, s.decidedAt) : '']]),
      lineTable({
        columns: [{ label: 'Rank', render: (a) => a.rank }, { label: 'Before (₦)', num: true, render: was }, { label: 'From Then (₦)', num: true, render: (a) => plain(a.amount) }],
        rows: s.amounts, phone: (a) => ({ title: a.rank, amounts: [['Before', was(a)], ['From Then', plain(a.amount)]] }),
      }),
    ]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), s.state !== 'rejected' && print ? print(s) : null].filter(Boolean));
  }

  function form() {
    const now = r.inForce;
    const was = (id) => { const a = now && now.amounts.find((x) => x.rankId === id); return a && a.amount !== null ? a.amount : ''; };
    if (!r.ranks.length) { toast('The Rank table is empty. Fill it on Static Table first.', 'info'); return; }
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: `The amounts take effect from the month chosen, once a second person approves them.${r.how === 'year' ? ` ${fund.name} is collected once a year: each amount is for the whole year, and those in force in the month it is collected in apply.` : ''} An optional one left blank means none is due.` }),
      h('div', { className: 'grid grid-cols-2 gap-3 phone:grid-cols-1' }, [
        field({ label: 'Fund Type', control: textInput({ name: 'fund', value: fund.name, disabled: true }) }),
        field({ label: 'Takes Effect From *', className: NO_CLEAR, control: selectInput({ name: 'from', options: monthsFrom(r.period), value: r.period, placeholder: null }) }),
      ]),
      h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-2' }, r.ranks.map((k) => field({ label: k.optional ? `${k.name} (Optional)` : k.name, control: textInput({ name: `amounts.${k.id}`, value: was(k.id), inputmode: 'decimal', maxlength: 18 }) }))),
    ]);
    const dlg = openDialog({ title: 'Create Pay Per-Rank', size: 'lg', body: el, initialFocus: `[name="amounts.${r.ranks[0].id}"]` });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(el);
      const value = (name) => el.querySelector(`[name="${name}"]`).value;
      const { error } = await attempt(go, () => api.post('/api/contributions/rates', { from: value('from'), amounts: r.ranks.map((k) => ({ rankId: k.id, amount: value(`amounts.${k.id}`).replace(/,/g, '').trim() })) }));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('New amounts sent for approval.');
      await load();
    }
  }
}
