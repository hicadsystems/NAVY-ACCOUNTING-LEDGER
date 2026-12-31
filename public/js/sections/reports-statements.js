/*
 * The Balance Sheet Report (#reports/balance-sheet) and the Surplus & Deficit Report (#reports/surplus): the fund in
 * view, or every fund together, at or to the end of a month, beside the same time a year before. A figure opens the
 * accounts behind it (reports-accounts.js).
 *   ?upTo=YYYYMM&mode=year|month&funds=all     (all optional) keeps what is shown, so that Back returns to it
 */
import { api, downloadFile } from '../core/api.js';
import { navigate } from '../core/router.js';
import { monthLabel } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { emptyState } from '../ui/empty-state.js';
import { pageHeader } from '../ui/page-header.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { changeFund, getFund, getFunds } from '../shell/fund.js';
import { attempt, encode, filterRow, monthOptions, note } from './accounts-common.js';
import { figure, openAccounts } from './reports-accounts.js';

const MODES = [{ value: 'year', label: 'Year to Date' }, { value: 'month', label: 'One Month' }];
const ALL = 'all';

const STATEMENTS = {
  sheet: {
    route: 'reports/balance-sheet', path: '/api/reports/balance-sheet', file: 'balance-sheet', title: 'Balance Sheet',
    subtitle: (s) => `${s.fund} at the end of ${monthLabel(s.upTo)}, against ${s.columns[1].label}`,
    foot: (s) => s.funded,
    verdict: (s) => (s.balances
      ? note('The balance sheet balances: assets equal liabilities, accumulated fund and surplus.', 'success')
      : note(['The balance sheet does not balance. Assets less liabilities, fund and surplus: ', h('b', { text: s.columns.map((c, i) => `${c.label} ${figure(s.difference[i])}`).join('; ') }), '. Tell the administrator.'], 'error')),
  },
  surplus: {
    route: 'reports/surplus', path: '/api/reports/surplus', file: 'surplus-deficit', title: 'Surplus and Deficit',
    subtitle: (s) => `${s.fund}, ${s.mode === 'month' ? monthLabel(s.upTo) : `the year to ${monthLabel(s.upTo)}`}, against the year before`,
    foot: (s) => s.surplus,
    verdict: () => null,
  },
};

export const mountBalanceSheet = (outlet, ctx) => mountStatement(outlet, ctx, STATEMENTS.sheet);
export const mountSurplus = (outlet, ctx) => mountStatement(outlet, ctx, STATEMENTS.surplus);

