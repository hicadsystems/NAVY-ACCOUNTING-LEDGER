/*
 * The Investment Register (#investments): the deposits and shares of the fund in view, or of every fund, with what they
 * bring in, what is due, what waits for a second person, and whether the register agrees with the ledger.
 *   ?tab=&kind=&from=&to=&q=&funds=all     (all optional) keeps what is shown, so that Back returns to it
 */
import { api, downloadFile } from '../core/api.js';
import { navigate } from '../core/router.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, parseDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { changeFund, getFund, getFunds } from '../shell/fund.js';
import { amount, attempt, encode, filterRow, mono, note, num, plural, tileRow } from './accounts-common.js';
import { BASE, SCREEN, date, dueText, openInvestment, standingPill, units } from './investments-common.js';
import { openAccounts } from './investments-accounts.js';
import { openPlacing } from './investments-forms.js';

const TABS = [['running', 'Outstanding Investment'], ['due', 'Due Soon'], ['waiting', 'Waiting for Approval'], ['closed', 'Closed'], ['all', 'All']];
const KINDS = [{ value: 'money', label: 'Money Market' }, { value: 'shares', label: 'Capital Market' }];
const EMPTY = { due: 'Nothing falls due in the next 30 days.', waiting: 'Nothing waits for a second person.' };
const ALL = 'all';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const wrap = (text, width = 'min-w-[7rem]') => h('span', { className: `block ${width} whitespace-normal`, text });
const two = (a, b) => h('span', { className: 'block' }, [h('span', { className: 'block', text: a }), b ? h('span', { className: 'block text-xs text-muted-foreground', text: b }) : null]);
const pills = (r) => h('span', { className: 'flex flex-col items-start gap-1' }, [r.status === 'waiting' ? pill('Waiting', 'warning') : standingPill(r.standing), r.waitingFor && r.status !== 'waiting' ? pill(r.waitingFor.reversal ? 'Reversal Waiting' : 'Waiting', 'warning') : null]);

/** The fund select every page of the register has: the session's fund, or all of them for whoever may work in every one. */
export const fundChoice = (mayAll, all) => ({ name: 'fund', label: 'Fund', options: [...(mayAll ? [{ value: ALL, label: 'All Funds' }] : []), ...getFunds().map((f) => ({ value: String(f.id), label: f.name }))], value: all ? ALL : String(getFund().id), className: 'w-64' });

