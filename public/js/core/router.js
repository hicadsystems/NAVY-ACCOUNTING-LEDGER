/*
 * router: hash routes (#tables/states). Shows "Loading" in the outlet and
 * runs the route's mount function, which draws the screen (with the kit in
 * js/ui) into the outlet; a mount may return a cleanup function (or a promise
 * of one), run before the next page.
 *
 *   startRouter({ routes, outlet, onRouteActivated })
 *     routes            [{ pattern, mount(outlet, { params, query, route }) }] (patterns as in core/nav.js PAGES)
 *     onRouteActivated(route, params, query, path)   before the page draws (the shell redraws its chrome)
 *   navigate('#tables/states')   goes there (draws the page again if already there)
 *   navigate(hash, intent)       and hands the page `intent` once, as ctx.intent: the tab or dialog it was asked for
 *   navigate(hash, intent, { asked: true })   the person was asked already about what is unfinished
 *   redraw()                     draws the page in view again, and asks nothing
 *
 * When the page has something unfinished (core/unfinished.js), a link, navigate() and the browser's Back and Forward ask
 * first (ui/leave.js); the page and its address stay as they are until the person says to leave.
 */
import { clear, el } from './dom.js';
import { matchPattern, parseHash } from './nav.js';
import { icon } from './icons.js';
import { unfinished } from './unfinished.js';

let activeCleanup = null;
let routeTable = [];
let pending = null; // the intent of the move being made

function matchRoute(hash) {
  const { path, query } = parseHash(hash);
  for (const route of routeTable) {
    const params = matchPattern(route.pattern, path);
    if (params) return { route, params, query, rawPath: path };
  }
  return null;
}

let passing = null; // the address a move already allowed goes to
let asking = false;

const isUnfinished = () => { const now = unfinished(); return now.typed || now.saving || now.file; };

/** Asks about what is unfinished, then goes on. Only one question at a time. */
async function askFirst(go) {
  if (asking) return;
  asking = true;
  try {
    const { mayLeave } = await import('../ui/leave.js');
    if (!(await mayLeave({ label: 'Leave This Page', icon: 'log-out' }))) return;
  } finally { asking = false; }
  go();
}

function go(target, intent) {
  pending = intent;
  if (window.location.hash === target) { redraw(); return; }
  passing = target;
  window.location.hash = target;
}

export function redraw() { window.dispatchEvent(new HashChangeEvent('hashchange')); }

export function navigate(hash, intent = null, { asked = false } = {}) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (!asked && isUnfinished()) askFirst(() => go(target, intent));
  else go(target, intent);
}

/** A link that nothing on the page has taken care of. A new tab or window leaves nothing. */
function onLink(e) {
  const a = e.target instanceof Element && e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self')) return;
  const target = a.getAttribute('href');
  if (target === window.location.hash || !isUnfinished()) return;
  e.preventDefault();
  askFirst(() => go(target, null));
}

/** Back, Forward or an address typed in: the browser has moved already, so the address is put back while the person is asked. */
function heldBack(e) {
  const target = e && e.newURL ? new URL(e.newURL).hash : window.location.hash; // of this move: the next may have begun
  const allowed = passing !== null && passing === target;
  passing = null;
  if (allowed || !e || !e.oldURL || e.oldURL === e.newURL || !isUnfinished()) return false;
  window.history.pushState(null, '', e.oldURL);
  askFirst(() => { passing = target; window.history.back(); });
  return true;
}

export function startRouter({ routes, outlet, onRouteActivated }) {
  routeTable = routes;
  let navCounter = 0;

  async function resolveCurrentHash(e) {
    if (heldBack(e)) return;
    const token = ++navCounter;
    const intent = pending;
    pending = null;
    const match = matchRoute(window.location.hash);
    if (!match) {
      window.location.replace('#dashboard');
      return;
    }

    if (typeof activeCleanup === 'function') {
      try { activeCleanup(); } catch (_) { /* a page's cleanup must not stop the next page */ }
      activeCleanup = null;
    }

    const { route, params, query, rawPath } = match;
    if (typeof onRouteActivated === 'function') onRouteActivated(route, params, query, rawPath);

    // each visit draws into its own box, so a page still loading when it is left draws nowhere
    const page = el('div', {}, el('div', { className: 'flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground' }, [icon('loader-circle', 'icon animate-spin'), 'Loading']));
    clear(outlet);
    outlet.appendChild(page);

    try {
      const ctx = { params, query, route, intent };
      const cleanup = route.mount ? await route.mount(page, ctx) : null;
      if (typeof cleanup !== 'function') return;
      // a page left before it finished drawing cleans up at once
      if (token === navCounter) activeCleanup = cleanup;
      else cleanup();
    } catch (err) {
      if (token !== navCounter) return;
      page.replaceChildren(el('div', { className: 'rounded-card border border-error/30 bg-error-soft p-5 text-sm text-error' }, [
        el('p', { className: 'mb-1 font-semibold', text: 'Unable to Load This Page' }),
        el('p', { text: err.message || 'Unexpected error.' }),
      ]));
    }
  }

  window.addEventListener('click', onLink);
  window.addEventListener('hashchange', resolveCurrentHash);
  resolveCurrentHash();
}
