/*
 * Student Claims (#school/claims): the students on claim with what is left of each, the school fees paid from their claims, by
 * school or by file, and the claim of one student. One claim has its own page (school-claim.js).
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
import { field } from '../ui/field.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { NUM, encode, lineTable, mono, note, plural, signed, tileRow } from './accounts-common.js';
import { excelButton, grid, orNone, printButton, read, select, send, text, two } from './school-common.js';
import { BASE, documentsOf, naira, paperNotes, paperPill, reverseButton, some, studentSelect, tabAsked, takeFile, waitingCard } from './school-money.js';

const SCREEN = 'school.claims';
const C = `${BASE}/claims`;
const D = `${BASE}/deductions`;
const TABS = [['claims', 'Claim Payment Proposal'], ['deductions', 'Claim School Reimbursement'], ['status', 'Claim Status']];
const PAID = { posted: 'Paid' };
/** Who becomes Active when a voucher is approved, because it takes the last of their claims; null when nobody does. */
function ends(d) {
  const names = d.rows.filter((r) => r.endsClaim).map((r) => r.name);
  if (!names.length) return null;
  return note(`It takes the last of the claim of ${names.length > 3 ? plural(names.length, 'student') : names.join(', ')}. After it ${names.length > 1 ? 'they are' : 'the student is'} Active again, and charged from the next term that starts.`, 'info');
}
const money = (key, label) => ({ key, label, render: (r) => some(r[key]), ...NUM });
/** Each fee paid from a claim, for Claim Status, the claim's page and the student's. */
export const paidTable = (paid, total) => lineTable({
  columns: [{ label: 'Date', render: (r) => formatDisplayDate(r.date) || 'N/A' }, { label: 'School', className: 'break-words', render: (r) => orNone(r.school) }, { label: 'Voucher', render: (r) => mono(r.voucher) }, { label: 'Term', render: (r) => r.termLabel }, { label: 'Amount (₦)', num: true, render: (r) => naira(r.amount) }],
  rows: paid, none: 'Nothing has been paid from the claim yet.', foot: paid.length ? ['Total', '', '', '', naira(total)] : null, phone: (r) => ({ title: r.voucher, subtitle: [formatDisplayDate(r.date), r.termLabel, r.school].filter(Boolean).join(' · '), amounts: [['Amount', naira(r.amount)]] }),
});
export const claimTiles = (c) => tileRow([
  statTile({ label: 'Claim Amount', value: formatMoney(c.amount), icon: 'file-text', tone: 'brand', sub: c.number }), statTile({ label: 'Total Claimed to Date', value: formatMoney(c.paidOut), icon: 'database', tone: 'secondary', sub: 'School fees paid from it' }),
  statTile({ label: 'Left', value: formatMoney(c.left), icon: 'graduation-cap', tone: c.usedUp ? 'warning' : 'success', sub: c.usedUp ? 'Used up' : 'For the terms to come' }),
]);

