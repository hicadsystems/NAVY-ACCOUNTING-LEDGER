/*
 * One claim (#claims/<id>): how its amount is worked out, step by step; what paying it posts, or what it posted; its tests and whom
 * it pays. Approving or rejecting it, asking for its reversal and deciding that, by those who may.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { formatMoney } from '../core/money.js';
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
import { askReason, confirmAnd, note, ownNote, signed } from './accounts-common.js';
import { LINK, RED, printButton } from './loans-common.js';
import { BASE, DEATH, claimPill, decidedView, documentsView, payeesView, postingsView, testsView, workingView } from './claims-common.js';

const BROUGHT = 'Brought in from the old system'; // as the server says it of a claim brought in with the old records

export async function mountClaim(outlet, { params }) {
  const url = `${BASE}/${encodeURIComponent(params.id)}`;
  let c;
  let left = false;
  const back = () => h('a', { href: '#claims', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Claim Application']);
  try { c = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'file-text', title: 'No Such Claim', text: err.message })));
    return null;
  }
  const head = h('div');
  const body = h('div');
  outlet.replaceChildren(back(), head, body);
  draw();
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the claim.', 'error'); return; }
    if (left) return;
    c = next;
    draw();
  }

  function draw() {
    const w = c.working || null;
    head.replaceChildren(h('div', { dataset: { claim: c.status } }, [
      pageHeader({ title: `${c.type} · ${c.name}`, subtitle: [c.serviceNumber, c.rank, c.number].filter(Boolean).join(' · '), actions: actions() }),
      h('div', { className: '-mt-2 mb-4 flex flex-wrap items-center gap-2' }, [claimPill(c.standing, { row: true }), c.batch ? pill(`Batch ${c.batch}`, 'neutral') : null, c.fund ? h('span', { className: 'text-sm text-muted-foreground', text: c.fund }) : null]),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()),
      reversalWaits(),
    ]));
    const posted = c.documents && c.documents.length ? c.documents : null;
    const postings = !posted && w && c.status !== 'rejected' && w.postings.length ? w.postings : null;
    body.replaceChildren(h('div', { className: 'grid grid-cols-5 items-start gap-4 phone:grid-cols-1' }, [
      h('div', { className: 'col-span-3 min-w-0 space-y-4 phone:col-span-1' }, [
        card({ title: 'How the Amount Is Worked Out', body: w ? workingView(w) : decidedView(c) }),
        posted ? card({ title: 'Postings', padded: false, body: documentsView(posted, load) }) : null,
        postings ? card({ title: 'What Paying It Posts', body: h('div', { className: 'space-y-3' }, [postingsView(postings), h('p', { className: 'text-xs text-muted-foreground', text: 'Posted when a second person approves its payment, under Claim Application Approval. It is worked out again then.' })]) }) : null,
        c.origin === 'brought' && !posted ? card({ title: 'Postings', padded: false, body: documentsView([]) }) : null,
      ]),
      h('div', { className: 'col-span-2 min-w-0 space-y-4 phone:col-span-1' }, [
        card({ title: 'The Claim', body: facts(claimFacts()) }),
        w ? card({ title: 'Tests', body: testsView(w.tests) }) : null,
        card({ title: 'Paid To', padded: false, body: paidTo() }),
      ]),
    ]));
  }

  function claimFacts() {
    const member = can('members.register') ? h('a', { href: `#members/${c.memberId}`, className: LINK, text: c.name }) : c.name;
    const p = c.payment;
    return [
      ['Claim No', c.number], ['Service Number', c.serviceNumber], ['Full Name', member], ['Rank', c.rank], ['Claim Type', c.type], ['Fund', c.fund || 'Every fund the member contributed to'],
      ['Reason', c.reason || (c.origin === 'upload' ? 'Not in the file' : '')], ...(c.dependant ? [['Dependant', c.dependant]] : []), ['Date', formatDisplayDate(c.date)], ['Batch No', c.batch], ['Remarks', c.remarks],
      ...(c.fileAmount ? [['Amount in the File', formatMoney(c.fileAmount)]] : []),
      ['Entered By', signed(c.enteredBy, c.enteredAt)], ...(c.approvedBy ? [['Approved By', signed(c.approvedBy, c.approvedAt)]] : []), ...(c.rejectedBy ? [['Rejected By', signed(c.rejectedBy, c.rejectedAt)]] : []),
      ...(p ? [['Payment', h('span', {}, [can('claims.payments') ? h('a', { href: `#claims/payments?open=${p.id}`, className: LINK, text: p.label }) : p.label, p.cheque ? `, cheque ${p.cheque}${p.chequeDate ? ` of ${formatDisplayDate(p.chequeDate)}` : ''}` : ''])]] : []),
      ['Paid On', formatDisplayDate(c.paidOn)], ...(c.reversedBy ? [['Reversed By', signed(c.reversedBy, c.reversedAt)]] : []), ...(c.origin && !['entered', 'upload'].includes(c.origin) ? [['Came From', c.origin]] : c.origin === 'upload' ? [['Came From', 'Claim Application Upload']] : []),
    ];
  }

  function paidTo() {
    const w = c.working;
    const death = c.reason === DEATH;
    if (c.payees && c.payees.length) return payeesView(c.payees, { death });
    if (w && !w.problem) return payeesView(w.payees, { death, shares: w.shares });
    if (death) return payeesView([]);
    return payeesView([{ name: c.beneficiary || c.name, relationship: c.beneficiary && c.beneficiary !== c.name ? '' : 'Member', share: '100.00', bank: c.bank, accountNumber: c.accountNumber, amount: c.due }]);
  }

  // ---- what may be done now ----

  function actions() {
    const list = [];
    const name = `NAVY-LEDGER_claim_${c.number}`.replace(/[^A-Za-z0-9_-]+/g, '-');
    if (c.working) list.push(printButton('Calculation', 'Claim Calculation', () => `${url}/print/calculation`, `${name}_calculation`));
    list.push(printButton('Voucher', 'Claim Voucher', () => `${url}/print/voucher`, `${name}_voucher`));
    if (c.status === 'waiting' && can('claims.register', 'approve')) {
      const own = c.own || c.aboutMe;
      const buttons = [];
      if (!own) buttons.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }));
      buttons.push(button({ label: 'Claim Approval', icon: 'shield-check', variant: 'primary', disabled: own || !c.working || !c.working.ready, onClick: () => approve(buttons) }));
      list.push(...buttons);
    }
    if (c.status === 'approved' && can('claims.register', 'approve') && !(c.own || c.aboutMe)) list.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }));
    if (c.status === 'approved' && can('claims.payments', 'add')) list.push(button({ label: 'Claim Application Approval', icon: 'hand-coins', variant: 'primary', onClick: () => navigate('claims/payments', { pay: c.id }) }));
    if (c.status === 'paid' && !c.reversal && c.origin !== BROUGHT && can('claims.payments', 'add')) list.push(button({ label: 'Claim Reversal', icon: 'rotate-ccw', onClick: askReversal }));
    return list;
  }

  function notes() {
    const w = c.working;
    const p = c.payment;
    return [
      c.status === 'rejected' ? note(`Rejected by ${c.rejectedBy ? c.rejectedBy.name : 'someone'}: ${c.rejectReason}`, 'error') : null,
      c.changed && c.status === 'waiting' ? note('A loan or balance has changed since this was entered. What is shown is worked out again just now, and approving it approves these figures.') : null,
      c.changed && c.status !== 'waiting' ? note('A loan or balance has changed since this was approved, so it cannot be paid as it stands. Reject it, and enter it again on today’s figures.', 'error') : null,
      c.status === 'waiting' ? waitingNote() : null,
      c.status === 'waiting' && w && !w.ready && !w.problem ? note(`It does not pass every test, so it cannot be approved until that is put right: ${w.tests.filter((t) => !t.ok).map((t) => t.title).join('; ')}.`, 'error') : null,
      c.status === 'paying' && p ? note(['A payment is waiting for approval: ', can('claims.payments') ? h('a', { href: `#claims/payments?open=${p.id}`, className: LINK, text: p.label }) : p.label, '.'], 'warning') : null,
      c.refused && !c.reversal ? note(`A reversal was rejected by ${c.refused.by ? c.refused.by.name : 'someone'}: ${c.refused.reason}`, 'error') : null,
      c.status === 'reversed' ? note('Its payment was reversed, whole: each document has its opposite, and each loan it settled is owed again. It may be entered again.', 'info') : null,
      c.origin === BROUGHT ? note(`${BROUGHT}: it posted nothing here, so it is not reversed here.`, 'info') : null,
    ].filter(Boolean);
  }
  function waitingNote() {
    if (c.aboutMe) return note('This claim is about your own member record, so another person must approve it.', 'person');
    if (c.own) return ownNote('this claim');
    if (!can('claims.register', 'approve')) return note('Waiting for someone who may approve.', 'quiet');
    return null;
  }

  async function approve(buttons) {
    const w = c.working;
    const about = `${c.number}: ${formatMoney(w.due)} to ${c.name}${c.reason === DEATH ? '’s beneficiaries' : ''}`;
    if (await confirmAnd({ reason: `Approve ${about}. Nothing is posted until it is paid.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${url}/approve`, { version: c.version, seen: w.seen }) })) toast('Claim approved. It can now be paid.');
    await load();
  }
  async function reject() {
    if (await askReason({ title: 'Reject Claim', text: 'The claim stays on record with your reason. Nothing is posted.', label: 'Reject', work: (reason) => api.post(`${url}/reject`, { version: c.version, reason }) })) toast('Claim rejected.', 'info');
    await load();
  }

  // ---- reversing a paid claim ----

  async function askReversal() {
    if (await askReason({ title: 'Claim Reversal', text: 'The opposite of each of its documents is posted, whole, and each loan it settled is owed again, once a second person approves. Nothing is deleted.', label: 'Ask for the Reversal', work: (reason) => api.post(`${url}/reversal`, { version: c.version, reason }) })) toast('The reversal was sent for approval.');
    await load();
  }
  function reversalWaits() {
    const r = c.reversal;
    if (c.status !== 'paid' || !r) return null;
    const own = c.askedByMe || c.aboutMe;
    const may = can('claims.payments', 'approve');
    const buttons = may ? [own ? null : button({ label: 'Reject', icon: 'x', className: RED, onClick: () => answer(false) }), button({ label: 'Approve the Reversal', icon: 'shield-check', variant: 'primary', disabled: own, onClick: () => answer(true, buttons) })].filter(Boolean) : [];
    return h('div', { className: 'mb-4', dataset: { waits: 'reversal' } }, card({
      title: 'Waiting for Approval: Claim Reversal',
      body: h('div', { className: 'space-y-4' }, [
        c.aboutMe ? note('This claim is about your own member record, so another person must approve it.', 'person') : c.askedByMe ? ownNote('this reversal') : may ? null : note('Waiting for someone who may approve.', 'quiet'),
        facts([['Reason', r.reason], ['Asked For By', signed(r.by, r.at)]]),
        note('Approving posts the opposite of each of its documents in each fund’s open month, and each loan it settled is owed again.', 'quiet'),
        buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null,
      ]),
    }));
  }
  async function answer(yes, buttons = []) {
    if (yes) {
      let done = null;
      if (await confirmAnd({ reason: `Approve the reversal of ${c.number}, ${formatMoney(c.due)} to ${c.name}. The opposite entries are posted.`, confirmLabel: 'Approve the Reversal', buttons, work: async () => { done = (await api.post(`${url}/reversal/approve`, { version: c.version })).data; } })) toast(done && done.documents && done.documents.length ? `Reversed: ${done.documents.join(', ')}.` : 'Reversed.');
    } else if (await askReason({ title: 'Reject the Reversal', text: 'It stays paid and posted.', label: 'Reject', work: (reason) => api.post(`${url}/reversal/reject`, { version: c.version, reason }) })) toast('Rejected.', 'info');
    await load();
  }
}
