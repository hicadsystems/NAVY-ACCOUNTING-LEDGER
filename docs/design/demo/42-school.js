/*
 * School: the shared pieces of its pages, and its home page. The records, sums and postings are in 02-school.js and
 * 09-school-sums.js; School Officers enter, a second person approves, and nobody approves what concerns their own
 * child.
 */
const school_ = (id) => schoolById(BOOK, id);
const student_ = (id) => studentById(BOOK, id);
const gradeName = (id) => classById(BOOK, id).name;
const studentPill = (s) => pill(...STUDENT_STATUS[s.status]);
const studentLink = (s) => `<a href="#school/students/${s.id}" data-act="close" class="font-semibold text-secondary underline underline-offset-2">${esc(studentName(s))}</a>`;
const termKey = (t) => `${t.session}|${t.term}`;
const termOf = (key) => { const [session, term] = key.split('|'); return { session, term }; };
const termChoices = () => [...BOOK.school.terms].reverse().map((t) => [termKey(t), termLabel(t)]);
const termShown = (key) => (BOOK.school.terms.some((t) => termKey(t) === state.ui[key]) ? termOf(state.ui[key]) : currentTerm(BOOK));
const schoolChoices = () => schoolsSorted(BOOK).filter((s) => s.active).map((s) => [s.id, s.name]);
const schoolFilter = (key, all = 'All Schools') => picker(key, [['', all], ...schoolsSorted(BOOK).map((s) => [s.id, s.name])], state.ui[key] || '', 'School', 'w-56');
const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const printIt = (title, [template, data]) => showPdf(title, template, data);
const excelNote = (what, columns) => openDialog({
  title: `${what} as Excel`, size: 'md',
  body: `<p class="mb-3 text-sm text-muted-foreground">The file has one row for each line on the screen, in these columns.</p><ul class="flex flex-wrap gap-1.5">${columns.map((c) => `<li>${pill(c, 'neutral')}</li>`).join('')}</ul>`,
  foot: cancel('Close') + b('Download Excel', 'primary', `data-act="download" data-what="${esc(what)} as an Excel file"`, 'download'),
});

// ---- who may approve ------------------------------------------------------------------------------------
const CHILD_TEXT = 'This concerns your own child, so another person must approve it.';
const aboutChild = (studentIds) => !!myMember() && studentIds.some((id) => (student_(id) || {}).member === myMember());
// Reject and Approve for a school record, `x` having who entered it
function schoolDecide(screen, x, studentIds, approve, reject, label = 'Approve') {
  if (!can(screen, 'approve')) return '';
  const blocked = x.enteredBy === ME.username ? OWN_TEXT : aboutChild(studentIds) ? CHILD_TEXT : '';
  if (blocked) return b(label, 'primary', `disabled title="${blocked}"`, 'shield-check');
  return `<button type="button" ${reject} class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b(label, 'primary', approve, 'shield-check')}`;
}
const schoolNote = (screen, x, studentIds) => (x.enteredBy === ME.username ? ownNote() : aboutChild(studentIds) ? warnLine(CHILD_TEXT) : can(screen, 'approve') ? '' : waitingLine('Waiting for a second person who may approve.'));
/** The box of a record that waits: what, who entered it, why it cannot be approved, and the buttons. */
function waitingBox(screen, title, x, studentIds, approve, reject, label) {
  return `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">${esc(title)}</p>
    <p class="text-sm text-warning">Entered by ${esc(userName(x.enteredBy))}${x.enteredOn ? ` on ${dmy(x.enteredOn)}` : ''}.${x.enteredBy === ME.username ? ` ${OWN_TEXT}` : aboutChild(studentIds) ? ` ${CHILD_TEXT}` : ''}${x.reason && x.status === 'posted' ? ` Reason: ${esc(x.reason)}` : ''}</p>
    <div class="flex flex-wrap justify-end gap-2">${schoolDecide(screen, x, studentIds, approve, reject, label)}</div></div>`;
}
// the posting an approval would make, shown before it is made
function postingTable(lines) {
  const rows = lines.filter((l) => l.dr || l.cr);
  const name = (l) => `${BOOK.acctCode(l.acct)} · ${BOOK.acctName(l.acct)}`;
  return lineTable({
    columns: [['Account', (l) => esc(name(l)), 'break-words'], ['Debit (₦)', (l) => amount(l.dr) || '-', 'num'], ['Credit (₦)', (l) => amount(l.cr) || '-', 'num']],
    rows, none: 'Nothing would be posted.',
    phone: (l) => ({ title: name(l), amounts: [[l.dr ? 'Debit' : 'Credit', amount(l.dr || l.cr)]] }),
    foot: rows.length ? ['Total', amount(sum(rows, (l) => l.dr)), amount(sum(rows, (l) => l.cr))] : null,
  });
}
const postingBlock = (lines) => `<div><h3 class="mb-2 text-2xs font-semibold uppercase tracking-widest text-muted-foreground">The Posting on Approval</h3>${postingTable(lines)}</div>`;

