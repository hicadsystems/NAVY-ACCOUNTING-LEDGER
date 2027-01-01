/*
 * School Administration, Initiate Term and New Session Processing: the next term is prepared as a preview of what will move,
 * checked, sent, and started once when a second person approves it. Money held of a student pays the new charge, and that is
 * shown too. The last one can be reversed while nothing was done in it.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { cx, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { toast } from '../ui/toast.js';
import { encode, lineTable, note, plural } from './accounts-common.js';
import { date, grid, read, readDate, select, send } from './school-common.js';
import { BASE, documentsOf, naira, paperNotes, paperPill, reverseButton, some, waitingCard } from './school-money.js';

const SCREEN = 'school.terms';
const URL_ = `${BASE}/terms`;

const checkLine = (c) => h('div', { className: 'flex items-start gap-3 border-t border-border py-2.5 first:border-t-0' }, [
  h('span', { className: cx('flex h-7 w-7 flex-none items-center justify-center rounded-full', c.ok ? 'bg-success-soft text-success' : 'bg-error-soft text-error') }, icon(c.ok ? 'check' : 'x')),
  h('span', { className: 'min-w-0 flex-1 text-sm' }, [h('b', { className: 'block font-semibold', text: c.title }), h('span', { className: 'block text-muted-foreground', text: c.detail }), c.ok ? null : h('a', { href: `#school/${c.at[0]}?tab=${c.at[1]}`, className: 'font-medium text-secondary hover:underline', text: `Open ${c.at[2]}` })]),
]);
/** What the move does: the classes of a new session, and the charge by school. */
const moves = (p, session) => [
  session ? card({ title: 'Classes That Move', padded: false, body: lineTable({
    columns: [{ label: 'From', render: (r) => r.from }, { label: 'To', render: (r) => r.to }, { label: 'Students', num: true, render: (r) => String(r.students) }], rows: p.classes, none: 'No student to move.', phone: (r) => ({ title: r.from, amounts: [['To', r.to], ['Students', String(r.students)]] }),
  }) }) : null,
  p.problem ? note(p.problem, 'error') : card({ title: 'New Charges', padded: false, body: lineTable({
    columns: [{ label: 'School', className: 'break-words', render: (r) => r.name }, { label: 'Students', num: true, render: (r) => String(r.students) }, { label: 'Each (₦)', num: true, render: (r) => naira(r.each) }, { label: 'Charge (₦)', num: true, render: (r) => naira(r.total) }, { label: 'From Money Held (₦)', num: true, render: (r) => some(r.fromHeld) }, { label: 'To Pay (₦)', num: true, render: (r) => naira(r.toPay) }],
    rows: p.schools, none: 'No active student to charge.', foot: ['Total', String(p.charged), '', naira(p.total), some(p.held.total), naira(p.toPay)], phone: (r) => ({ title: r.name, amounts: [['Students', String(r.students)], ['Each', naira(r.each)], ['Charge', naira(r.total)], ['From Money Held', some(r.fromHeld)], ['To Pay', naira(r.toPay)]] }),
  }) }),
];
const what = (p, session) => `${plural(p.charged, 'student')} will be charged ${formatMoney(p.total)}${session ? `, ${plural(p.moved, 'student')} move up a class and ${plural(p.graduated, 'student leaves', 'students leave')} as Graduated` : ''}.${p.held.students ? ` Money held pays ${formatMoney(p.held.total)} of it, for ${plural(p.held.students, 'student')}.` : ''}`;

