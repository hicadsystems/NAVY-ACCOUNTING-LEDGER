/*
 * The accounts behind a figure of a statement, in a dialog: each opens its history, and the row that adds up the members'
 * accounts opens the members, 25 a page.
 *
 *   figure(cell)                          an amount as a statement shows it: a negative in brackets, or its words
 *   openAccounts({ kind, line, now })     kind: { path, title }; line: { key, name }; now: { upTo, mode, funds }
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { pager } from '../ui/pager.js';
import { changeFund, getFund } from '../shell/fund.js';
import { encode, lineTable, mono, note, plural } from './accounts-common.js';

export function figure({ amount, words }) {
  if (words) return words;
  return amount.startsWith('-') ? `(${formatMoney(amount.slice(1), { symbol: false })})` : formatMoney(amount, { symbol: false });
}

export function openAccounts({ kind, line, now }) {
  const dlg = openDialog({ title: line.name, size: 'xl' });
  dlg.setFooter([button({ label: 'Close', variant: 'outline', onClick: () => dlg.close() })]);
  let asked = 0;
  show({ page: 1 });

  async function show({ page, members = '', from = 1 }) {
    const mine = asked += 1;
    if (!dlg.body.childNodes.length) dlg.setBody(h('div', { className: 'flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground' }, [icon('loader-circle', 'icon animate-spin'), 'Loading']));
    let answer;
    try {
      answer = await api.get(`${kind.path}/accounts?${encode({ ...now, line: line.key, members, page })}`);
    } catch (err) {
      if (mine === asked) dlg.setBody(note(err.message || 'The accounts could not be read.', 'error'));
      return;
    }
    if (mine !== asked) return;
    const { data: rows, meta } = answer;
    dlg.setTitle(members ? `${meta.main.code} ${meta.main.name}` : meta.name);
    const pages = pager({ meta, onPage: (n) => show({ page: n, members, from }) });
    dlg.setBody(h('div', { className: 'space-y-3' }, [
      members ? h('button', { type: 'button', className: 'inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:min-h-tap', onClick: () => show({ page: from }) }, [icon('arrow-left'), meta.name]) : null,
      h('p', { className: 'text-sm text-muted-foreground', text: `${meta.fund} · ${members ? 'the members who make the figure' : 'the accounts that make the figure'}` }),
      meta.closing ? note(meta.closing, 'quiet') : null,
      accountTable(rows, meta, members, page),
      meta.totalPages > 1 ? pages : null,
      meta.nil ? h('p', { className: 'text-xs text-muted-foreground', text: `${plural(meta.nil, 'account that came back to nil is', 'accounts that came back to nil are')} not listed.` }) : null,
      meta.all && can('accounts.history') ? h('p', { className: 'text-xs text-muted-foreground', text: 'An account’s history is one fund’s: opening one changes the fund you work in to that fund.' }) : null,
    ]));
    dlg.body.scrollTop = 0;
  }

  function accountTable(rows, meta, members, page) {
    // of the row that adds the members up, the members; of any other, its history
    const action = (r) => {
      if (r.membersOf) return button({ label: 'Members', variant: 'ghost', onClick: () => show({ page: 1, members: r.membersOf, from: page }) });
      if (!can('accounts.history')) return '';
      return button({ label: 'History', variant: 'ghost', onClick: () => history(r, meta) });
    };
    const under = (r) => (r.membersOf ? `${r.code} · ${plural(r.members, 'member')}` : meta.all ? `${r.code} · ${r.fund}` : r.code);
    return lineTable({
      columns: [
        { label: 'Description', render: (r) => [h('span', { className: 'block font-medium', text: r.name }), h('span', { className: 'block text-xs text-muted-foreground' }, r.membersOf ? under(r) : [mono(r.code), meta.all ? ` · ${r.fund}` : ''])] },
        ...meta.columns.map((label, i) => ({ label: `${label} (₦)`, num: true, render: (r) => figure(r.cells[i]) })),
        { label: '', render: (r) => h('span', { className: 'flex justify-end' }, action(r)) },
      ],
      rows, none: 'Every account came back to nil.',
      foot: [meta.totalPages > 1 ? 'Total of All Pages' : 'Total', ...meta.totals.map(figure), ''],
      phone: (r) => ({ title: r.name, subtitle: under(r), amounts: meta.columns.map((label, i) => [label, figure(r.cells[i])]), action: action(r) }),
    });
  }

  async function history(r, meta) {
    dlg.close();
    if (r.fundId !== getFund().id) await changeFund(r.fundId, { stay: true });
    if (r.fundId === getFund().id) navigate(`accounts/history?${encode({ account: r.accountId, ...meta.history })}`);
  }
}
