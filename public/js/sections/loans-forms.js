/*
 * The forms of a loan: an application worked out while it is typed, a file of them, and stopping a loan or starting it again.
 * Nothing here posts: each is sent for a second person.
 */
import { api } from '../core/api.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, monthLabel } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { factPanels } from '../ui/facts.js';
import { clearFieldErrors, field, setFieldErrors } from '../ui/field.js';
import { toast } from '../ui/toast.js';
import { amount, attempt, note, plural } from './accounts-common.js';
import { date, money, pick, text, valuesOf } from './investments-common.js';
import { memberSelect } from './members-common.js';
import { BASE, TWO, openUpload, two } from './loans-common.js';

/** The tests one by one, each with what was asked and what is allowed. */
export const testList = (tests) => h('ul', { className: 'divide-y divide-border rounded-card border border-border/70', dataset: { tests: '' } }, tests.map((t) => h('li', { className: 'flex items-start gap-3 px-3 py-2.5', dataset: { test: t.key, ok: String(t.ok) } }, [
  h('span', { className: cx('mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full', t.ok === true ? 'bg-success-soft text-success' : t.ok === false ? 'bg-error-soft text-error' : 'bg-info-soft text-info') }, icon(t.ok === true ? 'check' : t.ok === false ? 'x' : 'info')),
  h('span', { className: 'min-w-0 text-sm' }, [h('b', { className: 'block font-semibold', text: t.title }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: t.detail })]),
])));

/** What a loan comes to: { rate, rateFrom, interest, total, monthly, last, months }. */
export const termRows = (t) => [
  ['Rate', `${t.rate}% once on the whole amount${t.rateFrom ? `, in force from ${formatDisplayDate(t.rateFrom)}` : ''}`], ['Interest', formatMoney(t.interest)], ['To Be Repaid', formatMoney(t.total)],
  ['Each Month', formatMoney(t.monthly)], ...(t.last && t.last !== t.monthly ? [['Last Month', formatMoney(t.last)]] : []),
];

