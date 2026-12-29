/*
 * The accounts a fund's investments post to: four of them, chosen by one person and approved by another. Nothing is placed
 * until they are. What stands already stays on the account it is on when they are changed.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { askReason, attempt, confirmAnd, note, ownNote, signed } from './accounts-common.js';
import { BASE, SCREEN, pick } from './investments-common.js';

const URL_ = `${BASE}/accounts`;

export async function openAccounts({ onChange = () => {} } = {}) {
  let s;
  try { s = (await api.get(URL_)).data; } catch (err) { toast(err.message || 'Could not open the accounts.', 'error'); return; }
  const dlg = openDialog({ title: `Investment Accounts · ${s.fund}`, size: 'lg' });
  const named = (set) => facts([...Object.entries(s.parts).map(([key, label]) => [label, `${set.accounts[key].code} ${set.accounts[key].name}`]), ['Entered By', signed(set.enteredBy, set.enteredAt)], ...(set.decidedBy ? [['Approved By', signed(set.decidedBy, set.decidedAt)]] : [])]);
  const part = (title, tone, state, set) => h('section', { className: 'rounded-card border border-border/70 p-3', dataset: { accounts: state } }, [h('div', { className: 'flex items-center justify-between gap-2' }, [h('h3', { className: 'text-sm font-semibold', text: title }), pill(...tone)]), named(set)]);
  const finish = (message, tone) => { dlg.close(); toast(message, tone); onChange(); };

  dlg.setBody(h('div', { className: 'space-y-4' }, [
    s.now ? null : note('No accounts are set for this fund, so nothing can be placed yet.'),
    s.now ? part('Now in Use', ['Approved', 'success'], 'now', s.now) : null,
    s.waiting ? part('Waiting', ['Waiting for Approval', 'warning'], 'waiting', s.waiting) : null,
    s.waiting && s.waiting.own ? ownNote('these accounts') : null,
    s.rejected ? note(`The last ones were rejected by ${s.rejected.decidedBy ? s.rejected.decidedBy.name : 'someone'}: ${s.rejected.reason}`, 'error') : null,
  ]));
  const buttons = [button({ label: 'Close', onClick: () => dlg.close() })];
  if (s.waiting && can(SCREEN, 'approve')) {
    if (!s.waiting.own) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
    buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', disabled: s.waiting.own, onClick: approve }));
  } else if (!s.waiting && can(SCREEN, 'edit')) buttons.push(button({ label: s.now ? 'Change' : 'Set the Accounts', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); form(); } }));
  dlg.setFooter(buttons);

  async function approve() {
    if (await confirmAnd({ reason: `Approve the accounts the investments of ${s.fund} post to. What is posted already does not move.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${URL_}/${s.waiting.id}/approve`) })) finish('Accounts approved.');
  }
  async function reject() {
    if (await askReason({ title: 'Reject', text: 'The accounts stay as they were.', label: 'Reject', work: (reason) => api.post(`${URL_}/${s.waiting.id}/reject`, { reason }) })) finish('Rejected.', 'info');
  }

  function form() {
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: `Where the investments of ${s.fund} are posted from now on. It takes effect once a second person approves it.` }),
      h('div', { className: 'grid grid-cols-2 gap-x-4 gap-y-3 phone:grid-cols-1' }, Object.entries(s.parts).map(([key, label]) => pick(key, label, s.choices[key].map((a) => ({ value: String(a.id), label: `${a.code} · ${a.name}` })), s.now ? String(s.now.accounts[key].id) : ''))),
      h('p', { className: 'text-xs text-muted-foreground', text: 'Deposits and shares are assets; interest and dividends are income. An account that is not in a list is of another class, inactive, or a bank account. Accounts are added under Chart of Account.' }),
    ]);
    const box = openDialog({ title: `Investment Accounts · ${s.fund}`, size: 'lg', body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    box.setFooter([button({ label: 'Cancel', onClick: () => box.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(el);
      const { error } = await attempt(go, () => api.post(URL_, Object.fromEntries(Object.keys(s.parts).map((key) => [key, el.querySelector(`[name="${key}"]`).value]))));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      box.close();
      toast('Sent for approval.');
      onChange();
    }
  }
}
