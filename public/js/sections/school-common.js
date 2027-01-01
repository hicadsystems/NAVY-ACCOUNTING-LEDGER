/*
 * What the School's screens share: what their forms choose from, the pills, and the small parts of a form.
 */
import { api, downloadFile } from '../core/api.js';
import { formatDisplayDate, parseDisplayDate, wireDateField } from '../core/dates.js';
import { cx, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { field, selectInput, setFieldErrors, clearFieldErrors, textInput } from '../ui/field.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pill } from '../ui/pill.js';
import { searchSelect } from '../ui/search-select.js';
import { attempt, encode } from './accounts-common.js';

export const SCHEME = 'Welfare Schools Insurance Scheme';
/** The schools, classes, sessions and lists the forms choose from, read afresh by each page: a school added is there at once. */
export const loadOptions = async () => (await api.get('/api/school/options')).data;

/** The active ones, and the one chosen already whether it is active or not. */
export const usable = (rows, chosen = null) => rows.filter((r) => r.active || r.id === chosen).map((r) => ({ value: r.id, label: r.active ? r.name : `${r.name} (Inactive)` }));
export const statusPill = (s) => pill(s.statusLabel, { active: 'success', on_claim: 'info', left: 'neutral' }[s.status]);
export const orNone = (v) => v || 'N/A';
/** For what the old books may have left blank: sex, age, enrolment date, parental status. */
export const notGiven = (v) => (v === null || v === undefined || v === '' ? 'Not Given' : v);
export const muted = (text) => h('span', { className: 'text-muted-foreground', text });
/** A line with a smaller one under it, for a cell of a list. */
export const two = (top, under) => h('span', { className: 'block min-w-0' }, [h('span', { className: 'block', text: top }), under ? h('span', { className: 'block text-xs font-normal text-muted-foreground', text: under }) : null]);
export const clipped = (text, width = 'max-w-[13rem]') => h('span', { className: cx('block truncate font-normal', width), title: text || undefined, text: orNone(text) });

// ---- forms ----

export const grid = (...items) => h('div', { className: 'grid grid-cols-2 gap-3 phone:grid-cols-1' }, items);
export const text = (label, name, value, { hint = '', optional = false, className = '', ...attrs } = {}) => field({ label, hint, optional, className, control: textInput({ name, value, autocomplete: 'off', ...attrs }) });
export const date = (label, name, iso, more = {}) => field({ label, ...more, control: wireDateField(textInput({ name, value: formatDisplayDate(iso), placeholder: 'dd/mm/yyyy', inputmode: 'numeric', autocomplete: 'off', maxlength: 10 })) });
export const select = (label, name, options, value, { hint = '', placeholder = '-- Select --', ...attrs } = {}) => field({ label, hint, control: selectInput({ name, options, value, placeholder, ...attrs }) });

/** Reads a control by name: a date typed dd/mm/yyyy comes as YYYY-MM-DD, and one that is no date as it was typed. */
export const read = (form, name) => { const c = form.querySelector(`[name="${CSS.escape(name)}"]`); return c ? String(c.value || '').trim() : ''; };
export const readDate = (form, name) => { const raw = read(form, name); const iso = parseDisplayDate(raw); return iso === null ? raw : iso; };

/** Sends a form: its mistakes go beside their boxes, and one with no box of its own is told by attempt(). Answers the data, or null. */
export async function send(form, buttons, work) {
  clearFieldErrors(form);
  const { done, error } = await attempt(buttons, work);
  if (!error) return done.data;
  if (error.fields) setFieldErrors(form, error.fields);
  const first = form.querySelector('[data-has-error], [aria-invalid="true"]');
  if (first) first.scrollIntoView({ block: 'center' });
  return null;
}

/** The box that finds a member of the register, for a parent. */
export function parentSelect({ value = null, onPick } = {}) {
  const titled = (m) => ({ ...m, title: `${m.serviceNumber} · ${m.name}` });
  return searchSelect({
    name: 'memberId', label: 'Member', value: value ? titled(value) : null, placeholder: 'Service number or name', onPick,
    search: async (q) => { const { data } = await api.get(`/api/school/members?${encode({ q })}`); return { more: data.more, rows: data.rows.map((m) => ({ ...titled(m), sub: [m.rank, m.left && 'Left'].filter(Boolean).join(' · ') })) }; },
  });
}
/** The box that finds a civilian parent or guardian already in the list. */
export function personSelect({ name, label, value = null, onPick }) {
  return searchSelect({
    name, label, value: value ? { id: value.id, title: value.name } : null, placeholder: 'Name or phone number', onPick,
    search: async (q) => { const { data } = await api.get(`/api/school/people?${encode({ q })}`); return { more: data.more, rows: data.rows.map((p) => ({ id: p.id, title: p.name, sub: [p.relationship, p.phone].filter(Boolean).join(' · ') })) }; },
  });
}
/** The boxes of a civilian; `prefix` is 'parent.' or 'guardian.' inside the student's form. */
export function personFields(options, person = {}, prefix = '') {
  const n = (k) => prefix + k;
  return grid(
    text('Surname *', n('surname'), person.surname, { maxlength: 100 }), text('Other Names *', n('otherNames'), person.otherNames, { maxlength: 150 }),
    select('Relationship *', n('relationshipId'), usable(options.relationships, person.relationshipId), person.relationshipId), text('Phone Number *', n('phone'), person.phone, { type: 'tel', maxlength: 30 }),
    text('Email', n('email'), person.email, { type: 'email', maxlength: 150, optional: true }), text('Address', n('address'), person.address, { maxlength: 255, optional: true }),
  );
}
export const readPerson = (form, prefix = '') => Object.fromEntries(['surname', 'otherNames', 'relationshipId', 'phone', 'email', 'address'].map((k) => [k, read(form, prefix + k)]));

// ---- paper and Excel ----

export const printButton = (label, title, url, filename) => button({ label, icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: url(), title, filename: `NAVY-LEDGER_${filename}.pdf` }) });
export function excelButton(url, filename) {
  const b = button({ label: 'Export to Excel', icon: 'download', onClick: () => attempt(b, () => downloadFile(url(), `NAVY-LEDGER_${filename}.xlsx`)) });
  return b;
}
