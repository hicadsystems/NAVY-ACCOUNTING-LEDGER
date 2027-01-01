/* The Claims tab of a member's record: every claim made for the member, each opening its page. */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { lineTable } from './accounts-common.js';
import { LINK } from './loans-common.js';
import { BASE, claimPill, figure, openClaim, two } from './claims-common.js';
import { openClaimForm } from './claims-forms.js';

export async function drawMemberClaims(box, m) {
  const d = (await api.get(`${BASE}/members/${m.id}`)).data;
  const apply = can('claims.register', 'add') && !m.mine
    ? button({ label: 'Claim Application', icon: 'plus', variant: 'primary', onClick: () => openClaimForm({ member: { id: m.id, serviceNumber: m.serviceNumber, name: m.name }, onSaved: ({ id }) => openClaim(id) }) })
    : null;
  const open = (c) => h('a', { href: `#claims/${c.id}`, className: `${LINK} text-left`, text: c.type });
  box.replaceChildren(h('div', { className: 'space-y-4', dataset: { memberClaims: String(d.claims.length) } }, [
    d.claims.length ? card({
      title: 'Claims', actions: apply ? [apply] : null,
      body: lineTable({
        columns: [
          { label: 'Claim Type', render: (c) => h('span', { className: 'block' }, [open(c), h('span', { className: 'block text-xs text-muted-foreground', text: [c.dependant ? `for ${c.dependant}` : c.reason, c.fund].filter(Boolean).join(' · ') })]) },
          { label: 'Claim No', render: (c) => two(c.number, c.batch ? `Batch ${c.batch}` : '') }, { label: 'Date', render: (c) => formatDisplayDate(c.date) },
          { label: 'Claim (₦)', num: true, render: (c) => figure(c.gross) }, { label: 'Deduction (₦)', num: true, render: (c) => figure(c.deducted) }, { label: 'Amount Due (₦)', num: true, render: (c) => figure(c.due) },
          { label: 'Status', render: (c) => claimPill(c.standing) },
        ],
        rows: d.claims, phone: (c) => ({ title: open(c), subtitle: [c.number, formatDisplayDate(c.date), c.standing.label].join(' · '), amounts: [['Claim', figure(c.gross)], ['Deduction', figure(c.deducted)], ['Amount Due', figure(c.due)]] }),
      }),
    }) : h('div', { className: CARD }, emptyState({ icon: 'file-text', title: 'No Claims', text: 'No claim was made for this member.', action: apply })),
  ]));
}