// entering a reversal: the reason now, a second person after
function askReversal(what, record) {
  askReason(`Reverse ${what}`, 'A second person approves the reversal. The opposite posting is then made; nothing is deleted.', 'Send for Approval', (reason) => {
    record.reversal = { enteredBy: ME.username, enteredOn: TODAY, reason };
    changed('Reversal sent for approval.');
  }, { variant: 'danger', icon: 'refresh-cw' });
}

// ---- what waits for a second person ----------------------------------------------------------------------
const deductionTotal = (d) => sum(d.rows, (r) => r.amount);
const deductionName = (d) => (d.kind === 'voucher' ? `${school_(d.school).name} · ${d.voucher}` : `${d.file} · ${d.voucher}`);
function schoolWaiting() {
  const items = [];
  const add = (title, sub, value, by, href) => items.push({ title, sub, value, by, href });
  const data = BOOK.school;
  data.batches.forEach((x) => {
    if (x.status === 'waiting') add('Payment Update', `${x.no} · ${x.label}`, naira(batchFigures(BOOK, x).control), x.enteredBy, `school/payments/${x.id}`);
    if (x.reversal) add('Payment Update reversal', `${x.no} · ${x.label}`, naira(batchFigures(BOOK, x).control), x.reversal.enteredBy, `school/payments/${x.id}`);
  });
  data.claims.forEach((c) => {
    if (c.status === 'waiting') add('Initiate Claim', `${c.no} · ${studentName(student_(c.student))}`, naira(c.amount), c.enteredBy, `school/claims/${c.id}`);
    if (c.reversal) add('Claim reversal', `${c.no} · ${studentName(student_(c.student))}`, naira(c.amount), c.reversal.enteredBy, `school/claims/${c.id}`);
  });
  data.deductions.forEach((d) => {
    if (d.status === 'waiting') add(d.kind === 'voucher' ? 'Claim School Reimbursement' : 'Reimbursement Upload', deductionName(d), naira(deductionTotal(d)), d.enteredBy, `school/claims:deductions`);
    if (d.reversal) add('Reimbursement reversal', deductionName(d), naira(deductionTotal(d)), d.reversal.enteredBy, `school/claims:deductions`);
  });
  data.settings.filter((x) => x.status === 'waiting').forEach((x) => add(x.kind === 'charge' ? 'Termly charge' : 'Claim sum', `From ${dmy(x.from)}`, '', x.enteredBy, 'school/admin:amounts'));
  if (data.move) add(data.move.kind === 'session' ? 'New Session Processing' : 'Initiate Term', `${data.move.term} ${data.move.session}`, naira(movePlan(BOOK, data.move.starts).total), data.move.enteredBy, `school/admin:${data.move.kind}`);
  return items;
}
// a link to one tab of a page: "school/claims:deductions"
const tabKeys = { 'school/students': 'schStTab', 'school/claims': 'schClaimTab', 'school/payments': 'schPayTab', 'school/admin': 'schAdmTab', 'school/reports': 'schRepTab' };
const tabLink = (href, label, cls) => {
  const [route_, tab] = href.split(':');
  return `<a href="#${route_}" ${tab ? `data-act="sch-go" data-key="${tabKeys[route_]}" data-tab="${tab}" data-to="${route_}"` : ''} class="${cls}">${label}</a>`;
};
const waitingList = (items) => items.map((w) => tabLink(w.href, `${avatar(userName(w.by), 'h-8 w-8 text-2xs', 'ring-0', userPhoto(USERS.find((u) => u.username === w.by)))}<span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(w.title)}</b><span class="block truncate text-xs text-muted-foreground">${esc(w.sub)} · entered by ${esc(w.by === ME.username ? 'you' : userName(w.by))}</span></span>${w.value ? `<span class="whitespace-nowrap text-sm font-medium tabular-nums">${esc(w.value)}</span>` : ''}${ic('chevron-right', 'icon flex-none text-muted-foreground')}`, 'flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0 hover:bg-subtle')).join('');

