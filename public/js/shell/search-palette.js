/*
 * search palette (Ctrl K, Cmd K on a Mac; the top bar's and the phone
 * header's search buttons). Finds screens (from core/nav.js), the old
 * system's names for them and its jobs (shell/old-names.js), and the User
 * Guide. Arrow keys move, Enter opens, Esc closes.
 *
 * Desktop: a dialog near the top of the window. Phones: full screen.
 *
 *   openPalette()   (registered with core/search.js setSearchHandler by the shell)
 */
import { AREAS, PAGES, findModule, matchPattern } from '../core/nav.js';
import { can, moduleVisible, moduleHref, pageAllowed, visibleTabs } from '../core/access.js';
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import { h, cx, fill } from '../ui/html.js';
import { emptyState } from '../ui/empty-state.js';
import { OLD_JOBS, searchKey } from './old-names.js';

// the screens the person may open (core/access.js), under the names the menu shows
function screens() {
  const out = [];
  AREAS.forEach((area) => area.modules.filter(moduleVisible).forEach((m) => {
    if (m.tabs && m.tabs.length) {
      visibleTabs(m).forEach((t) => out.push({ label: `${m.label} · ${t.label}`, href: t.route, icon: t.icon || m.icon }));
    } else {
      out.push({ label: m.label, href: moduleHref(m), icon: m.icon });
    }
  }));
  // the guide is for everyone
  out.push({ label: 'User Guide', also: ['help', 'manual', 'how to', 'instructions'], href: 'guide', icon: 'book-open' });
  return out;
}

// the old system's jobs the person may do (shell/old-names.js). A module's name is the menu's
function jobs() {
  const out = [];
  OLD_JOBS.forEach(([key, name, route, how]) => {
    if (!pageAllowed(PAGES.find((p) => matchPattern(p.pattern, route))) || (how.may && !can(...how.may))) return;
    const m = findModule(key);
    if (!moduleVisible(m)) return;
    out.push({ label: `${m.label} · ${name}`, also: how.also, href: route, intent: how.intent, icon: m.icon });
  });
  return out;
}

/**
 * What a search shows, the best first and one line for each name: the page the menu calls exactly that, before a tab of
 * the same name (Reports is a page, and a tab of Loan Processing); the job or screen of exactly that name, then
 * of exactly that other name, then names that begin with it, hold it, or have it among their other names.
 */
function found(all, typed) {
  const q = searchKey(typed);
  const rank = ({ label, also = [] }) => {
    const name = searchKey(label.split(' · ').pop());
    if (name === q) return searchKey(label) === q ? -1 : 0;
    if (also.some((x) => searchKey(x) === q)) return 1;
    if (name.startsWith(q)) return 2;
    if (searchKey(label).includes(q)) return 3;
    return also.some((x) => searchKey(x).includes(q)) ? 4 : 9;
  };
  const seen = new Set();
  return all.map((x) => [rank(x), x]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, x]) => x)
    .filter(({ label }) => !seen.has(searchKey(label)) && seen.add(searchKey(label)));
}

let open = null;

