/*
 * School: the term's payments. The payment schedule; the upload of what schools say was paid; every difference
 * settled by an action with a reason; posting, approved by a second person; and the defaulters, who may pay later.
 * As in the old system, nothing posts while a difference is not settled.
 */
const schoolNamed = (name) => BOOK.school.schools.find((x) => x.name === name) || {};
const uploadById = (id) => BOOK.school.batches.find((x) => x.id === Number(id));
const BATCH_STATE = { draft: ['Being Settled', 'warning'], waiting: ['Waiting for Approval', 'info'], posted: ['Posted', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'neutral'] };
const uploadPill = (b) => (b.reversal ? pill('Reversal Waiting', 'warning') : pill(...BATCH_STATE[b.status]));
const DIFF_TONE = { missing: 'error', short: 'warning', over: 'info', unknown: 'neutral', matched: 'success' };
const diffPill = (l) => pill(DIFF_NAME[l.state], DIFF_TONE[l.state]);
const batchStudents = (b) => batchFigures(BOOK, b).lines.filter((l) => l.student).map((l) => l.student.id);
const payTerm = () => termShown('schPayTerm');
const payTermPicker = () => picker('schPayTerm', termChoices(), termKey(payTerm()), 'Term');

const openBatches = () => BOOK.school.batches.filter((b) => b.status === 'draft' || b.status === 'waiting' || b.reversal);
const exportButtons = (pdf, excel) => b('Export to PDF', 'blue', `data-act="${pdf}"`, 'printer') + b('Export to Excel', 'outline', `data-act="${excel}"`, 'download');
// the old menu's four jobs, a tab each, and the defaulters, which it had under Utility
function viewSchoolPayments() {
  const open = rowsOr(BOOK.school.batches.filter((b) => b.status === 'draft')).flatMap((b) => batchFigures(BOOK, b).open).length;
  const tabs = [['schedule', 'Print Payment Schedule'], ['uploads', 'Payment Upload'], ['diffs', 'Print Discrepancy Report', open], ['update', 'Payment Update', rowsOr(openBatches()).length], ['defaulters', 'Defaulter for the Year']];
  const tab = tabNow('schPayTab', tabs);
  const actions = tab === 'schedule' ? exportButtons('sch-schedule-print', 'sch-schedule-excel')
    : tab === 'uploads' ? bIf('school.payments', 'add', 'Payment Upload', 'primary', 'data-act="sch-pay-upload"', 'upload')
      : tab === 'diffs' ? exportButtons('sch-diff-print', 'sch-diff-excel')
        : tab === 'defaulters' ? exportButtons('sch-default-print', 'sch-default-excel') : '';
  const body = { schedule: paySchedule, uploads: payUploads, diffs: payDifferences, update: payUpdate, defaulters: payDefaulters }[tab]();
  return pageHeader('Payment Processing', 'The term’s charge: who is to pay, what was paid and who did not', actions) + inTabs('schPayTab', tabs) + body;
}

