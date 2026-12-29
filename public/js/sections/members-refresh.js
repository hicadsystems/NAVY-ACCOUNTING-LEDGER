/*
 * Refresh From Payroll (#members/refresh): how the last reading of payroll went and what it changed, the numbers to
 * settle, what payroll does not send, and reading it now. A reading that would mark too many people as gone changes
 * nothing and asks here first.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD, LABEL } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { confirmDialog } from '../ui/confirm.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { field, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { pageHeader } from '../ui/page-header.js';
import { pager } from '../ui/pager.js';
import { pill } from '../ui/pill.js';
import { statTile } from '../ui/stat-tile.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { askReason, attempt, confirmAnd, mono, note, plural, signed } from './accounts-common.js';
import { stamp } from './admin-common.js';
import { memberLink, memberSelect } from './members-common.js';

const SCREEN = 'members.refresh';
const LOOK_AGAIN_MS = 1500; // while one is running
const KINDS = [['changed', 'Changed'], ['added', 'Added'], ['left', 'Left'], ['returned', 'Returned'], ['renumbered', 'Renumbered'], ['gone', 'Not Found']];
const RUN = { running: ['Reading', 'info'], done: ['Done', 'success'], failed: ['Failed', 'error'], stopped: ['Stopped to Ask', 'warning'] };
// how a reading ended, as it is told
const ENDED = { done: ['Members refreshed.', 'success'], stopped: ['The reading stopped to ask.', 'error'], failed: ['Payroll could not be read.', 'error'] };
const RADIO = 'flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle';

export async function mountRefresh(outlet, { info }) {
  let left = false; // the person went to another page: stop looking
  let timer = null;
  let tab = 'settle';
  let told = true; // whether the person has been told how the reading they see, or asked for, ended
  let state = (await api.get('/api/members/refresh')).data;
  const count = (n) => String(n);

  const top = h('div');
  const below = h('div');
  const start = button({ label: 'Refresh Now', icon: 'refresh-cw', variant: 'primary', onClick: refreshNow });
  const tabs = inPageTabs({ tabs: [{ key: 'settle', label: 'To Settle' }, ...KINDS.map(([key, label]) => ({ key, label })), { key: 'runs', label: 'Earlier Runs' }], active: tab, onChange: (key) => { tab = key; drawTab(); } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Members are copied from payroll every day, and whenever asked', actions: can(SCREEN, 'add') ? [start] : null }), top, tabs.el, below);
  draw();
  watch();
  return () => { left = true; clearTimeout(timer); };

  // ---- how it went ----

  function draw() {
    const { last, good } = state;
    const running = !!last && last.status === 'running';
    start.disabled = running || !state.setUp;
    const by = (r) => (r.daily ? 'the daily job' : r.startedBy ? r.startedBy.name : 'someone');
    const missing = state.missing.map((t) => (t.keys.length ? `${t.table}: ${t.columns.join(', ')}` : `${t.table}: nothing at all`));
    const tile = (label, n, icon, tone) => statTile({ label, value: count(n), icon, tone });
    top.replaceChildren(h('div', { className: 'mb-4 space-y-3', dataset: { refresh: last ? last.status : 'none' } }, [
      !state.setUp ? note('The payroll connection is not set up on this server, so members cannot be read.', 'error') : null,
      running ? note(`Payroll is being read now, started by ${by(last)}. This page follows it.`, 'info') : null,
      state.asks ? asking() : null,
      last && last.status === 'failed' ? note(`The last reading, ${stamp(last.startedAt)}, did not finish. ${last.problem}`, 'error') : null,
      good ? h('p', { className: 'text-sm', text: `Last run ${stamp(good.finishedAt)}, started by ${by(good)}. ${plural(good.people, 'person', 'people')} in payroll.` }) : null,
      good ? h('div', { className: 'grid grid-cols-6 gap-3 phone:grid-cols-2' }, [
        tile('Added', good.added, 'user-plus', 'brand'), tile('Changed', good.changed, 'pencil', 'secondary'), tile('Left', good.left, 'log-out', 'primary'), tile('Returned', good.returned, 'log-in', 'brand'), tile('Renumbered', good.renumbered, 'refresh-cw', 'secondary'), tile('To Settle', state.toSettle, 'triangle-alert', 'destructive'),
      ]) : null,
      missing.length ? note([h('b', { className: 'block', text: 'Not sent by payroll' }), ...missing.map((t) => h('span', { className: 'block', text: t }))], 'quiet') : null,
      state.notices.total ? note([h('span', { text: `${plural(state.notices.total, 'thing')} in payroll could not be taken as written. ` }), h('button', { type: 'button', className: 'font-semibold underline underline-offset-2', text: 'See Them', onClick: notices })]) : null,
    ]));
    tabs.setCount('settle', state.toSettle);
    drawTab();
  }

  /** A reading that stopped: how many it would mark, and going on once a person has confirmed who they are. */
  function asking() {
    const { id, going } = state.asks;
    const go = button({ label: 'Go On With It', icon: 'check', variant: 'primary', onClick: async () => {
      const ok = await confirmAnd({ reason: `Read payroll again and take it, although ${plural(going, 'person is', 'people are')} no longer in it.`, confirmLabel: 'Go On With It', buttons: [go, start], work: () => api.post(`/api/members/refresh/runs/${id}/go-on`) });
      if (ok) told = false;
      await look();
    } });
    return h('div', { className: 'space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4', role: 'alert', dataset: { asks: '' } }, [
      h('p', { className: 'text-sm font-semibold text-warning', text: 'The last reading stopped to ask' }),
      h('p', { className: 'text-sm text-warning', text: state.last.problem }),
      can(SCREEN, 'approve') ? h('div', { className: 'flex justify-end' }, go) : null,
    ]);
  }

  function notices() {
    const { total, list } = state.notices;
    const dlg = openDialog({ title: 'What Payroll Has That Could Not Be Taken', size: 'lg', body: h('div', { className: 'space-y-2' }, [
      ...list.map((n) => h('p', { className: 'border-b border-border pb-2 text-sm last:border-0' }, [n.number ? h('b', { className: 'mr-2 font-mono text-xs', text: n.number }) : null, n.text])),
      total > list.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${list.length} of ${total} are shown.` }) : null,
    ]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
  }

  // ---- reading it now ----

  async function refreshNow() {
    if (!(await confirmDialog({ title: 'Refresh From Payroll', message: 'Read the members from payroll now? Payroll is only read; nothing is written to it.', confirmLabel: 'Refresh Now', icon: 'refresh-cw' }))) return;
    const { error } = await attempt(start, () => api.post('/api/members/refresh'));
    if (error && error.code !== 'REFRESH_RUNNING') return;
    // refused because another is at it: that one is followed if it is still running, and an old one is not told again
    if (!error) told = false;
    await look();
  }
  /** Looks again until it is not running any more, then says how it went. */
  function watch() {
    if (left || !state.last || state.last.status !== 'running') return;
    told = false;
    timer = setTimeout(look, LOOK_AGAIN_MS);
  }
  async function look() {
    try { state = (await api.get('/api/members/refresh')).data; } catch (_) {
      // the server is away: what is on the page is old, so nothing is said of it and the next look may find it
      if (!left && !told) timer = setTimeout(look, LOOK_AGAIN_MS);
      return;
    }
    if (left) return;
    draw();
    // a short reading may have ended before the first look at it
    if (!told && state.last && ENDED[state.last.status]) { told = true; toast(...ENDED[state.last.status]); }
    watch();
  }

  // ---- what it changed ----

  function drawTab() {
    if (tab === 'settle') { drawSettle(); return; }
    if (tab === 'runs') { drawRuns(); return; }
    if (!state.good) { below.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'refresh-cw', title: 'Not Refreshed Yet', text: 'No member has been read from payroll.' }))); return; }
    const kind = tab;
    const number = { key: 'serviceNumber', label: 'Service Number', render: (c) => mono(c.serviceNumber) };
    const who = { key: 'name', label: 'Full Name', render: (c) => memberLink(c.memberId, c.name) };
    const rest = {
      changed: [{ key: 'field', label: 'What' }, { key: 'was', label: 'Was' }, { key: 'now', label: 'Now' }],
      renumbered: [{ key: 'was', label: 'Old Number', render: (c) => mono(c.was) }, { key: 'now', label: 'New Number', render: (c) => mono(c.now) }],
      left: [{ key: 'dateLeft', label: 'Date Left', render: (c) => formatDisplayDate(c.dateLeft) }],
    }[kind] || [{ key: 'rank', label: 'Rank' }, { key: 'class', label: 'Class' }];
    const line = { changed: (c) => `${c.field}: ${c.was || '-'} to ${c.now || '-'}`, renumbered: (c) => `${c.was} to ${c.now}`, left: (c) => `Left ${formatDisplayDate(c.dateLeft) || 'on a day payroll does not say'}` }[kind] || ((c) => [c.rank, c.class].filter(Boolean).join(' · '));
    below.replaceChildren(listView({
      columns: [number, who, ...rest], load: ({ page }) => api.get(`/api/members/refresh/runs/${state.good.id}/changes?kind=${kind}&page=${page}`),
      card: { title: (c) => memberLink(c.memberId, c.name), subtitle: (c) => c.serviceNumber, body: line },
      empty: { icon: 'circle-check', title: 'Nothing Here', text: 'The last reading brought none.' },
    }).el);
  }

  function drawRuns() {
    const n = (key, label) => ({ key, label, render: (r) => count(r[key]), className: 'text-right tabular-nums', headClassName: 'text-right' });
    const by = (r) => (r.daily ? 'Daily job' : r.startedBy ? r.startedBy.username : '');
    below.replaceChildren(listView({
      columns: [
        { key: 'startedAt', label: 'Run', render: (r) => stamp(r.startedAt) }, { key: 'by', label: 'Started By', render: by }, { key: 'status', label: 'Status', render: (r) => pill(...RUN[r.status]) },
        n('people', 'In Payroll'), n('added', 'Added'), n('changed', 'Changed'), n('left', 'Left'), n('returned', 'Returned'), n('renumbered', 'Renumbered'), n('gone', 'Not Found'),
      ],
      load: ({ page }) => api.get(`/api/members/refresh/runs?page=${page}`),
      onPick: (r) => { const dlg = openDialog({ title: `Run of ${stamp(r.startedAt)}`, body: facts([['Started By', by(r)], ['Status', pill(...RUN[r.status])], ['Finished', stamp(r.finishedAt)], ['In Payroll', count(r.people)], ...KINDS.map(([key, label]) => [label, count(r[key])]), ['Problem', r.problem]]) }); dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]); },
      card: { title: (r) => stamp(r.startedAt), subtitle: (r) => r.problem || `${by(r)} · ${r.added} added, ${r.changed} changed, ${r.left} left`, aside: (r) => pill(...RUN[r.status]) },
      empty: { icon: 'refresh-cw', title: 'No Run Yet', text: 'Members have not been read from payroll.' },
    }).el);
  }

  // ---- numbers to settle ----

  async function drawSettle(page = 1) {
    const box = h('div', { className: 'space-y-3', dataset: { settle: '' } });
    below.replaceChildren(box);
    let r;
    try { r = await api.get(`/api/members/settle?page=${page}`); } catch (err) { box.replaceChildren(note(err.message || 'Could not load them.', 'error')); return; }
    const pages = pager({ onPage: drawSettle });
    pages.update(r.meta);
    if (!r.data.length) box.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'circle-check', title: 'Nothing to Settle', text: 'Every number in payroll is known.' })));
    else box.replaceChildren(...r.data.map(question), ...(r.meta.totalPages > 1 ? [h('div', { className: CARD }, pages)] : []));
  }
  // functions, not constants: these lines come after the return above, which a constant would never be set by
  function settled() { look(); }

  function question(s) {
    const gone = s.kind === 'gone';
    const side = (title, m) => h('div', { className: 'min-w-0 rounded-card border border-border/70 p-3' }, [
      h('p', { className: 'mb-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground', text: title }),
      facts([['Service Number', m.serviceNumber], ['Name', memberLink(m.id, m.name)], ['Date of Birth', formatDisplayDate(m.birthDate)], ['Rank', m.rank]]),
    ]);
    return card({
      title: gone ? `${s.member.serviceNumber} is no longer in payroll` : `${s.member.serviceNumber} and ${s.other.serviceNumber} look like one person`,
      body: h('div', { className: 'space-y-3' }, [
        h('p', { className: 'text-sm', text: gone
          ? `${s.other ? 'Someone in payroll may be the same person. ' : 'Nobody in payroll looks like them. '}Nothing is guessed: until it is settled, the member stays as they were.`
          : 'Both numbers are in payroll now. Nothing is guessed: until it is settled, both stay as they are.' }),
        h('div', { className: 'grid grid-cols-2 gap-3 phone:grid-cols-1' }, [side('Here', s.member), s.other ? side(gone ? 'In Payroll' : 'The Other Number', s.other) : null]),
        s.refusedReason ? note(`Not approved by ${s.refusedBy ? s.refusedBy.name : 'someone'}: ${s.refusedReason}`, 'error') : null,
        s.aboutMe ? note('This is about your own member record, so other people must settle it.', 'person') : null,
        s.status === 'proposed' ? proposed(s) : can(SCREEN, 'add') && !s.aboutMe ? h('div', { className: 'flex justify-end' }, button({ label: 'Settle', icon: 'check', variant: 'primary', ariaLabel: `Settle ${s.member.serviceNumber}`, onClick: () => settleForm(s) })) : s.aboutMe ? null : note('Waiting for someone who may settle it.', 'quiet'),
      ]),
    });
  }

  function answerText(s) { return s.answer === 'same' ? 'the same person' : s.kind === 'gone' ? 'nobody else: they left' : 'not the same person'; }

  function proposed(s) {
    const url = `/api/members/settle/${s.id}`;
    const buttons = [];
    if (can(SCREEN, 'approve') && !s.aboutMe) {
      buttons.push(button({ label: 'Refuse', icon: 'x', className: '!text-destructive', onClick: refuse }));
      if (!s.own) buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', onClick: approve }));
    }
    async function approve() {
      const two = s.other ? `${s.member.serviceNumber} and ${s.other.serviceNumber}` : s.member.serviceNumber;
      const ok = await confirmAnd({ reason: s.answer === 'same' ? `Settle ${two} as one person. This cannot be undone.` : `Settle ${two}: ${answerText(s)}.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${url}/approve`, { version: s.version }) });
      if (ok) toast('Settled.');
      settled();
    }
    async function refuse() {
      if (await askReason({ title: 'Refuse the Answer', text: 'The number stays to be settled.', label: 'Refuse', work: (reason) => api.post(`${url}/refuse`, { reason, version: s.version }) })) toast('Answer refused.', 'info');
      settled();
    }
    return h('div', { className: 'space-y-2 rounded-card bg-warning-soft px-4 py-3 text-sm text-warning', role: 'note' }, [
      h('p', {}, [h('b', { text: `Proposed: ${answerText(s)}. ` }), s.reason]),
      h('p', { className: 'flex flex-wrap items-center gap-x-2' }, [signed(s.proposedBy, s.proposedAt), h('span', { text: 'Nothing changes until a second person approves.' })]),
      s.own ? h('p', { className: 'text-right text-xs', text: 'You gave this answer, so another person must approve it.' }) : null,
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
    ]);
  }

  function settleForm(s) {
    const gone = s.kind === 'gone';
    const choice = (value, title, sub) => h('label', { className: RADIO }, [h('input', { type: 'radio', name: 'answer', value, className: 'mt-1 accent-primary' }), h('span', { className: 'min-w-0' }, [h('b', { className: 'block text-sm font-semibold', text: title }), h('span', { className: 'block text-xs text-muted-foreground', text: sub })])]);
    const pick = gone ? memberSelect({ name: 'otherId', label: 'Who it is now', value: s.other }) : null;
    const whoBox = pick ? h('div', { className: 'hidden', dataset: { field: '' } }, [h('span', { className: LABEL, text: 'Who It Is Now *' }), pick.el]) : null;
    const reason = h('textarea', { name: 'reason', rows: '2', maxlength: '255', className: 'w-full rounded-ctl border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:border-ring focus:outline-none focus:ring-4 focus:ring-ring/15' });
    const form = h('form', { className: 'space-y-3', novalidate: true }, [
      h('p', { className: 'text-sm', text: `${s.member.name}, ${s.member.serviceNumber}${gone ? ', is no longer in payroll.' : `, and ${s.other.name}, ${s.other.serviceNumber}.`}` }),
      h('div', { className: 'space-y-2', dataset: { field: '' }, role: 'radiogroup', 'aria-label': 'The answer' }, [
        choice('same', 'The same person', gone ? `The member takes the new number and keeps ${s.member.serviceNumber} as a former one. Accounts and history stay with the member.` : 'The two records become one, with the older number kept as a former one.'),
        whoBox,
        choice('different', gone ? 'Nobody else: they left' : 'Not the same person', gone ? 'The member is marked as left. Accounts and history stay.' : 'Both stay as they are, and this is not asked again.'),
        h('p', { className: 'hidden text-xs font-medium text-error', role: 'alert', dataset: { fieldError: '' } }),
      ]),
      field({ label: 'Reason *', control: reason, hint: 'A second person approves it.' }),
    ]);
    const answer = () => (form.querySelector('[name="answer"]:checked') || {}).value;
    form.addEventListener('change', () => { if (whoBox) whoBox.classList.toggle('hidden', answer() !== 'same'); });
    const dlg = openDialog({ title: 'Settle a Number', body: form });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(form);
      const chosen = pick && pick.value();
      const { error } = await attempt(go, () => api.post(`/api/members/settle/${s.id}`, { answer: answer(), otherId: chosen ? chosen.id : null, reason: reason.value, version: s.version }));
      if (error) { if (error.fields) setFieldErrors(form, error.fields); if (error.code === 'STATUS_CHANGED') { dlg.close(); settled(); } return; }
      dlg.close();
      toast('Sent for approval. Nothing has changed yet.');
      settled();
    }
  }
}
