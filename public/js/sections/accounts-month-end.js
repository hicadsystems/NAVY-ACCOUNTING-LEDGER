/*
 * Month End Processing (#accounts/month-end): what still stops the open month of the fund in view from being closed, who asked
 * for it to be closed, and the months closed already. One person asks, another approves; a closed month stays closed. December
 * closes with its year, on Year End Processing: here it only shows its checks.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { byline } from '../ui/byline.js';
import { facts } from '../ui/facts.js';
import { listView } from '../ui/list-view.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';
import { navigate } from '../core/router.js';
import { reloadFunds } from '../shell/fund.js';
import { askReason, attempt, checkRow, confirmAnd, note, ownNote, plural } from './accounts-common.js';

const SCREEN = 'accounts.monthend';
const OWN = 'You asked for this, so another person must approve it.';

export async function mountMonthEnd(outlet) {
  const top = h('div');
  const closed = listView({
    columns: [
      { key: 'month', label: 'Month', render: (m) => m.month }, { key: 'closedBy', label: 'Closed By', render: (m) => (m.closedBy ? byline(m.closedBy) : ''), className: 'font-normal' },
      { key: 'approvedBy', label: 'Approved By', render: (m) => (m.approvedBy ? byline(m.approvedBy) : '') }, { key: 'closedAt', label: 'Closed On', render: (m) => formatDisplayDate(m.closedAt) },
    ],
    load: ({ page }) => api.get(`/api/periods/closed?page=${page}`),
    onPick: (m) => {
      const dlg = openDialog({
        title: m.month, size: 'sm',
        body: [facts([['Status', m.withYear ? `Closed with the year ${m.period.slice(0, 4)}` : 'Closed'], ['Closed By', byline(m.closedBy)], ['Approved By', byline(m.approvedBy)], ['Closed On', formatDisplayDate(m.closedAt)]]), h('p', { className: 'mt-3 text-sm text-muted-foreground', text: 'Nothing can be posted to a closed month. A correction goes to the open month.' })],
      });
      dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
    },
    card: { title: (m) => m.month, subtitle: (m) => `Closed ${formatDisplayDate(m.closedAt)}`, aside: () => pill('Closed', 'neutral') },
    empty: { icon: 'history', title: 'No Month Closed Yet' },
  });
  await load();
  outlet.replaceChildren(top, h('h2', { className: 'mb-3 mt-6 text-sm font-semibold', text: 'Closed Months' }), closed.el);

  async function load() {
    const m = (await api.get('/api/periods/month-end')).data;
    const buttons = [];
    const add = (o) => buttons.push(button(o));
    if (m.withYear) {
      if (can('accounts.yearend')) add({ label: 'Year End Processing', icon: 'lock', variant: 'primary', onClick: () => navigate('accounts/year-end') });
    } else if (m.request) {
      if (can(SCREEN, 'approve') && !m.request.own) add({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: () => reject(m) });
      if (can(SCREEN, 'approve') || m.request.own) add({ label: 'Approve and Close Month', icon: 'shield-check', variant: 'primary', disabled: m.request.own, attrs: { title: m.request.own ? OWN : undefined }, onClick: () => approve(m) });
    } else if (can(SCREEN, 'add')) add({ label: `Send ${m.month} for Closing`, icon: 'check', variant: 'primary', disabled: m.blocking > 0, onClick: () => send(m) });

    const stops = `${plural(m.blocking, 'check stops', 'checks stop')} it.`;
    const banners = [];
    // closing before the last day is allowed, and said twice: here and where it is confirmed
    const early = m.begun && !m.ended ? `${m.month} has not ended: its last day is ${formatDisplayDate(m.lastDay)}. Once it is closed, nothing more dated in it can be posted.` : '';
    if (m.withYear) banners.push(note(m.request ? `${m.withYear} It has been sent, and waits there.` : m.withYear, 'info'));
    else if (m.request) banners.push(m.request.own ? ownNote('this request') : note(`${m.request.by ? m.request.by.name : 'Someone'} asked for ${m.month} to be closed on ${formatDisplayDate(m.request.at)}.`));
    if (m.blocking) banners.push(note(`${m.month} cannot be closed yet: ${stops}`, 'error'));
    if (early && !m.withYear) banners.push(note(early));
    if (!m.blocking && !m.request) banners.push(note(`Nothing stops ${m.month} from being closed.`, 'success'));
    top.replaceChildren(
      pageHeader({ title: `Month End Processing, ${m.month}`, subtitle: `${m.fund}: close the open month and move to ${m.next}`, actions: buttons }),
      h('div', { className: 'space-y-4' }, [
        ...banners,
        ...m.notes.map((n) => note(n, 'quiet')),
        card({ title: 'Before the Month Is Closed', padded: false, body: m.checks.map(checkRow) }),
        note(m.withYear ? 'Once December is closed nothing more can be posted to the year, and it is not opened again.' : 'Closing posts nothing. Once a month is closed nothing more can be posted to it, and it is not opened again.', 'quiet'),
      ])
    );

    async function send() {
      if (!(await confirmDialog({ title: 'Send for Closing', message: `Ask for ${m.month} of ${m.fund} to be closed? A second person approves it.${early ? ` ${early}` : ''}`, confirmLabel: 'Send' }))) return;
      const { error } = await attempt(buttons, () => api.post('/api/periods/month-end'));
      if (!error) toast('Month-end sent for approval.');
      await load();
    }
    async function approve() {
      let done = null;
      const ok = await confirmAnd({
        reason: `Close ${m.month} of ${m.fund}. ${early || 'Nothing more can then be posted to it.'}`, confirmLabel: 'Approve and Close', buttons,
        work: async () => { done = (await api.post('/api/periods/month-end/approve')).data; },
      });
      if (!ok) { await load(); return; }
      toast(`${done.closed} is closed. ${done.open} is now open.`);
      await reloadFunds(); // the open month in the top bar; it draws this page again
    }
    async function reject() {
      if (!(await askReason({ title: 'Reject Month-End', text: 'The month stays open.', label: 'Reject', work: (reason) => api.post('/api/periods/month-end/reject', { reason }) }))) return;
      toast('Month-end rejected. The month stays open.', 'info');
      await load();
    }
  }
}
