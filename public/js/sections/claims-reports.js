/*
 * Claim Report (#claims/reports): the payment schedule of a claim type between two dates, a row for each person paid (Claim Report By
 * Date); and one member's claims (Claim Report By Personnel). On the screen, on paper and in Excel; the server works each out once.
 *   ?report=schedule|member&type=&status=&from=&to=&member=     (all optional) keeps what is shown
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { emptyState } from '../ui/empty-state.js';
import { field } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { encode, filterRow, mono, num, today } from './accounts-common.js';
import { ALL, dateFilter, excelButton, keepAddress, printButton } from './loans-common.js';
import { memberSelect } from './members-common.js';
import { BASE, STATUSES, claimPill, figure, labelPill, openClaim, two } from './claims-common.js';

const TABS = [['schedule', 'Claim Report By Date'], ['member', 'Claim Report By Personnel']];
/** Long text in one line, cut, with the whole of it on hover. */
const cut = (text, width) => h('span', { className: `block ${width} truncate`, title: text || '', text: text || 'N/A' });

export async function mountClaimReports(outlet, { info, query = {}, intent = null }) {
  const wanted = (intent && intent.tab) || query.report;
  const year = today().slice(0, 4);
  const now = {
    report: TABS.some(([k]) => k === wanted) ? wanted : 'schedule', type: query.type || '', status: query.status || '', from: query.from || `${year}-01-01`, to: query.to || today(), member: query.member || '',
  };
  let left = false;
  let asked = 0;
  let person = null; // the member chosen, as the report names them
  const start = (await api.get(`${BASE}/start`)).data;
  const actions = h('span', { className: 'contents' });
  const filters = h('div');
  const body = h('div', { dataset: { claimReport: '' } });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.report, onChange: (key) => { now.report = key; show(); } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'A member’s claims, and the payment schedule of a period', actions: [actions] }), tabs.el, filters, body);
  await show();
  return () => { left = true; };

  function url(what = '') { return `${BASE}/reports${what}?${encode(asked_())}`; }
  function asked_() { return now.report === 'member' ? { report: 'member', member: now.member } : { report: 'schedule', type: now.type, status: now.status, from: now.from, to: now.to }; }
  function keep() { keepAddress(outlet, 'claims/reports', { ...asked_(), report: now.report === 'schedule' ? '' : 'member' }); }

  async function show() {
    keep();
    const mine = asked += 1;
    drawFilters();
    if (now.report === 'member' && !now.member) {
      actions.replaceChildren();
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'users', title: 'Choose Personnel', text: 'Type two characters of the name or service number.' })));
      return;
    }
    let first;
    try { first = await api.get(`${url()}&page=1`); } catch (err) {
      if (mine !== asked || left) return;
      actions.replaceChildren();
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'chart-column', title: 'Nothing to Show', text: err.message })));
      return;
    }
    if (mine !== asked || left) return;
    // the server's meta.total is the report's amount, in the place of the count of rows: the count is worked out from the pages
    const { meta } = first;
    const sum = meta.total;
    let count = first.data.length;
    if (meta.totalPages > 1) {
      try { count = (meta.totalPages - 1) * meta.pageSize + (await api.get(`${url()}&page=${meta.totalPages}`)).data.length; } catch (_) { count = meta.totalPages * meta.pageSize; }
      if (mine !== asked || left) return;
    }
    const counted_ = (r) => ({ ...r, meta: { ...r.meta, total: count } });
    if (now.report === 'member' && meta.member && (!person || String(person.id) !== String(meta.member.id))) { person = meta.member; drawFilters(); }
    const name = now.report === 'member' ? `NAVY-LEDGER_claims_${(meta.member ? meta.member.serviceNumber : 'member').replace(/[^A-Za-z0-9]+/g, '-')}` : 'NAVY-LEDGER_claim-schedule';
    actions.replaceChildren(...(count ? [excelButton(() => url('/excel'), name, 'Excel'), printButton('Print', meta.title, () => url('/print'), name, 'blue')] : []));
    let page1 = first;
    const tb = toolbar({ search: null, noun: ['row', 'rows'] });
    const totals = count ? h('div', { className: 'mt-3 flex justify-between gap-3 rounded-card bg-subtle/70 px-4 py-3 text-sm font-semibold', dataset: { totals: '' } }, [h('span', { text: now.report === 'member' ? 'Total Amount Due' : 'Total' }), h('span', { className: 'tabular-nums', text: formatMoney(sum) })]) : null;
    const lv = listView({
      columns: now.report === 'member' ? memberColumns() : scheduleColumns(),
      load: async ({ page }) => { if (page1 && page === 1) { const r = page1; page1 = null; return counted_(r); } return counted_(await api.get(`${url()}&page=${page}`)); },
      onPick: can('claims.register') ? (r) => openClaim(r.claimId || r.id) : null, rowKey: (r) => `${r.claimId || r.id}:${r.name}`,
      card: now.report === 'member'
        ? { title: (r) => r.type, subtitle: (r) => `${r.number} · due ${formatMoney(r.due)} · ${formatDisplayDate(r.date)}`, body: (r) => r.paidTo, aside: (r) => claimPill(r.standing) }
        : { title: (r) => r.name, subtitle: (r) => `${r.serviceNumber} · ${formatMoney(r.amount)}`, body: (r) => [r.bank, r.account].filter(Boolean).join(' · '), aside: (r) => labelPill(r.status) },
      empty: { icon: 'file-text', title: now.report === 'member' ? 'No Claim' : 'No Claim in These Dates', text: now.report === 'member' ? `${person ? person.name : 'This member'} has made no claim.` : 'Nothing fits what is chosen.' },
      onLoaded: ({ error }) => { if (!error) tb.setCount(count); },
    });
    body.replaceChildren(...(now.report === 'schedule' ? [h('h2', { className: 'mb-2 text-sm font-semibold text-brand', text: meta.title })] : []), tb.el, lv.el, ...(totals ? [totals] : []));
  }

  function scheduleColumns() {
    return [
      { key: 'name', label: 'Account Name', render: (r) => two(r.name, r.serviceNumber) }, { key: 'rank', label: 'Designation', render: (r) => r.rank || 'N/A' }, { key: 'bank', label: 'Bank', render: (r) => r.bank || 'N/A' },
      { key: 'account', label: 'Account Number', render: (r) => mono(r.account || 'N/A') }, num('amount', 'Amount (₦)', (r) => figure(r.amount)), { key: 'remarks', label: 'Remarks', render: (r) => cut(r.remarks, 'max-w-[14rem]') },
      { key: 'status', label: 'Status', render: (r) => labelPill(r.status) },
    ];
  }
  function memberColumns() {
    return [
      { key: 'paidTo', label: 'Beneficiary', render: (r) => r.paidTo }, { key: 'bank', label: 'Bank', render: (r) => r.bank || 'N/A' },
      { key: 'accountNumber', label: 'Account Number', render: (r) => mono(r.accountNumber || 'N/A') }, num('due', 'Amount Due (₦)', (r) => figure(r.due)), { key: 'date', label: 'Date', render: (r) => formatDisplayDate(r.date) },
      { key: 'remarks', label: 'Remarks', render: (r) => cut(r.remarks, 'max-w-[12rem]') }, { key: 'type', label: 'Claim Type', render: (r) => two(r.type, r.number) }, { key: 'status', label: 'Status', render: (r) => claimPill(r.standing) },
    ];
  }

  function drawFilters() {
    if (now.report === 'member') {
      const who = memberSelect({
        name: 'member', label: 'Service Number', value: person && String(person.id) === String(now.member) ? person : null,
        onPick: (m) => { if (!m || String(m.id) === String(now.member)) return; person = m; now.member = String(m.id); show(); },
      });
      filters.replaceChildren(h('div', { className: 'mb-4 rounded-card border border-border/60 bg-card/75 p-3 shadow-card backdrop-blur-md' }, h('div', { className: 'max-w-md' }, field({ label: 'Service Number', control: who.el }))));
      return;
    }
    const list = [
      { name: 'status', label: 'Status', options: [{ value: ALL, label: 'All Statuses' }, ...STATUSES.filter(([k]) => !['rejected', 'reversed'].includes(k)).map(([value, label]) => ({ value, label }))], value: now.status || ALL },
      dateFilter('from', 'Start Date', now, show), dateFilter('to', 'End Date', now, show),
      { name: 'type', label: 'Claim Type', options: [{ value: ALL, label: 'All Claim Types' }, ...start.types.map((t) => ({ value: String(t.id), label: t.name }))], value: now.type || ALL },
    ];
    filters.replaceChildren(filterRow(list, (key, value) => { now[key] = value === ALL ? '' : value; show(); }));
  }
}
