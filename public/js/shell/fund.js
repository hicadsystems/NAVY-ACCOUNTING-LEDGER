/*
 * fund: the fund in view. The session keeps it on the server; the shell fills it from /api/auth/me before the first
 * page draws, and every page about a fund is drawn again when it changes.
 *
 *   getFund()          { id, code, name, period: '202612' } or null       openMonth()   'December 2026'
 *   getFunds()         every fund the person may work in, the same way
 *   setFunds({ fund, funds })      onFundChange(fn)
 *   reloadFunds()      asks the server again (a month was closed, a fund was added)
 *   changeFund(id, { stay })   works in another fund: asks first when something on the page is unfinished, says so over the whole
 *                      page while it changes, then opens the first page (the dashboard). `stay` draws the page in view for the
 *                      new fund instead: a page whose own filter is the fund. Answers false when the fund did not change
 *   renderFund()       the pill in the desktop top bar, with a menu of the funds
 *   fundTitle(text)    the phone header's title with the fund under it: a tap opens Change Fund
 */
import { api, setPageFund, setFundChangedHandler } from '../core/api.js';
import { homeHref, setFundUses } from '../core/access.js';
import { monthLabel } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import { letGo } from '../core/unfinished.js';
import { cx, h } from '../ui/html.js';
import { openDialog } from '../ui/dialog.js';
import { button } from '../ui/button.js';
import { mayLeave } from '../ui/leave.js';
import { toast } from '../ui/toast.js';

let fund = null;
let funds = [];
const listeners = new Set();

export const getFund = () => fund;
export const getFunds = () => funds;
export const openMonth = () => (fund ? monthLabel(fund.period) : '');

export function setFunds(next) {
  fund = next.fund || null;
  funds = next.funds || [];
  setPageFund(fund && fund.id);
  setFundUses(fund && (funds.find((f) => f.id === fund.id) || {}).uses);
}

export function onFundChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function changed() {
  renderFund();
  listeners.forEach((fn) => fn(fund));
}

export async function reloadFunds() {
  const { data } = await api.get('/api/auth/me');
  setFunds({ fund: data.fund, funds: data.funds });
  changed();
}

// long enough to be read; the server is mostly quicker
const SHOWN_MS = 900;
const DONE_MS = 800;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let changing = false;

/** Over the whole page while the fund changes: nothing behind it can be pressed or typed in. */
function curtain(name) {
  const mark = h('span', { className: 'flex h-12 w-12 items-center justify-center rounded-full bg-brand/10 text-brand' }, icon('loader-circle', 'icon h-6 w-6 animate-spin'));
  const title = h('p', { className: 'text-base font-semibold', text: `Changing to ${name}` });
  const sub = h('p', { className: 'text-sm text-muted-foreground', text: 'Please wait.' });
  const el = h('div', { role: 'status', tabindex: '-1', dataset: { changingFund: '' }, className: 'fixed inset-0 z-[70] flex items-center justify-center bg-scrim p-6 outline-none backdrop-blur-sm' },
    h('div', { className: 'flex w-full max-w-xs flex-col items-center gap-3 rounded-dialog bg-background px-6 py-8 text-center text-foreground shadow-pop desk:animate-rise' }, [mark, title, sub]));
  const others = [...document.body.children].filter((n) => !n.inert);
  document.body.appendChild(el);
  others.forEach((n) => { n.inert = true; });
  el.focus();
  return {
    done() {
      mark.className = 'flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success';
      mark.replaceChildren(icon('check', 'icon h-6 w-6'));
      title.textContent = `Now working in ${fund.name}`;
      sub.textContent = `Open month: ${openMonth()}`;
    },
    end() { others.forEach((n) => { n.inert = false; }); el.remove(); },
  };
}

export async function changeFund(id, { stay = false } = {}) {
  if (changing) return false;
  changing = true;
  let over = null;
  try {
    if (!(await mayLeave({ label: 'Change Fund Anyway' }))) return false;
    over = curtain((funds.find((f) => f.id === id) || { name: 'the fund' }).name);
    const [{ data }] = await Promise.all([api.put('/api/auth/fund', { fundId: id }).then(() => api.get('/api/auth/me')), wait(SHOWN_MS)]);
    setFunds({ fund: data.fund, funds: data.funds });
    over.done();
    const home = homeHref();
    if (stay || !home) changed();
    else { renderFund(); navigate(home, null, { asked: true }); } // the next page draws behind it
    await wait(DONE_MS);
    return true;
  } catch (err) {
    toast(err.message || 'Could not change the fund.', 'error');
    return false;
  } finally {
    if (over) over.end();
    changing = false;
  }
}

