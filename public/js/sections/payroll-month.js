/*
 * One payroll month of a class (#payroll/months/<id>), with the Navy's lines and the IPPIS lines in one list: what was read, what each line is, who gives less or more than is due, what will
 * be posted or was, and what may be done with it now. A month payroll changed after it was posted shows the difference
 * and is reversed from here, whole. The server checks all of it again.
 */
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { confirmDialog } from '../ui/confirm.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { factPanels, facts } from '../ui/facts.js';
import { clearFieldErrors, field, setFieldErrors, textInput } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { getFund } from '../shell/fund.js';
import { confirmIdentity } from '../shell/confirm-identity.js';
import { NO_CLEAR, askReason, attempt, encode, filterRow, lineTable, mono, note, num, ownNote, plural, signed, tileRow } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { stamp } from './admin-common.js';
import { CODES, MONTHS, bare, parts, statePills, sum, whileWaiting } from './payroll-common.js';
import { compared } from './payroll-months.js';

const TABS = [['matched', 'Matched'], ['unmatched', 'Unmatched'], ['short', 'Short'], ['over', 'Over'], ['missing', 'Missing'], ['codes', 'Unknown Codes'], ['left-out', 'Left Out'], ['totals', 'By Pay Code'], ['posting', 'Posting']];
const AGAINST = {
  short: ['Members payroll took less from than is due.', 'Short By (₦)', 'Nothing Is Short'], over: ['Members payroll took more from than is due.', 'Over By (₦)', 'Nothing Is Over'],
  missing: ['Members of this class with an amount due and nothing from the Navy or from IPPIS.', 'Not Received (₦)', 'Nobody Is Missing'],
};
// a fund collected once a year: whoever something came from in a month they are not due in
const TWICE = { twice: ['Members something came from in this month and in another month of the year. Payroll deducted it, so it is posted; what is wrong is put right in payroll.', 'Nobody Is Collected Twice'], others: ['Members something came from in this month who are not due in it.', 'Nobody Here'] };
const OTHERS = [['counted', 'Counts for the Year’s Collection'], ['alone', 'On Its Own, Not a Collection'], ['arrears', 'Arrears Alone']];
const WHY = [['side-missing', 'Missing Where It Should Be'], ['not-paid', 'Not Paid in This Month'], ['loan', 'Waiting for Loans'], ['repeated', 'The Same Deduction Again'], ['not-above-zero', 'Not Above Zero'], ['fraction', 'More Than Two Decimals'], ['other-side', 'Has the Line That Counts Too'], ['not-ours', 'Not for the Ledger']];
const SHORT_WHY = Object.fromEntries(WHY);
const GOES = { contribution: 'Contribution', loan: 'Loan Repayment', none: 'Not for the Ledger' };
const FROM = { name: 'from', label: 'From', options: [{ value: 'navy', label: 'Navy' }, { value: 'ippis', label: 'IPPIS' }], placeholder: 'Navy and IPPIS' };
const NOTHING_MISSING = ['not-ours', 'other-side'];
const positive = (v) => String(v).replace(/^-/, '');
const LINK = 'font-semibold underline underline-offset-2';