export function openPalette() {
  if (open) { open.input.focus(); return; }
  const shown = screens();
  const all = [...jobs(), ...shown];
  let items = [];
  let at = 0;
  const lastFocus = document.activeElement;

  const input = h('input', {
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'Search screens',
    'aria-label': 'Search screens',
    role: 'combobox',
    'aria-expanded': 'true',
    'aria-controls': 'palette-results',
    className: 'h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground',
  });
  const results = h('div', { id: 'palette-results', role: 'listbox', className: 'min-h-0 flex-1 overflow-y-auto p-2' });
  const closeBtn = h('button', { type: 'button', className: 'inline-flex h-tap w-tap items-center justify-center text-muted-foreground desk:hidden', 'aria-label': 'Close' }, icon('x', 'icon h-5 w-5'));
  const panel = h('div', {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Search',
    className: 'pointer-events-auto flex max-h-full w-full flex-col overflow-hidden bg-popover text-popover-foreground shadow-pop desk:max-w-xl desk:rounded-dialog phone:h-full',
  }, [
    h('div', { className: 'flex flex-none items-center gap-2 border-b border-border px-4' }, [
      icon('search', 'icon h-5 w-5 text-muted-foreground'),
      input,
      closeBtn,
      h('kbd', { className: 'rounded border border-border px-1.5 py-0.5 text-2xs font-semibold text-muted-foreground phone:hidden', text: 'Esc' }),
    ]),
    results,
  ]);
  const scrim = h('div', { className: 'absolute inset-0 bg-scrim backdrop-blur-sm' });
  const overlay = h('div', { className: 'fixed inset-0 z-[60]' }, [
    scrim,
    h('div', { className: 'pointer-events-none absolute inset-0 flex justify-center desk:items-start desk:p-6 desk:pt-24' }, panel),
  ]);

  function close() {
    if (!open) return;
    open = null;
    overlay.remove();
    document.querySelectorAll('[data-shell]').forEach((n) => { n.inert = false; });
    document.removeEventListener('keydown', onKey, true);
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  }

  function activate(item) {
    if (!item) return;
    close();
    navigate(`#${item.href}`, item.intent);
  }

  function draw() {
    const q = searchKey(input.value);
    // with nothing typed, the first screens; with something typed, the old system's names are searched too
    items = q ? found(all, q).slice(0, 8) : shown.slice(0, 6);
    at = Math.max(0, Math.min(at, items.length - 1));
    if (!items.length) {
      fill(results, emptyState({ icon: 'search', title: 'Nothing Matches', text: 'Try the name of a screen or of a job.' }));
      input.removeAttribute('aria-activedescendant');
      return;
    }
    fill(results, h('div', { role: 'group', 'aria-label': 'Screens' }, [
      h('div', { className: 'px-2 pb-1 pt-2 text-2xs font-semibold uppercase tracking-widest text-muted-foreground', text: 'Screens' }),
      ...items.map((it, i) => {
        const on = i === at;
        return h('a', {
          id: `palette-item-${i}`,
          href: `#${it.href}`,
          role: 'option',
          'aria-selected': String(on),
          className: cx('flex items-center gap-3 rounded-ctl px-2 py-2 text-sm', on ? 'bg-secondary/10' : 'hover:bg-subtle'),
          onClick: (e) => { e.preventDefault(); activate(it); },
          onMousemove: () => { if (at !== i) { at = i; paintActive(); } },
        }, [
          h('span', { className: 'flex h-8 w-8 flex-none items-center justify-center rounded-ctl bg-muted text-muted-foreground' }, icon(it.icon)),
          h('span', { className: 'min-w-0 flex-1' }, h('b', { className: 'block truncate font-medium', text: it.label })),
          h('span', { className: cx('text-muted-foreground', !on && 'invisible'), dataset: { arrow: '' } }, icon('chevron-right')),
        ]);
      }),
    ]));
    paintActive();
  }

  function paintActive() {
    results.querySelectorAll('[role="option"]').forEach((a, i) => {
      const on = i === at;
      a.setAttribute('aria-selected', String(on));
      a.classList.toggle('bg-secondary/10', on);
      a.classList.toggle('hover:bg-subtle', !on);
      const arrow = a.querySelector('[data-arrow]');
      if (arrow) arrow.classList.toggle('invisible', !on);
      if (on) { a.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', a.id); }
    });
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { at = (at + 1) % items.length; paintActive(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { at = (at - 1 + items.length) % items.length; paintActive(); } }
    else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); activate(items[at]); }
    else if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
  }

  input.addEventListener('input', () => {
    at = 0;
    draw();
  });
  scrim.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);

  document.body.appendChild(overlay);
  document.querySelectorAll('[data-shell]').forEach((n) => { n.inert = true; });
  open = { input, close };
  // focus at once, so keys typed straight after Ctrl K land in the box
  input.focus();
  draw();
}

export function closePalette() {
  if (open) open.close();
}
