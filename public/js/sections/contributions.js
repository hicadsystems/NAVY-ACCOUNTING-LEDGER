/*
 * Contribution Generated (#contributions/monthly): what each member should give the fund in view for a month, what
 * payroll brought and the difference; and Discrepancy (#contributions/discrepancies): what does not agree, or changed
 * since the month before. A fund collected once a year shows its year: what came in the month, and what the year comes to against the amount. A row opens the member's contributions.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { navigate } from '../core/router.js';
import { fill, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { emptyState } from '../ui/empty-state.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { getFund } from '../shell/fund.js';
import { encode, filterRow, monthOptions, mono, note, num, plural, tileRow } from './accounts-common.js';
import { MONTH_STATUS, NOBODY_YET, YEAR_STATUS, monthPill, whoLine } from './contributions-common.js';

const plainMoney = (v) => formatMoney(v, { symbol: false });
const orDash = (v) => (v === null || v === undefined ? '-' : plainMoney(v));
/** What is short or over in words: the sign says it to nobody. */
const shortOrOver = (v) => (/[1-9]/.test(v) ? `${formatMoney(v.replace(/^-/, ''))} ${v.startsWith('-') ? 'Short' : 'Over'}` : formatMoney(v));

/** A fund that takes no contributions says so, with the way to choose another. */
export function noContributions(outlet, title) {
  outlet.replaceChildren(pageHeader({ title }), h('div', { className: CARD }, emptyState({ icon: 'database', title: `${getFund().name} Takes No Contributions`, text: 'Choose a fund that takes contributions in the top bar.' })));
}

const mount = (kind) => async (outlet, { info, query = {} }) => {
  const base = kind === 'monthly' ? '/api/contributions' : '/api/contributions/discrepancies';
  const first = await api.get(`${base}?${encode({ month: query.month })}`);
  if (first.meta.takesNone) { noContributions(outlet, info.title); return; }
  draw(kind, base, outlet, info, first);
};

