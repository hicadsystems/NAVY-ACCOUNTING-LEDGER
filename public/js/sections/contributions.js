/*
 * Contribution Generated (#contributions/monthly): what each member should give the fund in view for a month, what
 * payroll brought and the difference; and Discrepancy (#contributions/discrepancies): what does not agree, or changed
 * since the month before. A row opens the member's contributions.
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
import { MONTH_STATUS, NOBODY_YET, monthPill, whoLine } from './contributions-common.js';

const plainMoney = (v) => formatMoney(v, { symbol: false });
const orDash = (v) => (v === null || v === undefined ? '-' : plainMoney(v));
/** What is short or over in words: the sign says it to nobody. */
const shortOrOver = (v) => (/[1-9]/.test(v) ? `${formatMoney(v.replace(/^-/, ''))} ${v.startsWith('-') ? 'Short' : 'Over'}` : formatMoney(v));

/** A fund that takes no contributions says so, with the way to choose another. */
export function noContributions(outlet, title) {
  outlet.replaceChildren(pageHeader({ title }), h('div', { className: CARD }, emptyState({ icon: 'database', title: `${getFund().name} Takes No Contributions`, text: 'Choose a fund that takes contributions in the top bar.' })));
}

const mount = (kind) => async (outlet, { info, query = {} }) => {
  const all = kind === 'monthly';
  const base = all ? '/api/contributions' : '/api/contributions/discrepancies';
  const fund = getFund();
  let first = await api.get(`${base}?${encode({ month: query.month })}`);
  if (first.meta.takesNone) { noContributions(outlet, info.title); return; }
  let { month } = first.meta;
  const { who: due } = first.meta;
  let status = '';
  // what an empty list says: in a fund of those payroll sends, that it has sent nothing yet
  const nothing = all ? { icon: 'users', title: 'Nothing Here', text: 'Nobody with this status or search, or nothing is expected for this month.' } : { icon: 'circle-check', title: 'Nothing to Look At', text: 'Everything taken in for this month agrees, or nothing has been taken in yet.' };
  const empty = { ...nothing };

  const asked = () => ({ month, status, q: tb.values().q });
  const months = filterRow([{ name: 'month', label: 'Month', options: monthOptions(first.meta.months), value: month }], (_name, value) => { month = value; lv.reload({ resetPage: true }); });
  const tabs = all ? inPageTabs({ tabs: [{ key: 'all', label: 'All' }, ...Object.entries(MONTH_STATUS).map(([key, [label]]) => ({ key, label }))], active: 'all', onChange: (key) => { status = key === 'all' ? '' : key; lv.reload({ resetPage: true }); } }) : null;
  const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q' }, noun: ['member', 'members'], onChange: () => lv.reload({ resetPage: true }) });
  const pdf = (label, variant, path, name) => button({ label, icon: 'printer', variant, onClick: () => openPdfPreview({ url: `${path}/print?${encode(path === base ? asked() : { month })}`, title: name, filename: `NAVY-LEDGER_${fund.code}_${name.toLowerCase().replace(/ /g, '-')}_${month}.pdf` }) });
  const printing = all ? [pdf('Print List', 'outline', base, 'Contribution Generated'), pdf('Print Discrepancy Report', 'blue', '/api/contributions/discrepancies', 'Discrepancy Report')] : [pdf('Print List', 'blue', base, 'Discrepancy Report')];
  const sums = h('div');
  const said = h('div');

  const who = [
    { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Name', render: (r) => h('span', { className: 'block max-w-[14rem] truncate', text: r.name }) },
  ];
  const expected = num('expected', 'Expected (₦)', (r) => plainMoney(r.expected));
  const received = num('received', 'Received (₦)', (r) => orDash(r.received));
  const previous = num('previous', 'Last Month (₦)', (r) => orDash(r.previous));
  const state = { key: 'status', label: 'Status', render: (r) => monthPill(r.status) };
  const lv = listView({
    rowKey: (r) => r.memberId,
    columns: all
      ? [...who, { key: 'rankCode', label: 'Rank' }, expected, received, num('difference', 'Difference (₦)', (r) => orDash(r.difference)), previous, state]
      : [...who, expected, received, previous, { key: 'note', label: 'What Is Different', render: (r) => h('span', { className: 'whitespace-normal', text: r.note }) }, state],
    load: async ({ page }) => {
      const r = first || await api.get(`${base}?${encode({ ...asked(), page })}`);
      first = null;
      Object.assign(empty, r.meta.who === 'sent' && !r.meta.anySent ? NOBODY_YET : nothing);
      return r;
    },
    onPick: can('members.register') ? (r) => navigate(`members/${r.memberId}`, { tab: 'contributions', fundId: fund.id }) : null,
    card: {
      title: (r) => r.name, aside: (r) => monthPill(r.status),
      subtitle: (r) => (all ? `${r.serviceNumber} · expected ${plainMoney(r.expected)}${r.received === null ? '' : ` · received ${plainMoney(r.received)}`}` : `${r.serviceNumber} · ${r.note}`),
    },
    empty,
    onLoaded: ({ meta, error }) => {
      tb.setCount(meta.total);
      printing.forEach((b) => { b.disabled = !!error; });
      if (error || !all) return;
      Object.keys(MONTH_STATUS).forEach((k) => { if (k !== 'matched') tabs.setCount(k, k === 'not-taken' ? meta.members - meta.taken : meta.counts[k]); });
      sums.replaceChildren(tileRow([
        statTile({ money: true, label: 'Expected', value: formatMoney(meta.expected), icon: 'sliders-horizontal', tone: 'brand', sub: `${meta.taken} of ${plural(meta.members, 'member')} taken in` }),
        statTile({ money: true, label: 'Received', value: formatMoney(meta.received), icon: 'download', tone: 'secondary', sub: 'From payroll' }),
        statTile({ money: true, label: 'Difference', value: shortOrOver(meta.difference), icon: 'triangle-alert', tone: 'destructive', sub: meta.taken < meta.members ? `${formatMoney(meta.expectedAll)} is expected of everyone` : '' }),
      ]));
      const without = meta.withoutAmount.reduce((t, w) => t + w.members, 0);
      fill(said, !meta.hasAmounts ? h('div', { className: 'mb-4' }, note(`No amounts are in force for ${meta.monthLabel}, so nothing is expected. They are entered on Pay Per-Rank.`))
        : without ? h('div', { className: 'mb-4' }, note(`${plural(without, 'member')} left out, because their rank has no amount: ${meta.withoutAmount.slice(0, 5).map((w) => `${w.rank || 'no rank'} (${w.members})`).join(', ')}${meta.withoutAmount.length > 5 ? ' and others' : ''}.`)) : null);
    },
  });
  fill(outlet, [
    pageHeader({ title: info.title, subtitle: all ? `${fund.name}: what each member should give and what payroll brought` : `${fund.name}: what does not agree, or changed since the month before`, actions: printing }),
    whoLine(due), months, sums, said, tabs && tabs.el, tb.el, lv.el,
  ]);
};

export const mountMonthly = mount('monthly');
export const mountDiscrepancies = mount('discrepancies');
