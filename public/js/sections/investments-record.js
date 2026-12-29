/*
 * One investment (#investments/<id>): what was placed, everything that happened to it with the document each posted, and what
 * may be done now. The second person sees the lines that will be posted before approving them. What was posted last can be
 * reversed, whole; that too is approved by another person. The server checks all of it again.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { factPanels } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { amount, askReason, attempt, confirmAnd, lineTable, note, ownNote, plural, signed } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { BASE, SCREEN, dueText, standingPill, units } from './investments-common.js';
import { openEvent } from './investments-forms.js';

const LINK = 'font-semibold underline underline-offset-2';
const STATUS = { waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'info'] };
const ACTS = { interest: ['Interest Received', 'download', 'outline'], 'taken-back': ['Take Back', 'log-out', 'outline'], 'rolled-over': ['Roll Over', 'refresh-cw', 'primary'], dividend: ['Dividend Received', 'download', 'primary'] };
const RED = '!text-destructive';

export async function mountInvestment(outlet, { params }) {
  const url = `${BASE}/${encodeURIComponent(params.id)}`;
  let i;
  let left = false;
  const back = () => h('a', { href: '#investments', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Investment Register']);
  try { i = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'trending-up', title: 'Not in This Fund', text: err.message })));
    return null;
  }
  draw();
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the investment.', 'error'); return; }
    if (left) return;
    i = next;
    draw();
  }

  function draw() {
    outlet.replaceChildren(h('div', { dataset: { investment: i.status } }, [
      back(),
      pageHeader({ title: `${i.voucher} · ${i.name}`, actions: actions() }),
      h('div', { className: '-mt-2 mb-4 flex flex-wrap items-center gap-2' }, [standingPill(i.standing), h('span', { className: 'text-sm text-muted-foreground', text: `${i.kindName} · ${i.fund}` })]),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()),
      waits(),
      h('div', { className: 'mb-4' }, card({ title: 'What Was Placed', body: factPanels(panels()) })),
      card({ title: 'All That Happened', padded: false, body: i.events.length ? i.events.map(event).reverse() : emptyState({ icon: 'history', title: 'Nothing Yet', text: 'Interest and what is taken back appear here.' }) }),
    ]));
  }

  // ---- what it is ----

  function panels() {
    const money = i.kind === 'money';
    return [
      { title: i.kindName, rows: [
        ['Date', formatDisplayDate(i.date)], [money ? 'Deposit Bank' : 'Company', money ? i.name : `${i.name} (${i.stock})`], ...(money ? [] : [['Registrar', i.registrar], ['Unit', units(i.units)]]), ['Voucher', i.voucher], ['Remarks', i.remark],
        ['Amount', formatMoney(i.amount)], ...(money ? [['Due Date', dueText(i)], ['Tenure', plural(i.days, 'day')], ['Interest Rate', `${i.rate}% a year`]] : []), ['Cheque No', i.cheque],
      ] },
      { title: 'What Became of It', rows: [
        ['Standing', formatMoney(i.principal)], ...(money ? [['Matured Amount', i.matured ? formatMoney(i.matured) : ''], ['Closed', formatDisplayDate(i.closedOn)]] : []), [money ? 'Interest Received' : 'Dividends Received', i.interest ? formatMoney(i.interest) : ''], ['Receiving Bank', i.receiving],
        ['Ledger Account', i.account ? `${i.account.code} ${i.account.name}` : ''], ...(i.parent ? [['Rolled Over From', h('a', { href: `#investments/${i.parent.id}`, className: LINK, text: i.parent.voucher })]] : []),
      ] },
    ];
  }

  function notes() {
    const placing = i.events.find((e) => e.kind === 'placing');
    return [
      i.status === 'rejected' && placing ? note(`Rejected by ${placing.decidedBy ? placing.decidedBy.name : 'someone'}: ${placing.rejectReason} Enter it again if it is still to be placed.`, 'error') : null,
      i.origin === 'brought' ? note('It was in the books before the register: brought in with the opening balances. The placement itself is in the old books.', 'info') : null,
      i.compare ? note(`For comparison only: ${i.compare.rate}% simple interest on ${formatMoney(i.compare.amount)} for ${plural(i.compare.days, 'day')} of a 365-day year is ${formatMoney(i.compare.interest)}. The interest entered is what the bank’s paper says.`, 'quiet') : null,
      i.can.blocked && can(SCREEN, 'edit') ? note(i.can.blocked, 'quiet') : null,
    ].filter(Boolean);
  }

  // ---- what may be done now ----

  function actions() {
    const list = i.can.enter.map((kind) => button({ label: ACTS[kind][0], icon: ACTS[kind][1], variant: ACTS[kind][2], onClick: () => openEvent({ investment: i, kind, onSaved: load }) }));
    if (i.can.reverse) list.unshift(button({ label: 'Reverse the Last Entry', icon: 'rotate-ccw', onClick: askReversal }));
    return list;
  }

  async function askReversal() {
    const e = i.events.find((x) => x.id === i.can.reverse);
    if (await askReason({ title: 'Reverse the Last Entry', text: `${e.name}, ${formatDisplayDate(e.date)}, ${e.reference}. Once a second person approves, the opposite entry is posted and this one stays in the books beside it.`, label: 'Ask for the Reversal', work: (reason) => api.post(`${url}/reversal`, { version: i.version, eventId: e.id, reason }) })) toast('The reversal was sent for approval.');
    await load();
  }

  /** What waits for the second person: what it says, what it posts, and the two answers. */
  function waits() {
    const e = i.events.find((x) => x.status === 'waiting' || (x.reversal && x.reversal.waiting));
    if (!e) return null;
    const reversal = e.status === 'posted';
    const own = reversal ? e.reversal.own : e.own;
    const stopped = !reversal && i.posts ? i.posts.problem : null;
    const buttons = [];
    if (can(SCREEN, 'approve')) {
      if (!own) buttons.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: () => reject(e, reversal) }));
      buttons.push(button({ label: reversal ? 'Approve the Reversal' : 'Approve and Post', icon: 'shield-check', variant: 'primary', disabled: own || !!stopped, onClick: () => approve(e, reversal, buttons) }));
    }
    const by = reversal ? signed(e.reversal.by, e.reversal.at) : signed(e.enteredBy, e.enteredAt);
    return h('div', { className: 'mb-4', dataset: { waits: reversal ? 'reversal' : e.kind } }, card({
      title: `Waiting for Approval: ${reversal ? `Reversal of ${e.name}` : e.name}`,
      body: h('div', { className: 'space-y-4' }, [
        own ? ownNote(reversal ? 'this reversal' : 'this') : can(SCREEN, 'approve') ? null : note('Waiting for someone who may approve.', 'quiet'),
        factPanels([{ title: 'What Was Entered', rows: [...(reversal ? [['Reason', e.reversal.reason], ['Reverses', `${e.name}, ${formatDisplayDate(e.date)}, ${e.reference}`]] : says(e)), ['Entered By', by]] }]),
        reversal ? note(e.document ? `The opposite of ${e.document.number} is posted in ${i.openLabel}, whole.` : 'No money moved, so nothing is posted.', 'quiet') : posting(),
        buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null,
      ]),
    }));
  }

  function posting() {
    const p = i.posts;
    if (p.problem) return note(p.problem, 'error');
    if (!p.lines.length) return note('No money moves, so nothing is posted. The register alone changes.', 'quiet');
    return h('div', { className: 'space-y-2', dataset: { posts: '' } }, [
      h('h3', { className: 'text-sm font-semibold text-brand', text: `What Will Be Posted, ${formatDisplayDate(p.date)}` }),
      p.late ? note(`The date on the paper is in a month that is closed, so it is posted on the first day of ${p.month}. The narration says the paper’s date.`) : null,
      lineTable({
        columns: [{ label: 'Account Code', render: (l) => h('span', { className: 'whitespace-nowrap font-mono text-xs', text: l.code }) }, { label: 'Account Name', render: (l) => l.name }, { label: 'Debit (₦)', num: true, render: (l) => amount(l.debit) }, { label: 'Credit (₦)', num: true, render: (l) => amount(l.credit) }],
        rows: p.lines, phone: (l) => ({ title: l.name, subtitle: l.code, amounts: [['Debit', amount(l.debit)], ['Credit', amount(l.credit)]] }),
      }),
    ]);
  }

  async function approve(e, reversal, buttons) {
    let answer = null;
    const reason = reversal ? `Approve the reversal of ${e.name.toLowerCase()}, ${i.voucher}. The opposite entry is posted.` : `Approve and post: ${e.name.toLowerCase()}, ${i.voucher}, ${i.name}. What is posted cannot be edited.`;
    const body = reversal ? { version: i.version, open: i.openMonth } : { version: i.version, seen: i.posts.seen };
    if (await confirmAnd({ reason, confirmLabel: reversal ? 'Approve the Reversal' : 'Approve and Post', buttons, work: async () => { answer = (await api.post(`${url}${reversal ? '/reversal' : ''}/approve`, body)).data; } })) toast(answer.number ? `Approved and posted as ${answer.number}.` : 'Approved.');
    await load();
  }
  async function reject(e, reversal) {
    const text = reversal ? `${e.name} stays posted.` : 'Nothing is posted. Whoever entered it sees your reason, and enters it again.';
    if (await askReason({ title: reversal ? 'Reject the Reversal' : 'Reject', text, label: 'Reject', work: (reason) => api.post(`${url}${reversal ? '/reversal' : ''}/reject`, { version: i.version, reason }) })) toast('Rejected.', 'info');
    await load();
  }

  // ---- what happened ----

  /** An event in rows: only what it has. */
  function says(e) {
    const some = (v) => v !== '0.00';
    return [
      ['Date', formatDisplayDate(e.date)], ['Reference', e.reference],
      ...(e.kind === 'placing' ? [['Amount', formatMoney(e.principal)], ['Paid From', e.bank]] : []),
      ...(e.kind === 'taken-back' ? [['Taken Back', formatMoney(e.principal)]] : []), ...(e.kind === 'rolled-over' ? [['Rolled Over', formatMoney(e.rolled)], ...(some(e.back) ? [['Back to the Bank', formatMoney(e.back)]] : [])] : []),
      ...(some(e.interest) ? [[e.kind === 'dividend' ? 'Dividend' : 'Interest', `${formatMoney(e.interest)}${e.kind === 'rolled-over' ? (e.interestAdded ? ', added to the new deposit' : ', paid into the bank') : ''}`]] : []),
      ...(e.kind === 'rolled-over' ? [['New Due Date', `${formatDisplayDate(e.newDue)}, ${plural(e.newDays, 'day')}`], ['New Rate', `${e.newRate}% a year`]] : []), ...(e.kind !== 'placing' && (e.kind !== 'rolled-over' || some(e.back) || (some(e.interest) && !e.interestAdded)) ? [['Received Into', e.bank]] : []),
    ];
  }

  function event(e) {
    const doc = (d) => h('button', { type: 'button', className: LINK, text: d.number, onClick: () => openDocument(d.id, { onChange: load }) });
    const papers = [
      e.document && can('accounts.documents') ? h('span', {}, ['Posted as ', doc(e.document), `, ${formatDisplayDate(e.document.date)}`]) : e.document ? `Posted as ${e.document.number}, ${formatDisplayDate(e.document.date)}` : null,
      e.reversalDocument && can('accounts.documents') ? h('span', {}, ['Reversed by ', doc(e.reversalDocument), `, ${formatDisplayDate(e.reversalDocument.date)}`]) : e.reversalDocument ? `Reversed by ${e.reversalDocument.number}` : null,
      e.newDeposit ? h('span', {}, ['New deposit ', h('a', { href: `#investments/${e.newDeposit.id}`, className: LINK, text: e.newDeposit.voucher }), `, ${formatMoney(e.newDeposit.amount)}`]) : null,
    ].filter(Boolean);
    const people = [
      `Entered by ${e.enteredBy ? e.enteredBy.name : 'someone'}`, e.decidedBy ? `${e.status === 'rejected' ? 'rejected' : 'approved'} by ${e.decidedBy.name} on ${formatDisplayDate(e.decidedAt)}` : null,
      e.reversal && e.reversal.approvedBy ? `reversal asked for by ${e.reversal.by.name}, approved by ${e.reversal.approvedBy.name}` : null,
    ].filter(Boolean).join('; ');
    const small = says(e).filter(([label]) => !['Date', 'Amount'].includes(label)).map(([label, value]) => `${label}: ${value}`).join(' · ');
    const main = { placing: e.principal, 'taken-back': e.principal, 'rolled-over': e.rolled }[e.kind] || e.interest;
    return h('div', { className: 'border-t border-border px-4 py-3 first:border-t-0', dataset: { event: e.kind, status: e.status } }, [
      h('div', { className: 'flex flex-wrap items-center gap-x-3 gap-y-1' }, [h('b', { className: 'min-w-0 flex-1 text-sm font-semibold', text: `${e.name} · ${formatDisplayDate(e.date)}` }), h('span', { className: 'text-sm font-medium tabular-nums', text: formatMoney(main) }), pill(...STATUS[e.status])]),
      h('p', { className: 'mt-0.5 break-words text-xs text-muted-foreground', text: small }),
      h('p', { className: 'mt-0.5 break-words text-xs text-muted-foreground', text: `${people}.` }),
      papers.length ? h('div', { className: 'mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm' }, papers) : null,
      e.rejectReason ? h('p', { className: 'mt-1 text-sm text-error', text: `Rejected: ${e.rejectReason}` }) : null,
      e.reversal && e.status === 'reversed' ? h('p', { className: 'mt-1 text-sm', text: `Reversed: ${e.reversal.reason}` }) : null,
      e.refused ? h('p', { className: 'mt-1 text-sm text-error', text: `A reversal was rejected by ${e.refused.by ? e.refused.by.name : 'someone'}: ${e.refused.reason}` }) : null,
    ]);
  }
}
