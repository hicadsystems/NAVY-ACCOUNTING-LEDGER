/*
 * What the School's terms, payments, claims and fees share: their pills, the lines an approval would post, what waits for the
 * second person with its two answers, the reversal, and the dialog that takes a file in. The server checks all of it again.
 *
 * `x` is a term, an upload, a claim or a deduction as the server tells it: { version, status, own, aboutMe, enteredBy,
 * enteredAt, posting, month, notPosted, seen, reversalWaits, reversal, document, reversalDocument, refused, can }.
 */
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { pill } from '../ui/pill.js';
import { searchSelect } from '../ui/search-select.js';
import { toast } from '../ui/toast.js';
import { amount, askReason, attempt, confirmAnd, encode, lineTable, note, plural, signed } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { read, send, text, two } from './school-common.js';

export const BASE = '/api/school';
export const LINK = 'font-semibold underline underline-offset-2';
const RED = '!text-destructive';
export const naira = (v) => formatMoney(v, { symbol: false });
/** An amount in a table: a dash when there is nothing. */
export const some = (v) => amount(v) || '-';

const PILLS = {
  draft: ['Being Settled', 'info'], waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'neutral'], aside: ['Set Aside', 'neutral'],
  granted: ['Granted', 'success'], current: ['Present Term', 'success'], past: ['Past', 'neutral'], none: ['Not Received', 'error'], settled: ['Settled', 'success'],
};
/** `own` gives a status another word: a deduction posted is Paid. */
export function paperPill(x, own = {}) {
  if (x.reversalWaits) return pill('Reversal Waiting', 'warning');
  if (x.usedUp) return pill('Used Up', 'neutral');
  const [label, tone] = PILLS[x.status];
  return pill(own[x.status] || label, tone);
}

/** The tab a page opens on: the one it was asked for, by the page before or in the address (#school/payments?tab=defaulters). */
export const tabAsked = (tabs, intent, query, first) => { const asked = (intent && intent.tab) || (query && query.tab); return tabs.some(([k]) => k === asked) ? asked : first; };

/** A dialog that says what will be done, takes a reason and whatever `more` boxes hold, and does it. Resolves true when it was done. */
export function doWithReason({ title, words, more = [], label, work }) {
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [h('p', { className: 'text-sm leading-relaxed' }, words), ...more, text('Reason *', 'reason', '', { maxlength: 255 })]);
  const dlg = openDialog({ title, body: form });
  const go = button({ label, icon: 'check', variant: 'primary', onClick: run });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  async function run() { if (await send(form, go, () => work({ reason: read(form, 'reason') }, form))) dlg.close(true); }
  return dlg.closed.then(Boolean);
}

/** The box that finds a student among all of them, or by `search(q)` among some. */
export function studentSelect({ name = 'studentId', value = null, onPick, search = null, placeholder = 'Registration number or name' } = {}) {
  const shown = (s) => ({ id: s.studentId || s.id, title: `${s.regNumber} · ${s.name}`, sub: [s.school, s.class || s.termLabel, s.status].filter(Boolean).join(' · ') });
  return searchSelect({
    name, label: 'Student', placeholder, onPick, value: value ? shown(value) : null,
    search: async (q) => {
      if (search) return { more: false, rows: (await search(q)).map(shown) };
      const { data } = await api.get(`${BASE}/find?${encode({ q })}`);
      return { more: data.more, rows: data.rows.map(shown) };
    },
  });
}

// ---- what is posted ----

export function postingTable(lines) {
  return lineTable({
    columns: [{ label: 'Account Code', render: (l) => h('span', { className: 'whitespace-nowrap font-mono text-xs', text: l.code }) }, { label: 'Account Name', className: 'break-words', render: (l) => l.name }, { label: 'Debit (₦)', num: true, render: (l) => amount(l.debit) }, { label: 'Credit (₦)', num: true, render: (l) => amount(l.credit) }],
    rows: lines, none: 'No money moves, so nothing is posted.', phone: (l) => ({ title: l.name, subtitle: l.code, amounts: [['Debit', amount(l.debit)], ['Credit', amount(l.credit)]] }),
  });
}
/** The posting an approval makes, or why it cannot be made. */
export function postingBlock(x) {
  if (x.notPosted) return note(x.notPosted, 'error');
  return h('div', { className: 'space-y-2', dataset: { posts: '' } }, [h('h3', { className: 'text-sm font-semibold text-brand', text: `The Posting on Approval${x.month ? `, ${x.month}` : ''}` }), postingTable(x.posting)]);
}
/** The documents it was posted and reversed with, for a list of facts. */
export function documentsOf(x, onChange) {
  const link = (d) => (can('accounts.documents') ? h('button', { type: 'button', className: LINK, text: d.number, onClick: () => openDocument(d.id, { onChange }) }) : h('span', { text: d.number }));
  const parts = [x.document && ['', link(x.document), `, ${formatDisplayDate(x.document.date)}`], x.reversalDocument && ['Reversed by ', link(x.reversalDocument), `, ${formatDisplayDate(x.reversalDocument.date)}`]].filter(Boolean);
  return parts.length ? h('div', { className: 'space-y-0.5' }, parts.map((p) => h('div', {}, p))) : '';
}

