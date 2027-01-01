/*
 * One document: what it says, who entered, sent and approved it, its lines, and what may be done with it now.
 *
 *   openDocument(id, { onChange })      onChange runs after anything about it was changed
 *
 * Approving posts it at once and asks who it is first. A posted document is never edited: Document Reversal makes a
 * journal of exactly the opposite lines, which a second person approves. The server checks all of it again.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, parseDisplayDate, wireDateField } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { facts } from '../ui/facts.js';
import { field, textInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { toast } from '../ui/toast.js';
import { getFund, openMonth } from '../shell/fund.js';
import { askReason, attempt, confirmAnd, docPill, documentLines, note, ownNote, plural, signed, today } from './accounts-common.js';
import { openDocumentForm } from './accounts-document-form.js';

const SCREEN = 'accounts.documents';
const OWN = 'You entered this, so another person must approve it.';
/** What Loan Processing posted, and the page it is opened and reversed from. */
const FROM_LOANS = { payment: { says: 'the payment', screen: 'loans.payments', kind: 'payments' }, repayment: { says: 'the repayment', screen: 'loans.repayments', kind: 'receipts' }, refund: { says: 'the refund to', screen: 'loans.payments', kind: 'refunds' } };
const ABOUT = 'This is about your own member record, so another person must approve it.';

export const printDocument = (d) => openPdfPreview({ url: `/api/documents/${d.id}/print`, title: `${d.kindLabel} ${d.number}`, filename: `NAVY-LEDGER_${getFund().code}_${d.number}.pdf` });