// ---- the figures of the home page, also the School Officer's dashboard -------------------------------------
function schoolTiles() {
  const term = currentTerm(BOOK);
  const f = chargeFigures(BOOK, { session: term.session, term: term.term });
  const current = BOOK.school.students.filter((s) => s.status !== 'inactive');
  const defaulters = defaulterCharges(BOOK);
  const waiting = schoolWaiting().length;
  const defaultersTile = tile('Defaulters', String(new Set(defaulters.map((c) => c.student)).size), { icon: 'triangle-alert', tone: 'red', sub: `${naira(sum(defaulters, owedOn))} owed`, href: 'school/payments' })
    .replace('<a href="#school/payments"', '<a href="#school/payments" data-act="sch-go" data-key="schPayTab" data-tab="defaulters" data-to="school/payments"');
  return tiles([
    tile('Students', String(current.length), { icon: 'users', sub: `In ${countOf(new Set(current.map((s) => s.school)).size, 'school')}`, href: 'school/students' }),
    tile('On Claim', String(current.filter((s) => s.status === 'onclaim').length), { icon: 'hand-coins', tone: 'blue', sub: `${naira(sum(BOOK.school.claims, (c) => claimLeft(BOOK, c)))} left on claims`, href: 'school/claims' }),
    defaultersTile,
    tile('Charge Due', naira(f.due), { icon: 'file-text', sub: termLabel(term), href: 'school/payments' }),
    tile('Received', naira(f.received), { icon: 'database', tone: 'primary', sub: `${naira(f.owed)} still owed`, href: 'school/payments' }),
    tile('Waiting for Approval', String(waiting), { icon: 'shield-check', tone: 'red', sub: 'Needs a second person' }),
  ], 'grid-cols-3');
}

function viewSchool() {
  const term = currentTerm(BOOK);
  const head = pageHeader('School Overview', `${SCHEME_NAME} · ${termLabel(term)}`, b('School Summary Reports', 'blue', 'data-act="sch-summary-print"', 'printer'));
  if (isEmpty()) return head + `<div class="${CARD} overflow-hidden">${empty('graduation-cap', 'No School Records Yet', 'Add the schools in School Administration, then the students.')}</div>`;
  const waiting = schoolWaiting();
  const rows = schoolsSorted(BOOK).map((school) => {
    const mine = BOOK.school.students.filter((s) => s.school === school.id && s.status !== 'inactive');
    const f = chargeFigures(BOOK, { school: school.id, session: term.session, term: term.term });
    return { school, students: mine.length, onclaim: mine.filter((s) => s.status === 'onclaim').length, f };
  });
  const open = (r) => `<button type="button" data-act="sch-school-open" data-id="${r.school.id}" class="text-left font-medium text-secondary underline underline-offset-2">${esc(r.school.name)}</button>`;
  const total = (of) => sum(rows, (r) => of(r));
  const table = lineTable({
    columns: [['School', open], ['Level', (r) => r.school.type], ['Students', (r) => String(r.students), 'num'], ['On Claim', (r) => String(r.onclaim), 'num'], ['Charge Due (₦)', (r) => amount(r.f.due) || '-', 'num'], ['Received (₦)', (r) => amount(r.f.received) || '-', 'num'], ['Owed (₦)', (r) => amount(r.f.owed) || '-', 'num']],
    rows, none: 'No school yet.',
    phone: (r) => ({ title: r.school.name, subtitle: `${r.school.type} · ${countOf(r.students, 'student')} · ${r.onclaim} on claim`, amounts: [['Charge Due', amount(r.f.due)], ['Received', amount(r.f.received)], ['Owed', amount(r.f.owed)]] }),
    foot: ['Total', '', String(rows.reduce((n, r) => n + r.students, 0)), String(rows.reduce((n, r) => n + r.onclaim, 0)), amount(total((r) => r.f.due)), amount(total((r) => r.f.received)), amount(total((r) => r.f.owed))],
  });
  return head + schoolTiles()
    + `<div class="space-y-4">${panel('Waiting for Approval', waiting.length ? waitingList(waiting) : empty('circle-check', 'Nothing Is Waiting'), { pad: false })}
      ${panel(`Schools, ${termLabel(term)}`, table)}
      ${openRule('S17', `The old system’s headings call this the ${SCHEME_NAME}; the API calls it Student Insurance. That name is used until one is chosen.`)}</div>`;
}

Object.assign(PICK, {
  student: (q) => BOOK.school.students.filter((s) => `${s.reg} ${studentName(s)}`.toLowerCase().includes(q))
    .map((s) => ({ value: `s:${s.id}`, title: `${s.reg} · ${studentName(s)}`, sub: `${school_(s.school).name} · ${gradeName(s.cls)} · ${STUDENT_STATUS[s.status][0]}` })),
});

