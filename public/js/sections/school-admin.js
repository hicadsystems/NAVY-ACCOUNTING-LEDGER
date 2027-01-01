/*
 * School Administration (#school/admin): the start of a term or session (school-terms.js), the schools, the school fees of a
 * term, the classes of each level, the termly charge and claim sum, and the accounts posted to (school-accounts.js). A
 * school, class or fee is used at once; new amounts and accounts wait for a second person.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { confirmDialog } from '../ui/confirm.js';
import { openDialog } from '../ui/dialog.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { NUM, activePill, askReason, attempt, confirmAnd, encode, filterRow, lineTable, mono, note, plural, signed } from './accounts-common.js';
import { drawAccounts } from './school-accounts.js';
import { tabAsked } from './school-money.js';
import { drawTerms } from './school-terms.js';
import { clipped, excelButton, grid, loadOptions, printButton, read, select, send, text, two, usable } from './school-common.js';

const SCREEN = 'school.setup';
const TERM_TABS = [['term', 'Initiate Term'], ['session', 'New Session Processing']];
const TABS = [...TERM_TABS, ['schools', 'School'], ['fees', 'School Fee'], ['classes', 'Class'], ['amounts', 'Amounts'], ['accounts', 'Accounts']];
const STATE = { waiting: ['Waiting for Approval', 'warning'], rejected: ['Rejected', 'error'], 'in-force': ['In Force', 'success'], 'to-come': ['To Come', 'info'], past: ['Past', 'neutral'] };
const MONTHS_AHEAD = 12;
const naira = (v) => formatMoney(v, { symbol: false });

/** A dialog with a form: `body` and what saving does. Resolves true when it was saved. */
function formDialog({ title, body, label = 'Save', work, said, extra = null, size = 'lg', focus }) {
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, body);
  const dlg = openDialog({ title, size, body: form, initialFocus: focus });
  const go = button({ label, icon: 'check', variant: 'primary', onClick: run });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), extra ? extra(dlg) : null, go].filter(Boolean));
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  async function run() {
    if (!(await send(form, go, () => work(form)))) return;
    toast(said);
    dlg.close(true);
  }
  return dlg.closed;
}
/** Stop Using, or Use Again: nothing used is deleted. */
const useButton = (row, url, noun) => (dlg) => {
  const b = button({
    label: row.active ? 'Stop Using' : 'Use Again', icon: row.active ? 'x' : 'check', className: row.active ? '!text-destructive' : '',
    onClick: async () => {
      if (row.active && !(await confirmDialog({ title: `Stop Using ${row.name}`, message: `No new student can be put in this ${noun}. The students in it stay, and it can be used again.`, confirmLabel: 'Stop Using', danger: true }))) return;
      const { error } = await attempt(b, () => api.post(`${url}/${row.id}/use`, { active: !row.active }));
      if (error) return;
      toast(row.active ? `${row.name} is no longer used.` : `${row.name} is used again.`);
      dlg.close(true);
    },
  });
  return b;
};

