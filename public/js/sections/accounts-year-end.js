/*
 * Year End Processing (#accounts/year-end): the income, expenses and surplus of the open month's year, and what still stands
 * before its close. What closing a year posts is not confirmed yet, so Update Year does nothing and has no route.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { checkRow, note, tileRow } from './accounts-common.js';

export async function mountYearEnd(outlet) {
  const y = (await api.get('/api/periods/year-end')).data;
  const title = `Year End Processing, ${y.year}`;
  if (!y.hasPostings) {
    outlet.replaceChildren(pageHeader({ title, subtitle: y.fund }), card({ padded: false, body: emptyState({ icon: 'list', title: 'Nothing to Close', text: 'The year-end figures appear once the fund has postings.' }) }));
    return;
  }
  const accounts = (heading, rows, none) => card({ title: heading, body: rows.length ? facts(rows.map((r) => [r.name, h('span', { className: 'tabular-nums', text: formatMoney(r.amount) })])) : emptyState({ icon: 'list', title: none }) });
  outlet.replaceChildren(
    pageHeader({
      title, subtitle: `${y.fund}: the year's surplus and the close of the year`,
      actions: can('accounts.yearend', 'add') ? [button({ label: 'Update Year', icon: 'lock', variant: 'primary', disabled: true })] : null,
    }),
    tileRow([
      statTile({ money: true, label: `Income, ${y.year}`, value: formatMoney(y.income), icon: 'plus', tone: 'brand' }),
      statTile({ money: true, label: `Expenses, ${y.year}`, value: formatMoney(y.expenses), icon: 'check', tone: 'secondary' }),
      statTile({ money: true, label: 'Surplus', value: formatMoney(y.surplus), icon: 'database', tone: 'primary', sub: 'Income less expenses, to date' }),
    ]),
    h('div', { className: 'space-y-4' }, [
      note('The entries year-end makes are still to be confirmed, so a year cannot be closed yet.', 'quiet'),
      card({ title: 'Before the Year Is Closed', padded: false, body: y.checks.map(checkRow) }),
      h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [accounts('Income', y.incomeAccounts, 'No Income Yet'), accounts('Expenses', y.expenseAccounts, 'No Expenses Yet')]),
    ])
  );
}
