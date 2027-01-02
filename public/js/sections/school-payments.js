/*
 * Payment Processing (#school/payments): the term's charge, what each school says was paid, the differences still to settle,
 * what waits to be posted and who did not pay. An upload is settled and approved on its own page (school-payment.js).
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { NUM, encode, lineTable, mono, note, plural } from './accounts-common.js';
import { date, excelButton, grid, printButton, read, readDate, select, send, text, two } from './school-common.js';
import { BASE, doWithReason, naira, paperPill, some, tabAsked, takeFile } from './school-money.js';

const SCREEN = 'school.payments';
const P = `${BASE}/payments`;
const TABS = [['schedule', 'Print Payment Schedule'], ['uploads', 'Payment Upload'], ['differences', 'Print Discrepancy Report'], ['update', 'Payment Update'], ['defaulters', 'Defaulter for the Year']];
const money = (key, label) => ({ key, label, render: (r) => some(r[key]), ...NUM });
const whereNext = (u) => h('span', { className: 'text-muted-foreground', text: u.next || '-' });

export async function mountPayments(outlet, { info, intent = null, query = {} }) {
  let options = (await api.get(`${P}/options`)).data;
  let tab = tabAsked(TABS, intent, query, 'schedule');
  let term = options.terms.length ? String((options.terms.find((t) => t.status === 'current') || options.terms[0]).id) : '';
  const mayAdd = can(SCREEN, 'add');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
  const actions = h('div', { className: 'flex flex-wrap gap-2' });
  const body = h('div', { dataset: { paymentsTab: '' } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'The term’s charge: who is to pay, what was paid and who did not', actions: [actions] }), tabs.el, body);
  counts();
  const DRAW = { schedule, uploads, differences, update, defaulters };
  await show();
  if (intent && intent.open === 'upload' && mayAdd && options.terms.length) upload();

  function counts() { tabs.setCount('differences', options.unsettled); tabs.setCount('update', options.open); }
  async function refresh() { options = (await api.get(`${P}/options`)).data; counts(); await show(); }
  /** Each tab draws into its own box, so one left while it still loads draws nowhere. */
  async function show() {
    const box = h('div');
    body.replaceChildren(box);
    actions.replaceChildren();
    if (!options.terms.length) {
      box.append(card({ body: emptyState({ icon: 'calendar-check', title: 'No Term Yet', text: 'The first term is started under School Administration, Initiate Term. Its charge, what the schools paid and who did not are then listed here.' }) }));
      return;
    }
    await DRAW[tab](box, (...nodes) => { if (box.isConnected) actions.replaceChildren(...nodes.filter(Boolean)); });
  }
  function termFilter() { return { name: 'term', label: 'Term', options: options.terms.map((t) => ({ value: String(t.id), label: t.label })), value: term, placeholder: 'Present Term', width: 'w-56' }; }
  function schoolFilter() { return { name: 'schoolId', label: 'School', options: options.schools.map((s) => ({ value: s.id, label: s.name })), placeholder: 'All Schools', width: 'w-56' }; }
  function totalLine() { return h('p', { className: 'mb-3 text-sm font-semibold tabular-nums', role: 'status' }); }
  function uploadButton() { return mayAdd ? button({ label: 'Payment Upload', icon: 'upload', variant: 'primary', onClick: upload }) : null; }

  // ---- the schedule ----

  function schedule(box, act) {
    const total = totalLine();
    const tb = toolbar({ search: { placeholder: 'Search name, number or school', name: 'q' }, filters: [termFilter(), schoolFilter()], noun: ['student', 'students'], onChange: (v) => { term = v.term || term; lv.reload({ resetPage: true }); } });
    const lv = listView({
      columns: [{ key: 'regNumber', label: 'Registration Number', render: (r) => mono(r.regNumber) }, { key: 'name', label: 'Full Name' }, { key: 'school', label: 'School Name' }, { key: 'city', label: 'School City' }, { key: 'level', label: 'School Type' }, money('amount', 'Charge (₦)'), money('fromHeld', 'From Money Held (₦)'), money('toPay', 'Amount to Pay (₦)')],
      load: ({ page }) => api.get(`${P}/schedule?${encode({ ...tb.values(), page })}`), onPick: can('school.students') ? (r) => navigate(`school/students/${r.studentId}`) : null,
      card: { avatar: (r) => r.name, title: (r) => r.name, subtitle: (r) => `${r.regNumber} · ${r.school}${r.fromHeld === '0.00' ? '' : ` · ${naira(r.fromHeld)} from money held`}`, aside: (r) => h('span', { className: 'text-sm font-medium tabular-nums', text: naira(r.toPay) }) },
      empty: { icon: 'file-text', title: 'Nobody on the Schedule', text: 'No student was charged for this term.' }, onLoaded: ({ meta }) => { tb.setCount(meta.total); total.replaceChildren(...sums(meta)); },
    });
    /** What is asked for, and why it is less than the charge. */
    function sums(m) {
      if (!m.total_amount) return [];
      const line = (words) => h('span', { className: 'block font-normal text-muted-foreground', text: words });
      return [
        h('span', { className: 'block', text: `Total to Pay ${formatMoney(m.total_amount)}` }),
        m.from_held === '0.00' ? null : line(`Charge ${formatMoney(m.charged)}, less ${formatMoney(m.from_held)} from money held.`),
        m.whole.n ? line(`Not listed: ${plural(m.whole.n, 'student')} whose whole charge, ${formatMoney(m.whole.amount)}, money held paid.`) : null,
      ].filter(Boolean);
    }
    box.replaceChildren(tb.el, total, lv.el);
    act(printButton('Export to PDF', 'Payment Schedule', () => `${P}/schedule/print?${encode(tb.values())}`, 'payment-schedule'), excelButton(() => `${P}/schedule/export?${encode(tb.values())}`, 'payment-schedule'));
  }

  // ---- what each school sent ----

  async function uploads(box, act) {
    const tb = toolbar({ search: { placeholder: 'Search number, school or file', name: 'q' }, filters: [termFilter()], noun: ['upload', 'uploads'], onChange: (v) => { const other = (v.term || term) !== term; term = v.term || term; if (other) stand(); lv.reload({ resetPage: true }); } });
    const lv = uploadList(tb, {}, 'No Uploads', 'Upload what a school says was paid.', false);
    const standing = h('div', { className: 'mb-4' });
    box.replaceChildren(tb.el, standing, lv.el);
    act(uploadButton());
    await stand();

    async function stand() {
      const s = (await api.get(`${P}/standing?${encode({ term })}`)).data;
      const where = (r) => { const p = r.status === 'none' ? pill('Not Received', 'error') : paperPill({ status: r.status }); return r.uploadId ? h('a', { href: `#school/payments/${r.uploadId}`, 'aria-label': `${r.school}: ${r.label}` }, p) : p; };
      const missed = (r) => (r.missed && mayAdd ? button({ label: 'Record as Defaulters', icon: 'triangle-alert', variant: 'ghost', ariaLabel: `Record as Defaulters: ${r.school}`, onClick: () => recordSchool(r, s.term) }) : null);
      standing.replaceChildren(card({ title: `Each School, ${s.term.label}`, padded: false, body: lineTable({
        columns: [{ label: 'School', className: 'break-words font-medium', render: (r) => r.school }, { label: 'Students', num: true, render: (r) => String(r.students) }, { label: 'Due (₦)', num: true, render: (r) => some(r.due) }, { label: 'From Money Held (₦)', num: true, render: (r) => some(r.fromHeld) }, { label: 'Received in All (₦)', num: true, render: (r) => some(r.received) }, { label: 'Payment', render: where }, { label: '', className: 'text-right', render: missed }],
        rows: s.rows, none: 'Nothing is due for this term.', phone: (r) => ({ title: r.school, subtitle: h('span', { className: 'inline-flex flex-wrap items-center gap-2' }, [plural(r.students, 'student'), where(r)]), amounts: [['Due', some(r.due)], ['From Money Held', some(r.fromHeld)], ['Received in All', some(r.received)]], action: missed(r) }),
      }) }));
    }
  }
  /** Uploads in a list; `next` shows what each waits for. */
  function uploadList(tb, more, title, words, next) {
    return listView({
      columns: [
        { key: 'number', label: 'Upload', render: (u) => mono(u.number) }, { key: 'label', label: 'For', render: (u) => two(u.label, next ? u.termLabel : u.file) }, ...(next ? [] : [{ key: 'rows', label: 'Rows', ...NUM }]), money('total', 'Total in File (₦)'),
        { key: 'differences', label: next ? 'Not Settled' : 'Differences', render: (u) => String(next ? u.unsettled : u.differences), ...NUM }, ...(next ? [{ key: 'next', label: 'Next', render: whereNext }] : []), { key: 'status', label: 'Status', render: (u) => paperPill(u) },
      ],
      load: ({ page }) => api.get(`${P}/uploads?${encode({ ...tb.values(), ...more, page })}`), onPick: (u) => navigate(`school/payments/${u.id}`),
      card: { title: (u) => u.label, subtitle: (u) => `${u.number} · ${formatMoney(u.total)} · ${next ? u.next : plural(u.differences, 'difference')}`, aside: (u) => paperPill(u) },
      empty: { icon: 'upload', title, text: words }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
  }
  async function recordSchool(r, t) {
    const words = `${plural(r.unpaid, 'student')} of ${r.school} will be listed as not having paid ${t.label}: ${formatMoney(r.unpaidTotal)}. They can still pay later.`;
    if (await doWithReason({ title: 'Record as Defaulters', words, label: 'Record as Defaulters', work: ({ reason }) => api.post(`${P}/defaulters`, { term: t.id, schoolId: r.schoolId, reason }) })) { toast(`${plural(r.unpaid, 'defaulter')} recorded.`); await refresh(); }
  }
  async function upload() {
    const done = await takeFile({
      title: 'Payment Upload', url: { template: `${P}/template`, check: `${P}/check`, save: `${P}/uploads` }, template: 'payment-upload', about: 'One file is of one school and one term. What differs from the schedule is listed after it is saved.',
      first: (kept) => [grid(
        select('Term *', 'term', options.terms.map((t) => ({ value: String(t.id), label: t.label })), kept.term || term), select('School *', 'schoolId', options.schools.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name })), kept.schoolId || ''),
        text('Total on the School’s Advice (₦)', 'total', kept.total || '', { inputmode: 'decimal', maxlength: 24, optional: true, hint: 'The rows must add up to it.' }),
      )],
      columns: [{ label: 'School', render: (x) => x.school || 'N/A' }, { label: 'Amount (₦)', num: true, render: (x) => (x.amount ? naira(x.amount) : x.text || 'N/A') }],
      fine: () => 'No mistakes. Saving lists the differences from the schedule; nothing is posted yet.', save: () => 'Save Upload',
    });
    if (!done) return;
    toast(`Upload saved as ${done.number}. Settle its differences here.`);
    navigate(`school/payments/${done.id}`);
  }

  // ---- the differences of every open upload ----

  function differences(box, act) {
    const tb = toolbar({ search: { placeholder: 'Search name, number or school', name: 'q' }, noun: ['difference', 'differences'], onChange: () => lv.reload({ resetPage: true }) });
    const lv = listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (l) => mono(l.regNumber) }, { key: 'name', label: 'Full Name', render: (l) => l.name || 'Not found' }, { key: 'school', label: 'School Name, City and Type', render: (l) => two(l.school, `${l.city || 'N/A'} · ${l.level}`) }, money('expected', 'Amount (₦)'), money('amount', 'Paid (₦)'), money('held', 'Held (₦)'),
        { key: 'what', label: 'What' }, { key: 'upload', label: 'Upload', render: (l) => mono(l.upload) }, { key: 'action', label: 'Action', render: (l) => (l.settled ? pill(l.actionLabel || 'None needed', 'success') : pill('Not Settled', 'warning')) },
      ],
      load: ({ page }) => api.get(`${P}/differences?${encode({ ...tb.values(), page })}`), onPick: (l) => navigate(`school/payments/${l.uploadId}`),
      card: { title: (l) => l.name || l.regNumber, subtitle: (l) => `${l.what} · ${l.upload} · ${l.school}`, aside: (l) => pill(l.settled ? 'Settled' : 'Not Settled', l.settled ? 'success' : 'warning') },
      empty: { icon: 'circle-check', title: 'No Discrepancies', text: 'No open upload differs from the schedule.' }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    box.replaceChildren(h('div', { className: 'mb-3' }, note('A difference is settled on its upload’s page. Nothing is posted while one is not.', 'quiet')), tb.el, lv.el);
    act(printButton('Export to PDF', 'Payment Discrepancies', () => `${P}/differences/print?${encode(tb.values())}`, 'discrepancies'), excelButton(() => `${P}/differences/export?${encode(tb.values())}`, 'discrepancies'));
  }

  // ---- what is not posted yet ----

  function update(box, act) {
    const tb = toolbar({ search: { placeholder: 'Search number, school or file', name: 'q' }, noun: ['upload', 'uploads'], onChange: () => lv.reload({ resetPage: true }) });
    const lv = uploadList(tb, { open: 1 }, 'Nothing Waits to Be Updated', 'Every upload is posted or set aside.', true);
    box.replaceChildren(h('div', { className: 'mb-3' }, note('Payment Update posts an upload once every difference is settled, and a second person approves it.', 'quiet')), tb.el, lv.el);
    act(uploadButton());
  }

  // ---- who did not pay ----

  function defaulters(box, act) {
    const total = totalLine();
    let known = '';
    const tb = toolbar({ search: { placeholder: 'Search name, number or school', name: 'q' }, filters: [{ name: 'session', label: 'Period', options: [], placeholder: 'All Sessions', width: 'w-44' }, schoolFilter()], noun: ['charge', 'charges'], onChange: () => lv.reload({ resetPage: true }) });
    const lv = listView({
      columns: [{ key: 'regNumber', label: 'Registration Number', render: (r) => mono(r.regNumber) }, { key: 'name', label: 'Full Name' }, { key: 'school', label: 'School Name' }, { key: 'termLabel', label: 'Term' }, { key: 'why', label: 'Why', render: (r) => h('span', { className: 'block max-w-[14rem] break-words', text: r.why }) }, money('owed', 'Owed (₦)')],
      load: ({ page }) => api.get(`${P}/defaulters?${encode({ ...tb.values(), page })}`), onPick: (r) => defaulter(r.id),
      card: { avatar: (r) => r.name, title: (r) => r.name, subtitle: (r) => `${r.regNumber} · ${r.termLabel} · ${r.school}`, aside: (r) => h('span', { className: 'text-sm font-medium tabular-nums text-error', text: naira(r.owed) }) },
      empty: { icon: 'circle-check', title: 'No Defaulters', text: 'Every charge that is due was paid, or is still being taken in.' },
      onLoaded: ({ meta }) => {
        tb.setCount(meta.total);
        total.textContent = meta.owed ? `Owed ${formatMoney(meta.owed)}` : '';
        const sessions = (meta.sessions || []).join();
        if (sessions !== known) { known = sessions; tb.setOptions('session', meta.sessions); }
      },
    });
    box.replaceChildren(tb.el, total, lv.el);
    act(printButton('Export to PDF', 'Defaulters', () => `${P}/defaulters/print?${encode(tb.values())}`, 'defaulters'), excelButton(() => `${P}/defaulters/export?${encode(tb.values())}`, 'defaulters'));
  }
  async function defaulter(id) {
    let c;
    try { c = (await api.get(`${P}/defaulters/${id}`)).data; } catch (err) { toast(err.message, 'error'); return; }
    const pays = mayAdd && !c.waiting;
    const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      c.waiting ? note([`A payment waits for approval: `, h('a', { href: `#school/payments/${c.waiting.id}`, className: 'font-semibold underline underline-offset-2', text: c.waiting.number, onClick: () => dlg.close() }), '.']) : null,
      facts([['Student', c.name], ['Registration Number', c.regNumber], ['School', c.school], ['Term', c.termLabel], ['Charged', formatMoney(c.amount)], ...(c.fromHeld === '0.00' ? [] : [['Paid from Money Held', formatMoney(c.fromHeld)]]), ['Paid in All', formatMoney(c.paid)], ['Owed', formatMoney(c.owed)], ['Recorded', formatDisplayDate(c.defaulterOn)], ['Why', c.why]]),
      pays ? grid(text('Amount Paid (₦) *', 'amount', naira(c.owed), { inputmode: 'decimal', maxlength: 24, hint: 'The whole of it, or a part.' }), date('Date Paid *', 'date', ''), text('Receipt or Teller No *', 'receipt', '', { maxlength: 50 })) : null,
    ]);
    const dlg = openDialog({ title: 'Defaulter', size: 'lg', body: form });
    const go = pays ? button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: run }) : null;
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), go].filter(Boolean));
    form.addEventListener('submit', (e) => { e.preventDefault(); if (go) run(); });
    async function run() {
      const done = await send(form, go, () => api.post(`${P}/defaulters/${c.id}/pay`, { amount: read(form, 'amount'), date: readDate(form, 'date'), receipt: read(form, 'receipt') }));
      if (!done) return;
      dlg.close();
      toast(`Payment sent for approval as ${done.number}.`);
      await refresh();
    }
  }
}
