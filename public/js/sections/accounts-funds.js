/*
 * Fund Type (#accounts/funds): each fund with its own books and open month, the accounts its postings use, and its interest
 * rates. The person works in one fund at a time, chosen at sign-in and changed from the top bar or here.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { pill } from '../ui/pill.js';
import { facts } from '../ui/facts.js';
import { field, textInput, selectInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { toast } from '../ui/toast.js';
import { changeFund, getFund, reloadFunds } from '../shell/fund.js';
import { NO_CLEAR, activePill, attempt, encode, lineTable, mono, monthOptions, note } from './accounts-common.js';

const SCREEN = 'accounts.funds';
// in the order the old form has them (income, interest, fund, NHQ trustee), then what is new
const FIELDS = [
  ['income', 'Income Account *', 'accounts'], ['interest', 'Interest Account *', 'accounts'], ['contribution', 'Fund Account', 'mains'], ['trustee', 'NHQ Trustee Account *', 'accounts'],
  ['loan', 'Members’ Loan Account', 'mains'], ['bank', 'Bank Account *', 'accounts'], ['surplus', 'Surplus Account *', 'accounts'],
];
// the open month's label is 'December 2026': the month and the year are two columns
const monthOf = (f) => f.periodLabel.split(' ')[0];
const yearOf = (f) => f.periodLabel.split(' ')[1] || '';

export async function mountFunds(outlet, { info, intent = null }) {
  const base = '/api/funds';
  const inView = (f) => !!getFund() && f.id === getFund().id;
  const members = (f) => [f.contribution && `Contributions ${f.contribution}`, f.loan && `Loans ${f.loan}`].filter(Boolean).join(', ');
  const tb = toolbar({ search: { placeholder: 'Search funds', name: 'q' }, noun: ['fund', 'funds'], onChange: () => lv.reload({ resetPage: true }) });
  const lv = listView({
    columns: [
      { key: 'code', label: 'Code', render: (f) => mono(f.code) }, { key: 'name', label: 'Description', render: (f) => h('span', { className: 'inline-flex items-center gap-2' }, [f.name, inView(f) ? pill('In View', 'info') : null]) },
      { key: 'started', label: 'Start Date', render: (f) => formatDisplayDate(f.started) }, { key: 'month', label: 'Processing Month', render: monthOf }, { key: 'year', label: 'Processing Year', render: yearOf },
      { key: 'members', label: 'Member Accounts', render: members }, { key: 'active', label: 'Status', render: (f) => activePill(f.active) },
    ],
    load: ({ page }) => api.get(`${base}?${encode({ q: tb.values().q, page })}`),
    onPick: (f) => openFund(f.id),
    card: { title: (f) => f.name, subtitle: (f) => `${f.code} · open month ${f.periodLabel}`, aside: (f) => (inView(f) ? pill('In View', 'info') : activePill(f.active)) },
    empty: { icon: 'database', title: 'No Funds', text: 'Add the first fund. Its accounts must be in the chart first.' },
    onLoaded: ({ meta }) => tb.setCount(meta.total),
  });
  outlet.replaceChildren(pageHeader({
    title: info.title, subtitle: 'Each fund keeps its own books and open month',
    actions: [
      button({ label: 'Print', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: `${base}/print?${encode({ q: tb.values().q })}`, title: 'Fund Type', filename: 'NAVY-LEDGER_fund-type.pdf' }) }),
      can(SCREEN, 'add') ? button({ label: 'Create Fund Type', icon: 'plus', variant: 'primary', onClick: () => fundForm() }) : null,
    ].filter(Boolean),
  }), tb.el, lv.el);
  const read = async (url) => {
    try { return (await api.get(url)).data; } catch (err) { toast(err.message || 'Could not open it.', 'error'); return null; }
  };

  // Search Screens: Create Fund Type opens the form
  if (intent && intent.open && can(SCREEN, 'add')) fundForm();

  async function openFund(id) {
    const f = await read(`${base}/${id}`);
    if (!f) return;
    const edits = can(SCREEN, 'edit');
    const dlg = openDialog({
      title: f.name, size: 'lg',
      body: h('div', { className: 'space-y-4' }, [
        facts([['Code', f.code], ['Description', f.name], ['Start Date', formatDisplayDate(f.started)], ['Processing Month', monthOf(f)], ['Processing Year', yearOf(f)], ...f.accounts.map((a) => [a.label, a.text]), ...(f.whoText ? [['Who Is Due', f.whoText]] : []), ...(f.collection ? [['Contributions Are Collected', [f.collection.text, ...f.collection.later].join('. ')]] : [])]),
        h('div', { className: 'flex flex-wrap items-center gap-2' }, [h('h3', { className: 'flex-1 text-sm font-semibold text-brand', text: 'Interest Rates' }), edits ? button({ label: 'Add Rate', icon: 'plus', variant: 'ghost', onClick: () => { dlg.close(); rateForm(f); } }) : null]),
        f.rates.length
          ? lineTable({ columns: [{ label: 'From', render: (r) => r.from }, { label: 'Interest', render: (r) => r.interest }, { label: 'Rate % a Year', num: true, render: (r) => r.rate }], rows: f.rates, phone: (r) => ({ title: r.interest, subtitle: `From ${r.from}`, amounts: [['Rate % a Year', r.rate]] }) })
          : h('p', { className: 'text-sm text-muted-foreground', text: 'No rate is recorded for this fund.' }),
        note('These rates are kept as a record. No posting uses them yet.', 'quiet'),
      ]),
    });
    dlg.setFooter([
      inView(f) ? null : button({ label: 'Work in This Fund', onClick: () => { dlg.close(); changeFund(f.id); } }),
      edits ? button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); fundForm(f); } }) : button({ label: 'Close', onClick: () => dlg.close() }),
    ]);
  }

  async function fundForm(f = null) {
    const c = await read(`${base}/choices`);
    if (!c) return;
    if (!c.mains.length || !c.accounts.length) { toast('Set up the main accounts and the accounts in the Chart of Account first.', 'info'); return; }
    const chosen = f ? Object.fromEntries(f.accounts.map((a) => [a.key, a.id])) : {};
    const options = (kind, key) => c[kind].filter((a) => a.active || a.id === chosen[key]).map((a) => ({ value: a.id, label: a.active ? a.text : `${a.text} (Inactive)` }));
    const said = (f && f.collection) || { how: 'month', usual: null, from: f ? yearOf(f) : null, years: f ? [yearOf(f)] : [] };
    const usualBox = h('div', {}, field({ label: 'Usually Expected From *', control: selectInput({ name: 'usual', options: c.usualMonths.map((m) => ({ value: String(m.id), label: m.text })), value: String(said.usual || c.usual), placeholder: null }), className: NO_CLEAR, hint: 'From this month on, a year with no collection yet says so.' }));
    const yearBox = f ? h('div', {}, field({ label: 'From the Year *', control: selectInput({ name: 'fromYear', options: said.years.map((y) => ({ value: String(y), label: String(y) })), value: String(said.from), placeholder: null }), className: NO_CLEAR, hint: 'The years before it stay as they were.' })) : null;
    const form = h('form', { className: 'grid grid-cols-2 gap-4 phone:grid-cols-1', novalidate: true, autocomplete: 'off' }, [
      f ? facts([['Code', f.code]]) : field({ label: 'Code *', control: textInput({ name: 'code', maxlength: 3, className: 'uppercase' }), hint: 'Three letters. It never changes.' }),
      field({ label: 'Description *', control: textInput({ name: 'name', value: f ? f.name : '', maxlength: 100 }) }),
      f ? null : field({ label: 'Processing Month and Year *', control: selectInput({ name: 'start', options: monthOptions(c.months), value: c.thisMonth, placeholder: null }), className: NO_CLEAR, hint: 'It cannot be changed afterwards.' }),
      ...FIELDS.map(([key, label, kind]) => field({ label, control: selectInput({ name: key, options: options(kind, key), value: chosen[key] || '' }), hint: key === 'contribution' ? 'The members’ contribution account. Leave this and the loan account empty for a fund with no members’ accounts, such as a school’s.' : '' })),
      field({ label: 'Who Is Due', control: selectInput({ name: 'who', options: c.who.map((w) => ({ value: w.id, label: w.text })), value: f ? f.who : 'everyone', placeholder: null }), className: NO_CLEAR, hint: 'For a fund that takes contributions. Those payroll sends are due from the first month it sends one for them.' }),
      field({ label: 'Contributions Are Collected', control: selectInput({ name: 'how', options: c.how.map((w) => ({ value: w.id, label: w.text })), value: said.how, placeholder: null }), className: NO_CLEAR, hint: 'Once a year: in whichever month the money comes, and nobody is missing before it does.' }),
      usualBox, yearBox,
    ]);
    const often = form.querySelector('[name="how"]');
    // the month only means something for a fund of once a year, and the year only when what stands is changed
    const show = () => {
      const year = often.value === 'year';
      usualBox.classList.toggle('hidden', !year);
      if (yearBox) yearBox.classList.toggle('hidden', !year && said.how === 'month');
    };
    form.addEventListener('change', show);
    show();
    formDialog({
      title: f ? 'Edit Fund Type' : 'Create Fund Type', size: 'lg', form,
      save: async (values) => { const { data } = f ? await api.put(`${base}/${f.id}`, values) : await api.post(base, values); await reloadFunds(); return `${data.name} saved.`; },
    });
  }

  async function rateForm(f) {
    const c = await read(`${base}/choices`);
    if (!c) return;
    const form = h('form', { className: 'grid gap-4', novalidate: true, autocomplete: 'off' }, [
      field({ label: 'From *', control: selectInput({ name: 'from', options: monthOptions(c.months), value: f.period, placeholder: null }), className: NO_CLEAR }),
      field({ label: 'Interest *', control: textInput({ name: 'interest', maxlength: 100 }) }),
      field({ label: 'Rate % a Year *', control: textInput({ name: 'rate', inputmode: 'decimal', maxlength: 8 }) }),
    ]);
    formDialog({ title: `Add Rate, ${f.name}`, size: 'sm', form, save: async (values) => { await api.post(`${base}/${f.id}/rates`, values); return 'Rate added.'; }, after: () => openFund(f.id) });
  }

  function formDialog({ title, size, form, save, after = () => {} }) {
    const dlg = openDialog({ title, size, body: form, initialFocus: '[name="code"], [name="name"], [name="interest"]' });
    const go = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: () => submit() });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(form);
      const names = ['code', 'name', 'start', 'from', 'interest', 'rate', 'who', 'how', 'usual', 'fromYear', ...FIELDS.map(([key]) => key)];
      const values = Object.fromEntries(names.map((n) => [n, form.querySelector(`[name="${n}"]`)]).filter(([, el]) => el).map(([n, el]) => [n, el.value]));
      const { done, error } = await attempt(go, () => save(values));
      if (error) { if (error.fields) setFieldErrors(form, error.fields); return; }
      dlg.close();
      toast(done);
      lv.reload();
      after();
    }
  }
}
