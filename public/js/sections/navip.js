/*
 * Navip (#navip): each member's record of the dates of their ranks, the batch it is scheduled in and whom it pays, with what the
 * schedule comes to or why it is not worked out; and the way to one member's record, or to a new one.
 *   ?batch=&q=     (all optional) keeps what is shown, so that Back returns to it
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { formatDisplayDate } from '../core/dates.js';
import { encode, filterRow, mono, note, num } from './accounts-common.js';
import { ALL, LINK, figure, keepAddress, two } from './loans-common.js';
import { BASE, SCREEN, chooseMember, maySearchMembers, openNavip, openNavipForm, scheduleText, unworked } from './navip-common.js';

export async function mountNavip(outlet, { info, query = {}, intent = null }) {
  const now = { batch: query.batch || '', q: query.q || '' };
  let left = false;
  let batches = null; // as the list's meta last named them
  const header = h('div');
  const said = h('div');
  const filters = h('div');
  const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q', value: now.q }, noun: ['record', 'records'], onChange: (v) => { now.q = v.q; again(); } });
  const lv = listView({
    columns: [
      { key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) },
      { key: 'name', label: 'Name', render: (r) => two(r.name, r.rank) },
      { key: 'joinedOn', label: 'Employment Date', render: (r) => (r.joinedOn ? formatDisplayDate(r.joinedOn) : 'N/A') },
      { key: 'batch', label: 'Batch', render: (r) => mono(r.batch) },
      { key: 'beneficiary', label: 'Beneficiary', render: (r) => two(r.beneficiary, [r.bank, r.accountNumber].filter(Boolean).join(' · ') || 'No bank or account') },
      num('ranks', 'Ranks', (r) => (unworked(r) ? '' : String(r.ranks))),
      num('sum', 'Premiums (₦)', (r) => (unworked(r) ? '' : figure(r.sum))),
      num('addition', 'Addition (₦)', (r) => (unworked(r) ? '' : figure(r.addition))),
      { key: 'total', label: 'Schedule (₦)', headClassName: 'text-right', className: 'text-right', render: schedule },
    ],
    autoLoad: false, load: ({ page }) => api.get(`${BASE}?${encode({ ...now, page })}`),
    onPick: (r) => openNavip(r.memberId), rowKey: (r) => r.memberId,
    card: { title: (r) => r.name, subtitle: (r) => `${scheduleText(r)} · ${r.serviceNumber} · Batch ${r.batch}`, body: (r) => r.problem || [r.beneficiary, r.bank, r.accountNumber].filter(Boolean).join(' · ') },
    empty: { icon: 'shield-user', title: 'No Navip Records', text: now.batch || now.q ? 'Nothing fits what is chosen.' : 'Enter the dates of a member’s ranks to start.' },
    onLoaded: ({ meta, error }) => {
      if (error || left) return;
      tb.setCount(meta.total);
      said.replaceChildren(...(meta.type ? [h('div', { className: 'mb-4' }, note([`${meta.type} Nothing is worked out until there is one: `, can('claims.types') ? h('a', { href: '#claims/types?tab=types', className: LINK, text: 'Claim Type' }) : 'Claim Type', ' sets it up.'], 'info'))] : []));
      const names = (meta.batches || []).map((b) => b.batch);
      if (!batches || names.join('\n') !== batches.join('\n')) { batches = names; drawFilters(); }
    },
  });
  drawHeader();
  drawFilters();
  outlet.replaceChildren(header, said, filters, tb.el, lv.el);
  await lv.reload();
  if (intent && intent.open === 'new' && can(SCREEN, 'add') && maySearchMembers()) create();
  return () => { left = true; };

  function keep() { keepAddress(outlet, 'navip', now); }
  function again() { keep(); lv.reload({ resetPage: true }); }

  function schedule(r) {
    if (unworked(r)) return h('span', { className: 'ml-auto block max-w-[15rem] whitespace-normal text-left text-xs text-warning', text: r.problem });
    return h('span', { className: 'block' }, [
      h('span', { className: 'block font-medium', text: figure(r.total) }),
      r.problem ? h('span', { className: 'ml-auto block max-w-[15rem] whitespace-normal text-left text-xs text-warning', text: r.problem }) : null,
    ]);
  }

  function drawHeader() {
    const search = maySearchMembers();
    header.replaceChildren(pageHeader({
      title: info.title, subtitle: 'The dates each member held each rank, and what the schedule comes to',
      actions: [
        can('navip.reports') ? button({ label: 'Navip Report', icon: 'file-text', variant: 'blue', onClick: () => navigate('navip/schedule') }) : null,
        search ? button({ label: 'Open a Member', icon: 'search', onClick: open }) : null,
        search && can(SCREEN, 'add') ? button({ label: 'Create Navip Record', icon: 'plus', variant: 'primary', onClick: create }) : null,
      ].filter(Boolean),
    }));
  }

  function drawFilters() {
    const names = batches || [];
    if (now.batch && !names.includes(now.batch)) names.unshift(now.batch);
    filters.replaceChildren(filterRow([{ name: 'batch', label: 'Batch', options: [{ value: ALL, label: 'All Batches' }, ...names.map((b) => ({ value: b, label: b }))], value: now.batch || ALL }], (key, value) => {
      now.batch = value === ALL ? '' : value;
      again();
    }));
  }

  function open() {
    chooseMember({ title: 'Open a Member’s Record', text: 'A member has one record: it opens, with what its schedule comes to. One with none can be started there.', then: (n) => openNavip(n.member.id) });
  }
  function create() {
    chooseMember({
      title: 'Create Navip Record', text: 'The dates come next. A member has one record.',
      then: (n) => {
        if (n.record) { toast('This member already has a record.', 'info'); openNavip(n.member.id); return; }
        openNavipForm(n, () => openNavip(n.member.id));
      },
    });
  }
}
