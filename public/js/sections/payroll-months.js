/*
 * Payroll Months (#payroll/months): what payroll has for a month, class by class for each source, and where each stands:
 * not published, ready to take in, being checked, waiting for approval, posted, or changed by payroll since.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { confirmDialog } from '../ui/confirm.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { openDialog } from '../ui/dialog.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { toast } from '../ui/toast.js';
import { filterRow, monthOptions, note, plural, tileRow } from './accounts-common.js';
import { stamp } from './admin-common.js';
import { MONTHS, statePills, sum, whileWaiting } from './payroll-common.js';

const COLUMNS = 'grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2fr)]';
const HEAD = 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground';
const CELL = 'block w-full min-w-0 rounded-ctl border border-border/70 px-3 py-2.5 text-left';
const QUIET = ['none', 'not-looked'];

export async function mountPayrollMonths(outlet, { query = {} }) {
  let r;
  let month = query.month || '';
  const body = h('div');
  const look = button({ label: 'Look at Payroll', icon: 'refresh-cw', variant: 'primary', onClick: lookAt });
  const compare = button({ label: 'Compare With Payroll', icon: 'list-checks', onClick: compareAll });
  const may = can(MONTHS, 'add');
  r = await read();
  const head = h('div');
  const months = filterRow([{ name: 'month', label: 'Month', options: monthOptions(r.months), value: r.period }], (_name, value) => { month = value; load(); });
  outlet.replaceChildren(head, months, body);
  draw();

  async function read() { return (await api.get(`/api/payroll/months${month ? `?month=${encodeURIComponent(month)}` : ''}`)).data; }
  async function load() {
    try { r = await read(); } catch (err) { toast(err.message || 'Could not load the month.', 'error'); return; }
    month = r.period;
    window.history.replaceState(null, '', `#payroll/months?month=${r.period}`);
    draw();
  }

  function draw() {
    [look, compare].forEach((b) => { b.disabled = !r.isSetUp; });
    head.replaceChildren(pageHeader({ title: 'Payroll Months', subtitle: `What payroll has published for ${r.label}, and where each stands`, actions: may ? [compare, look] : null }));
    const tile = (label, n, icon_, tone, sub = '') => statTile({ label, value: String(n), icon: icon_, tone, sub });
    body.replaceChildren(h('div', { className: 'space-y-4', dataset: { month: r.period } }, [
      r.isSetUp ? null : note('The payroll connection is not set up on this server, so no month can be taken in.', 'error'),
      r.counts.changed ? note(`Payroll changed or withdrew ${plural(r.counts.changed, 'month')} after it was taken in. Open it to see the difference.`, 'error') : null,
      tileRow([
        tile('Ready to Take In', r.counts.ready, 'download', 'secondary'), tile('Being Checked', r.counts.checking, 'eye', 'destructive', `${r.counts.waiting} waiting for approval`),
        tile('Posted', r.counts.posted, 'check', 'brand'), tile('Changed by Payroll', r.counts.changed, 'triangle-alert', 'primary'),
      ]),
      h('div', { className: `${CARD} overflow-hidden`, dataset: { grid: '' } }, r.rows.length ? [
        h('div', { className: cx('grid gap-3 border-b border-border bg-subtle/70 px-4 py-2.5 phone:hidden', COLUMNS) }, ['Class', ...Object.values(r.sources)].map((text) => h('div', { className: HEAD, text }))),
        ...r.rows.map((row) => h('div', { className: cx('grid items-stretch gap-3 border-t border-border px-4 py-3 first:border-t-0 phone:grid-cols-1 phone:gap-2', COLUMNS), dataset: { class: row.classCode } }, [h('h3', { className: 'self-center text-sm font-semibold', text: row.className }), ...row.cells.map((c) => cell(row, c))])),
      ] : emptyState({ icon: 'refresh-cw', title: 'No Class Is Known Yet', text: may ? 'Look at payroll to see its classes and what it has published.' : 'Payroll has not been looked at yet.' })),
      h('p', { className: 'text-xs text-muted-foreground', dataset: { looked: '' }, text: r.lookedAt ? `Payroll was last looked at for ${r.label} on ${stamp(r.lookedAt)}. It is looked at every day.` : `Payroll has not been looked at for ${r.label}.` }),
      note('A month posts for every fund its lines belong to, once for each payroll source, class and month.', 'quiet'),
    ]));
  }

  function cell(row, c) {
    const of = h('span', { className: cx(HEAD, 'mb-1 block desk:sr-only'), text: r.sources[c.source] });
    const data = { dataset: { source: c.source, state: c.state } };
    const pills = h('span', { className: 'flex flex-wrap items-center gap-2' }, statePills({ ...c, state: c.state }));
    const words = h('span', { className: 'mt-1 block text-xs text-muted-foreground', text: c.lines === null ? c.reason || 'Payroll has not published this month.' : `${plural(c.lines, 'line')} · ${sum(c.total)}` });
    if (QUIET.includes(c.state)) return h('div', { className: 'min-w-0 rounded-ctl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground', ...data }, [of, pills, c.state === 'none' ? null : words]);
    if (c.id) return h('a', { href: `#payroll/months/${c.id}`, className: cx(CELL, 'hover:bg-subtle'), ...data }, [of, pills, words]);
    if (c.state !== 'ready') return h('div', { className: CELL, ...data }, [of, pills, words]);
    return h('button', { type: 'button', className: cx(CELL, 'hover:bg-subtle'), onClick: () => ready(row, c), ...data }, [of, pills, words, h('span', { className: 'mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-secondary' }, [icon('download'), may ? 'Take In' : 'Look'])]);
  }

  // ---- taking a month in ----

  async function ready(row, c) {
    const name = `${r.sources[c.source]}, ${row.className}, ${r.label}`;
    const known = facts([['Month', name], ['Published', formatDisplayDate(String(c.publishedAt).slice(0, 10))], ['Lines', String(c.lines)], ['Total', sum(c.total)]]);
    if (!may) {
      const dlg = openDialog({ title: 'Ready to Take In', size: 'sm', body: known });
      dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
      return;
    }
    const sure = await confirmDialog({ title: 'Take In Payroll Month', confirmLabel: 'Take In', icon: 'download', message: h('div', { className: 'space-y-3' }, [h('p', { className: 'text-sm leading-relaxed', text: `Read ${name} from payroll? Nothing is posted until it has been checked and approved.` }), known]) });
    if (!sure) return;
    const { done } = await whileWaiting({ title: 'Taking In', text: `Reading ${plural(c.lines, 'line')} from payroll and matching them. A large class takes up to a minute.`, work: () => api.post('/api/payroll/months', { classCode: row.classCode, source: c.source, period: r.period }), buttons: [look, compare] });
    if (!done) { await load(); return; }
    toast(done.data.repeated ? `${name} was taken in already.` : `${name} taken in.`, done.data.repeated ? 'info' : 'success');
    navigate(`payroll/months/${done.data.id}`);
  }

  async function lookAt() {
    const { done } = await whileWaiting({ title: 'Looking at Payroll', text: `Asking payroll what it has for ${r.label}.`, work: () => api.post('/api/payroll/look', { period: r.period }), buttons: [look, compare] });
    if (done) toast(done.data.ready ? `${plural(done.data.ready, 'month')} ready in payroll for ${r.label}.` : `Payroll has published nothing for ${r.label}.`, done.data.ready ? 'success' : 'info');
    await load();
  }

  async function compareAll() {
    const { done } = await whileWaiting({ title: 'Comparing With Payroll', text: 'Reading payroll again and comparing every month that was taken in.', work: () => api.post('/api/payroll/compare'), buttons: [look, compare] });
    if (done) toast(...compared(done.data));
    await load();
  }
}

/** What a comparison found, as it is told. */
export function compared({ months, changed, withdrawn, unknown, reasons }) {
  if (!months) return ['No month has been taken in, so there is nothing to compare.', 'info'];
  if (changed || withdrawn) return [`${plural(months, 'month')} compared: ${changed} changed and ${withdrawn} withdrawn by payroll.`, 'error'];
  if (unknown) return [`${plural(unknown, 'month')} could not be compared. ${reasons[0] || ''}`, 'error'];
  return [`${plural(months, 'month')} compared. Nothing changed in payroll.`, 'success'];
}
