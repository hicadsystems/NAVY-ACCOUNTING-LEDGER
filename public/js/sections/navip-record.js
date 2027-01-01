/*
 * One member's Navip record (#navip/<member>): the schedule worked out step by step from the dates of their ranks and the NAVIP fund's
 * Pay Per-Rank, the record with whom it pays, the ranks and their dates, and what it was before each change; printed, and changed by
 * those who may. A member with no record is offered one.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { lineTable, mono, note, signed } from './accounts-common.js';
import { LINK, printButton } from './loans-common.js';
import { claimPill, openClaim } from './claims-common.js';
import { openClaimForm } from './claims-forms.js';
import { BASE, SCREEN, navipWorking, openNavipForm } from './navip-common.js';

export async function mountNavipRecord(outlet, { params }) {
  const url = `${BASE}/${encodeURIComponent(params.id)}`;
  let n;
  let left = false;
  const back = () => h('a', { href: '#navip', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Navip']);
  try { n = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'shield-user', title: 'No Such Member', text: err.message })));
    return null;
  }
  const head = h('div');
  const body = h('div');
  outlet.replaceChildren(back(), head, body);
  draw();
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the record.', 'error'); return; }
    if (left) return;
    n = next;
    draw();
  }
  function edit() { openNavipForm(n, load); }

  function draw() {
    const m = n.member;
    const r = n.record;
    const title = `Navip · ${m.name}`;
    if (!r) {
      head.replaceChildren(pageHeader({ title, subtitle: [m.serviceNumber, m.rank].filter(Boolean).join(' · ') }));
      body.replaceChildren(h('div', { className: 'grid grid-cols-5 items-start gap-4 phone:grid-cols-1', dataset: { navip: 'none' } }, [
        h('div', { className: `${CARD} col-span-3 overflow-hidden phone:col-span-1` }, emptyState({
          icon: 'shield-user', title: 'No Navip Record', text: 'This member has none yet. Enter the date of each rank held to work out the schedule.',
          action: can(SCREEN, 'add') ? button({ label: 'Enter the Dates', icon: 'plus', variant: 'primary', onClick: edit }) : null,
        })),
        h('div', { className: 'col-span-2 min-w-0 phone:col-span-1' }, card({ title: 'The Member', body: facts(memberFacts()) })),
      ]));
      return;
    }
    const c = n.claim;
    head.replaceChildren(h('div', { dataset: { navip: 'record' } }, [
      pageHeader({ title, subtitle: [m.serviceNumber, m.rank, `batch ${r.batch}`].filter(Boolean).join(' · '), actions: actions() }),
      h('div', { className: '-mt-2 mb-4 flex flex-wrap items-center gap-2' }, [pill(`Batch ${r.batch}`, 'neutral'), c ? claimPill(c.standing) : null, n.type ? h('span', { className: 'text-sm text-muted-foreground', text: `${n.type.name}, ${n.type.fund}` }) : null]),
    ]));
    body.replaceChildren(h('div', { className: 'grid grid-cols-5 items-start gap-4 phone:grid-cols-1' }, [
      h('div', { className: 'col-span-3 min-w-0 space-y-4 phone:col-span-1' }, [
        card({ title: 'The Schedule and Its Working', body: navipWorking(n.working) }),
        card({ title: 'History', body: history() }),
      ]),
      h('div', { className: 'col-span-2 min-w-0 space-y-4 phone:col-span-1' }, [
        card({ title: 'The Record', body: facts(recordFacts()) }),
        card({ title: 'Ranks and Dates', body: facts(r.ranks.length ? r.ranks.map((x) => [x.name, formatDisplayDate(x.from)]) : [['Ranks', 'None dated']]) }),
        c ? card({ title: 'The Claim', body: facts([['Claim No', can('claims.register') ? h('a', { href: `#claims/${c.id}`, className: LINK, text: c.number }) : c.number], ['Status', claimPill(c.standing)]]) }) : null,
      ]),
    ]));
  }

  function actions() {
    const m = n.member;
    const c = n.claim;
    const list = [];
    if (can(SCREEN, 'edit')) list.push(button({ label: 'Change Dates', icon: 'pencil', onClick: edit }));
    list.push(printButton('Print', 'Navip Schedule', () => `${url}/print`, `NAVY-LEDGER_navip_${m.serviceNumber}`.replace(/[^A-Za-z0-9_-]+/g, '-'), 'blue'));
    if (c && can('claims.register')) list.push(button({ label: 'Open the Claim', icon: 'file-text', variant: 'primary', onClick: () => openClaim(c.id) }));
    else if (!c && can('claims.register', 'add')) list.push(button({ label: 'Make the Claim', icon: 'plus', variant: 'primary', onClick: () => openClaimForm({ member: { id: m.id, serviceNumber: m.serviceNumber, name: m.name }, onSaved: ({ id }) => openClaim(id) }) }));
    return list;
  }

  function memberFacts() {
    const m = n.member;
    return [
      ['Service Number', m.serviceNumber], ['Name', can('members.register') ? h('a', { href: `#members/${m.id}`, className: LINK, text: m.name }) : m.name], ['Employment Date', formatDisplayDate(m.joinedOn)],
      ['Current Rank', m.rank], ['Date Left', formatDisplayDate(m.dateLeft)],
    ];
  }
  function recordFacts() {
    const r = n.record;
    return [
      ...memberFacts(), ['Beneficiary', r.beneficiary], ['Bank Name', r.bank], ['Account Number', r.accountNumber ? mono(r.accountNumber) : ''], ['Batch', r.batch],
      ['Entered By', signed(r.enteredBy, r.enteredAt)], ...(r.changedBy ? [['Changed By', signed(r.changedBy, r.changedAt)]] : []),
    ];
  }

  /** What the record was before each change, the latest first. */
  function history() {
    const list = n.history;
    if (!list.length) return h('p', { className: 'text-sm text-muted-foreground', text: 'Not changed since it was entered.' });
    const who = (p) => (p ? p.name : 'N/A');
    return h('div', { className: 'space-y-3', dataset: { history: String(list.length) } }, [
      h('p', { className: 'text-xs text-muted-foreground', text: 'Each row is the record as it was, until the change made by the person named.' }),
      lineTable({
        columns: [
          { label: 'Version', render: (x) => String(x.version) }, { label: 'Batch', render: (x) => mono(x.batch) },
          { label: 'Beneficiary', className: 'min-w-[9rem]', render: (x) => h('span', {}, [x.beneficiary, h('span', { className: 'block text-xs text-muted-foreground', text: [x.bank, x.accountNumber].filter(Boolean).join(' · ') || 'No bank or account' })]) },
          { label: 'Ranks and Dates', className: 'break-words text-xs', render: (x) => x.ranks || 'None' },
          { label: 'As It Was', className: 'text-xs', render: (x) => h('span', {}, [who(x.wasBy), h('span', { className: 'block text-muted-foreground', text: formatDisplayDate(x.wasAt) })]) },
          { label: 'Changed By', className: 'text-xs', render: (x) => who(x.replacedBy) },
        ],
        rows: list,
        phone: (x) => ({ title: `Version ${x.version} · Batch ${x.batch}`, subtitle: x.ranks || 'No rank dated', amounts: [['Beneficiary', x.beneficiary], ['Bank', [x.bank, x.accountNumber].filter(Boolean).join(' · ')], ['As It Was', `${who(x.wasBy)}, ${formatDisplayDate(x.wasAt)}`], ['Changed By', who(x.replacedBy)]] }),
      }),
      note('A change needs no approval: it moves no money. What was changed is kept here and in the audit trail.', 'quiet'),
    ]);
  }
}
