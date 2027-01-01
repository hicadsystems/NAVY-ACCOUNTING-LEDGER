/*
 * One upload of payments (#school/payments/<id>): what the file says, each difference from the schedule with what is done
 * about it, and the posting a second person approves. A defaulter's later payment is one row, and has nothing to settle.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { factPanels } from '../ui/facts.js';
import { field } from '../ui/field.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { NUM, askReason, attempt, encode, mono, note, plural, signed } from './accounts-common.js';
import { printButton, read, text } from './school-common.js';
import { BASE, doWithReason, documentsOf, naira, paperNotes, paperPill, reverseButton, some, studentSelect, waitingCard } from './school-money.js';

const SCREEN = 'school.payments';
const LABELS = { defaulter: 'Record as Defaulter', hold: 'Hold the Money', drop: 'Leave the Row Out', match: 'Match to a Student', correct: 'Correct the Amount' };
const SHORT = { defaulter: 'Defaulter', hold: 'Hold', drop: 'Leave Out', match: 'Match', correct: 'Correct' };
const TONE = { missing: 'error', short: 'warning', over: 'info', unknown: 'error', matched: 'success' };

export async function mountPayment(outlet, { params }) {
  const url = `${BASE}/payments/uploads/${encodeURIComponent(params.id)}`;
  let u;
  let left = false;
  let tab = 'differ';
  const back = () => h('a', { href: '#school/payments?tab=uploads', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Payment Processing']);
  try { u = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'upload', title: 'No Such Upload', text: err.message })));
    return null;
  }
  draw();
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the upload.', 'error'); return; }
    if (left) return;
    u = next;
    draw();
  }

  function draw() {
    const late = u.kind === 'late';
    const box = h('div', { dataset: { lines: '' } });
    const tabs = inPageTabs({ tabs: [{ key: 'differ', label: 'Differences', count: u.differences }, { key: 'agree', label: 'Agreeing' }], active: tab, onChange: (key) => { tab = key; lines(box); } });
    outlet.replaceChildren(h('div', { dataset: { upload: u.status } }, [
      back(), pageHeader({ title: u.number, subtitle: `${u.label} · ${u.termLabel}`, actions: actions(late) }),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, [
        u.status === 'draft' && u.unsettled ? note(`${plural(u.unsettled, 'difference is', 'differences are')} not settled. Nothing can be posted until every one is.`) : null, ...paperNotes(u, SCREEN),
      ].filter(Boolean)),
      waitingCard(u, {
        screen: SCREEN, url, title: late ? 'Late Payment' : 'Payment Update', onDone: load,
        post: `Post ${formatMoney(u.received)} from ${u.number}. ${late ? 'It pays the charge.' : `${formatMoney(u.applied)} pays charges and ${formatMoney(u.held)} is held.`} What is posted cannot be edited.`, undo: `Reverse ${u.number}. The money it posted is taken off the charges again.`,
        reject: 'Nothing is posted. The payment can be taken in again.',
      }),
      h('div', { className: 'mb-4' }, card({ body: factPanels([
        { title: 'The Upload', rows: [
          ['Status', paperPill(u)], ...(late ? [['Student', u.student.name], ['Registration Number', u.student.regNumber], ['Receipt or Teller No', u.receipt], ['Date Paid', formatDisplayDate(u.paidOn)]] : [['File', u.file]]), ['Term', u.termLabel], ...(late ? [] : [['Rows', String(u.rows)]]),
          ['Entered By', signed(u.enteredBy, u.enteredAt)], ['Approved By', ['posted', 'reversed'].includes(u.status) ? signed(u.decidedBy, u.decidedAt) : ''], ['Documents', documentsOf(u, load)],
        ] },
        { title: 'The Money', rows: [
          ['Total in the File', formatMoney(u.total)], ...(u.advice ? [['Total on the School’s Advice', formatMoney(u.advice)]] : []), ['Paying Charges', formatMoney(u.applied)], ['Held, Not Applied', formatMoney(u.held)], ...(u.left !== null && u.held !== '0.00' ? [['Used Since, for the Next Charge', formatMoney(u.used)], ['Still Held', formatMoney(u.left)]] : []), ...(late ? [] : [['Differences', String(u.differences)], ['Not Settled', String(u.unsettled)]]),
        ] },
      ]) })),
      late ? null : tabs.el, late ? null : box,
    ]));
    if (!late) lines(box);
  }

  function actions(late) {
    const list = [];
    if (u.can.settle) {
      list.push(button({ label: 'Set Aside', icon: 'x', onClick: setAside }));
      const go = button({ label: 'Payment Update', icon: 'check', variant: 'primary', disabled: !!u.unsettled, attrs: u.unsettled ? { title: 'Settle every difference first.' } : {}, onClick: async () => { const { error } = await attempt(go, () => api.post(`${url}/send`, { version: u.version })); if (!error) toast('Sent for approval.'); await load(); } });
      list.push(go);
    }
    list.push(reverseButton(u, { what: u.number, url, onDone: load, text: late ? '' : 'Its charges are then unpaid again, and the school’s file can be taken in once more.' }));
    if (!late) list.push(printButton('Print Discrepancy Report', 'Payment Discrepancies', () => `${BASE}/payments/differences/print?upload=${u.id}`, `discrepancies_${u.number}`));
    return list.filter(Boolean);
  }
  async function setAside() {
    if (await askReason({ title: `Set Aside ${u.number}`, text: 'It stays on record and nothing is posted. The school’s file can be taken in again.', label: 'Set Aside', work: (reason) => api.post(`${url}/aside`, { version: u.version, reason }) })) toast('Upload set aside.', 'info');
    await load();
  }

  // ---- its rows ----

  function lines(box) {
    const differ = tab === 'differ';
    const held = differ && u.held !== '0.00';
    const since = held && u.left !== null; // what was used of it, once it is posted
    const sum = (key, label) => ({ key, label, render: (l) => some(l[key]), ...NUM });
    const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q' }, noun: differ ? ['difference', 'differences'] : ['row', 'rows'], onChange: () => lv.reload({ resetPage: true }) });
    const lv = listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (l) => mono(l.regNumber) }, { key: 'name', label: 'Full Name', render: (l) => l.name || 'Not found' }, { key: 'expected', label: 'Amount (₦)', render: (l) => some(l.expected), ...NUM }, { key: 'amount', label: 'Paid (₦)', render: (l) => some(l.amount), ...NUM },
        ...(differ ? [{ key: 'what', label: 'What', render: (l) => pill(l.what, TONE[l.state]) }, { key: 'action', label: 'Action', render: done }] : []), ...(held ? [sum('held', 'Held (₦)')] : []), ...(since ? [sum('used', 'Used (₦)'), sum('left', 'Left (₦)')] : []),
      ],
      load: ({ page }) => api.get(`${url}/lines?${encode({ tab: differ ? '' : 'agree', q: tb.values().q, page })}`),
      card: { title: (l) => l.name || 'Not found', subtitle: (l) => `${l.regNumber} · expected ${naira(l.expected)}, paid ${naira(l.amount)}${held && l.held !== '0.00' ? `, held ${naira(l.held)}${since ? `, ${naira(l.left)} left` : ''}` : ''}`, aside: differ ? (l) => pill(l.what, TONE[l.state]) : null, body: differ ? done : null },
      empty: differ ? { icon: 'circle-check', title: 'No Differences', text: 'The file agrees with the schedule.' } : { icon: 'file-text', title: 'No Rows', text: 'No row agrees.' }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    box.replaceChildren(tb.el, lv.el);
  }
  /** What was chosen for a row, with its reason; or the choices, for whoever may settle it. */
  function done(l) {
    const change = u.can.settle && l.action ? button({ label: 'Change', icon: 'pencil', variant: 'ghost', ariaLabel: `Change ${l.regNumber}`, onClick: () => undo(l) }) : null;
    if (l.settled || l.action === 'drop') return h('span', { className: 'flex flex-wrap items-center gap-2' }, [h('span', { className: 'min-w-0' }, [h('span', { className: 'block text-sm font-medium', text: l.actionLabel || 'None needed' }), l.reason ? h('span', { className: 'block max-w-[16rem] break-words text-xs font-normal text-muted-foreground', text: l.reason }) : null]), change]);
    if (!u.can.settle) return pill('Not Settled', 'warning');
    return h('span', { className: 'flex flex-wrap gap-1.5' }, [...l.choices.map((k) => button({ label: SHORT[k], ariaLabel: `${LABELS[k]}: ${l.regNumber}`, onClick: () => settle(l, k) })), change]);
  }
  async function post(l, body) { return api.post(`${url}/lines/${l.id}`, { version: u.version, ...body }); }
  async function undo(l) {
    const { error } = await attempt([], () => post(l, { action: 'undo' }));
    if (!error) toast('Taken back. Choose again.', 'info');
    await load();
  }
  async function settle(l, action) {
    const who = l.name || l.regNumber;
    const amount = formatMoney(l.amount);
    const held = l.amount !== '0.00' ? ` The ${amount} paid is held, and goes to the student’s next charge.` : '';
    const words = {
      defaulter: `${who} will owe ${formatMoney(l.expected)}, the whole of what is due.${held}`,
      hold: l.state === 'over' ? `${formatMoney(l.expected)} pays what is due, and what is above it is held for the student’s next charge.` : l.studentId ? `${amount} is received and held, and goes to the student’s next charge.` : `${amount} is received and held. It is of no student, so it stays held.`,
      drop: `The row for ${l.regNumber} is left out: no money is taken to have come for it.`, match: `The file says ${l.regNumber}, ${l.school}, ${amount}.`,
      correct: `The file says ${formatMoney(l.fileAmount)} for ${who}. Correct it only where the school’s own list shows it was typed wrongly.`,
    }[action];
    const pick = action === 'match' ? studentSelect({ search: async (q) => (await api.get(`${url}/matches?${encode({ q })}`)).data }) : null;
    const more = { match: () => [field({ label: 'Student *', control: pick.el, hint: 'Those of this school who still owe for the term, and have no row.' })], correct: () => [text('Amount Paid (₦) *', 'amount', '', { inputmode: 'decimal', maxlength: 24 })] }[action];
    const ok = await doWithReason({
      title: LABELS[action], words, more: more ? more() : [], label: action === 'match' ? 'Match' : action === 'correct' ? 'Correct' : LABELS[action],
      work: ({ reason }, form) => post(l, { action, reason, amount: read(form, 'amount'), studentId: pick && pick.value() ? pick.value().id : undefined }),
    });
    if (ok) { toast('Difference settled.'); await load(); }
  }
}
