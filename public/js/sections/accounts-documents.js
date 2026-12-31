/*
 * Document Enquiry (#accounts/documents): the receipts, payments and journals of the fund in view, by status, month and type,
 * 25 a page. Entering one is accounts-document-form.js; one opened from the list is accounts-document.js.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { getFund } from '../shell/fund.js';
import { KINDS, STATUS, docPill, encode, mono, monthOptions, num } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { openDocumentForm } from './accounts-document-form.js';

const SCREEN = 'accounts.documents';

export async function mountDocuments(outlet, { info, query = {}, intent = null }) {
  const fund = getFund();
  const months = monthOptions((await api.get('/api/books/months')).data);
  const again = (o) => lv.reload(o);
  const add = (kind, variant) => button({ label: KINDS[kind], icon: 'plus', variant, onClick: () => openDocumentForm({ kind, onSaved: () => again({ resetPage: true }) }) });
  // Search Screens: Document Reversal shows the posted ones, which may be reversed
  let status = (intent && intent.tab) || (STATUS[query.status] ? query.status : '');

  const tabs = inPageTabs({
    tabs: [{ key: 'all', label: 'All' }, ...Object.entries(STATUS).map(([key, [label]]) => ({ key, label }))],
    active: status || 'all',
    onChange: (key) => { status = key === 'all' ? '' : key; again({ resetPage: true }); },
  });
  const tb = toolbar({
    search: { placeholder: 'Search document number, reference or account', name: 'q' },
    filters: [
      { name: 'month', label: 'Month', options: months, value: fund.period, placeholder: 'All Months', width: 'w-48' },
      { name: 'kind', label: 'Document Type', options: Object.entries(KINDS).map(([value, label]) => ({ value, label })), placeholder: 'All Types', width: 'w-44' },
    ],
    noun: ['document', 'documents'],
    onChange: () => again({ resetPage: true }),
  });
  const lv = listView({
    // the old list's columns in its order, then what the approval steps added
    columns: [
      { key: 'kindLabel', label: 'Document Type' },
      { key: 'number', label: 'Document No', render: (d) => mono(d.number) },
      { key: 'reference', label: 'Reference No', render: (d) => h('span', { className: 'block max-w-[9rem] truncate', text: d.reference }) },
      { key: 'date', label: 'Document Date', render: (d) => formatDisplayDate(d.date), className: 'font-normal' },
      { key: 'narration', label: 'Narration', render: (d) => h('span', { className: 'block max-w-[22rem] truncate', text: d.narration }) },
      num('amount', 'Amount (₦)', (d) => formatMoney(d.amount, { symbol: false })),
      { key: 'status', label: 'Status', render: (d) => docPill(d.status) },
    ],
    load: ({ page }) => { const v = tb.values(); return api.get(`/api/documents?${encode({ q: v.q, month: v.month || 'all', kind: v.kind, status, page })}`); },
    onPick: (d) => openDocument(d.id, { onChange: () => again() }),
    card: { title: (d) => d.narration, subtitle: (d) => `${d.number} · ${formatDisplayDate(d.date)} · ${formatMoney(d.amount)}`, aside: (d) => docPill(d.status) },
    empty: { icon: 'file-text', title: 'No Documents', text: `Nothing here in ${fund.name}. Choose another month, type or tab, or clear the search.` },
    onLoaded: ({ meta }) => {
      tb.setCount(meta.total);
      Object.keys(STATUS).filter((k) => k !== 'posted').forEach((k) => tabs.setCount(k, (meta.counts || {})[k] || 0));
    },
  });
  const print = button({ label: 'Print List', icon: 'printer', onClick: () => { const v = tb.values(); openPdfPreview({ url: `/api/documents/print?${encode({ q: v.q, month: v.month || 'all', kind: v.kind, status })}`, title: 'Document Enquiry', filename: `NAVY-LEDGER_${fund.code}_documents_${v.month || 'all'}.pdf` }); } });
  outlet.replaceChildren(
    pageHeader({
      title: info.title, subtitle: `Receipts, payments and journals of ${fund.name}. ${monthLabel(fund.period)} is open`,
      actions: [print, ...(can(SCREEN, 'add') ? [add('receipt', 'primary'), add('payment', 'primary'), add('journal', 'blue')] : [])],
    }),
    tabs.el, tb.el, lv.el
  );
  // Search Screens: Document Capture and Payment Capture open a new one
  if (intent && intent.open && can(SCREEN, 'add')) openDocumentForm({ kind: intent.open, onSaved: () => again({ resetPage: true }) });
}
