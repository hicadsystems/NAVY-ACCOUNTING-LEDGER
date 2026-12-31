/*
 * Pay Codes (#payroll/codes): what each of payroll's codes is to the ledger, from a month on, whichever way its amounts come. Whether they
 * come from IPPIS or from the Navy is payroll's own word, class by class: it is shown here and nobody edits it. Codes that are not in use in payroll are
 * shown when they are asked for, and any of them can be matched. What a code nobody has matched may be is proposed from its first two
 * letters, and people decide. One person enters it and another approves; what was approved is never changed, another takes its place.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, field, selectInput, setFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { NO_CLEAR, askReason, attempt, confirmAnd, encode, mono, note, num, ownNote, plural, signed, today } from './accounts-common.js';
import { CODES, bare, sum } from './payroll-common.js';

const TABS = [['all', 'All'], ['unmatched', 'Not Matched'], ['waiting', 'Waiting for Approval'], ['contribution', 'Contributions'], ['loan', 'Loan Repayments'], ['none', 'Not for the Ledger']];
const STATUS = { waiting: ['Waiting for Approval', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'error'], replaced: ['Replaced', 'neutral'] };
const BACK = 24; // months one can choose, before and after this one
const AHEAD = 12;

/** '202612' moved by n months. */
function move(period, n) {
  const at = Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1 + n;
  return `${Math.floor(at / 12)}${String((at % 12) + 1).padStart(2, '0')}`;
}

