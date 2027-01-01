/* The Loans tab of a member's record: what they owe in every fund the person asking may work in, loan by loan. */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { amount, lineTable, mono, note } from './accounts-common.js';
import { BASE, LINK, figure, openLoan, standingPill, two } from './loans-common.js';
import { openPosted } from './loans-posted.js';
import { openApplication } from './loans-forms.js';

export async function drawMemberLoans(box, m) {
  const d = (await api.get(`${BASE}/members/${m.id}`)).data;
  const apply = can('loans.register', 'add') && !m.mine ? button({ label: 'Loan Application', icon: 'plus', variant: 'primary', onClick: () => openApplication({ member: m, onSaved: ({ id }) => openLoan({ id }) }) }) : null;
  const open = (l) => h('button', { type: 'button', className: `${LINK} text-left`, text: l.type, onClick: () => openLoan(l) });
  const refund = (r) => (can('loans.payments') ? h('button', { type: 'button', className: LINK, text: r.cheque, onClick: () => openPosted('refunds', r, () => drawMemberLoans(box, m)) }) : r.cheque);
  box.replaceChildren(h('div', { className: 'space-y-4', dataset: { memberLoans: '' } }, [
    ...d.credit.map((c) => note(`${formatMoney(c.amount)} above what was owed stands in credit in ${c.fund}. It goes to the next loan there, or is given back with Loan Refund.`, 'info')),
    d.loans.length ? card({
      title: 'Loans', actions: apply ? [apply] : null,
      body: lineTable({
        columns: [{ label: 'Loan Type', render: (l) => h('span', { className: 'block' }, [open(l), h('span', { className: 'block text-xs text-muted-foreground', text: l.fund })]) }, { label: 'Application', render: (l) => two(l.number, l.batch ? `Batch ${l.batch}` : '') }, { label: 'Tenure (Months)', num: true, render: (l) => String(l.months) }, { label: 'Amount (₦)', num: true, render: (l) => amount(l.amount) },
          { label: 'Monthly (₦)', num: true, render: (l) => amount(l.monthly) }, { label: 'Balance Owed (₦)', num: true, render: (l) => (l.owed === null ? 'N/A' : figure(l.owed)) }, { label: 'Status', render: (l) => standingPill(l.standing) }],
        rows: d.loans, foot: ['Total', '', '', '', '', figure(d.owed), ''], phone: (l) => ({ title: open(l), subtitle: `${l.fund} · ${l.standing.label}`, amounts: [['Amount', amount(l.amount)], ['Monthly', amount(l.monthly)], ['Balance Owed', l.owed === null ? '' : figure(l.owed)]] }),
      }),
    }) : h('div', { className: CARD }, emptyState({ icon: 'hand-coins', title: 'No Loans', text: 'This member has no loan in the funds you work in.', action: apply })),
    d.refunds.length ? card({
      title: 'Loan Refunds',
      body: lineTable({
        columns: [{ label: 'Cheque Date', render: (r) => formatDisplayDate(r.date) }, { label: 'Cheque No', render: (r) => refund(r) }, { label: 'Fund', render: (r) => r.fund }, { label: 'Document', render: (r) => (r.document ? mono(r.document.number) : 'N/A') }, { label: 'Amount (₦)', num: true, render: (r) => amount(r.amount) }, { label: 'Status', render: (r) => standingPill(r.standing) }],
        rows: d.refunds, phone: (r) => ({ title: refund(r), subtitle: `${formatDisplayDate(r.date)} · ${r.fund} · ${r.standing.label}`, amounts: [['Amount', amount(r.amount)]] }),
      }),
    }) : null,
  ]));
}