export async function mountInvestments(outlet, { info, query = {}, intent = null }) {
  const fund = getFund();
  const day = (v) => (ISO.test(v || '') ? v : '');
  const now = {
    tab: (intent && intent.tab) || (TABS.some(([k]) => k === query.tab) ? query.tab : 'running'), kind: KINDS.some((k) => k.value === query.kind) ? query.kind : '', from: day(query.from), to: day(query.to), q: query.q || '',
    funds: query.funds === ALL ? ALL : '',
  };
  const may = (action) => can(SCREEN, action);
  let o = null;
  let left = false;
  const top = h('div');
  const filters = h('div');
  const header = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.tab, onChange: (key) => { now.tab = key; again(); } });
  const tb = toolbar({
    search: { placeholder: 'Search voucher, bank or company', name: 'q', value: now.q }, noun: ['investment', 'investments'],
    filters: [{ name: 'kind', label: 'Type', options: KINDS, value: now.kind, placeholder: 'All Types', width: 'w-44' }], onChange: (v) => { Object.assign(now, { q: v.q, kind: v.kind }); again(); },
  });
  const lv = listView({
    columns: [
      { key: 'name', label: 'Issuance Bank', render: (r) => wrap(r.name) }, { key: 'voucher', label: 'Voucher', render: (r) => mono(r.voucher) },
      { key: 'remark', label: 'Description', render: (r) => wrap(r.kind === 'shares' ? [r.remark, `${units(r.units)} units`].filter(Boolean).join(', ') : r.remark || '-') },
      num('amount', 'Amount (₦)', (r) => two(amount(r.amount), r.status === 'running' && r.principal !== r.amount ? `${amount(r.principal)} stands` : '')),
      { key: 'date', label: 'Date / Due Date', render: (r) => two(formatDisplayDate(r.date), r.due ? formatDisplayDate(r.due) : 'N/A') },
      { key: 'type', label: 'Investment Type', render: (r) => wrap(r.kindName, 'w-16') },
      num('matured', 'Matured Amount / Date', (r) => (r.matured ? two(amount(r.matured), formatDisplayDate(r.closedOn)) : 'N/A')), num('interest', 'Interest (₦)', (r) => (r.interest ? amount(r.interest) : 'N/A')),
      num('days', 'Tenure (Days)', (r) => (r.days ? String(r.days) : 'N/A')), { key: 'status', label: 'Status', render: pills },
    ],
    autoLoad: false,
    load: ({ page }) => api.get(`${BASE}?${encode({ ...now, page })}`),
    onPick: openInvestment,
    card: { title: (r) => r.name, subtitle: (r) => `${r.voucher} · ${formatMoney(r.status === 'running' ? r.principal : r.amount)}`, body: (r) => [r.due ? `Due ${dueText(r)}` : `${units(r.units)} units`, now.funds ? r.fund : ''].filter(Boolean).join(' · '), aside: pills },
    empty: { icon: 'trending-up', title: 'No Investments', text: EMPTY[now.tab] || 'Nothing is here with this status and these filters.' },
    onLoaded: ({ meta, error }) => { if (!error) tb.setCount(meta.total); },
  });
  outlet.replaceChildren(header, filters, top, tabs.el, tb.el, lv.el);
  await load();
  if (intent && intent.open && may('add')) placing(intent.open);
  return () => { left = true; };

  async function load() {
    let next;
    try {
      next = (await api.get(`${BASE}/overview?${encode({ funds: now.funds })}`)).data;
    } catch (err) {
      if (err.code === 'NOT_EVERY_FUND' && now.funds) { now.funds = ''; await load(); return; }
      throw err;
    }
    if (left) return;
    o = next;
    draw();
    await lv.reload();
  }
  function keep() {
    window.history.replaceState(window.history.state, '', `#investments?${encode({ ...now, tab: now.tab === 'running' ? '' : now.tab })}`.replace(/\?$/, ''));
  }
  function again() { keep(); lv.reload({ resetPage: true }); }
  function placing(kind) { return openPlacing({ kind, onSaved: ({ id }) => openInvestment({ id }) }); }
  function shown() { return encode({ tab: now.tab, kind: now.kind, from: now.from, to: now.to, q: now.q, funds: now.funds }); }

  function draw() {
    const name = 'NAVY-LEDGER_investment-register';
    const excel = button({ label: 'Download Excel', icon: 'download', onClick: () => attempt(excel, () => downloadFile(`${BASE}/excel?${shown()}`, `${name}.xlsx`)) });
    header.replaceChildren(pageHeader({
      title: info.title, subtitle: 'Money Market deposits and Capital Market shares, and what they bring in',
      actions: [
        button({ label: 'Accounts', icon: 'sliders-horizontal', onClick: () => openAccounts({ onChange: load }) }), excel, button({ label: 'Register', icon: 'printer', onClick: () => openPdfPreview({ url: `${BASE}/print?${shown()}`, title: 'Investment Register', filename: `${name}.pdf` }) }),
        ...(may('add') ? [button({ label: 'Capital Market', icon: 'plus', variant: 'blue', onClick: () => placing('shares') }), button({ label: 'Money Market', icon: 'plus', variant: 'primary', onClick: () => placing('money') })] : []),
      ],
    }));
    filters.replaceChildren(filterRow([{ node: dateBox('from', 'From Date'), className: 'w-36' }, { node: dateBox('to', 'To Date'), className: 'w-36' }, fundChoice(o.mayAll, o.all)], async (key, value) => {
      if (key !== 'fund') return;
      now.funds = value === ALL ? ALL : '';
      keep();
      if (value !== ALL && value !== String(fund.id)) {
        if (!(await changeFund(Number.parseInt(value, 10), { stay: true }))) navigate(window.location.hash); // the box goes back to the fund in view
        return;
      }
      await load();
    }));
    const tile = (label, value, name_, tone, sub) => statTile({ label, value, icon: name_, tone, sub, money: true });
    top.replaceChildren(h('div', { dataset: { overview: '' } }, [
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()),
      tileRow([
        tile('On Deposit', formatMoney(o.deposits.amount), 'database', 'brand', plural(o.deposits.count, 'deposit')), tile('In Shares', formatMoney(o.shares.amount), 'trending-up', 'primary', 'At cost'),
        tile(`Due Within ${o.due.within} Days`, String(o.due.count), 'triangle-alert', 'destructive', formatMoney(o.due.amount)), tile(`Income in ${o.year}`, formatMoney(o.income), 'download', 'secondary', 'Interest and dividends'),
      ]),
      o.waiting.length ? h('div', { className: 'mb-4' }, card({ title: 'Waiting for Approval', padded: false, body: h('div', { dataset: { waiting: '' } }, o.waiting.map(waitingRow)) })) : null,
    ]));
    tabs.setCount('due', o.due.count);
    tabs.setCount('waiting', o.waitingCount);
  }

  function notes() {
    const list = [];
    if (!o.accountsSet) list.push(note([`The accounts the investments of ${fund.name} post to are not set, so nothing can be placed. `, h('button', { type: 'button', className: 'font-semibold underline underline-offset-2', text: 'Accounts', onClick: () => openAccounts({ onChange: load }) })]));
    if (!o.check.agrees) list.push(note([h('b', { text: 'The register does not agree with the ledger. ' }), ...o.check.differences.slice(0, 5).map((d) => h('span', { className: 'block', text: sentence(d) })), o.check.differences.length > 5 ? `And ${o.check.differences.length - 5} more. ` : '', 'Tell the administrator.'], 'error'));
    else if (o.check.compared.length) list.push(h('p', { className: 'flex items-center gap-1.5 text-xs text-muted-foreground', dataset: { agrees: '' } }, [icon('circle-check', 'icon flex-none text-success'), 'The register agrees with the ledger’s investment accounts.']));
    return list;
  }
  function sentence(d) { return d.ledger === undefined ? d.says : `${d.fund}, ${d.code} ${d.name}: the ledger has ${formatMoney(d.ledger)} and the register ${formatMoney(d.register)}.`; }

  function dateBox(key, label) {
    const box = date(key, label, now[key]);
    box.querySelector('label').textContent = label; // it may be left empty
    const input = box.querySelector('input');
    input.addEventListener('change', () => {
      const v = parseDisplayDate(input.value);
      if (v === null) { toast('Write the date as dd/mm/yyyy.', 'error'); return; }
      if (v === now[key]) return;
      now[key] = v;
      again();
    });
    return box;
  }

  function waitingRow(w) {
    return h('button', { type: 'button', className: 'flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0 hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/15', onClick: () => openInvestment(w) }, [
      h('span', { className: 'min-w-0 flex-1' }, [
        h('b', { className: 'block break-words text-sm font-semibold', text: `${w.reversal ? `Reversal: ${w.event}` : w.event} · ${w.name}` }),
        h('span', { className: 'block break-words text-xs text-muted-foreground', text: `${w.voucher} · ${o.all ? `${w.fund} · ` : ''}entered by ${w.own ? 'you' : w.by ? w.by.name : 'someone'} on ${formatDisplayDate(w.at)}${w.own ? '. Another person must approve it.' : ''}` }),
      ]),
      h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(w.amount) }), icon('chevron-right', 'icon flex-none text-muted-foreground'),
    ]);
  }
}
