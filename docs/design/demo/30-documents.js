/*
 * Receipts, payments and journals: each a document of many lines that must balance. Saved as a draft, sent for
 * approval, then approved and posted or rejected by a second person. A posted document is never edited: it is
 * reversed by a document of exactly the opposite lines, which a second person approves too.
 */
const docById = (id) => BOOK.docs.find((d) => d.id === Number(id));
const docTotal = (d) => sum(d.lines, (l) => l.dr);
const docBalanced = (d) => sum(d.lines, (l) => l.dr) === sum(d.lines, (l) => l.cr) && docTotal(d) > 0n;
const signedAt = (by, on) => (by ? { html: `${byline(by)}, ${dmy(on)}` } : '');
// a line on the person's own member account: seeing one's own record never lets one approve anything about oneself
const aboutMe = (d) => { const u = USERS.find((x) => x.username === ME.username); return !!(u && u.member) && d.lines.some((l) => BOOK.isMemberAcct(l.acct) && l.acct.endsWith(`~${u.member}`)); };
const ABOUT_TEXT = 'This is about your own member record, so another person must approve it.';

function viewDocuments() {
  const f = fundNow();
  const mine = rowsOr(BOOK.docs.filter((d) => d.fund === f.id));
  const month = state.ui.docMonth === undefined ? f.openPeriod : state.ui.docMonth;
  const type = state.ui.docType || '';
  const inMonth = mine.filter((d) => (!month || d.period === month) && (!type || d.kind === type));
  const tabs = [['all', 'All'], ['draft', 'Draft'], ['waiting', 'Waiting for Approval'], ['rejected', 'Rejected'], ['posted', 'Posted'], ['reversed', 'Reversed']]
    .map(([k, t]) => [k, t, k === 'all' || k === 'posted' ? 0 : inMonth.filter((d) => d.status === k).length]);
  const tab = tabNow('docTab', tabs);
  const rows = inMonth.filter((d) => (tab === 'all' || d.status === tab) && matches('docs', d.no, d.ref, d.narration, ...d.lines.map((l) => BOOK.acctCode(l.acct))))
    .sort((a, b2) => b2.date.localeCompare(a.date) || b2.id - a.id);
  const actions = bIf('accounts.documents', 'add', 'Receipt', 'primary', 'data-act="doc-new" data-kind="receipt"', 'plus')
    + bIf('accounts.documents', 'add', 'Payment', 'primary', 'data-act="doc-new" data-kind="payment"', 'plus')
    + bIf('accounts.documents', 'add', 'Journal', 'blue', 'data-act="doc-new" data-kind="journal"', 'plus');
  return pageHeader('Document Enquiry', `Receipts, payments and journals of ${f.name}`, actions)
    + inTabs('docTab', tabs)
    + filterRow(picker('docMonth', [['', 'All Months of 2026'], ...monthOptions([...MONTHS].reverse())], month, 'Month') + picker('docType', [['', 'All Types'], ...Object.entries(KINDS)], type, 'Document Type'))
    + toolbar('docs', 'Search document number, reference or account', rows.length, ['document', 'documents'])
    + list('docs', {
      rows,
      act: 'doc-open',
      emptyIcon: 'file-text', emptyTitle: 'No Documents', emptyText: tab === 'all' ? `Nothing has been entered for ${month ? period.label(month) : '2026'} in ${f.name}.` : 'None with this status. Choose another month or tab.',
      columns: [['Document Type', (d) => KINDS[d.kind]], ['Document No', (d) => `<span class="font-mono text-xs">${d.no}</span>`], ['Reference No', (d) => `<span class="block max-w-[9rem] truncate">${esc(d.ref)}</span>`], ['Document Date', (d) => dmy(d.date)], ['Narration', (d) => `<span class="block max-w-[22rem] truncate">${esc(d.narration)}</span>`], ['Amount (₦)', (d) => amount(docTotal(d)), NUM], ['Status', docPill]],
      card: (d) => ({ title: d.narration, subtitle: `${d.no} · ${dmy(d.date)} · ${naira(docTotal(d))}`, aside: docPill(d) }),
    });
}

