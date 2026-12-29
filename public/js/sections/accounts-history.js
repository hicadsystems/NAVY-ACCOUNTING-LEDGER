/*
 * Account History (#accounts/history): every posting on one account of the fund in view, between two months, with what
 * was brought forward and the balance after each.
 *   ?account=<id>&from=YYYYMM&to=YYYYMM     (all optional: the fund's bank account, from its first month to the open one)
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney, formatSided } from '../core/money.js';
import { formatDisplayDate, monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { LABEL } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { listView } from '../ui/list-view.js';
import { statTile } from '../ui/stat-tile.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { getFund } from '../shell/fund.js';
import { accountSelect, amount, encode, filterRow, mono, monthOptions, num, tileRow } from './accounts-common.js';
import { openDocument } from './accounts-document.js';

export async function mountHistory(outlet, { info, query = {} }) {
  const fund = getFund();
  const months = (await api.get('/api/books/months')).data;
  const oldest = months[months.length - 1].code;
  const known = (code, fallback) => (months.some((m) => m.code === code) ? code : fallback);
  const now = { account: query.account || '', from: known(query.from, oldest), to: known(query.to, fund.period) };
  if (now.from > now.to) now.from = now.to;
  let account = null;

  const pick = accountSelect({ name: 'account', usable: false, onPick: (a) => { if (!a) return; now.account = a.id; lv.reload({ resetPage: true }); } });
  const filters = filterRow([
    { className: 'w-80', node: h('div', {}, [h('span', { className: LABEL, text: 'Account' }), pick.el]) },
    { name: 'from', label: 'From', options: monthOptions(months), value: now.from }, { name: 'to', label: 'To', options: monthOptions(months), value: now.to },
  ], (name, value) => { now[name] = value; lv.reload({ resetPage: true }); });
  const tiles = h('div');
  const printBtn = button({
    label: 'Print', icon: 'printer', variant: 'blue', disabled: true,
    onClick: () => openPdfPreview({ url: `/api/books/history/print?${encode(now)}`, title: `Account History ${account.code}`, filename: `NAVY-LEDGER_${fund.code}_${account.code}_history.pdf` }),
  });
  // the document behind a posting, for those who may open it
  const opens = can('accounts.documents');
  const lv = listView({
    columns: [
      { key: 'date', label: 'Date', render: (r) => formatDisplayDate(r.date) }, { key: 'number', label: 'Document No', render: (r) => mono(r.number) },
      { key: 'narration', label: 'Remarks', render: (r) => h('span', { className: 'block max-w-[20rem] truncate', text: r.narration }) },
      num('debit', 'Debit (₦)', (r) => amount(r.debit) || ' '), num('credit', 'Credit (₦)', (r) => amount(r.credit) || ' '), num('balance', 'Balance (₦)', (r) => formatSided(r.balance, { symbol: false })),
    ],
    load: ({ page }) => api.get(`/api/books/history?${encode({ ...now, page })}`),
    onPick: opens ? (r) => { if (r.documentId) openDocument(r.documentId); } : null,
    card: {
      title: (r) => r.narration, subtitle: (r) => `${formatDisplayDate(r.date)} · ${r.number} · balance ${formatSided(r.balance)}`,
      aside: (r) => h('span', { className: 'whitespace-nowrap text-sm font-semibold tabular-nums', text: amount(r.debit) ? `${amount(r.debit)} Dr` : `${amount(r.credit)} Cr` }),
    },
    empty: { icon: 'history', title: 'No Postings', text: 'Nothing is posted to this account in these months.' },
    onLoaded: ({ meta, error }) => {
      printBtn.disabled = !!error;
      if (error) { tiles.replaceChildren(); return; }
      account = meta.account;
      now.account = account.id;
      pick.set({ id: account.id, title: `${account.code} · ${account.name}` });
      tiles.replaceChildren(tileRow([
        statTile({ money: true, label: 'Brought Forward', value: formatSided(meta.opening), icon: 'arrow-left', tone: 'secondary', sub: `Before ${monthLabel(meta.from)}` }),
        statTile({ money: true, label: 'Debit', value: formatMoney(meta.debit), icon: 'plus', tone: 'brand' }),
        statTile({ money: true, label: 'Credit', value: formatMoney(meta.credit), icon: 'check', tone: 'brand' }),
        statTile({ money: true, label: 'Balance', value: formatSided(meta.closing), icon: 'database', tone: 'primary', sub: `At the end of ${monthLabel(meta.to)}` }),
      ]));
    },
  });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: `${fund.name}: every posting on one account`, actions: [printBtn] }), filters, tiles, lv.el);
}
