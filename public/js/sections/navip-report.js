/*
 * Navip Report (#navip/schedule): the payment schedule of the NAVIP beneficiaries of one batch, or of the records entered between two
 * dates (Navip Claim Report By Date), a row for each record with what it comes to; with its totals, on paper and in Excel. The server
 * works each out once.
 *   ?by=batch|date&batch=&from=&to=     (all optional) keeps what is shown
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { emptyState } from '../ui/empty-state.js';
import { field, textInput } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { encode, filterRow, mono, note, num, plural, today } from './accounts-common.js';
import { dateFilter, excelButton, figure, keepAddress, printButton } from './loans-common.js';
import { BASE, openNavip, scheduleText, unworked } from './navip-common.js';

const TABS = [['batch', 'By Batch'], ['date', 'Claim Report By Date']];
const TITLE = 'Schedule of Payment for NAVIP Beneficiaries';
const wrapped = (text, width) => h('span', { className: `block ${width} whitespace-normal`, text: text || 'N/A' });

export async function mountNavipReport(outlet, { info, query = {}, intent = null }) {
  const wanted = (intent && intent.tab) || query.by;
  const year = today().slice(0, 4);
  const now = { by: TABS.some(([k]) => k === wanted) ? wanted : 'batch', batch: query.batch || '', from: query.from || `${year}-01-01`, to: query.to || today() };
  let left = false;
  let asked = 0;
  // the batches, where the person may read the records; otherwise the batch is typed
  let batches = null;
  if (can('navip.records')) {
    try { batches = ((await api.get(`${BASE}?page=1`)).meta.batches || []).map((b) => b.batch); } catch (_) { batches = null; }
  }
  if (!now.batch && batches && batches.length) [now.batch] = batches;
  const actions = h('span', { className: 'contents' });
  const filters = h('div');
  const body = h('div', { dataset: { navipReport: '' } });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.by, onChange: (key) => { now.by = key; show(); } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'The payment schedule of a batch, or of the records entered between two dates', actions: [actions] }), tabs.el, filters, body);
  await show();
  return () => { left = true; };

  function asked_() { return now.by === 'batch' ? { batch: now.batch } : { from: now.from, to: now.to }; }
  function url(what = '') { return `${BASE}/report${what}?${encode(asked_())}`; }
  function keep() { keepAddress(outlet, 'navip/schedule', { by: now.by === 'batch' ? '' : 'date', ...asked_() }); }

  async function show() {
    keep();
    const mine = asked += 1;
    drawFilters();
    if (now.by === 'batch' && !now.batch) {
      actions.replaceChildren();
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'file-text', title: batches && !batches.length ? 'No Navip Records' : 'Choose a Batch', text: batches && !batches.length ? 'A batch is named when a member’s record is entered.' : 'The schedule of that batch is shown here.' })));
      return;
    }
    let first;
    try { first = await api.get(`${url()}&page=1`); } catch (err) {
      if (mine !== asked || left) return;
      actions.replaceChildren();
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'chart-column', title: 'Nothing to Show', text: err.message })));
      return;
    }
    if (mine !== asked || left) return;
    const { meta } = first;
    const count = meta.total;
    const name = now.by === 'batch' ? `NAVY-LEDGER_navip-schedule_${now.batch}`.replace(/[^A-Za-z0-9_-]+/g, '-') : `NAVY-LEDGER_navip-schedule_${now.from}_${now.to}`;
    actions.replaceChildren(...(count ? [excelButton(() => url('/excel'), name, 'Excel'), printButton('Print', TITLE, () => url('/print'), name, 'blue')] : []));
    let page1 = first;
    const tb = toolbar({ search: null, noun: ['record', 'records'] });
    const lv = listView({
      columns: columns(),
      load: async ({ page }) => { if (page1 && page === 1) { const r = page1; page1 = null; return r; } return api.get(`${url()}&page=${page}`); },
      onPick: can('navip.records') ? (r) => openNavip(r.memberId) : null, rowKey: (r) => r.memberId,
      card: { title: (r) => r.beneficiary, subtitle: (r) => `${scheduleText(r)} · ${r.serviceNumber} · ${[r.bank, r.accountNumber].filter(Boolean).join(' ') || 'No bank'}`, body: (r) => r.problem || r.remark },
      empty: { icon: 'file-text', title: 'Nothing to Schedule', text: now.by === 'batch' ? 'No record is in this batch.' : 'No record was entered between these dates.' },
      onLoaded: ({ error }) => { if (!error) tb.setCount(count); },
    });
    const t = meta.totals;
    const totals = count ? h('div', { className: 'mt-3 space-y-1 rounded-card bg-subtle/70 px-4 py-3 text-sm', dataset: { totals: t.total } }, [
      h('div', { className: 'flex flex-wrap justify-between gap-3 text-muted-foreground' }, [h('span', { text: 'Premiums' }), h('span', { className: 'tabular-nums', text: formatMoney(t.sum) })]),
      h('div', { className: 'flex flex-wrap justify-between gap-3 text-muted-foreground' }, [h('span', { text: 'Addition' }), h('span', { className: 'tabular-nums', text: formatMoney(t.addition) })]),
      h('div', { className: 'flex flex-wrap justify-between gap-3 font-semibold' }, [h('span', { text: `Total of ${plural(count, 'record')}` }), h('span', { className: 'tabular-nums', text: formatMoney(t.total) })]),
    ]) : null;
    body.replaceChildren(...[
      h('h2', { className: 'mb-2 text-sm font-semibold text-brand', text: now.by === 'batch' ? `${TITLE}, Batch ${now.batch}` : TITLE }),
      meta.unworked ? h('div', { className: 'mb-3' }, note(`${plural(meta.unworked, 'record is', 'records are')} not worked out, so ${meta.unworked === 1 ? 'it adds' : 'they add'} nothing to the total. Each says why.`)) : null,
      tb.el, lv.el, totals,
    ].filter(Boolean));
  }

  function columns() {
    return [
      { key: 'rankCode', label: 'Rank', render: (r) => r.rankCode || 'N/A' },
      { key: 'beneficiary', label: 'Account Name', render: (r) => wrapped(r.beneficiary, 'min-w-[9rem] max-w-[14rem]') },
      { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) },
      { key: 'bank', label: 'Bank', render: (r) => r.bank || 'N/A' },
      { key: 'accountNumber', label: 'Account Number', render: (r) => mono(r.accountNumber || 'N/A') },
      { key: 'total', label: 'Amount (₦)', headClassName: 'text-right', className: 'text-right tabular-nums', render: (r) => (unworked(r) ? h('span', { className: 'ml-auto block min-w-[11rem] max-w-[14rem] whitespace-normal text-left text-xs text-warning', text: r.problem }) : figure(r.total)) },
      { key: 'remark', label: 'Remarks', render: (r) => wrapped(r.remark, 'w-48 text-xs') },
      num('sum', 'Premiums (₦)', (r) => (unworked(r) ? '' : figure(r.sum))), num('addition', 'Addition (₦)', (r) => (unworked(r) ? '' : figure(r.addition))),
    ];
  }

  function drawFilters() {
    if (now.by === 'date') {
      filters.replaceChildren(filterRow([dateFilter('from', 'Start Date', now, show), dateFilter('to', 'End Date', now, show)], () => {}));
      return;
    }
    if (batches) {
      const names = [...batches];
      if (now.batch && !names.includes(now.batch)) names.unshift(now.batch);
      filters.replaceChildren(filterRow([{ name: 'batch', label: 'Batch', options: names.length ? names.map((b) => ({ value: b, label: b })) : [{ value: '', label: 'No Batch Yet' }], value: now.batch }], (key, value) => { now.batch = value; show(); }));
      return;
    }
    const box = textInput({ name: 'batch', value: now.batch, maxlength: 30, placeholder: 'NAV-2701', autocomplete: 'off' });
    box.addEventListener('change', () => { const v = box.value.trim(); if (v !== now.batch) { now.batch = v; show(); } });
    filters.replaceChildren(filterRow([{ node: field({ label: 'Batch', control: box, hint: 'As it was entered' }), className: 'w-52' }], () => {}));
  }
}
