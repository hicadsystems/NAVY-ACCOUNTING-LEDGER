/*
 * unfinished: what would be lost or missed by leaving now. Changing the fund, going to another page and closing the tab ask it, and
 * a dialog before it is closed.
 *
 *   watchForms()          from the shell, once: remembers how each <form> stood when the person first touched it
 *   working(kind)         'save' or 'file': something has started. Answers a function to call when it has ended (core/api.js)
 *   saved()               a save went through: the forms that were sent stand as they are now
 *   typedIn(scope)        true when a form in it no longer stands as it did: typed in and put back is not a change
 *   unfinished(scope)     { typed, saving, file }
 *   letGo()               the page is being left on purpose (signed out, session ended, new version): the browser asks nothing
 *
 * A form that only looks something up (filters, Find) carries data-lookup and never counts.
 */
const running = new Set();
const before = new WeakMap(); // form -> how it stood
let sent = new Set(); // forms submitted and not answered yet

export function working(kind) {
  const job = { kind };
  running.add(job);
  return () => running.delete(job);
}

const FIELDS = 'input, select, textarea, [aria-pressed]';
/** Every field of a form in one text. The words typed to search inside a dropdown are not a field: what it holds is. */
function standing(form) {
  return JSON.stringify([...form.querySelectorAll(FIELDS)]
    .filter((f) => f.type !== 'search' && !f.classList.contains('custom-dropdown-search'))
    .map((f) => [f.getAttribute('name') || '', f.hasAttribute('aria-pressed') ? f.getAttribute('aria-pressed') : ['checkbox', 'radio'].includes(f.type) ? f.checked : f.value]));
}

let free = false;
export function letGo() { free = true; }

export function watchForms() {
  const formOf = (e) => (e.target instanceof Element ? e.target.closest('form:not([data-lookup])') : null);
  const touch = (e) => {
    const form = formOf(e);
    if (form && !before.has(form)) before.set(form, standing(form));
  };
  document.addEventListener('focusin', touch, true);
  document.addEventListener('pointerdown', touch, true);
  document.addEventListener('submit', (e) => { const form = formOf(e); if (form) sent.add(form); }, true);
  // closing the tab, going to another site or loading the page again: the browser asks, in its own words
  window.addEventListener('beforeunload', (e) => {
    const now = unfinished();
    if (free || !(now.typed || now.saving || now.file)) return;
    e.preventDefault();
    e.returnValue = ''; // older browsers ask only with this
  });
}

export function saved() {
  const forms = sent;
  sent = new Set();
  forms.forEach((form) => before.set(form, standing(form))); // a page may move on at once
  // once the page has put back what the server answered
  setTimeout(() => forms.forEach((form) => { if (form.isConnected) before.set(form, standing(form)); }), 0);
}

export const typedIn = (scope = document) => [...scope.querySelectorAll('form')].some((form) => before.has(form) && before.get(form) !== standing(form));

export function unfinished(scope = document) {
  const kinds = [...running].map((job) => job.kind);
  return { typed: typedIn(scope), saving: kinds.includes('save'), file: kinds.includes('file') };
}