// ---- one document ---------------------------------------------------------------------------------------
const docLines = (lines) => lineTable({
  columns: [['Account Code', (l) => `<span class="whitespace-nowrap font-mono text-xs">${esc(BOOK.acctCode(l.acct))}</span>`], ['Account Name', (l) => `<span class="font-medium">${esc(BOOK.acctName(l.acct))}</span>`], ['Debit Amount (₦)', (l) => amount(l.dr), 'num'], ['Credit Amount (₦)', (l) => amount(l.cr), 'num'], ['Remarks', (l) => esc(l.memo), 'max-w-[12rem] break-words']],
  rows: lines,
  foot: ['Total', '', amount(sum(lines, (l) => l.dr)) || '0.00', amount(sum(lines, (l) => l.cr)) || '0.00', ''],
  phone: (l) => ({ title: BOOK.acctName(l.acct), subtitle: [BOOK.acctCode(l.acct), l.memo].filter(Boolean).join(' · '), amounts: [['Debit', amount(l.dr)], ['Credit', amount(l.cr)]] }),
});
const differenceLine = (lines) => {
  const diff = sum(lines, (l) => l.dr) - sum(lines, (l) => l.cr);
  return diff === 0n ? '' : warnLine(`Debit and credit differ by ${naira(diff < 0n ? -diff : diff)}: ${diff > 0n ? 'credit' : 'debit'} is short.`);
};