export async function openDocument(id, { onChange = () => {} } = {}) {
  let d;
  try {
    d = (await api.get(`/api/documents/${id}`)).data;
  } catch (err) {
    toast(err.message || 'Could not open it.', 'error');
    return;
  }
  // a payroll document says which month it came from: it is reversed there, with every fund of the month
  let from = null;
  if (d.kind === 'payroll' && can('payroll.months')) { try { from = (await api.get(`/api/payroll/documents/${d.id}`)).data; } catch (_) { from = null; } }
  // and an investment's says which investment: it is reversed there, so that the register and the ledger agree
  let investment = null;
  if (d.kind === 'investment' && can('investments.register')) { try { investment = (await api.get(`/api/investments/documents/${d.id}`)).data; } catch (_) { investment = null; } }
  // and a document of the school's says which record it was posted for, when the person may see that record
  let school = null;
  if (d.kind === 'school') { try { school = (await api.get(`/api/school/documents/${d.id}`)).data; } catch (_) { school = null; } }
  // and a claim's says which claim it paid
  let claim = null;
  if (d.kind === 'claim') { try { claim = (await api.get(`/api/claims/documents/${d.id}`)).data; } catch (_) { claim = null; } }
  const dlg = openDialog({ title: `${d.kindLabel} ${d.number}`, size: '2xl' });
  draw();

  function draw() {
    const may = (action) => can(SCREEN, action);
    const loan = d.from && FROM_LOANS[d.from.what];
    const link = (x) => h('button', { type: 'button', className: 'font-semibold underline underline-offset-2', text: x.number, onClick: () => { dlg.close(); openDocument(x.id, { onChange }); } });
    const notes = [
      from && note(['Posted from payroll: ', h('a', { href: `#payroll/months/${from.id}`, className: 'font-semibold underline underline-offset-2', text: from.label, onClick: () => dlg.close() }), '. It is reversed from there, as one payroll month.'], 'info'),
      d.from && note(d.from.what === 'claim' ? 'Posted from a claim that settled a loan. It is reversed with the claim.' : [`Posted from Loan Processing, ${loan.says} ${d.from.label}. It is reversed from there. `, can(loan.screen) ? h('button', { type: 'button', className: 'font-semibold underline underline-offset-2', text: 'Open It', onClick: async () => { const { openPosted } = await import('./loans-posted.js'); dlg.close(); openPosted(loan.kind, { id: d.from.id }, onChange); } }) : ''], 'info'),
      investment && note(['Posted from the Investment Register: ', h('a', { href: `#investments/${investment.id}`, className: 'font-semibold underline underline-offset-2', text: investment.voucher, onClick: () => dlg.close() }), '. It is reversed from there.'], 'info'),
      d.kind === 'closing' && note(['It closed the year ', can('accounts.yearend') ? h('a', { href: '#accounts/year-end', className: 'font-semibold underline underline-offset-2', text: d.date.slice(0, 4), onClick: () => dlg.close() }) : d.date.slice(0, 4), ', taking income and expenses to the Surplus Account. It is never edited or reversed: a correction goes to the open month.'], 'info'),
      school && note(['Posted from the School: ', h('a', { href: `#${school.href}`, className: 'font-semibold underline underline-offset-2', text: school.label, onClick: () => dlg.close() }), '. It is reversed from there.'], 'info'),
      claim && claim.href && note(['Posted from Claim Processing: ', h('a', { href: `#${claim.href}`, className: 'font-semibold underline underline-offset-2', text: claim.label || claim.number, onClick: () => dlg.close() }), '. It is reversed from there.'], 'info'),
      d.status === 'rejected' && note(`Rejected: ${d.rejectReason}`, 'error'),
      d.reverses && note(['Reverses ', link(d.reverses), `. Reason: ${d.reverses.reason}`], 'info'),
      d.status === 'reversed' && d.reversal && note(['Reversed by ', link(d.reversal), '. Both stay in the books.'], 'info'),
      d.status === 'posted' && d.reversal && note([d.reversal.status === 'rejected' ? 'A reversal was rejected and is not discarded yet: ' : 'A reversal is waiting for approval: ', link(d.reversal), '.']),
      d.status === 'waiting' && d.own && ownNote('this document'),
      d.status === 'waiting' && !d.own && d.aboutMe && note(ABOUT),
      d.status === 'waiting' && !d.own && !may('approve') && note('Waiting for someone who may approve.', 'quiet'),
      ['draft', 'rejected'].includes(d.status) && d.difference && note(`Debit and credit differ by ${formatMoney(d.difference.amount)}: ${d.difference.short} is short.`),
      d.bankMissing && note(d.bankMissing),
    ].filter(Boolean);
    const linesBox = h('div', {}, documentLines(d.lines, d));
    const more = d.lines.length < d.lineCount
      ? button({ label: `Show More Lines (${d.lines.length} of ${d.lineCount})`, icon: 'chevron-down', variant: 'outline', onClick: async () => {
        const { done } = await attempt(more, () => api.get(`/api/documents/${d.id}/lines?page=${Math.floor(d.lines.length / 100) + 1}`));
        if (done) { d.lines = [...d.lines, ...done.data]; draw(); }
      } })
      : null;
    dlg.setBody(h('div', { className: 'space-y-4' }, [
      h('div', { className: 'flex flex-wrap items-center gap-2' }, [docPill(d.status), h('span', { className: 'text-sm text-muted-foreground', text: `${d.kindLabel} · ${d.fund} · ${plural(d.lineCount, 'line')}` })]),
      ...notes,
      h('div', { className: 'grid grid-cols-2 gap-x-6 phone:grid-cols-1' }, [
        facts([['Document Type', d.kindLabel], ['Document No', d.number], ['Reference No', d.reference], ['Document Date', formatDisplayDate(d.date)], ['Month', d.month], ['Narration', d.narration]]),
        facts([
          ['Entered By', signed(d.enteredBy, d.enteredAt)], ...(d.changedBy ? [['Last Changed By', signed(d.changedBy, d.changedAt)]] : []), ['Sent for Approval', signed(d.sentBy, d.sentAt)],
          d.status === 'rejected' ? ['Rejected By', signed(d.rejectedBy, d.rejectedAt)] : ['Approved and Posted By', signed(d.approvedBy, d.approvedAt)],
        ]),
      ]),
      linesBox,
      more,
    ]));

    const buttons = [];
    const add = (options) => { const b = button(options); buttons.push(b); return b; };
    if (['draft', 'rejected'].includes(d.status) && may('delete')) add({ label: 'Discard', icon: 'trash-2', variant: 'outline', className: '!text-destructive desk:mr-auto', onClick: discard });
    add({ label: 'Print Voucher', icon: 'printer', variant: 'blue', onClick: () => printDocument(d) });
    if (d.canEdit && may('edit')) add({ label: 'Edit', icon: 'pencil', variant: 'outline', onClick: () => { dlg.close(); openDocumentForm({ document: d, onSaved: onChange }); } });
    if (d.status === 'draft' && may('add')) add({ label: 'Send for Approval', icon: 'check', variant: 'primary', disabled: !d.canSend, onClick: send });
    if (d.status === 'waiting') {
      const stopped = d.own ? OWN : d.aboutMe ? ABOUT : '';
      if (may('approve') && !stopped) add({ label: 'Reject', icon: 'x', variant: 'outline', className: '!text-destructive', onClick: reject });
      if (may('approve') || stopped) add({ label: 'Approve and Post', icon: 'shield-check', variant: 'primary', disabled: !!stopped, attrs: { title: stopped || undefined }, onClick: approve });
    }
    if (d.canReverse && may('add')) add({ label: 'Document Reversal', icon: 'rotate-ccw', variant: 'outline', onClick: () => { dlg.close(); openReversal(d, onChange); } });
    dlg.setFooter(buttons);

    const finish = (message, tone) => { dlg.close(); toast(message, tone); onChange(); };
    const at = { version: d.version };
    async function send() {
      const { done } = await attempt(buttons, () => api.post(`/api/documents/${d.id}/send`, at));
      if (done) finish(`${d.number} sent for approval.`);
    }
    async function discard() {
      if (!(await confirmDialog({ title: 'Discard Document', message: `Discard ${d.number}? It was never posted. Its number is not used again.`, confirmLabel: 'Discard', danger: true }))) return;
      const { error } = await attempt(buttons, () => api.del(`/api/documents/${d.id}`, { body: at }));
      if (!error) finish(`${d.number} discarded.`);
    }
    async function reject() {
      const who = d.enteredBy ? d.enteredBy.name : 'whoever entered it';
      if (await askReason({ title: 'Reject Document', text: `${d.number} goes back to ${who} with your reason. Nothing is posted.`, label: 'Reject', work: (reason) => api.post(`/api/documents/${d.id}/reject`, { ...at, reason }) })) finish(`${d.number} rejected.`, 'info');
    }
    async function approve() {
      const reason = `Approve and post ${d.number}, ${formatMoney(d.amount)}, in ${d.fund}. A posted document cannot be edited.`;
      if (await confirmAnd({ reason, confirmLabel: 'Approve and Post', buttons, work: () => api.post(`/api/documents/${d.id}/approve`, at) })) finish(`${d.number} approved and posted.`);
    }
  }
}

