/*
 * Reports (#reports): every report of the system in one place, by group, with a search; each opens its page on the right
 * tab. The list itself is core/reports.js, and a person sees only what they may open.
 */
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import { openReports } from '../core/reports.js';
import { cx, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { emptyState } from '../ui/empty-state.js';
import { pageHeader } from '../ui/page-header.js';
import { toolbar } from '../ui/toolbar.js';

const card = (r) => h('a', {
  href: `#${r.route}`,
  className: cx(CARD, 'flex items-start gap-3 p-3 transition hover:shadow-pop focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15'),
  onClick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); navigate(r.route, r.intent); },
}, [
  h('span', { className: 'flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-brand/10 text-brand' }, icon('chart-column')),
  h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: r.name }), h('span', { className: 'block text-xs text-muted-foreground', text: r.what })]),
  icon('chevron-right', 'icon flex-none text-muted-foreground'),
]);

export function mountReports(outlet, { info }) {
  const groups = openReports();
  const list = h('div');
  const bar = toolbar({ search: { placeholder: 'Search reports' }, noun: ['report', 'reports'], onChange: ({ q }) => draw(q) });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: info.subtitle }), bar.el, list);
  draw('');

  function draw(typed) {
    const q = typed.trim().toLowerCase();
    const shown = groups.map((g) => ({ ...g, reports: g.reports.filter((r) => `${r.name} ${r.what} ${g.title}`.toLowerCase().includes(q)) })).filter((g) => g.reports.length);
    bar.setCount(shown.reduce((n, g) => n + g.reports.length, 0));
    list.replaceChildren(...shown.map((g) => h('section', { className: 'mb-5' }, [
      h('h2', { className: 'mb-2 text-2xs font-semibold uppercase tracking-widest text-muted-foreground', text: g.title }),
      h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-1' }, g.reports.map(card)),
    ])));
    if (!shown.length) {
      list.append(h('div', { className: CARD }, emptyState(groups.length ? { icon: 'search', title: 'No Report Matches' } : { icon: 'chart-column', title: 'No Report to Open', text: 'Your role opens no report. The administrator sets what a role may open.' })));
    }
  }
}