function docDialog(d) {
  const original = d.reversalOf ? docById(d.reversalOf) : null;
  const reversal = d.reversedBy ? docById(d.reversedBy) : BOOK.docs.find((x) => x.reversalOf === d.id && x.status === 'waiting');
  const batchRow = d.batch ? BOOK.batches.find((x) => x.id === d.batch) : null;
  const link = (x, label) => `<button type="button" data-act="doc-open" data-id="${x.id}" class="font-semibold text-secondary underline underline-offset-2">${esc(label)}</button>`;
  const head = `<div class="flex flex-wrap items-center gap-2">${docPill(d)}<span class="text-sm text-muted-foreground">${KINDS[d.kind]} · ${esc(BOOK.fund(d.fund).name)}</span></div>`;
  const info = facts([['Document Type', KINDS[d.kind]], ['Document No', d.no], ['Reference No', d.ref], ['Document Date', dmy(d.date)], ['Month', period.label(d.period)], ['Narration', d.narration]]);
  const trail = facts([['Entered By', signedAt(d.enteredBy, d.enteredOn)], ['Sent for Approval', d.sentOn ? dmy(d.sentOn) : ''], d.status === 'rejected' ? ['Rejected By', signedAt(d.rejectedBy, d.rejectedOn)] : ['Approved and Posted By', signedAt(d.approvedBy, d.approvedOn)]]);
  const notes = [
    d.status === 'rejected' ? warnLine(`Rejected: ${d.reason}`, 'error') : '',
    original ? `<div class="rounded-card bg-info-soft px-4 py-3 text-sm text-info" role="note">Reverses ${link(original, original.no)}. Reason: ${esc(d.reason)}</div>` : '',
    d.status === 'reversed' && reversal ? `<div class="rounded-card bg-info-soft px-4 py-3 text-sm text-info" role="note">Reversed by ${link(reversal, reversal.no)}. Both stay in the books.</div>` : '',
    d.status === 'posted' && reversal ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A reversal is waiting for approval: ${link(reversal, reversal.no)}.</div>` : '',
    batchRow ? `<div class="rounded-card bg-info-soft px-4 py-3 text-sm text-info" role="note">Posted from payroll: <a class="font-semibold underline underline-offset-2" href="#payroll/batch/${batchRow.id}" data-act="close">${esc(SOURCES[batchRow.source])}, ${esc(className(batchRow.cls))}, ${esc(period.label(batchRow.period))}</a>. It is reversed from there, as one payroll month.</div>` : '',
    d.module && d.status === 'posted' ? waitingLine(`Posted from ${MODULES[d.module].label}. It is reversed there, so the record and the books stay together.`) : '',
    d.status === 'waiting' && ownEntry(d) ? ownNote('this document') : '',
    d.status === 'waiting' && !ownEntry(d) && aboutMe(d) ? warnLine(ABOUT_TEXT) : '',
    d.status === 'waiting' && !ownEntry(d) && !can('accounts.documents', 'approve') ? waitingLine('Waiting for someone who may approve.') : '',
    d.status === 'draft' || d.status === 'rejected' ? differenceLine(d.lines) : '',
  ].filter(Boolean).join('');

  let acts = bIf('accounts.documents', 'view', 'Print Voucher', 'blue', `data-act="doc-print" data-id="${d.id}"`, 'printer');
  if (d.status === 'draft' || d.status === 'rejected') {
    acts = (can('accounts.documents', 'delete') ? `<button type="button" data-act="doc-discard" data-id="${d.id}" class="${btn.outline} text-destructive desk:mr-auto">${ic('trash-2')}Discard</button>` : '')
      + acts + bIf('accounts.documents', 'edit', 'Edit', 'outline', `data-act="doc-edit" data-id="${d.id}"`, 'pencil')
      + (d.status === 'draft' ? bIf('accounts.documents', 'add', 'Send for Approval', 'primary', `data-act="doc-send" data-id="${d.id}" ${docBalanced(d) ? '' : 'disabled'}`, 'check') : '');
  } else if (d.status === 'waiting') {
    if (ownEntry(d) || aboutMe(d)) acts += b('Approve and Post', 'primary', `disabled title="${ownEntry(d) ? OWN_TEXT : ABOUT_TEXT}"`, 'shield-check');
    else if (can('accounts.documents', 'approve')) {
      acts += `<button type="button" data-act="doc-reject" data-id="${d.id}" class="${btn.outline} text-destructive">${ic('x')}Reject</button>` + b('Approve and Post', 'primary', `data-act="doc-approve" data-id="${d.id}"`, 'shield-check');
    }
  } else if (d.status === 'posted' && !reversal && !d.reversalOf && d.kind !== 'payroll' && d.kind !== 'opening' && !d.module) {
    acts += bIf('accounts.documents', 'add', 'Document Reversal', 'outline', `data-act="doc-reverse" data-id="${d.id}"`, 'rotate-ccw');
  }
  openDialog({
    title: `${KINDS[d.kind]} ${d.no}`, size: '2xl',
    body: `<div class="space-y-4">${head}${notes}<div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${info}${trail}</div>${docLines(d.lines)}</div>`,
    foot: acts || cancel('Close'),
  });
}

// ---- entering a document --------------------------------------------------------------------------------
let editing = null;
const safeKobo = (text) => { if (!String(text).trim()) return 0n; try { const v = money.parse(text); return v < 0n ? null : v; } catch (e) { return null; } };
const blankLine = () => ({ acct: '', dr: '', cr: '', memo: '' });
const dmyToIso = (text) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text).trim()); return m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31 ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

function newDocument(kind) {
  const f = fundNow();
  const lines = [blankLine(), blankLine()];
  if (kind === 'receipt' || kind === 'payment') lines[0] = { ...blankLine(), acct: f.bank };
  editing = { id: null, kind, date: dmy(TODAY), ref: '', narration: '', lines, error: '' };
  drawEditor();
}
function editDocument(d) {
  editing = { id: d.id, kind: d.kind, date: dmy(d.date), ref: d.ref, narration: d.narration, lines: d.lines.map((l) => ({ acct: l.acct, dr: l.dr ? money.toDecimal(l.dr) : '', cr: l.cr ? money.toDecimal(l.cr) : '', memo: l.memo })), error: '' };
  drawEditor();
}
const editTotals = () => {
  let debit = 0n; let credit = 0n; let bad = false;
  editing.lines.forEach((l) => { const d = safeKobo(l.dr); const c = safeKobo(l.cr); if (d === null || c === null) bad = true; else { debit += d; credit += c; } });
  return { debit, credit, difference: debit - credit, bad };
};
// what stops a document being sent; '' when it may be
const editProblem = () => {
  const t = editTotals();
  const used = editing.lines.filter((l) => l.acct || l.dr || l.cr);
  if (t.bad) return 'An amount is not a number. Use digits with at most two decimals.';
  if (used.length < 2) return 'Give at least two lines.';
  if (used.some((l) => !l.acct)) return 'Choose the account of every line.';
  if (used.some((l) => (safeKobo(l.dr) > 0n) === (safeKobo(l.cr) > 0n))) return 'Each line has a debit or a credit, not both and not neither.';
  if (t.difference !== 0n) return `Debit and credit differ by ${naira(t.difference < 0n ? -t.difference : t.difference)}.`;
  return '';
};
function totalsBar() {
  const t = editTotals();
  const cell = (k, v, tone = '') => `<div class="min-w-0"><div class="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${k}</div><div class="break-words text-base font-bold tabular-nums ${tone}">${v}</div></div>`;
  const problem = editProblem();
  return `<div class="grid grid-cols-3 gap-3 rounded-card border border-border bg-subtle/70 px-4 py-3">${cell('Total Debit', naira(t.debit))}${cell('Total Credit', naira(t.credit))}${cell('Difference', naira(t.difference < 0n ? -t.difference : t.difference), t.difference === 0n && !t.bad ? 'text-success' : 'text-error')}</div>
    <p class="mt-2 text-xs ${problem ? 'text-muted-foreground' : 'text-success'}" role="status">${problem ? `To send it for approval: ${esc(problem)}` : 'The document balances and can be sent for approval.'}</p>`;
}
function drawEditor() {
  const e = editing;
  const COLS = 'grid grid-cols-[minmax(0,3fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_2.5rem] gap-2 phone:grid-cols-2';
  const small = (text) => `<span class="${LABEL} desk:sr-only">${text}</span>`;
  const lines = e.lines.map((l, i) => `<div class="${COLS} items-start rounded-card phone:border phone:border-border/70 phone:p-3" data-line="${i}">
      <label class="min-w-0 phone:col-span-2">${small(`Account Code, Line ${i + 1}`)}${searchSelect(`acct-${i}`, 'account', l.acct, { then: 'line-account', attrs: `data-i="${i}"` })}</label>
      <label class="min-w-0">${small('Debit Amount (₦)')}<input data-line-field="dr" data-i="${i}" value="${esc(l.dr)}" inputmode="decimal" class="${INPUT} text-right tabular-nums" placeholder="0.00" autocomplete="off" /></label>
      <label class="min-w-0">${small('Credit Amount (₦)')}<input data-line-field="cr" data-i="${i}" value="${esc(l.cr)}" inputmode="decimal" class="${INPUT} text-right tabular-nums" placeholder="0.00" autocomplete="off" /></label>
      <label class="min-w-0 phone:col-span-2">${small('Remarks')}<input data-line-field="memo" data-i="${i}" value="${esc(l.memo)}" class="${INPUT}" placeholder="Remarks" autocomplete="off" /></label>
      <button type="button" data-act="line-remove" data-i="${i}" class="inline-flex h-control w-10 items-center justify-center rounded-ctl text-muted-foreground hover:bg-error-soft hover:text-destructive phone:col-span-2 phone:h-tap phone:w-full phone:gap-1.5" aria-label="Remove Line ${i + 1}">${ic('trash-2')}<span class="text-sm desk:hidden">Remove Line</span></button>
    </div>`).join('');
  const help = { receipt: 'Money received: the bank account is debited.', payment: 'Money paid out: the bank account is credited.', journal: 'Moves amounts between accounts.' }[e.kind];
  openDialog({
    title: 'Document Capture', size: '2xl',
    body: `<form class="space-y-4" novalidate>
      <p class="text-sm text-muted-foreground">${esc(fundNow().name)} · ${esc(openMonth())} is open. ${help}</p>
      ${e.error ? warnLine(e.error, 'error') : ''}
      <div class="grid grid-cols-4 gap-3 phone:grid-cols-1">
        ${field('Document Type', `<input class="${INPUT}" value="${KINDS[e.kind]}" disabled />`)}
        ${field('Document No', `<input class="${INPUT}" value="${esc(e.id ? docById(e.id).no : 'Given on saving')}" disabled />`)}
        ${field('Reference No *', `<input data-doc-field="ref" value="${esc(e.ref)}" class="${INPUT}" autocomplete="off" />`, { hint: e.kind === 'payment' ? 'The voucher or cheque number.' : '' })}
        ${field('Document Date *', `<input data-doc-field="date" value="${esc(e.date)}" placeholder="dd/mm/yyyy" inputmode="numeric" class="${INPUT}" autocomplete="off" />`)}
        ${field('Narration *', `<input data-doc-field="narration" value="${esc(e.narration)}" class="${INPUT}" autocomplete="off" />`, { cls: 'col-span-4 phone:col-span-1' })}
      </div>
      <div class="space-y-2"><div class="${COLS} phone:hidden">${['Account Code', 'Debit Amount (₦)', 'Credit Amount (₦)', 'Remarks', ''].map((t) => `<div class="${LABEL}">${t}</div>`).join('')}</div>${lines}</div>
      <div>${b('Add Item', 'outline', 'data-act="line-add"', 'plus')}</div>
      <div id="doc-totals">${totalsBar()}</div></form>`,
    foot: cancel() + b('Save as Draft', 'outline', 'data-act="doc-save"', 'check') + b('Send for Approval', 'primary', `data-act="doc-submit" id="doc-submit" ${editProblem() ? 'disabled' : ''}`, 'check'),
  });
}
function refreshTotals() {
  document.getElementById('doc-totals').innerHTML = totalsBar();
  document.getElementById('doc-submit').disabled = !!editProblem();
}
// keep the form, keep the place
function redrawEditor() {
  const top = document.getElementById('dialog-body').scrollTop;
  drawEditor();
  document.getElementById('dialog-body').scrollTop = top;
}
function headerProblem() {
  const iso = dmyToIso(editing.date);
  if (!iso) return 'Give the date as dd/mm/yyyy.';
  const open = fundNow().openPeriod;
  if (iso.slice(0, 4) + iso.slice(5, 7) !== open) return `${period.label(open)} is the open month: the date must be in it. A closed month cannot be posted to.`;
  if (!editing.ref.trim()) return 'Give the reference number.';
  if (!editing.narration.trim()) return 'Give the narration.';
  return '';
}
function storeDocument(status) {
  // a draft may be unfinished, but never holds a line without an account or an amount that cannot be read
  const unfit = editTotals().bad || editing.lines.some((l) => !l.acct && (l.dr || l.cr));
  const problem = headerProblem() || (status === 'waiting' || unfit ? editProblem() : '');
  if (problem) { editing.error = problem; redrawEditor(); document.getElementById('dialog-body').scrollTop = 0; return; }
  const lines = editing.lines.filter((l) => l.acct).map((l) => ({ acct: l.acct, dr: safeKobo(l.dr), cr: safeKobo(l.cr), memo: l.memo.trim() }));
  const iso = dmyToIso(editing.date);
  const head = { ref: editing.ref.trim(), narration: editing.narration.trim(), date: iso, period: iso.slice(0, 4) + iso.slice(5, 7), lines, status, enteredBy: ME.username, enteredOn: TODAY, sentOn: status === 'waiting' ? TODAY : '', approvedBy: '', approvedOn: '', rejectedBy: '', rejectedOn: '', reason: '' };
  let d = editing.id ? docById(editing.id) : null;
  if (d) Object.assign(d, head);
  else d = BOOK.addDoc(state.fund, editing.kind, iso, head.ref, head.narration, lines, head);
  editing = null;
  changed(status === 'waiting' ? `${d.no} sent for approval.` : `${d.no} saved as a draft.`);
}

// ---- reversal: the opposite lines, a reason, and a second person -----------------------------------------
function reverseDialog(d, error = '', reason = '') {
  const lines = d.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr }));
  openDialog({
    title: 'Document Reversal', size: '2xl',
    body: `<form class="space-y-4" novalidate><p class="text-sm">A new journal with exactly the opposite lines is made and sent for approval. ${esc(d.no)} is not changed; both stay in the books.</p>
      ${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-4 gap-3 phone:grid-cols-1">${field('Receipt Number', `<input class="${INPUT}" value="${esc(d.no)}" disabled />`)}${field('Date of the Reversal *', input('rev-date', dmy(TODAY), 'placeholder="dd/mm/yyyy"'), { hint: `In the open month, ${openMonth()}.` })}${field('Reason *', input('rev-reason', reason), { cls: 'col-span-2 phone:col-span-1' })}</div>
      ${docLines(lines)}</form>`,
    foot: cancel() + b('Send Reversal for Approval', 'primary', `data-act="doc-reverse-go" data-id="${d.id}"`, 'rotate-ccw'),
  });
}

