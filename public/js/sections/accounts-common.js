/*
 * What the accounting screens share: a document's types and statuses, amounts in a table, the lines of a document,
 * notes, month lists, the account box, a reason, and the checklists of month-end and year-end.
 */
import { api } from '../core/api.js';
import { formatMoney, formatSided } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { TH } from '../ui/classes.js';
import { pill } from '../ui/pill.js';
import { byline } from '../ui/byline.js';
import { button } from '../ui/button.js';
import { field, selectInput, setFieldError, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { searchSelect } from '../ui/search-select.js';
import { toast } from '../ui/toast.js';
import { confirmIdentity } from '../shell/confirm-identity.js';

export const KINDS = { receipt: 'Receipt', payment: 'Payment', journal: 'Journal', opening: 'Opening Balances', payroll: 'Payroll', investment: 'Investment', closing: 'Year End', school: 'School' };
export const STATUS = {
  draft: ['Draft', 'neutral'], waiting: ['Waiting for Approval', 'warning'], rejected: ['Rejected', 'error'], posted: ['Posted', 'success'], reversed: ['Reversed', 'info'],
};
export const docPill = (status) => pill(...STATUS[status]);
export const activePill = (active) => pill(active ? 'Active' : 'Inactive', active ? 'success' : 'neutral');
export const mono = (text) => h('span', { className: 'font-mono text-xs', text });
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const encode = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString();

/** An amount in a column: blank when there is nothing on that side. */
export const amount = (v) => (v && v !== '0.00' ? formatMoney(v, { symbol: false }) : '');
/** A list column's classes for amounts. */
export const NUM = { className: 'text-right tabular-nums', headClassName: 'text-right' };
export const num = (key, label, render) => ({ key, label, render, ...NUM });
export const sided = (v) => h('span', { className: 'tabular-nums', text: formatSided(v) });

export const signed = (who, on) => (who ? h('span', { className: 'inline-flex flex-wrap items-center gap-x-2' }, [byline(who), h('span', { text: formatDisplayDate(on) })]) : '');

// ---- notes ----

const NOTE = {
  warning: ['bg-warning-soft text-warning', 'triangle-alert'], error: ['bg-error-soft text-error', 'circle-alert'], success: ['bg-success-soft text-success', 'circle-check'],
  info: ['bg-info-soft text-info', 'info'], quiet: ['border border-border bg-subtle text-muted-foreground', 'info'], person: ['bg-warning-soft text-warning', 'users'],
};
/** A line of advice above what it is about. */
export function note(content, tone = 'warning') {
  const [cls, name] = NOTE[tone];
  return h('div', { className: cx('flex items-start gap-2 rounded-card px-4 py-3 text-sm', cls), role: tone === 'error' ? 'alert' : 'note' }, [icon(name, 'icon mt-0.5 flex-none'), h('span', { className: 'min-w-0' }, content)]);
}
export const ownNote = (what) => note(`You entered ${what}, so another person must approve it.`, 'person');

// ---- a table that is not paged: on a phone each row is a card, so nothing scrolls sideways ----

/**
 * columns [{ label, render(row), num }]; foot [node | text, ...] by column; phone(row) -> { title, subtitle, amounts: [[label, text]], action: node }.
 */
export function lineTable({ columns, rows, phone, foot = null, none = 'No lines.' }) {
  const right = 'text-right tabular-nums whitespace-nowrap';
  const body = rows.map((r) => h('tr', { className: 'border-t border-border' }, columns.map((c) => h('td', { className: cx('px-4 py-2 align-top', c.num ? right : c.className) }, c.render(r)))));
  const table = h('div', { className: 'overflow-hidden rounded-card border border-border/70 phone:hidden' }, h('table', { className: 'w-full text-sm' }, [
    h('thead', {}, h('tr', {}, columns.map((c) => h('th', { className: cx(TH, c.num && 'text-right'), scope: 'col', text: c.label })))),
    h('tbody', {}, body.length ? body : h('tr', {}, h('td', { colspan: String(columns.length), className: 'px-4 py-6 text-center text-muted-foreground', text: none }))),
    foot ? h('tfoot', {}, h('tr', { className: 'border-t-2 border-border bg-subtle/70 font-semibold' }, foot.map((v, i) => h('td', { className: cx('px-4 py-2', columns[i].num && right) }, v)))) : null,
  ]));
  const pair = (k, v, cls) => h('div', { className: 'flex justify-between gap-3' }, [h('dt', { className: cls, text: k }), h('dd', { className: 'font-medium tabular-nums', text: v })]);
  const cards = h('div', { className: 'space-y-2 desk:hidden' }, [
    ...rows.map((r) => {
      const c = phone(r);
      return h('div', { className: 'rounded-card border border-border/70 p-3' }, [
        h('div', { className: 'break-words text-sm font-semibold' }, c.title),
        c.subtitle ? h('div', { className: 'break-words text-xs text-muted-foreground' }, c.subtitle) : null,
        h('dl', { className: 'mt-1.5 text-sm' }, (c.amounts || []).filter(([, v]) => v).map(([k, v]) => pair(k, v, 'text-muted-foreground'))),
        c.action ? h('div', { className: 'mt-2 flex flex-wrap justify-end gap-2' }, c.action) : null,
      ]);
    }),
    rows.length ? null : h('div', { className: 'rounded-card border border-border/70 px-4 py-6 text-center text-sm text-muted-foreground', text: none }),
    foot ? h('dl', { className: 'rounded-card bg-subtle/70 p-3 text-sm font-semibold' }, columns.map((c, i) => (c.num && foot[i] ? pair(`Total ${c.label}`, foot[i]) : null))) : null,
  ]);
  return h('div', {}, [table, cards]);
}

/**
 * The lines of a document, under the old form's column names. `total` is { debit, credit }. `opening: true` is the
 * Open Balance's own table: the code, its description and the two sides, no remarks. `action(line)` is a button on a line, or null.
 */
export const documentLines = (lines, total, { opening = false, action = null } = {}) => lineTable({
  columns: [
    { label: opening ? 'Code' : 'Account Code', render: (l) => h('span', { className: 'whitespace-nowrap font-mono text-xs', text: l.code }) },
    { label: opening ? 'Description' : 'Account Name', render: (l) => h('span', { className: 'font-medium', text: l.name }) },
    { label: opening ? 'Debit (₦)' : 'Debit Amount (₦)', num: true, render: (l) => amount(l.debit) },
    { label: opening ? 'Credit (₦)' : 'Credit Amount (₦)', num: true, render: (l) => amount(l.credit) },
    ...(opening ? [] : [{ label: 'Remarks', render: (l) => l.memo, className: 'max-w-[12rem] break-words' }]),
    ...(action ? [{ label: '', render: action, className: 'w-px whitespace-nowrap text-right' }] : []),
  ],
  rows: lines,
  foot: ['Total', '', formatMoney(total.debit, { symbol: false }), formatMoney(total.credit, { symbol: false }), ...(opening ? [] : ['']), ...(action ? [''] : [])],
  phone: (l) => ({ title: l.name, subtitle: [l.code, l.memo].filter(Boolean).join(' · '), amounts: [['Debit', amount(l.debit)], ['Credit', amount(l.credit)]], action: action ? action(l) : null }),
});

// ---- a page's own filters, each with its label above ----

/** controls: [{ name, label, options, value, className } | { node, className }]. onChange(name, value). */
/** On the box round a select that always has a value: no button to clear it. */
export const NO_CLEAR = '[&_.custom-dropdown-clear]:!hidden';
export function filterRow(controls, onChange) {
  const el = h('div', { className: 'mb-4 flex flex-wrap items-end gap-3 rounded-card border border-border/60 bg-card/75 p-3 shadow-card backdrop-blur-md' }, controls.map((c) => h('div', { className: cx('min-w-0 phone:w-full', NO_CLEAR, c.className || 'w-52') },
    c.node || field({ label: c.label, control: selectInput({ name: c.name, options: c.options, value: c.value, placeholder: null }) }))));
  const last = Object.fromEntries(controls.filter((c) => c.name).map((c) => [c.name, String(c.value)]));
  el.addEventListener('change', (e) => {
    const name = e.target.getAttribute && e.target.getAttribute('name');
    if (!e.target.value || !(name in last) || last[name] === String(e.target.value)) return;
    last[name] = String(e.target.value);
    onChange(name, last[name]);
  });
  return el;
}
export const monthOptions = (months) => months.map((m) => ({ value: m.code, label: m.label }));

/** The account box: any account of the fund in view. `usable` leaves out the inactive ones. */
export function accountSelect({ name = 'account', value = null, usable = true, label = 'Account', url = '/api/documents/accounts', onPick } = {}) {
  return searchSelect({
    name, label, value: value ? { id: value.id, title: `${value.code} · ${value.name}` } : null, placeholder: 'Account number or name', onPick,
    search: async (q) => {
      const { data } = await api.get(`${url}?${encode({ q, usable: usable ? '1' : '' })}`);
      return { more: data.more, rows: data.rows.map((a) => ({ id: a.id, code: a.code, name: a.name, bank: a.bank, title: `${a.code} · ${a.name}`, sub: a.active ? '' : 'Inactive' })) };
    },
  });
}

// ---- saying why, and confirming who it is ----

/** Runs a server call from a dialog's button: the button waits, and a refusal is told and leaves the dialog open. */
export async function attempt(buttons, work) {
  const all = [buttons].flat().filter((b) => b && !b.disabled); // one that was off stays off
  all.forEach((b) => { b.disabled = true; });
  try {
    return { done: await work() };
  } catch (err) {
    toast(err.message || 'It could not be done.', 'error');
    return { error: err };
  } finally {
    all.forEach((b) => { b.disabled = false; });
  }
}

/** Asks for a reason, then runs work(reason). Resolves true when it was done. */
export function askReason({ title, text, label, work }) {
  const area = h('textarea', { name: 'reason', rows: '3', maxlength: '255', className: 'w-full rounded-ctl border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:border-ring focus:outline-none focus:ring-4 focus:ring-ring/15' });
  const form = h('form', { className: 'space-y-4', novalidate: true }, [h('p', { className: 'text-sm leading-relaxed', text }), field({ label: 'Reason', control: area })]);
  const dlg = openDialog({ title, size: 'sm', body: form, initialFocus: area });
  const go = button({ label, icon: 'x', variant: 'danger', onClick: () => run() });
  dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), go]);
  async function run() {
    clearFieldErrors(form);
    if (!area.value.trim()) { setFieldError(form, 'reason', 'Give the reason.'); area.focus(); return; }
    const { error } = await attempt(go, () => work(area.value.trim()));
    if (!error) dlg.close(true);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  return dlg.closed.then(Boolean);
}

