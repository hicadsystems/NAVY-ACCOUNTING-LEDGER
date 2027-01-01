/*
 * One payment of loans, one repayment outside payroll or one refund, in a dialog: what it is for, what approving posts, what it
 * posted, and the steps the person may take. All go the same way: entered by one, approved by another, and reversed by two.
 */
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { closeAllDialogs, openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { toast } from '../ui/toast.js';
import { changeFund, getFund } from '../shell/fund.js';
import { amount, askReason, attempt, confirmAnd, lineTable, note, ownNote, plural, signed } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { BASE, LINK, RED, figure, openLoan, posting, standingPill, two } from './loans-common.js';

const KINDS = {
  payments: {
    url: `${BASE}/payments`, screen: 'loans.payments', name: (p) => `Batch Approval · ${p.label}`, what: 'this payment', noun: 'payment',
    rows: (p) => [['Payment', p.label], ['Bank', p.bank], ['Cheque No', p.cheque], ['Cheque Date', formatDisplayDate(p.date)], ['Loans', String(p.itemCount)], ['Amount', formatMoney(p.amount)]],
    items: [{ label: 'Full Name', render: (i) => two(i.name, i.serviceNumber) }, { label: 'Loan Type', render: (i) => two(i.type, `${i.months} months`) }, { label: 'Paid (₦)', num: true, render: (i) => amount(i.amount) }, { label: 'Interest (₦)', num: true, render: (i) => figure(i.interest) }, { label: 'To Be Repaid (₦)', num: true, render: (i) => amount(i.total) }],
    phone: (i) => ({ title: i.name, subtitle: `${i.serviceNumber} · ${i.type}`, amounts: [['Paid', amount(i.amount)], ['Interest', figure(i.interest)], ['To Be Repaid', amount(i.total)]] }),
    refuse: 'Nothing is posted. The loans stay approved and can be paid again.', about: (p) => `payment ${p.label}, ${formatMoney(p.amount)}, ${plural(p.itemCount, 'loan')}`, opposite: ', and the loans are owed no more',
  },
  receipts: {
    url: `${BASE}/receipts`, screen: 'loans.repayments', name: (p) => `Repayment · ${p.reference}`, what: 'this repayment', noun: 'repayment',
    rows: (p) => [['Teller or Receipt No', p.reference], ['Date Received', formatDisplayDate(p.date)], ['Received Into', p.bank], ['Members', String(p.itemCount)], ['Amount', formatMoney(p.amount)], ['Note', p.note]],
    items: [{ label: 'Full Name', render: (i) => two(i.name, i.serviceNumber) }, { label: 'Loan', render: (i) => two(i.type, i.number) }, { label: 'Received (₦)', num: true, render: (i) => amount(i.amount) }],
    phone: (i) => ({ title: i.name, subtitle: `${i.serviceNumber} · ${i.type}`, amounts: [['Received', amount(i.amount)]] }),
    refuse: 'Nothing is posted.', about: (p) => `repayment ${p.reference}, ${formatMoney(p.amount)}, ${plural(p.itemCount, 'member')}`, opposite: ', and the loans owe it again',
  },
  refunds: {
    url: `${BASE}/refunds`, screen: 'loans.payments', name: (p) => `Loan Refund · ${p.name}`, what: 'this refund', noun: 'refund',
    rows: (p) => [['Full Name', p.name], ['Service Number', p.serviceNumber], ['Rank', p.rank], ['Bank', p.bank], ['Cheque No', p.cheque], ['Cheque Date', formatDisplayDate(p.date)], ['Amount', formatMoney(p.amount)]],
    refuse: 'Nothing is posted. The money stays in credit and can be refunded again.', about: (p) => `refund to ${p.name}, ${formatMoney(p.amount)}`, opposite: ', and the money stands in credit again',
  },
};
const NOUN = { payment: 'Payment', repayment: 'Repayment', refund: 'Refund' };

/** kind: 'payments', 'receipts' or 'refunds'. `fundId` is its fund when the list shows more than one. */
export async function openPosted(kind, { id, fundId }, onChange = () => {}) {
  if (fundId && fundId !== getFund().id) { await changeFund(fundId, { stay: true }); if (fundId !== getFund().id) return; }
  const k = KINDS[kind];
  const url = `${k.url}/${id}`;
  let p;
  try { p = (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); return; }
  const dlg = openDialog({ title: k.name(p), size: '2xl' });
  draw();

  async function load() {
    onChange();
    try { p = (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); dlg.close(); return; }
    draw();
  }
  function doc(d) { return can('accounts.documents') ? h('button', { type: 'button', className: LINK, text: d.number, onClick: () => openDocument(d.id, { onChange: load }) }) : d.number; }

  function draw() {
    const waits = p.reversal && p.reversal.waiting;
    const open = can('loans.register') ? (i) => h('button', { type: 'button', className: `${LINK} text-left`, text: i.name, onClick: () => { closeAllDialogs(); openLoan({ id: i.id }); } }) : (i) => i.name;
    const columns = k.items && k.items.map((c, n) => (n || !p.items.some((i) => i.id) ? c : { label: c.label, render: (i) => h('span', { className: 'block' }, [i.id ? open(i) : i.name, h('span', { className: 'block text-xs text-muted-foreground', text: i.serviceNumber })]) }));
    dlg.setBody(h('div', { className: 'space-y-4', dataset: { posted: p.status, kind } }, [
      h('div', { className: 'flex flex-wrap items-center gap-2' }, [standingPill(p.standing), h('span', { className: 'text-sm text-muted-foreground', text: p.fund })]),
      p.status === 'waiting' && p.own ? ownNote(k.what) : null, waits && p.reversal.own ? ownNote('this reversal') : null,
      p.about && (p.status === 'waiting' || waits) ? note('It is about you, so another person must approve it.', 'person') : null,
      p.rejectReason ? note(`Rejected by ${p.decidedBy ? p.decidedBy.name : 'someone'}: ${p.rejectReason}`, 'error') : null, p.refused ? note(`A reversal was rejected by ${p.refused.by ? p.refused.by.name : 'someone'}: ${p.refused.reason}`, 'error') : null,
      facts([...k.rows(p), ['Entered By', signed(p.enteredBy, p.enteredAt)], ...(p.decidedBy && !p.rejectReason ? [['Approved By', signed(p.decidedBy, p.decidedAt)]] : []),
        ...(p.document ? [['Posted As', h('span', {}, [doc(p.document), `, ${formatDisplayDate(p.document.date)}`])]] : []), ...(p.reversalDocument ? [['Reversed By', h('span', {}, [doc(p.reversalDocument), `, ${formatDisplayDate(p.reversalDocument.date)}`])]] : []),
        ...(p.reversal ? [['Reason for the Reversal', p.reversal.reason], ['Reversal Asked For By', signed(p.reversal.by, p.reversal.at)]] : [])]),
      columns ? lineTable({ columns, rows: p.items, phone: k.phone }) : null,
      columns && p.itemCount > p.items.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${p.items.length} of ${p.itemCount} are shown.${kind === 'payments' ? ' The Batch List has them all.' : ''}` }) : null,
      p.posts ? posting(p.posts) : null,
      p.posts && p.posts.held ? note(`${p.bank} has ${formatMoney(p.posts.held)}${p.posts.short ? ', which is less than this pays. It cannot be approved until the bank holds it' : ''}.`, p.posts.short ? 'error' : 'quiet') : null,
      p.posts && p.posts.after ? facts([['Bank Balance After', formatMoney(p.posts.after.bank)], ['Member’s Loan Account After', p.posts.after.credit === '0.00' ? 'Nil' : `${formatMoney(p.posts.after.credit)} left in credit`]]) : null,
      waits ? note(`The opposite of ${p.document.number} is posted in ${p.openLabel}, whole${k.opposite}.`, 'quiet') : null,
    ]));
    footer(waits);
  }

  function footer(waits) {
    const list = [button({ label: 'Close', onClick: () => dlg.close() })];
    if (kind === 'payments') {
      const file = button({ label: 'File for CPO', icon: 'download', onClick: () => attempt(file, () => downloadFile(`${url}/cpo`, 'NAVY-LEDGER_cpo.xlsx')) });
      list.push(file, button({ label: 'Batch List', icon: 'printer', onClick: () => openPdfPreview({ url: `${url}/print`, title: 'Batch List', filename: 'NAVY-LEDGER_batch-list.pdf' }) }));
    }
    if (kind === 'refunds' && p.document) list.push(button({ label: 'Payment Voucher', icon: 'printer', onClick: () => openPdfPreview({ url: `${url}/print`, title: 'Payment Voucher', filename: `NAVY-LEDGER_payment-voucher-${p.document.number}.pdf` }) }));
    if (p.can.reverse) list.push(button({ label: 'Reverse', icon: 'rotate-ccw', onClick: ask }));
    if (p.can.decide || p.can.decideReversal) {
      const own = p.about || (waits ? p.reversal.own : p.own);
      const stopped = !waits && p.posts && (p.posts.problem || p.posts.short);
      if (!own) list.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: () => reject(waits) }));
      list.push(button({ label: waits ? 'Approve the Reversal' : 'Approve and Post', icon: 'shield-check', variant: 'primary', disabled: own || !!stopped, onClick: () => approve(waits, list) }));
    }
    dlg.setFooter(list);
  }

  async function ask() {
    if (await askReason({ title: `Reverse the ${NOUN[k.noun]}`, text: 'The opposite entry is posted, whole, once a second person approves. This one stays in the books beside it.', label: 'Ask for the Reversal', work: (reason) => api.post(`${url}/reversal`, { version: p.version, reason }) })) toast('The reversal was sent for approval.');
    await load();
  }
  async function approve(waits, buttons) {
    const about = k.about(p);
    let answer = null;
    const body = waits ? { version: p.version, open: p.openPeriod } : { version: p.version, seen: p.posts.seen };
    if (await confirmAnd({ reason: waits ? `Approve the reversal of ${about}. The opposite entry is posted.` : `Approve and post: ${about}. What is posted cannot be edited.`, confirmLabel: waits ? 'Approve the Reversal' : 'Approve and Post', buttons, work: async () => { answer = (await api.post(`${url}${waits ? '/reversal' : ''}/approve`, body)).data; } })) toast(answer.number ? `Approved and posted as ${answer.number}.` : 'Approved and posted.');
    await load();
  }
  async function reject(waits) {
    if (await askReason({ title: waits ? 'Reject the Reversal' : 'Reject', text: waits ? 'It stays posted.' : k.refuse, label: 'Reject', work: (reason) => api.post(`${url}${waits ? '/reversal' : ''}/reject`, { version: p.version, reason }) })) toast('Rejected.', 'info');
    await load();
  }
}
