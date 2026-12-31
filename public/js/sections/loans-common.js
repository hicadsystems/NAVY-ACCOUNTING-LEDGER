/*
 * What the pages of Loan Processing share: the pills, the way to one loan, the fund filter, what an approval posts, and the
 * dialog an Excel file is loaded in.
 */
import { api, downloadFile } from '../core/api.js';
import { formatDisplayDate, parseDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { parseHash } from '../core/nav.js';
import { navigate, redraw } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { changeFund, getFund } from '../shell/fund.js';
import { amount, attempt, lineTable, mono, note, plural } from './accounts-common.js';
import { fundChoice } from './investments.js';
import { date } from './investments-common.js';

export const BASE = '/api/loans';
export const ALL = 'all';
export const LINK = 'font-semibold underline underline-offset-2';
export const RED = '!text-destructive';
export const TWO = 'grid grid-cols-2 gap-x-4 gap-y-3 phone:grid-cols-1';

/** A pill of what the server calls { label, tone }. */
export const standingPill = ({ label, tone }) => pill(label, tone);
const STATE = { matched: 'success', short: 'warning', missed: 'error', over: 'info', 'not-taken': 'neutral', stopped: 'neutral' };
const STATE_NAME = { matched: 'Matched', short: 'Short', missed: 'Missed', over: 'Over', 'not-taken': 'Not Taken Yet', stopped: 'Stopped' };
export const statePill = (state) => pill(STATE_NAME[state], STATE[state]);

export const two = (a, b) => h('span', { className: 'block' }, [h('span', { className: 'block', text: a }), b ? h('span', { className: 'block text-xs text-muted-foreground', text: b }) : null]);
export const wrap = (text, width = 'min-w-[7rem]') => h('span', { className: `block ${width} whitespace-normal`, text });
/** An amount that may be nothing: 0.00 is said, where `amount` leaves it blank. */
export const figure = (v) => amount(v) || '0.00';

/** Opens a loan; one of another fund is opened in that fund. `tab` is the tab of its page. */
export async function openLoan({ id, fundId }, tab = '') {
  if (fundId && fundId !== getFund().id) await changeFund(fundId, { stay: true });
  if (!fundId || fundId === getFund().id) navigate(`loans/${id}`, tab ? { tab } : null);
}

/**
 * What a page shows, kept in its address, so that Back and a reload bring it back. A list still loading when the person has
 * gone to another page must not write its own address over that page's.
 */
export function keepAddress(outlet, route, shown) {
  if (!outlet.isConnected || parseHash(window.location.hash).path !== route) return;
  const query = new URLSearchParams(Object.entries(shown).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString();
  window.history.replaceState(window.history.state, '', `#${route}${query ? `?${query}` : ''}`);
}

/** The fund filter of a page, and what choosing in it does. now.funds is 'all' or ''. */
export function fundFilter({ mayAll, now, keep, load }) {
  return {
    control: fundChoice(mayAll, now.funds === ALL),
    async change(value) {
      now.funds = value === ALL ? ALL : '';
      keep();
      if (value !== ALL && value !== String(getFund().id)) {
        if (!(await changeFund(Number.parseInt(value, 10), { stay: true }))) redraw(); // the box goes back to the fund in view
        return;
      }
      await load();
    },
  };
}

/** A date box of a filter row, which may be left empty. */
export function dateFilter(key, label, now, again) {
  const box = date(key, label, now[key]);
  box.querySelector('label').textContent = label;
  const input = box.querySelector('input');
  input.addEventListener('change', () => {
    const v = parseDisplayDate(input.value);
    if (v === null) { toast('Write the date as dd/mm/yyyy.', 'error'); return; }
    if (v === now[key]) return;
    now[key] = v;
    again();
  });
  return { node: box, className: 'w-36' };
}

/** Print and Excel of what is shown: url(what) gives the address of each. */
export const printButton = (label, title, url, filename, variant = 'outline') => button({ label, icon: 'printer', variant, onClick: () => openPdfPreview({ url: url(), title, filename: `${filename}.pdf` }) });
export function excelButton(url, filename, label = 'Download Excel') {
  const b = button({ label, icon: 'download', onClick: () => attempt(b, () => downloadFile(url(), `${filename}.xlsx`)) });
  return b;
}

/** What approving will post, as the server worked it out: { lines, date, month, late, problem }. */
export function posting(p) {
  if (p.problem) return note(p.problem, 'error');
  return h('div', { className: 'space-y-2', dataset: { posts: '' } }, [
    h('h3', { className: 'text-sm font-semibold text-brand', text: `What Approval Posts, ${formatDisplayDate(p.date)}` }),
    p.late ? note(`The date on the paper is in a month that is closed, so it is posted on the first day of ${p.month}. The narration says the paper’s date.`) : null,
    lineTable({
      columns: [{ label: 'Account Code', render: (l) => h('span', { className: 'whitespace-nowrap font-mono text-xs', text: l.code }) }, { label: 'Account Name', render: (l) => l.name }, { label: 'Debit (₦)', num: true, render: (l) => amount(l.debit) }, { label: 'Credit (₦)', num: true, render: (l) => amount(l.credit) }],
      rows: p.lines, phone: (l) => ({ title: l.name, subtitle: l.code, amounts: [['Debit', amount(l.debit)], ['Credit', amount(l.credit)]] }),
    }),
  ]);
}

/**
 * An Excel file: chosen, checked, every mistake named with its row, then saved whole or not at all.
 *   kind     { title, url, template: the file's name, about, noun: ['application', 'applications'], columns, extra, warn(result), save(result), saved(data, count) }
 *     extra  { el, read() -> fields sent with the file }, drawn above the button that saves
 *   onSaved()
 */
export function openUpload(kind, onSaved) {
  const formOf = (file, more = {}) => { const f = new FormData(); f.append('file', file); Object.entries(more).forEach(([k, v]) => f.append(k, v)); return f; };
  choose();

  function choose() {
    const input = h('input', { type: 'file', accept: '.xlsx', className: 'sr-only', id: 'loans-file', onChange: () => { if (input.files[0]) check(input.files[0]); } });
    const state = h('span', { className: 'text-sm text-muted-foreground', role: 'status', text: `Excel file in the template’s layout, one ${kind.noun[0]} a row` });
    const zone = h('label', { for: 'loans-file', className: 'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-10 text-center hover:border-brand focus-within:ring-4 focus-within:ring-ring/15' }, [icon('upload', 'icon h-6 w-6 text-brand'), h('b', { className: 'text-sm font-semibold', text: 'Choose a File, or Drop It Here' }), state, input]);
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });
    const template = button({ label: 'Download Template', icon: 'download', onClick: () => attempt(template, () => downloadFile(`${kind.url}/template`, kind.template)) });
    const dlg = openDialog({ title: kind.title, size: 'lg', body: h('div', { className: 'space-y-4' }, [h('p', { className: 'text-sm text-muted-foreground', text: kind.about }), zone]) });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), template]);

    async function check(file) {
      state.textContent = `Checking ${file.name}`;
      const { done, error } = await attempt([], () => api.upload(`${kind.url}/check`, formOf(file)));
      input.value = '';
      if (error) { state.textContent = error.message; return; }
      dlg.close();
      show(file, done.data);
    }
  }

  function show(file, r) {
    const extra = r.ok && kind.extra ? kind.extra(r) : null;
    const dlg = openDialog({
      title: kind.title, size: '2xl',
      body: h('div', { className: 'space-y-4' }, [
        h('p', { className: 'text-sm' }, [h('b', { text: file.name }), ` · ${plural(r.count, 'row')}`]),
        r.ok ? note('No mistakes. Every row will be saved, or none.', 'success') : note(`${plural(r.errorCount, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error'),
        r.ok && kind.warn ? kind.warn(r) : null,
        lineTable({
          columns: [{ label: 'Row', render: (x) => x.row }, ...kind.columns, { label: 'Result', className: 'break-words', render: (x) => (x.wrong.length ? h('span', { className: 'text-error', text: x.wrong.join(' ') }) : x.fails && x.fails.length ? h('span', {}, [pill('Will Not Pass', 'warning'), h('span', { className: 'mt-1 block text-xs text-muted-foreground', text: x.fails.join('; ') })]) : pill('Ready', 'success')) }],
          rows: r.rows, phone: (x) => ({ title: `Row ${x.row} · ${x.name || x.number || 'N/A'}`, subtitle: x.wrong.length ? x.wrong.join(' ') : x.fails && x.fails.length ? `Will not pass: ${x.fails.join('; ')}` : 'Ready', amounts: [['Amount', x.amount]] }),
        }),
        (r.ok ? r.count : r.errorCount) > r.rows.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.rows.length} are shown.` }) : null,
        extra ? extra.el : null,
      ]),
    });
    const save = button({
      label: kind.save(r), icon: 'check', variant: 'primary',
      onClick: async () => {
        const more = extra ? extra.read() : { notPassed: String(r.notPassed) };
        const { done, error } = await attempt(save, () => api.upload(kind.url, formOf(file, more)));
        if (error) { if (extra) extra.refused(error); return; }
        dlg.close();
        if (!done.data.saved) { show(file, done.data); return; } // something changed since the check
        toast(kind.saved(done.data));
        onSaved();
      },
    });
    dlg.setFooter([button({ label: 'Choose Another File', icon: 'upload', onClick: () => { dlg.close(); choose(); } }), r.ok ? save : null].filter(Boolean));
  }
}

export { mono };