export async function openApplication({ member = null, onSaved = () => {} } = {}) {
  let start;
  try { start = (await api.get(`${BASE}/start`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
  const types = start.types.filter((t) => t.hasRate);
  if (!types.length) { toast('No loan type of this fund is in use with an approved rate. Set one under Loan Type first.', 'error'); return; }
  const who = memberSelect({ name: 'memberId', label: 'Service Number', value: member, onPick: () => stale() });
  const told = h('div', { className: 'space-y-4 empty:hidden', 'aria-live': 'polite', dataset: { worked: '' } });
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    h('div', { className: TWO }, [
      field({ label: 'Service Number *', control: who.el, className: 'desk:col-span-2' }), pick('typeId', 'Loan Type', types.map((t) => ({ value: String(t.id), label: t.name })), types.length === 1 ? String(types[0].id) : ''),
      text('months', 'Tenure (Months)', types.length === 1 ? String(types[0].months) : '', { max: 3, inputmode: 'numeric' }), money('amount', 'Amount'), date('effectiveOn', 'Effective Date', start.today, { hint: 'The rate in force on this date applies.' }),
      text('batch', 'Batch No', '', { optional: true, max: 20 }), text('remarks', 'Remarks', '', { optional: true }),
    ]),
    told,
  ]);
  const dlg = openDialog({ title: `Loan Application · ${start.fund}`, size: 'xl', body: el });
  const cancel = button({ label: 'Cancel', onClick: () => dlg.close() });
  const check = button({ label: 'Check the Application', icon: 'list-checks', variant: 'primary', onClick: work });
  let type = types.length === 1 ? types[0] : null;
  let result = null;
  dlg.setFooter([cancel, check]);
  el.addEventListener('submit', (e) => { e.preventDefault(); if (!result) work(); });
  el.addEventListener('input', () => stale());
  el.addEventListener('change', (e) => {
    if (e.target.getAttribute && e.target.getAttribute('name') === 'typeId') {
      const next = types.find((t) => String(t.id) === String(e.target.value)) || null;
      const box = el.querySelector('input[name="months"]');
      if (next && next !== type && (!box.value.trim() || (type && box.value.trim() === String(type.months)))) box.value = String(next.months);
      type = next;
    }
    stale();
  });
  const read = () => ({ ...valuesOf(el, ['effectiveOn']), memberId: who.value() ? who.value().id : '' });

  /** Something was changed since it was worked out: it is checked again before it can be sent. */
  function stale() {
    if (!result) return;
    result = null;
    told.replaceChildren();
    dlg.setFooter([cancel, check]);
  }
  async function work() {
    clearFieldErrors(el);
    const { done, error } = await attempt(check, () => api.post(`${BASE}/check`, read()));
    if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
    result = done.data;
    const failed = result.tests.filter((t) => t.ok === false);
    told.replaceChildren(
      factPanels([{ title: 'The Money', rows: termRows(result) }]), h('h3', { className: 'text-sm font-semibold text-brand', text: 'Tests' }), testList(result.tests),
      failed.length ? note('This application does not pass. It can still be sent: whoever approves it must write down why.', 'warning') : note('It passes every test. No balance changes until the loan is paid.', 'success')
    );
    const send = button({ label: failed.length ? 'Send as Not Passed' : 'Send for Approval', icon: 'check', variant: 'primary', onClick: () => submit(send, failed.length > 0) });
    dlg.setFooter([cancel, send]);
    told.scrollIntoView({ block: 'nearest' });
  }
  async function submit(send, notPassed) {
    const { done, error } = await attempt(send, () => api.post(BASE, { ...read(), notPassed }));
    if (error) { if (error.code === 'DID_NOT_PASS') stale(); if (error.fields) setFieldErrors(el, error.fields); return; }
    dlg.close();
    toast(notPassed ? 'Sent as not passed. No balance changed.' : 'Sent for approval. No balance changed.');
    onSaved(done.data);
  }
}

export function uploadApplications(onSaved) {
  openUpload({
    title: 'Loan Application Upload', url: `${BASE}/upload`, template: 'NAVY-LEDGER_loan-application-upload_template.xlsx', noun: ['application', 'applications'],
    about: 'One row for each application of the fund in view: service number, rank, surname, other names, loan type, amount, months, status, months paid, batch and effective date. A person who is not in the register is named, not added.',
    columns: [{ label: 'Full Name', render: (x) => two(x.name || 'N/A', x.serviceNumber) }, { label: 'Loan', render: (x) => two(x.type || 'N/A', x.batch ? `Batch ${x.batch}` : '') }, { label: 'Amount (₦)', num: true, render: (x) => amount(x.amount) }],
    warn: (r) => (r.notPassed ? note(`${plural(r.notPassed, 'application does', 'applications do')} not pass a test. They are saved as not passed, and each needs a written reason to be approved.`) : null),
    save: (r) => `Save ${plural(r.count, 'Application')}`, saved: (d) => `${plural(d.saved, 'application')} saved, waiting for approval.`,
  }, onSaved);
}

const STOPS = {
  stop: ['Stop', 'Nothing is due from this month until it is started again. The balance stays owed.'],
  reactivate: ['Reactivate', 'Deductions are due again from this month, for the months that are left.'],
  retired: ['Retired', 'The member has retired, so payroll deducts no more. The balance stays owed until money or a claim settles it.'],
};
const after = (period, n) => { const m = Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1 + n; return `${Math.floor(m / 12)}${String((m % 12) + 1).padStart(2, '0')}`; };

export function openStop({ loan, onSaved = () => {} }) {
  const kinds = loan.can.stop;
  const says = h('p', { className: 'text-sm text-muted-foreground desk:col-span-2', text: STOPS[kinds[0]][1] });
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    h('p', { className: 'text-sm' }, [h('b', { text: loan.name }), ` · ${loan.type} · owes ${formatMoney(loan.owed)}`]),
    h('div', { className: TWO }, [pick('kind', 'What Happens', kinds.map((k) => ({ value: k, label: STOPS[k][0] })), kinds[0], { always: true }), pick('from', 'From the Month', Array.from({ length: 12 }, (_, n) => after(loan.openPeriod, n)).map((p) => ({ value: p, label: monthLabel(p) })), loan.openPeriod, { always: true }), says]),
    text('why', 'Reason', '', { max: 255 }),
  ]);
  el.addEventListener('change', (e) => { if (e.target.getAttribute && e.target.getAttribute('name') === 'kind' && STOPS[e.target.value]) says.textContent = STOPS[e.target.value][1]; });
  const dlg = openDialog({ title: kinds[0] === 'reactivate' ? 'Reactivate or Retire' : 'Stop or Retire', size: 'lg', body: el });
  const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
  el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  async function submit() {
    if (go.disabled) return;
    clearFieldErrors(el);
    const { error } = await attempt(go, () => api.post(`${BASE}/${loan.id}/stops`, { ...valuesOf(el, []), version: loan.version }));
    if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
    dlg.close();
    toast('Sent for approval.');
    onSaved();
  }
}