export async function mountSchoolAdmin(outlet, { info, intent = null, query = {} }) {
  let options = await loadOptions();
  const seen = TABS.filter(([k]) => can(TERM_TABS.some(([x]) => x === k) ? 'school.terms' : SCREEN));
  let tab = tabAsked(seen, intent, query, seen[0][0]);
  const fee = { session: options.session, term: '1' };
  let schoolList = null;
  let set = null; // the amounts, as last read
  const mayAdd = can(SCREEN, 'add');
  const mayEdit = can(SCREEN, 'edit');
  const tabs = inPageTabs({ tabs: seen.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
  const actions = h('div', { className: 'flex flex-wrap gap-2' });
  const body = h('div', { dataset: { adminTab: '' } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Terms, schools, fees, classes, and the sums and accounts the scheme works with', actions: [actions] }), tabs.el, body);
  const terms = (which) => (box, act) => drawTerms(box, act, show, { tab: which, options });
  const DRAW = { term: terms('term'), session: terms('session'), schools, classes, fees, amounts, accounts: (box, act) => drawAccounts(box, act, show) };
  const OPEN = { schools: () => schoolForm(), classes: () => classForm(), fees: () => feeForm(), amounts: () => amountForm() };
  await show();
  if (intent && intent.open && mayAdd && OPEN[tab]) OPEN[tab]();

  /** Each tab draws into its own box, so one left while it still loads draws nowhere. */
  async function show() {
    const box = h('div');
    body.replaceChildren(box);
    actions.replaceChildren();
    await DRAW[tab](box, (...nodes) => { if (box.isConnected) actions.replaceChildren(...nodes.filter(Boolean)); });
  }

  // ---- schools ----

  function schools(box, act) {
    const tb = toolbar({ search: { placeholder: 'Search name, code or city', name: 'q' }, noun: ['school', 'schools'], onChange: () => schoolList.reload({ resetPage: true }) });
    schoolList = listView({
      columns: [
        { key: 'code', label: 'School Code', render: (s) => mono(s.code) }, { key: 'name', label: 'Name' }, { key: 'address', label: 'Address', render: (s) => clipped(s.address) }, { key: 'city', label: 'City' }, { key: 'state', label: 'State' }, { key: 'levelLabel', label: 'Level' },
        { key: 'strength', label: 'Strength', render: (s) => two(s.strength === null ? 'N/A' : s.strength.toLocaleString('en-NG'), `${s.students.toLocaleString('en-NG')} in scheme`), ...NUM }, { key: 'active', label: 'Status', render: (s) => activePill(s.active) },
      ],
      load: ({ page }) => api.get(`/api/school/schools?${encode({ q: tb.values().q, page })}`), onPick: mayEdit ? (s) => schoolForm(s) : null,
      card: { title: (s) => s.name, subtitle: (s) => `${s.code} · ${s.levelLabel} · ${plural(s.students, 'student')}`, aside: (s) => activePill(s.active) },
      empty: { icon: 'graduation-cap', title: 'No Schools Found', text: 'Change the search, or add the school.' }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    box.replaceChildren(tb.el, schoolList.el);
    act(
      mayAdd ? button({ label: 'Add New School', icon: 'plus', variant: 'primary', onClick: () => schoolForm() }) : null,
      printButton('Export to PDF', 'Schools', () => `/api/school/schools/print?${encode(tb.values())}`, 'schools'), excelButton(() => `/api/school/schools/export?${encode(tb.values())}`, 'schools')
    );
  }
  async function schoolForm(s = null) {
    const done = await formDialog({
      title: s ? s.name : 'Add New School', label: s ? 'Save Changes' : 'Save', said: s ? 'School saved.' : 'School added. It can be used now.', focus: '[name="code"]', extra: s ? useButton(s, '/api/school/schools', 'school') : null,
      body: grid(
        text('School Code *', 'code', s && s.code, { maxlength: 8 }), text('Name *', 'name', s && s.name, { maxlength: 150 }), text('Address *', 'address', s && s.address, { maxlength: 255 }), select('State *', 'stateId', usable(options.states, s && s.stateId), s && s.stateId),
        text('City *', 'city', s && s.city, { maxlength: 100 }), select('Level *', 'level', options.levels, s && s.level, { disabled: !!(s && s.used), hint: s && s.used ? 'This school has students, so its level stays.' : 'Decides the charge, the claim sum and the fees.' }),
        text('Local Government', 'localGovernment', s && s.localGovernment, { maxlength: 100, optional: true }), text('Number of Students', 'strength', s && s.strength, { maxlength: 9, inputmode: 'numeric', optional: true, hint: 'Everyone in the school, in the scheme or not' }),
      ),
      work: (form) => {
        const sent = Object.fromEntries(['code', 'name', 'address', 'stateId', 'city', 'localGovernment', 'strength'].map((k) => [k, read(form, k)]));
        sent.level = s && s.used ? s.level : read(form, 'level');
        return s ? api.put(`/api/school/schools/${s.id}`, sent) : api.post('/api/school/schools', sent);
      },
    });
    if (done) { options = await loadOptions(); if (tab === 'schools') schoolList.reload(); }
  }

  // ---- classes ----

  async function classes(box, act) {
    const rows = (await api.get('/api/school/classes')).data;
    const edit = (c) => (mayEdit ? button({ label: 'Edit', icon: 'pencil', variant: 'ghost', ariaLabel: `Edit ${c.name}`, onClick: () => classForm(c) }) : null);
    const next = (c) => c.next || 'Leaves the school';
    box.replaceChildren(h('div', { className: 'space-y-4' }, options.levels.map((l) => h('section', {}, [
      h('h2', { className: 'mb-2 text-sm font-semibold', text: l.label }),
      lineTable({
        columns: [{ label: 'Order', render: (c) => c.position }, { label: 'Class', render: (c) => h('span', { className: 'font-medium', text: c.name }) }, { label: 'At a New Session', render: next }, { label: 'Students', num: true, render: (c) => c.students.toLocaleString('en-NG') }, { label: 'Status', render: (c) => activePill(c.active) }, { label: '', className: 'text-right', render: edit }],
        rows: rows.filter((c) => c.level === l.value), none: 'No class yet.', phone: (c) => ({ title: `${c.position}. ${c.name}`, subtitle: c.active ? `Then: ${next(c)}` : 'Inactive', amounts: [['Students', String(c.students)]], action: edit(c) }),
      }),
    ]))));
    act(mayAdd ? button({ label: 'New Class', icon: 'plus', variant: 'primary', onClick: () => classForm() }) : null);
  }
  async function classForm(c = null) {
    const done = await formDialog({
      title: c ? c.name : 'New Class', size: 'md', label: c ? 'Save Changes' : 'Save', said: 'Class saved.', focus: '[name="name"]', extra: c ? useButton(c, '/api/school/classes', 'class') : null,
      body: [text('Class Name *', 'name', c && c.name, { maxlength: 50 }), select('Level *', 'level', options.levels, c && c.level, { disabled: !!c }), text('Order *', 'position', c && c.position, { maxlength: 2, inputmode: 'numeric', hint: 'A new session moves each student to the next order.' })],
      work: (form) => { const sent = { name: read(form, 'name'), level: read(form, 'level'), position: read(form, 'position') }; return c ? api.put(`/api/school/classes/${c.id}`, sent) : api.post('/api/school/classes', sent); },
    });
    if (done) { options = await loadOptions(); if (tab === 'classes') show(); }
  }

  // ---- school fees ----

  async function fees(box, act) {
    const f = (await api.get(`/api/school/fees?${encode(fee)}`)).data;
    const amount = (r) => (r.id ? naira(r.amount) : h('span', { className: 'text-muted-foreground', text: 'Not set' }));
    const change = (r) => {
      if (!(r.id ? mayEdit : mayAdd)) return null;
      return button({ label: r.id ? 'Edit' : 'Add', icon: r.id ? 'pencil' : 'plus', variant: 'ghost', ariaLabel: `${r.id ? 'Edit' : 'Add'} ${r.levelLabel} ${r.parentStatusLabel} ${r.boardingLabel}`, onClick: () => feeForm(r) });
    };
    box.replaceChildren(
      filterRow([{ name: 'session', label: 'School Session', options: options.sessions, value: f.session, className: 'w-44' }, { name: 'term', label: 'Term', options: options.terms, value: String(f.term), className: 'w-44' }], (name, value) => { fee[name] = value; show(); }),
      h('div', { className: 'space-y-4' }, [
        f.missing ? note(`${plural(f.missing, 'group')} ${f.missing === 1 ? 'has' : 'have'} no fee for the ${f.termLabel} of ${f.session}.`) : null,
        lineTable({
          columns: [{ label: 'Category', render: (r) => r.levelLabel }, { label: 'Parent Status', render: (r) => r.parentStatusLabel }, { label: 'School Type', render: (r) => r.boardingLabel }, { label: 'Amount (₦)', num: true, render: amount }, { label: '', className: 'text-right', render: change }],
          rows: f.rows, phone: (r) => ({ title: `${r.levelLabel} · ${r.parentStatusLabel}`, subtitle: r.boardingLabel, amounts: [['Amount', amount(r)]], action: change(r) }),
        }),
      ].filter(Boolean))
    );
    const file = `school-fees_${f.session.replace('/', '-')}_term-${f.term}`;
    act(mayAdd ? button({ label: 'Add New School Fee', icon: 'plus', variant: 'primary', onClick: () => feeForm() }) : null, printButton('Print', 'School Fees', () => `/api/school/fees/print?${encode(fee)}`, file), excelButton(() => `/api/school/fees/export?${encode(fee)}`, file));
  }
  async function feeForm(r = null) {
    const fixed = !!(r && r.id);
    const at = r || { session: fee.session, term: fee.term };
    const pick = (label, name, list, value) => select(label, name, list, value, { disabled: fixed });
    const done = await formDialog({
      title: fixed ? 'School Fee' : 'Add New School Fee', label: fixed ? 'Save Changes' : 'Save', said: 'School fee saved.', focus: r ? '[name="amount"]' : undefined,
      body: grid(
        pick('School Session *', 'session', options.sessions, at.session), pick('Term *', 'term', options.terms, at.term), pick('Class Category *', 'level', options.levels, at.level), pick('Parental Status *', 'parentStatus', options.parentStatuses, at.parentStatus),
        pick('Type *', 'boarding', options.boarding, at.boarding), text('School Fee (₦) *', 'amount', fixed ? naira(r.amount) : '', { inputmode: 'decimal', maxlength: 24 }),
      ),
      work: (form) => {
        const amount = read(form, 'amount');
        return fixed ? api.put(`/api/school/fees/${r.id}`, { amount }) : api.post('/api/school/fees', { amount, ...Object.fromEntries(['session', 'term', 'level', 'parentStatus', 'boarding'].map((k) => [k, read(form, k)])) });
      },
    });
    if (done && tab === 'fees') show();
  }

  // ---- amounts ----

  async function amounts(box, act) {
    set = (await api.get('/api/school/amounts')).data;
    box.replaceChildren(h('div', { className: 'space-y-4' }, [
      ...set.waiting.map(waitingCard),
      lineTable({
        columns: [{ label: 'What', render: (a) => h('span', { className: 'font-medium', text: a.kindLabel }) }, { label: 'From', render: (a) => a.fromLabel }, { label: 'Primary (₦)', num: true, render: (a) => naira(a.primary) }, { label: 'Secondary (₦)', num: true, render: (a) => naira(a.secondary) },
          { label: 'Entered By', render: (a) => (a.enteredBy ? signed(a.enteredBy, a.enteredAt) : 'The old system') }, { label: 'Status', render: (a) => (a.state === 'rejected' ? h('span', {}, [pill(...STATE.rejected), h('span', { className: 'mt-1 block text-xs text-muted-foreground', text: a.reason })]) : pill(...STATE[a.state])) }],
        rows: set.sets, phone: (a) => ({ title: a.kindLabel, subtitle: h('span', { className: 'flex flex-wrap items-center gap-2' }, [`From ${a.fromLabel}`, pill(...STATE[a.state])]), amounts: [['Primary', formatMoney(a.primary)], ['Secondary', formatMoney(a.secondary)]] }),
      }),
      note('Terms already charged and claims already granted keep their amounts.', 'quiet'),
    ]));
    act(mayAdd && set.waiting.length < 2 ? button({ label: 'New Amounts', icon: 'plus', variant: 'primary', onClick: () => amountForm() }) : null);
  }
  function waitingCard(a) {
    const buttons = can(SCREEN, 'approve') ? [button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }), a.own ? null : button({ label: 'Approve', icon: 'shield-check', variant: 'primary', onClick: approve })].filter(Boolean) : [];
    async function approve() {
      const ok = await confirmAnd({ reason: `Approve the ${a.kindLabel} from ${a.fromLabel}: ${formatMoney(a.primary)} for primary and ${formatMoney(a.secondary)} for secondary. Approved amounts are never changed.`, confirmLabel: 'Approve', buttons, work: () => api.post(`/api/school/amounts/${a.id}/approve`) });
      if (ok) toast('New amounts approved.');
      await show();
    }
    async function reject() {
      if (await askReason({ title: 'Reject Amounts', text: 'The amounts in force stay.', label: 'Reject', work: (reason) => api.post(`/api/school/amounts/${a.id}/reject`, { reason }) })) toast('Amounts rejected.', 'info');
      await show();
    }
    return h('section', { className: 'space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4', dataset: { waiting: a.kind } }, [
      h('p', { className: 'text-sm font-semibold text-warning', text: `${a.kindLabel} from ${a.fromLabel} is waiting for approval` }),
      h('p', { className: 'text-sm text-warning', text: `Primary ${formatMoney(a.primary)}, secondary ${formatMoney(a.secondary)}` }),
      h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm text-warning' }, ['Entered by ', signed(a.enteredBy, a.enteredAt), a.own ? h('span', { text: 'You entered these amounts, so another person must approve them.' }) : null]),
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
    ]);
  }
  /** The months an amount may start from: after this one. */
  function monthsFrom(first) {
    let [year, month] = [Number.parseInt(first.slice(0, 4), 10), Number.parseInt(first.slice(4), 10)];
    return Array.from({ length: MONTHS_AHEAD }, () => {
      const code = `${year}${String(month).padStart(2, '0')}`;
      if (month === 12) { month = 1; year += 1; } else month += 1;
      return { value: code, label: monthLabel(code) };
    });
  }
  async function amountForm() {
    const kinds = [['charge', 'Termly Charge'], ['claim', 'Claim Sum']].filter(([k]) => !set.waiting.some((w) => w.kind === k)).map(([value, label]) => ({ value, label }));
    if (!kinds.length) { toast('Both wait for approval already.', 'info'); return; }
    const done = await formDialog({
      title: 'New Amounts', label: 'Send for Approval', said: 'New amounts sent for approval.',
      body: [
        h('p', { className: 'text-sm', text: 'They take effect from the month chosen, once a second person approves them.' }),
        grid(select('What *', 'kind', kinds, kinds.length === 1 ? kinds[0].value : ''), select('Takes Effect From *', 'from', monthsFrom(set.firstMonth), ''), text('Primary (₦) *', 'primary', '', { inputmode: 'decimal', maxlength: 24 }), text('Secondary (₦) *', 'secondary', '', { inputmode: 'decimal', maxlength: 24 })),
      ],
      work: (form) => api.post('/api/school/amounts', Object.fromEntries(['kind', 'from', 'primary', 'secondary'].map((k) => [k, read(form, k)]))),
    });
    if (done && tab === 'amounts') show();
  }
}
