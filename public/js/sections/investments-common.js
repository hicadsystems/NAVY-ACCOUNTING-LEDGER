/*
 * What the pages of the Investment Register share: the pills, the way to one investment, and the boxes its forms are made of.
 */
import { api } from '../core/api.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate, parseDisplayDate, wireDateField } from '../core/dates.js';
import { navigate } from '../core/router.js';
import { cx, h } from '../ui/html.js';
import { field, selectInput, textInput } from '../ui/field.js';
import { pill } from '../ui/pill.js';
import { changeFund, getFund } from '../shell/fund.js';
import { NO_CLEAR, encode, plural } from './accounts-common.js';

export const SCREEN = 'investments.register';
export const BASE = '/api/investments';

const TONE = { waiting: 'warning', soon: 'warning', past: 'error', rejected: 'error', running: 'success', held: 'success', reversed: 'info' };
export const standingPill = ({ key, label }) => pill(label, TONE[key] || 'neutral');

/** Opens an investment; one of another fund is opened in that fund. */
export async function openInvestment({ id, fundId }) {
  if (fundId && fundId !== getFund().id) await changeFund(fundId, { stay: true });
  if (!fundId || fundId === getFund().id) navigate(`investments/${id}`);
}

/** "12/03/2027 (14 days)", "(3 days past)". */
export function dueText({ due, daysLeft }) {
  if (!due) return '';
  if (daysLeft === null) return formatDisplayDate(due);
  return `${formatDisplayDate(due)} (${daysLeft < 0 ? `${plural(-daysLeft, 'day')} past` : daysLeft === 0 ? 'today' : plural(daysLeft, 'day')})`;
}

/** 5000 as '5,000'. */
export const units = (n) => String(n ?? '').replace(/\B(?=(\d{3})+$)/g, ',');

// ---- the boxes ----

export const text = (name, label, value = '', { optional = false, hint = '', max = 200, ...attrs } = {}) => field({ label: optional ? label : `${label} *`, optional, hint, control: textInput({ name, value, maxlength: max, autocomplete: 'off', ...attrs }) });
export const money = (name, label, value = '', more = {}) => text(name, `${label} (₦)`, value, { max: 26, inputmode: 'decimal', placeholder: '0.00', ...more });
export const date = (name, label, value = '', { hint = '' } = {}) => field({ label: `${label} *`, hint, control: wireDateField(textInput({ name, value: value ? formatDisplayDate(value) : '', placeholder: 'dd/mm/yyyy', inputmode: 'numeric', autocomplete: 'off' })) });
export const pick = (name, label, options, value = '', { optional = false, always = false, hint = '', className = '' } = {}) => field({ label: optional ? label : `${label} *`, optional, hint, className: cx(always && NO_CLEAR, className), control: selectInput({ name, options, value, placeholder: always ? null : '-- Select --' }) });

export const bankAccountBox = (start, label) => pick('bankAccountId', label, start.bankAccounts.map((a) => ({ value: String(a.id), label: `${a.code} · ${a.name}` })), start.bankAccounts[0] ? String(start.bankAccounts[0].id) : '', { always: true, className: 'desk:col-span-2' });

/** What a form holds by name; a date as the server takes it, and as it was typed when it is not one, so that the server names it. */
export function valuesOf(form, dates) {
  const out = {};
  form.querySelectorAll('input[name], select[name]').forEach((el) => {
    const typed = el.value.trim();
    out[el.name] = dates.includes(el.name) ? parseDisplayDate(typed) ?? typed : typed;
  });
  return out;
}

/**
 * Simple interest of a 365-day year under the boxes it is worked out from, as they are typed. It is for comparison: the
 * server works it out, and nothing keeps or posts it. read() -> { amount, rate, from, to }.
 */
export function comparison(form, read) {
  const el = h('p', { className: 'text-xs text-muted-foreground empty:hidden', 'aria-live': 'polite', dataset: { compare: '' } });
  let timer = null;
  let asked = 0;
  async function refresh() {
    const mine = asked += 1;
    const v = read();
    if (!v.amount || !v.rate || !v.from || !v.to) { el.textContent = ''; return; }
    let r;
    try { r = (await api.get(`${BASE}/compare?${encode(v)}`)).data; } catch (_) { r = { interest: null }; }
    if (mine === asked) el.textContent = r.interest === null ? '' : `For comparison only: ${v.rate}% simple interest for ${plural(r.days, 'day')} of a 365-day year is ${formatMoney(r.interest)}. Nothing posts it.`;
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 250); };
  form.addEventListener('input', soon);
  form.addEventListener('change', soon);
  refresh();
  return el;
}
