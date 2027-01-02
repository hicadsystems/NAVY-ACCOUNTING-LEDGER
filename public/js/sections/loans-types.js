/*
 * Loan Type (#loans/types): what may be borrowed, its rate from a date (Review Loan Type) and the most each rank may borrow (Loan
 * Per Rank). A new type, a change, a rate and a set of limits each wait for a second person.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { activePill, amount, askReason, attempt, confirmAnd, lineTable, mono, note, ownNote, plural, signed } from './accounts-common.js';
import { date, pick, text, valuesOf } from './investments-common.js';
import { BASE, LINK, RED, TWO, printButton } from './loans-common.js';

const SCREEN = 'loans.types';
const URL_ = `${BASE}/types`;
const TABS = [['types', 'Loan Type'], ['rates', 'Review Loan Type'], ['limits', 'Loan Per Rank']];
const RATE = { now: ['In Force', 'success'], 'to-come': ['To Come', 'info'], past: ['Past', 'neutral'], waiting: ['Waiting for Approval', 'warning'] };
const code = (a) => (a ? h('span', { title: a.name }, mono(a.code)) : 'N/A');
const named = (a) => (a ? `${a.code} · ${a.name}` : '');

export async function mountLoanTypes(outlet, { info, intent = null }) {
  let d;
  let left = false;
  let tab = intent && TABS.some(([k]) => k === intent.tab) ? intent.tab : 'types';
  const header = h('div');
  const body = h('div', { dataset: { typesTab: '' } });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; draw(); } });
  outlet.replaceChildren(header, tabs.el, body);
  await load();
  if (intent && intent.open && can(SCREEN, 'add')) (tab === 'rates' ? rateForm : typeForm)();
  return () => { left = true; };

  async function load() {
    const next = (await api.get(URL_)).data;
    if (left) return;
    d = next;
    draw();
  }

  function draw() {
    const add = can(SCREEN, 'add');
    const edit = can(SCREEN, 'edit');
    const actions = {
      types: [d.types.length ? printButton('Print List', 'Loan Type', () => `${URL_}/print`, 'NAVY-LEDGER_loan-type', add ? 'outline' : 'blue') : null, add ? button({ label: 'Create Loan Type', icon: 'plus', variant: 'primary', onClick: () => typeForm() }) : null],
      rates: [add && d.types.length ? button({ label: 'Review Loan Type', icon: 'plus', variant: 'primary', onClick: () => rateForm() }) : null],
      limits: [printButton('Print', 'Loan Per Rank', () => `${URL_}/limits/print`, 'NAVY-LEDGER_loan-per-rank', edit ? 'outline' : 'blue'), edit && d.types.length ? button({ label: 'Change Loan Per Rank', icon: 'pencil', variant: 'primary', onClick: () => limitsForm() }) : null],
    }[tab].filter(Boolean);
    header.replaceChildren(pageHeader({ title: info.title, subtitle: 'What may be borrowed, at what rate and how much by rank', actions }));
    tabs.setCount('types', d.changes.length);
    tabs.setCount('rates', d.rates.filter((r) => r.standing === 'waiting').length);
    tabs.setCount('limits', d.waitingLimits.length);
    body.replaceChildren(h('div', { className: 'space-y-4' }, { types, rates, limits }[tab]()));
  }

  // ---- what waits ----

  function waits({ kind, id, title, own, by, at, origin, body: more, done }) {
    const buttons = can(SCREEN, 'approve') ? [own ? null : button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }), button({ label: 'Approve', icon: 'shield-check', variant: 'primary', disabled: own, onClick: approve })].filter(Boolean) : [];
    return h('div', { dataset: { waits: kind } }, card({
      title: `Waiting for Approval: ${title}`,
      body: h('div', { className: 'space-y-4' }, [own ? ownNote('this') : null, more, facts([['Entered By', signed(by, at)], ...(origin ? [['Where It Is From', origin]] : [])]), buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null]),
    }));
    async function approve() {
      if (await confirmAnd({ reason: `Approve: ${title}. It is in force from then on.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${URL_}/${kind}/${id}/approve`) })) toast(done);
      await load();
    }
    async function reject() {
      if (await askReason({ title: 'Reject', text: 'What is in force stays as it is.', label: 'Reject', work: (reason) => api.post(`${URL_}/${kind}/${id}/reject`, { reason }) })) toast('Rejected.', 'info');
      await load();
    }
  }

  // ---- Loan Type ----

  function types() {
    if (!d.types.length && !d.changes.length) return [h('div', { className: CARD }, emptyState({ icon: 'hand-coins', title: 'No Loan Types', text: d.funds.length ? 'Create the first one. A second person approves it.' : 'No fund has a members’ loan account yet. Set it under Fund Type first.' }))];
    return [
      ...d.changes.map((c) => {
        const now = d.types.find((t) => t.id === c.typeId);
        const was = (label, a, b) => [label, now && String(a) !== String(b) ? `${b || 'none'} (now ${a || 'none'})` : b];
        return waits({
          kind: 'types', id: c.id, own: c.own, by: c.enteredBy, at: c.enteredAt, origin: c.origin, title: now ? `change to ${now.name}` : `new loan type ${c.code}, ${c.name}`, done: now ? 'Loan type changed.' : 'Loan type approved. Give it a rate and limits next.',
          body: facts([was('Description', now && now.name, c.name), was('Fund Type', now && now.fund, c.fund), was('Tenure (Months)', now && now.months, c.months), was('Pay Codes', now && now.payCodes, c.payCodes), was('In Use', now && (now.active ? 'Yes' : 'No'), c.active ? 'Yes' : 'No')]),
        });
      }),
      lineTable({
        columns: [
          { label: 'Code', render: (t) => mono(t.code) }, { label: 'Description', render: (t) => h('button', { type: 'button', className: `${LINK} text-left`, text: t.name, onClick: () => open(t) }) }, { label: 'Tenure (Months)', num: true, render: (t) => String(t.months) }, { label: 'Fund Type', render: (t) => t.fund },
          { label: 'Interest', num: true, render: (t) => (t.rate ? `${t.rate}%` : 'None yet') }, { label: 'Loan Account', render: (t) => code(t.loanAccount) }, { label: 'Interest Account', render: (t) => code(t.interestAccount) }, { label: 'Status', render: (t) => activePill(t.active) },
        ],
        rows: d.types, none: 'No loan type is approved yet.', phone: (t) => ({ title: t.name, subtitle: `${t.code} · ${t.fund} · ${t.active ? 'in use' : 'not in use'}`, amounts: [['Tenure (Months)', String(t.months)], ['Interest', t.rate ? `${t.rate}%` : 'None yet']], action: button({ label: 'Open', icon: 'eye', variant: 'ghost', onClick: () => open(t) }) }),
      }),
    ];
  }

  function open(t) {
    const waiting = d.changes.some((c) => c.typeId === t.id);
    const dlg = openDialog({
      title: t.name, size: 'lg',
      body: h('div', { className: 'space-y-4' }, [
        waiting ? note('A change to it waits for approval.') : null,
        facts([['Code', t.code], ['Description', t.name], ['Fund Type', t.fund], ['Tenure (Months)', String(t.months)], ['Interest', t.rate ? `${t.rate}%, once on the whole amount` : 'No rate is approved yet'], ['Pay Codes', t.payCodes || 'None: a deduction goes to the oldest loan'],
          ['Loan Account', named(t.loanAccount)], ['Interest Account', named(t.interestAccount)], ['Paid From', named(t.bankAccount)], ['Repaid Into', named(t.trusteeAccount)], ['Loans', String(t.loans)], ['Status', activePill(t.active)]]),
        note('The accounts are those of the fund, set under Fund Type.', 'quiet'),
      ]),
    });
    const mayEdit = can(SCREEN, 'edit') && !waiting;
    const toggle = button({ label: t.active ? 'Stop Using' : 'Use Again', icon: t.active ? 'lock' : 'check', onClick: async () => { const { error } = await attempt(toggle, () => api.put(`${URL_}/${t.id}`, { name: t.name, fundId: t.fundId, months: t.months, payCodes: t.payCodes, active: !t.active })); if (error) return; dlg.close(); toast('Sent for approval.'); await load(); } });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), ...(mayEdit ? [toggle, button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); typeForm(t); } })] : [])]);
  }

  /** A form in a dialog, sent for approval. */
  function form({ title, el, size = 'lg', send }) {
    const dlg = openDialog({ title, size, body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      if (go.disabled) return;
      clearFieldErrors(el);
      const { error } = await attempt(go, send);
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Sent for approval.');
      await load();
    }
  }
  function formOf(children) { return h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, children); }

  function typeForm(t = null) {
    const el = formOf([
      h('div', { className: TWO }, [
        text('code', 'Code', t ? t.code : '', { max: 6, disabled: !!t }), text('name', 'Description', t ? t.name : '', { max: 100 }),
        pick('fundId', 'Fund Type', d.funds.map((f) => ({ value: String(f.id), label: f.name })), t ? String(t.fundId) : ''), text('months', 'Tenure (Months)', t ? String(t.months) : '', { max: 3, inputmode: 'numeric' }),
        text('payCodes', 'Pay Codes', t ? t.payCodes : '', { optional: true, max: 200, hint: 'The payroll codes that deduct for this type, with commas between them. When a member has loans of two types, a code named here goes to its own type first.' }),
      ]),
      note('The loan, interest, bank and NHQ trustee accounts are those of the fund. A loan already entered keeps its own months and rate.', 'quiet'),
    ]);
    form({ title: t ? `Edit ${t.name}` : 'Create Loan Type', el, send: () => (t ? api.put(`${URL_}/${t.id}`, { ...valuesOf(el, []), active: t.active }) : api.post(URL_, valuesOf(el, []))) });
  }

  // ---- Review Loan Type ----

  function rates() {
    if (!d.types.length) return [h('div', { className: CARD }, emptyState({ icon: 'hand-coins', title: 'No Loan Types', text: 'A rate belongs to a loan type.' }))];
    const nameOf = (id) => (d.types.find((t) => t.id === id) || {}).name;
    return [
      ...d.rates.filter((r) => r.standing === 'waiting').map((r) => waits({ kind: 'rates', id: r.id, own: r.own, by: r.enteredBy, at: r.enteredAt, origin: r.origin, title: `${nameOf(r.typeId)}, ${r.rate}% from ${formatDisplayDate(r.from)}`, body: note('A loan takes the rate in force on its effective date and keeps it. Loans already entered for a date from then on are worked out again when they are approved and paid.', 'quiet'), done: 'Rate approved.' })),
      h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, d.types.map((t) => {
        const own = d.rates.filter((r) => r.typeId === t.id && r.standing !== 'waiting').sort((a, b) => b.from.localeCompare(a.from));
        return card({
          title: t.name, padded: false,
          body: own.length ? own.map((r) => h('div', { className: 'flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0', dataset: { rate: r.standing } }, [
            h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: `${r.rate}% from ${formatDisplayDate(r.from)}` }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: `Entered by ${r.enteredBy ? r.enteredBy.name : 'someone'}, approved by ${r.decidedBy ? r.decidedBy.name : 'someone'}${r.origin ? `. ${r.origin}` : ''}` })]), pill(...RATE[r.standing]),
          ])) : emptyState({ icon: 'hand-coins', title: 'No Rate Yet', text: 'Nobody can apply until a rate is approved.' }),
        });
      })),
    ];
  }
  function rateForm() {
    const el = formOf([
      h('div', { className: TWO }, [pick('typeId', 'Loan Type', d.types.map((t) => ({ value: String(t.id), label: t.name })), d.types.length === 1 ? String(d.types[0].id) : ''), text('rate', 'Interest (Per Cent)', '', { max: 5, inputmode: 'decimal', hint: 'Once on the whole amount.' }), date('from', 'Review Date', '', { hint: 'The rate takes effect from this date.' })]),
      note('A loan with an effective date from then on takes it. Loans already paid keep theirs.', 'quiet'),
    ]);
    form({ title: 'Review Loan Type', el, send: () => api.post(`${URL_}/rates`, valuesOf(el, ['from'])) });
  }

  // ---- Loan Per Rank ----

  function limits() {
    const of = (t, r) => { const set = d.limits[t.id]; const v = set ? set[r.id] : null; return v === null || v === undefined ? 'Not set' : v === '0.00' ? 'None' : amount(v); };
    return [
      ...d.waitingLimits.map((w) => {
        const now = d.limits[w.typeId] || {};
        const changed = d.ranks.filter((r) => (now[r.id] || null) !== (w.amounts[r.id] || null));
        return waits({
          kind: 'limits', id: w.id, own: w.own, by: w.enteredBy, at: w.enteredAt, origin: w.origin, title: `limits of ${w.type}`, done: 'Limits approved.',
          body: h('div', { className: 'space-y-2' }, [h('p', { className: 'text-sm', text: changed.length ? `${plural(changed.length, 'rank')} changed:` : 'No rank changes.' }), lineTable({ columns: [{ label: 'Rank', render: (r) => r.name }, { label: 'Now (₦)', num: true, render: (r) => (now[r.id] ? amount(now[r.id]) || '0.00' : 'Not set') }, { label: 'To Be (₦)', num: true, render: (r) => amount(w.amounts[r.id]) || '0.00' }], rows: changed, phone: (r) => ({ title: r.name, amounts: [['Now', now[r.id] ? amount(now[r.id]) || '0.00' : 'Not set'], ['To Be', amount(w.amounts[r.id]) || '0.00']] }) })]),
        });
      }),
      d.types.length && !d.waitingLimits.length && !d.types.some((t) => d.limits[t.id]) ? note('No amounts are in force yet. Press Change Loan Per Rank to enter them, or bring in those of the old books; a second person then approves them.') : null,
      card({
        title: 'The Most Each Rank May Borrow',
        body: lineTable({ columns: [{ label: 'Rank', render: (r) => r.name }, ...d.types.map((t) => ({ label: `${t.name} (₦)`, num: true, render: (r) => of(t, r) }))], rows: d.ranks, none: 'No ranks.', phone: (r) => ({ title: r.name, amounts: d.types.map((t) => [t.name, of(t, r)]) }) }),
      }),
      note('A rank with no limit set does not pass the test of an application.', 'quiet'),
    ].filter(Boolean);
  }
  function limitsForm() {
    const box = h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-2' });
    const el = formOf([pick('typeId', 'Loan Type', d.types.map((t) => ({ value: String(t.id), label: t.name })), String(d.types[0].id), { always: true }), box, note('Use 0 for a rank that may not borrow. The new limits take the place of the old ones once a second person approves them.', 'quiet')]);
    let shown = String(d.types[0].id);
    const fill = () => { const now = d.limits[shown] || {}; box.replaceChildren(...d.ranks.map((r) => text(`rank-${r.id}`, `${r.name} (₦)`, now[r.id] || '', { max: 26, inputmode: 'decimal', placeholder: '0.00' }))); };
    fill();
    el.addEventListener('change', (e) => { if (e.target.getAttribute && e.target.getAttribute('name') === 'typeId' && String(e.target.value) !== shown && e.target.value) { shown = String(e.target.value); fill(); } });
    form({ title: 'Loan Per Rank', el, size: 'xl', send: () => { const v = valuesOf(el, []); return api.post(`${URL_}/limits`, { typeId: shown, amounts: Object.fromEntries(d.ranks.map((r) => [r.id, v[`rank-${r.id}`]])) }); } });
  }
}