// ---- the second person, and the reversal ----

const CHILD = 'This concerns your own child, so another person must approve it.';
/**
 * What waits: { screen, url, title, facts, post: what Confirm It Is You says of it, undo: the same of its reversal, label, onDone }.
 * `extra` stands before the posting. Null when nothing waits.
 */
export function waitingCard(x, { screen, url, title, entered = null, post, undo, reject = 'Nothing is posted. Whoever entered it sees your reason, and enters it again.', extra = null, label = 'Approve and Post', onDone }) {
  const reversal = x.reversalWaits;
  if (!reversal && x.status !== 'waiting') return null;
  const own = reversal ? x.reversal.own : x.own;
  const may = can(screen, 'approve');
  const buttons = [];
  if (may && !own) buttons.push(button({ label: reversal ? 'Refuse the Reversal' : 'Reject', icon: 'x', className: RED, onClick: refuse }));
  if (may) buttons.push(button({ label: reversal ? 'Approve Reversal' : label, icon: 'shield-check', variant: 'primary', disabled: own || !!x.aboutMe || !!x.notPosted, onClick: approve }));
  const by = reversal ? signed(x.reversal.by, x.reversal.at) : signed(x.enteredBy, x.enteredAt);
  async function approve() {
    let answer = null;
    const done = await confirmAnd({ reason: reversal ? undo : post, confirmLabel: reversal ? 'Approve Reversal' : label, buttons, work: async () => { answer = (await api.post(`${url}${reversal ? '/reversal' : ''}/approve`, { version: x.version, seen: x.seen })).data; } });
    if (done) toast(answer.number ? `Approved and posted as ${answer.number}.` : 'Approved.');
    await onDone();
  }
  async function refuse() {
    if (await askReason({ title: reversal ? 'Refuse the Reversal' : `Reject ${title}`, text: reversal ? 'The posting stays as it is.' : reject, label: reversal ? 'Refuse' : 'Reject', work: (reason) => api.post(`${url}${reversal ? '/reversal' : ''}/reject`, { version: x.version, reason }) })) toast(reversal ? 'Reversal refused.' : 'Rejected.', 'info');
    await onDone();
  }
  return h('div', { className: 'mb-4', dataset: { waits: reversal ? 'reversal' : 'approval' } }, card({
    title: `Waiting for Approval: ${reversal ? `Reversal of ${title}` : title}`,
    body: h('div', { className: 'space-y-4' }, [
      own ? note(`You ${reversal ? 'asked for this' : 'entered this, or settled a part of it'}, so another person must approve it.`, 'person') : x.aboutMe ? note(CHILD, 'person') : may ? null : note('Waiting for someone who may approve.', 'quiet'),
      h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm' }, [reversal ? 'Asked for by' : 'Entered by', by]), reversal ? h('p', { className: 'text-sm' }, [h('b', { text: 'Reason: ' }), x.reversal.reason]) : entered,
      reversal ? null : extra,
      reversal ? note(x.notPosted || (x.document ? `The opposite of ${x.document.number} is posted${x.month ? ` in ${x.month}` : ''}, whole. Nothing is deleted.` : 'Nothing was posted, so nothing is posted now.'), x.notPosted ? 'error' : 'quiet') : postingBlock(x),
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null,
    ]),
  }));
}
export const reverseButton = (x, { what, url, onDone, text = '' }) => (x.can.reverse ? button({
  label: 'Reverse', icon: 'rotate-ccw',
  onClick: async () => {
    const said = 'A second person approves the reversal. The opposite posting is then made; nothing is deleted.';
    if (await askReason({ title: `Reverse ${what}`, text: [text, said].filter(Boolean).join(' '), label: 'Send for Approval', work: (reason) => api.post(`${url}/reversal`, { version: x.version, reason }) })) toast('Reversal sent for approval.');
    await onDone();
  },
}) : null);
/** What was answered before: a rejection, a reversal, one refused, and why it is not reversed now. */
export function paperNotes(x, screen) {
  return [
    x.status === 'rejected' ? note(`Rejected by ${x.decidedBy ? x.decidedBy.name : 'someone'}: ${x.rejectReason}`, 'error') : null, x.status === 'aside' ? note(`Set aside by ${x.decidedBy ? x.decidedBy.name : 'someone'}: ${x.rejectReason}`, 'quiet') : null,
    x.status === 'reversed' && x.reversal ? note(`Reversed: ${x.reversal.reason} Asked for by ${x.reversal.by ? x.reversal.by.name : 'someone'}, approved by ${x.reversal.approvedBy ? x.reversal.approvedBy.name : 'someone'}.`, 'quiet') : null,
    x.refused ? note(`A reversal was refused by ${x.refused.by ? x.refused.by.name : 'someone'}: ${x.refused.reason}`, 'quiet') : null, x.can.blocked && can(screen, 'add') ? note(x.can.blocked, 'quiet') : null,
  ].filter(Boolean);
}

