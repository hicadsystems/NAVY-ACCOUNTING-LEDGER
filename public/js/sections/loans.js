/*
 * The Loan Register (#loans): every application and loan of the fund in view, or of every fund that lends, by where it stands,
 * with what waits, what is owed, and whether the register agrees with the ledger's loan accounts.
 *   ?tab=&type=&batch=&q=&funds=all     (all optional) keeps what is shown, so that Back returns to it
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { amount, encode, filterRow, mono, note, num, plural, tileRow } from './accounts-common.js';
import { ALL, BASE, LINK, excelButton, figure, fundFilter, keepAddress, openLoan, printButton, standingPill, two, wrap } from './loans-common.js';
import { openApplication, uploadApplications } from './loans-forms.js';

const SCREEN = 'loans.register';
const TABS = [['approve', 'Approve Loan'], ['progressing', 'Loan Register Progressing'], ['repaid', 'Repaid'], ['closed', 'Rejected or Reversed'], ['all', 'Loan Enquiry']];
const EMPTY = { approve: 'Nothing waits to be approved or paid.', progressing: 'No loan is being repaid.' };
const pills = (l) => h('span', { className: 'flex flex-col items-start gap-1' }, [standingPill(l.standing), l.waitingStop ? pill(`${l.waitingStop} Waiting`, 'warning') : null]);

export async function mountLoans(outlet, { info, query = {}, intent = null }) {
  const now = { tab: (intent && intent.tab) || (TABS.some(([k]) => k === query.tab) ? query.tab : 'approve'), type: query.type || '', batch: query.batch || '', q: query.q || '', funds: query.funds === ALL ? ALL : '' };
  let o = null;
  let left = false;
  const header = h('div');
  const filters = h('div');
  const top = h('div');
  const list = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.tab, onChange: (key) => { now.tab = key; again(); } });
  const tb = toolbar({ search: { placeholder: 'Search name, number or batch', name: 'q', value: now.q }, noun: ['loan', 'loans'], onChange: (v) => { now.q = v.q; again(); } });
  const lv = listView({
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (l) => mono(l.serviceNumber) }, { key: 'name', label: 'Full Name', render: (l) => two(l.name, l.rank) },
      { key: 'type', label: 'Loan Type', render: (l) => two(l.type, l.batch ? `Batch ${l.batch}` : '') }, num('months', 'Tenure (Months)', (l) => String(l.months)), num('amount', 'Amount (₦)', (l) => amount(l.amount)),
      num('monthly', 'Monthly (₦)', (l) => amount(l.monthly)), num('owed', 'Balance (₦)', (l) => (l.owed === null ? 'N/A' : figure(l.owed))),
      { key: 'remarks', label: 'Remarks', render: (l) => wrap(l.remarks || '-') }, { key: 'status', label: 'Status and Date', render: (l) => h('span', { className: 'block' }, [pills(l), h('span', { className: 'mt-0.5 block text-xs text-muted-foreground', text: formatDisplayDate(l.statusDate) })]) },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}?${encode({ ...now, page })}`), onPick: (l) => openLoan(l),
    card: { title: (l) => l.name, subtitle: (l) => `${l.serviceNumber} · ${l.type} · ${formatMoney(l.amount)}`, body: (l) => [l.owed === null ? '' : `Owes ${formatMoney(l.owed)}`, now.funds ? l.fund : ''].filter(Boolean).join(' · '), aside: pills },
    empty: { icon: 'hand-coins', title: 'No Loans', text: EMPTY[now.tab] || 'Nothing is here with this status and these filters.' },
    onLoaded: ({ meta, error }) => { if (!error) tb.setCount(meta.total); },
  });
  list.append(lv.el);
  outlet.replaceChildren(header, filters, top, tabs.el, tb.el, list);
  await load();
  if (intent && intent.open && can(SCREEN, 'add') && o.lends) (intent.open === 'upload' ? upload : apply)();
  return () => { left = true; };

  async function load() {
    let next;
    try {
      next = (await api.get(`${BASE}/overview?${encode({ funds: now.funds, type: now.type })}`)).data;
    } catch (err) {
      if (err.code === 'NOT_EVERY_FUND' && now.funds) { now.funds = ''; await load(); return; }
      throw err;
    }
    if (left) return;
    o = next;
    if (now.type && !o.types.some((t) => String(t.id) === now.type)) { now.type = ''; await load(); return; } // a type of another fund
    draw();
    await lv.reload();
  }
  function shown() { return encode(now); }
  function keep() { keepAddress(outlet, 'loans', { ...now, tab: now.tab === 'approve' ? '' : now.tab }); }
  function again() { keep(); lv.reload({ resetPage: true }); }
  function apply() { openApplication({ onSaved: ({ id }) => openLoan({ id }) }); }
  function upload() { uploadApplications(load); }

  function draw() {
    const name = 'NAVY-LEDGER_loan-register';
    const add = can(SCREEN, 'add') && o.lends;
    header.replaceChildren(pageHeader({
      title: info.title, subtitle: 'Applications, and what each loan still owes',
      actions: [excelButton(() => `${BASE}/excel?${shown()}`, name), printButton('Print List', 'Loan Register', () => `${BASE}/print?${shown()}`, name),
        ...(add ? [button({ label: 'Loan Application Upload', icon: 'upload', onClick: upload }), button({ label: 'Loan Application', icon: 'plus', variant: 'primary', onClick: apply })] : [])],
    }));
    const fund = fundFilter({ mayAll: o.mayAll, now, keep, load });
    filters.replaceChildren(filterRow([fund.control, { name: 'type', label: 'Loan Type', options: [{ value: ALL, label: 'All Types' }, ...o.types.map((t) => ({ value: String(t.id), label: t.name }))], value: now.type || ALL }], (key, value) => {
      if (key === 'fund') { fund.change(value); return; }
      now.type = value === ALL ? '' : value;
      keep();
      load();
    }));
    const tile = (label, value, name_, tone, sub) => statTile({ label, value, icon: name_, tone, sub, money: true });
    top.replaceChildren(h('div', { dataset: { overview: '' } }, [
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()),
      tileRow([
        tile('Waiting for Approval', String(o.waiting.count), 'shield-check', 'destructive', formatMoney(o.waiting.amount)), tile('Approved, Not Paid', String(o.approved.count), 'circle-check', 'secondary', formatMoney(o.approved.amount)),
        tile('Being Repaid', String(o.running), 'users', 'brand', plural(o.running, 'loan')), tile('Still Owed', formatMoney(o.owed), 'database', 'primary', 'As the ledger has it'),
      ]),
    ]));
    TABS.slice(0, 1).forEach(([k]) => tabs.setCount(k, o.counts[k]));
  }

  function notes() {
    const out = [];
    const go = (text, href) => h('a', { href: `#${href}`, className: LINK, text });
    if (!o.lends && !o.all) out.push(note(`${o.fund} lends nothing: it has no members’ loan account. Choose a fund that does.`, 'info'));
    const waits = [];
    if (o.waitingFor.payments && can('loans.payments')) waits.push(go(plural(o.waitingFor.payments, 'payment'), 'loans/payments?status=waiting'));
    if (o.waitingFor.repayments && can('loans.repayments')) waits.push(go(plural(o.waitingFor.repayments, 'repayment'), 'loans/repayments?view=waiting'));
    if (o.waitingFor.refunds && can('loans.payments')) waits.push(go(plural(o.waitingFor.refunds, 'refund'), 'loans/refunds?tab=waiting'));
    if (o.waitingFor.stops) waits.push(h('span', { text: `${plural(o.waitingFor.stops, 'stop or start again', 'stops or starts again')} (under Loan Register Progressing)` }));
    if (waits.length) out.push(note(['Also waiting for a second person: ', ...waits.flatMap((w, i) => (i ? [', ', w] : [w])), '.'], 'quiet'));
    if (o.credit.members) out.push(note([`${plural(o.credit.members, 'member')} paid more than they owed: ${formatMoney(o.credit.amount)} stands in credit on their loan accounts. It goes to their next loan, or is given back with `, can('loans.payments') ? go('Loan Refund', 'loans/refunds') : 'Loan Refund', '.'], 'info'));
    if (!o.check.agrees) out.push(note([h('b', { text: 'The register does not agree with the ledger. ' }), ...o.check.differences.slice(0, 5).map((d) => h('span', { className: 'block', text: d.says })), o.check.count > 5 ? `And ${o.check.count - 5} more. ` : '', 'Tell the administrator.'], 'error'));
    else if (o.lends || o.all) out.push(h('p', { className: 'flex items-center gap-1.5 text-xs text-muted-foreground', dataset: { agrees: '' } }, [icon('circle-check', 'icon flex-none text-success'), 'The register agrees with the ledger’s loan accounts.']));
    return out;
  }
}
