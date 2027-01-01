/*
 * What the pages of Navip share: the way to a member's record, the member box that finds one, the schedule worked out step by step,
 * and the form of a record's dates, batch and bank. Nothing here moves money: a record needs no approval.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, parseDisplayDate, wireDateField } from '../core/dates.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field, setFieldErrors, textInput } from '../ui/field.js';
import { toast } from '../ui/toast.js';
import { attempt, note } from './accounts-common.js';
import { pick, text } from './investments-common.js';
import { memberSelect } from './members-common.js';
import { dueBand, workingView } from './claims-common.js';

export const SCREEN = 'navip.records';
export const BASE = '/api/claims/navip';

export const openNavip = (memberId) => navigate(`navip/${memberId}`);

/** The member box asks /api/members/options, which only these may ask. */
const SEARCHERS = ['members.register', 'members.refresh', 'admin.users', 'loans.register'];
export const maySearchMembers = () => SEARCHERS.some((s) => can(s));

/**
 * A dialog with the member box: the member chosen is read (GET /api/claims/navip/:member), then then(record) runs.
 *   { title, text, label }
 */
export function chooseMember({ title, text: words, then }) {
  const who = memberSelect({
    name: 'memberId', label: 'Service Number',
    onPick: async (m) => {
      if (!m) return;
      let got;
      try { got = (await api.get(`${BASE}/${encodeURIComponent(m.id)}`)).data; } catch (err) { toast(err.message || 'Could not read the member.', 'error'); return; }
      dlg.close();
      then(got);
    },
  });
  const dlg = openDialog({
    title, size: 'md',
    body: h('div', { className: 'space-y-3' }, [field({ label: 'Service Number *', control: who.el }), h('p', { className: 'text-xs text-muted-foreground', text: words })]),
    initialFocus: who.el.querySelector('input'),
  });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() })]);
  return dlg;
}

// ---- the schedule ----

/** '12.0000' as '12', '12.5000' as '12.5': a rate as text, never a number. */
const percent = (rate) => (String(rate).includes('.') ? String(rate).replace(/0+$/, '').replace(/\.$/, '') : String(rate));
const held = (r) => `${formatDisplayDate(r.from)} to ${formatDisplayDate(r.to)}: ${r.months} ${r.months === 1 ? 'month' : 'months'} at ${formatMoney(r.each)}${r.yearly ? ' (the year’s amount over 12)' : ''}${r.none ? ', no amount in force' : ''}`;

/**
 * A record's schedule as the server worked it out ({ rows, sum, rate, addition, total, problem, none }), step by step in the claim
 * page's way: the premiums rank by rank, the addition, and what the schedule comes to.
 */
export function navipWorking(w) {
  const steps = w.rows.length ? [
    { title: 'Premiums, Rank by Rank', rows: w.rows.map((r) => [r.rank, r.value, held(r)]), label: 'Premiums', total: w.sum },
    { title: 'Addition', rows: w.rate === null ? [] : [[`${percent(w.rate)}% of the premiums, once`, w.addition, 'Half a kobo upwards']], label: 'Addition', total: w.addition, none: 'No addition is in force.' },
  ] : [];
  const view = workingView({
    steps, due: w.total, problem: w.problem, tenPercent: null, charge: null,
    notes: w.none ? ['For some months no amount of that rank was in force on Pay Per-Rank: those months add nothing.'] : [],
  });
  const band = view.querySelector && view.querySelector('[data-due]');
  if (band) band.replaceWith(dueBand(w.total, 'Schedule Amount'));
  return view;
}

/** A row of the list or the schedule that is not worked out at all: it says why, and has no figures. */
export const unworked = (r) => !!r.problem && r.total === '0.00';
/** The schedule in one line: its amount, or that it is not worked out. */
export const scheduleText = (r) => (unworked(r) ? 'Not worked out' : formatMoney(r.total));

// ---- the form ----

/**
 * The record of one member, new or changed: n is GET /api/claims/navip/:member. onSaved() runs once it is saved.
 * Every rank of the Rank table can be given a date; those up to the member's present rank are shown first.
 */
