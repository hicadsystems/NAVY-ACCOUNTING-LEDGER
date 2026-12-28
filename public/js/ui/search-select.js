/*
 * search-select: a box to find one of very many (an account, later a member): type part of its number or name and
 * choose from ten matches at a time, asked of the server.
 *
 *   const pick = searchSelect({ name, search, value, label, placeholder, onPick })
 *     search(q)    async => { rows: [{ id, title, sub }], more: bool }
 *     value        { id, title } chosen already, or null
 *     onPick(row)  a row was chosen, or null when the text was changed and nothing is chosen
 *   pick.el   pick.value() -> { id, title } or null   pick.set(row)
 *
 * Arrow keys and Enter choose; Esc closes the list and puts back what was chosen. The list is laid over the page, so a
 * dialog never cuts it off, and it follows the box for as long as it is open: a dialog still sliding into place moves
 * the box without a scroll or a resize to tell of it. Same on a phone, with taller rows.
 */
import { cx, h } from './html.js';
import { INPUT } from './classes.js';

const WAIT_MS = 200;
let seq = 0;

export function searchSelect({ name = '', search, value = null, label = '', placeholder = '', onPick = () => {}, minimum = 2 } = {}) {
  seq += 1;
  const listId = `pick-${seq}`;
  let chosen = value;
  let rows = [];
  let at = -1;
  let asked = 0;
  let timer = null;

  const input = h('input', {
    type: 'text', name, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': listId, 'aria-autocomplete': 'list', 'aria-label': label || undefined, autocomplete: 'off', spellcheck: 'false', placeholder,
    className: cx(INPUT, 'text-ellipsis'),
  });
  input.value = chosen ? chosen.title : '';
  const el = h('div', { className: 'relative min-w-0', dataset: { pick: '' } }, input);
  const list = h('div', { id: listId, role: 'listbox', 'aria-label': label || 'Matches', className: 'fixed z-[60] max-h-64 overflow-y-auto rounded-card border border-border bg-popover p-1 text-popover-foreground shadow-pop' });

  const note = (text) => h('div', { className: 'px-3 py-2 text-xs text-muted-foreground', text });
  let placed = '';
  let frame = 0;
  /** Lays the list at the box; does nothing while the box and the window are where they were. */
  function place() {
    const r = input.getBoundingClientRect();
    const now = [r.left, r.top, r.width, r.height, window.innerWidth, window.innerHeight].join();
    if (now === placed) return;
    placed = now;
    const width = Math.min(Math.max(r.width, 288), window.innerWidth - 16);
    const below = window.innerHeight - r.bottom - 12;
    list.style.width = `${width}px`;
    list.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
    const up = below < 160 && r.top > below;
    list.style.maxHeight = `${Math.min(256, (up ? r.top : below) - 4)}px`;
    list.style.top = up ? 'auto' : `${r.bottom + 4}px`;
    list.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : 'auto';
  }
  const outside = (e) => { if (!el.contains(e.target) && !list.contains(e.target)) close(); };
  function follow() {
    if (!input.isConnected) { close(); return; }
    place();
    frame = requestAnimationFrame(follow);
  }
  function open(content) {
    list.replaceChildren(...content);
    if (!list.isConnected) {
      document.body.appendChild(list);
      input.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', outside, true);
      placed = '';
      follow();
    }
  }
  /** Closes the list; the box shows what is chosen, never text that chose nothing. */
  function close() {
    clearTimeout(timer);
    asked += 1;
    at = -1;
    input.value = chosen ? chosen.title : '';
    input.title = input.value;
    input.removeAttribute('aria-activedescendant');
    if (!list.isConnected) return;
    list.remove();
    input.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    cancelAnimationFrame(frame);
  }
  function choose(row) {
    chosen = { id: row.id, title: row.title };
    close();
    onPick(row);
  }
  function mark(i) {
    const options = list.querySelectorAll('[role="option"]');
    at = options.length ? (i + options.length) % options.length : -1;
    options.forEach((o, n) => { o.setAttribute('aria-selected', String(n === at)); o.classList.toggle('bg-subtle', n === at); });
    if (at >= 0) { options[at].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', options[at].id); }
  }
  async function ask() {
    asked += 1;
    const mine = asked;
    const q = input.value.trim();
    if (q.length < minimum) { rows = []; open([note(`Type at least ${minimum} characters.`)]); return; }
    try {
      const res = await search(q);
      if (mine !== asked) return;
      rows = res.rows;
      open(rows.length
        ? [...rows.map((r, i) => h('button', { type: 'button', role: 'option', id: `${listId}-${i}`, 'aria-selected': 'false', tabindex: '-1', className: 'block w-full rounded-md px-3 py-2 text-left hover:bg-subtle phone:min-h-12', onClick: () => choose(r) }, [
          h('span', { className: 'block text-sm font-medium', text: r.title }), r.sub ? h('span', { className: 'block text-xs text-muted-foreground', text: r.sub }) : null,
        ])), res.more ? note('Only the first 10 are shown. Keep typing to narrow the list.') : null].filter(Boolean)
        : [note('Nothing matches.')]);
      mark(0);
    } catch (err) {
      if (mine === asked) { rows = []; open([note(err.message || 'Could not search.')]); }
    }
  }
  input.addEventListener('input', () => {
    if (chosen) { chosen = null; onPick(null); }
    rows = [];
    clearTimeout(timer);
    timer = setTimeout(ask, WAIT_MS);
  });
  input.addEventListener('focus', () => input.select());
  // a press on the list never takes the focus from the box, so a slow press does not lose the list before it is let go
  list.addEventListener('mousedown', (e) => e.preventDefault());
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input && !list.contains(document.activeElement)) close(); }, 150));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && list.isConnected) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.isConnected) mark(at + (e.key === 'ArrowDown' ? 1 : -1)); else ask(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list.isConnected && rows[at]) choose(rows[at]); }
    else if (e.key === 'Tab') close();
  });
  input.title = input.value;

  return {
    el,
    input,
    value: () => chosen,
    set(row) { chosen = row; close(); },
  };
}
