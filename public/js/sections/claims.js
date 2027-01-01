/*
 * Claim Application (#claims): every claim on the funds, by where it stands, with what waits, what is approved and not paid, and
 * what was paid this year; and the way to a new claim or a file of them.
 *   ?tab=&type=&q=     (all optional) keeps what is shown, so that Back returns to it
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { encode, filterRow, mono, note, num, plural, tileRow } from './accounts-common.js';
import { ALL, LINK, excelButton, keepAddress, printButton } from './loans-common.js';
import { BASE, claimPill, counted, figure, openClaim, two } from './claims-common.js';
import { openClaimForm, uploadClaims } from './claims-forms.js';

const SCREEN = 'claims.register';
const TABS = [['open', 'Claim Approval'], ['paid', 'Paid'], ['closed', 'Rejected or Reversed'], ['all', 'All']];
const EMPTY = { open: 'Nothing waits to be approved or paid.', paid: 'No claim is paid.', closed: 'No claim was rejected or reversed.' };

export async function mountClaims(outlet, { info, query = {}, intent = null }) {
  const wanted = (intent && intent.tab) || query.tab;
  const now = { tab: TABS.some(([k]) => k === wanted) ? wanted : 'open', type: query.type || '', q: query.q || '' };
  let left = false;
  let o = null;
  let types = [];
  const header = h('div');
  const top = h('div');
  const filters = h('div');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: now.tab, onChange: (key) => { now.tab = key; again(); } });
  const tb = toolbar({ search: { placeholder: 'Search name, number or batch', name: 'q', value: now.q }, noun: ['claim', 'claims'], onChange: (v) => { now.q = v.q; again(); } });
  const lv = listView({
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (c) => mono(c.serviceNumber) }, { key: 'name', label: 'Full Name', render: (c) => two(c.name, c.rank) },
      { key: 'type', label: 'Claim Type', render: (c) => two(c.type, [c.dependant ? `for ${c.dependant}` : c.reason, c.batch ? `Batch ${c.batch}` : ''].filter(Boolean).join(' · ')) },
      num('gross', 'Claim (₦)', (c) => figure(c.gross)), num('deducted', 'Deduction (₦)', (c) => figure(c.deducted)), num('due', 'Amount Due (₦)', (c) => figure(c.due)),
      { key: 'date', label: 'Date', render: (c) => formatDisplayDate(c.date) }, { key: 'status', label: 'Status', render: (c) => claimPill(c.standing) }, { key: 'number', label: 'Claim No', render: (c) => mono(c.number) },
    ],
    // the server's meta.total is what the claims shown are due, in the place of their count: the count is the tab's own
    autoLoad: false, load: async ({ page }) => { const r = await api.get(`${BASE}?${encode({ ...now, page })}`); return { ...r, meta: { ...r.meta, due: r.meta.total, total: counted(r.meta.counts && r.meta.counts[r.meta.tab || now.tab]) } }; },
    onPick: (c) => openClaim(c.id),
    card: { title: (c) => c.name, subtitle: (c) => `${c.type} · ${formatMoney(c.due)} · ${formatDisplayDate(c.date)}`, body: (c) => [c.serviceNumber, c.number].join(' · '), aside: (c) => claimPill(c.standing) },
    empty: { icon: 'file-text', title: 'No Claims', text: EMPTY[now.tab] || 'Nothing is here with this status and these filters.' },
    onLoaded: ({ meta, error }) => {
      if (error) return;
      tb.setCount(meta.total);
      ['open', 'closed'].forEach((k) => tabs.setCount(k, counted(meta.counts && meta.counts[k])));
    },
  });
  outlet.replaceChildren(header, top, tabs.el, filters, tb.el, lv.el);
  await load();
  if (intent && intent.open && can(SCREEN, 'add')) (intent.open === 'upload' ? upload : apply)();
  return () => { left = true; };

  async function load() {
    const [overview, start] = await Promise.all([api.get(`${BASE}/overview`), types.length ? null : api.get(`${BASE}/start`)]);
    if (left) return;
    o = overview.data;
    if (start) types = start.data.types;
    if (now.type && !types.some((t) => String(t.id) === now.type)) now.type = '';
    draw();
    await lv.reload();
  }
  function shown() { return encode(now); }
  function keep() { keepAddress(outlet, 'claims', { ...now, tab: now.tab === 'open' ? '' : now.tab }); }
  function again() { keep(); lv.reload({ resetPage: true }); }
  function apply() { openClaimForm({ onSaved: ({ id }) => openClaim(id) }); }
  function upload() { uploadClaims(() => { now.tab = 'open'; tabs.setActive('open'); keep(); load(); }); }

  function draw() {
    const name = 'NAVY-LEDGER_claim-application';
    const add = can(SCREEN, 'add');
    header.replaceChildren(pageHeader({
      title: info.title, subtitle: 'Claims on the funds, from the working out to the payment',
      actions: [excelButton(() => `${BASE}/excel?${shown()}`, name), printButton('Print List', 'Claim Application', () => `${BASE}/print?${shown()}`, name, add ? 'outline' : 'blue'),
        ...(add ? [button({ label: 'Claim Application Upload', icon: 'upload', onClick: upload }), button({ label: 'Claim Application', icon: 'plus', variant: 'primary', onClick: apply })] : [])],
    }));
    const waits = [];
    if (counted(o.reversals)) waits.push(`${plural(counted(o.reversals), 'reversal')} of a paid claim (under Paid)`);
    top.replaceChildren(h('div', { dataset: { overview: '' } }, [
      waits.length ? h('div', { className: 'mb-4' }, note(`Also waiting for a second person: ${waits.join(', ')}.`, 'quiet')) : null,
      tileRow([
        statTile({ label: 'Waiting for Approval', value: String(counted(o.waiting)), icon: 'shield-check', tone: 'destructive', sub: 'Claims' }),
        statTile({ label: 'Approved, Not Paid', value: formatMoney(o.toPay), icon: 'hand-coins', tone: 'secondary', money: true, sub: can('claims.payments') ? 'Paid under Claim Application Approval' : 'Waiting to be paid', href: can('claims.payments') ? '#claims/payments' : '' }),
        statTile({ label: `Paid in ${o.year}`, value: formatMoney(o.paid), icon: 'circle-check', tone: 'primary', money: true, sub: plural(counted(o.paidCount), 'claim') }),
      ]),
    ]));
    filters.replaceChildren(filterRow([{ name: 'type', label: 'Claim Type', options: [{ value: ALL, label: 'All Claim Types' }, ...types.map((t) => ({ value: String(t.id), label: t.name }))], value: now.type || ALL }], (key, value) => {
      now.type = value === ALL ? '' : value;
      again();
    }));
    if (!types.length && add) top.append(h('div', { className: 'mb-4' }, note(['No claim type is approved and in use yet. ', can('claims.types') ? h('a', { href: '#claims/types?tab=types', className: LINK, text: 'Claim Type' }) : 'Claim Type', ' sets them.'], 'info')));
  }
}