export async function mountPayrollCodes(outlet, { info }) {
  let state = '';
  let inactive = false;
  let meta = null;
  const said = h('div');
  const says = (m) => (m ? `${meta.goes[m.goesTo]}${m.arrears ? ' (arrears)' : ''}${m.fund ? `, ${m.fund}` : ''}` : 'Not Matched');
  const word = (says) => (says ? 'Yes' : 'No');
  // the classes do not all say the same of some codes: then each class is named in the box
  const throughIppis = (c) => (c.byClass ? 'By Class' : word(c.byIppis));
  const everyClass = (c) => (c.byClass ? h('span', { className: 'block space-y-0.5' }, c.byClass.map((x) => h('span', { className: 'block', text: `${x.className}: ${word(x.says)}` }))) : word(c.byIppis));
  const goes = ({ now, waiting, proposed, proposedArrears }) => h('span', { className: 'block min-w-0' }, [now ? h('span', { text: says(now) }) : h('span', { className: 'font-semibold text-error', text: 'Not Matched' }), !now && !waiting && proposed ? h('span', { className: 'block text-xs text-muted-foreground', text: `Proposed: ${meta.goes[proposed]}${proposedArrears ? ' (arrears)' : ''}` }) : null, waiting ? h('span', { className: 'mt-1 block' }, pill('Waiting for Approval', 'warning')) : null]);
  const unused = (c) => (c.active === false ? 'Inactive in payroll now' : null);
  const others = button({ label: 'Show Inactive Codes', icon: 'eye', variant: 'outline', onClick: () => { inactive = !inactive; showOthers(); lv.reload({ resetPage: true }); } });
  function showOthers() { others.lastChild.textContent = inactive ? 'Hide Inactive Codes' : 'Show Inactive Codes'; }
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: 'all', onChange: (key) => { state = key === 'all' ? '' : key; lv.reload({ resetPage: true }); } });
  const tb = toolbar({ search: { placeholder: 'Search code or description', name: 'q' }, noun: ['pay code', 'pay codes'], actions: [others], onChange: () => lv.reload({ resetPage: true }) });
  const lv = listView({
    columns: [
      { key: 'code', label: 'Code', render: (c) => mono(c.code) }, { key: 'description', label: 'Description in Payroll', render: (c) => [c.description || 'N/A', unused(c) ? h('span', { className: 'block text-xs text-muted-foreground', text: unused(c) }) : null] },
      { key: 'goes', label: 'Belongs To', render: goes }, { key: 'byIppis', label: 'From IPPIS', render: throughIppis },
      num('lines', 'Lines Not Matched', (c) => (c.unmatched.lines ? String(c.unmatched.lines) : '-')), num('amount', 'Their Amount (₦)', (c) => (c.unmatched.lines ? bare(c.unmatched.amount) : '-')),
    ],
    load: async ({ page }) => { const r = await api.get(`/api/payroll/codes?${encode({ state, q: tb.values().q, inactive: inactive ? '1' : '', page })}`); meta = r.meta; return r; },
    onPick: (c) => open(c),
    card: { title: (c) => `${c.code} · ${c.description || 'N/A'}`, subtitle: (c) => `${says(c.now)} · From IPPIS: ${throughIppis(c)}${unused(c) ? ` · ${unused(c)}` : ''}`, aside: (c) => (c.waiting ? pill('Waiting', 'warning') : c.unmatched.lines ? pill('Not Matched', 'error') : null), body: (c) => (c.unmatched.lines ? `${plural(c.unmatched.lines, 'line')} not posted, ${sum(c.unmatched.amount)}` : null) },
    empty: { icon: 'list', title: 'No Pay Codes', text: 'Codes appear here once payroll has been looked at.' },
    onLoaded: ({ meta: m, error }) => {
      tb.setCount(m.total);
      if (error) return;
      TABS.slice(1).forEach(([key]) => tabs.setCount(key, m.counts[key]));
      said.replaceChildren(...(m.counts.met ? [h('div', { className: 'mb-4' }, note(`${plural(m.counts.met, 'pay code')} met in payroll lines ${m.counts.met === 1 ? 'is' : 'are'} not matched. Their lines are not posted until they are.`))] : []));
    },
  });
  const print = button({ label: 'Print List', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: `/api/payroll/codes/print?${encode({ state, q: tb.values().q, inactive: inactive ? '1' : '' })}`, title: 'Pay Codes', filename: 'NAVY-LEDGER_pay-codes.pdf' }) });
  showOthers();
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Which payroll deduction belongs to which fund', actions: [print] }), said, tabs.el, tb.el, lv.el);

  function open(c) {
    const dlg = openDialog({ title: `Pay Code ${c.code}`, size: 'lg' });
    const again = (message, tone) => { dlg.close(); if (message) toast(message, tone); lv.reload(); };
    const past = c.history.filter((m) => m.status !== 'waiting');
    dlg.setBody(h('div', { className: 'space-y-4' }, [
      facts([['Description in Payroll', c.description], ['From IPPIS', everyClass(c)], ...(c.active === null ? [] : [['In Payroll Now', c.active ? 'Active' : 'Inactive']]), ...(c.unmatched.lines ? [['Lines Not Matched', `${plural(c.unmatched.lines, 'line')}, ${sum(c.unmatched.amount)}, from ${monthLabel(c.unmatched.from)}`]] : [])]),
      belongs(),
      h('p', { className: 'text-xs text-muted-foreground', text: 'With Yes in payroll the amount is taken from IPPIS. Every other code comes from the Navy. It is changed in payroll, not here.' }),
      past.length ? h('div', { dataset: { history: '' } }, [h('h3', { className: 'mb-1 text-sm font-semibold text-brand', text: 'All It Has Been' }), ...past.map((m) => h('div', { className: 'flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 text-sm' }, [
        h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block font-semibold', text: says(m) }), h('span', { className: 'block text-xs text-muted-foreground', text: `From ${m.fromLabel}. Entered by ${m.enteredBy ? m.enteredBy.name : 'someone'}${m.decidedBy ? `, ${m.status === 'rejected' ? 'rejected' : 'approved'} by ${m.decidedBy.name}` : ''}.${m.reason ? ` ${m.reason}` : ''}` })]), pill(...STATUS[m.status]),
      ]))]) : null,
    ]));
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);

    function belongs() {
      const { now, waiting } = c;
      const buttons = [];
      if (waiting && can(CODES, 'approve')) {
        if (!waiting.own) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
        buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', disabled: waiting.own, onClick: approve }));
      } else if (!waiting && can(CODES, 'edit')) buttons.push(button({ label: now ? 'Change' : 'Match', icon: 'pencil', variant: now ? 'outline' : 'primary', onClick: () => { dlg.close(); form(c); } }));
      async function approve() {
        if (await confirmAnd({ reason: `Approve ${c.code}: ${says(waiting)}, from ${waiting.fromLabel}. Months already posted do not change.`, confirmLabel: 'Approve', buttons, work: () => api.post(`/api/payroll/codes/${waiting.id}/approve`) })) again('Pay code approved. Match a month again to use it.');
      }
      async function reject() {
        if (await askReason({ title: 'Reject', text: 'The code stays as it was.', label: 'Reject', work: (reason) => api.post(`/api/payroll/codes/${waiting.id}/reject`, { reason }) })) again('Rejected.', 'info');
      }
      return h('section', { className: 'space-y-2 rounded-card border border-border/70 p-3', dataset: { belongs: '' } }, [
        h('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [h('h3', { className: 'text-sm font-semibold', text: 'Belongs To' }), now ? pill('Matched', 'success') : pill('Not Matched', 'error')]),
        h('p', { className: 'text-sm', text: now ? `${says(now)}, from ${now.fromLabel}.` : 'Its lines are not posted until it is matched.' }),
        waiting ? note([h('b', { text: `Waiting for approval: ${says(waiting)}, from ${waiting.fromLabel}. ` }), 'Entered by ', signed(waiting.enteredBy, waiting.enteredAt)]) : null,
        waiting && waiting.own ? ownNote('this') : null,
        buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
      ]);
    }
  }

  function form(c) {
    const { now } = c;
    const month = today().slice(0, 7).replace('-', '');
    const first = c.unmatched.from || month;
    const from = first < move(month, -BACK) ? first : move(month, -BACK);
    const months = [];
    for (let p = move(month, AHEAD); p >= from; p = move(p, -1)) months.push({ value: p, label: monthLabel(p) });
    const fundBox = h('div', {}, field({ label: 'Fund *', control: selectInput({ name: 'fundId', options: meta.funds.map((f) => ({ value: String(f.id), label: f.name })), value: now && now.fundId ? String(now.fundId) : '' }) }));
    // said once here and approved with the match: nobody has to guess it from the name afterwards
    const lateBox = h('div', {}, field({ label: 'Is It Arrears? *', className: NO_CLEAR, control: selectInput({ name: 'arrears', options: [{ value: '0', label: 'No, the contribution itself' }, { value: '1', label: 'Yes, arrears of earlier ones' }], value: (now && now.goesTo === 'contribution' ? now.arrears : c.proposedArrears) ? '1' : '0', placeholder: null }), hint: `${!now && c.proposedArrears ? 'Proposed because of its name. ' : ''}Arrears are posted and shown. They are not set against the amount due, and are never the month a fund was collected in.` }));
    const el = h('form', { className: 'grid gap-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: `${c.description || c.code}. It takes effect once a second person approves it. Months already posted do not change.` }),
      field({ label: 'What Is It? *', control: selectInput({ name: 'goesTo', options: Object.entries(meta.goes).map(([value, text]) => ({ value, label: text })), value: now ? now.goesTo : c.proposed || '' }), hint: !now && c.proposed ? `Proposed because the code begins with ${c.code.slice(0, 2)}. Choose another when it is something else.` : undefined }),
      fundBox,
      lateBox,
      field({ label: 'From the Payroll Month *', className: NO_CLEAR, control: selectInput({ name: 'from', options: months, value: c.unmatched.from || month, placeholder: null }), hint: 'Lines of this payroll month and later ones.' }),
    ]);
    const value = (name) => el.querySelector(`[name="${name}"]`).value;
    const show = () => { fundBox.classList.toggle('hidden', value('goesTo') === 'none'); lateBox.classList.toggle('hidden', value('goesTo') !== 'contribution'); };
    el.addEventListener('change', show);
    const dlg = openDialog({ title: `Pay Code ${c.code}`, body: el });
    show();
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(el);
      const none = value('goesTo') === 'none';
      const { error } = await attempt(go, () => api.post('/api/payroll/codes', { codeId: c.id, goesTo: value('goesTo'), fundId: none ? null : value('fundId'), arrears: value('goesTo') === 'contribution' && value('arrears') === '1', from: value('from') }));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Sent for approval. Nothing has changed yet.');
      lv.reload();
    }
  }
}
