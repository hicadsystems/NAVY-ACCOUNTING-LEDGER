/*
 * Trial Balance (#accounts/trial-balance): the balances of the fund in view at the end of any month, by the old report's
 * Indicator: Main Ledger (main accounts), Subsidiary Ledger (accounts) or Specific Main Ledger (one main account's); on paper and in Excel too. A row opens what is behind it.
 */
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { monthLabel } from '../core/dates.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { getFund } from '../shell/fund.js';
import { amount, attempt, encode, filterRow, mono, monthOptions, num } from './accounts-common.js';

const MODES = [{ value: 'main', label: 'Main Ledger' }, { value: 'all', label: 'Subsidiary Ledger' }, { value: 'one', label: 'Specific Main Ledger' }];

export async function mountTrial(outlet, { info, intent = null }) {
  const fund = getFund();
  let months = (await api.get('/api/books/months')).data;
  // Search Screens: Trial Balance Report and Main Trial Balance Report open on their Indicator
  const now = { upTo: fund.period, mode: (intent && intent.mode) || 'main', main: '' };
  let mains = [];
  // a December whose year is closed is in the list twice: as it stands, and before its closing (202612-before)
  const at = () => { const m = months.find((x) => x.code === now.upTo); return m ? m.label : monthLabel(now.upTo); };
  const month = () => now.upTo.slice(0, 6);
  const url = (path = '', extra = {}) => `/api/books/trial-balance${path}?${encode({ upTo: now.upTo, mode: now.mode, main: now.mode === 'one' ? now.main : '', ...extra })}`;
  const file = () => `NAVY-LEDGER_${fund.code}_trial-balance_${now.upTo}`;

  const excel = button({ label: 'Download Excel', icon: 'download', onClick: () => attempt(excel, () => downloadFile(url('/excel'), `${file()}.xlsx`)) });
  const print = button({ label: 'Print', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: url('/print'), title: 'Trial Balance', filename: `${file()}.pdf` }) });
  const filters = h('div');
  const totals = h('div');
  const list = h('div');
  let lv = null;
  const header = h('div');
  outlet.replaceChildren(header, filters, totals, list);
  drawFilters();
  drawList();

  function drawFilters() {
    header.replaceChildren(pageHeader({ title: info.title, subtitle: `${fund.name} at the end of ${at()}`, actions: [excel, print] }));
    filters.replaceChildren(filterRow([
      { name: 'mode', label: 'Indicator', options: MODES, value: now.mode }, { name: 'upTo', label: 'Period', options: monthOptions(months), value: now.upTo, className: 'w-48' },
      ...(now.mode === 'one' && mains.length ? [{ name: 'main', label: 'Main Account', options: mains.map((m) => ({ value: m.id, label: `${m.code} ${m.name}` })), value: now.main, className: 'w-80' }] : []),
    ], (name, value) => {
      const was = now.mode;
      now[name] = value;
      if (name === 'upTo' || (name === 'mode' && value !== was)) drawFilters();
      drawList();
    }));
  }

  function drawList() {
    const mode = now.mode;
    const open = (r) => {
      if (mode === 'main') { now.mode = 'one'; now.main = r.id; drawFilters(); drawList(); } else navigate(`accounts/history?account=${r.id}&to=${month()}`);
    };
    lv = listView({
      columns: [
        { key: 'code', label: 'Code', render: (r) => mono(r.code) }, { key: 'name', label: 'Description', render: (r) => h('span', { className: 'block max-w-[28rem] truncate', text: r.name }) },
        num('debit', 'Debit Balance (₦)', (r) => amount(r.debit) || ' '), num('credit', 'Credit Balance (₦)', (r) => amount(r.credit) || ' '),
      ],
      load: ({ page }) => api.get(url('', { page })),
      onPick: mode === 'main' || can('accounts.history') ? open : null,
      card: { title: (r) => r.name, subtitle: (r) => r.code, aside: (r) => h('span', { className: 'whitespace-nowrap text-right text-sm font-semibold tabular-nums' }, [amount(r.debit) && h('span', { className: 'block', text: `${amount(r.debit)} Dr` }), amount(r.credit) && h('span', { className: 'block', text: `${amount(r.credit)} Cr` })].filter(Boolean)) },
      empty: { icon: 'sliders-horizontal', title: 'Nothing to Show', text: `No balances in ${fund.name} at the end of ${at()}.` },
      onLoaded: ({ meta, error }) => {
        const some = !error && meta.total > 0;
        excel.disabled = !some;
        print.disabled = !some;
        if (error) { totals.replaceChildren(); return; }
        const firstTime = !mains.length;
        mains = meta.mains;
        const more = meta.months.length !== months.length;
        months = meta.months;
        const other = mode === 'one' && meta.main && (firstTime || String(now.main) !== String(meta.main.id));
        if (other) now.main = meta.main.id;
        if (other || more) drawFilters();
        const cell = (label, value) => h('div', { className: 'min-w-0' }, [h('div', { className: 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground', text: label }), h('div', { className: 'break-words text-xl font-bold tabular-nums', text: formatMoney(value) })]);
        const verdict = mode === 'one' ? pill('One main account only', 'neutral') : meta.agrees ? pill('Debit and Credit Agree', 'success') : pill(`Differ by ${formatMoney(meta.difference)}`, 'error');
        totals.replaceChildren(...(some ? [h('div', { className: `${CARD} mb-4 grid grid-cols-3 gap-4 p-4 phone:grid-cols-1 phone:gap-2` }, [cell('Total Debit', meta.debit), cell('Total Credit', meta.credit), h('div', { className: 'flex items-center' }, verdict)])] : []));
      },
    });
    list.replaceChildren(lv.el);
  }
}
