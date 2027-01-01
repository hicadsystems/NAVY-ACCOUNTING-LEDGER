/*
 * Dashboard (#dashboard): the landing page, about the fund in view: its figures, what waits for a second person, what
 * stops the month from closing, and the latest postings. It shows nothing it has not been given: no figure is made up
 * or estimated, and a person who may not open Document Enquiry gets none (GET /api/dashboard).
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { avatar } from '../ui/avatar.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { getUser } from '../shell/session.js';
import { note, plural, tileRow } from './accounts-common.js';
import { dueText, standingPill } from './investments-common.js';
import { openDocument } from './accounts-document.js';
import { stamp } from './admin-common.js';

const ROW = 'flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0 hover:bg-subtle';

/** What the nightly check of the balances found last, and when: nothing is worked out here. */
function nightly(check) {
  const cls = 'mt-3 border-t border-border pt-3 text-xs text-muted-foreground';
  if (!check) return h('p', { className: cls, text: 'The nightly check of the balances has not run yet.' });
  const when = `Nightly check of the balances, ${stamp(check.at)}`;
  if (!check.differences) return h('p', { className: cls, text: `${when}: they agree with the journal.` });
  return h('p', { className: `${cls} !text-error`, role: 'alert', text: `${when}: ${plural(check.differences, 'difference')} from the journal. Tell the administrator and do not close the month.` });
}

