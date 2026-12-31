/*
 * app shell: the entry point of app.html. Checks the session and the person's privileges,
 * draws the chrome for each page (rail, top bar, module tabs, phone header, bottom bar) from
 * the navigation catalogue (core/nav.js), and hands each route to its screen: the page's
 * `view` in nav.js names the section file and the function that draws it, loaded when the
 * page opens. A page the person may not open shows the not-allowed state; the session lock
 * (shell/lock.js) covers everything while the session is locked. Ctrl K opens the search
 * palette and, on a desktop, Ctrl H the User Guide's mini panel (shell/guide-panel.js).
 */
import '../core/pwa.js';
import { api } from '../core/api.js';
import { PAGES, describe } from '../core/nav.js';
import { watchForms } from '../core/unfinished.js';
import { setAccess, pageAllowed, homeHref } from '../core/access.js';
import { openSearch, setSearchHandler } from '../core/search.js';
import { bindThemeButton } from '../core/theme.js';
import { startRouter } from '../core/router.js';
import { pageHeader } from '../ui/page-header.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { closeAllDialogs } from '../ui/dialog.js';
import { closeMenus } from '../ui/menu.js';
import { setUser, onUserChange } from '../shell/session.js';
import { startLock, isLocked } from '../shell/lock.js';
import { renderRail, isFolded, setFolded } from '../shell/rail.js';
import { renderModuleTabs } from '../shell/module-tabs.js';
import { renderPhone } from '../shell/phone.js';
import { openPalette, closePalette } from '../shell/search-palette.js';
import { toggleGuidePanel } from '../shell/guide-panel.js';
import { showGuideBack } from '../shell/guide-back.js';
import { setFunds, getFund, renderFund, onFundChange } from '../shell/fund.js';

let currentInfo = null;

/** The not-allowed state: the page exists, but the person's role does not include it. */
function mountNotAllowed(outlet) {
  const info = currentInfo;
  const home = homeHref();
  outlet.replaceChildren(pageHeader({ title: info ? info.title : 'Not Allowed' }), card({
    body: emptyState({
      icon: 'lock',
      title: 'You Do Not Have Access to This Page',
      text: 'Your role does not include this screen. Ask the administrator if you need it.',
      action: home ? button({ label: 'Go to My Start Page', icon: 'house', variant: 'outline', href: `#${home}` }) : null,
    }),
    padded: false,
  }));
}

/** A page about a fund, before there is one to work in. */
function mountNoFund(outlet) {
  const may = pageAllowed(PAGES.find((p) => p.pattern === 'accounts/funds'));
  outlet.replaceChildren(pageHeader({ title: currentInfo.title }), card({
    body: emptyState({
      icon: 'database',
      title: 'No Fund Yet',
      text: may ? 'Set up the chart of accounts’ first fund to start its books.' : 'The books start once a fund is set up. Ask the administrator.',
      action: may ? button({ label: 'Fund Type', icon: 'database', variant: 'primary', href: '#accounts/funds' }) : null,
    }),
    padded: false,
  }));
}

async function mountPage(page, outlet, ctx) {
  if (!pageAllowed(page)) {
    // the default address (#dashboard) goes to the person's first page instead
    const home = homeHref();
    if (page.pattern === 'dashboard' && home && home !== 'dashboard') {
      window.location.replace(`#${home}`);
      return null;
    }
    return mountNotAllowed(outlet);
  }
  if (page.fund && !getFund()) return mountNoFund(outlet);
  const { file, mount, props = {} } = page.view;
  const mod = await import(`./${file}`);
  if (typeof mod[mount] !== 'function') throw new Error(`${file} has no ${mount}().`);
  return mod[mount](outlet, { ...ctx, info: currentInfo, ...props });
}

function drawChrome(path) {
  const info = describe(path);
  currentInfo = info;
  closeMenus();
  closePalette();
  closeAllDialogs();
  renderRail(info);
  renderModuleTabs(info);
  renderPhone(info);
  showGuideBack(path);
  document.title = info ? `${info.title} · NAVY ACCOUNTING LEDGER` : 'NAVY ACCOUNTING LEDGER';
  const page = document.getElementById('page');
  if (page) page.scrollTop = 0;
}

function syncToggle() {
  const t = document.getElementById('rail-toggle');
  if (!t) return;
  const folded = isFolded();
  t.setAttribute('aria-expanded', String(!folded));
  t.setAttribute('aria-label', folded ? 'Unfold Menu' : 'Fold Menu');
}

function bindChrome() {
  bindThemeButton(document.getElementById('theme-toggle'));
  document.getElementById('rail-toggle')?.addEventListener('click', () => {
    setFolded(!isFolded());
    syncToggle();
  });
  syncToggle();
  setSearchHandler(openPalette);
  document.getElementById('search-open')?.addEventListener('click', () => openSearch());
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
  });
}

async function initAppShell() {
  let me;
  try {
    const res = await api.get('/api/auth/me');
    me = res.data;
  } catch (_) {
    window.location.replace('/index.html');
    return;
  }
  // a new or reset account chooses its password and sets up two-step sign-in on the sign-in page first
  if (me.user.setupStep) {
    window.location.replace('/index.html');
    return;
  }
  setUser(me.user);
  setAccess({ privileges: me.privileges, user: me.user });
  setFunds({ fund: me.fund, funds: me.funds });
  // a new photo shows at once; only the chrome is drawn again, so an open dialog stays
  onUserChange(() => {
    renderRail(currentInfo);
    renderPhone(currentInfo);
  });

  bindChrome();
  watchForms();
  renderFund();
  // another fund in view: the header, the pill and the page are drawn again for it
  onFundChange(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
  // a locked session shows the lock first; the page draws once it is unlocked
  await startLock(me.session || {});
  // Ctrl H: the guide beside the page in view. Claimed like Ctrl K, on a desktop only, never while the session is locked
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'h') return;
    e.preventDefault();
    if (isLocked() || !window.matchMedia('(min-width: 761px)').matches) return;
    toggleGuidePanel({ screen: currentInfo && currentInfo.screen });
  });

  const routes = PAGES.map((page) => ({ pattern: page.pattern, mount: (outlet, ctx) => mountPage(page, outlet, ctx) }));
  startRouter({
    routes,
    outlet: document.getElementById('app-main'),
    onRouteActivated: (route, params, query, path) => drawChrome(path),
  });
}

initAppShell();
