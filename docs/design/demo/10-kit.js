/*
 * Shared pieces of the accounts screens: who may do what, the page states, in-page tabs, stat tiles, money,
 * the member search, Confirm It Is You and the PDF preview. Runs inside the demo's one script, after its
 * own components (b, pill, facts, list, openDialog …).
 */
const BOOK = buildBook();
const fundNow = () => BOOK.fund(state.fund);
const openMonth = (f = fundNow()) => period.label(f.openPeriod);
// an amount in a column: blank when there is nothing on that side
const amount = (v) => (v ? money.format(v, { symbol: false }) : '');
const monthLabel = (p) => (p ? period.label(p) : '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const memberLine = (m) => `${m.svc} · ${rankName(m.rank)} · ${className(m.cls)}`;
// an account's photo: the member's when payroll holds one, else the person's own upload
const userPhoto = (u) => (u ? (u.member && BOOK.member(u.member).photo) || u.photo || '' : '');
// a person named as who entered or approved something: their photo and name
const byline = (username) => { const u = USERS.find((x) => x.username === username); return `<span class="inline-flex items-center gap-1.5 align-middle">${avatar(userName(username), 'h-5 w-5 text-[9px]', 'ring-0', userPhoto(u))}<span>${esc(userName(username))}</span></span>`; };

// ---- who may do what ----------------------------------------------------------------------------------
const roleNow = () => ROLES.find((r) => r.name === ME.role);
const can = (screen, action = 'view') => roleNow().grants.has(`${screen}:${action}`);
// the button only for those who may; the demo's server says the same in the app
const bIf = (screen, action, label, variant, attrs, icon) => (can(screen, action) ? b(label, variant, attrs, icon) : '');
const ownEntry = (x) => x.enteredBy === ME.username;
const OWN_TEXT = 'You entered this, so another person must approve it.';
const ownNote = (what = 'this') => `<div class="flex items-start gap-2 rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">${ic('users', 'icon mt-0.5 flex-none')}<span>You entered ${esc(what)}, so another person must approve it.</span></div>`;
const waitingLine = (text) => `<div class="flex items-start gap-2 rounded-card border border-border bg-subtle px-4 py-3 text-sm text-muted-foreground" role="note">${ic('info', 'icon mt-0.5 flex-none')}<span>${esc(text)}</span></div>`;
const warnLine = (text, tone = 'warning') => `<div class="flex items-start gap-2 rounded-card px-4 py-3 text-sm ${tone === 'error' ? 'bg-error-soft text-error' : tone === 'success' ? 'bg-success-soft text-success' : tone === 'info' ? 'bg-info-soft text-info' : 'bg-warning-soft text-warning'}" role="${tone === 'error' ? 'alert' : 'note'}">${ic(tone === 'success' ? 'circle-check' : tone === 'error' ? 'circle-alert' : 'triangle-alert', 'icon mt-0.5 flex-none')}<span>${esc(text)}</span></div>`;

// ---- page states: every page has them, and the demo can show each one -----------------------------------
const STATES = [['normal', 'Normal'], ['empty', 'Empty'], ['loading', 'Loading'], ['error', 'Error'], ['denied', 'Not Allowed']];
const isEmpty = () => state.pageState === 'empty';
const rowsOr = (rows) => (isEmpty() ? [] : rows);
const loadingView = (title) => pageHeader(title) + `<div class="${CARD} p-4" role="status" aria-label="Loading">
    <div class="mb-4 flex items-center gap-2 text-sm text-muted-foreground">${ic('loader-circle', 'icon animate-spin')}Loading</div>
    <div class="space-y-3">${[11, 9, 10, 7, 9, 8].map((w) => `<div class="flex gap-3"><div class="h-4 w-1/6 animate-pulse rounded bg-muted"></div><div class="h-4 animate-pulse rounded bg-muted" style="width:${w * 5}%"></div><div class="ml-auto h-4 w-1/6 animate-pulse rounded bg-muted"></div></div>`).join('')}</div></div>`;
const errorView = (title) => pageHeader(title) + `<div class="${CARD} overflow-hidden" role="alert">${empty('wifi-off', 'Cannot Reach the Server', 'Check your connection and try again. Nothing you entered has been posted.')}<div class="flex justify-center pb-8">${b('Try Again', 'primary', 'data-act="retry"', 'refresh-cw')}</div></div>`;
const deniedView = (title) => pageHeader(title) + `<div class="${CARD} overflow-hidden">${empty('lock', 'You Are Not Allowed to Open This', `Your role, ${ME.role}, does not include this screen. An administrator decides what each role may open.`)}<div class="flex justify-center pb-8"><a href="#dashboard" class="${btn.outline}">${ic('arrow-left')}Back to Dashboard</a></div></div>`;

// ---- in-page tabs, as js/ui/tabs.js -------------------------------------------------------------------
const TAB_ON = 'text-brand desk:after:absolute desk:after:inset-x-3 desk:after:bottom-0 desk:after:h-0.5 desk:after:rounded-full desk:after:bg-brand phone:border-brand phone:bg-brand phone:text-brand-foreground';
const TAB_OFF = 'text-muted-foreground hover:text-foreground phone:border-border phone:bg-background phone:text-foreground';
const TAB_BASE = 'inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 desk:relative desk:px-2.5 desk:py-2.5 phone:h-9 phone:rounded-full phone:border phone:px-3.5';
const tabNow = (key, tabs) => (tabs.some(([k]) => k === state.ui[key]) ? state.ui[key] : tabs[0][0]);
const inTabs = (key, tabs) => {
  const on = tabNow(key, tabs);
  return `<div class="mb-4 flex gap-1 overflow-x-auto scrollbar-none border-b border-border phone:gap-2 phone:border-0" role="tablist">${tabs.map(([k, label, n]) => `<button type="button" role="tab" aria-selected="${k === on}" data-act="intab" data-key="${key}" data-to="${k}" class="${TAB_BASE} ${k === on ? TAB_ON : TAB_OFF}">${esc(label)}${n ? `<span class="rounded-full bg-muted px-1.5 text-2xs font-semibold text-muted-foreground">${n}</span>` : ''}</button>`).join('')}</div>`;
};

// ---- stat tiles, as js/ui/stat-tile.js ----------------------------------------------------------------
const TILE_TONE = { brand: 'from-brand-fill to-brand-deep', blue: 'from-secondary to-secondary-hover', primary: 'from-primary to-primary-hover', red: 'from-destructive to-destructive-hover' };
const tile = (label, value, { icon = 'database', tone = 'brand', sub = '', href = '' } = {}) => {
  const inner = `<div class="flex items-start gap-3"><div class="min-w-0 flex-1"><div class="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${esc(label)}</div>
      <div class="mt-1 break-words text-2xl font-bold tabular-nums tracking-tight">${esc(value).replace(/ (Dr|Cr)$/, '&nbsp;<span class="text-sm font-semibold text-muted-foreground">$1</span>')}</div>${sub ? `<div class="mt-0.5 text-xs text-muted-foreground">${esc(sub)}</div>` : ''}</div>
      <span class="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br ${TILE_TONE[tone]} text-on-fill shadow-md">${ic(icon, 'icon h-5 w-5')}</span></div>`;
  return href ? `<a href="#${href}" class="${CARD} relative block overflow-hidden p-4 transition hover:shadow-pop">${inner}</a>` : `<div class="${CARD} relative overflow-hidden p-4">${inner}</div>`;
};
const tiles = (list_, cols = 'grid-cols-4') => `<div class="mb-4 grid gap-3 ${cols} phone:grid-cols-1">${list_.join('')}</div>`;
const panel = (title, body, { actions = '', pad = true, cls = '' } = {}) => `<section class="${CARD} overflow-hidden ${cls}"><div class="flex min-h-12 flex-wrap items-center gap-2 border-b border-border px-4 py-2"><h2 class="min-w-0 flex-1 text-sm font-semibold">${esc(title)}</h2>${actions}</div><div class="${pad ? 'p-4' : ''}">${body}</div></section>`;

// ---- amounts in a table of lines: debit and credit each in its own column ------------------------------
const NUM = 'text-right tabular-nums';
/**
 * A table that is not paged (the lines of one document, a preview): columns [label, fn, class]; on a phone each
 * row is a card of its own, so nothing scrolls sideways. `phone` gives { title, subtitle, amounts: [[label, text]] }.
 */
function lineTable({ columns, rows, phone, foot = null, none = 'No lines.' }) {
  const table = `<div class="overflow-hidden rounded-card border border-border/70 phone:hidden"><table class="w-full text-sm">
    <thead><tr>${columns.map((c) => `<th class="${TH} ${c[2] === 'num' ? 'text-right' : ''}" scope="col">${esc(c[0])}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="border-t border-border">${columns.map((c) => `<td class="px-4 py-2 align-top ${c[2] === 'num' ? `${NUM} whitespace-nowrap` : c[2] || ''}">${c[1](r, i)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${columns.length}" class="px-4 py-6 text-center text-muted-foreground">${esc(none)}</td></tr>`}</tbody>
    ${foot ? `<tfoot><tr class="border-t-2 border-border bg-subtle/70 font-semibold">${foot.map((v, i) => `<td class="px-4 py-2 ${columns[i][2] === 'num' ? `${NUM} whitespace-nowrap` : ''}">${v}</td>`).join('')}</tr></tfoot>` : ''}
  </table></div>`;
  const cards = `<div class="space-y-2 desk:hidden">${rows.map((r, i) => {
    const c = phone(r, i);
    return `<div class="rounded-card border border-border/70 p-3"><div class="break-words text-sm font-semibold">${esc(c.title)}</div>${c.subtitle ? `<div class="break-words text-xs text-muted-foreground">${esc(c.subtitle)}</div>` : ''}
      <dl class="mt-1.5 text-sm">${c.amounts.filter(([, v]) => v).map(([k, v]) => `<div class="flex justify-between gap-3"><dt class="text-muted-foreground">${esc(k)}</dt><dd class="font-medium tabular-nums">${v}</dd></div>`).join('')}</dl></div>`;
  }).join('') || `<div class="rounded-card border border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">${esc(none)}</div>`}${foot ? `<div class="rounded-card bg-subtle/70 p-3 text-sm font-semibold">${columns.map((c, i) => (c[2] === 'num' && foot[i] ? `<div class="flex justify-between gap-3"><span>Total ${esc(c[0])}</span><span class="tabular-nums">${foot[i]}</span></div>` : '')).join('')}</div>` : ''}</div>`;
  return table + cards;
}

// ---- controls for a page's own filters ----------------------------------------------------------------
// options are [value, label]; a change is kept in state.ui[key] and the page is drawn again
const picker = (key, options, value, label, cls = 'w-52') => `<div class="min-w-0 ${cls} phone:w-full"><label class="${LABEL}">${esc(label)}</label><select name="ui-${key}" data-ui="${key}" class="${INPUT}" aria-label="${esc(label)}">${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const filterRow = (controls, actions = '') => `<div class="${CARD} mb-4 flex flex-wrap items-end gap-3 p-3">${controls}${actions ? `<div class="flex flex-wrap gap-2 desk:ml-auto phone:w-full phone:[&>*]:flex-1">${actions}</div>` : ''}</div>`;
const MONTHS = ['202607', '202608', '202609', '202610', '202611', '202612'];
const monthOptions = (list_ = MONTHS) => list_.map((p) => [p, period.label(p)]);
const optionsSelect = (name, options, chosen = '', placeholder = '-- Select --', extra = '') => `<select name="${esc(name)}" class="${INPUT}" ${extra}>${placeholder === null ? '' : `<option value="">${esc(placeholder)}</option>`}${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(chosen) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

// ---- the search select: type two characters, ten matches at a time -------------------------------------
const PICK = {
  member: (q) => BOOK.members.filter((m) => `${m.svc} ${m.former.map((f) => f.svc).join(' ')} ${memberFull(m)}`.toLowerCase().includes(q)).map((m) => ({ value: `m:${m.id}`, title: `${m.svc} · ${memberName(m)}`, sub: `${rankName(m.rank)} · ${className(m.cls)}${m.left ? ' · Left' : ''}` })),
  // any account of the current fund, the members' accounts among them
  account: (q) => [
    ...BOOK.accounts.filter((a) => a.active && `${a.code} ${a.name}`.toLowerCase().includes(q)).map((a) => ({ value: a.code, title: `${a.code} · ${a.name}`, sub: BOOK.classOf(a.code) })),
    ...(fundNow().contribution || fundNow().loan ? BOOK.members.filter((m) => `${fundNow().contribution || fundNow().loan}-${m.svc} ${m.svc} ${memberFull(m)}`.toLowerCase().includes(q))
      .map((m) => { const c = fundNow().contribution || fundNow().loan; return { value: BOOK.memberAcct(c, m.id), title: `${c}-${m.svc} · ${memberName(m)}`, sub: BOOK.mains.find((x) => x.code === c).name }; }) : []),
    // the School's fund has an account for each student who has had a claim
    ...(fundNow().id === SCHOOL_FUND ? BOOK.school.claims.map((c) => studentById(BOOK, c.student)).filter((s) => `2310-${s.reg} ${studentName(s)}`.toLowerCase().includes(q))
      .map((s) => ({ value: claimAcct(s.id), title: `2310-${s.reg} · ${studentName(s)}`, sub: BOOK.mains.find((x) => x.code === '2310').name })) : []),
  ],
};
const pickTitle = (kind, value) => {
  if (!value) return '';
  if (kind === 'member') { const m = BOOK.member(value.slice(2)); return `${m.svc} · ${memberName(m)}`; }
  if (kind === 'student') { const s = studentById(BOOK, value.slice(2)); return `${s.reg} · ${studentName(s)}`; }
  return `${BOOK.acctCode(value)} · ${BOOK.acctName(value)}`;
};
// name is the hidden field; `then` names an action run when something is chosen
const searchSelect = (name, kind, value = '', { placeholder = '', then = '', attrs = '' } = {}) => `<div class="relative min-w-0" data-pick="${kind}" data-then="${then}">
    <input type="hidden" name="${esc(name)}" value="${esc(value)}" ${attrs} />
    <input type="text" role="combobox" aria-expanded="false" autocomplete="off" spellcheck="false" data-pick-input value="${esc(pickTitle(kind, value))}" placeholder="${esc(placeholder || (kind === 'member' ? 'Service number or name' : 'Account number or name'))}" class="${INPUT}" aria-label="${{ member: 'Member', student: 'Student', account: 'Account' }[kind]}" />
    <div data-pick-list class="absolute inset-x-0 top-full z-30 mt-1 hidden max-h-64 overflow-y-auto rounded-card border border-border bg-popover p-1 text-popover-foreground shadow-pop"></div>
  </div>`;
function searchPick(el) {
  const box = el.closest('[data-pick]');
  const list_ = box.querySelector('[data-pick-list]');
  const q = el.value.trim().toLowerCase();
  box.querySelector('input[type="hidden"]').value = '';
  if (q.length < 2) {
    list_.innerHTML = '<div class="px-3 py-2 text-xs text-muted-foreground">Type at least 2 characters.</div>';
  } else {
    const all = isEmpty() ? [] : PICK[box.dataset.pick](q);
    list_.innerHTML = all.slice(0, 10).map((o) => `<button type="button" data-act="pick" data-value="${esc(o.value)}" data-title="${esc(o.title)}" class="block w-full rounded-md px-3 py-2 text-left hover:bg-subtle phone:min-h-12"><span class="block text-sm font-medium">${esc(o.title)}</span><span class="block text-xs text-muted-foreground">${esc(o.sub)}</span></button>`).join('')
      + (all.length > 10 ? `<div class="px-3 py-1.5 text-xs text-muted-foreground">10 of ${all.length} shown. Keep typing to narrow the list.</div>` : '')
      || '<div class="px-3 py-2 text-xs text-muted-foreground">Nothing matches.</div>';
  }
  list_.classList.remove('hidden');
  el.setAttribute('aria-expanded', 'true');
}
const closePicks = (except) => document.querySelectorAll('[data-pick]').forEach((box) => {
  if (box === except) return;
  box.querySelector('[data-pick-list]').classList.add('hidden');
  box.querySelector('[data-pick-input]').setAttribute('aria-expanded', 'false');
});

// ---- Confirm It Is You: before approving, posting, reversing and closing --------------------------------
let confirming = null;
function confirmIdentity(reason, label, done) {
  confirming = { done, how: 'password', reason, label };
  drawConfirm();
}
function drawConfirm() {
  const { how, reason, label } = confirming;
  const seg = (k, t) => `<button type="button" data-act="confirm-how" data-to="${k}" aria-pressed="${how === k}" class="flex-1 rounded-md px-3 py-1.5 text-sm font-medium phone:h-tap ${how === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}">${t}</button>`;
  openDialog({
    title: 'Confirm It Is You', size: 'sm',
    body: `<form id="confirm-form" class="space-y-4" novalidate><p class="text-sm leading-relaxed">${esc(reason)}</p>
      <div class="flex gap-1 rounded-ctl bg-muted p-1">${seg('password', 'Password')}${seg('code', '2FA Code')}</div>
      ${field(how === 'password' ? 'Your Password' : 'Code from Your Authenticator App', how === 'password'
        ? `<input id="confirm-value" type="password" autocomplete="current-password" class="${INPUT}" />`
        : `<input id="confirm-value" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 digits" class="${INPUT}" />`)}
      <p id="confirm-error" class="hidden text-xs font-medium text-error" role="alert"></p>
      <p class="text-xs text-muted-foreground">Layout demo: any password, or any 6 digits.</p></form>`,
    foot: cancel() + b(label, 'primary', 'data-act="confirm-go"', 'shield-check'),
  });
  setTimeout(() => document.getElementById('confirm-value')?.focus(), 30);
}
function confirmGo() {
  const value = (document.getElementById('confirm-value') || {}).value || '';
  const bad = confirming.how === 'password' ? (value ? '' : 'Enter your password.') : (/^\d{6}$/.test(value) ? '' : 'Enter the 6 digits from the app.');
  if (bad) { const e = document.getElementById('confirm-error'); e.textContent = bad; e.classList.remove('hidden'); return; }
  const { done } = confirming;
  confirming = null;
  closeDialog();
  done();
}

// a question before something that changes the books or the record; `run` does it
let asking = null;
function ask(title, body, label, run, { variant = 'primary', icon = 'check', size = 'sm' } = {}) {
  asking = run;
  openDialog({ title, size, body: `<div class="space-y-3 text-sm leading-relaxed">${body}</div>`, foot: cancel() + b(label, variant, 'data-act="ask-go"', icon) });
}
// asking for a reason: to reject, to reverse
function askReason(title, message, label, run, { variant = 'danger', icon = 'x' } = {}) {
  asking = () => {
    const el = document.getElementById('reason');
    if (!el.value.trim()) { document.getElementById('reason-error').classList.remove('hidden'); el.focus(); return false; }
    return run(el.value.trim());
  };
  openDialog({ title, size: 'sm', body: `<form class="space-y-3" novalidate><p class="text-sm leading-relaxed">${esc(message)}</p>${field('Reason *', `<textarea id="reason" rows="3" class="${INPUT}" style="height:auto"></textarea>`)}<p id="reason-error" class="hidden text-xs font-medium text-error" role="alert">Give a reason.</p></form>`, foot: cancel() + b(label, variant, 'data-act="ask-go"', icon) });
}

// ---- after something changes: close, say so and draw the page again ------------------------------------
function changed(message, tone = 'success') {
  closeDialog();
  render();
  if (message) toast(message, tone);
}

// ---- PDF preview, as js/ui/pdf-preview.js: the printout the app would make -----------------------------
function showPdf(title, template, data) {
  openDialog({
    title, size: '2xl',
    body: `<div class="rounded-card bg-subtle p-2"><iframe id="pdf-frame" title="PDF preview of ${esc(title)}" class="block h-[68vh] w-full rounded bg-paper phone:h-[62vh]"></iframe></div>`,
    foot: cancel('Close') + b('Download PDF', 'outline', 'data-act="pdf-download"', 'download') + b('Print', 'blue', 'data-act="pdf-print"', 'printer'),
  });
  const frame = document.getElementById('pdf-frame');
  frame.srcdoc = PRINT.html(template, { generatedBy: ME.fullName, generatedAt: `${TODAY}T09:30:00Z`, orientation: 'portrait', ...data }, frame.clientWidth - 4);
}

// a list on a screen, printed with the app's own list template; columns [label, kind], rows as text in that order
function printList(title, columns, rows, facts = []) {
  showPdf(title, 'static-table-list', {
    title: title.toUpperCase(), orientation: 'portrait', subtitle: `${plural(rows.length, 'entry', 'entries')}  |  Printed ${printedOn}`, facts,
    table: { columns: [{ label: 'No', kind: 'index', w: '6%' }, ...columns.map(([label, kind], j) => ({ label, key: `c${j}`, kind: kind || 'text', nowrap: kind === 'num' }))], rows: rows.map((r) => Object.fromEntries(r.map((v, j) => [`c${j}`, v]))) },
  });
}

// ---- the small forms of an upload: choose a file, see what is in it, load all or nothing ----------------
const dropZone = (hint) => `<div class="rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-6 text-center">
    <div class="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">${ic('file-text', 'icon h-5 w-5')}</div>
    <p class="text-sm font-medium">Choose a File</p><p class="text-xs text-muted-foreground">${esc(hint)}</p></div>`;
const demoFiles = (act, files) => `<div><p class="mb-2 text-xs font-semibold text-muted-foreground">Layout demo: pick one of these files.</p><div class="space-y-2">${files.map(([key, name, what]) => `<button type="button" data-act="${act}" data-file="${key}" class="flex w-full items-center gap-3 rounded-card border border-border bg-background p-3 text-left hover:bg-subtle">${ic('file-text', 'icon h-5 w-5 flex-none text-muted-foreground')}<span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(name)}</b><span class="block text-xs text-muted-foreground">${esc(what)}</span></span>${ic('chevron-right', 'icon flex-none text-muted-foreground')}</button>`).join('')}</div></div>`;

// ---- a month grid's pill, and a document's ------------------------------------------------------------
const docPill = (d) => pill(DOC_STATUS[d.status][0], DOC_STATUS[d.status][1]);

// ---- the accounts screens' actions, gathered here by each part ------------------------------------------
const PART_ACT = {
  retry: () => { state.pageState = 'normal'; render(); },
  intab: (el) => { state.ui[el.dataset.key] = el.dataset.to; render(); },
  pick: (el) => {
    const box = el.closest('[data-pick]');
    const hidden = box.querySelector('input[type="hidden"]');
    hidden.value = el.dataset.value;
    box.querySelector('[data-pick-input]').value = el.dataset.title;
    closePicks();
    if (box.dataset.then) ACT[box.dataset.then](hidden);
  },
  'confirm-how': (el) => { confirming.how = el.dataset.to; drawConfirm(); },
  'confirm-go': confirmGo,
  'ask-go': () => { const run = asking; if (!run) return; if (run() !== false && asking === run) asking = null; },
  'pdf-download': () => toast('Demo only: the app downloads the PDF.', 'info'),
  'pdf-print': () => { try { const w = document.getElementById('pdf-frame').contentWindow; w.focus(); w.print(); } catch (e) { toast('Printing is not available in this preview.', 'info'); } },
  // a print of a list that is not drawn in this demo
  'print-note': () => toast('Demo only: the app makes this PDF from what is on the screen.', 'info'),
  download: (el) => toast(`Demo only: ${el.dataset.what} would be downloaded.`, 'info'),
};