export async function mountPayrollMonth(outlet, { params }) {
  const base = `/api/payroll/months/${encodeURIComponent(params.id)}`;
  let left = false;
  let d;
  let tab = 'matched';
  let why = ''; // the reason Left Out is opened on
  let fundId = null; // whose short, over and missing are shown
  let which = ''; // of those not due, which are shown
  try { d = (await api.get(base)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(pageHeader({ title: 'Payroll Month' }), h('div', { className: `${CARD} overflow-hidden` }, [emptyState({ icon: 'download', title: 'Nothing Taken In', text: err.message }), h('div', { className: 'flex justify-center pb-8' }, button({ label: 'Payroll Months', variant: 'primary', href: '#payroll/months' }))]));
    return null;
  }
  const may = (action) => can(MONTHS, action);
  if (d.status === 'posted' || d.status === 'reversed') tab = 'posting';
  fundId = d.funds.length ? (d.funds.find((f) => getFund() && f.id === getFund().id) || d.funds[0]).id : null;
  const top = h('div');
  const below = h('div');
  // what only a fund of once a year has, and whoever is collected from twice before everything else
  const yearly = d.collections.some((c) => c.how === 'year');
  const twice = d.collections.filter((c) => c.twice.members);
  if (twice.length && !['posted', 'reversed'].includes(d.status)) { tab = 'twice'; if (!twice.some((c) => c.fundId === fundId)) fundId = twice[0].fundId; }
  const shown = yearly ? [['twice', 'Collected Twice'], ...TABS.slice(0, 5), ['others', 'Not Due'], ...TABS.slice(5)] : TABS;
  const tabs = inPageTabs({ tabs: shown.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; drawTab(); } });
  const off = statTile({ label: 'Short, Over and Missing', value: '...', icon: 'sliders-horizontal', tone: 'primary', sub: 'Being worked out' });
  outlet.replaceChildren(top, tabs.el, below);
  draw();
  // the strip brings its open tab into view once it is on the page, and here it lies below the first screen: the page starts at its top
  requestAnimationFrame(() => { const page = document.getElementById('page'); if (page && !left) page.scrollTop = 0; });
  return () => { left = true; };

  async function load() {
    let next;
    try { next = (await api.get(base)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the month.', 'error'); return; }
    if (left) return;
    d = next;
    draw();
  }

  // functions, not constants, from here on: these lines come after the return above, which a constant would never be set by

  // ---- the top of the page ----

  function draw() {
    const posted = d.status === 'posted' || d.status === 'reversed';
    const s = d.sums;
    const post = posted ? s.posted : s.toPost;
    const rest = posted ? { lines: s.leftOut.lines + s.toPost.lines } : s.leftOut;
    const tile = (label, value, icon_, tone, sub, money = true) => statTile({ label, value, icon: icon_, tone, sub, money });
    top.replaceChildren(h('div', { dataset: { payrollMonth: d.status } }, [
      h('a', { href: `#payroll/months?month=${d.period}`, className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Payroll Months']),
      pageHeader({ title: d.label, actions: actions() }),
      h('div', { className: '-mt-2 mb-4 flex flex-wrap gap-2' }, statePills({ state: d.status, payrollNow: d.payrollNow.state, reversalAsked: !!d.reversal && !d.reversal.approvedBy })),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, notes()),
      changed(),
      supplement(),
      tileRow([
        tile('Lines', String(d.lines), 'list', 'secondary', d.old ? sum(d.total) : `${d.tables.navy.lines} from the Navy, ${d.tables.ippis.lines} from IPPIS`, false),
        tile(posted ? 'Posted' : 'To Be Posted', sum(post.amount), 'check', 'brand', d.old || !post.lines ? plural(post.lines, 'line') : parts(where(post === s.posted ? d.postings.filter((p) => !p.reversal) : d.posting))),
        tile('Not Posted', String(rest.lines), 'triangle-alert', 'destructive', posted && s.toPost.lines ? `${plural(s.toPost.lines, 'line')} matched since, ${sum(s.toPost.amount)}` : sum(s.leftOut.amount), false),
        off,
      ]),
      outside(),
      h('div', { className: 'mb-4' }, card({ title: 'From Payroll', body: factPanels([
        { title: 'What Was Read', rows: [['Published', formatDisplayDate(String(d.publishedAt).slice(0, 10))], ['Package', d.packageId], ['Lines', String(d.lines)], ['Total', sum(d.total)], ...(d.old ? [] : [['From the Navy', `${plural(d.tables.navy.lines, 'line')}, ${sum(d.tables.navy.total)}`], ['From IPPIS', `${plural(d.tables.ippis.lines, 'line')}, ${sum(d.tables.ippis.total)}`]]), ['Net Pay', sameAs(d.net, sum)], ['Staff', sameAs(d.staff, (v) => (v === null ? 'N/A' : String(v)))]] },
        { title: 'Who Did What', rows: [['Taken In By', signed(d.takenBy, d.takenAt)], ...(d.addedBy ? [['Later Lines Taken In By', signed(d.addedBy, d.addedAt)]] : []), ['Sent for Approval By', signed(d.sentBy, d.sentAt)], ['Approved and Posted By', signed(d.approvedBy, d.approvedAt)], ...(d.status === 'reversed' && d.reversal ? [['Reversal Asked For By', signed(d.reversal.by, d.reversal.at)], ['Reversal Approved By', signed(d.reversal.approvedBy, d.reversal.approvedAt)]] : []), ['Compared With Payroll', d.payrollNow.comparedAt ? stamp(d.payrollNow.comparedAt) : 'Not since it was taken in']] },
      ]) })),
    ]));
    tabs.setCount('matched', s.posted.lines + s.toPost.lines);
    tabs.setCount('unmatched', s.unmatched.lines);
    tabs.setCount('codes', s.unknown.lines);
    tabs.setCount('left-out', s.held.lines);
    drawTab();
    countAgainst();
  }

  /** How much of the documents given comes from the Navy and how much from IPPIS: added in hundredths, exactly. */
  function where(rows) {
    const add = (key) => { const n = rows.reduce((t, p) => t + BigInt(p[key].replace('.', '')), 0n); const s = String(n < 0n ? -n : n).padStart(3, '0'); return `${n < 0n ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`; };
    return { navy: add('navy'), ippis: add('ippis') };
  }

  /** Ours beside the publication's own figure, and whether they agree. */
  function sameAs({ ours, published, same }, show) {
    if (same === null) return ours === null ? '' : show(ours);
    return h('span', { className: 'inline-flex flex-wrap items-center gap-2' }, [show(ours), same ? pill('Agrees', 'success') : pill(`Payroll says ${show(published)}`, 'error')]);
  }

  function notes() {
    const other = d.posting.filter((p) => p.otherMonth);
    return [
      ...d.collections.flatMap(collection),
      ...d.aboveOwed.map((f) => h('div', { dataset: { over: f.amount } }, note([h('b', { text: `${f.fund}: ${sum(f.amount)} deducted for loans is above what ${f.members === 1 ? 'the member owes' : `${f.members} members owe`}. ` }), 'It is posted with the rest and stands in credit on the member’s loan account. ', h('button', { type: 'button', className: LINK, text: 'See Them', onClick: () => seeOver(f) })], 'warning'))),
      d.status === 'checking' && d.rejectReason ? note(`Rejected by ${d.rejectedBy ? d.rejectedBy.name : 'someone'}: ${d.rejectReason}`, 'error') : null,
      d.status === 'waiting' && d.own ? ownNote('this month') : null,
      d.status === 'waiting' && !d.own && !may('approve') ? note('Waiting for someone who may approve.', 'quiet') : null,
      d.problem ? note(`${d.problem} Nothing can be posted until it has one.`, 'error') : null,
      other.length ? note(`${d.month} is not the open month of ${other.map((p) => `${p.fund} (${p.openLabel})`).join(' or ')}. It is posted in the open month, and the narration names ${d.month}.`) : null,
      d.noIppis && d.status !== 'reversed' ? note(`This month was taken in before payroll had any IPPIS lines for ${d.month}. When they come, compare with payroll and take the new lines in.`) : null,
      d.old && d.status === 'posted' ? note(`This is a month of before the Navy’s lines and the IPPIS lines were one month. It stays as it was posted. To take ${d.className}, ${d.month} in as one month, reverse this one first.`, 'info') : null,
      d.sums.sideMissing.lines && d.status !== 'reversed' ? note([`${plural(d.sums.sideMissing.lines, 'line')}, ${sum(d.sums.sideMissing.amount)}, ${d.sums.sideMissing.lines === 1 ? 'is' : 'are'} missing where payroll says ${d.sums.sideMissing.lines === 1 ? 'it comes' : 'they come'} from: the Navy has the line and IPPIS does not, or IPPIS has it and the Navy does not. Nothing is posted for ${d.sums.sideMissing.lines === 1 ? 'it' : 'them'}. `, see('side-missing')]) : null,
      d.sums.unknown.lines && d.status !== 'reversed' ? note([`${plural(d.sums.unknown.lines, 'line')}, ${sum(d.sums.unknown.amount)}, ${d.sums.unknown.lines === 1 ? 'has' : 'have'} a pay code nobody has matched. They are not posted. `, can(CODES) ? h('a', { href: '#payroll/codes', className: LINK, text: 'Pay Codes' }) : null]) : null,
      d.payrollNow.problem ? note(`The last comparison with payroll did not finish: ${d.payrollNow.problem}`, 'error') : null,
      d.reversalRefused ? note(`The reversal was refused by ${d.reversalRefused.by ? d.reversalRefused.by.name : 'someone'}: ${d.reversalRefused.reason}`, 'error') : null,
      d.status === 'reversed' ? note([`This month was reversed. Reason: ${d.reversal ? d.reversal.reason : ''} It can be taken in again from `, h('a', { href: `#payroll/months?month=${d.period}`, className: LINK, text: 'Payroll Months' }), '.'], 'info') : null,
    ].filter(Boolean);
  }

  /** What is said of one fund's contributions, whoever is collected from twice first. */
  function collection(c) {
    const posted = d.status === 'posted';
    const all = c.twice.members;
    return [
      all ? h('div', { dataset: { twice: String(all) } }, note([h('b', { text: `${c.fund}: ${c.twice.text} ` }), posted ? '' : 'It is not held out: payroll deducted it. ', seeTwice(c.fundId)], posted || c.twice.within === all ? 'warning' : 'error')) : null,
      ...c.notes.map((n) => note(`${c.fund}: ${n.text}`, 'info')),
      c.arrears ? note(`${c.fund}: ${sum(c.arrears.amount)} of arrears, ${plural(c.arrears.members, 'member')}. It is ${posted ? '' : 'to be '}posted with the rest and is not set against anybody’s amount.`, 'quiet') : null,
    ];
  }
  function seeTwice(id) { return h('button', { type: 'button', className: LINK, text: 'See Them', onClick: () => { fundId = id; tabs.setActive('twice'); tab = 'twice'; drawTab(); countAgainst(); below.scrollIntoView({ block: 'start' }); } }); }
  /** The same, for the dialog in which a person approves. */
  function toldTwice() { return d.collections.filter((c) => c.twice.members).map((c) => `${c.fund}: ${c.twice.text} `).join(''); }

  function toldOver() { return d.aboveOwed.map((f) => `${f.fund}: ${formatMoney(f.amount)} is above what is owed on loans. `).join(''); }
  function seeOver(f) {
    return openDialog({
      title: 'Above What Is Owed', size: 'lg',
      body: h('div', { className: 'space-y-3' }, [
        h('p', { className: 'text-sm', text: `${f.fund}. Payroll deducted more for loans than these members owe. What is above stays theirs, on their loan account, until it is taken up by another loan or paid back.` }),
        h('ul', { className: 'divide-y divide-border rounded-card border border-border/70' }, f.rows.map((r) => h('li', { className: 'flex items-center gap-3 px-3 py-2.5 phone:min-h-tap' }, [
          h('div', { className: 'min-w-0 flex-1' }, [h('p', { className: 'truncate text-sm font-semibold', text: r.name }), h('p', { className: 'text-xs text-muted-foreground', text: `${r.serviceNumber} · Deducted ${bare(r.amount)}, owes ${bare(r.owed)}` })]),
          h('p', { className: 'whitespace-nowrap text-sm font-semibold tabular-nums', text: sum(r.over) }),
        ]))),
        f.members > f.rows.length ? note(`${f.members - f.rows.length} more are not listed here.`, 'quiet') : null,
      ]),
    });
  }

  /** Opens Left Out on one reason. */
  function see(state) { return h('button', { type: 'button', className: LINK, text: 'See Them', onClick: () => { why = state; tabs.setActive('left-out'); tab = 'left-out'; drawTab(); below.scrollIntoView({ block: 'start' }); } }); }

  // ---- what may be done now ----

  function actions() {
    const list = [];
    const add = (options) => { const b = button(options); list.push(b); return b; };
    const red = '!text-destructive';
    if (d.can.discard && may('add')) add({ label: 'Discard', icon: 'trash-2', className: red, onClick: discard });
    if (d.can.match && may('add')) add({ label: 'Match Again', icon: 'refresh-cw', onClick: matchAgain });
    if (d.can.compare && may('add')) add({ label: 'Compare With Payroll', icon: 'list-checks', onClick: compare });
    if (d.can.reverse && may('edit') && d.payrollNow.state === 'same') add({ label: 'Reverse This Month', icon: 'rotate-ccw', onClick: askReversal });
    add({ label: 'Download Excel', icon: 'download', onClick: (e) => attempt(e.currentTarget, () => downloadFile(`${base}/summary/excel`, 'payroll-month.xlsx')) });
    add({ label: 'Print Summary', icon: 'printer', variant: 'blue', onClick: () => preview('summary', 'Payroll Posting Summary') });
    if (d.status === 'checking' && may('edit')) add({ label: 'Send for Approval', icon: 'check', variant: 'primary', disabled: !d.can.send, attrs: { title: d.can.send ? undefined : whyNot() }, onClick: send });
    if (d.can.decide) {
      if (may('approve') && !d.own) add({ label: 'Reject', icon: 'x', className: red, onClick: reject });
      if (may('approve')) add({ label: 'Approve and Post', icon: 'shield-check', variant: 'primary', disabled: d.own || d.payrollNow.state !== 'same' || !!d.problem, attrs: { title: d.own ? d.ownText : d.problem || undefined }, onClick: approve });
    }
    return list;
  }
  function whyNot() { return (d.payrollNow.state !== 'same' ? 'Payroll has changed this month since it was taken in.' : d.problem || ''); }
  function preview(what, title, query = '') { return openPdfPreview({ url: `${base}/${what}/print${query}`, title, filename: `NAVY-LEDGER_payroll-${what}_${d.old ? `${d.readFrom === 'ippis' ? 'ippis' : 'navy'}-` : ''}${d.classCode}_${d.period}.pdf` }); }

  /** One step on the server under a waiting dialog; whatever came of it, the page is loaded again. */
  async function step(path, body, { title, text, told, tone }) {
    const { done } = await whileWaiting({ title, text, work: () => api.post(`${base}${path}`, { version: d.version, ...body }) });
    if (done) toast(typeof told === 'function' ? told(done.data) : told, tone);
    if (!left) await load();
    return !!done;
  }
  async function discard() {
    if (!(await confirmDialog({ title: 'Discard Payroll Month', message: `Discard ${d.label}? Nothing was posted. It can be taken in again.`, confirmLabel: 'Discard', danger: true }))) return;
    const { done } = await whileWaiting({ title: 'Discarding', text: 'Removing what was read.', work: () => api.post(`${base}/discard`, { version: d.version }) });
    if (!done) { await load(); return; }
    toast(`${d.label} discarded.`);
    navigate(`payroll/months?month=${d.period}`);
  }
  function matchAgain() { return step('/match', {}, { title: 'Matching Again', text: 'Matching the lines to members and pay codes as they are now.', told: (r) => (r.changed ? `Matched again. ${plural(r.toPost, 'line')} can be posted; it was ${r.before}.` : 'Matched again. Nothing changed.'), tone: 'info' }); }
  async function compare() {
    const { done } = await whileWaiting({ title: 'Comparing With Payroll', text: 'Reading this month from payroll again and comparing it.', work: () => api.post(`${base}/compare`) });
    if (done) toast(...compared(done.data));
    if (!left) await load();
  }
  function send() { return step('/send', {}, { title: 'Sending', text: 'Sending the month for approval.', told: `${d.label} sent for approval.` }); }
  async function reject() {
    if (await askReason({ title: 'Reject Payroll Month', text: `${d.label} goes back to be checked, with your reason. Nothing is posted.`, label: 'Reject', work: (reason) => api.post(`${base}/reject`, { version: d.version, reason }) })) toast(`${d.label} rejected.`, 'info');
    await load();
  }
  function whatPosts() { return d.posting.map((p) => `${formatMoney(p.amount)} in ${p.fund}`).join(', '); }
  async function approve() {
    const reason = d.posting.length ? `${toldTwice()}${toldOver()}Approve ${d.label} and post ${whatPosts()}. A posted month cannot be edited.` : `Approve ${d.label}. It has nothing to post, so nothing is posted.`;
    if (!(await confirmIdentity({ reason, confirmLabel: 'Approve and Post' }))) return;
    await step('/approve', { opens: d.opens, twice: d.twice, over: d.over }, { title: 'Posting', text: 'Posting every fund of the month together. A large class takes up to a minute.', told: `${d.label} approved and posted.` });
  }

  // ---- lines matched after the month was posted ----

  function supplement() {
    const waiting = d.supplements.find((s) => s.status === 'waiting');
    const refused = !waiting && d.supplements.length && d.supplements[d.supplements.length - 1].status === 'rejected' ? d.supplements[d.supplements.length - 1] : null;
    if (d.status !== 'posted' || (!waiting && !d.sums.toPost.lines)) return null;
    const buttons = [];
    if (waiting && may('approve')) {
      if (!waiting.own) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: refuseIt }));
      buttons.push(button({ label: 'Approve Supplement', icon: 'shield-check', variant: 'primary', disabled: waiting.own, onClick: approveIt }));
    } else if (!waiting && may('edit')) buttons.push(button({ label: 'Send Supplement for Approval', icon: 'check', variant: 'primary', disabled: !d.can.sendSupplement, onClick: () => step('/supplement', {}, { title: 'Sending', text: 'Sending the supplement for approval.', told: 'Supplement sent for approval.' }) }));
    async function approveIt() {
      if (!(await confirmIdentity({ reason: `${toldTwice()}${toldOver()}Approve supplement ${waiting.number} of ${d.label} and post ${whatPosts()}.`, confirmLabel: 'Approve and Post' }))) return;
      await step('/supplement/approve', { opens: d.opens, twice: d.twice, over: d.over }, { title: 'Posting', text: 'Posting the supplement.', told: `Supplement ${waiting.number} approved and posted.` });
    }
    async function refuseIt() {
      if (await askReason({ title: 'Reject Supplement', text: 'The lines stay as they are and are not posted.', label: 'Reject', work: (reason) => api.post(`${base}/supplement/reject`, { version: d.version, reason }) })) toast('Supplement rejected.', 'info');
      await load();
    }
    return h('div', { className: 'mb-4', dataset: { supplement: waiting ? 'waiting' : 'open' } }, card({ title: waiting ? `Supplement ${waiting.number} Waiting for Approval` : 'Lines to Post Now', body: h('div', { className: 'space-y-3' }, [
      h('p', { className: 'text-sm', text: `${plural(d.sums.toPost.lines, 'line')} not posted with the month can be posted now: ${whatPosts()}. What was posted does not change.` }),
      waiting ? h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm' }, ['Sent by ', signed(waiting.sentBy, waiting.sentAt)]) : null,
      waiting && waiting.own ? note(d.addedText, 'person') : null,
      refused ? note(`Supplement ${refused.number} was rejected by ${refused.decidedBy ? refused.decidedBy.name : 'someone'}: ${refused.reason}`, 'error') : null,
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
    ]) }));
  }

  // ---- what payroll did since, and reversing the month ----

  function changed() {
    const { state, since, differences } = d.payrollNow;
    const asked = d.reversal && !d.reversal.approvedBy ? d.reversal : null;
    if (d.status === 'reversed' || (state === 'same' && !asked)) return null;
    const posted = d.status === 'posted';
    const stands = posted ? 'The books still show what was posted.' : 'Discard it and take it in again.';
    const adds = d.can.newLines && may('add');
    const buttons = [];
    if (asked && may('approve')) {
      if (!asked.own) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: refuseReversal }));
      buttons.push(button({ label: 'Approve Reversal', icon: 'shield-check', variant: 'primary', disabled: asked.own, onClick: approveReversal }));
    } else if (d.can.reverse && may('edit')) buttons.push(button({ label: 'Reverse This Month', icon: 'rotate-ccw', variant: d.can.newLines ? 'outline' : 'primary', onClick: askReversal }));
    if (adds) buttons.push(button({ label: 'Take In the New Lines', icon: 'download', variant: 'primary', onClick: takeNew }));
    const box = card({ title: state === 'changed' ? 'Changed by Payroll' : state === 'withdrawn' ? 'Withdrawn by Payroll' : 'Reversal', body: h('div', { className: 'space-y-3' }, [
      state === 'changed' ? note(`Payroll changed this month after it was taken in; found on ${stamp(since)}. ${stands}`, 'error') : null,
      state === 'withdrawn' ? note(`Payroll withdrew this month; found on ${stamp(since)}. ${stands}`, 'error') : null,
      state === 'changed' && differences.ours ? differencesList() : null,
      state === 'changed' && differences.others ? h('p', { className: 'text-xs text-muted-foreground', text: `${plural(differences.others, 'more line')} changed that the books do not need: in pay codes that are not for the ledger, held out because the code comes from elsewhere, or moved with a person to another class.` }) : null,
      asked ? (asked.own ? ownNote('this reversal') : note(`${asked.by ? asked.by.name : 'Someone'} asked for this month to be reversed. Reason: ${asked.reason}`)) : null,
      posted && !asked ? h('p', { className: 'text-sm', text: d.can.newLines ? 'Nothing that was posted has changed: payroll only has more. Take the new lines in, and they are posted as a supplement once a second person approves.'
        : 'A month is put right by reversing it whole, every fund of it, into the open month. It can then be taken in again as payroll has it.' }) : null,
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
    ]) });
    return h('div', { className: 'mb-4', dataset: { changed: state } }, box);
  }

  async function takeNew() {
    if (!(await confirmDialog({ title: 'Take In the New Lines', message: `Read ${d.label} from payroll again and add what is new? What was posted does not change. Nothing more is posted until it is sent and approved.`, confirmLabel: 'Take In', icon: 'download' }))) return;
    await step('/new-lines', {}, { title: 'Taking In', text: 'Reading this month from payroll again and matching the lines that are new. A large class takes up to a minute.', told: (r) => `New lines taken in. ${plural(r.toPost, 'line')} can be posted.` });
  }

  function differencesList() {
    const at = (amount, from) => (amount === null ? '-' : d.old ? bare(amount) : `${bare(amount)} ${from}`);
    const was = (r) => at(r.was, r.wasFrom);
    const now = (r) => at(r.now, r.nowFrom);
    return h('div', { dataset: { differences: '' } }, listView({
      columns: [{ key: 'number', label: 'Service Number', render: (r) => mono(r.number) }, { key: 'name', label: 'Name', render: (r) => r.name || 'N/A' }, { key: 'code', label: 'Pay Code', render: (r) => mono(r.code) }, num('was', 'Taken In (₦)', was), num('now', 'Now in Payroll (₦)', now)],
      load: ({ page }) => api.get(`${base}/differences?page=${page}`),
      card: { title: (r) => r.name || r.number, subtitle: (r) => `${r.number} · ${r.code}`, body: (r) => `Taken in ${was(r)}, now ${now(r)}` },
    }).el);
  }
  async function askReversal() {
    const done = await askReason({ title: 'Reverse This Month', label: 'Send Reversal for Approval', text: `Every document ${d.label} posted (${d.postings.filter((p) => !p.reversal).map((p) => p.number).join(', ') || 'none'}) is reversed into the open month once a second person approves. The month can then be taken in again.`, work: (reason) => api.post(`${base}/reversal`, { version: d.version, reason }) });
    if (done) toast('Reversal sent for approval. Nothing has changed yet.');
    await load();
  }
  async function approveReversal() {
    if (!(await confirmIdentity({ reason: `Reverse ${d.label}, every fund of it: ${sum(d.sums.posted.amount)}. This cannot be undone.`, confirmLabel: 'Approve Reversal' }))) return;
    await step('/reversal/approve', {}, { title: 'Reversing', text: 'Reversing every fund of the month together.', told: `${d.label} reversed.` });
  }
  async function refuseReversal() {
    if (await askReason({ title: 'Reject Reversal', text: 'The month stays posted as it is.', label: 'Reject', work: (reason) => api.post(`${base}/reversal/reject`, { version: d.version, reason }) })) toast('Reversal rejected.', 'info');
    await load();
  }

  // ---- IPPIS: the total on its own schedule ----

  function outside() {
    if (!d.outside) return null;
    const { total, gap } = d.outside;
    const none = gap === null;
    const agrees = !none && !/[1-9]/.test(gap);
    const figure = (label, text) => h('div', { className: 'min-w-0' }, [h('div', { className: 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground', text: label }), h('div', { className: 'break-words text-xl font-bold tabular-nums', text })]);
    return h('div', { className: 'mb-4', dataset: { ippisTotal: '' } }, card({
      title: 'IPPIS Total', actions: d.can.outside && may('add') ? button({ label: none ? 'Enter Total' : 'Change', icon: 'pencil', variant: 'ghost', onClick: enterTotal }) : null,
      body: h('div', { className: 'space-y-3' }, [
        h('div', { className: 'grid grid-cols-3 gap-4 phone:grid-cols-1' }, [figure('On the IPPIS Schedule', none ? 'Not entered' : sum(total)), figure('Total of the IPPIS Lines', sum(d.tables.ippis.total)), figure('Gap', none ? '-' : sum(positive(gap)))]),
        none ? note('The total may be left out, but people an IPPIS import skipped show only against the schedule.', 'info') : agrees ? note('The total on the schedule agrees with the IPPIS lines.', 'success')
          : note(`The schedule is ${sum(positive(gap))} ${gap.startsWith('-') ? 'less' : 'more'} than the IPPIS lines. Find out why before approving.`, 'error'),
      ]),
    }));
  }
  function enterTotal() {
    const input = textInput({ name: 'total', value: d.outside.total || '', inputmode: 'decimal', maxlength: 22, autocomplete: 'off' });
    const form = h('form', { className: 'space-y-3', novalidate: true }, field({ label: 'Total on the IPPIS Schedule (₦)', control: input, hint: `${d.label}. Leave it empty when there is none.` }));
    const dlg = openDialog({ title: 'IPPIS Total', size: 'sm', body: form, initialFocus: input });
    const go = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: save });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    async function save() {
      clearFieldErrors(form);
      const { error } = await attempt(go, () => api.post(`${base}/outside`, { version: d.version, total: input.value.replace(/,/g, '').trim() }));
      if (error && error.fields) { setFieldErrors(form, error.fields); return; }
      dlg.close();
      if (!error) toast(input.value.trim() ? 'IPPIS total saved.' : 'IPPIS total left out.');
      await load();
    }
  }

  // ---- the lists ----

  function drawTab() {
    const draws = { codes: byCode, totals: byCode, posting };
    below.replaceChildren(h('div', { dataset: { list: tab } }, (draws[tab] || (AGAINST[tab] || TWICE[tab] ? against : lines))()));
  }
  function lead(text) { return h('p', { className: 'mb-3 text-sm text-muted-foreground', text }); }
  function paper(what, title, query = () => '') { return [
    button({ label: 'Print', icon: 'printer', onClick: () => preview(what, title, query()) }),
    button({ label: 'Excel', icon: 'download', onClick: (e) => attempt(e.currentTarget, () => downloadFile(`${base}/${what}/excel${query()}`, `payroll-${what}.xlsx`)) }),
  ]; }

  function lines() {
    const kind = tab;
    const filters = kind === 'matched' && d.funds.length > 1 ? [{ name: 'fund', label: 'Fund', options: d.funds.map((f) => ({ value: String(f.id), label: f.name })), placeholder: 'All Funds' }]
      : kind === 'left-out' ? [{ name: 'state', label: 'Why', options: WHY.map(([value, label]) => ({ value, label })), placeholder: 'Every Reason', width: 'w-60', value: why }] : [];
    if (!d.old) filters.push(FROM);
    why = '';
    const tb = toolbar({ search: { placeholder: 'Search number, name or code', name: 'q' }, filters, noun: ['line', 'lines'], onChange: () => lv.reload({ resetPage: true }), actions: kind === 'unmatched' ? paper('unmatched', 'Lines Not Matched') : [] });
    const last = { matched: { key: 'fund', label: 'Goes To', render: (l) => [l.fund, l.posted || d.status !== 'posted' ? null : h('span', { className: 'ml-2' }, pill('Not Posted Yet', 'warning'))] }, unmatched: { key: 'state', label: '', render: () => pill('No Member', 'error') }, 'left-out': { key: 'why', label: 'Why', render: (l) => pill(SHORT_WHY[l.state] || l.why, NOTHING_MISSING.includes(l.state) ? 'neutral' : 'warning') } }[kind];
    const lv = listView({
      columns: [
        { key: 'number', label: 'Service Number', render: (l) => [mono(l.number), l.former ? h('span', { className: 'ml-2' }, pill('Former Number', 'info')) : null] }, { key: 'name', label: kind === 'unmatched' ? 'Name in Payroll' : 'Name', render: (l) => h('span', { className: 'block max-w-[16rem] truncate', text: l.name || 'N/A' }) },
        { key: 'code', label: 'Pay Code', render: (l) => [mono(l.code), ` ${l.description || ''}`] }, ...(d.old ? [] : [{ key: 'from', label: 'From', render: (l) => l.fromLabel }]), num('amount', 'Amount (₦)', (l) => bare(l.amount)), last,
      ],
      load: ({ page }) => api.get(`${base}/lines?${encode({ list: kind, ...tb.values(), page })}`),
      onPick: openLine,
      card: { title: (l) => l.name || l.number, subtitle: (l) => `${l.number} · ${l.code} ${l.description || ''} · ${d.old ? '' : `${l.fromLabel} · `}${bare(l.amount)}`, aside: (l) => (l.former ? pill('Former Number', 'info') : kind === 'left-out' ? pill(SHORT_WHY[l.state], NOTHING_MISSING.includes(l.state) ? 'neutral' : 'warning') : null) },
      empty: { matched: { icon: 'list', title: 'No Matched Lines', text: 'No line belongs to a member and to a pay code of a fund.' }, unmatched: { icon: 'circle-check', title: 'Every Line Is Matched', text: 'Every service number is a member’s.' }, 'left-out': { icon: 'list', title: 'Nothing Left Out', text: 'No line is held out.' } }[kind],
      onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    return [lead({ matched: 'Lines that belong to a member and to a pay code of a fund.', unmatched: 'Lines whose service number is no member’s. They are not posted. When the member is known to the ledger, match again.', 'left-out': 'Lines that are not posted, each with why.' }[kind]), tb.el, lv.el];
  }

  function openLine(l) {
    const dlg = openDialog({ title: 'Payroll Line', body: h('div', { className: 'space-y-4' }, [
      facts([
        ['Service Number in Payroll', l.number], ['Name', l.name], ['Pay Code', [l.code, l.description].filter(Boolean).join(' ')], ['Amount', sum(l.amount)], ...(d.old ? [] : [['From', l.fromLabel]]),
        ['Personnel', l.memberId ? (can('members.register') ? h('a', { href: `#members/${l.memberId}`, className: 'font-medium text-secondary hover:underline', text: `${l.serviceNumber} · ${l.name}` }) : `${l.serviceNumber} · ${l.name}`) : ''],
        ['Goes To', l.fund ? `${l.fund}, ${GOES[l.goesTo].toLowerCase()}` : l.goesTo ? GOES[l.goesTo] : ''], ['Posted', l.posted ? 'Yes' : 'No'],
      ]),
      l.former ? note(`Payroll used a former number. It matched ${l.serviceNumber}.`, 'success') : null,
      l.why ? note(l.repeats ? `${l.why}: it is under ${l.repeats.number}${l.repeats.sameMonth ? '' : ` in ${l.repeats.className}`} already.` : `${l.why}.`) : null,
    ]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
  }

  /** The funds of the month, for what is worked out one fund at a time. */
  function fundPicker(onChange) { return (d.funds.length > 1 ? filterRow([{ name: 'fund', label: 'Fund', options: d.funds.map((f) => ({ value: String(f.id), label: f.name })), value: String(fundId), className: `w-72 ${NO_CLEAR}` }], (_n, v) => { fundId = Number.parseInt(v, 10); onChange(); }) : null); }

  function against() {
    const [text, by, none] = AGAINST[tab] || [TWICE[tab][0], '', TWICE[tab][1]];
    const c = d.collections.find((x) => x.fundId === fundId);
    const year = c && c.how === 'year' ? c.year : null;
    const state = tab === 'others' ? which || 'counted' : tab;
    if (!fundId) return h('div', { className: CARD }, emptyState({ icon: 'circle-check', title: 'Nothing to Compare', text: 'No line of this month is a contribution of any fund.' }));
    const said = h('div');
    const tb = toolbar({ search: { placeholder: 'Search name or number', name: 'q' }, noun: ['member', 'members'], onChange: () => lv.reload({ resetPage: true }), actions: paper('discrepancies', 'Discrepancy Report', () => `?${encode({ fund: fundId })}`) });
    // a year's money is set against the amount, and what came in this month stands beside it
    const money = (v) => (v === null || v === undefined ? '-' : bare(v));
    const came = year ? [num('came', `Came in ${d.month.split(' ')[0]} (₦)`, (r) => money(r.came)), num('received', `In ${year} (₦)`, (r) => money(r.received))] : [num('received', 'Received (₦)', (r) => bare(r.received || '0.00'))];
    const columns = TWICE[tab] ? [...came, ...(tab === 'others' ? [num('arrears', 'Arrears (₦)', (r) => (r.arrears === '0.00' ? '-' : money(r.arrears)))] : []), { key: 'note', label: 'What Is Known', render: (r) => h('span', { className: 'whitespace-normal', text: r.note }) }]
      : [num('expected', 'Expected (₦)', (r) => bare(r.expected)), ...came, num('difference', by, (r) => bare(positive(r.difference)))];
    const lv = listView({
      rowKey: (r) => r.memberId,
      columns: [{ key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Name', render: (r) => h('span', { className: 'block max-w-[16rem] truncate', text: r.name }) }, { key: 'rankCode', label: 'Rank' }, ...columns],
      load: ({ page }) => api.get(`${base}/against?${encode({ fund: fundId, state, q: tb.values().q, page })}`),
      onPick: can('members.register') ? (r) => navigate(`members/${r.memberId}`, { tab: 'contributions', fundId }) : null,
      card: { title: (r) => r.name, subtitle: (r) => `${r.serviceNumber} · ${r.expected === null ? '' : `expected ${bare(r.expected)}, `}${year ? `${bare(r.came)} in ${d.month}, ${bare(r.received || '0.00')} in ${year}` : `received ${bare(r.received || '0.00')}`}`, body: TWICE[tab] ? (r) => r.note : null, aside: (r) => (by ? h('span', { className: 'whitespace-nowrap text-sm font-semibold tabular-nums', text: bare(positive(r.difference)) }) : null) },
      empty: { icon: 'circle-check', title: none, text: TWICE[tab] ? 'Nobody of this class.' : year && !c.collects ? `${d.month} is not the month this class was collected in, so nobody is due in it.` : 'Everyone in this class agrees with what is due.' },
      onLoaded: ({ meta }) => {
        tb.setCount(meta.total);
        said.replaceChildren(...[meta.hasAmounts === false ? note(`No amounts are in force for ${d.month}, so nothing is expected. They are entered on Pay Per-Rank.`) : null, meta.waits ? note('IPPIS lines are still to come for this class, so nobody is counted as short or missing yet.', 'info') : null].filter(Boolean).map((n) => h('div', { className: 'mb-3' }, n)));
      },
    });
    return [lead(`${text} What was taken is what posts.`), fundPicker(() => { drawTab(); countAgainst(); }), tab === 'others' ? filterRow([{ name: 'which', label: 'Show', options: OTHERS.map(([value, label]) => ({ value, label })), value: state, className: `w-72 ${NO_CLEAR}` }], (_n, v) => { which = v; drawTab(); }) : null, said, tb.el, lv.el];
  }

  /** The counts on the tabs are of the fund chosen; the tile adds up every fund. */
  async function countAgainst() {
    const seen = d;
    let all;
    try { all = await Promise.all(d.funds.map((f) => api.get(`${base}/against?${encode({ fund: f.id, state: 'short' })}`))); } catch (_) { all = null; }
    if (left || seen !== d) return;
    const total = { short: 0, over: 0, missing: 0 };
    (all || []).forEach((r) => Object.keys(total).forEach((k) => { total[k] += r.meta.counts[k]; if (r.meta.fundId === fundId) tabs.setCount(k, r.meta.counts[k]); }));
    const own = (all || []).find((r) => r.meta.fundId === fundId);
    if (yearly && own) { const n = (k) => own.meta.counts[k] || 0; tabs.setCount('twice', n('twice')); tabs.setCount('others', n('counted') + n('alone') + n('arrears')); }
    off.setValue(all ? String(total.short + total.over + total.missing) : '-');
    off.lastElementChild.textContent = all ? `${total.short} short, ${total.over} over, ${total.missing} missing` : 'Could not be worked out';
  }

  function byCode() {
    const unknown = tab === 'codes';
    const box = h('div', {}, lead('Loading'));
    api.get(`${base}/codes${unknown ? '?unmatched=1' : ''}`).then(({ data }) => {
      if (left || !box.isConnected) return;
      const held = (c) => c.goesTo && c.fund && !c.counts;
      const goes = (c) => (held(c) ? `Held out. This code comes from ${c.byIppis ? 'IPPIS' : 'the Navy'}` : c.goesTo ? (c.fund ? `${c.fund}, ${GOES[c.goesTo].toLowerCase()}` : GOES[c.goesTo]) : 'Not Matched');
      box.replaceChildren(lead(unknown ? 'Pay codes met in this month that nobody has matched. Their lines are not posted. Match them on Pay Codes, then match again.' : 'What the lines of each pay code come to.'), ...(unknown && data.length && can(CODES) ? [h('div', { className: 'mb-3' }, button({ label: 'Pay Codes', icon: 'list', href: '#payroll/codes' }))] : []), data.length || !unknown ? lineTable({
        columns: [{ label: 'Pay Code', render: (c) => mono(c.code) }, { label: 'Description in Payroll', render: (c) => c.description || 'N/A' }, ...(d.old ? [] : [{ label: 'From', render: (c) => c.fromLabel }]), { label: 'Goes To', render: (c) => (c.goesTo ? goes(c) : h('span', { className: 'font-semibold text-error', text: 'Not Matched' })) }, { label: 'Lines', num: true, render: (c) => String(c.lines) }, { label: 'Amount (₦)', num: true, render: (c) => bare(c.amount) }],
        rows: data, phone: (c) => ({ title: `${c.code} ${c.description || ''}`, subtitle: d.old ? goes(c) : `${c.fromLabel} · ${goes(c)}`, amounts: [['Lines', String(c.lines)], ['Amount', bare(c.amount)]] }),
        foot: unknown ? null : ['Total', '', ...(d.old ? [] : ['']), '', String(d.lines), bare(d.total)],
      }) : h('div', { className: CARD }, emptyState({ icon: 'circle-check', title: 'Every Code Is Matched', text: 'Every pay code of this month is matched.' })));
    }, (err) => { if (!left) box.replaceChildren(note(err.message || 'Could not load the codes.', 'error')); });
    return box;
  }

  // ---- what is posted ----

  function posting() {
    const done = d.postings.map((p) => postingCard(p, true));
    const next = d.posting.map((p) => postingCard(p, false));
    if (!done.length && !next.length) return h('div', { className: CARD }, emptyState({ icon: 'file-text', title: d.status === 'posted' ? 'Nothing Was Posted' : 'Nothing to Post', text: d.status === 'posted' ? 'The month was approved with nothing to post.' : 'No line is matched to a member and a fund yet.' }));
    return [lead(next.length && !done.length ? 'What approving will post: one balanced document for each fund, all of them or none.' : 'What was posted: one document for each fund.'), ...done, ...next];
  }
  function postingCard(p, posted) {
    const inView = getFund() && getFund().id === p.fundId;
    const of = posted ? `posting=${p.id}` : `fund=${p.fundId}`;
    const open = (id) => openDocument(id, { onChange: load });
    const actions = !posted ? pill('Not Posted Yet', 'neutral') : inView ? button({ label: 'Open', icon: 'eye', variant: 'ghost', onClick: () => open(p.documentId) }) : h('span', { className: 'text-xs text-muted-foreground', text: `Choose ${p.fund} at the top to open it` });
    const reversed = p.reversal ? note(['Reversed by ', inView ? h('button', { type: 'button', className: LINK, text: p.reversal.number, onClick: () => open(p.reversal.id) }) : p.reversal.number, '. Both stay in the books.'], 'info') : null;
    return h('div', { className: 'mb-4', dataset: { posting: p.fundId, posted: posted ? '1' : '0' } }, card({
      title: `${p.fund}${posted ? `, ${p.number}` : ''}${p.supplement ? `, supplement ${p.supplement}` : ''}`, actions,
      body: h('div', { className: 'space-y-3' }, [
        reversed,
        p.problem ? note(p.problem, 'error') : null,
        facts([...(posted ? [['Document No', p.number], ['Document Date', formatDisplayDate(p.date)]] : []), ['Posted In', posted ? p.month : p.openLabel], ['Narration', p.narration], ['Debit', p.into ? `${formatMoney(p.amount)} to ${p.into.code}, ${p.into.name}` : formatMoney(p.amount)], ['Credit', `${formatMoney(p.amount)} to ${plural(p.members, 'member')}`], ...(d.old ? [] : [['From the Navy', formatMoney(p.navy)], ['From IPPIS', formatMoney(p.ippis)]])]),
        listView({
          rowKey: (r) => `${r.memberId}-${r.kind}`,
          columns: [{ key: 'serviceNumber', label: 'Service Number', render: (r) => mono(r.serviceNumber) }, { key: 'name', label: 'Name' }, { key: 'kind', label: 'What', render: (r) => GOES[r.kind] }, num('amount', 'Credit (₦)', (r) => bare(r.amount))],
          load: ({ page }) => api.get(`${base}/credits?${of}&page=${page}`),
          card: { title: (r) => r.name, subtitle: (r) => `${r.serviceNumber} · ${GOES[r.kind]}`, aside: (r) => h('span', { className: cx('whitespace-nowrap text-sm font-semibold tabular-nums'), text: bare(r.amount) }) },
        }).el,
      ]),
    }));
  }
}
