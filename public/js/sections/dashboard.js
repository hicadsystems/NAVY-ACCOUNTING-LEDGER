/*
 * Dashboard (#dashboard): the landing page. It shows nothing it has not been given: no figure is made up
 * or estimated. A module that has a figure for it adds a tile here (ui/stat-tile.js, ui/card.js) and
 * the route behind it.
 */
import { h } from '../ui/html.js';
import { pageHeader } from '../ui/page-header.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';

export function mountDashboard(outlet, { info } = {}) {
  outlet.replaceChildren(
    pageHeader({ title: info ? info.title : 'Dashboard' }),
    card({
      padded: false,
      body: h('div', { dataset: { dashboardEmpty: '' } }, emptyState({
        icon: 'layout-dashboard',
        title: 'Nothing to Show Yet',
        text: 'Figures appear here once the accounting modules are in use.',
      })),
    }),
  );
}