Object.assign(PART_ACT, {
  'doc-open': (el) => docDialog(docById(el.dataset.id)),
  'doc-new': (el) => newDocument(el.dataset.kind),
  'doc-edit': (el) => editDocument(docById(el.dataset.id)),
  'line-add': () => { editing.lines.push(blankLine()); redrawEditor(); },
  'line-remove': (el) => { editing.lines.splice(Number(el.dataset.i), 1); if (!editing.lines.length) editing.lines.push(blankLine()); redrawEditor(); },
  'line-account': (hidden) => { editing.lines[Number(hidden.dataset.i)].acct = hidden.value; refreshTotals(); },
  'doc-save': () => storeDocument('draft'),
  'doc-submit': () => storeDocument('waiting'),
  'doc-send': (el) => { const d = docById(el.dataset.id); Object.assign(d, { status: 'waiting', sentOn: TODAY }); changed(`${d.no} sent for approval.`); },
  'doc-discard': (el) => { const d = docById(el.dataset.id); ask('Discard Document', `<p>Discard ${esc(d.no)}? It was never posted. Its number is not used again.</p>`, 'Discard', () => { BOOK.docs.splice(BOOK.docs.indexOf(d), 1); changed(`${d.no} discarded.`); }, { variant: 'danger', icon: 'trash-2' }); },
  'doc-approve': (el) => {
    const d = docById(el.dataset.id);
    if (d.period !== BOOK.fund(d.fund).openPeriod) { toast(`${period.label(d.period)} is closed: this document cannot be posted to it.`, 'error'); return; }
    confirmIdentity(`Approve and post ${d.no}, ${naira(docTotal(d))}, in ${BOOK.fund(d.fund).name}. A posted document cannot be edited.`, 'Approve and Post', () => {
      Object.assign(d, { status: 'posted', approvedBy: ME.username, approvedOn: TODAY });
      if (d.reversalOf) Object.assign(docById(d.reversalOf), { status: 'reversed', reversedBy: d.id });
      changed(`${d.no} approved and posted.`);
    });
  },
  'doc-reject': (el) => { const d = docById(el.dataset.id); askReason('Reject Document', `${d.no} goes back to ${userName(d.enteredBy)} with your reason. Nothing is posted.`, 'Reject', (reason) => { Object.assign(d, { status: 'rejected', reason, rejectedBy: ME.username, rejectedOn: TODAY }); changed(`${d.no} rejected.`, 'info'); }); },
  'doc-reverse': (el) => reverseDialog(docById(el.dataset.id)),
  'doc-reverse-go': (el) => {
    const d = docById(el.dataset.id);
    const value = (n) => document.querySelector(`#dialog-body [name="${n}"]`).value.trim();
    const reason = value('rev-reason');
    const iso = dmyToIso(value('rev-date'));
    const open = BOOK.fund(d.fund).openPeriod;
    if (!iso || iso.slice(0, 4) + iso.slice(5, 7) !== open) { reverseDialog(d, `Give a date in ${period.label(open)}, the open month.`, reason); return; }
    if (!reason) { reverseDialog(d, 'Give the reason for the reversal.'); return; }
    confirmIdentity(`Send the reversal of ${d.no}, ${naira(docTotal(d))}, for approval.`, 'Send Reversal', () => {
      const r = BOOK.addDoc(d.fund, 'journal', iso, `Reversal of ${d.no}`, `Reversal of ${d.narration}`, d.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr })), { status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, sentOn: TODAY, reversalOf: d.id, reason });
      changed(`Reversal ${r.no} sent for approval.`);
    });
  },
  'doc-print': (el) => { const d = docById(el.dataset.id); showPdf(`${KINDS[d.kind]} ${d.no}`, ...voucherData(BOOK, d)); },
});