export async function mountClaims(outlet, { info, intent = null, query = {} }) {
  let options = (await api.get(`${C}/options`)).data;
  let tab = tabAsked(TABS, intent, query.deduction ? { tab: 'deductions' } : query, 'claims');
  let list = null;
  const mayAdd = can(SCREEN, 'add');
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
  const actions = h('div', { className: 'flex flex-wrap gap-2' });
  const body = h('div', { dataset: { claimsTab: '' } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Students on claim and the school fees paid from their claims', actions: [actions] }), tabs.el, body);
  counts();
  const DRAW = { claims, deductions, status };
  await show();
  if (query.deduction) openDeduction(query.deduction);
  const OPEN = { claim: initiate, 'claim-upload': claimUpload, reimbursement: reimburse, 'reimbursement-upload': reimburseUpload };
  if (intent && OPEN[intent.open] && mayAdd) OPEN[intent.open]();

  function counts() { tabs.setCount('claims', options.waiting.claims); tabs.setCount('deductions', options.waiting.deductions); }
  async function refresh() { options = (await api.get(`${C}/options`)).data; counts(); if (list) list.reload(); }
  async function show() {
    const box = h('div');
    list = null;
    body.replaceChildren(box);
    actions.replaceChildren();
    await DRAW[tab](box, (...nodes) => { if (box.isConnected) actions.replaceChildren(...nodes.filter(Boolean)); });
  }
  function noTerm() { if (!options.present) toast('There is no term yet. Start the first one under School Administration, Initiate Term.', 'error'); return !options.present; }

  // ---- the claims ----

  function claims(box, act) {
    const total = h('p', { className: 'mb-3 text-sm font-semibold tabular-nums', role: 'status' });
    const tb = toolbar({
      search: { placeholder: 'Search name, number or school', name: 'q' }, noun: ['claim', 'claims'], onChange: () => lv.reload({ resetPage: true }),
      filters: [{ name: 'show', label: 'Show', options: Object.entries(options.show).filter(([k]) => k !== 'standing').map(([value, label]) => ({ value, label })), placeholder: options.show.standing, width: 'w-52' }],
    });
    const lv = listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (c) => mono(c.regNumber) }, { key: 'name', label: 'Full Name', render: (c) => two(c.name, c.number) }, { key: 'school', label: 'School', render: (c) => two(c.school, c.class) },
        money('amount', 'Claim Amount (₦)'), money('paidOut', 'Paid to Date (₦)'), { key: 'left', label: 'Left (₦)', render: (c) => (c.status === 'granted' ? naira(c.left) : '-'), ...NUM }, { key: 'status', label: 'Status', render: (c) => paperPill(c) },
      ],
      load: ({ page }) => api.get(`${C}?${encode({ ...tb.values(), page })}`), onPick: (c) => navigate(`school/claims/${c.id}`),
      card: { avatar: (c) => c.name, title: (c) => c.name, subtitle: (c) => `${c.regNumber} · ${c.school} · ${naira(c.amount)}`, aside: (c) => paperPill(c) },
      empty: { icon: 'graduation-cap', title: 'No Claims', text: 'A claim sets a sum aside for a student whose parent or sponsor has died.' }, onLoaded: ({ meta }) => { tb.setCount(meta.total); total.textContent = meta.left ? `Left of claims ${formatMoney(meta.left)}` : ''; },
    });
    list = lv;
    box.replaceChildren(tb.el, total, lv.el);
    act(
      mayAdd ? button({ label: 'Initiate Claim', icon: 'plus', variant: 'primary', onClick: initiate }) : null, mayAdd ? button({ label: 'Claim Upload', icon: 'upload', onClick: claimUpload }) : null,
      options.present ? printButton('Export to PDF', 'Claim Payment Report', () => `${C}/print`, 'claim-payment-report') : null, options.present ? excelButton(() => `${C}/export`, 'claim-payment-report') : null
    );
  }
  function basisBoxes() {
    return [
      select('Why the Student Is Eligible *', 'basis', Object.entries(options.basis).map(([value, label]) => ({ value, label })), ''),
      text('Reason', 'reason', '', { maxlength: 255, hint: 'Needed for another reason. For a death, the paper it is known from.' }),
    ];
  }
  async function initiate() {
    if (noTerm()) return;
    const seen = h('div', { dataset: { eligible: '' } });
    const pick = studentSelect({ onPick: look });
    const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      field({ label: 'Student Number *', control: pick.el }), seen, ...basisBoxes(),
      h('p', { className: 'text-xs text-muted-foreground', text: 'The amount is the claim sum of the school’s level in the month it is entered. Nothing is posted until a second person approves.' }),
    ]);
    const dlg = openDialog({ title: 'Initiate Claim', size: 'lg', body: form });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: run });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    async function look(s) {
      seen.replaceChildren();
      if (!s) return;
      let r;
      try { r = (await api.get(`${C}/preview?${encode({ studentId: s.id })}`)).data; } catch (err) { seen.replaceChildren(note(err.message, 'error')); return; }
      if (!pick.value() || pick.value().id !== s.id) return;
      seen.replaceChildren(r.refusal ? note(r.refusal, 'error') : facts([['School', r.school], ['Level', r.level], ['Class', r.class], ['Claim Amount', formatMoney(r.amount)], ['Term', options.present.label]]));
    }
    async function run() {
      const done = await send(form, go, () => api.post(C, { studentId: pick.value() ? pick.value().id : null, basis: read(form, 'basis'), reason: read(form, 'reason') }));
      if (!done) return;
      dlg.close();
      toast(`Claim ${done.number} sent for approval.`);
      await refresh();
    }
  }
  async function claimUpload() {
    if (noTerm()) return;
    const done = await takeFile({
      title: 'Claim Upload', url: { template: `${C}/template`, check: `${C}/upload/check`, save: `${C}/upload` }, template: 'claim-upload', about: 'The amount is not in the file: it follows the level of the student’s school.', then: basisBoxes,
      columns: [{ label: 'School', render: (x) => two(x.school || 'N/A', x.class), text: (x) => [x.school || 'N/A', x.class].filter(Boolean).join(', ') }, { label: 'Claim (₦)', num: true, render: (x) => (x.amount ? naira(x.amount) : 'N/A') }], fine: () => 'No mistakes. Every claim is sent for approval, or none; the reason given is of all of them.', save: (r) => `Send ${plural(r.count, 'Claim')} for Approval`,
    });
    if (done) { toast(`${plural(done.saved, 'claim')} sent for approval.`); await refresh(); }
  }

  // ---- the fees paid from them ----

  function deductions(box, act) {
    const tb = toolbar({ search: { placeholder: 'Search voucher or school', name: 'q' }, noun: ['voucher', 'vouchers'], onChange: () => lv.reload({ resetPage: true }) });
    const lv = listView({
      columns: [{ key: 'voucher', label: 'Voucher', render: (d) => mono(d.voucher) }, { key: 'label', label: 'For', render: (d) => two(d.label, d.termLabel) }, { key: 'date', label: 'Date', render: (d) => formatDisplayDate(d.date) }, { key: 'students', label: 'Students', ...NUM }, money('total', 'Total (₦)'), { key: 'status', label: 'Status', render: (d) => paperPill(d, PAID) }],
      load: ({ page }) => api.get(`${D}?${encode({ ...tb.values(), page })}`), onPick: (d) => openDeduction(d.id),
      card: { title: (d) => d.label, subtitle: (d) => `${d.voucher} · ${plural(d.students, 'student')} · ${naira(d.total)}`, aside: (d) => paperPill(d, PAID) },
      empty: { icon: 'file-text', title: 'No Fees Paid Yet', text: 'Pay a school’s fees from its students’ claims.' }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    list = lv;
    box.replaceChildren(tb.el, lv.el);
    act(mayAdd ? button({ label: 'Claim School Reimbursement', icon: 'plus', variant: 'primary', onClick: reimburse }) : null, mayAdd ? button({ label: 'Reimbursement Upload', icon: 'upload', onClick: reimburseUpload }) : null);
  }
  async function reimburse() {
    if (noTerm()) return;
    let plan = null;
    const seen = h('div', { dataset: { plan: '' } });
    const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      grid(select('School *', 'schoolId', options.schools.map((s) => ({ value: s.id, label: s.name })), '', { hint: 'The schools with a student on claim' }), text('Voucher No *', 'voucher', '', { maxlength: 30 })), seen,
    ]);
    const dlg = openDialog({ title: `Claim School Reimbursement · ${options.present.label}`, size: '2xl', body: form });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', disabled: true, onClick: run });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); if (!go.disabled) run(); });
    form.addEventListener('change', (e) => { if (e.target.name === 'schoolId') look(); });
    await look();
    async function look() {
      const schoolId = read(form, 'schoolId');
      let r;
      try { r = (await api.get(`${D}/preview?${encode({ schoolId })}`)).data; } catch (err) { seen.replaceChildren(note(err.message, 'error')); return; }
      if (schoolId !== read(form, 'schoolId')) return;
      plan = r;
      const box = form.querySelector('[name="voucher"]');
      if (!box.value) box.value = r.voucher;
      go.disabled = !r.school || r.totals.toPay === '0.00';
      if (!r.school) { seen.replaceChildren(h('p', { className: 'text-sm text-muted-foreground', text: 'Choose the school: each student on claim there is listed, with what is left and this term’s fee.' })); return; }
      seen.replaceChildren(h('div', { className: 'space-y-3' }, [
        go.disabled ? note('There is nothing to pay for this school this term.') : null,
        lineTable({
          columns: [{ label: 'Student', render: (x) => two(x.name, x.regNumber) }, { label: 'Parent', className: 'break-words', render: (x) => orNone(x.parent) }, { label: 'Sex', render: (x) => (x.sex === 'male' ? 'Male' : 'Female') }, { label: 'Age', render: (x) => orNone(x.age) }, { label: 'Class', render: (x) => x.class }, { label: 'Amount (₦)', num: true, render: (x) => naira(x.left) }, { label: 'School Fee (₦)', num: true, render: (x) => some(x.fee) },
            { label: 'To Pay (₦)', num: true, render: (x) => naira(x.toPay) }, { label: 'Remark', className: 'max-w-[12rem] break-words', render: (x) => x.why }],
          rows: r.rows, none: 'No student of this school is on claim.', foot: ['Total', '', '', '', '', naira(r.totals.left), naira(r.totals.fee), naira(r.totals.toPay), ''],
          phone: (x) => ({ title: x.name, subtitle: [x.regNumber, x.class, x.why].filter(Boolean).join(' · '), amounts: [['Amount', naira(x.left)], ['School Fee', some(x.fee)], ['To Pay', naira(x.toPay)]] }),
        }),
        h('p', { className: 'text-xs text-muted-foreground', text: 'Each student on claim in the school. Amount is what is left of the claim; To Pay is what is taken from it, once a term.' }),
      ]));
    }
    async function run() {
      const done = await send(form, go, () => api.post(D, { schoolId: read(form, 'schoolId'), voucher: read(form, 'voucher'), total: plan.totals.toPay }));
      if (!done) { go.disabled = false; return; }
      dlg.close();
      toast(`Voucher ${done.voucher} sent for approval.`);
      await refresh();
    }
  }
  async function reimburseUpload() {
    if (noTerm()) return;
    const done = await takeFile({
      title: 'Reimbursement Upload', url: { template: `${D}/template`, check: `${D}/upload/check`, save: `${D}/upload` }, template: 'reimbursement-upload', about: 'Each row takes an amount from a student’s claim, never more than is left of it.',
      then: (r) => [text('Voucher No *', 'voucher', r.voucher || '', { maxlength: 30 })], columns: [{ label: 'Amount (₦)', num: true, render: (x) => (x.amount ? naira(x.amount) : x.text || 'N/A') }, { label: 'Remark', className: 'break-words', render: (x) => x.remark }],
      fine: () => 'No mistakes. Every row is paid when a second person approves, or none.', save: () => 'Send for Approval',
    });
    if (done) { toast(`Voucher ${done.voucher} sent for approval.`); await refresh(); }
  }
  /** One voucher, in a dialog: who it pays for, its posting, and the answers. */
  async function openDeduction(id) {
    let d;
    try { d = (await api.get(`${D}/${encodeURIComponent(id)}`)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); return; }
    const dlg = openDialog({ title: `Voucher ${d.voucher}`, size: '2xl' });
    const again = async () => { dlg.close(); await refresh(); openDeduction(id); };
    dlg.setBody(h('div', { className: 'space-y-4', dataset: { deduction: d.status } }, [
      ...paperNotes(d, SCREEN),
      waitingCard(d, { screen: SCREEN, url: `${D}/${d.id}`, title: d.kind === 'school' ? 'Claim School Reimbursement' : 'Reimbursement Upload', onDone: again, post: `Pay ${formatMoney(d.total)} on ${d.voucher}: school fees of ${plural(d.students, 'student')}, taken from their claims.`, extra: ends(d), undo: `Reverse ${d.voucher}. What it took is put back on each claim, and a student whose claim it had used up is On Claim again.` }),
      facts([[d.kind === 'school' ? 'School' : 'File', d.label], ['Term', d.termLabel], ['Status', paperPill(d, PAID)], ['Students', String(d.students)], ['Total', formatMoney(d.total)], ['Entered By', signed(d.enteredBy, d.enteredAt)], ['Approved By', ['posted', 'reversed'].includes(d.status) ? signed(d.decidedBy, d.decidedAt) : ''], ['Document', documentsOf(d, again)]]),
      lineTable({
        columns: [{ label: 'Student', render: (r) => two(r.name, r.regNumber) }, { label: 'School Fee (₦)', num: true, render: (r) => some(r.fee) }, { label: 'Paid (₦)', num: true, render: (r) => naira(r.amount) }, { label: 'Remark', className: 'break-words', render: (r) => r.remark }],
        rows: d.rows, foot: ['Total', some(d.totalFee), naira(d.total), ''], phone: (r) => ({ title: r.name, subtitle: [r.regNumber, r.remark].filter(Boolean).join(' · '), amounts: [['School Fee', some(r.fee)], ['Paid', naira(r.amount)]] }),
      }),
    ]));
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), reverseButton(d, { what: `Voucher ${d.voucher}`, url: `${D}/${d.id}`, onDone: again })].filter(Boolean));
  }

  // ---- the claim of one student ----

  function status(box, act) {
    const seen = h('div', { dataset: { claimOf: '' } }, card({ body: emptyState({ icon: 'search', title: 'Search for a Student', text: 'The claim, each school fee paid from it and what is left.' }) }));
    const pick = studentSelect({ onPick: look });
    box.replaceChildren(h('div', { className: 'mb-4 max-w-xl' }, field({ label: 'Student Registration Number', control: pick.el })), seen);
    async function look(s) {
      if (!s) return;
      act();
      let r;
      try { r = (await api.get(`${C}/of/${s.id}`)).data; } catch (err) { seen.replaceChildren(note(err.message, 'error')); return; }
      if (!r.claim || r.claim.status !== 'granted') {
        seen.replaceChildren(card({ body: emptyState({ icon: 'graduation-cap', title: 'No Claim', text: r.claim ? `The claim of ${r.student.name}, ${r.claim.number}, waits for approval.` : `No claim has been granted to ${r.student.name}.` }) }));
        return;
      }
      seen.replaceChildren(
        h('h2', { className: 'mb-3 text-base font-semibold' }, [h('a', { href: `#school/claims/${r.claim.id}`, className: 'text-secondary hover:underline', text: r.student.name }), ` · ${r.student.regNumber} · ${r.student.school}`]),
        claimTiles(r.claim), paidTable(r.paid, r.claim.paidOut)
      );
      act(printButton('Export to PDF', 'Claim Summary', () => `${C}/of/${s.id}/print`, `claim-summary_${r.student.regNumber.replace(/[^A-Za-z0-9-]+/g, '-')}`));
    }
  }
}