// ---- the payment schedule ------------------------------------------------------------------------------------
function paySchedule() {
  const t = payTerm();
  const rows = rowsOr(scheduleRows(BOOK, t.session, t.term, Number(state.ui.schPaySchool || 0) || 0))
    .filter(({ s, school }) => matches('schedule', s.reg, studentName(s), school.name))
    .map(({ c, s, school }) => ({ id: String(s.id), c, s, school }));
  const bar = state.ui.schPaySchool ? picker('schPaySchool', [['', 'All Schools'], ...schoolsSorted(BOOK).map((x) => [x.id, x.name])], state.ui.schPaySchool, 'School', 'w-56') : schoolFilter('schPaySchool');
  return filterRow(payTermPicker() + bar, `<div class="text-sm"><span class="text-muted-foreground">Total</span> <b class="tabular-nums">${naira(sum(rows, (r) => r.c.amount))}</b></div>`)
    + toolbar('schedule', 'Search name, number or school', rows.length, ['student', 'students'])
    + list('schedule', {
      rows, act: 'sch-student-open', emptyIcon: 'file-text', emptyTitle: 'Nobody on the Schedule', emptyText: 'No student was charged for this term.',
      columns: [['S/N', (r, i) => String(i + 1)], ['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => esc(studentName(r.s))], ['School Name', (r) => esc(r.school.name)], ['School City', (r) => esc(r.school.city)], ['School Type', (r) => r.school.type], ['Amount (₦)', (r) => amount(r.c.amount), NUM]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${r.school.name} · ${r.s.reg}`, aside: `<span class="text-sm font-semibold tabular-nums">${amount(r.c.amount)}</span>` }),
    })
    + `<div class="mt-4">${openRule('S1', 'The amount is 500 for a primary and 1,000 for a secondary student, whatever the parent’s status or boarding, as the old code overwrites it.')}</div>`;
}

// ---- uploads: where each school stands, and every file taken in ----------------------------------------------
function schoolStanding(school, t) {
  const f = chargeFigures(BOOK, { school: school.id, session: t.session, term: t.term });
  const batches = BOOK.school.batches.filter((b) => !b.later && b.session === t.session && b.term === t.term && b.schools.includes(school.id));
  const has = (s) => batches.find((b) => b.status === s);
  const batch = has('draft') || has('waiting') || has('posted');
  const unpaid = f.list.filter((c) => owedOn(c) > 0n && !c.defaulter);
  const stand = batch ? BATCH_STATE[batch.status] : !f.count ? ['Nothing Due', 'neutral'] : unpaid.length ? ['Not Received', 'error'] : ['Settled', 'success'];
  return { school, f, batch, unpaid, stand, missed: !batch && unpaid.length > 0 };
}
function payUploads() {
  const t = payTerm();
  const standing = rowsOr(schoolsSorted(BOOK)).map((s) => schoolStanding(s, t)).filter((x) => x.f.count);
  const mark = (x) => `${x.batch ? `<a href="#school/payments/${x.batch.id}">${pill(...x.stand)}</a>` : pill(...x.stand)}${x.missed && can('school.payments', 'add') ? ` <button type="button" data-act="sch-school-default" data-id="${x.school.id}" class="${btn.ghost}">Record as Defaulters</button>` : ''}`;
  const uploads = rowsOr(BOOK.school.batches).filter((b) => b.session === t.session && b.term === t.term && matches('uploads', b.no, b.label, b.file)).slice().reverse()
    .map((b) => ({ id: String(b.id), b, f: batchFigures(BOOK, b) }));
  return filterRow(payTermPicker())
    + `<div class="space-y-4">${panel(`Each School, ${termLabel(t)}`, lineTable({
      columns: [['School', (x) => esc(x.school.name)], ['Students', (x) => String(x.f.count), 'num'], ['Due (₦)', (x) => amount(x.f.due), 'num'], ['Received (₦)', (x) => amount(x.f.received) || '-', 'num'], ['Payment', mark]],
      rows: standing, none: 'No school has a charge for this term.',
      phone: (x) => ({ title: x.school.name, subtitle: countOf(x.f.count, 'student'), amounts: [['Due', amount(x.f.due)], ['Received', amount(x.f.received)], ['Payment', mark(x)]] }),
    }))}
    <div>${toolbar('uploads', 'Search number or file', uploads.length, ['upload', 'uploads'])}${list('uploads', {
      rows: uploads, act: 'sch-batch-open', emptyIcon: 'upload', emptyTitle: 'No Uploads', emptyText: 'Upload what a school says was paid.',
      columns: [['Upload', (r) => mono(r.b.no)], ['For', (r) => two(r.b.label, r.b.file)], ['Rows', (r) => String(r.b.rows.length), NUM], ['Total in File (₦)', (r) => amount(r.f.control), NUM], ['Differences', (r) => String(r.f.differences.length), NUM], ['Status', (r) => uploadPill(r.b)]],
      card: (r) => ({ title: r.b.label, subtitle: `${r.b.no} · ${naira(r.f.control)} · ${countOf(r.f.differences.length, 'difference')}`, aside: uploadPill(r.b) }),
    })}</div></div>`;
}

// ---- Payment Update: the files taken in that are not yet posted ------------------------------------------------
function payUpdate() {
  const rows = rowsOr(openBatches()).map((b) => ({ id: String(b.id), b, f: batchFigures(BOOK, b) })).filter((r) => matches('update', r.b.no, r.b.label, r.b.file));
  const next = (r) => (r.b.reversal ? 'Approve the reversal' : r.b.status === 'waiting' ? 'Approve the update' : r.f.open.length ? 'Settle each difference' : 'Send for approval');
  return waitingLine('Payment Update posts an upload once every difference is settled, and a second person approves it.') + '<div class="mt-3"></div>'
    + toolbar('update', 'Search number or file', rows.length, ['upload', 'uploads'])
    + list('update', {
      rows, act: 'sch-batch-open', emptyIcon: 'circle-check', emptyTitle: 'Nothing Waits to Be Updated', emptyText: 'Every upload is posted or set aside.',
      columns: [['Upload', (r) => mono(r.b.no)], ['For', (r) => two(r.b.label, termLabel(r.b))], ['Total in File (₦)', (r) => amount(r.f.control), NUM], ['Not Settled', (r) => String(r.f.open.length), NUM], ['Next', next], ['Status', (r) => uploadPill(r.b)]],
      card: (r) => ({ title: r.b.label, subtitle: `${r.b.no} · ${naira(r.f.control)} · ${next(r)}`, aside: uploadPill(r.b) }),
    });
}

// ---- one upload -----------------------------------------------------------------------------------------------
const diffActions = (b, l) => {
  if (l.action) {
    const undo = b.status === 'draft' && can('school.payments', 'add') ? ` <button type="button" data-act="sch-diff-undo" data-id="${b.id}" data-key="${l.key}" class="${btn.ghost}">Change</button>` : '';
    return `${pill(ACTION_NAME[l.action.kind], 'info')}<span class="block text-xs text-muted-foreground">${esc(l.action.reason)}</span>${undo}`;
  }
  if (l.state === 'matched') return pill('Agrees', 'success');
  if (b.status !== 'draft' || !can('school.payments', 'add')) return pill('Not Settled', 'warning');
  const act = (kind, label) => `<button type="button" data-act="sch-diff" data-id="${b.id}" data-key="${l.key}" data-kind="${kind}" class="${btn.ghost}">${label}</button>`;
  return { missing: act('defaulter', 'Record as Defaulter'), short: act('defaulter', 'Record as Defaulter') + act('correct', 'Correct Amount'), over: act('hold', 'Hold the Extra') + act('correct', 'Correct Amount'), unknown: act('match', 'Match to Student') + act('hold', 'Hold the Money') + act('drop', 'Leave Out') }[l.state];
};
function linesTable(b, lines, none) {
  return lineTable({
    columns: [['Registration Number', (l) => mono(l.reg)], ['Full Name', (l) => esc(l.student ? studentName(l.student) : 'Not found'), 'break-words'], ['School Name', (l) => esc(l.schoolName), 'break-words'], ['Amount (₦)', (l) => amount(l.expected) || '-', 'num'], ['Paid (₦)', (l) => amount(l.amount) || '-', 'num'], ['What', diffPill], ['Action', (l) => diffActions(b, l), 'break-words']],
    rows: lines, none,
    phone: (l) => ({ title: l.student ? studentName(l.student) : 'Not found', subtitle: `${l.reg} · ${l.schoolName}`, amounts: [['Amount', amount(l.expected)], ['Paid', amount(l.amount) || '0.00'], ['What', diffPill(l)], ['Action', diffActions(b, l)]] }),
  });
}
function viewPaymentBatch(id) {
  const x = uploadById(id);
  if (!x || isEmpty()) return pageHeader('Payment Update') + `<div class="${CARD}">${empty('upload', 'No Such Upload')}</div>`;
  const f = batchFigures(BOOK, x);
  const students = batchStudents(x);
  const actions = (x.status === 'draft' && can('school.payments', 'add') ? b('Payment Update', 'primary', `data-act="sch-batch-send" data-id="${x.id}" ${f.open.length ? 'disabled title="Settle every difference first."' : ''}`, 'check') + b('Set Aside', 'outline', `data-act="sch-batch-drop" data-id="${x.id}"`, 'x') : '')
    + (x.status === 'posted' && !x.reversal ? bIf('school.payments', 'add', 'Reverse', 'outline', `data-act="sch-batch-reverse" data-id="${x.id}"`, 'refresh-cw') : '')
    + b('Print Discrepancy Report', 'blue', `data-act="sch-diff-print" data-id="${x.id}"`, 'printer');
  const tabs = [['diffs', 'Differences', f.differences.length], ['agree', 'Agreeing', f.matched]];
  const tab = tabNow('schBatchTab', tabs);
  const box = x.status === 'waiting' ? waitingBox('school.payments', `${naira(f.applied + f.held)} is waiting to be posted`, x, students, `data-act="sch-batch-approve" data-id="${x.id}"`, `data-act="sch-batch-reject" data-id="${x.id}"`)
    : x.reversal ? waitingBox('school.payments', `A reversal is waiting: ${x.reversal.reason}`, x.reversal, students, `data-act="sch-batch-undo" data-id="${x.id}"`, `data-act="sch-batch-keep" data-id="${x.id}"`, 'Approve Reversal') : '';
  const doc = x.docs.map((d) => BOOK.docs.find((y) => y.id === d));
  return backLink('school/payments', 'Payment Processing')
    + pageHeader(x.no, `${x.label} · ${termLabel(x)}`, actions)
    + box
    + (x.status === 'draft' && f.open.length ? `<div class="mb-4">${warnLine(`${countOf(f.open.length, 'difference is', 'differences are')} not settled. Nothing can be posted until every one is.`)}</div>` : '')
    + (x.reason && ['rejected', 'reversed'].includes(x.status) ? `<div class="mb-4">${warnLine(`${BATCH_STATE[x.status][0]}: ${x.reason}`, 'error')}</div>` : '')
    + `<div class="mb-4 grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
      ${panel('The Upload', facts([['Status', { html: uploadPill(x) }], ['File', x.file], ['Term', termLabel(x)], ['Rows', String(x.rows.length)], ['Entered By', signedAt(x.enteredBy, x.enteredOn)], ['Approved By', signedAt(x.approvedBy, x.approvedOn)], ['Documents', doc.length ? { html: doc.map((d) => `<button type="button" data-act="doc-open" data-id="${d.id}" class="font-semibold text-secondary underline underline-offset-2">${esc(d.no)}</button>`).join(', ') } : '']]))}
      ${panel('The Money', facts([['Total in the File', naira(f.control)], ['Paying Charges', naira(f.applied)], ['Held, Not Applied', naira(f.held)], ['Differences', String(f.differences.length)], ['Not Settled', String(f.open.length)]]))}</div>`
    + (x.status === 'waiting' ? `<div class="mb-4">${postingBlock(batchPosting(BOOK, x))}</div>` : '')
    + inTabs('schBatchTab', tabs)
    + linesTable(x, tab === 'diffs' ? f.differences : f.lines.filter((l) => l.state === 'matched'), tab === 'diffs' ? 'The file agrees with the schedule.' : 'No row agrees.')
    + `<div class="mt-4 space-y-2">${openRule('S5', 'A difference is recorded as a defaulter for the whole charge, as the old system does. Money received that no charge takes (a part payment, an extra, an unknown student) is held apart until it is decided what happens to it.')}</div>`;
}

// ---- settling a difference -----------------------------------------------------------------------------------
const DIFF_ASK = {
  defaulter: ['Record as Defaulter', (l) => `${studentName(l.student)} will owe ${naira(l.expected)}, the whole charge.${l.amount ? ` The ${naira(l.amount)} paid is held, not applied (S5).` : ''}`],
  hold: ['Hold the Money', (l) => (l.state === 'over' ? `${naira(l.expected)} pays the charge and ${naira(l.amount - l.expected)} is held, not applied (S5).` : `${naira(l.amount)} is received and held: no charge takes it.`)],
  drop: ['Leave the Row Out', (l) => `The row for ${l.reg} is left out: no money is taken to have come for it.`],
};
function diffDialog(upload, l, kind, error = '', v = {}) {
  if (kind === 'match') {
    openDialog({
      title: 'Match to a Student', size: 'md',
      body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">The file says <b>${esc(l.reg)}</b>, ${esc(l.schoolName)}, ${naira(l.amount)}.</p>${field('Student *', searchSelect('df-student', 'student', v.student || '', { placeholder: 'Registration number or name' }))}${field('Reason *', input('df-reason', v.reason || ''))}</form>`,
      foot: cancel() + b('Match', 'primary', `data-act="sch-diff-save" data-id="${upload.id}" data-key="${l.key}" data-kind="match"`, 'check'),
    });
    return;
  }
  if (kind === 'correct') {
    openDialog({
      title: 'Correct the Amount', size: 'sm',
      body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">The file says ${naira(l.was)} for ${esc(studentName(l.student))}. Correct it only where the school’s own list shows it was typed wrongly.</p>${field('Amount Paid (₦) *', input('df-amount', v.amount || '', 'inputmode="decimal"'))}${field('Reason *', input('df-reason', v.reason || ''))}</form>`,
      foot: cancel() + b('Correct', 'primary', `data-act="sch-diff-save" data-id="${upload.id}" data-key="${l.key}" data-kind="correct"`, 'check'),
    });
    return;
  }
  const [title, what] = DIFF_ASK[kind];
  askReason(title, what(l), title, (reason) => {
    upload.actions[l.key] = { kind, reason, by: ME.username, on: TODAY };
    changed('Difference settled.');
  }, { variant: 'primary', icon: 'check' });
}

// ---- taking a file in -----------------------------------------------------------------------------------------
const openSchools = () => { const t = currentTerm(BOOK); return schoolsSorted(BOOK).map((s) => schoolStanding(s, t)).filter((x) => x.missed).map((x) => x.school); };
// the demo's two files for a school, made from its schedule
function paymentFile(schoolId, key) {
  const t = currentTerm(BOOK);
  const school = school_(schoolId);
  const rows = schoolStanding(school, t).unpaid.map((c) => ({ reg: student_(c.student).reg, school: school.name, amount: money.toDecimal(c.amount) }));
  const slug = school.name.toLowerCase().replace(/\s+/g, '-');
  if (key === 'bad') {
    const bad = rows.map((r) => ({ ...r }));
    bad[0].amount = '';
    if (bad[1]) bad[1].amount = 'five hundred';
    bad.push({ ...rows[rows.length - 1] }, { reg: rows[0].reg, school: 'NNSS Nowhere', amount: rows[0].amount });
    return { name: `${slug}-with-mistakes.xlsx`, rows: bad };
  }
  const good = rows.map((r) => ({ ...r }));
  if (good.length > 1) good[1].amount = money.toDecimal(money.multiply(safeKobo(good[1].amount), '0.5', 'half-up'));
  if (good.length > 2) good.splice(2, 1);
  good.push({ reg: 'SWS-9999', school: school.name, amount: good[0].amount });
  return { name: `${slug}-${t.term.toLowerCase().replace(' ', '-')}.xlsx`, rows: good };
}
function readPaymentFile(schoolId, key, advised) {
  const t = currentTerm(BOOK);
  const file = paymentFile(schoolId, key);
  const seen = new Set();
  const rows = file.rows.map((r, i) => {
    const value = safeKobo(r.amount);
    const s = studentByReg(BOOK, r.reg);
    const errors = [];
    if (!r.reg) errors.push('No registration number.');
    if (!r.amount) errors.push('The amount is blank.');
    else if (!(value > 0n)) errors.push(`“${r.amount}” is not an amount above zero.`);
    if (!BOOK.school.schools.some((x) => x.name === r.school)) errors.push(`No school is called ${r.school}.`);
    else if (r.school !== school_(schoolId).name) errors.push('The row is for another school.');
    if (seen.has(r.reg)) errors.push('The registration number is twice in the file.');
    seen.add(r.reg);
    return { n: i + 2, reg: r.reg, school: r.school, amount: value > 0n ? value : 0n, text: r.amount, name: s ? studentName(s) : 'Not found', errors };
  });
  const total = sum(rows, (r) => r.amount);
  const fileErrors = [];
  if (BOOK.school.batches.some((x) => x.file === file.name && x.session === t.session && x.term === t.term && !['rejected', 'reversed'].includes(x.status))) fileErrors.push('This file has already been taken in for this term.');
  if (advised && safeKobo(advised) !== total) fileErrors.push(`The rows add up to ${naira(total)}, not the total you gave.`);
  return { key, schoolId, advised, name: file.name, rows, total, fileErrors, bad: rows.filter((r) => r.errors.length) };
}
function payUpload(schoolId = 0, result = null, advised = '') {
  const schools = openSchools();
  const ok = result && !result.bad.length && !result.fileErrors.length;
  const body = !result
    ? `<p class="text-sm text-muted-foreground">One row for each student, in the columns of the old file: REG_NUMBER, SCHOOLNAME, AMOUNT. The schedule exported to Excel has the same columns.</p>
      ${schools.length ? `${field('School *', optionsSelect('pu-school', schools.map((s) => [s.id, s.name]), schoolId || '', '-- Select --', 'data-then="sch-pay-school"'))}
      ${field('Total on the School’s Advice (₦)', input('pu-total', advised, 'inputmode="decimal"'), { optional: true, hint: 'The rows must add up to it.' })}
      ${schoolId ? `${dropZone('Excel file, sheet Sheet1')}${demoFiles('sch-pay-file', [['good', paymentFile(schoolId, 'good').name, 'Has differences to settle'], ['bad', paymentFile(schoolId, 'bad').name, 'Has mistakes']])}` : ''}` : warnLine(`Every school’s payment for ${termLabel(currentTerm(BOOK))} is in or recorded.`, 'success')}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${countOf(result.rows.length, 'row')} · ${naira(result.total)}</p>
      ${result.fileErrors.map((e) => warnLine(e, 'error')).join('')}
      ${result.bad.length ? warnLine(`${countOf(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : ok ? warnLine('No mistakes. Saving lists the differences from the schedule; nothing is posted yet.', 'success') : ''}
      ${lineTable({
        columns: [['Row', (r) => String(r.n)], ['Student', (r) => two(r.name, r.reg || 'N/A')], ['School', (r) => esc(r.school), 'break-words'], ['Amount (₦)', (r) => amount(r.amount) || esc(r.text || '-'), 'num'], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : pill('Read', 'success')), 'break-words']],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.n} · ${r.name}`, subtitle: r.errors.length ? r.errors.join(' ') : `${r.reg} · ${r.school}`, amounts: [['Amount', amount(r.amount) || esc(r.text)]] }),
      })}`;
  openDialog({
    title: 'Payment Upload', size: result ? '2xl' : 'md', body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', `data-act="sch-pay-upload" data-id="${result.schoolId}"`, 'upload') + (ok ? b('Save Upload', 'primary', `data-act="sch-pay-load" data-file="${result.key}" data-id="${result.schoolId}" data-total="${esc(result.advised)}"`, 'check') : '') : cancel(),
  });
}

// ---- differences of every open upload ----------------------------------------------------------------------
function payDifferences() {
  const rows = rowsOr(openDifferences(BOOK)).filter((l) => matches('diffs', l.reg, rowName(l), l.schoolName, l.batch.no)).map((l) => ({ id: String(l.batch.id), l }));
  return waitingLine('A difference is settled on its upload’s page. Nothing is posted while one is not.') + '<div class="mt-3"></div>'
    + toolbar('diffs', 'Reg Number/Surname/Firstname', rows.length, ['difference', 'differences'])
    + list('diffs', {
      rows, act: 'sch-batch-open', emptyIcon: 'circle-check', emptyTitle: 'No Discrepancies', emptyText: 'No open upload differs from the schedule.',
      columns: [['Registration Number', (r) => mono(r.l.reg)], ['Full Name', (r) => esc(rowName(r.l))], ['School Name', (r) => esc(r.l.schoolName)], ['School City', (r) => esc(schoolNamed(r.l.schoolName).city || 'N/A')], ['School Type', (r) => esc(schoolNamed(r.l.schoolName).type || 'N/A')], ['Amount (₦)', (r) => amount(r.l.expected) || '-', NUM], ['Paid (₦)', (r) => amount(r.l.amount) || '-', NUM], ['What', (r) => diffPill(r.l)], ['Upload', (r) => mono(r.l.batch.no)], ['Action', (r) => (r.l.action ? pill(ACTION_NAME[r.l.action.kind], 'info') : pill('Not Settled', 'warning'))]],
      card: (r) => ({ title: rowName(r.l), subtitle: `${r.l.schoolName} · expected ${naira(r.l.expected)}, paid ${naira(r.l.amount)}`, aside: diffPill(r.l) }),
    });
}

// ---- defaulters -----------------------------------------------------------------------------------------------
const defaultSession = () => (defaulterCharges(BOOK).some((c) => c.session === state.ui.schDefSession) ? state.ui.schDefSession : '');
function payDefaulters() {
  const sessions = [...new Set(defaulterCharges(BOOK).map((c) => c.session))].sort().reverse();
  const session = defaultSession();
  const all = rowsOr(defaulterCharges(BOOK)).filter((c) => !session || c.session === session);
  const rows = all.map((c) => ({ id: String(c.id), c, s: student_(c.student), school: school_(c.school) }))
    .filter((r) => matches('defaulters', r.s.reg, studentName(r.s), r.school.name))
    .sort((a, b2) => studentName(a.s).localeCompare(studentName(b2.s)));
  return filterRow(picker('schDefSession', [['', 'All Sessions'], ...sessions.map((x) => [x, x])], session, 'Period'), `<div class="text-sm"><span class="text-muted-foreground">Owed</span> <b class="tabular-nums">${naira(sum(rows, (r) => owedOn(r.c)))}</b></div>`)
    + toolbar('defaulters', 'Search name, number or school', rows.length, ['charge', 'charges'])
    + list('defaulters', {
      rows, act: 'sch-late', emptyIcon: 'circle-check', emptyTitle: 'No Defaulters',
      columns: [['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => esc(studentName(r.s))], ['School Name', (r) => esc(r.school.name)], ['Term', (r) => esc(termLabel(r.c))], ['Why', (r) => `<span class="block max-w-[18rem] truncate">${esc(r.c.defaulter.reason)}</span>`], ['Owed (₦)', (r) => amount(owedOn(r.c)), NUM]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${r.school.name} · ${termLabel(r.c)}`, aside: `<span class="text-sm font-semibold tabular-nums">${amount(owedOn(r.c))}</span>` }),
    })
    + `<div class="mt-4">${openRule('S6', 'A defaulter can pay later. Whether a debt can be excused, and whether owing affects a child’s right to claim, is not known: nothing is excused and nothing is refused for it here.')}</div>`;
}
const waitingLate = (c) => BOOK.school.batches.find((x) => x.later && x.status === 'waiting' && x.rows[0].reg === student_(c.student).reg && x.session === c.session && x.term === c.term);
function lateDialog(c, error = '', v = {}) {
  const s = student_(c.student);
  const waits = waitingLate(c);
  const may = can('school.payments', 'add') && !waits;
  openDialog({
    title: 'Defaulter', size: 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${facts([['Student', { html: studentLink(s) }], ['Registration Number', s.reg], ['School', school_(c.school).name], ['Term', termLabel(c)], ['Charged', naira(c.amount)], ['Paid', naira(c.paid)], ['Owed', naira(owedOn(c))], ['Recorded', dmy(c.defaulter.on)], ['Why', c.defaulter.reason]])}
      ${waits ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A payment is waiting for approval: <a href="#school/payments/${waits.id}" data-act="close" class="font-semibold underline underline-offset-2">${esc(waits.no)}</a>.</div>` : ''}
      ${may ? `<div class="grid grid-cols-3 gap-3 phone:grid-cols-1">${field('Amount Paid (₦) *', input('lp-amount', v.amount || money.toDecimal(owedOn(c)), 'inputmode="decimal"'))}${field('Date Paid *', input('lp-date', v.date || dmy(TODAY), 'placeholder="dd/mm/yyyy"'))}${field('Receipt or Teller No *', input('lp-ref', v.ref || ''))}</div>` : ''}</form>`,
    foot: cancel(may ? 'Cancel' : 'Close') + (may ? b('Send for Approval', 'primary', `data-act="sch-late-save" data-id="${c.id}"`, 'check') : ''),
  });
}
const chargeById = (id) => BOOK.school.charges.find((c) => c.id === Number(id));
const nextUploadNo = () => `SWS-UP-2612-${String(BOOK.school.batches.filter((x) => x.no.startsWith('SWS-UP-2612')).length + 1).padStart(2, '0')}`;
function newBatch(more) {
  const t = currentTerm(BOOK);
  const x = { id: BOOK.school.batches.length + 1, no: nextUploadNo(), date: TODAY, session: t.session, term: t.term, later: false, actions: {}, status: 'draft', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', docs: [], reversal: null, expected: null, missing: null, ...more };
  BOOK.school.batches.push(x);
  return x;
}

Object.assign(PART_ACT, {
  'sch-batch-open': (el) => { state.ui.schBatchTab = 'diffs'; location.hash = `#school/payments/${el.dataset.id}`; },
  'sch-schedule-print': () => { const t = payTerm(); printIt('Payment Schedule', paymentScheduleData(BOOK, t.session, t.term, Number(state.ui.schPaySchool || 0))); },
  'sch-schedule-excel': () => excelNote('Payment Schedule', ['REG_NUMBER', 'SCHOOLNAME', 'AMOUNT', 'SURNAME', 'FIRST_NAME', 'CITY', 'TYPE', 'PERIOD', 'TERM']),
  'sch-diff-print': (el) => printIt('Payment Discrepancies', schoolDiscrepancyData(BOOK, el.dataset.id ? uploadById(el.dataset.id) : null)),
  'sch-diff-excel': () => excelNote('Discrepancies', ['REG_NUMBER', 'SURNAME', 'SCHOOLNAME', 'SCHOOL_CITY', 'SCHOOL_TYPE', 'EXPECTED', 'PAID', 'PERIOD', 'TERM']),
  'sch-default-print': () => printIt('Defaulters', defaultersData(BOOK, defaultSession())),
  'sch-default-excel': () => excelNote('Defaulters', ['REG_NUMBER', 'FULL_NAME', 'SCHOOL', 'PERIOD', 'TERM', 'AMOUNT']),
  'sch-school-default': (el) => {
    const t = payTerm();
    const x = schoolStanding(school_(el.dataset.id), t);
    askReason('Record as Defaulters', `${countOf(x.unpaid.length, 'student')} of ${x.school.name} will be listed as not having paid ${termLabel(t)}: ${naira(sum(x.unpaid, owedOn))}. They can still pay later.`, 'Record', (reason) => {
      x.unpaid.forEach((c) => { c.defaulter = { on: TODAY, batch: 0, reason, by: ME.username }; });
      changed('Recorded as defaulters.');
    }, { variant: 'primary', icon: 'check' });
  },
  'sch-pay-upload': (el) => payUpload(Number(el.dataset.id || 0)),
  'sch-pay-school': (el) => payUpload(Number(el.value || 0), null, dlgValue('pu-total')),
  'sch-pay-file': (el) => payUpload(0, readPaymentFile(Number(dlgValue('pu-school')), el.dataset.file, dlgValue('pu-total'))),
  'sch-pay-load': (el) => {
    const schoolId = Number(el.dataset.id);
    const result = readPaymentFile(schoolId, el.dataset.file, el.dataset.total);
    if (result.bad.length || result.fileErrors.length) return;
    const x = newBatch({ label: school_(schoolId).name, file: result.name, schools: [schoolId], rows: result.rows.map(({ n, reg, school, amount: value }) => ({ n, reg, school, amount: value })) });
    closeDialog();
    state.ui.schBatchTab = 'diffs';
    location.hash = `#school/payments/${x.id}`;
    toast('Upload saved. Settle each difference, then post.');
  },
  'sch-diff': (el) => { const x = uploadById(el.dataset.id); diffDialog(x, batchFigures(BOOK, x).lines.find((l) => l.key === el.dataset.key), el.dataset.kind); },
  'sch-diff-save': (el) => {
    const x = uploadById(el.dataset.id);
    const l = batchFigures(BOOK, x).lines.find((y) => y.key === el.dataset.key);
    const { kind } = el.dataset;
    const reason = dlgValue('df-reason');
    const action = { kind, reason, by: ME.username, on: TODAY };
    if (kind === 'match') {
      const id = Number(dlgValue('df-student').slice(2));
      const charge = id ? chargeFor(BOOK, id, x.session, x.term) : null;
      const already = batchFigures(BOOK, x).lines.some((y) => y.key !== l.key && y.student && y.student.id === id && y.state !== 'missing');
      const error = !id || !reason ? 'Choose the student and give a reason.' : !charge || !owedOn(charge) ? 'Nothing is owed for that student this term.' : already ? 'That student already has a row in this file.' : '';
      if (error) { diffDialog(x, l, kind, error, { student: dlgValue('df-student'), reason }); return; }
      action.student = id;
    } else {
      const value = safeKobo(dlgValue('df-amount'));
      if (!(value > 0n) || !reason) { diffDialog(x, l, kind, 'Give an amount above zero and a reason.', { amount: dlgValue('df-amount'), reason }); return; }
      action.amount = value;
    }
    x.actions[l.key] = action;
    changed('Difference settled.');
  },
  'sch-diff-undo': (el) => { delete uploadById(el.dataset.id).actions[el.dataset.key]; render(); },
  'sch-batch-send': (el) => {
    const x = uploadById(el.dataset.id);
    if (batchFigures(BOOK, x).open.length) return;
    x.status = 'waiting';
    changed('Sent for approval. Nothing is posted until it is approved.');
  },
  'sch-batch-drop': (el) => { const x = uploadById(el.dataset.id); askReason('Set the Upload Aside', 'It stays on record and nothing is posted. The school’s file can be taken in again.', 'Set Aside', (reason) => { Object.assign(x, { status: 'rejected', reason }); changed('Upload set aside.', 'info'); }); },
  'sch-batch-reject': (el) => { const x = uploadById(el.dataset.id); askReason('Reject Upload', 'It stays on record with your reason and nothing is posted.', 'Reject', (reason) => { Object.assign(x, { status: 'rejected', reason }); changed('Upload rejected.', 'info'); }); },
  'sch-batch-approve': (el) => {
    const x = uploadById(el.dataset.id);
    const f = batchFigures(BOOK, x);
    confirmIdentity(`Post ${naira(f.applied + f.held)} from ${x.no}. ${naira(f.applied)} pays charges${f.held ? ` and ${naira(f.held)} is held` : ''}.`, 'Approve and Post', () => {
      approveBatch(BOOK, x, ME.username, TODAY);
      changed('Payment Update done: the payments are posted.');
    });
  },
  'sch-batch-reverse': (el) => askReversal(uploadById(el.dataset.id).no, uploadById(el.dataset.id)),
  'sch-batch-undo': (el) => {
    const x = uploadById(el.dataset.id);
    confirmIdentity(`Reverse ${x.no}. The money it posted is taken off the charges again.`, 'Approve Reversal', () => { reverseUpload(BOOK, x, ME.username, TODAY); changed('Upload reversed.'); });
  },
  'sch-batch-keep': (el) => { const x = uploadById(el.dataset.id); askReason('Refuse the Reversal', 'The posting stays as it is.', 'Refuse', () => { x.reversal = null; changed('Reversal refused.', 'info'); }); },
  'sch-late': (el) => lateDialog(chargeById(el.dataset.id)),
  'sch-late-save': (el) => {
    const c = chargeById(el.dataset.id);
    const v = { amount: dlgValue('lp-amount'), date: dlgValue('lp-date'), ref: dlgValue('lp-ref') };
    const value = safeKobo(v.amount);
    const date = dmyToIso(v.date);
    const error = !(value > 0n) || value > owedOn(c) ? `Give an amount above zero and not more than ${naira(owedOn(c))}.` : !date || date > TODAY ? 'Give the date as dd/mm/yyyy, not after today.' : !v.ref ? 'Give the receipt or teller number.' : '';
    if (error) { lateDialog(c, error, v); return; }
    const s = student_(c.student);
    newBatch({ label: `Late payment: ${studentName(s)}`, file: v.ref, later: true, session: c.session, term: c.term, date, schools: [c.school], status: 'waiting', rows: [{ n: 1, reg: s.reg, school: school_(c.school).name, amount: value }] });
    changed('Payment sent for approval.');
  },
});
