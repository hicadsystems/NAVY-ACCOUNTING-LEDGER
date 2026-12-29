/*
 * Chart of Account (#accounts/chart): the tabs Chart of Account, Main Account, Member Accounts (a list only) and
 * Balance Sheet (its lines). One chart for every fund; the balances beside it are the fund's in view. Codes are given by the server and
 * never change; what is used is made inactive, not deleted.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatSided } from '../core/money.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { facts } from '../ui/facts.js';
import { field, textInput, selectInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { toast } from '../ui/toast.js';
import { getFund } from '../shell/fund.js';
import { NO_CLEAR, activePill, attempt, encode, mono, note, num, plural, sided } from './accounts-common.js';

const SCREEN = 'accounts.chart';
const STATUS = [{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }];
const TITLES = { accounts: 'Chart of Account', mains: 'Main Account', members: 'Member Accounts', lines: 'Balance Sheet' };
// each printed list: its title in the preview and its file's name (chart.service.js names the file the same)
const PRINTS = { accounts: ['Chart of Account', 'chart-of-account'], mains: ['Main Account', 'main-account'], members: ['Member Accounts', 'member-accounts'], lines: ['Balance Sheet List', 'balance-sheet-list'] };

export async function mountChart(outlet, { info, intent = null }) {
  const fund = getFund();
  const base = '/api/chart';
  const may = (action) => can(SCREEN, action);
  let tab = (intent && intent.tab) || 'accounts';
  let current = null; // { search(), reload() } of the tab in view

  const print = button({
    label: 'Print', icon: 'printer', variant: 'blue',
    onClick: () => openPdfPreview({ url: `${base}/print/${tab}?${encode({ q: current.search() })}`, title: PRINTS[tab][0], filename: `NAVY-LEDGER_${fund.code}_${PRINTS[tab][1]}.pdf` }),
  });
  const actions = h('div', { className: 'contents' });
  const body = h('div');
  const tabs = inPageTabs({ tabs: Object.entries(TITLES).map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; draw(); } });

  const ADD = { accounts: ['Create Chart of Account', () => accountForm()], mains: ['Create Main Account', () => mainForm()], lines: ['Create Balance Sheet', () => lineForm()] };

  function draw() {
    const add = ADD[tab];
    actions.replaceChildren(...(add && may('add') ? [button({ label: add[0], icon: 'plus', variant: 'primary', onClick: add[1] })] : []));
    ({ accounts: drawAccounts, mains: drawMains, members: drawMembers, lines: drawLines })[tab]();
  }

  /** A searched, paged list under the tabs. */
  function listTab({ placeholder, noun, url, before = null, onMeta, ...view }) {
    const tb = toolbar({ search: { placeholder, name: 'q' }, noun, onChange: () => lv.reload({ resetPage: true }) });
    const lv = listView({ ...view, load: ({ page }) => api.get(`${url}?${encode({ q: tb.values().q, page })}`), onLoaded: ({ meta }) => { tb.setCount(meta.total); if (onMeta) onMeta(meta); } });
    body.replaceChildren(...[before, tb.el, lv.el].filter(Boolean));
    current = { search: () => tb.values().q, reload: () => lv.reload() };
  }

  const drawAccounts = () => listTab({
    placeholder: 'Search code or name', noun: ['account', 'accounts'], url: `${base}/accounts`, onPick: (a) => openAccount(a.id),
    columns: [
      { key: 'code', label: 'Account Code', render: (a) => mono(a.code) }, { key: 'main', label: 'Main Account', render: (a) => mono(a.main) }, { key: 'name', label: 'Description' },
      { key: 'line', label: 'Balance Sheet', render: (a) => a.line || 'N/A' }, { key: 'kind', label: 'Sub Type', render: (a) => a.kind || 'N/A' },
      num('balance', `Balance, ${fund.name}`, (a) => sided(a.balance)), { key: 'active', label: 'Status', render: (a) => activePill(a.active) },
    ],
    card: { title: (a) => a.name, subtitle: (a) => `${a.code} · ${formatSided(a.balance)}`, aside: (a) => activePill(a.active) },
    empty: { icon: 'book-open', title: 'No Accounts', text: 'Add the first account under a main account.' },
  });
  const drawMains = () => listTab({
    placeholder: 'Search code or name', noun: ['main account', 'main accounts'], url: `${base}/mains`, onPick: (m) => openMain(m.id),
    columns: [
      { key: 'code', label: 'Code', render: (m) => mono(m.code) }, { key: 'name', label: 'Description' }, { key: 'lineName', label: 'Balance Sheet', render: (m) => m.lineName || 'N/A' },
      { key: 'kind', label: 'Sub Type' }, { key: 'class', label: 'Type of Account' },
      num('balance', `Balance, ${fund.name}`, (m) => sided(m.balance)), { key: 'active', label: 'Status', render: (m) => activePill(m.active) },
    ],
    card: { title: (m) => m.name, subtitle: (m) => `${m.code} · ${m.class}`, aside: (m) => sided(m.balance) },
    empty: { icon: 'book-open', title: 'No Main Accounts', text: 'Add a balance sheet line first, then the main accounts on it.' },
  });
  const drawMembers = () => {
    const where = h('p', { className: 'mb-3 text-sm text-muted-foreground' });
    listTab({
      before: where, placeholder: 'Search number or name', noun: ['account', 'accounts'], url: `${base}/members`, onPick: (a) => navigate(`accounts/history?account=${a.id}`),
      onMeta: (meta) => {
        const controls = meta.controls || [];
        where.replaceChildren(`${fund.name}'s member accounts hang on `, ...controls.flatMap((c, i) => [i ? ' and ' : '', h('b', { className: 'text-foreground', text: `${c.code} ${c.name}` })]), ': the number is that code and the service number. They are opened with the member, not added here.');
      },
      columns: [{ key: 'code', label: 'Account Code', render: (a) => mono(a.code) }, { key: 'name', label: 'Name' }, num('balance', `Balance, ${fund.name}`, (a) => sided(a.balance))],
      card: { title: (a) => a.name, subtitle: (a) => a.code, aside: (a) => sided(a.balance) },
      empty: { icon: 'users', title: 'No Member Accounts', text: 'They appear here once the members are in the system.' },
    });
  };
  const drawLines = () => {
    const lv = listView({
      load: async () => { const { data } = await api.get(`${base}/lines`); return { data, meta: { total: data.length, page: 1, totalPages: 1 } }; },
      onPick: (l) => openLine(l),
      columns: [
        { key: 'code', label: 'Code', render: (l) => mono(l.code) }, { key: 'name', label: 'Description' },
        { key: 'mains', label: 'Main Accounts', render: (l) => h('span', { className: 'block max-w-[26rem] truncate', text: l.mains.map((m) => m.code).join(', ') || '-' }) }, num('balance', `Balance, ${fund.name}`, (l) => sided(l.balance)),
      ],
      card: { title: (l) => l.name, subtitle: (l) => `${l.code} · ${plural(l.mains.length, 'main account')}`, aside: (l) => sided(l.balance) },
      empty: { icon: 'book-open', title: 'No Balance Sheet Lines', text: 'Add the first line; every main account falls on one.' },
    });
    body.replaceChildren(lv.el);
    current = { search: () => '', reload: () => lv.reload() };
  };

  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: `One chart for every fund; balances are ${fund.name}'s`, actions: [print, actions] }), tabs.el, body);
  draw();

  const read = async (url) => {
    try { return (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); return null; }
  };

  // Search Screens: Create Chart of Account, Create Main Account and Create Balance Sheet open their form
  if (intent && intent.open && ADD[tab] && may('add')) ADD[tab][1]();

  const eachFund = (rows) => rows.map((r) => [r.fund, sided(r.balance)]);

  async function openAccount(id) {
    const a = await read(`${base}/accounts/${id}`);
    if (!a) return;
    const dlg = openDialog({
      title: 'Chart of Account',
      body: facts([['Account Code', a.code], ['Description', a.name], ['Main Account', a.main], ['Class', a.class], ['Used in Documents', a.used ? 'Yes' : 'No'], ['Status', activePill(a.active)], ...eachFund(a.funds)]),
    });
    dlg.setFooter([
      may('delete') ? deleteButton(dlg, { title: 'Delete Account', what: `${a.code} ${a.name}`, url: `${base}/accounts/${a.id}` }) : null,
      can('accounts.history') ? button({ label: 'History', icon: 'history', variant: 'outline', href: `#accounts/history?account=${a.id}` }) : null,
      may('edit') ? button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); accountForm(a); } }) : button({ label: 'Close', onClick: () => dlg.close() }),
    ]);
  }
  async function openMain(id) {
    const m = await read(`${base}/mains/${id}`);
    if (!m) return;
    if (may('edit')) { mainForm(m); return; }
    const dlg = openDialog({ title: 'Main Account', body: facts([['Code', m.code], ['Description', m.name], ['Type of Account', m.class], ['Sub Type', m.kind], ['Balance Sheet', m.line], ['Status', activePill(m.active)], ...eachFund(m.funds)]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
  }
  function openLine(l) {
    if (may('edit')) { lineForm(l); return; }
    const dlg = openDialog({ title: 'Balance Sheet', body: facts([['Balance Sheet Code', l.code], ['Description', l.name], ['Main Accounts', l.mains.map((m) => `${m.code} ${m.name}`).join(', ')]]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
  }

  function deleteButton(dlg, { title, what, url }) {
    const b = button({
      label: 'Delete', icon: 'trash-2', variant: 'outline', className: '!text-destructive desk:mr-auto',
      onClick: async () => {
        if (!(await confirmDialog({ title, message: `Delete ${what}? This cannot be undone.`, confirmLabel: 'Delete', danger: true }))) return;
        const { error } = await attempt(b, () => api.del(url));
        if (error) return;
        dlg.close();
        toast(`${what} deleted.`);
        current.reload();
      },
    });
    return b;
  }

  /** One form for the three: fields are nodes; `save(body)` returns the message to show. */
  function openForm({ title, size = 'md', fields, extra = null, save }) {
    const form = h('form', { className: 'grid gap-4', novalidate: true, autocomplete: 'off' }, fields);
    const dlg = openDialog({ title, size, body: form, initialFocus: '[name="code"], [name="name"]' });
    const go = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: () => submit() });
    dlg.setFooter([extra ? extra(dlg) : null, button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(form);
      const read1 = (name) => { const el = form.querySelector(`[name="${name}"]`); return el ? el.value : undefined; };
      const { done, error } = await attempt(go, () => save(read1));
      if (error) { if (error.fields) setFieldErrors(form, error.fields); return; }
      dlg.close();
      toast(done);
      current.reload();
    }
    return form;
  }
  /** The code the server would give now, shown under the boxes while the main account or type is chosen. */
  function nextCode(form, name, label, options, waiting) {
    const line = h('p', { className: 'text-sm text-muted-foreground', role: 'status', text: `${label}: ${waiting}` });
    form.addEventListener('change', (e) => {
      if (e.target.getAttribute && e.target.getAttribute('name') === name) line.textContent = `${label}: ${options[e.target.value] || waiting}`;
    });
    return line;
  }

  async function accountForm(a = null) {
    const choices = a ? null : await read(`${base}/choices`);
    if (!a && !choices) return;
    const form = openForm({
      title: a ? 'Edit Chart of Account' : 'Create Chart of Account',
      fields: [
        a ? facts([['Account Code', a.code]]) : field({ label: 'Main Account *', control: selectInput({ name: 'mainId', options: choices.mains.map((m) => ({ value: m.id, label: m.text })) }), hint: 'The code is the main account and the next free number.' }),
        field({ label: 'Description *', control: textInput({ name: 'name', value: a ? a.name : '', maxlength: 150 }), hint: a ? 'The code cannot be changed.' : '' }),
        a ? field({ label: 'Status', control: selectInput({ name: 'active', options: STATUS, value: a.active ? '1' : '0', placeholder: null }), className: NO_CLEAR, hint: 'An inactive account cannot be chosen in a new document.' }) : null,
      ],
      save: async (v) => {
        const { data } = a ? await api.put(`${base}/accounts/${a.id}`, { name: v('name'), active: v('active') }) : await api.post(`${base}/accounts`, { mainId: v('mainId'), name: v('name') });
        return a ? `${data.code} saved.` : `Account ${data.code} added.`;
      },
    });
    if (!a) form.insertBefore(nextCode(form, 'mainId', 'Code', Object.fromEntries(choices.mains.map((m) => [m.id, m.next])), 'choose a main account'), form.children[1]);
  }
  async function mainForm(m = null) {
    const choices = await read(`${base}/choices`);
    if (!choices) return;
    // the old form's boxes in its order: type, description, short name, sub type, balance sheet, preferred code
    const form = openForm({
      title: m ? 'Edit Main Account' : 'Create Main Account',
      extra: m && may('delete') ? (dlg) => deleteButton(dlg, { title: 'Delete Main Account', what: `${m.code} ${m.name}`, url: `${base}/mains/${m.id}` }) : null,
      fields: [
        m ? facts([['Type of Account', m.class], ...(m.control ? [['Holds', 'Members’ accounts']] : [])])
          : field({ label: 'Type of Account *', control: selectInput({ name: 'class', options: choices.classes.map((c) => ({ value: c.code, label: c.name })) }), hint: 'The code is the next free one of the type; its first digit is the type.' }),
        field({ label: 'Description *', control: textInput({ name: 'name', value: m ? m.name : '', maxlength: 100 }) }),
        field({ label: 'Short Name', optional: true, control: textInput({ name: 'shortCode', value: m ? m.shortCode : '', maxlength: 10 }) }),
        field({ label: 'Sub Type *', control: selectInput({ name: 'kind', options: choices.kinds, value: m ? m.kind : '' }) }),
        field({ label: 'Balance Sheet *', control: selectInput({ name: 'lineId', options: choices.lines.map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })), value: m ? m.lineId : '' }) }),
        m ? facts([['Preferred Code', m.code]]) : null,
        m ? field({ label: 'Status', control: selectInput({ name: 'active', options: STATUS, value: m.active ? '1' : '0', placeholder: null }), className: NO_CLEAR, hint: 'No account under an inactive main account can be chosen in a new document.' }) : null,
      ],
      save: async (v) => {
        const values = { class: v('class'), name: v('name'), lineId: v('lineId'), kind: v('kind'), shortCode: v('shortCode'), active: v('active') };
        const { data } = m ? await api.put(`${base}/mains/${m.id}`, values) : await api.post(`${base}/mains`, values);
        return m ? `${data.code} saved.` : `Main account ${data.code} added.`;
      },
    });
    if (!m) form.appendChild(nextCode(form, 'class', 'Preferred Code', Object.fromEntries(choices.classes.map((c) => [c.code, c.next])), 'choose a type of account'));
  }
  function lineForm(l = null) {
    openForm({
      title: l ? 'Edit Balance Sheet' : 'Create Balance Sheet',
      size: 'sm',
      extra: l && may('delete') ? (dlg) => deleteButton(dlg, { title: 'Delete Balance Sheet', what: `${l.code} ${l.name}`, url: `${base}/lines/${l.id}` }) : null,
      fields: [
        l ? facts([['Balance Sheet Code', l.code]]) : field({ label: 'Balance Sheet Code *', control: textInput({ name: 'code', maxlength: 10, className: 'uppercase' }) }),
        field({ label: 'Description *', control: textInput({ name: 'name', value: l ? l.name : '', maxlength: 100 }) }),
        note('Where each line falls on the balance sheet is set up with the reports.', 'quiet'),
      ],
      save: async (v) => {
        const { data } = l ? await api.put(`${base}/lines/${l.id}`, { name: v('name') }) : await api.post(`${base}/lines`, { code: v('code'), name: v('name') });
        return `Balance sheet line ${data.code} saved.`;
      },
    });
  }
}