Object.assign(PART_ACT, {
  'sch-waiting': (el) => { const [route_, tab] = el.dataset.id.split(':'); if (tab) state.ui[tabKeys[route_]] = tab; state.page = {}; location.hash = `#${route_}`; },
  'sch-go': (el) => { state.ui[el.dataset.key] = el.dataset.tab; state.page = {}; if (route === el.dataset.to) render(); },
  'sch-school-open': (el) => { state.ui.schStSchool = el.dataset.id; state.ui.schStTab = 'current'; location.hash = '#school/students'; },
  'sch-summary-print': () => printIt('School Summary', schoolSummaryData(BOOK)),
});

// ---- the old menu's jobs: Search Screens finds each by its old name and opens it where it is done -----------
// [old name, screen, page, list tab, dialog to open (if the person may), what else it was called]
const SCHOOL_JOBS = [
  ['New Student', 'school.students', 'school/students', 'current', 'sch-student-new', 'add student'],
  ['New Student Upload', 'school.students', 'school/students', 'current', 'sch-students-upload', 'student batch upload'],
  ['Existing Students', 'school.students', 'school/students', 'current'],
  ['Former Students', 'school.students', 'school/students', 'former', '', 'old student list'],
  ['Student on Claim', 'school.students', 'school/students', 'claim'],
  ['Print Payment Schedule', 'school.payments', 'school/payments', 'schedule', '', 'payment proposal'],
  ['Payment Upload', 'school.payments', 'school/payments', 'uploads', 'sch-pay-upload', 'payment proposal upload'],
  ['Print Discrepancy Report', 'school.payments', 'school/payments', 'diffs'],
  ['Payment Update', 'school.payments', 'school/payments', 'update'],
  ['Initiate Claim', 'school.claims', 'school/claims', 'claims', 'sch-claim-new', 'student cliam initiation'],
  ['Claim Upload', 'school.claims', 'school/claims', 'claims', 'sch-claims-upload', 'cliam upload'],
  ['Claim Payment Proposal', 'school.claims', 'school/claims', 'claims', '', 'claimpayment claim list'],
  ['Reimbursement Upload', 'school.claims', 'school/claims', 'deductions', 'sch-reimb-upload', 'cliam reimbursment claim payment batch upload'],
  ['Claim School Reimbursement', 'school.claims', 'school/claims', 'deductions', 'sch-ded-new', 'reimbursment student claim'],
  ['Claim Status', 'school.claims', 'school/claims', 'status', '', 'claim summary'],
  ['Initiate Term', 'school.terms', 'school/admin', 'term', '', 'migrate migreate to new term utility'],
  ['New Session Processing', 'school.terms', 'school/admin', 'session', '', 'migrate migreate to new session'],
  ['Defaulter for the Year', 'school.payments', 'school/payments', 'defaulters', '', 'payment default report defaulters'],
  ['School', 'school.setup', 'school/admin', 'schools', '', 'school record static table add new school'],
  ['School Fee', 'school.setup', 'school/admin', 'fees', '', 'school fees static table'],
  ['Parent', 'school.parents', 'school/students', 'parent', '', 'parents static table'],
  ['Guardian', 'school.parents', 'school/students', 'guardian', '', 'guardians static table'],
  ['Claim Processing', 'school.claims', 'school/claims', 'claims', '', 'student claim processing'],
  ['Utility', 'school.terms', 'school/admin', 'term'],
  ['Static Table', 'school.setup', 'school/admin', 'schools'],
  ['Nominal Roll', 'school.reports', 'school/reports', 'roll', '', 'nominal role'],
  ['Students Fin Record', 'school.reports', 'school/reports', 'record', '', 'student financial record claim payment summary'],
  ['School Summary Reports', 'school.reports', 'school/reports', 'summary', '', 'school report'],
];
// the privilege the dialog's own button asks for
const JOB_NEEDS = { 'sch-student-new': 'school.students', 'sch-students-upload': 'school.students', 'sch-pay-upload': 'school.payments', 'sch-claim-new': 'school.claims', 'sch-claims-upload': 'school.claims', 'sch-reimb-upload': 'school.claims', 'sch-ded-new': 'school.claims' };
const schoolSearch = () => SCHOOL_JOBS.filter((j) => can(j[1])).map(([name, , , , , also = '']) => [`School · ${name}`, `job:${name}`, 'graduation-cap', also]);
function schoolJob(name) {
  const [, , page, tab, dialog] = SCHOOL_JOBS.find((j) => j[0] === name);
  state.ui[tabKeys[page]] = tab;
  state.page = {};
  const open = () => { if (dialog && state.pageState === 'normal' && can(JOB_NEEDS[dialog], 'add')) PART_ACT[dialog]({ dataset: {} }); };
  if (route === page) { render(); open(); return; }
  window.addEventListener('hashchange', open, { once: true });
  location.hash = `#${page}`;
}