/** Draws one of the two tabs into `box`: `tab` 'term' or 'session'. `options` are the school's lists. */
export async function drawTerms(box, act, again, { tab, options }) {
  const t = (await api.get(URL_)).data;
  const session = tab === 'session';
  const here = t.waiting ? (t.waiting.kind === 'session') === session : t.next ? (t.next.kind === 'session') === session : !session;
  const top = h('div', { className: 'space-y-4' });
  box.replaceChildren(h('div', { className: 'space-y-4', dataset: { terms: t.now ? t.now.label : 'none' } }, [
    h('p', { className: 'text-sm text-muted-foreground' }, ['Now: ', h('b', { className: 'text-foreground', text: t.now ? `${t.now.label}, from ${formatDisplayDate(t.now.starts)}` : 'no term yet' })]), top, history(), t.now && t.can.blocked && t.can.add ? note(`${t.now.label} cannot be reversed now. ${t.can.blocked}`, 'quiet') : null,
  ]));
  act(t.can.reverse && here ? reverseButton({ ...last(), can: { reverse: true } }, { what: t.now.label, url: `${URL_}/${t.now.id}`, onDone: again, text: 'Its charges no longer count, the money held that paid them is held again, the classes are put back and the term before is the present one again.' }) : null);
  if (t.waiting && here) waiting();
  else if (last() && last().reversalWaits && here) undoing();
  else if (t.waiting) top.replaceChildren(note(`${t.waiting.label} waits for approval, under ${t.waiting.job}.`, 'quiet'));
  else if (session && !here) await lookOnly();
  else if (!session && t.next && !here) top.replaceChildren(note(`${t.now.label} is the last term of its session: the next move is a new session, under New Session Processing.`, 'info'));
  else prepare();

  function last() { return t.now ? t.history.find((x) => x.id === t.now.id) : null; }

  function history() {
    const by = (x) => (x.enteredBy ? `${x.enteredBy.name}${x.decidedBy ? `, approved by ${x.decidedBy.name}` : ''}` : 'Before the program');
    return card({ title: 'Terms', padded: false, body: lineTable({
      columns: [{ label: 'Term', render: (x) => h('span', { className: 'font-medium', text: x.label }) }, { label: 'Starts', render: (x) => formatDisplayDate(x.starts) }, { label: 'Students Charged', num: true, render: (x) => String(x.charged) }, { label: 'Charge (₦)', num: true, render: (x) => naira(x.total) }, { label: 'From Money Held (₦)', num: true, render: (x) => some(x.held.total) }, { label: 'Document', render: (x) => documentsOf(x, again) || 'N/A' }, { label: 'Started By', className: 'break-words', render: by }, { label: 'Status', render: (x) => paperPill(x) }],
      rows: t.history, none: 'Enter the first term to begin.', phone: (x) => ({ title: x.label, subtitle: h('span', { className: 'flex flex-wrap items-center gap-2' }, [`Starts ${formatDisplayDate(x.starts)}`, paperPill(x)]), amounts: [['Students Charged', String(x.charged)], ['Charge', naira(x.total)], ['From Money Held', some(x.held.total)]] }),
    }) });
  }
  function waiting() {
    const w = t.waiting;
    const extra = h('div', { className: 'space-y-4' }, [h('p', { className: 'text-sm font-medium', text: `${w.label} starts on ${formatDisplayDate(w.starts)}. ${what(w, session)}` }), h('div', {}, w.checks.map(checkLine)), ...moves(w, session)]);
    top.replaceChildren(waitingCard({ ...w, posting: w.lines }, { screen: SCREEN, url: `${URL_}/${w.id}`, title: `${w.job}, ${w.label}`, label: 'Approve and Start', extra, onDone: again, post: `Start ${w.label}: ${what(w, session)} It cannot be started twice.`, reject: 'Nothing moves. It can be prepared again.' }));
  }
  function undoing() {
    const x = last();
    top.replaceChildren(waitingCard({ ...x, seen: t.open, month: t.openMonth }, { screen: SCREEN, url: `${URL_}/${x.id}`, title: x.label, onDone: again, undo: `Reverse ${x.label}. Its charges no longer count${x.held.students ? `, ${formatMoney(x.held.total)} that paid them is money held again` : ''}${x.kind === 'session' ? ', each class is put back' : ''} and the term before is the present one again.` }));
  }
  /** Before the last term of a session: what a new session would move, to look at only. */
  async function lookOnly() {
    if (!t.now) { top.replaceChildren(note('There is no term yet. The first is started under Initiate Term.')); return; }
    const p = (await api.get(`${URL_}/preview?look=1`)).data;
    top.replaceChildren(note('This is only a look: a new session is started after the Third Term.', 'info'), ...moves(p, true).filter(Boolean));
  }

  /** The form and its preview: the first term is chosen, and any other follows the present one. */
  function prepare() {
    const first = !t.now;
    const name = first ? 'the first term' : t.next.label;
    if (!can(SCREEN, 'add')) { top.replaceChildren(...notes(), note(`${first ? 'No term is started yet.' : `Next: ${name}.`} Whoever may start a term prepares it here.`, 'quiet')); return; }
    const shown = h('div', { className: 'space-y-4' });
    let seen = '';
    const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      grid(...(first ? [select('School Session *', 'session', options.sessions, options.session), select('Term *', 'term', options.terms, '')] : []), date(`${first ? 'It' : t.next.label} Starts On *`, 'starts', '')),
      h('div', { className: 'flex flex-wrap justify-end gap-2' }),
    ]);
    const look = button({ label: session ? 'New Session Processing' : 'Initiate Term', icon: 'refresh-cw', onClick: preview });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', disabled: true, onClick: run });
    form.lastChild.append(look, go);
    form.addEventListener('submit', (e) => { e.preventDefault(); preview(); });
    form.addEventListener('input', () => { if (seen && key() !== seen) { go.disabled = true; shown.replaceChildren(); seen = ''; } });
    const values = () => ({ starts: readDate(form, 'starts'), ...(first ? { session: read(form, 'session'), term: read(form, 'term') } : {}) });
    const key = () => JSON.stringify(values());
    top.replaceChildren(...notes(), card({ title: first ? 'Start the First Term' : `Prepare ${name}`, body: h('div', { className: 'space-y-3' }, [h('p', { className: 'text-sm', text: 'What will move is shown first. Nothing moves until a second person approves it.' }), form]) }), shown);
    async function preview() {
      const p = await send(form, look, () => api.get(`${URL_}/preview?${encode(values())}`));
      if (!p) return;
      seen = key();
      const stops = !!p.dateProblem || !!p.problem || p.checks.some((c) => !c.ok);
      go.disabled = stops;
      shown.replaceChildren(...[
        p.dateProblem ? note(p.dateProblem, 'error') : null, p.notPosted ? note(p.notPosted) : null, h('p', { className: 'text-sm font-medium', text: `${p.label}: ${what(p, session)}` }), card({ title: `Checks Before ${p.label}`, body: p.checks.map(checkLine) }), ...moves(p, session),
      ].filter(Boolean));
    }
    async function run() {
      if (!(await send(form, go, () => api.post(URL_, values())))) return;
      toast('Sent for approval. Nothing moves until it is approved.');
      await again();
    }
  }
  function notes() {
    return [
      t.rejected ? note(`${t.rejected.label} was rejected by ${t.rejected.decidedBy ? t.rejected.decidedBy.name : 'someone'}: ${t.rejected.rejectReason}`, 'error') : null,
      ...(last() ? paperNotes({ ...last(), can: { blocked: null } }, SCREEN) : []),
    ].filter(Boolean);
  }
}