/** Confirm It Is You, saying what is about to be done, then the work. Resolves true when it was done. */
export async function confirmAnd({ reason, confirmLabel, work, buttons = [] }) {
  if (!(await confirmIdentity({ reason, confirmLabel }))) return false;
  return !(await attempt(buttons, work)).error;
}

// ---- the checklists ----

/** One check: done, or how many stand in the way, with a link to where they are put right. */
export function checkRow(c) {
  const ok = c.count === 0;
  const inner = [
    h('span', { className: cx('flex h-8 w-8 flex-none items-center justify-center rounded-full', ok ? 'bg-success-soft text-success' : 'bg-error-soft text-error') }, icon(ok ? 'check' : 'x')),
    h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: ok ? c.title : c.says || `${c.title}: ${c.count}` }), h('span', { className: 'block text-xs text-muted-foreground', text: ok ? 'Nothing to do.' : c.detail })]),
    pill(ok ? 'Done' : 'Blocks Closing', ok ? 'success' : 'error'),
  ];
  const cls = 'flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0';
  return !ok && c.href ? h('a', { href: `#${c.href}`, className: cx(cls, 'hover:bg-subtle') }, inner) : h('div', { className: cls }, inner);
}

/** Tiles in a row: four or three to a wide page, one under another on a phone. */
export const tileRow = (tiles) => h('div', { className: cx('mb-4 grid gap-3 phone:grid-cols-1', tiles.length === 2 ? 'grid-cols-2' : tiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2 xl:grid-cols-4') }, tiles);

export const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