/** The opposite lines, a date in the open month and a reason; sent for approval in one step. */
function openReversal(d, onChange) {
  const date = textInput({ name: 'date', value: startDate(), placeholder: 'dd/mm/yyyy', inputmode: 'numeric', autocomplete: 'off' });
  wireDateField(date);
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    h('p', { className: 'text-sm', text: `A new journal with exactly the opposite lines is made and sent for approval. ${d.number} is not changed; both stay in the books.` }),
    h('div', { className: 'grid grid-cols-4 gap-3 phone:grid-cols-1' }, [
      field({ label: 'Receipt Number', control: textInput({ value: d.number, disabled: true }) }),
      field({ label: 'Date of the Reversal *', control: date, hint: `In the open month, ${openMonth()}.` }),
      field({ label: 'Reason *', control: textInput({ name: 'reason', maxlength: 255 }), className: 'col-span-2 phone:col-span-1' }),
    ]),
    documentLines(d.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })), { debit: d.credit, credit: d.debit }),
    d.lines.length < d.lineCount ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${d.lines.length} of ${d.lineCount} lines are shown; every line is reversed.` }) : null,
  ]);
  const dlg = openDialog({ title: 'Document Reversal', size: '2xl', body: form, initialFocus: '[name="reason"]' });
  const go = button({ label: 'Send Reversal for Approval', icon: 'rotate-ccw', variant: 'primary', onClick: () => submit() });
  dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), go]);
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  async function submit() {
    const reason = form.querySelector('[name="reason"]').value.trim();
    const iso = parseDisplayDate(date.value);
    const errors = {};
    if (!iso || iso.slice(0, 7).replace('-', '') !== getFund().period) errors.date = `Give a date in ${openMonth()}, the open month.`;
    if (!reason) errors.reason = 'Give the reason for the reversal.';
    setFieldErrors(form, errors);
    if (Object.keys(errors).length) return;
    let made = null;
    const sent = await confirmAnd({
      reason: `Send the reversal of ${d.number}, ${formatMoney(d.amount)}, for approval.`, confirmLabel: 'Send Reversal', buttons: [go],
      work: async () => {
        try {
          made = (await api.post(`/api/documents/${d.id}/reverse`, { version: d.version, date: iso, reason })).data;
        } catch (err) {
          clearFieldErrors(form);
          if (err.fields) setFieldErrors(form, err.fields);
          throw err;
        }
      },
    });
    if (!sent) return;
    dlg.close();
    toast(`Reversal ${made.number} sent for approval.`);
    onChange();
  }
}

/** Today when it is in the open month, else the open month's first day: what a new date starts as. */
export function startDate() {
  const { period } = getFund();
  const now = today();
  return formatDisplayDate(now.slice(0, 7).replace('-', '') === period ? now : `${period.slice(0, 4)}-${period.slice(4)}-01`);
}