/** The page of the month `first` is of. A month of another shape, of a year or of another year, draws it again: the columns and the states are not the same. */
function draw(kind, base, outlet, info, first) {
  const all = kind === 'monthly';
  const fund = getFund();
  const { month, who: due, year } = first.meta;
  const own = { month, status: '' };
  const status = year ? { twice: YEAR_STATUS.twice, ...MONTH_STATUS, counted: YEAR_STATUS.counted, alone: YEAR_STATUS.alone, arrears: YEAR_STATUS.arrears } : MONTH_STATUS;
  let ready = first; // the answer in hand, for the list to show without asking again
  // what an empty list says: in a fund of those payroll sends, that it has sent nothing yet; in a year, whether and when the fund was collected
  const nothing = all ? { icon: 'users', title: 'Nothing Here', text: 'Nobody with this status or search, or nothing is expected for this month.' } : { icon: 'circle-check', title: 'Nothing to Look At', text: 'Everything taken in for this month agrees, or nothing has been taken in yet.' };
  const empty = { ...nothing };

  const asked = () => ({ ...own, q: tb.values().q });
  const months = filterRow([{ name: 'month', label: 'Month', options: monthOptions(first.meta.months), value: month }], async (_name, value) => {
    own.month = value;
    let next;
    try { next = await api.get(`${base}?${encode(asked())}`); } catch (_) { lv.reload({ resetPage: true }); return; } // the list says what went wrong
    if (own.month !== value || !outlet.contains(months)) return;
    if ((next.meta.year || {}).year !== (year || {}).year) {
      if (own.status || asked().q) next = await api.get(`${base}?${encode({ month: value })}`);
      draw(kind, base, outlet, info, next);
      return;
    }
    ready = next;
    lv.reload({ resetPage: true });
  });
  const tabs = all ? inPageTabs({ tabs: [{ key: 'all', label: 'All' }, ...Object.entries(status).map(([key, [label]]) => ({ key, label }))], active: 'all', onChange: (key) => { own.status = key === 'all' ? '' : key; lv.reload({ resetPage: true }); } }) : null;
  const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q' }, noun: ['member', 'members'], onChange: () => lv.reload({ resetPage: true }) });
  const pdf = (label, variant, path, name) => button({ label, icon: 'printer', variant, onClick: () => openPdfPreview({ url: `${path}/print?${encode(path === base ? asked() : { month: own.month })}`, title: name, filename: `NAVY-LEDGER_${fund.code}_${name.toLowerCase().replace(/ /g, '-')}_${own.month}.pdf` }) });
  const printing = all ? [pdf('Print List', 'outline', base, 'Contribution Generated'), pdf('Print Discrepancy Report', 'blue', '/api/contributions/discrepancies', 'Discrepancy Report')] : [pdf('Print List', 'blue', base, 'Discrepancy Report')];
  const sums = h('div');
  const said = h('div');

  const who = [
    { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Name', render: (r) => h('span', { className: 'block max-w-[14rem] truncate', text: r.name }) },
  ];
  const expected = num('expected', 'Expected (₦)', (r) => orDash(r.expected));
  // a year's months add up: what is set against the amount is what came in all of them, and what came in this one stands beside it
  const received = year ? [num('came', 'Came in the Month (₦)', (r) => orDash(r.came)), num('received', `In ${year.year} (₦)`, (r) => orDash(r.received))] : [num('received', 'Received (₦)', (r) => orDash(r.received))];
  const previous = num('previous', year ? 'Collection Before (₦)' : 'Last Month (₦)', (r) => orDash(r.previous));
  const state = { key: 'status', label: 'Status', render: (r) => pills(r) };
  const pills = (r) => (r.twice && r.status !== 'twice' ? h('span', { className: 'inline-flex flex-wrap gap-1' }, [monthPill('twice'), monthPill(r.status)]) : monthPill(r.status));
  const lv = listView({
    rowKey: (r) => r.memberId,
    columns: all
      ? [...who, { key: 'rankCode', label: 'Rank' }, expected, ...received, num('difference', 'Difference (₦)', (r) => orDash(r.difference)), previous, state]
      : [...who, expected, ...received, previous, { key: 'note', label: 'What Is Different', render: (r) => h('span', { className: 'whitespace-normal', text: r.note }) }, state],
    load: async ({ page }) => {
      const r = ready || await api.get(`${base}?${encode({ ...asked(), page })}`);
      ready = null;
      const none = r.meta.year && !own.status && !tb.values().q ? notCollected(r.meta) : null;
      Object.assign(empty, nothing, r.meta.who === 'sent' && !r.meta.anySent ? NOBODY_YET : {}, none || {});
      return r;
    },
    onPick: can('members.register') ? (r) => navigate(`members/${r.memberId}`, { tab: 'contributions', fundId: fund.id }) : null,
    card: {
      title: (r) => r.name, aside: (r) => pills(r),
      subtitle: (r) => (all ? `${r.serviceNumber}${r.expected === null ? '' : ` · expected ${plainMoney(r.expected)}`}${year ? ` · ${plainMoney(r.came)} in the month${r.received === null ? '' : `, ${plainMoney(r.received)} in ${year.year}`}` : r.received === null ? '' : ` · received ${plainMoney(r.received)}`}` : `${r.serviceNumber} · ${r.note}`),
    },
    empty,
    onLoaded: ({ meta, error, rows }) => {
      tb.setCount(meta.total);
      printing.forEach((b) => { b.disabled = !!error; });
      if (error) return;
      const notes = yearSays(meta, !rows || !rows.length);
      if (!all) { fill(said, notes.length ? h('div', { className: 'mb-4 space-y-3' }, notes) : null); return; }
      Object.keys(status).forEach((k) => { if (k !== 'matched') tabs.setCount(k, k === 'not-taken' ? meta.members - meta.taken : meta.counts[k] || 0); });
      const arrears = meta.arrears === '0.00' ? '' : `${formatMoney(meta.arrears)} of arrears not counted`;
      sums.replaceChildren(tileRow([
        statTile({ money: true, label: 'Expected', value: formatMoney(meta.expected), icon: 'sliders-horizontal', tone: 'brand', sub: year ? `Once in ${year.year}, from those due in this collection` : `${meta.taken} of ${plural(meta.members, 'member')} taken in` }),
        statTile({ money: true, label: year ? `Received in ${year.year}` : 'Received', value: formatMoney(meta.received), icon: 'download', tone: 'secondary', sub: [year ? `${formatMoney(meta.came)} came in ${meta.monthLabel}` : 'From payroll', arrears].filter(Boolean).join('. ') }),
        statTile({ money: true, label: 'Difference', value: shortOrOver(meta.difference), icon: 'triangle-alert', tone: 'destructive', sub: meta.taken < meta.members ? `${formatMoney(meta.expectedAll)} is expected of everyone` : '' }),
      ]));
      const without = meta.withoutAmount.reduce((t, w) => t + w.members, 0);
      if (!meta.hasAmounts) notes.push(note(`No amounts are in force for ${meta.monthLabel}, so nothing is expected. They are entered on Pay Per-Rank.`));
      else if (without) notes.push(note(`${plural(without, 'member')} left out, because their rank has no amount: ${meta.withoutAmount.slice(0, 5).map((w) => `${w.rank || 'no rank'} (${w.members})`).join(', ')}${meta.withoutAmount.length > 5 ? ' and others' : ''}.`));
      fill(said, notes.length ? h('div', { className: 'mb-4 space-y-3' }, notes) : null);
    },
  });
  fill(outlet, [
    pageHeader({ title: info.title, subtitle: all ? `${fund.name}: what each member should give and what payroll brought` : `${fund.name}: what does not agree, or changed since ${year ? 'the collection before' : 'the month before'}`, actions: printing }),
    whoLine(due, year ? 'year' : 'month'), months, said, sums, tabs && tabs.el, tb.el, lv.el,
  ]);
}

const TONE = { stray: 'info', early: 'info' };
/** What is said of the year above the list: whoever was collected from twice first. What an empty list says itself is not said twice. */
function yearSays({ year, taken, members }, isEmpty) {
  if (!year) return [];
  const { twice } = year;
  const list = isEmpty && !members && !taken ? year.notes.filter((n) => !['none', 'elsewhere', 'collected'].includes(n.kind)) : year.notes;
  return [twice.members ? h('div', { dataset: { twice: String(twice.members) } }, note(h('b', { text: twice.text }), twice.within === twice.members ? 'warning' : 'error')) : null, ...list.map((n) => note(n.text, TONE[n.kind] || 'quiet'))].filter(Boolean);
}
/** In place of an empty table: whether the fund was collected in the year, and when. */
function notCollected({ year, members }) {
  const main = year.notes.find((n) => ['none', 'elsewhere', 'collected'].includes(n.kind));
  return main && !members ? { icon: 'calendar-check', title: year.months.length ? 'Not Collected in This Month' : `Not Collected in ${year.year}`, text: main.text } : null;
}

export const mountMonthly = mount('monthly');
export const mountDiscrepancies = mount('discrepancies');
