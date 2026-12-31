/*
 * Personnel (#members): the members, read from payroll and never edited here. Active Personnel, In-Active Personnel
 * and all of them, by class, number, name or rank, 25 a page. A row opens the member's record (members-record.js).
 */
import { api } from '../core/api.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { encode, mono } from './accounts-common.js';
import { face, memberLine, refreshedLine, settlePill, statePill } from './members-common.js';

export async function mountMembers(outlet, { info, intent = null }) {
  let tab = (intent && intent.tab) || 'active';
  const tabs = inPageTabs({
    tabs: [{ key: 'active', label: 'Active Personnel' }, { key: 'left', label: 'In-Active Personnel' }, { key: 'all', label: 'All Personnel' }],
    active: tab, onChange: (key) => { tab = key; lv.reload({ resetPage: true }); },
  });
  const tb = toolbar({
    search: { placeholder: 'Search name or service number', name: 'q' },
    filters: [{ name: 'class', label: 'Class', options: [], placeholder: 'All Classes', width: 'w-52' }],
    noun: ['person', 'personnel'], onChange: () => lv.reload({ resetPage: true }),
  });
  const refreshed = h('div', { className: '-mt-2 mb-4' });
  let classes = 0;
  const lv = listView({
    // the old list's columns in its order, then the class and the status
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (m) => mono(m.serviceNumber) },
      { key: 'name', label: 'Full Name', render: (m) => h('span', { className: 'inline-flex items-center gap-2' }, [face(m.name), h('span', { text: m.name })]) },
      { key: 'rank', label: 'Rank' }, { key: 'gender', label: 'Gender' }, { key: 'accountNumber', label: 'Account Number', render: (m) => (m.accountNumber ? mono(m.accountNumber) : null) }, { key: 'class', label: 'Class' },
      { key: 'status', label: 'Status', render: (m) => h('span', { className: 'inline-flex gap-1' }, [statePill(m), m.toSettle ? settlePill() : null]) },
    ],
    load: ({ page }) => { const v = tb.values(); return api.get(`/api/members?${encode({ tab, q: v.q, class: v.class, page })}`); },
    onPick: (m) => navigate(`members/${m.id}`),
    card: { avatarNode: (m) => face(m.name, 'md'), title: (m) => m.name, subtitle: memberLine, aside: (m) => (m.status === 'left' ? statePill(m) : m.toSettle ? settlePill(true) : null) },
    empty: { icon: 'users', title: 'No Personnel Found', text: 'Change the search or the filters. New people arrive from payroll at the next refresh.' },
    onLoaded: ({ meta, error }) => {
      tb.setCount(meta.total);
      if (error) return;
      tabs.setCount('left', meta.counts.left);
      refreshed.replaceChildren(refreshedLine(meta.refreshed));
      // the classes are payroll's, so they come with the list
      if (meta.classes.length !== classes) { classes = meta.classes.length; tb.setOptions('class', meta.classes.map((c) => ({ value: c.code, label: c.name }))); }
    },
  });
  const print = button({ label: 'Print List', icon: 'printer', variant: 'blue', onClick: () => { const v = tb.values(); openPdfPreview({ url: `/api/members/print?${encode({ tab, q: v.q, class: v.class })}`, title: 'Personnel', filename: `NAVY-LEDGER_personnel_${tab}.pdf` }); } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'One record for each person, whatever fund', actions: [print] }), refreshed, tabs.el, tb.el, lv.el);
}
