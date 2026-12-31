/*
 * Year End Processing (#accounts/year-end): the income, expenses and surplus of the open month's year, what still stands before
 * its close, and exactly what closing it posts. The year closes with December: one person sends it, another approves, and the
 * document, December and January are done together or not at all. Below, the years closed already, each with its printout.
 *
 * What is sent and approved is what is on this page: its stamp goes with it, and figures that changed since are refused.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { byline } from '../ui/byline.js';
import { card } from '../ui/card.js';
import { confirmDialog } from '../ui/confirm.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pill } from '../ui/pill.js';
import { statTile } from '../ui/stat-tile.js';
import { toast } from '../ui/toast.js';
import { getFund, reloadFunds } from '../shell/fund.js';
import { openDocument } from './accounts-document.js';
import { askReason, attempt, checkRow, confirmAnd, documentLines, mono, note, num, ownNote, plural, tileRow } from './accounts-common.js';

const SCREEN = 'accounts.yearend';
const OWN = 'You asked for this, so another person must approve it.';
const above = (decimal) => decimal.replace('-', '');
const nil = (y) => (y.side ? y.side : 'Neither');

export async function mountYearEnd(outlet) {
  const top = h('div');
  const closed = listView({
    columns: [
      { key: 'year', label: 'Year', render: (y) => y.year }, { key: 'side', label: 'Result', render: nil }, num('moved', 'Amount (₦)', (y) => formatMoney(above(y.moved), { symbol: false })),
      { key: 'number', label: 'Document No', render: (y) => (y.number ? mono(y.number) : 'None') },
      { key: 'approvedBy', label: 'Approved By', render: (y) => (y.approvedBy ? byline(y.approvedBy) : '') }, { key: 'closedAt', label: 'Closed On', render: (y) => formatDisplayDate(y.closedAt) },
    ],
    load: ({ page }) => api.get(`/api/periods/years?page=${page}`),
    onPick: (y) => openYear(y.year),
    card: { title: (y) => y.year, subtitle: (y) => `${y.side ? `${y.side} ${formatMoney(above(y.moved))}` : 'Neither surplus nor deficit'} · closed ${formatDisplayDate(y.closedAt)}`, aside: () => pill('Closed', 'neutral') },
    empty: { icon: 'history', title: 'No Year Closed Yet' },
  });
  await load();
  outlet.replaceChildren(top, h('h2', { className: 'mb-3 mt-6 text-sm font-semibold', text: 'Closed Years' }), closed.el);

  async function load() {
    const y = (await api.get('/api/periods/year-end')).data;
    const title = `Year End Processing, ${y.year}`;
    if (!y.hasPostings) {
      top.replaceChildren(pageHeader({ title, subtitle: y.fund }), card({ padded: false, body: emptyState({ icon: 'list', title: 'Nothing to Close', text: 'The year-end figures appear once the fund has postings.' }) }));
      return;
    }
    const buttons = [];
    const add = (o) => buttons.push(button(o));
    if (y.request) {
      if (can(SCREEN, 'approve') && !y.request.own) add({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: () => reject() });
      if (can(SCREEN, 'approve') || y.request.own) add({ label: 'Approve and Close Year', icon: 'shield-check', variant: 'primary', disabled: y.request.own, attrs: { title: y.request.own ? OWN : undefined }, onClick: () => approve() });
    } else if (can(SCREEN, 'add')) add({ label: 'Update Year', icon: 'lock', variant: 'primary', disabled: y.blocking > 0, onClick: () => send() });

    const early = y.december && y.begun && !y.ended ? `${y.year} has not ended: its last day is ${formatDisplayDate(y.lastDay)}. Once it is closed, nothing more dated in it can be posted.` : '';
    const banners = [];
    if (y.request) banners.push(y.request.own ? ownNote('this request') : note(`${y.request.by ? y.request.by.name : 'Someone'} asked for ${y.year} to be closed on ${formatDisplayDate(y.request.at)}.`));
    if (y.blocking) banners.push(note(`${y.year} cannot be closed yet: ${plural(y.blocking, 'check stops', 'checks stop')} it.`, 'error'));
    if (early) banners.push(note(early));
    if (!y.blocking && !y.request) banners.push(note(`Nothing stops ${y.year} from being closed.`, 'success'));
    if (!y.december) banners.push(note(`The year closes with December. What is shown is what would be posted as the books stand in ${y.month}.`, 'quiet'));

    const deficit = y.surplus.startsWith('-');
    top.replaceChildren(
      pageHeader({ title, subtitle: `${y.fund}: the year's surplus and the close of the year`, actions: buttons.length ? buttons : null }),
      tileRow([
        statTile({ money: true, label: `Income, ${y.year}`, value: formatMoney(y.income), icon: 'plus', tone: 'brand' }),
        statTile({ money: true, label: `Expenses, ${y.year}`, value: formatMoney(y.expenses), icon: 'check', tone: 'secondary' }),
        statTile({ money: true, label: deficit ? 'Deficit' : 'Surplus', value: formatMoney(above(y.surplus)), icon: 'database', tone: 'primary', sub: y.december ? 'Income less expenses of the year' : 'Income less expenses, to date' }),
      ]),
      h('div', { className: 'space-y-4' }, [
        ...banners,
        card({ title: 'Before the Year Is Closed', padded: false, body: y.checks.map(checkRow) }),
        h('div', { dataset: { yearPosting: '' } }, card({ title: 'What Will Be Posted', body: posting(y) })),
        note('Closing the year closes December and opens January. Income and expenses start again at nil; every other balance goes on. A closed year is not opened again.', 'quiet'),
      ])
    );

    async function send() {
      const what = y.closing.lines.length ? '' : ' There is nothing to post, so it closes with no document.';
      if (!(await confirmDialog({ title: 'Send the Year for Closing', message: `Ask for ${y.year} of ${y.fund} to be closed, with December? A second person approves it.${what}${early ? ` ${early}` : ''}`, confirmLabel: 'Send' }))) return;
      const { error } = await attempt(buttons, () => api.post('/api/periods/year-end', { stamp: y.closing.stamp }));
      if (!error) toast('Year-end sent for approval.');
      await load();
    }
    async function approve() {
      let done = null;
      const goes = y.closing.side ? ` Its ${y.closing.side.toLowerCase()} of ${formatMoney(above(y.closing.moved))} goes to the Surplus Account.` : '';
      const ok = await confirmAnd({
        reason: `Close ${y.year} of ${y.fund}, with December.${goes} ${early || 'Nothing more can then be posted to it.'}`, confirmLabel: 'Approve and Close', buttons,
        work: async () => { done = (await api.post('/api/periods/year-end/approve', { stamp: y.closing.stamp })).data; },
      });
      if (!ok) { await load(); return; }
      toast(done.number ? `${done.year} is closed by ${done.number}. ${done.open} is now open.` : `${done.year} is closed. There was nothing to post. ${done.open} is now open.`);
      await reloadFunds(); // the open month in the top bar; it draws this page again
    }
    async function reject() {
      if (!(await askReason({ title: 'Reject Year-End', text: 'The year and its December stay open.', label: 'Reject', work: (reason) => api.post('/api/periods/year-end/reject', { reason }) }))) return;
      toast('Year-end rejected. The year stays open.', 'info');
      await load();
    }
  }
}

/** The document the close makes, before it is made. */
function posting(y) {
  const c = y.closing;
  if (!c.lines.length) return emptyState({ icon: 'list', title: 'Nothing to Post', text: 'Nothing stands on the income and expense accounts, so the year closes with no document.' });
  const where = c.account ? `${c.account.code} ${c.account.name}, the fund’s Surplus Account` : 'the fund’s Surplus Account, which is not set yet';
  return h('div', { className: 'space-y-3' }, [
    h('p', { className: 'text-sm text-muted-foreground', text: `One document dated ${formatDisplayDate(c.date)} takes every income and expense account to nil. ${c.side ? `The ${c.side.toLowerCase()} of ${formatMoney(above(c.moved))} goes to ${where}.` : 'Income and expenses are the same, so nothing goes to the Surplus Account.'}` }),
    c.earlier ? note(`Years before ${y.year} were closed as months only, and their income and expenses still stand. ${formatMoney(above(c.earlier))} of this is their ${c.earlier.startsWith('-') ? 'deficit' : 'surplus'}.`, 'info') : null,
    documentLines(c.lines, c),
  ]);
}

