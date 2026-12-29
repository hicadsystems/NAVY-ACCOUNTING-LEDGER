/*
 * The forms of the Investment Register, for the first of the two people:
 *
 *   openPlacing({ kind, onSaved })          a Money Market deposit, or Capital Market shares
 *   openEvent({ investment, kind, onSaved }) interest or a dividend received, a deposit taken back, or rolled over
 *
 * Everything is typed from the bank's paper. Saving sends it for approval and posts nothing.
 */
import { api } from '../core/api.js';
import { formatMoney } from '../core/money.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, setFieldErrors } from '../ui/field.js';
import { toast } from '../ui/toast.js';
import { startDate } from './accounts-document.js';
import { parseDisplayDate } from '../core/dates.js';
import { attempt, note } from './accounts-common.js';
import { BASE, bankAccountBox, comparison, date, dueText, money, pick, text, valuesOf } from './investments-common.js';

const TWO = 'grid grid-cols-2 gap-x-4 gap-y-3 phone:grid-cols-1';
const NAMES = { money: 'Money Market', shares: 'Capital Market' };
const optionsOf = (rows, label = (r) => r.name) => rows.map((r) => ({ value: String(r.id), label: label(r) }));

async function begin() {
  try { return (await api.get(`${BASE}/start`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return null; }
}

/** The dialog round a form: Cancel, Send for Approval, and what the server says put beside each box. */
function formDialog({ title, el, size, send }) {
  const dlg = openDialog({ title, size, body: el });
  const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
  el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  async function submit() {
    if (go.disabled) return;
    clearFieldErrors(el);
    const { done, error } = await attempt(go, send);
    if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
    dlg.close();
    done();
  }
  return dlg;
}

export async function openPlacing({ kind, onSaved = () => {} }) {
  const start = await begin();
  if (!start) return;
  if (!start.accountsSet) { toast('Set the accounts this fund’s investments post to first. A second person approves them.', 'error'); return; }
  const deposit = kind === 'money';
  const box = h('div', { className: TWO }, [
    date('date', 'Date', parseDisplayDate(startDate())),
    deposit ? pick('bankId', 'Deposit Bank', optionsOf(start.banks)) : pick('stockId', 'Company', optionsOf(start.stocks, (s) => `${s.name} (${s.code})`)),
    text('voucher', 'Voucher', '', { max: 50 }),
    money('amount', 'Amount'),
    ...(deposit
      ? [date('due', 'Due Date', '', { hint: 'As the bank’s paper says.' }), text('rate', 'Interest Rate, Per Cent a Year', '', { max: 7, inputmode: 'decimal' })]
      : [text('units', 'Unit', '', { max: 9, inputmode: 'numeric' }), pick('registrarId', 'Registrar', optionsOf(start.banks), '', { optional: true })]),
    text('cheque', 'Cheque No', '', { optional: true, max: 30 }),
    text('remark', 'Remarks', '', { optional: true }),
    bankAccountBox(start, 'Paid From'),
  ]);
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [box]);
  const read = () => valuesOf(el, ['date', 'due']);
  if (deposit) el.append(comparison(el, () => { const v = read(); return { amount: v.amount, rate: v.rate, from: v.date, to: v.due }; }));
  el.append(note(`The money leaves the bank account of ${start.fund} when a second person approves it. Until then nothing is posted.`, 'quiet'));
  formDialog({
    title: `Investment Register: ${NAMES[kind]}`, el, size: 'lg',
    send: async () => {
      const { data } = await api.post(BASE, { kind, ...read() });
      return () => { toast('Sent for approval. Nothing is posted yet.'); onSaved(data); };
    },
  });
}

const EVENTS = {
  interest: { title: 'Interest Received', received: 'Received Into' }, dividend: { title: 'Dividend Received', received: 'Received Into' },
  'taken-back': { title: 'Take Back', received: 'Received Into' }, 'rolled-over': { title: 'Roll Over', received: 'What Comes Back Goes Into' },
};

export async function openEvent({ investment: i, kind, onSaved = () => {} }) {
  const start = await begin();
  if (!start) return;
  const { title, received } = EVENTS[kind];
  const rolls = kind === 'rolled-over';
  const says = { hint: 'As the bank’s advice says.' };
  const boxes = [
    date('date', 'Date', parseDisplayDate(startDate()), { hint: 'The date on the bank’s paper.' }),
    text('reference', 'Advice or Reference', '', { max: 50, hint: rolls ? 'It becomes the new deposit’s voucher.' : '' }),
    ...(kind === 'taken-back' ? [money('amount', 'Taken Back', i.principal, { hint: 'Less than what stands leaves the rest running.' })] : []),
    ...(rolls ? [money('amount', 'Rolled Over', i.principal, { hint: 'Less than what stands brings the rest back to the bank.' })] : []),
    money('interest', kind === 'dividend' ? 'Dividend' : 'Interest', '', kind === 'interest' || kind === 'dividend' ? says : { optional: true, hint: 'As the bank’s advice says. Leave it empty when none came.' }),
    ...(rolls ? [
      pick('interestAdded', 'The Interest', [{ value: 'yes', label: 'Add It to the New Deposit' }, { value: 'no', label: 'Pay It into the Bank' }], 'yes', { always: true }),
      date('newDue', 'New Due Date'), text('newRate', 'New Rate, Per Cent a Year', i.rate, { max: 7, inputmode: 'decimal' }),
    ] : []),
    bankAccountBox(start, received),
  ];
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    h('p', { className: 'text-sm' }, [h('b', { text: i.voucher }), ` · ${i.name} · ${formatMoney(i.principal)} stands${i.due ? ` · due ${dueText(i)}` : ''}`]),
    h('div', { className: TWO }, boxes),
  ]);
  const read = () => valuesOf(el, ['date', 'newDue']);
  // since the last interest, or since it was placed
  const paid = i.events.filter((e) => e.status === 'posted' && e.kind === 'interest').map((e) => e.date).sort().pop();
  if (i.kind === 'money') el.append(comparison(el, () => ({ amount: i.principal, rate: i.rate, from: paid || i.date, to: read().date })));
  formDialog({
    title: `${title} · ${i.voucher}`, el, size: 'lg',
    send: async () => {
      const v = read();
      await api.post(`${BASE}/${i.id}/events`, { ...v, kind, version: i.version, ...(rolls ? { interestAdded: v.interestAdded === 'yes' } : {}) });
      return () => { toast('Sent for approval. Nothing is posted yet.'); onSaved(); };
    },
  });
}
