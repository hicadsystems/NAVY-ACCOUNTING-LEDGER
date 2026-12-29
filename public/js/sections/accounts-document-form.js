/*
 * Entering or correcting a receipt, payment or journal: the heading, any number of lines, and the two totals with their
 * difference as they are typed. Save as Draft keeps an unfinished one; Send for Approval opens once it balances.
 *
 *   openDocumentForm({ kind, onSaved })          a new one
 *   openDocumentForm({ document, onSaved })      a draft or a rejected one
 *
 * The totals here are only a help while typing (BigInt kobo, core/money.js); the server works everything out again.
 */
import { api } from '../core/api.js';
import { formatMoney, fromKobo, koboOf } from '../core/money.js';
import { formatDisplayDate, parseDisplayDate, wireDateField } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { INPUT, LABEL } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { field, textInput } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';
import { getFund, openMonth } from '../shell/fund.js';
import { KINDS, accountSelect, attempt, note } from './accounts-common.js';
import { startDate } from './accounts-document.js';

const COLS = 'grid grid-cols-[minmax(0,3fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1.5fr)_2.5rem] gap-2 phone:grid-cols-2';
const HELP = { receipt: 'Money received: the bank account is debited. One line is always a bank account of the fund.', payment: 'Money paid out: the bank account is credited. One line is always a bank account of the fund.', journal: 'Moves amounts between accounts.' };
const MAX_LINES = 200;

