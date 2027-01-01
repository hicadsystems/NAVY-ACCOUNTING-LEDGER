/*
 * One loan (#loans/<id>): the application with its tests, the schedule, month by month what was due and what came, and all that
 * happened to it; and approving, stopping, paying or reversing it, by those who may.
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
import { facts, factPanels } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { amount, askReason, confirmAnd, lineTable, mono, note, ownNote, plural, signed } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { openStop, termRows, testList } from './loans-forms.js';
import { openPosted } from './loans-posted.js';
import { openRepayment } from './loans-repayments.js';
import { BASE, LINK, RED, excelButton, figure, printButton, standingPill, statePill } from './loans-common.js';

const TABS = [['application', 'Loan Application'], ['schedule', 'Loan Schedule'], ['repayment', 'Loan Repayment'], ['history', 'History']];

export async function mountLoan(outlet, { params, intent = null }) {
  const url = `${BASE}/${encodeURIComponent(params.id)}`;
  let l;
  let left = false;
  let tab = intent && TABS.some(([k]) => k === intent.tab) ? intent.tab : 'application';
  const back = () => h('a', { href: '#loans', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Loan Register']);
  try { l = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'hand-coins', title: 'Not in This Fund', text: err.message })));
    return null;
  }
  const head = h('div');
  const body = h('div', { dataset: { loanTab: '' } });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
  outlet.replaceChildren(back(), head, tabs.el, body);
  draw();
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the loan.', 'error'); return; }
    if (left) return;
    l = next;
    draw();
  }

  function draw() {
    head.replaceChildren(h('div', { dataset: { loan: l.standing.key } }, [
      pageHeader({ title: `${l.name} · ${l.type}`, actions: actions() }),
      h('div', { className: '-mt-2 mb-4 flex flex-wrap items-center gap-2' }, [standingPill(l.standing), l.waitingStop ? pill(`${l.waitingStop.label} Waiting`, 'warning') : null, h('span', { className: 'text-sm text-muted-foreground', text: [l.number, l.serviceNumber, l.rank, l.fund].filter(Boolean).join(' · ') })]),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()), decide(), decideStop(),
    ]));
    show();
  }
  function show() { body.replaceChildren({ application, schedule, repayment, history }[tab]()); }

  // ---- what may be done now ----

  function actions() {
    const list = [];
    const reload = () => load();
    if (l.payment && can('loans.payments')) list.push(button({ label: 'The Payment', icon: 'eye', onClick: () => openPosted('payments', { id: l.payment.id }, reload) }));
    if (l.can.stop.length) list.push(button({ label: l.can.stop[0] === 'reactivate' ? 'Reactivate or Retire' : 'Stop or Retire', icon: 'lock', onClick: () => openStop({ loan: l, onSaved: reload }) }));
    if (l.status === 'approved' && l.can.reject) list.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }));
    if (l.can.pay) list.push(button({ label: 'Batch Approval', icon: 'check', variant: 'primary', onClick: () => navigate('loans/payments', { pay: l.id }) }));
    if (l.can.repay) list.push(button({ label: 'Record a Repayment', icon: 'plus', variant: 'primary', onClick: () => openRepayment({ loan: l, onSaved: reload }) }));
    return list;
  }

  function notes() {
    const p = l.payment;
    return [
      l.status === 'rejected' ? note(`Rejected by ${l.decidedBy ? l.decidedBy.name : 'someone'}: ${l.reason}`, 'error') : null,
      l.status !== 'rejected' && l.reason && l.status !== 'waiting' ? note(`Approved although it did not pass, by ${l.decidedBy ? l.decidedBy.name : 'someone'}: ${l.reason}`) : null,
      l.origin === 'brought' ? note(`It was in the books before the register: ${formatMoney(l.broughtOwed)} was owed when it was brought in. What was repaid before that is in the old books.`, 'info') : null,
      p && p.status === 'waiting' ? note([`It is in ${p.label}, a payment that waits for a second person. `, can('loans.payments') ? h('button', { type: 'button', className: LINK, text: 'The Payment', onClick: () => openPosted('payments', { id: p.id }, load) }) : ''], 'warning') : null,
      p && p.reversalWaits ? note('The reversal of its payment waits for a second person.') : null,
      ...l.waiting.map((w) => note([`${w.reversal ? 'The reversal of a repayment' : 'A repayment'} of ${formatMoney(w.amount)}, ${w.reference}, waits for a second person. `, can('loans.repayments') ? h('button', { type: 'button', className: LINK, text: 'Open It', onClick: () => openPosted('receipts', { id: w.id }, load) }) : ''])),
    ].filter(Boolean);
  }

  /** The application waits: what it comes to today, and the two answers. */
  function decide() {
    if (l.status !== 'waiting') return null;
    const buttons = [];
    const own = l.own || l.about;
    if (l.can.decide) {
      if (!own) buttons.push(button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }));
      buttons.push(button({ label: 'Approve Loan', icon: 'shield-check', variant: 'primary', disabled: own || !!l.problem, onClick: () => approve(buttons) }));
    }
    return h('div', { className: 'mb-4', dataset: { waits: 'application' } }, card({
      title: 'Waiting for Approval',
      body: h('div', { className: 'space-y-4' }, [
        l.about ? note('This is a loan of your own, so another person must approve it.', 'person') : l.own ? ownNote('this application') : l.can.decide ? null : note('Waiting for someone who may approve.', 'quiet'),
        l.problem ? note(l.problem, 'error') : l.failed.length ? note([h('b', { text: 'Not passed: ' }), `${l.failed.join('; ')}. It can be approved with a written reason.`], 'error') : note('It passes every test, worked out again just now.', 'success'),
        h('p', { className: 'text-sm text-muted-foreground', text: 'Approving posts nothing. The member is charged when the loan is paid, under Batch Approval.' }),
        buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null,
      ]),
    }));
  }
  async function approve(buttons) {
    const about = `${l.type} of ${formatMoney(l.amount)} for ${l.name}`;
    const send = async (reason = '') => confirmAnd({ reason: `Approve the ${about}.${l.failed.length ? ` Not passed: ${l.failed.join('; ')}.` : ''} Nothing is posted until it is paid.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${url}/approve`, { version: l.version, seen: l.seen, reason }) });
    let done = false;
    if (!l.failed.length) done = await send();
    else {
      let why = '';
      if (await askReason({ title: 'Approve Although It Does Not Pass', text: `${l.failed.join('; ')}. Write down why it is approved all the same: it stays on the loan and on its paper.`, label: 'Go On', work: async (reason) => { why = reason; } })) done = await send(why);
      else return;
    }
    if (done) toast('Loan approved. It can now be paid.');
    await load();
  }
  async function reject() {
    if (await askReason({ title: 'Reject Application', text: 'The application stays on record with your reason. No balance changes.', label: 'Reject', work: (reason) => api.post(`${url}/reject`, { version: l.version, reason }) })) toast('Application rejected.', 'info');
    await load();
  }

  function decideStop() {
    const s = l.waitingStop;
    if (!s) return null;
    const own = s.own || l.about;
    const buttons = l.can.decideStop ? [own ? null : button({ label: 'Reject', icon: 'x', className: RED, onClick: () => answerStop(false) }), button({ label: `Approve: ${s.label}`, icon: 'shield-check', variant: 'primary', disabled: own, onClick: () => answerStop(true) })].filter(Boolean) : [];
    return h('div', { className: 'mb-4', dataset: { waits: 'stop' } }, card({
      title: `Waiting for Approval: ${s.label}`,
      body: h('div', { className: 'space-y-4' }, [
        l.about ? note('This is a loan of your own, so another person must approve it.', 'person') : s.own ? ownNote('this') : l.can.decideStop ? null : note('Waiting for someone who may approve.', 'quiet'),
        facts([['From the Month', s.month], ['Reason', s.why], ['Entered By', signed(s.by, s.at)]]), note(`Nothing is posted, and ${formatMoney(l.owed)} stays owed.`, 'quiet'),
        buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null,
      ]),
    }));
  }
  async function answerStop(yes) {
    const s = l.waitingStop;
    if (yes) {
      if (await confirmAnd({ reason: `Approve for ${l.name}, ${l.type}: ${s.label} from ${s.month}.`, confirmLabel: 'Approve', work: () => api.post(`${url}/stops/approve`, { version: l.version }) })) toast('Approved.');
    } else if (await askReason({ title: `Reject: ${s.label}`, text: 'The loan goes on as it is.', label: 'Reject', work: (reason) => api.post(`${url}/stops/reject`, { version: l.version, reason }) })) toast('Rejected.', 'info');
    await load();
  }

  // ---- the tabs ----

  function application() {
    const name = `NAVY-LEDGER_${l.number}`.replace(/[^A-Za-z0-9_-]+/g, '-');
    return h('div', { className: 'space-y-4' }, [
      card({
        title: 'Loan Application', actions: [printButton('Loan Application', 'Loan Application', () => `${url}/print/application`, `${name}_application`), ...(['approved', 'paying', 'paid', 'repaid', 'reversed'].includes(l.status) && l.origin !== 'brought' ? [printButton('Loan Approval', 'Loan Approval', () => `${url}/print/approval`, `${name}_approval`)] : [])],
        body: factPanels([
          { title: 'The Loan', rows: [['Full Name', can('members.register') ? h('a', { href: `#members/${l.memberId}`, className: LINK, text: l.name }) : l.name], ['Service Number', l.serviceNumber], ['Rank', l.rank], ['Loan Type', l.type], ['Tenure (Months)', String(l.months)], ['Amount', formatMoney(l.amount)], ['Effective Date', formatDisplayDate(l.effectiveOn)], ['Batch No', l.batch], ['Remarks', l.remarks], ['Entered', signed(l.enteredBy, l.enteredAt)]] },
          { title: 'The Money', rows: [...termRows(l), ...(l.firstMonth ? [['First Deduction', l.firstMonth]] : []), ...(l.paidOn && l.payment ? [['Paid', `${formatDisplayDate(l.paidOn)}, cheque ${l.payment.cheque}`]] : []), ...(l.owed !== null ? [['Repaid', formatMoney(l.repaid)], ['Still Owed', h('b', { text: formatMoney(l.owed) })]] : [])] },
        ]),
      }),
      l.tests.length ? card({ title: l.status === 'waiting' ? 'Tests' : 'Tests, as They Stood When It Was Decided', body: testList(l.tests) }) : null,
    ]);
  }

  function schedule() {
    const money = (key, label) => ({ label, num: true, render: (r) => figure(r[key]) });
    return card({
      title: 'Loan Schedule', actions: [excelButton(() => `${url}/schedule/excel`, 'NAVY-LEDGER_loan-schedule', 'Excel'), printButton('Print', 'Loan Schedule', () => `${url}/print/schedule`, 'NAVY-LEDGER_loan-schedule')],
      body: h('div', { className: 'space-y-4' }, [
        l.firstMonth ? null : note('The months get their names when the loan is paid: the first deduction is the month after the cheque.', 'quiet'),
        lineTable({ columns: [{ label: 'Month', render: (r) => r.month }, money('before', 'Owed Before (₦)'), money('principal', 'Principal (₦)'), money('interest', 'Interest (₦)'), money('deducted', 'Deducted (₦)'), money('after', 'Owed After (₦)')], rows: l.schedule, phone: (r) => ({ title: r.month, amounts: [['Deducted', figure(r.deducted)], ['Owed After', figure(r.after)]] }) }),
        note('This is the plan. What is really owed is what the ledger has, under Loan Repayment.', 'quiet'),
      ]),
    });
  }

  function repayment() {
    if (l.owed === null) return h('div', { className: CARD }, emptyState({ icon: 'hand-coins', title: 'Not Paid Yet', text: 'Repayments appear here once the loan is paid.' }));
    const doc = (r) => (r.document ? (can('accounts.documents') ? h('button', { type: 'button', className: LINK, text: r.document.number, onClick: () => openDocument(r.document.id, { onChange: load }) }) : r.document.number) : 'N/A');
    return h('div', { className: 'space-y-4' }, [
      l.behind ? note(`${plural(l.behind, 'month')} came short or not at all. The months missed are due again after the last one.`) : null,
      card({
        title: 'Money Received', actions: l.received.length ? [printButton('Repayment Card', 'Repayment Card', () => `${url}/print/card`, 'NAVY-LEDGER_repayment-card')] : null,
        body: lineTable({
          columns: [{ label: 'Date', render: (r) => formatDisplayDate(r.date) }, { label: 'Month', render: (r) => r.month }, { label: 'Comes From', render: (r) => h('span', {}, [r.from, r.codes || r.reference ? h('span', { className: 'block text-xs text-muted-foreground', text: r.codes || r.reference }) : null]) }, { label: 'Document', render: doc }, { label: 'Received (₦)', num: true, render: (r) => amount(r.amount) },
            { label: '', render: (r) => reversal(r) }],
          rows: l.received, none: 'Nothing was received yet.', foot: l.received.length ? ['Total', '', '', '', figure(l.origin === 'brought' ? sumOf(l.received) : l.repaid), ''] : null, phone: (r) => ({ title: `${r.from}, ${r.month}`, subtitle: r.document ? r.document.number : '', amounts: [['Received', amount(r.amount)]], action: reversal(r) }),
        }),
      }),
      card({ title: 'Month by Month', body: lineTable({ columns: [{ label: 'Month', render: (r) => r.label }, { label: 'Due (₦)', num: true, render: (r) => figure(r.due) }, { label: 'Received (₦)', num: true, render: (r) => (r.state === 'not-taken' ? '-' : figure(r.came)) }, { label: 'Status', render: (r) => statePill(r.state) }], rows: [...l.byMonth].reverse(), none: 'Nothing is due yet.', phone: (r) => ({ title: r.label, subtitle: statePill(r.state), amounts: [['Due', figure(r.due)], ['Received', r.state === 'not-taken' ? '-' : figure(r.came)]] }) }) }),
    ]);
  }
  function reversal(r) {
    if (r.reversalWaits) return pill('Reversal Waiting', 'warning');
    return r.canReverse && r.repaymentId ? button({ label: 'Loan Reversal', icon: 'rotate-ccw', variant: 'ghost', onClick: () => openPosted('receipts', { id: r.repaymentId }, load) }) : null;
  }
  function sumOf(rows) { const t = String(rows.reduce((n, r) => n + BigInt(r.amount.replace('.', '')), 0n)).padStart(3, '0'); return `${t.slice(0, -2)}.${t.slice(-2)}`; }

  function history() {
    const row = (x) => h('li', { className: 'border-t border-border px-4 py-3 first:border-t-0' }, [h('b', { className: 'block text-sm font-semibold', text: x.what }), h('span', { className: 'block text-xs text-muted-foreground', text: [formatDisplayDate(x.at), x.by && x.by.name].filter(Boolean).join(' · ') }), x.note ? h('span', { className: 'block break-words text-sm', text: x.note }) : null]);
    return h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [
      card({ title: 'What Happened', padded: false, body: h('ol', { dataset: { story: '' } }, l.story.map(row)) }),
      card({
        title: 'Postings', padded: false,
        body: l.postings.length ? l.postings.map((d) => {
          const inner = [h('span', { className: 'min-w-0 flex-1' }, [h('span', { className: 'block' }, mono(d.number)), h('span', { className: 'block break-words text-xs text-muted-foreground', text: `${formatDisplayDate(d.date)} · ${d.narration}` })]), h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(d.amount) })];
          const cls = 'flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left first:border-t-0';
          return can('accounts.documents') ? h('button', { type: 'button', className: `${cls} hover:bg-subtle`, onClick: () => openDocument(d.id, { onChange: load }) }, inner) : h('div', { className: cls }, inner);
        }) : emptyState({ icon: 'file-text', title: 'Nothing Is Posted', text: 'The loan has moved no money yet.' }),
      }),
    ]);
  }
}