async function mountStatement(outlet, { info, query = {} }, kind) {
  const surplus = kind === STATEMENTS.surplus;
  const fund = getFund();
  const now = { upTo: query.upTo || '', mode: surplus && query.mode === 'month' ? 'month' : '', funds: query.funds === ALL ? ALL : '' };
  const url = (path = '', extra = {}) => `${kind.path}${path}?${encode({ ...now, ...extra })}`;
  let asked = 0;
  let s = null;

  const header = h('div');
  const filters = h('div');
  const body = h('div', { 'aria-live': 'polite' });
  outlet.replaceChildren(
    h('a', { href: '#reports', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:hidden' }, [icon('arrow-left'), 'Reports']),
    header, filters, body
  );
  await load();

  async function load() {
    const mine = asked += 1;
    let next;
    try {
      next = (await api.get(url())).data;
    } catch (err) {
      // a month this fund does not have, or every fund for a person who may not: what is always there instead
      if ((err.fields && err.fields.upTo && now.upTo) || (err.code === 'NOT_EVERY_FUND' && now.funds)) { now.upTo = ''; now.funds = ''; if (mine === asked) await load(); return; }
      throw err;
    }
    if (mine !== asked) return;
    s = next;
    draw();
  }

  // what is shown is kept in the address without drawing the page again
  function keep() {
    window.history.replaceState(window.history.state, '', `#${kind.route}${encode(now) ? `?${encode(now)}` : ''}`);
  }

  async function change(name, value) {
    if (name === 'fund' && value !== ALL && Number.parseInt(value, 10) !== fund.id) {
      now.funds = '';
      keep();
      // draws the page again, for that fund; not changed, the box goes back to the fund in view
      if (!(await changeFund(Number.parseInt(value, 10), { stay: true }))) navigate(window.location.hash);
      return;
    }
    if (name === 'fund') now.funds = value === ALL ? ALL : '';
    else now[name] = value;
    keep();
    body.classList.add('opacity-60');
    try { await load(); } catch (err) { body.replaceChildren(note(err.message || 'The report could not be read.', 'error')); } finally { body.classList.remove('opacity-60'); }
  }

  function draw() {
    const file = `NAVY-LEDGER_${s.fundCode}_${kind.file}_${surplus ? `${s.mode}_` : ''}${s.upTo}`;
    const excel = button({ label: 'Download Excel', icon: 'download', onClick: () => attempt(excel, () => downloadFile(url('/excel', { upTo: s.upTo }), `${file}.xlsx`)) });
    const print = button({ label: 'Print', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: url('/print', { upTo: s.upTo }), title: kind.title, filename: `${file}.pdf` }) });
    header.replaceChildren(pageHeader({ title: info.title, subtitle: s.empty ? s.fund : kind.subtitle(s), actions: s.empty ? [] : [excel, print] }));
    filters.replaceChildren(filterRow([
      ...(surplus ? [{ name: 'mode', label: 'Show', options: MODES, value: s.mode, className: 'w-40' }] : []),
      ...(s.months.length ? [{ name: 'upTo', label: 'Period', options: monthOptions(s.months), value: s.upTo, className: 'w-48' }] : []),
      { name: 'fund', label: 'Fund', options: [...(s.mayAll ? [{ value: ALL, label: 'All Funds Together' }] : []), ...getFunds().map((f) => ({ value: String(f.id), label: f.name }))], value: s.all ? ALL : String(fund.id), className: 'w-72' },
    ], change));
    const notes = s.notes.map((n) => note(n.text, n.kind === 'warning' ? 'warning' : 'quiet'));
    body.replaceChildren(...(s.empty
      ? [h('div', { className: CARD }, emptyState({ icon: 'chart-column', title: 'Nothing to Show', text: s.notes[0].text }))]
      : [table(), h('div', { className: 'mt-3 space-y-2' }, [kind.verdict(s), ...notes].filter(Boolean))]));
  }

  // on a phone the name has a row of its own, so that two large amounts fit side by side
  function table() {
    const grid = 'grid grid-cols-[minmax(0,1fr)_11rem_11rem] items-center gap-x-3 px-4 phone:grid-cols-2 phone:px-3';
    const name = 'min-w-0 phone:col-span-2';
    const amounts = (cells, cls = '') => cells.map((c) => h('span', { className: cx('break-words text-right tabular-nums', c.words && 'font-normal text-muted-foreground', cls), text: figure(c) }));
    const said = (cells) => cells.map((c, i) => `${s.columns[i].label} ${figure(c)}`).join(', ');
    const line = (l) => {
      const inner = [
        h('span', { className: cx(name, 'flex items-center gap-1.5') }, [h('span', { className: 'min-w-0 break-words', text: l.name }), l.opens ? icon('chevron-right', 'icon flex-none text-muted-foreground') : null]),
        ...amounts(l.cells),
      ];
      const cls = cx(grid, 'w-full border-t border-border/60 py-2 text-left text-sm phone:min-h-tap');
      return l.opens
        ? h('button', { type: 'button', dataset: { line: l.key }, 'aria-label': `${l.name}: ${said(l.cells)}. Show the accounts`, className: cx(cls, 'transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/15'), onClick: () => openAccounts({ kind, line: l, now: { ...now, upTo: s.upTo } }) }, inner)
        : h('div', { className: cls, dataset: { line: l.key } }, inner);
    };
    const foot = kind.foot(s);
    return h('div', { className: cx(CARD, 'overflow-hidden'), dataset: { statement: '' } }, [
      h('div', { className: cx(grid, 'border-b-2 border-border py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground') }, [h('span', { className: 'phone:hidden', text: 'Amounts in ₦' }), ...s.columns.map((c) => h('span', { className: 'text-right', text: c.label }))]),
      ...s.sections.map((g) => h('section', { className: 'border-b border-border', 'aria-label': g.title }, [
        h('h2', { className: 'bg-subtle/70 px-4 py-2 text-sm font-semibold phone:px-3', text: g.title }),
        ...(g.lines.length ? g.lines.map(line) : [h('p', { className: 'border-t border-border/60 px-4 py-2 text-sm text-muted-foreground phone:px-3', text: 'Nothing was posted.' })]),
        h('div', { className: cx(grid, 'border-t border-border py-2 text-sm font-semibold'), dataset: { total: g.key } }, [h('span', { className: name, text: `Total ${g.title}` }), ...amounts(g.total)]),
      ])),
      h('div', { className: cx(grid, 'bg-brand/5 py-2.5 text-sm font-bold'), dataset: { total: 'foot' } }, [
        h('span', { className: name, text: foot.name }),
        ...foot.cells.map((c, i) => h('span', { className: cx('text-right tabular-nums', c.words && 'font-normal text-muted-foreground') }, [
          h('span', { className: 'block break-words', text: figure(c) }), foot.words && c.amount !== null ? h('span', { className: 'block text-xs font-semibold', text: foot.words[i] }) : null,
        ])),
      ]),
    ]);
  }
}