// ---- a file ----

/**
 * takeFile({ title, url, template, first, then, columns, fine, said }): a file is chosen, checked whole, and saved or not.
 *   first(form)   the boxes above the file, as nodes; what they hold goes with the file
 *   then(r)       the boxes asked once it is found right, as nodes
 *   columns       of the rows shown, beside Row and Result: [{ label, render, num, text }]; `text(row)` is what a phone card says where render draws
 *   fine(r)       the line above rows with no mistake; `save` names the button
 * Resolves what was saved, or null.
 */
export function takeFile(o) {
  return new Promise((resolve) => { choose(o, resolve, {}); });
}
function formOf(file, values) {
  const f = new FormData();
  Object.entries(values).forEach(([k, v]) => f.append(k, v));
  f.append('file', file); // last, so that the server has the rest when it reads it
  return f;
}
const values = (form) => Object.fromEntries([...form.querySelectorAll('[name]')].map((c) => [c.name, read(form, c.name)]));

function choose(o, resolve, kept) {
  let next = false;
  const input = h('input', { type: 'file', accept: '.xlsx', className: 'sr-only', id: 'school-file', onChange: () => { if (input.files[0]) check(input.files[0]); } });
  const state = h('span', { className: 'text-sm text-muted-foreground', role: 'status', text: 'Excel file in the template’s layout, one student a row' });
  const zone = h('label', { for: 'school-file', className: 'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-8 text-center hover:border-brand focus-within:ring-4 focus-within:ring-ring/15' }, [icon('upload', 'icon h-6 w-6 text-brand'), h('b', { className: 'text-sm font-semibold', text: 'Choose a File, or Drop It Here' }), state, input]);
  zone.addEventListener('dragover', (e) => e.preventDefault());
  zone.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, o.first ? o.first(kept) : []);
  form.addEventListener('submit', (e) => e.preventDefault());
  const template = button({ label: 'Download Template', icon: 'download', onClick: () => attempt(template, () => downloadFile(`${o.url.template}`, `NAVY-LEDGER_${o.template}_template.xlsx`)) });
  const dlg = openDialog({ title: o.title, size: 'lg', body: h('div', { className: 'space-y-4' }, [form, zone, o.about ? note(o.about, 'info') : null]), onClose: () => { if (!next) resolve(null); } });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), template]);

  async function check(file) {
    state.textContent = `Checking ${file.name}`;
    const sent = values(form);
    const r = await send(form, [], () => api.upload(o.url.check, formOf(file, sent)));
    input.value = '';
    if (!r) { state.textContent = 'Nothing was taken in. Put right what is named, and choose the file again.'; return; }
    next = true;
    dlg.close();
    show(o, file, sent, r, resolve);
  }
}

function show(o, file, sent, r, resolve) {
  let end = null;
  let moved = false;
  const wrong = [...r.fileErrors || [], r.errorCount ? `${plural(r.errorCount, 'row')} with mistakes.` : null].filter(Boolean);
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, r.ok && o.then ? o.then(r) : []);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  const dlg = openDialog({
    title: o.title, size: '2xl', onClose: () => { if (!moved) resolve(end); },
    body: h('div', { className: 'space-y-4' }, [
      h('p', { className: 'text-sm' }, [h('b', { text: file.name }), ` · ${plural(r.count, 'row')}${r.total ? ` · ${formatMoney(r.total)}` : ''}`]),
      r.ok ? note(o.fine(r), 'success') : note(`${wrong.join(' ')} Nothing is saved: correct the file and choose it again.`, 'error'), form,
      lineTable({
        columns: [{ label: 'Row', render: (x) => x.row }, { label: 'Student', render: (x) => two(x.name || 'N/A', x.regNumber) }, ...o.columns, { label: 'Result', className: 'break-words', render: (x) => (x.wrong.length ? h('span', { className: 'text-error', text: x.wrong.join(' ') }) : pill('Ready', 'success')) }],
        rows: r.rows, phone: (x) => ({ title: `Row ${x.row} · ${x.name || x.regNumber || 'N/A'}`, subtitle: x.wrong.length ? x.wrong.join(' ') : 'Ready', amounts: o.columns.map((c) => [c.label, (c.text || c.render)(x)]) }),
      }),
      (r.errorCount || r.count) > r.rows.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.rows.length} are shown.` }) : null,
    ]),
  });
  const save = button({ label: o.save(r), icon: 'check', variant: 'primary', onClick: run });
  async function run() {
    if (!r.ok) return;
    const done = await send(form, save, () => api.upload(o.url.save, formOf(file, { ...sent, ...values(form) })));
    if (!done) return;
    if (!done.saved) { moved = true; dlg.close(); show(o, file, sent, done, resolve); return; } // something changed since the check
    end = done;
    dlg.close();
  }
  dlg.setFooter([button({ label: 'Choose Another File', icon: 'upload', onClick: () => { moved = true; dlg.close(); choose(o, resolve, sent); } }), r.ok ? save : null].filter(Boolean));
}
