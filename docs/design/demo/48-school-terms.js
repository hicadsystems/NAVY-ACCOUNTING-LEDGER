/*
 * School: Utility, the old menu's three jobs: Initiate Term, New Session Processing and Defaulter for the Year. The next one is prepared as a preview of exactly what will move, checked, and started
 * only when a second person approves. It cannot be started twice.
 */
const nextStart = () => (termAfter(currentTerm(BOOK)).term === 'Second Term' ? '11/01/2027' : '03/05/2027');
const chargesBySchool = (plan) => schoolsSorted(BOOK).map((school) => {
  const mine = plan.charges.filter((c) => c.school.id === school.id);
  return { school, n: mine.length, each: mine.length ? mine[0].amount : 0n, total: sum(mine, (c) => c.amount) };
}).filter((r) => r.n);

function moveSummary(plan) {
  const rows = chargesBySchool(plan);
  const promoted = [...new Set(plan.promotions.map((x) => x.from.id))].map((id) => {
    const list_ = plan.promotions.filter((x) => x.from.id === id);
    return { from: list_[0].from, to: list_[0].to.name, n: list_.length };
  });
  const leavers = [...new Set(plan.leavers.map((x) => x.from.id))].map((id) => { const list_ = plan.leavers.filter((x) => x.from.id === id); return { from: list_[0].from, to: 'Leaves: Graduated', n: list_.length }; });
  const classes = [...promoted, ...leavers].sort((a, c) => a.from.type.localeCompare(c.from.type) || a.from.order - c.from.order);
  return `${plan.to.kind === 'session' ? panel('Classes That Move', lineTable({
    columns: [['From', (r) => esc(r.from.name)], ['To', (r) => esc(r.to)], ['Students', (r) => String(r.n), 'num']],
    rows: classes, none: 'No student to move.', phone: (r) => ({ title: `${r.from.name} to ${r.to}`, amounts: [['Students', String(r.n)]] }),
  })) : ''}
    ${panel('New Charges', lineTable({
      columns: [['School', (r) => esc(r.school.name)], ['Students', (r) => String(r.n), 'num'], ['Each (₦)', (r) => amount(r.each), 'num'], ['Charge (₦)', (r) => amount(r.total), 'num']],
      rows, none: 'No active student to charge.', phone: (r) => ({ title: r.school.name, amounts: [['Students', String(r.n)], ['Each', amount(r.each)], ['Charge', amount(r.total)]] }),
      foot: ['Total', String(plan.charges.length), '', amount(plan.total)],
    }))}`;
}