export function openNavipForm(n, onSaved = () => {}) {
  const m = n.member;
  const r = n.record;
  const dated = new Map((r ? r.ranks : []).map((x) => [String(x.rankId), x.from]));
  const present = n.ranks.findIndex((k) => k.id === m.rankId);
  const lastDated = n.ranks.reduce((at, k, i) => (dated.has(String(k.id)) ? i : at), -1);
  const shownTo = present < 0 ? n.ranks.length - 1 : Math.max(present, lastDated);
  const more = n.ranks.length - 1 - shownTo;
  const dateBox = (k) => field({
    label: k.id === m.rankId ? `${k.name} *` : k.name, optional: k.id !== m.rankId,
    control: wireDateField(textInput({ name: `rank-${k.id}`, value: dated.has(String(k.id)) ? formatDisplayDate(dated.get(String(k.id))) : '', placeholder: 'dd/mm/yyyy', inputmode: 'numeric', autocomplete: 'off' })),
  });
  const GRID = 'grid grid-cols-3 gap-3 phone:grid-cols-2';
  const first = h('div', { className: GRID, dataset: { ranks: '' } }, n.ranks.slice(0, shownTo + 1).map(dateBox));
  const rest = h('div', { className: `${GRID} hidden`, dataset: { ranksAbove: '' } }, n.ranks.slice(shownTo + 1).map(dateBox));
  const showAll = more > 0 ? h('button', { type: 'button', className: 'text-sm font-medium text-secondary underline-offset-2 hover:underline', text: `Show the ${more} ${more === 1 ? 'rank' : 'ranks'} above ${present < 0 ? 'these' : m.rank}`, onClick: () => reveal() }) : null;
  const said = h('div', { className: 'empty:hidden', 'aria-live': 'polite' });
  const bankOf = () => {
    if (r) return r.bankId ? String(r.bankId) : '';
    const b = n.banks.find((x) => m.bankCode && x.code === m.bankCode);
    return b ? String(b.id) : '';
  };
  const account = r ? r.accountNumber || '' : /^\d{10}$/.test(String(m.bankAccount || '')) ? m.bankAccount : '';
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    said,
    h('p', { className: 'text-sm text-muted-foreground', text: 'Rank/Rate/Title: the date each rank was given, as dd/mm/yyyy, in the order of the ranks. A rank never held is left empty.' }),
    m.joinedOn ? h('p', { className: 'text-xs text-muted-foreground', text: `Payroll’s employment date: ${formatDisplayDate(m.joinedOn)}. It is shown for comparison; nothing is refused by it.` }) : null,
    first, rest, showAll,
    h('div', { className: 'grid grid-cols-2 gap-3 phone:grid-cols-1' }, [
      text('batch', 'Batch', r ? r.batch : '', { max: 30, hint: 'Letters, digits, spaces and . / -' }),
      text('beneficiary', 'Beneficiary', r ? r.beneficiary : m.name, { max: 150 }),
      pick('bankId', 'Bank Name', n.banks.map((b) => ({ value: String(b.id), label: b.name })), bankOf(), { optional: true }),
      text('accountNumber', 'Account Number', account, { optional: true, max: 10, inputmode: 'numeric', hint: '10 digits' }),
    ]),
  ].filter(Boolean));
  const dlg = openDialog({ title: `${r ? 'Change Navip Record' : 'Create Navip Record'} · ${m.name}`, size: 'lg', body: el });
  const save = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: () => submit() });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), save]);
  el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  function reveal() {
    rest.classList.remove('hidden');
    if (showAll) showAll.remove();
  }
  function read() {
    const value = (name) => { const box = el.querySelector(`[name="${name}"]`); return box ? box.value.trim() : ''; };
    const dates = {};
    for (const k of n.ranks) {
      const typed = value(`rank-${k.id}`);
      if (typed) dates[k.id] = parseDisplayDate(typed) ?? typed; // not a date: the server names it
    }
    return { version: r ? r.version : null, batch: value('batch'), beneficiary: value('beneficiary'), bankId: value('bankId'), accountNumber: value('accountNumber'), dates };
  }
  async function submit() {
    clearFieldErrors(el);
    said.replaceChildren();
    const { error } = await attempt(save, () => api.put(`${BASE}/${encodeURIComponent(m.id)}`, read()));
    if (error) {
      const fields = error.fields || {};
      if (Object.keys(fields).some((k) => rest.querySelector(`[name="${k}"]`))) reveal();
      setFieldErrors(el, fields);
      const loose = Object.entries(fields).filter(([k]) => !el.querySelector(`[name="${k}"]`)).map(([, v]) => v);
      if (loose.length) said.replaceChildren(note(loose.join(' '), 'error'));
      return;
    }
    dlg.close();
    toast(r ? 'Navip record changed. What it was is kept in its history.' : 'Navip record saved.');
    onSaved();
  }
  return dlg;
}