const newKey = () => (window.crypto.randomUUID ? window.crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (window.crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

export async function openDocumentForm({ kind, document: doc = null, onSaved = () => {} }) {
  const type = doc ? doc.kind : kind;
  const fund = getFund();
  let first = null;
  let lines;
  if (doc) lines = doc.lines.map((l) => ({ account: { id: l.accountId, code: l.code, name: l.name }, debit: l.debit, credit: l.credit, memo: l.memo }));
  else {
    if (type !== 'journal') {
      try {
        first = (await api.get('/api/documents/start')).data.bank;
      } catch (err) {
        toast(err.message || 'Could not start a document.', 'error');
        return;
      }
    }
    lines = [{ account: first }, {}];
  }
  if (!lines.length) lines = [{}, {}];

  const requestKey = newKey();
  // the bank accounts of the fund met so far: on the lines there were, and on those chosen since
  const banks = new Set(doc ? doc.banks : first ? [first.id] : []);
  const date = wireDateField(textInput({ name: 'date', value: doc ? formatDisplayDate(doc.date) : startDate(), placeholder: 'dd/mm/yyyy', inputmode: 'numeric', autocomplete: 'off' }));
  const reference = textInput({ name: 'reference', value: doc ? doc.reference : '', maxlength: 50, autocomplete: 'off' });
  const narration = textInput({ name: 'narration', value: doc ? doc.narration : '', maxlength: 200, autocomplete: 'off' });
  const errorBox = h('div');
  const rowsBox = h('div', { className: 'space-y-2' });
  const totals = h('div');
  const rows = [];
  let touched = false;

  const amountInput = (name, value, onInput) => h('input', { name, value: value || '', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', className: cx(INPUT, 'text-right tabular-nums'), onInput });
  function addLine(line = {}) {
    const row = {};
    const small = () => h('span', { className: cx(LABEL, 'desk:sr-only') });
    const labels = { account: small(), debit: small(), credit: small(), memo: small() };
    const changed = () => { touched = true; refresh(); };
    row.account = accountSelect({ value: line.account || null, label: 'Account Code', onPick: (a) => { if (a && a.bank) banks.add(a.id); changed(); } });
    row.debit = amountInput('debit', line.debit, changed);
    row.credit = amountInput('credit', line.credit, changed);
    row.memo = h('input', { name: 'memo', value: line.memo || '', maxlength: '200', autocomplete: 'off', placeholder: 'Remarks', className: INPUT, onInput: () => { touched = true; } });
    const removeText = h('span', { className: 'text-sm desk:hidden', text: 'Remove Line' });
    const remove = h('button', {
      type: 'button', className: 'inline-flex h-control w-10 items-center justify-center rounded-ctl text-muted-foreground hover:bg-error-soft hover:text-destructive focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 phone:col-span-2 phone:h-tap phone:w-full phone:gap-1.5',
      onClick: () => { rows.splice(rows.indexOf(row), 1); row.el.remove(); if (!rows.length) addLine(); touched = true; number(); refresh(); },
    }, [icon('trash-2'), removeText]);
    const cell = (label, control, wide) => h('label', { className: cx('min-w-0', wide && 'phone:col-span-2') }, [label, control]);
    row.el = h('div', { className: cx(COLS, 'items-start rounded-card phone:border phone:border-border/70 phone:p-3'), dataset: { line: '' } }, [
      h('div', { className: 'min-w-0 phone:col-span-2' }, [labels.account, row.account.el]), cell(labels.debit, row.debit), cell(labels.credit, row.credit), cell(labels.memo, row.memo, true), remove,
    ]);
    row.number = (n) => {
      labels.account.textContent = `Account Code, Line ${n}`;
      row.account.input.setAttribute('aria-label', `Account Code, Line ${n}`);
      labels.debit.textContent = 'Debit Amount (₦)';
      row.debit.setAttribute('aria-label', `Debit Amount, Line ${n}`);
      labels.credit.textContent = 'Credit Amount (₦)';
      row.credit.setAttribute('aria-label', `Credit Amount, Line ${n}`);
      labels.memo.textContent = 'Remarks';
      row.memo.setAttribute('aria-label', `Remarks, Line ${n}`);
      remove.setAttribute('aria-label', `Remove Line ${n}`);
    };
    rows.push(row);
    rowsBox.appendChild(row.el);
    return row;
  }
  const number = () => rows.forEach((r, i) => r.number(i + 1));

  function sums() {
    let debit = 0n;
    let credit = 0n;
    let bad = false;
    for (const r of rows) {
      const d = koboOf(r.debit.value);
      const c = koboOf(r.credit.value);
      if (d === null || c === null) bad = true;
      debit += d || 0n;
      credit += c || 0n;
    }
    return { debit, credit, bad, gap: debit > credit ? debit - credit : credit - debit };
  }
  /** What stops it being sent for approval; '' when nothing does. */
  function problem(t) {
    const used = rows.filter((r) => r.account.value() || r.debit.value.trim() || r.credit.value.trim());
    if (t.bad) return 'An amount is not a number. Use digits with at most two decimals.';
    if (used.length < 2) return 'Give at least two lines.';
    if (used.some((r) => !r.account.value())) return 'Choose the account of every line.';
    if (used.some((r) => (koboOf(r.debit.value) > 0n) === (koboOf(r.credit.value) > 0n))) return 'Each line has a debit or a credit, not both and not neither.';
    if (t.gap !== 0n) return `Debit and credit differ by ${formatMoney(fromKobo(t.gap))}: ${t.debit > t.credit ? 'credit' : 'debit'} is short.`;
    if (type !== 'journal' && !used.some((r) => banks.has(r.account.value().id))) return `a ${KINDS[type].toLowerCase()} needs a bank account of ${fund.name} in one of its lines. If no money moved at the bank, enter a journal.`;
    return '';
  }
  function refresh() {
    const t = sums();
    const why = problem(t);
    const cell = (label, kobo, tone) => h('div', { className: 'min-w-0' }, [
      h('div', { className: 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground', text: label }),
      h('div', { className: cx('break-words text-base font-bold tabular-nums', tone), text: formatMoney(fromKobo(kobo)) }),
    ]);
    totals.replaceChildren(
      h('div', { className: 'grid grid-cols-3 gap-3 rounded-card border border-border bg-subtle/70 px-4 py-3' }, [cell('Total Debit', t.debit), cell('Total Credit', t.credit), cell('Difference', t.gap, t.gap === 0n && !t.bad ? 'text-success' : 'text-error')]),
      h('p', { className: cx('mt-2 text-xs', why ? 'text-muted-foreground' : 'text-success'), role: 'status', text: why ? `To send it for approval: ${why}` : 'The document balances and can be sent for approval.' })
    );
    sendBtn.disabled = !!why;
    rows.forEach((r) => ['debit', 'credit'].forEach((k) => {
      const wrong = koboOf(r[k].value) === null;
      r[k].classList.toggle('border-destructive', wrong);
      if (wrong) r[k].setAttribute('aria-invalid', 'true'); else r[k].removeAttribute('aria-invalid');
    }));
    addBtn.disabled = rows.length >= MAX_LINES;
  }

  const addBtn = button({ label: 'Add Item', icon: 'plus', variant: 'outline', onClick: () => { const r = addLine(); number(); refresh(); r.account.input.focus(); } });
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    h('p', { className: 'text-sm text-muted-foreground', text: `${fund.name} · ${openMonth()} is open. ${HELP[type]}` }),
    errorBox,
    // the old form's boxes in its order; the type and the number are given, not typed
    h('div', { className: 'grid grid-cols-4 gap-3 phone:grid-cols-1' }, [
      field({ label: 'Document Type', control: textInput({ value: KINDS[type], disabled: true }) }),
      field({ label: 'Document No', control: textInput({ value: doc ? doc.number : 'Given on saving', disabled: true }) }),
      field({ label: 'Reference No *', control: reference, hint: type === 'payment' ? 'The voucher or cheque number.' : '' }),
      field({ label: 'Document Date *', control: date }),
      field({ label: 'Narration *', control: narration, className: 'col-span-4 phone:col-span-1' }),
    ]),
    h('div', { className: 'space-y-2' }, [h('div', { className: cx(COLS, 'phone:hidden') }, ['Account Code', 'Debit Amount (₦)', 'Credit Amount (₦)', 'Remarks', ''].map((t) => h('div', { className: LABEL, text: t }))), rowsBox]),
    h('div', {}, addBtn),
    totals,
  ]);
  form.addEventListener('input', () => { touched = true; });
  form.addEventListener('submit', (e) => e.preventDefault());

  const dlg = openDialog({ title: 'Document Capture', size: '2xl', body: form, initialFocus: reference, dismissible: false });
  // what was typed is not lost to a stray click: closing asks first
  const leave = async () => {
    if (touched && !(await confirmDialog({ title: 'Close Without Saving', message: 'What you typed is not saved.', confirmLabel: 'Close Without Saving', cancelLabel: 'Go On Typing', danger: true, icon: 'x' }))) return;
    dlg.close();
  };
  dlg.panel.querySelector('button[aria-label="Close"]').addEventListener('click', leave);
  const saveBtn = button({ label: 'Save as Draft', icon: 'check', variant: 'outline', onClick: () => save(false) });
  const sendBtn = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: () => save(true) });
  dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: leave }), saveBtn, sendBtn]);
  lines.forEach((l) => addLine(l));
  number();
  refresh();

  const fail = (message) => { errorBox.replaceChildren(note(message, 'error')); dlg.body.scrollTop = 0; };
  async function save(send) {
    errorBox.replaceChildren();
    const iso = parseDisplayDate(date.value);
    if (!iso) { fail('Give the date as dd/mm/yyyy.'); return; }
    const body = {
      kind: type, date: iso, reference: reference.value, narration: narration.value, send, requestKey, version: doc ? doc.version : undefined,
      lines: rows.map((r) => ({ accountId: (r.account.value() || {}).id, debit: r.debit.value.trim(), credit: r.credit.value.trim(), memo: r.memo.value.trim() })),
    };
    const { done, error } = await attempt([saveBtn, sendBtn], async () => {
      try {
        return (doc ? await api.put(`/api/documents/${doc.id}`, body) : await api.post('/api/documents', body)).data;
      } catch (err) {
        fail(err.message);
        throw err;
      }
    });
    if (error) { refresh(); return; }
    dlg.close();
    toast(send ? `${done.number} sent for approval.` : `${done.number} saved as a draft.`);
    onSaved(done);
  }
}
