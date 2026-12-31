/*
 * Payroll Months (#payroll/months): what payroll has for a month, one box for each class, and where each stands: not published,
 * ready to take in, being checked, waiting for approval, posted, or changed by payroll since. A box says what is for the ledger, and how
 * much of it comes from the Navy and how much from IPPIS.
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
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { toast } from '../ui/toast.js';
import { filterRow, monthOptions, note, plural, tileRow } from './accounts-common.js';
import { stamp } from './admin-common.js';
import { MONTHS, parts, statePills, sum, whileWaiting } from './payroll-common.js';

const CELL = 'flex h-full w-full min-w-0 flex-col gap-1.5 rounded-card border border-border/70 bg-card px-4 py-3 text-left';
const QUIET = ['none', 'not-looked'];

export async function mountPayrollMonths(outlet, { query = {} }) {
  let r;
  let month = query.month || '';
  const body = h('div');
  const look = button({ label: 'Look at Payroll', icon: 'refresh-cw', variant: 'primary', onClick: lookAt });
  const compare = button({ label: 'Compare With Payroll', icon: 'list-checks', onClick: compareAll });
  const print = button({ label: 'Print List', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: `/api/payroll/months/print?month=${r.period}`, title: `Payroll Months, ${r.label}`, filename: `NAVY-LEDGER_payroll-months_${r.period}.pdf` }) });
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
    head.replaceChildren(pageHeader({ title: 'Payroll Months', subtitle: `What payroll has published for ${r.label}, and where each stands`, actions: may ? [print, compare, look] : [print] }));
    const tile = (label, n, icon_, tone, sub = '') => statTile({ label, value: String(n), icon: icon_, tone, sub });
    body.replaceChildren(h('div', { className: 'space-y-4', dataset: { month: r.period } }, [
      r.isSetUp ? null : note('The payroll connection is not set up on this server, so no month can be taken in.', 'error'),
      r.counts.changed ? note(`Payroll changed or withdrew ${plural(r.counts.changed, 'month')} after it was taken in. Open it to see the difference.`, 'error') : null,
      tileRow([
        tile('Ready to Take In', r.counts.ready, 'download', 'secondary'), tile('Being Checked', r.counts.checking, 'eye', 'destructive', `${r.counts.waiting} waiting for approval`),
        tile('Posted', r.counts.posted, 'check', 'brand'), tile('Changed by Payroll', r.counts.changed, 'triangle-alert', 'primary'),
      ]),
      ...(r.rows.length ? [
        r.rows.every((c) => c.state === 'not-looked') ? notLooked() : null,
        h('div', { className: 'grid grid-cols-2 gap-3 xl:grid-cols-3 phone:grid-cols-1', dataset: { grid: '' } }, r.rows.map(box)),
      ] : [h('div', { className: `${CARD} overflow-hidden` }, [
        emptyState({ icon: 'refresh-cw', title: 'No Class Is Known Yet', text: may ? 'Look at payroll to see its classes and what it has published.' : 'Payroll has not been looked at yet.' }),
        may && r.isSetUp ? h('div', { className: 'flex justify-center pb-8' }, lookButton()) : null,
      ])]),
      h('p', { className: 'text-xs text-muted-foreground', dataset: { looked: '' }, text: r.lookedAt ? `Payroll was last looked at for ${r.label} on ${stamp(r.lookedAt)}. It is looked at every day.` : `Payroll has not been looked at for ${r.label}.` }),
      note('A month posts for every fund its lines belong to, once for each class and month.', 'quiet'),
    ]));
  }

  function lookButton() { return button({ label: 'Look at Payroll', icon: 'refresh-cw', variant: 'primary', onClick: lookAt }); }

  /** Before anybody has looked at the month: said once, over the boxes, with what to do about it. */
  function notLooked() {
    return h('div', { className: `${CARD} flex flex-wrap items-center justify-between gap-3 p-4`, dataset: { notLooked: '' } }, [
      h('p', { className: 'min-w-0 text-sm', text: `Payroll has not been looked at for ${r.label} yet, so what it has is not known.` }), may && r.isSetUp ? lookButton() : null,
    ]);
  }

  function box(c) {
    const quiet = QUIET.includes(c.state);
    const data = { dataset: { class: c.classCode, state: c.state } };
    const old = c.old && c.old.length > 1;
    const inside = [
      h('span', { className: 'flex w-full flex-wrap items-center justify-between gap-2' }, [h('span', { className: cx('text-sm font-semibold', quiet && 'text-muted-foreground'), role: 'heading', 'aria-level': '3', text: c.className }), c.state === 'not-looked' ? null : h('span', { className: 'flex flex-wrap items-center gap-2' }, statePills(c))]),
      c.total === null ? null : h('span', { className: 'block break-words text-xl font-bold tabular-nums', dataset: { total: '' }, text: sum(c.total) }),
      c.total === null ? null : h('span', { className: 'block text-xs text-muted-foreground', dataset: { parts: '' }, text: parts(c) }),
      c.noIppis ? h('span', { className: 'block text-xs font-semibold text-warning', text: c.id ? 'Taken in without IPPIS lines' : 'No IPPIS lines yet' }) : null,
      quiet ? null : h('span', { className: 'block text-xs text-muted-foreground', text: c.lines === null ? c.reason || 'Payroll has not published this month.' : `${plural(c.lines, 'line')} in payroll` }),
    ];
    if (quiet) return h('div', { className: 'flex min-w-0 flex-col justify-center rounded-card border border-dashed border-border px-4 py-3', ...data }, inside);
    // two months of before 30/12/2026, when the Navy's lines and the IPPIS lines were taken in apart: each is opened by its own name
    if (old) return h('div', { className: CELL, ...data }, [...inside, h('span', { className: 'flex flex-wrap gap-x-4 gap-y-1 text-sm' }, c.old.map((m) => h('a', { href: `#payroll/months/${m.id}`, className: 'font-semibold text-secondary hover:underline phone:inline-flex phone:h-tap phone:items-center', text: `${m.name}, ${sum(m.total)}` })))]);
    if (c.id) return h('a', { href: `#payroll/months/${c.id}`, className: cx(CELL, 'hover:bg-subtle'), ...data }, inside);
    if (c.state !== 'ready') return h('div', { className: CELL, ...data }, inside);
    return h('button', { type: 'button', className: cx(CELL, 'hover:bg-subtle'), onClick: () => ready(c), ...data }, [...inside, h('span', { className: 'mt-auto inline-flex items-center gap-1 text-sm font-semibold text-secondary' }, [icon('download'), may ? 'Take In' : 'Look'])]);
  }

  // ---- taking a month in ----

  async function ready(c) {
    const name = `${c.className}, ${r.label}`;
    const known = facts([['Month', name], ['Published', formatDisplayDate(String(c.publishedAt).slice(0, 10))], ['Lines', String(c.lines)], ['For the Ledger', sum(c.total)], ['From the Navy', sum(c.navy)], ['From IPPIS', c.noIppis ? 'No lines yet' : sum(c.ippis)]]);
    if (!may) {
      const dlg = openDialog({ title: 'Ready to Take In', size: 'sm', body: known });
      dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
      return;
    }
    const without = c.noIppis ? note(`No IPPIS lines for ${r.label} yet. What comes from IPPIS is not in this month until they come. Wait for them, or take the month in now and add them later.`) : null;
    const sure = await confirmDialog({ title: 'Take In Payroll Month', confirmLabel: without ? 'Take In Without IPPIS' : 'Take In', cancelLabel: without ? 'Wait' : 'Cancel', icon: 'download', message: h('div', { className: 'space-y-3' }, [h('p', { className: 'text-sm leading-relaxed', text: `Read ${name} from payroll? Nothing is posted until it has been checked and approved.` }), without, known]) });
    if (!sure) return;
    const take = (withoutIppis) => whileWaiting({ title: 'Taking In', text: `Reading ${plural(c.lines, 'line')} from payroll and matching them. A large class takes up to a minute.`, work: () => api.post('/api/payroll/months', { classCode: c.classCode, period: r.period, withoutIppis }).catch((err) => { if (err.code !== 'NO_IPPIS') throw err; return { none: err.message }; }), buttons: [look, compare] });
    let { done } = await take(c.noIppis);
    // payroll had IPPIS lines when it was looked at and has none now
    if (done && done.none) ({ done } = await confirmDialog({ title: 'No IPPIS Lines', message: done.none, confirmLabel: 'Take In Without IPPIS', cancelLabel: 'Wait' }) ? await take(true) : {});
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