function viewSchoolTerms() {
  const now = currentTerm(BOOK);
  const next = termAfter(now);
  const name = next.kind === 'session' ? `New Session ${next.session}` : next.term;
  const job = next.kind === 'session' ? 'New Session Processing' : 'Initiate Term';
  const tabs = [['term', 'Initiate Term'], ['session', 'New Session Processing'], ['defaulters', 'Defaulter for the Year']];
  const tab = tabNow('schUtilTab', tabs);
  const actions = tab === 'defaulters' ? exportButtons('sch-default-print', 'sch-default-excel') : '';
  const head = pageHeader('Utility', `Now: ${termLabel(now)}`, actions) + inTabs('schUtilTab', tabs);
  if (tab === 'defaulters') return head + payDefaulters();
  if (isEmpty()) return head + `<div class="${CARD}">${empty('graduation-cap', 'No Term Yet', 'Enter the first term to begin.')}</div>`;
  if (tab === 'term' && next.kind === 'session') return head + `<div class="mb-4">${warnLine(`${TERM_NAMES[2]} is running: the next move is a new session, under New Session Processing.`)}</div>` + termHistory();
  if (tab === 'session' && next.kind === 'term') return head + sessionLook() + `<div class="mt-4">${termHistory()}</div>`;
  const move = BOOK.school.move;
  const prepared = !!state.ui.schMoveShown || !!move;
  const starts = move ? move.starts : dmyToIso(state.ui.schMoveStarts || nextStart()) || '';
  const plan = movePlan(BOOK, starts || TODAY);
  const stopped = plan.checks.filter((c) => !c.ok);
  const dateError = starts && starts <= now.starts ? 'The new term must start after the present one.' : !starts ? 'Give the date as dd/mm/yyyy.' : '';
  let body = '';
  if (!prepared) {
    body = `<div class="${CARD} mb-4 flex flex-wrap items-center gap-3 p-4"><p class="min-w-0 flex-1 text-sm">${stopped.length ? `${countOf(stopped.length, 'check still stops', 'checks still stop')} ${esc(name)} from starting.` : `Nothing stops ${esc(name)} from being started.`}</p>${bIf('school.terms', 'add', job, 'primary', 'data-act="sch-move-prepare"', 'refresh-cw')}</div>`;
  } else {
    const box = move ? waitingBox('school.terms', `${termLabel(move)} is waiting to be started on ${dmy(move.starts)}`, move, [], 'data-act="sch-move-approve"', 'data-act="sch-move-reject"') : '';
    body = `<div class="space-y-4">${box}
      ${move ? '' : `<div class="${CARD} flex flex-wrap items-end gap-3 p-3"><div class="w-52 phone:w-full">${field(`${next.term} ${next.session} Starts On`, input('ui-schMoveStarts', state.ui.schMoveStarts || nextStart(), 'data-ui="schMoveStarts" placeholder="dd/mm/yyyy"'))}</div><div class="flex flex-wrap gap-2 desk:ml-auto phone:w-full phone:[&>*]:flex-1">${b('Close Preview', 'outline', 'data-act="sch-move-close"', 'x')}${bIf('school.terms', 'add', 'Send for Approval', 'primary', `data-act="sch-move-send" ${stopped.length || dateError ? 'disabled' : ''}`, 'check')}</div></div>`}
      ${!move && dateError ? warnLine(dateError) : ''}
      ${panel(`Checks Before ${name}`, testLines(plan.checks.map((c) => ({ ok: c.ok, title: c.title, detail: c.detail }))) + (stopped.length ? `<div class="mt-3 flex flex-wrap gap-2">${[...new Set(stopped.map((c) => c.href))].map((h) => tabLink(h, `Open ${esc(CHECK_PAGES[h])}`, btn.ghost)).join('')}</div>` : ''))}
      ${moveSummary(plan)}</div>`;
  }
  return head + body + `<div class="mt-4 space-y-4">${termHistory()}${openRule('S7', MOVE_RULE)}</div>`;
}
const CHECK_PAGES = { 'school/payments:update': 'Payment Update', 'school/payments:uploads': 'Payment Upload', 'school/claims:claims': 'Claim Payment Proposal', 'school/claims:deductions': 'Claim School Reimbursement', 'school/setup:fees': 'School Fee' };
const MOVE_RULE = 'What the old system moves at a new term or session is in database procedures that are not in its code. Taken here: a new term charges every active student; a new session also moves each student up one class, and those in the last class leave as Graduated.';
const termHistory = () => panel('Terms', lineTable({
  columns: [['Term', (t) => esc(termLabel(t))], ['Starts', (t) => dmy(t.starts)], ['Students Charged', (t) => String(chargesWhere(BOOK, { session: t.session, term: t.term }).length), 'num'], ['Started By', (t) => (t.enteredBy ? esc(`${userName(t.enteredBy)}, approved by ${userName(t.approvedBy)}`) : 'Before these books'), 'break-words'], ['Status', (t) => pill(t.status === 'current' ? 'Current' : 'Past', t.status === 'current' ? 'success' : 'neutral')]],
  rows: [...BOOK.school.terms].reverse(), phone: (t) => ({ title: termLabel(t), subtitle: `Starts ${dmy(t.starts)}`, amounts: [['Students Charged', String(chargesWhere(BOOK, { session: t.session, term: t.term }).length)], ['Status', t.status === 'current' ? 'Current' : 'Past']] }),
}));
// before the last term of a session: what a new session would move, to look at only
function sessionLook() {
  const now = currentTerm(BOOK);
  // the same plan as if the present term were the session's last
  const held = now.term;
  now.term = TERM_NAMES[2];
  const body = moveSummary(movePlan(BOOK, TODAY));
  now.term = held;
  return `<div class="space-y-4">${warnLine(`This is only a look: a new session is started after ${TERM_NAMES[2]}.`)}${body}${openRule('S7', MOVE_RULE)}</div>`;
}

Object.assign(PART_ACT, {
  'sch-move-prepare': () => { state.ui.schMoveShown = true; render(); },
  'sch-move-close': () => { state.ui.schMoveShown = false; render(); },
  'sch-move-send': () => {
    const now = currentTerm(BOOK);
    const starts = dmyToIso(state.ui.schMoveStarts || nextStart());
    const plan = movePlan(BOOK, starts);
    if (!starts || starts <= now.starts || BOOK.school.move || plan.checks.some((c) => !c.ok)) return;
    BOOK.school.move = { kind: plan.to.kind, session: plan.to.session, term: plan.to.term, starts, enteredBy: ME.username, enteredOn: TODAY };
    changed('Sent for approval. Nothing moves until it is approved.');
  },
  'sch-move-approve': () => {
    const m = BOOK.school.move;
    const plan = movePlan(BOOK, m.starts);
    confirmIdentity(`Start ${termLabel(m)}: ${countOf(plan.charges.length, 'student')} will be charged ${naira(plan.total)}${plan.promotions.length ? `, ${countOf(plan.promotions.length, 'student')} promoted and ${plan.leavers.length} leave` : ''}. It cannot be run twice.`, 'Approve and Start', () => {
      if (!approveMove(BOOK, ME.username, TODAY)) { toast('A check no longer passes. Reject this and prepare it again.', 'error'); return; }
      state.ui.schMoveShown = false;
      changed(`${termLabel(currentTerm(BOOK))} has started and its charges are posted.`);
    });
  },
  'sch-move-reject': () => askReason('Reject the New Term', 'Nothing moves. It can be prepared again.', 'Reject', () => { BOOK.school.move = null; state.ui.schMoveShown = false; changed('Rejected.', 'info'); }),
});
