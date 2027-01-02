/*
 * access: what the signed-in person may open and do. The shell fills it from /api/auth/me
 * before the first page draws; every screen, menu and button asks it. A privilege is one
 * action on one screen: the screen id from core/nav.js and view, add, edit, delete or
 * approve. The server checks the same privileges on every route; hiding is for the person.
 *
 *   can(screen, action = 'view')   true when the person's role holds it
 *   pageAllowed(page)              a PAGES entry: may it be opened (page.action, default view; orScreen: another screen that opens it too)
 *   moduleVisible(m)               a module from AREAS: shown in the rail, More and search
 *   moduleHref(m)                  the first page of the module the person may open
 *   visibleTabs(m)                 the module's tabs the person may open
 *   inFund(module key)             true unless the module is of something the fund in view does not have (nav.js `needs`).
 *                                  The school's pages are the same whichever fund is in view, so somebody whose work is the school alone always has them
 *   setFundUses(uses)              what the fund in view has (/api/auth/me); shell/fund.js says so
 *   homeHref()                     the first page the person may open (Dashboard if allowed); one open to everyone is no home
 */
import { AREAS, PAGES, matchPattern } from './nav.js';

let granted = {};
let uses = null; // not known yet: nothing is hidden

export function setFundUses(list) {
  uses = Array.isArray(list) ? list : null;
}

export function setAccess({ privileges = {} } = {}) {
  granted = privileges || {};
}

export function can(screen, action = 'view') {
  return Array.isArray(granted[screen]) && granted[screen].includes(action);
}

export function pageAllowed(page) {
  if (!page) return false;
  if (page.open) return true;
  return can(page.screen, page.action || 'view') || (Boolean(page.orScreen) && can(page.orScreen));
}

const pageFor = (route) => PAGES.find((p) => matchPattern(p.pattern, route)) || null;

export function visibleTabs(m) {
  return (m.tabs || []).filter((t) => pageAllowed(pageFor(t.route)));
}

const suits = (m) => !uses || !m.needs || m.needs.some((n) => uses.includes(n));

export function inFund(key) {
  const all = AREAS.flatMap((a) => a.modules);
  const m = all.find((x) => x.key === key);
  return !m || suits(m) || (m.needs.includes('school') && !all.some((x) => x.needs && !x.needs.includes('school') && allowed(x)));
}

export function moduleVisible(m) {
  return allowed(m) && inFund(m.key);
}

function allowed(m) {
  if (m.tabs && m.tabs.length) return visibleTabs(m).length > 0;
  return pageAllowed(pageFor(m.href));
}

export function moduleHref(m) {
  if (m.tabs && m.tabs.length) {
    if (pageAllowed(pageFor(m.href))) return m.href;
    const first = visibleTabs(m)[0];
    return first ? first.route : m.href;
  }
  return m.href;
}

export function homeHref() {
  for (const area of AREAS) {
    for (const m of area.modules) {
      if (moduleVisible(m) && !(pageFor(m.href) || {}).open) return moduleHref(m);
    }
  }
  return null;
}
