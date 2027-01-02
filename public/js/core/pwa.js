/*
 * pwa: NAVY ACCOUNTING LEDGER as an installed app (the manifest, public/manifest.webmanifest, and the service worker, public/sw.js).
 *
 *   registerServiceWorker()  registers the worker; when a new version is waiting it shows the update banner
 *   canInstall()             true while the browser offers installation (beforeinstallprompt) and the app is not installed
 *   promptInstall()          asks the browser to show its install question
 *
 * The banner ("A new version of NAVY ACCOUNTING LEDGER is ready." with Reload) never reloads by itself, so nobody loses what they are
 * typing: Reload activates the waiting worker, and the page reloads once it has taken over.
 * The banner "The server cannot be reached. ..." shows only when the server itself does not answer, and goes when it does. The
 * browser's word that it is offline only makes the page ask: on a machine with no internet the ledger may run on that machine.
 * Loaded by both pages (js/sections/app-shell.js and auth.js), as early as possible so the install offer is not missed.
 */
import { h } from '../ui/html.js';
import { icon } from './icons.js';
import { letGo } from './unfinished.js';

let deferred = null;
let reloading = false;

const standalone = () =>
  (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // NAVY ACCOUNTING LEDGER offers it from the account menu instead
  deferred = event;
});
window.addEventListener('appinstalled', () => { deferred = null; });

export function canInstall() {
  return !!deferred && !standalone();
}

export async function promptInstall() {
  if (!deferred) return;
  const offer = deferred;
  deferred = null; // an offer can be used once
  offer.prompt();
  try { await offer.userChoice; } catch (_) { /* closed without a choice */ }
}

/** A quiet banner at the foot of the page, in the update banner's style and position (centred beside the desktop sidebar). */
function bannerIn(id, nodes) {
  const banner = h('div', {
    id,
    role: 'status',
    className: 'pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-pop',
  }, nodes);
  const wrap = h('div', {
    id: `${id}-wrap`,
    // a second banner stacks above the first
    className: document.querySelector('[id$="-banner-wrap"]')
      ? 'pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 phone:bottom-36'
      : 'pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4 phone:bottom-20',
  }, banner);
  const rail = document.getElementById('rail');
  const place = () => {
    const w = rail && rail.offsetParent !== null ? rail.getBoundingClientRect().width : 0;
    wrap.style.paddingLeft = w ? `${w + 16}px` : '';
  };
  place();
  if (rail && window.ResizeObserver) new ResizeObserver(place).observe(rail);
  window.addEventListener('resize', place);
  document.body.appendChild(wrap);
  return { wrap, place };
}

function showUpdateBanner(worker) {
  if (document.getElementById('update-banner')) return;
  const reload = h('button', {
    type: 'button',
    className: 'inline-flex h-control flex-none items-center justify-center gap-1.5 rounded-ctl bg-gradient-to-b from-primary to-primary-hover px-3.5 text-sm font-medium text-primary-foreground shadow-btn hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 phone:h-tap',
    onClick: async () => {
      const { mayLeave } = await import('../ui/leave.js');
      if (!(await mayLeave({ label: 'Reload Anyway' }))) return;
      reload.disabled = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    },
  }, [icon('refresh-cw'), 'Reload']);
  bannerIn('update-banner', [
    icon('info', 'icon flex-none text-info'),
    h('span', { className: 'min-w-0 flex-1 leading-relaxed', text: 'A new version of NAVY ACCOUNTING LEDGER is ready.' }),
    reload,
  ]);
}

const ASK_AGAIN = 5000;
const NO_ANSWER = 8000;
let offlineBanner = null;
let asking = false;
let again = null;
function showOffline() {
  if (offlineBanner || document.getElementById('offline-banner')) return;
  offlineBanner = bannerIn('offline-banner', [
    icon('wifi-off', 'icon flex-none text-warning'),
    h('span', { className: 'min-w-0 flex-1 leading-relaxed', text: 'The server cannot be reached. Your work is not saved until it answers again.' }),
  ]).wrap;
}
function hideOffline() {
  if (offlineBanner) offlineBanner.remove();
  offlineBanner = null;
}
/** Any answer of the app's own (JSON) says it is up; a proxy's page in its place, or none, says it is not. */
async function serverAnswers() {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), NO_ANSWER);
  try {
    const r = await fetch('/api/health', { cache: 'no-store', signal: stop.signal });
    return (r.headers.get('content-type') || '').includes('application/json');
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
async function askServer() {
  if (asking) return;
  asking = true;
  clearTimeout(again);
  const up = await serverAnswers();
  asking = false;
  if (up) { hideOffline(); return; }
  showOffline();
  again = setTimeout(askServer, ASK_AGAIN);
}
for (const event of ['offline', 'online', 'ledger:unreachable']) window.addEventListener(event, askServer);
if (navigator.onLine === false) window.addEventListener('DOMContentLoaded', askServer);

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // the worker in charge of this page, followed as it changes: the first worker may take charge after the page has loaded
  let controller = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // a new worker took over from the old one because Reload was pressed (the first install does not replace a worker)
    const replaced = !!controller;
    controller = navigator.serviceWorker.controller;
    if (reloading || !replaced) return;
    reloading = true;
    letGo();
    window.location.reload();
  });
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
    const watch = (worker) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(worker);
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);
    if (reg.installing) watch(reg.installing);
    reg.addEventListener('updatefound', () => reg.installing && watch(reg.installing));
    // look for a new version when the window comes back to the front
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* the app works without a worker */ });
}

registerServiceWorker();