/** Deposits due within thirty days, and those past due, for whoever may see investments. */
function dueSoon({ total, amount, within, rows }) {
  return card({
    title: `Deposits Due Within ${within} Days`, padded: false, actions: button({ label: 'All', variant: 'ghost', href: '#investments?tab=due' }),
    body: h('div', { dataset: { dueSoon: '' } }, [
      h('p', { className: 'px-4 pb-2 pt-3 text-xs text-muted-foreground', text: `${plural(total, 'deposit')}, ${formatMoney(amount)}` }),
      ...rows.map((r) => h('a', { href: `#investments/${r.id}`, className: `${ROW} first:border-t` }, [
        h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block truncate text-sm font-semibold', text: `${r.voucher} · ${r.name}` }), h('span', { className: 'block truncate text-xs text-muted-foreground', text: `Due ${dueText(r)}` })]),
        h('span', { className: 'text-right' }, [h('span', { className: 'block whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(r.principal) }), standingPill(r.standing)]),
        icon('chevron-right', 'icon flex-none text-muted-foreground'),
      ])),
    ]),
  });
}

/** The figures of loans, for whoever works in them and not in the books. */
const lending = (l) => h('div', { dataset: { lending: '' } }, tileRow([
  statTile({ money: true, label: 'Loans to Members', value: formatMoney(l.owed), icon: 'hand-coins', tone: 'brand', sub: `${plural(l.running, 'loan')} being repaid`, href: '#loans?tab=progressing' }),
  statTile({ money: true, label: 'Approved, Not Paid', value: String(l.approved), icon: 'circle-check', tone: 'secondary', sub: formatMoney(l.approvedAmount), href: can('loans.payments') ? '#loans/payments' : '#loans' }),
  statTile({ money: true, label: 'Waiting for Approval', value: String(l.waiting), icon: 'shield-check', tone: 'destructive', sub: l.waitingIn.length > 1 ? l.waitingIn.map((p) => `${p.name} ${p.count}`).join(', ') : 'Needs a second person', href: `#${(l.waitingIn[0] || { href: 'loans' }).href}` }),
]));

export async function mountDashboard(outlet, { info } = {}) {
  const title = info ? info.title : 'Dashboard';
  const nothing = (icon1, heading, text) => outlet.replaceChildren(pageHeader({ title }), card({ padded: false, body: h('div', { dataset: { dashboardEmpty: '' } }, emptyState({ icon: icon1, title: heading, text })) }));
  await load();

  async function load() {
    const d = (await api.get('/api/dashboard')).data;
    if (!d.fund) { nothing('layout-dashboard', 'Nothing to Show Yet', 'Figures appear here once a fund is set up and the accounting modules are in use.'); return; }
    const due = d.investments && d.investments.total ? dueSoon(d.investments) : null;
    const said = d.notes.map((n) => h('div', { className: 'mb-4', dataset: { yearNote: '' } }, note(n, 'quiet')));
    if (!d.figures && d.loans) { outlet.replaceChildren(pageHeader({ title, subtitle: `${d.fund} · open month ${d.month}` }), lending(d.loans), ...said, ...(due ? [due] : [])); return; }
    if (!d.figures && due) { outlet.replaceChildren(pageHeader({ title, subtitle: `${d.fund} · open month ${d.month}` }), ...said, due); return; }
    if (!d.figures && said.length) { outlet.replaceChildren(pageHeader({ title, subtitle: `${d.fund} · open month ${d.month}` }), ...said); return; }
    if (!d.figures) { nothing('layout-dashboard', 'Nothing for Your Role Yet', 'The figures of your own module appear here when it is built.'); return; }
    const f = d.figures;
    const allow = (screen, href) => (can(screen) ? `#${href}` : '');
    // the figure opens the place where all of it can be found; when it is in several, the panel under it lists them
    const one = f.waitingIn.length > 1 ? null : f.waitingIn[0] || { href: 'accounts/documents?status=waiting' };
    const tiles = [
      statTile({ money: true, label: 'Cash at Bank and Trustee', value: formatMoney(f.cash), icon: 'database', tone: 'brand', sub: `${d.fund}, to date`, href: allow('accounts.trial', 'accounts/trial-balance') }),
      f.contributions !== null
        ? statTile({ money: true, label: 'Members’ Contributions', value: formatMoney(f.contributions), icon: 'users', tone: 'secondary', sub: 'Held for members' })
        : f.loans === null ? null : statTile({ money: true, label: 'Loans to Members', value: formatMoney(f.loans), icon: 'users', tone: 'secondary', sub: 'Still to be repaid', href: allow('loans.register', 'loans?tab=progressing') }),
      f.surplus === null ? null : statTile({ money: true, label: 'Surplus This Year', value: formatMoney(f.surplus), icon: 'sliders-horizontal', tone: 'primary', sub: `Income less expenses, ${d.year}`, href: allow('accounts.yearend', 'accounts/year-end') }),
      statTile({ money: true, label: 'Waiting for Approval', value: String(f.waitingCount), icon: 'shield-check', tone: 'destructive', sub: one ? 'Needs a second person' : 'Needs a second person, listed below', href: one ? `#${one.href}` : '' }),
    ].filter(Boolean);
    const head = [pageHeader({ title, subtitle: `${d.fund} · open month ${d.month}` }), tileRow(tiles), ...said];
    if (!f.hasBooks && !f.openingLoaded) {
      outlet.replaceChildren(...head, card({
        padded: false,
        body: emptyState({
          icon: 'upload', title: 'Open Balance Is Not Loaded', text: `${d.fund} has no balances yet. Load them before anything is posted.`,
          action: can('accounts.opening') ? button({ label: 'Open Balance', icon: 'upload', variant: 'primary', href: '#accounts/opening' }) : null,
        }),
      }));
      return;
    }

    const words = (heading, text, value) => [
      h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block truncate text-sm font-semibold', text: heading }), h('span', { className: 'block truncate text-xs text-muted-foreground', text })]),
      value ? h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(value) }) : null,
      icon('chevron-right', 'icon flex-none text-muted-foreground'),
    ];
    const row = (inner, { documentId, href }) => (href ? h('a', { href: `#${href}`, className: ROW }, inner) : h('button', { type: 'button', className: ROW, onClick: () => openDocument(documentId, { onChange: load }) }, inner));
    const me = (getUser() || {}).username;
    const panel = (heading, body, links = []) => card({ title: heading, padded: false, body, actions: links.length ? links.map(([label, href]) => button({ label, variant: 'ghost', href })) : null });

    const waiting = panel('Waiting for Approval', f.waiting.length
      ? f.waiting.map((w) => row([
        avatar({ name: w.by ? w.by.name : '', initials: w.by ? w.by.initials : '', src: w.by ? w.by.photo : null, size: 'xs', className: 'shadow-none ring-0' }),
        ...words(w.title, `${w.text} · entered by ${w.by && w.by.username === me ? 'you' : w.by ? w.by.name : 'someone'}`, w.amount),
      ], w))
      : emptyState({ icon: 'circle-check', title: 'Nothing Is Waiting' }), f.waitingCount > f.waiting.length ? f.waitingIn.map((p) => [one ? 'All' : p.name, `#${p.href}`]) : []);
    const monthEnd = f.monthEnd ? panel(`Month End Processing, ${d.month}`, h('div', { className: 'p-4 text-sm' }, [
      h('p', { text: f.monthEnd.blocking ? `${plural(f.monthEnd.blocking, 'check still stops', 'checks still stop')} the month from being closed.` : f.monthEnd.withYear ? 'Nothing here stops December from being closed. It closes with the year, on Year End Processing.' : 'Nothing here stops the month from being closed. Month End Processing works out its balances again.' }),
      h('ul', { className: 'mt-2 space-y-1.5' }, f.monthEnd.checks.map((c) => h('li', { className: 'flex items-start gap-2' }, [icon('circle-alert', 'icon mt-0.5 flex-none text-warning'), h('span', { text: c })]))),
      nightly(f.monthEnd.lastCheck),
    ]), [['Open', '#accounts/month-end']]) : null;
    const latest = panel('Latest Postings', f.latest.length
      ? f.latest.map((p) => row(words(`${p.number} · ${p.narration}`, `${formatDisplayDate(p.date)} · ${p.kindLabel}`, p.amount), { documentId: p.id }))
      : emptyState({ icon: 'file-text', title: 'Nothing Is Posted Yet' }), [['All Documents', '#accounts/documents']]);
    outlet.replaceChildren(...head, h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [h('div', { className: 'min-w-0 space-y-4' }, [waiting, monthEnd]), h('div', { className: 'min-w-0 space-y-4' }, [due, latest])]));
  }
}