/** One closed year: what it took to nil, who closed it, and the paper. */
async function openYear(year) {
  const dlg = openDialog({ title: `Year ${year}`, size: '2xl' });
  const close = button({ label: 'Close', variant: 'outline', onClick: () => dlg.close() });
  dlg.setFooter([close]);
  let y;
  try {
    y = (await api.get(`/api/periods/years/${year}`)).data;
  } catch (err) {
    dlg.setBody(note(err.message || 'The year could not be read.', 'error'));
    return;
  }
  dlg.setBody(h('div', { className: 'space-y-4' }, [
    h('div', { className: 'grid grid-cols-2 gap-x-6 phone:grid-cols-1' }, [
      facts([['Income', formatMoney(y.incomeTotal)], ['Expenses', formatMoney(y.expensesTotal)], [y.side || 'Surplus', formatMoney(above(y.moved))], ['Taken To', y.side && y.account ? `${y.account.code} ${y.account.name}` : 'Nothing to take']]),
      facts([['Document No', y.number || 'None'], ['Closed By', byline(y.closedBy)], ['Approved By', byline(y.approvedBy)], ['Closed On', formatDisplayDate(y.closedAt)]]),
    ]),
    y.lines.length ? documentLines(y.lines, { debit: y.total, credit: y.total }) : note('Nothing stood on the income and expense accounts, so the year closed with no document.', 'quiet'),
  ]));
  dlg.setFooter([
    close,
    ...(y.documentId && can('accounts.documents') ? [button({ label: 'Open Document', icon: 'file-text', variant: 'outline', onClick: () => { dlg.close(); openDocument(y.documentId); } })] : []),
    button({ label: 'Print What Was Closed', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: `/api/periods/years/${year}/print`, title: `Year ${year}`, filename: `NAVY-LEDGER_${getFund().code}_year-closed_${year}.pdf` }) }),
  ]);
}
