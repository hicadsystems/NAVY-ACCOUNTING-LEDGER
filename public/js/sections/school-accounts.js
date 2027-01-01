/*
 * School Administration, Accounts: the fund the school belongs to and the accounts it posts to, chosen by one person and
 * approved by another. Nothing of the school is posted before.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { toast } from '../ui/toast.js';
import { askReason, attempt, confirmAnd, lineTable, note, signed } from './accounts-common.js';
import { read, select, send } from './school-common.js';
import { BASE } from './school-money.js';

const SCREEN = 'school.setup';
const URL_ = `${BASE}/accounts`;
const HINTS = { bank: 'Where the schools pay, and what fees are paid from', due: 'Each school has its own account under it', premium: 'The termly charge', held: 'Money paid above or below a charge, until the student’s next one', cost: 'The whole of a claim, the day it is granted', claim: 'Each student on claim has their own account under it' };

/** Draws the tab into `box`; `act` takes its buttons, `again` draws it afresh. */
export async function drawAccounts(box, act, again) {
  const s = (await api.get(URL_)).data;
  const named = (set, k) => `${set.accounts[k].code} · ${set.accounts[k].name}${s.forEach[k] ? ` (${s.forEach[k]})` : ''}`;
  const where = (k) => (s.now ? named(s.now, k) : `${s.parts[k]}, not set`);
  const said = (set) => facts([['Fund', set.fund], ...Object.keys(s.parts).map((k) => [s.parts[k], named(set, k)]), ['Entered By', signed(set.enteredBy, set.enteredAt)], ...(set.decidedBy ? [['Approved By', signed(set.decidedBy, set.decidedAt)]] : [])]);
  const buttons = [];
  if (s.waiting && can(SCREEN, 'approve')) {
    if (!s.waiting.own) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
    buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', disabled: s.waiting.own, onClick: approve }));
  }
  box.replaceChildren(h('div', { className: 'space-y-4', dataset: { accounts: s.now ? 'set' : 'none' } }, [
    s.now ? null : note('The fund and the accounts of the school are not set yet. Until they are chosen here and a second person approves them, nothing that posts can be approved.'),
    s.waiting ? card({ title: 'Waiting for Approval', body: h('div', { className: 'space-y-4' }, [s.waiting.own ? note('You entered these accounts, so another person must approve them.', 'person') : null, said(s.waiting), buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null]) }) : null,
    s.rejected ? note(`The last ones were rejected by ${s.rejected.decidedBy ? s.rejected.decidedBy.name : 'someone'}: ${s.rejected.reason}`, 'error') : null,
    s.now ? card({ title: 'Now in Use', body: said(s.now) }) : null,
    lineTable({
      columns: [{ label: 'When', className: 'break-words', render: (r) => h('span', { className: 'font-medium', text: r.what }) }, { label: 'Debit', className: 'break-words', render: (r) => where(r.debit) }, { label: 'Credit', className: 'break-words', render: (r) => where(r.credit) }],
      rows: s.when, phone: (r) => ({ title: r.what, subtitle: h('span', {}, [h('span', { className: 'block', text: `Debit: ${where(r.debit)}` }), h('span', { className: 'block', text: `Credit: ${where(r.credit)}` })]) }),
    }),
    s.fixed ? note('The school has posted, so the fund, Premiums Due and Claim Balances stay. The others may be changed for what is posted from then on.', 'quiet') : null,
  ]));
  act(!s.waiting && can(SCREEN, 'edit') ? button({ label: s.now ? 'Change' : 'Set the Accounts', icon: 'pencil', variant: 'primary', onClick: form }) : null);

  async function approve() {
    if (await confirmAnd({ reason: `Approve the accounts the school posts to, in ${s.waiting.fund}. What is posted already does not move.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${URL_}/${s.waiting.id}/approve`) })) toast('Accounts approved.');
    await again();
  }
  async function reject() {
    if (await askReason({ title: 'Reject the Accounts', text: 'The accounts stay as they were.', label: 'Reject', work: (reason) => api.post(`${URL_}/${s.waiting.id}/reject`, { reason }) })) toast('Accounts rejected.', 'info');
    await again();
  }

  /** The fund first: the accounts to choose from are those it may post to. */
  function form() {
    const picks = h('div', { className: 'grid grid-cols-2 gap-x-4 gap-y-3 phone:grid-cols-1' });
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: 'What the school posts, and where. It takes effect once a second person approves it.' }),
      select('Fund *', 'fund', s.funds.map((f) => ({ value: f.id, label: f.name })), s.now ? s.now.fundId : '', { disabled: s.fixed, hint: 'The fund the school scheme belongs to' }), picks,
      h('p', { className: 'text-xs text-muted-foreground', text: 'An account that is not in a list is of another class, inactive, or belongs to another fund. The two that hold an account for each school or student are main accounts with nothing under them. Accounts are added under Chart of Account.' }),
    ]);
    const dlg = openDialog({ title: 'School Accounts', size: 'lg', body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: run });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    el.addEventListener('change', (e) => { if (e.target.name === 'fund') offer(); });
    offer();
    async function offer() {
      const fund = read(el, 'fund');
      if (!fund) { picks.replaceChildren(h('p', { className: 'col-span-2 text-sm text-muted-foreground phone:col-span-1', text: 'Choose the fund: its accounts are then listed.' })); return; }
      const { done } = await attempt([], () => api.get(`${URL_}/choices?fund=${encodeURIComponent(fund)}`));
      if (!done || fund !== read(el, 'fund')) return;
      const kept = s.now && String(s.now.fundId) === fund ? s.now.accounts : {};
      picks.replaceChildren(...Object.entries(s.parts).map(([k, label]) => {
        const rows = done.data.choices[k];
        const mine = kept[k] && s.fixed && s.forEach[k] ? [kept[k]] : rows; // it has accounts under it by now, and stays
        return select(`${label} *`, k, mine.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` })), kept[k] ? kept[k].id : '', { hint: HINTS[k], disabled: !!(s.fixed && s.forEach[k]) });
      }));
    }
    async function run() {
      const done = await send(el, go, () => api.post(URL_, Object.fromEntries(['fund', ...Object.keys(s.parts)].map((k) => [k, read(el, k)]))));
      if (!done) return;
      dlg.close();
      toast('Accounts sent for approval.');
      await again();
    }
  }
}