// a page drawn for one fund while the session is in another: nothing on it may be sent
let telling = false;
setFundChangedHandler((message) => {
  if (telling || changing) return;
  telling = true;
  const dlg = openDialog({ title: 'The Fund Has Changed', size: 'sm', body: h('p', { className: 'text-sm leading-relaxed', text: message }), onClose: () => { letGo(); window.location.reload(); } });
  dlg.setFooter([button({ label: 'Load the Page Again', icon: 'refresh-cw', variant: 'primary', onClick: () => dlg.close() })]);
});

const items = (done) => funds.map((f) => h('button', {
  type: 'button',
  role: 'menuitemradio',
  'aria-checked': String(!!fund && f.id === fund.id),
  className: 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-subtle focus-visible:bg-subtle phone:min-h-tap',
  onClick: () => { done(); if (!fund || f.id !== fund.id) changeFund(f.id); },
}, [
  h('span', { className: 'flex h-5 w-5 flex-none items-center justify-center' }, fund && f.id === fund.id ? icon('check', 'icon text-brand') : null),
  h('span', { className: 'min-w-0 flex-1' }, [
    h('b', { className: 'block truncate font-semibold', text: f.name }),
    h('span', { className: 'block text-xs text-muted-foreground', text: `Open month: ${monthLabel(f.period)}` }),
  ]),
]));

export function openFundSheet() {
  const dlg = openDialog({ title: 'Change Fund', size: 'sm' });
  dlg.setBody([h('p', { className: 'mb-2 text-sm text-muted-foreground', text: 'You work in one fund at a time.' }), h('div', { role: 'menu' }, items(() => dlg.close()))]);
}

let closeMenu = null;
export function renderFund() {
  const box = document.getElementById('fund-box');
  if (!box) return;
  if (closeMenu) closeMenu();
  if (!fund) { box.replaceChildren(); return; }
  const menu = h('div', { role: 'menu', 'aria-label': 'Funds', className: 'absolute left-0 top-full z-40 mt-1 hidden max-h-[70vh] w-72 overflow-y-auto rounded-card border border-border/70 bg-popover p-1 text-popover-foreground shadow-pop' });
  const pill = h('button', {
    type: 'button',
    'aria-haspopup': 'menu',
    'aria-expanded': 'false',
    'aria-label': `Fund: ${fund.name}. Open month ${openMonth()}. Change fund`,
    className: 'flex h-9 max-w-full items-center gap-2 whitespace-nowrap rounded-full border border-brand/30 bg-brand/10 pl-3 pr-2 text-sm hover:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15',
  }, [
    icon('database', 'icon flex-none text-brand'),
    h('b', { className: 'max-w-[16rem] truncate font-semibold', text: fund.name }),
    h('span', { className: 'text-muted-foreground', text: `Open: ${openMonth()}` }),
    icon('chevron-down', 'icon flex-none text-muted-foreground'),
  ]);
  const wrap = h('div', { className: 'relative' }, [pill, menu]);
  const close = () => {
    menu.classList.add('hidden');
    pill.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys, true);
    closeMenu = null;
  };
  function outside(e) { if (!wrap.contains(e.target)) close(); }
  function keys(e) {
    const all = [...menu.children];
    const i = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); pill.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (all[i + 1] || all[0]).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (all[i - 1] || all[all.length - 1]).focus(); }
    else if (e.key === 'Tab') close();
  }
  pill.addEventListener('click', () => {
    if (closeMenu) { close(); return; }
    menu.replaceChildren(...items(close));
    menu.classList.remove('hidden');
    pill.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', keys, true);
    closeMenu = close;
    (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild).focus();
  });
  box.replaceChildren(wrap);
}

export function fundTitle(text) {
  const title = h('span', { id: 'phone-title', className: cx('truncate text-base font-semibold', fund ? 'w-full leading-tight' : 'min-w-0 flex-1 px-1'), text });
  if (!fund) return title;
  return h('button', { type: 'button', className: 'flex min-h-tap min-w-0 flex-1 flex-col items-start justify-center px-1 text-left', 'aria-label': 'Change Fund', onClick: openFundSheet }, [
    title,
    h('span', { className: 'flex w-full items-center gap-1 text-2xs text-sidebar-muted' }, [h('span', { className: 'truncate', text: `${fund.name} · ${openMonth()}` }), icon('chevron-down', 'icon h-3 w-3 flex-none')]),
  ]);
}
