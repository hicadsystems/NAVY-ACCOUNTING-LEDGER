/*
 * School: claims. A student is put on claim for a sum; each term's school fee is paid from what is left of it, a
 * school at a time with a voucher, or from a file. A second person approves, and approval posts at once. Never more
 * than what is left.
 */
const claimById_ = (id) => BOOK.school.claims.find((c) => c.id === Number(id));
const deductionById = (id) => BOOK.school.deductions.find((d) => d.id === Number(id));
const CLAIM_STATE = { waiting: ['Waiting for Approval', 'warning'], approved: ['Granted', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'neutral'] };
const DED_STATE = { waiting: ['Waiting for Approval', 'warning'], posted: ['Paid', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'neutral'] };
const claimStatePill = (c) => (c.reversal ? pill('Reversal Waiting', 'warning') : c.status === 'approved' && claimLeft(BOOK, c) === 0n ? pill('Used Up', 'neutral') : pill(...CLAIM_STATE[c.status]));
const dedPill = (d) => (d.reversal ? pill('Reversal Waiting', 'warning') : pill(...DED_STATE[d.status]));
const dedStudents = (d) => d.rows.map((r) => r.student);
const S4_TEXT = 'As the old system has it, a student has one claim, ever. What happens when it is used up, or when the student leaves with some of it unused, is not known.';

const claimExports = () => exportButtons('sch-claim-report', 'sch-claim-excel');
// the old menu's claim jobs: the proposal (who is to be paid for), the reimbursements, and one student's status
function viewSchoolClaims() {
  const waiting = rowsOr(BOOK.school.deductions.filter((d) => d.status === 'waiting' || d.reversal));
  const tabs = [['claims', 'Claim Payment Proposal', rowsOr(BOOK.school.claims.filter((c) => c.status === 'waiting' || c.reversal)).length], ['deductions', 'Claim School Reimbursement', waiting.length], ['status', 'Claim Status']];
  const tab = tabNow('schClaimTab', tabs);
  const actions = tab === 'claims' ? bIf('school.claims', 'add', 'Initiate Claim', 'primary', 'data-act="sch-claim-new"', 'plus') + bIf('school.claims', 'add', 'Claim Upload', 'outline', 'data-act="sch-claims-upload"', 'upload') + claimExports()
    : tab === 'deductions' ? bIf('school.claims', 'add', 'Reimbursement Upload', 'outline', 'data-act="sch-reimb-upload"', 'upload') + bIf('school.claims', 'add', 'Claim School Reimbursement', 'primary', 'data-act="sch-ded-new"', 'plus') : '';
  const body = { claims: claimList, deductions: deductionList, status: claimStatus }[tab]();
  return pageHeader('Claim Processing', 'Students on claim and the school fees paid from their claims', actions) + inTabs('schClaimTab', tabs) + body;
}

// Student Records, the Student on Claim tab
function studentsOnClaim() {
  const school = Number(state.ui.schStSchool || 0);
  const rows = rowsOr(BOOK.school.students)
    .filter((s) => s.status === 'onclaim' && (!school || s.school === school))
    .filter((s) => matches('onclaim', s.reg, studentName(s), parentOf(BOOK, s).name, school_(s.school).name))
    .sort((a, b2) => studentName(a).localeCompare(studentName(b2)))
    .map((s) => ({ id: String(s.id), s, c: claimOfStudent(BOOK, s.id) }));
  return filterRow(schoolFilter('schStSchool'), `<div class="text-sm"><span class="text-muted-foreground">Left of claims</span> <b class="tabular-nums">${naira(sum(rows, (r) => (r.c ? claimLeft(BOOK, r.c) : 0n)))}</b></div>`)
    + toolbar('onclaim', 'Student Number / Name', rows.length, ['student', 'students'])
    + list('onclaim', {
      rows, act: 'sch-student-open', emptyIcon: 'hand-coins', emptyTitle: 'No Student on Claim', emptyText: 'Initiate a claim in Claim Processing.',
      columns: [['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => esc(studentName(r.s))], ['Parent Name', (r) => `<span class="block max-w-[13rem] truncate">${parentCell(r.s)}</span>`], ['Gender', (r) => esc(r.s.gender || 'N/A')], ['Age', (r) => String(ageOf(r.s) || 'N/A'), NUM], ['Class', (r) => esc(gradeName(r.s.cls))], ['School', (r) => esc(school_(r.s.school).name)], ['Claim (₦)', (r) => (r.c ? amount(r.c.amount) : '-'), NUM], ['Left (₦)', (r) => (r.c ? amount(claimLeft(BOOK, r.c)) || '-' : '-'), NUM]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${school_(r.s.school).name} · ${gradeName(r.s.cls)} · ${r.s.reg}`, aside: r.c ? `<span class="text-sm font-semibold tabular-nums">${amount(claimLeft(BOOK, r.c))}</span>` : '' }),
    });
}

function claimList() {
  const school = Number(state.ui.schClSchool || 0);
  const show = state.ui.schClShow || '';
  const rows = rowsOr(BOOK.school.claims)
    .map((c) => ({ id: String(c.id), c, s: student_(c.student) }))
    .filter((r) => (!school || r.s.school === school) && (show === 'all' || ['waiting', 'approved'].includes(r.c.status)) && (show !== 'left' || r.s.status !== 'onclaim'))
    .filter((r) => matches('claims', r.c.no, r.s.reg, studentName(r.s), school_(r.s.school).name))
    .sort((a, b2) => (b2.c.status === 'waiting') - (a.c.status === 'waiting') || studentName(a.s).localeCompare(studentName(b2.s)));
  return filterRow(schoolFilter('schClSchool') + picker('schClShow', [['', 'Waiting and Granted'], ['left', 'No Longer on Claim'], ['all', 'All, with Rejected']], show, 'Show'), `<div class="text-sm"><span class="text-muted-foreground">Left of claims</span> <b class="tabular-nums">${naira(sum(rows, (r) => claimLeft(BOOK, r.c)))}</b></div>`)
    + toolbar('claims', 'Student Number / Name', rows.length, ['claim', 'claims'])
    + list('claims', {
      rows, act: 'sch-claim-open', emptyIcon: 'hand-coins', emptyTitle: 'No Claims', emptyText: 'Initiate a claim, or upload a claim file.',
      columns: [['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => two(studentName(r.s), r.c.no)], ['School Name', (r) => two(school_(r.s.school).name, gradeName(r.s.cls))], ['Amount (₦)', (r) => amount(r.c.amount), NUM], ['Paid (₦)', (r) => (r.c.status === 'approved' ? amount(claimPaidOut(BOOK, r.c)) || '-' : '-'), NUM], ['Left (₦)', (r) => (r.c.status === 'approved' ? amount(claimLeft(BOOK, r.c)) || '-' : '-'), NUM], ['Status', (r) => claimStatePill(r.c)]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${school_(r.s.school).name} · ${r.c.status === 'approved' ? `${naira(claimLeft(BOOK, r.c))} left of ${naira(r.c.amount)}` : naira(r.c.amount)}`, aside: claimStatePill(r.c) }),
    })
    + `<div class="mt-4">${openRule('S4', S4_TEXT)}</div>`;
}

function viewSchoolClaim(id) {
  const c = claimById_(id);
  if (!c || isEmpty()) return pageHeader('Claim') + `<div class="${CARD}">${empty('hand-coins', 'No Such Claim')}</div>`;
  const s = student_(c.student);
  const ids = [c.student];
  const paid = c.status === 'approved' ? claimLines(BOOK, c) : [];
  const used = deductionRows(BOOK, c.id, ['posted', 'waiting']).length > 0;
  const actions = (c.status === 'approved' && !c.reversal && !used && c.doc ? bIf('school.claims', 'add', 'Reverse', 'outline', `data-act="sch-claim-reverse" data-id="${c.id}"`, 'refresh-cw') : '')
    + (c.status === 'approved' ? b('Print Claim Summary', 'blue', `data-act="sch-claim-summary" data-id="${c.student}"`, 'printer') : '');
  const box = c.status === 'waiting' ? waitingBox('school.claims', `${studentName(s)} is to be put on claim for ${naira(c.amount)}`, c, ids, `data-act="sch-claim-approve" data-id="${c.id}"`, `data-act="sch-claim-reject" data-id="${c.id}"`)
    : c.reversal ? waitingBox('school.claims', `A reversal is waiting: ${c.reversal.reason}`, c.reversal, ids, `data-act="sch-claim-undo" data-id="${c.id}"`, `data-act="sch-claim-keep" data-id="${c.id}"`, 'Approve Reversal') : '';
  const doc = c.doc ? BOOK.docs.find((d) => d.id === c.doc) : null;
  return backLink('school/claims', 'Claims')
    + pageHeader(c.no, `${studentName(s)} · ${school_(c.school).name}`, actions)
    + box
    + (c.status === 'waiting' ? `<div class="mb-4">${postingBlock(claimPosting(BOOK, c))}</div>` : '')
    + (['rejected', 'reversed'].includes(c.status) ? `<div class="mb-4">${warnLine(`${CLAIM_STATE[c.status][0]}: ${c.reason}`, 'error')}</div>` : '')
    + `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
      ${panel('The Claim', facts([['Student', { html: studentLink(s) }], ['Registration Number', s.reg], ['School', school_(c.school).name], ['Class', gradeName(c.cls)], ['Session', c.session], ['Term', c.term], ['Claim Amount', naira(c.amount)], ['Why', c.reason], ['Status', { html: claimStatePill(c) }], ['Entered By', signedAt(c.enteredBy, c.enteredOn)], ['Approved By', signedAt(c.approvedBy, c.approvedOn)], ['Document', doc ? { html: `<button type="button" data-act="doc-open" data-id="${doc.id}" class="font-semibold text-secondary underline underline-offset-2">${esc(doc.no)}</button>` } : c.status === 'approved' ? 'Brought in with the opening balances' : '']]))}
      <div class="min-w-0 space-y-4">${panel('Paid From the Claim', `${facts([['Claim Amount', naira(c.amount)], ['Paid to Date', c.status === 'approved' ? naira(claimPaidOut(BOOK, c)) : ''], ['Left', c.status === 'approved' ? naira(claimLeft(BOOK, c)) : '']])}<div class="mt-3">${lineTable({
        columns: [['Voucher', (r) => mono(r.voucher)], ['Term', (r) => esc(r.session ? termLabel(r) : r.term), 'break-words'], ['Amount (₦)', (r) => amount(r.amount), 'num']],
        rows: paid, none: 'Nothing has been paid from the claim yet.', phone: (r) => ({ title: r.voucher, subtitle: r.session ? termLabel(r) : r.term, amounts: [['Amount', amount(r.amount)]] }),
      })}</div>`)}
      ${openRule('S2, F9', 'Approving sets the whole sum aside for the student at once. What makes a student eligible for a claim is nowhere in the old code, so the reason is written in.')}</div></div>`;
}

// ---- putting a student on claim ------------------------------------------------------------------------------
const claimRefusal = (s) => (!s ? 'Choose the student.' : claimOfStudent(BOOK, s.id) ? `${studentName(s)} already has a claim. A student has one claim (S4).` : s.status !== 'active' ? `${studentName(s)} is ${STUDENT_STATUS[s.status][0].toLowerCase()}.` : '');
function schoolClaimForm(studentId = 0, error = '', v = {}) {
  const s = studentId ? student_(studentId) : null;
  const refusal = s ? claimRefusal(s) : '';
  openDialog({
    title: 'Initiate Claim', size: 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('Student Number *', searchSelect('cf-student', 'student', s ? `s:${s.id}` : '', { placeholder: 'Registration number or name', then: 'sch-claim-student' }))}
      ${s ? (refusal ? warnLine(refusal) : facts([['School', school_(s.school).name], ['Level', school_(s.school).type], ['Class', gradeName(s.cls)], ['Parent', parentOf(BOOK, s).name], ['Claim Amount', naira(amountFor(BOOK, 'claim', school_(s.school), TODAY))], ['Term', termLabel(currentTerm(BOOK))]])) : ''}
      ${field('Why the Student Is Eligible *', input('cf-reason', v.reason || ''), { hint: 'The old system records no reason and no rule.' })}
      <p class="text-xs text-muted-foreground">The amount is the claim sum of the school’s level on the date it is entered (S1). Nothing is posted until a second person approves.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="sch-claim-save"', 'check'),
  });
}
function newClaim(s, reason, more = {}) {
  const t = currentTerm(BOOK);
  const n = BOOK.school.claims.length + 1;
  const c = { id: n, no: `SCL-${String(n).padStart(4, '0')}`, student: s.id, school: s.school, cls: s.cls, session: t.session, term: t.term, date: TODAY, amount: amountFor(BOOK, 'claim', school_(s.school), TODAY), usedBefore: 0n, reason, status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', doc: 0, reversal: null, ...more };
  BOOK.school.claims.push(c);
  return c;
}

// ---- claim upload, the old file's columns ----------------------------------------------------------------------
const claimFileRows = (key) => {
  const t = currentTerm(BOOK);
  const free = BOOK.school.students.filter((s) => s.status === 'active' && !claimOfStudent(BOOK, s.id));
  const row = (s) => ({ reg: s.reg, cls: gradeName(s.cls), school: school_(s.school).name, session: t.session, term: t.term });
  if (key === 'good') return ['claims-january.xlsx', [row(free[2]), row(free[9])]];
  const onClaim = student_(BOOK.school.claims.find((c) => c.status === 'approved').student);
  return ['claims-with-mistakes.xlsx', [{ ...row(free[2]), reg: 'SWS-9999' }, row(onClaim), { ...row(free[9]), school: 'NNSS Nowhere' }, { ...row(free[12]), term: '' }, row(free[14]), row(free[14])]];
};
function readSchoolClaimFile(key) {
  const [name, raw] = claimFileRows(key);
  const seen = new Set();
  const rows = raw.map((r, i) => {
    const s = studentByReg(BOOK, r.reg);
    const errors = [];
    if (!s) errors.push('No student has this registration number.');
    else {
      const refusal = claimRefusal(s);
      if (refusal) errors.push(refusal);
      if (school_(s.school).name !== r.school) errors.push(`The student is not at ${r.school}.`);
      else if (gradeName(s.cls) !== r.cls) errors.push(`The student is not in ${r.cls}.`);
    }
    if (!r.session || !TERM_NAMES.includes(r.term)) errors.push('The session and term are needed.');
    if (seen.has(r.reg)) errors.push('The registration number is twice in the file.');
    seen.add(r.reg);
    return { ...r, line: i + 2, s, amount: s ? amountFor(BOOK, 'claim', school_(s.school), TODAY) : 0n, errors };
  });
  return { key, name, rows, bad: rows.filter((r) => r.errors.length) };
}
function claimUpload(result = null) {
  const body = !result
    ? `<p class="text-sm text-muted-foreground">One row for each student, in the columns of the old file: Reg_Number, Class, School, session, term. The amount follows the school’s level.</p>${dropZone('Excel file, sheet Sheet1')}
      ${demoFiles('sch-claims-file', [['good', claimFileRows('good')[0], '2 students'], ['bad', claimFileRows('bad')[0], '6 rows with mistakes']])}
      ${openRule('S13', 'Whether the claim upload is still used is not known.')}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${countOf(result.rows.length, 'row')}</p>
      ${result.bad.length ? warnLine(`${countOf(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : warnLine('No mistakes. Every claim will be sent for approval, or none.', 'success')}
      ${lineTable({
        columns: [['Row', (r) => String(r.line)], ['Student', (r) => two(r.s ? studentName(r.s) : 'Not found', r.reg)], ['School', (r) => two(r.school, r.cls)], ['Claim (₦)', (r) => amount(r.amount) || '-', 'num'], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : pill('Ready', 'success')), 'break-words']],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.line} · ${r.s ? studentName(r.s) : r.reg}`, subtitle: r.errors.length ? r.errors.join(' ') : 'Ready', amounts: [['Claim', amount(r.amount)]] }),
      })}`;
  openDialog({
    title: 'Claim Upload', size: result ? '2xl' : 'md', body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="sch-claims-upload"', 'upload') + (result.bad.length ? '' : b(`Send ${countOf(result.rows.length, 'Claim')} for Approval`, 'primary', `data-act="sch-claims-load" data-file="${result.key}"`, 'check')) : cancel(),
  });
}

// ---- school fees from claims ----------------------------------------------------------------------------------
function deductionList() {
  const rows = rowsOr(BOOK.school.deductions).map((d) => ({ id: String(d.id), d })).filter((r) => matches('deductions', r.d.voucher, deductionName(r.d))).reverse();
  return toolbar('deductions', 'Search voucher or school', rows.length, ['deduction', 'deductions'])
    + list('deductions', {
      rows, act: 'sch-ded-open', emptyIcon: 'hand-coins', emptyTitle: 'No Fees Paid Yet', emptyText: 'Pay a school’s fees from its students’ claims.',
      columns: [['Voucher', (r) => mono(r.d.voucher)], ['For', (r) => two(r.d.kind === 'voucher' ? school_(r.d.school).name : r.d.file, r.d.kind === 'voucher' ? termLabel(r.d) : 'Reimbursement upload')], ['Date', (r) => dmy(r.d.date)], ['Students', (r) => String(r.d.rows.length), NUM], ['Total (₦)', (r) => amount(deductionTotal(r.d)), NUM], ['Status', (r) => dedPill(r.d)]],
      card: (r) => ({ title: r.d.kind === 'voucher' ? school_(r.d.school).name : r.d.file, subtitle: `${r.d.voucher} · ${countOf(r.d.rows.length, 'student')} · ${naira(deductionTotal(r.d))}`, aside: dedPill(r.d) }),
    })
    + `<div class="mt-4">${openRule('S3', 'The old system has “Claim School Reimbursement” (a school and a voucher) and “Reimbursement Upload” (an amount and remark for each student). Both are taken to pay money out from the claim; which way the money really goes is not known.')}</div>`;
}
const rowsTable = (rows, voucher) => lineTable({
  columns: [['Student', (r) => two(studentName(student_(r.student)), student_(r.student).reg)], ['School Fee (₦)', (r) => (r.fee ? amount(r.fee) : '-'), 'num'], [voucher ? 'Paid (₦)' : 'To Pay (₦)', (r) => amount(r.amount) || '-', 'num'], [voucher ? 'Remark' : 'Note', (r) => esc(r.remark || (r.fee && r.amount < r.fee ? 'What was left of the claim' : '-')), 'break-words']],
  rows, none: 'No student.', phone: (r) => ({ title: studentName(student_(r.student)), subtitle: r.remark, amounts: [['School Fee', r.fee ? amount(r.fee) : ''], ['Amount', amount(r.amount) || '-']] }),
  foot: ['Total', amount(sum(rows, (r) => r.fee || 0n)) || '-', amount(sum(rows, (r) => r.amount)) || '-', ''],
});
function deductionDialog(d) {
  const ids = dedStudents(d);
  const box = d.status === 'waiting' ? waitingBox('school.claims', `${naira(deductionTotal(d))} is waiting to be paid from claims`, d, ids, `data-act="sch-ded-approve" data-id="${d.id}"`, `data-act="sch-ded-reject" data-id="${d.id}"`)
    : d.reversal ? waitingBox('school.claims', `A reversal is waiting: ${d.reversal.reason}`, d.reversal, ids, `data-act="sch-ded-undo" data-id="${d.id}"`, `data-act="sch-ded-keep" data-id="${d.id}"`, 'Approve Reversal') : '';
  const doc = d.docs.map((id) => BOOK.docs.find((x) => x.id === id));
  openDialog({
    title: `${d.voucher} · ${d.kind === 'voucher' ? school_(d.school).name : 'Reimbursement Upload'}`, size: 'lg',
    body: `<div class="space-y-3">${box}${facts([['Voucher Number', d.voucher], ['For', d.kind === 'voucher' ? `${school_(d.school).name}, ${termLabel(d)}` : d.file], ['Status', { html: dedPill(d) }], ['Entered By', signedAt(d.enteredBy, d.enteredOn)], ['Approved By', signedAt(d.approvedBy, d.approvedOn)], ['Documents', doc.length ? doc.map((x) => x.no).join(', ') : ''], ['Reason', d.reason || '']])}${rowsTable(d.rows, true)}${d.status === 'waiting' ? postingBlock(deductionPosting(BOOK, d)) : ''}</div>`,
    foot: cancel('Close') + (d.status === 'posted' && !d.reversal ? bIf('school.claims', 'add', 'Reverse', 'outline', `data-act="sch-ded-reverse" data-id="${d.id}"`, 'refresh-cw') : ''),
  });
}
const nextVoucher = () => `SWS-PV-${String(BOOK.school.deductions.length + 1).padStart(4, '0')}`;
const usedVoucher = (v) => BOOK.school.deductions.some((d) => d.voucher.toLowerCase() === v.toLowerCase() && !['rejected', 'reversed'].includes(d.status));
function deductionForm(schoolId = 0, error = '', voucher = '') {
  const t = currentTerm(BOOK);
  const schools = [...new Set(BOOK.school.students.filter((s) => s.status === 'onclaim').map((s) => s.school))].map(school_).sort((a, b2) => a.name.localeCompare(b2.name));
  const plan = schoolId ? deductionPlan(BOOK, schoolId, t.session, t.term) : [];
  const pay = plan.filter((x) => x.amount > 0n);
  openDialog({
    title: 'Claim School Reimbursement', size: schoolId ? '2xl' : 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('School Name *', optionsSelect('dd-school', schools.map((s) => [s.id, s.name]), schoolId || '', '-- Select --', 'data-then="sch-ded-school"'))}${field('Voucher Number *', input('dd-voucher', voucher || nextVoucher()))}</div>
      ${schoolId ? `<p class="text-sm text-muted-foreground">${esc(school_(schoolId).type)} school, ${termLabel(t)}: each student on claim here. Amount is what is left of the claim; To Pay is what is taken from it.</p>
      ${lineTable({
        columns: [['Registration Number', (x) => mono(x.s.reg)], ['Full Name', (x) => esc(studentName(x.s)), 'break-words'], ['Parent Name', (x) => esc(parentOf(BOOK, x.s).name), 'break-words'], ['Sex', (x) => esc((x.s.gender || 'N/A')[0])], ['Age', (x) => String(ageOf(x.s) || 'N/A'), 'num'], ['Class', (x) => esc(gradeName(x.s.cls))], ['Amount (₦)', (x) => amount(x.left) || '-', 'num'], ['School Fee (₦)', (x) => (x.fee === null ? '-' : amount(x.fee)), 'num'], ['To Pay (₦)', (x) => `${amount(x.amount) || '-'}${x.why ? `<span class="block text-xs text-muted-foreground">${esc(x.why)}</span>` : ''}`, 'num']],
        rows: plan, none: 'No student of this school is on claim.',
        phone: (x) => ({ title: studentName(x.s), subtitle: x.why || `${x.s.reg} · ${gradeName(x.s.cls)}`, amounts: [['Amount', amount(x.left)], ['School Fee', x.fee === null ? '' : amount(x.fee)], ['To Pay', amount(x.amount) || '-']] }),
        foot: ['Total', '', '', '', '', '', amount(sum(plan, (x) => x.left)) || '-', amount(sum(plan, (x) => x.fee || 0n)) || '-', amount(sum(pay, (x) => x.amount)) || '-'],
      })}
      ${schoolId && !pay.length ? warnLine('There is nothing to pay for this school this term.') : ''}` : ''}</form>`,
    foot: cancel() + (pay.length ? b('Send for Approval', 'primary', `data-act="sch-ded-save" data-id="${schoolId}"`, 'check') : ''),
  });
}

// ---- the reimbursement upload -----------------------------------------------------------------------------------
const reimbRows = (key) => {
  const on = BOOK.school.claims.filter((c) => c.status === 'approved' && claimFree(BOOK, c) > 0n && student_(c.student).status === 'onclaim');
  const row = (c, value, remark) => { const s = student_(c.student); return { reg: s.reg, cls: gradeName(s.cls), school: school_(s.school).name, amount: value, remark }; };
  if (key === 'good') return ['reimbursements-december.xlsx', [row(on[0], '15000.00', 'Uniforms paid by the parent'), row(on[2], '8500.00', 'Books paid by the parent')]];
  return ['reimbursements-with-mistakes.xlsx', [row(on[0], money.toDecimal(claimFree(BOOK, on[0]) + 100n), 'More than is left'), { ...row(on[2], '5000.00', ''), reg: 'SWS-9999' }, row(on[1], '', 'Blank'), row(on[3], '4000.00', 'Books'), row(on[3], '4000.00', 'Books')]];
};
function readReimbFile(key) {
  const [name, raw] = reimbRows(key);
  const seen = new Set();
  const rows = raw.map((r, i) => {
    const s = studentByReg(BOOK, r.reg);
    const c = s ? claimOfStudent(BOOK, s.id) : null;
    const value = safeKobo(r.amount);
    const errors = [];
    if (!s) errors.push('No student has this registration number.');
    else if (!c || c.status !== 'approved') errors.push('The student has no claim.');
    else if (value > claimFree(BOOK, c)) errors.push(`Only ${naira(claimFree(BOOK, c))} is left of the claim.`);
    if (!(value > 0n)) errors.push('Give an amount above zero.');
    if (seen.has(r.reg)) errors.push('The registration number is twice in the file.');
    seen.add(r.reg);
    return { ...r, line: i + 2, s, c, value: value > 0n ? value : 0n, errors };
  });
  return { key, name, rows, bad: rows.filter((r) => r.errors.length) };
}
function reimbUpload(result = null) {
  const body = !result
    ? `<p class="text-sm text-muted-foreground">One row for each student, in the columns of the old file: Reg_Number, Class, School, Amount, Remark.</p>${dropZone('Excel file, sheet Sheet1')}
      ${demoFiles('sch-reimb-file', [['good', reimbRows('good')[0], '2 students'], ['bad', reimbRows('bad')[0], '5 rows with mistakes']])}${openRule('S3', 'The old page for this upload cannot send its file, so it has never been used as it stands.')}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${countOf(result.rows.length, 'row')}</p>
      ${result.bad.length ? warnLine(`${countOf(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : `${warnLine('No mistakes. All of it will be sent for approval, or none.', 'success')}${field('Voucher Number *', input('rb-voucher', nextVoucher()), { cls: 'max-w-xs' })}<div id="rb-error"></div>`}
      ${lineTable({
        columns: [['Row', (r) => String(r.line)], ['Student', (r) => two(r.s ? studentName(r.s) : 'Not found', r.reg)], ['Amount (₦)', (r) => amount(r.value) || '-', 'num'], ['Remark', (r) => esc(r.remark), 'break-words'], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : pill('Ready', 'success')), 'break-words']],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.line} · ${r.s ? studentName(r.s) : r.reg}`, subtitle: r.errors.length ? r.errors.join(' ') : r.remark, amounts: [['Amount', amount(r.value)]] }),
      })}`;
  openDialog({
    title: 'Reimbursement Upload', size: result ? '2xl' : 'md', body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="sch-reimb-upload"', 'upload') + (result.bad.length ? '' : b('Send for Approval', 'primary', `data-act="sch-reimb-load" data-file="${result.key}"`, 'check')) : cancel(),
  });
}
function newDeduction(more) {
  const t = currentTerm(BOOK);
  const d = { id: BOOK.school.deductions.length + 1, session: t.session, term: t.term, school: 0, file: '', date: TODAY, status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', docs: [], reversal: null, ...more };
  BOOK.school.deductions.push(d);
  return d;
}

// ---- one student's claim status ---------------------------------------------------------------------------------
function claimStatus() {
  const s = state.ui.schStatusOf ? student_(state.ui.schStatusOf) : null;
  const claim = s ? claimOfStudent(BOOK, s.id) : null;
  const paid = claim && claim.status === 'approved' ? claimLines(BOOK, claim) : [];
  return `<div class="${CARD} mb-4 p-3">${field('Student Registration Number', searchSelect('cs-student', 'student', s ? `s:${s.id}` : '', { placeholder: 'Registration number or name', then: 'sch-status-of' }), { cls: 'max-w-md' })}</div>`
    + (!s || isEmpty() ? `<div class="${CARD}">${empty('search', 'Search for a Student', 'Their claim, each fee paid from it and what is left.')}</div>`
      : !claim ? `<div class="${CARD}">${empty('hand-coins', 'No Claim', `No claim has been granted to ${studentName(s)}.`)}</div>`
        : `<div class="mb-3 flex flex-wrap items-center gap-2"><h2 class="min-w-0 flex-1 text-base font-semibold">${studentLink(s)} · ${esc(claim.no)}</h2>${b('Export to PDF', 'blue', `data-act="sch-claim-summary" data-id="${s.id}"`, 'printer')}</div>`
          + tiles([tile('Claim Amount', naira(claim.amount), { icon: 'hand-coins' }), tile('Total Claimed to Date', naira(claimPaidOut(BOOK, claim)), { icon: 'database', tone: 'blue' }), tile('Left', naira(claimLeft(BOOK, claim)), { icon: 'shield-check', tone: 'primary' })], 'grid-cols-3')
          + lineTable({
            columns: [['Date', (r) => dmy(r.date)], ['School', () => esc(school_(s.school).name)], ['Class', () => esc(gradeName(s.cls))], ['Voucher', (r) => mono(r.voucher)], ['Term', (r) => esc(r.session ? termLabel(r) : r.term), 'break-words'], ['Amount (₦)', (r) => amount(r.amount), 'num']],
            rows: paid, none: 'No school fee has been paid from the claim yet.', phone: (r) => ({ title: r.voucher, subtitle: `${dmy(r.date)} · ${r.session ? termLabel(r) : r.term}`, amounts: [['Amount', amount(r.amount)]] }),
          }))
    + `<div class="mt-4">${openRule('S14', 'Whether a list of every student’s claim status should be exported too: the old system has the code for one and no button.')}</div>`;
}

Object.assign(PART_ACT, {
  'sch-claim-open': (el) => { location.hash = `#school/claims/${el.dataset.id}`; },
  'sch-claim-new': (el) => schoolClaimForm(Number(el.dataset.id || 0)),
  'sch-claim-student': (el) => schoolClaimForm(Number(el.value.slice(2)), '', { reason: dlgValue('cf-reason') }),
  'sch-claim-save': () => {
    const id = Number(dlgValue('cf-student').slice(2));
    const reason = dlgValue('cf-reason');
    const s = id ? student_(id) : null;
    const error = claimRefusal(s) || (!reason ? 'Say why the student is eligible.' : '');
    if (error) { schoolClaimForm(id, error, { reason }); return; }
    const c = newClaim(s, reason);
    closeDialog();
    location.hash = `#school/claims/${c.id}`;
    toast('Claim sent for approval. Nothing is posted yet.');
  },
  'sch-claim-approve': (el) => {
    const c = claimById_(el.dataset.id);
    const s = student_(c.student);
    confirmIdentity(`Approve the claim of ${naira(c.amount)} for ${studentName(s)}. It is posted at once and the student goes on claim.`, 'Approve and Post', () => {
      if (claimRefusal(s) && !claimRefusal(s).includes('already has a claim')) { toast(claimRefusal(s), 'error'); return; }
      approveClaim(BOOK, c, ME.username, TODAY);
      changed('Claim approved and posted.');
    });
  },
  'sch-claim-reject': (el) => { const c = claimById_(el.dataset.id); askReason('Reject Claim', 'It stays on record with your reason.', 'Reject', (reason) => { Object.assign(c, { status: 'rejected', reason }); changed('Claim rejected.', 'info'); }); },
  'sch-claim-reverse': (el) => askReversal(claimById_(el.dataset.id).no, claimById_(el.dataset.id)),
  'sch-claim-undo': (el) => { const c = claimById_(el.dataset.id); confirmIdentity(`Reverse ${c.no}. The opposite posting is made and the student comes off claim.`, 'Approve Reversal', () => { reverseClaim(BOOK, c, ME.username, TODAY); changed('Claim reversed.'); }); },
  'sch-claim-keep': (el) => { const c = claimById_(el.dataset.id); askReason('Refuse the Reversal', 'The claim stays as it is.', 'Refuse', () => { c.reversal = null; changed('Reversal refused.', 'info'); }); },
  'sch-claim-report': () => { const t = currentTerm(BOOK); printIt('Claim Payment Report', claimReportData(BOOK, t.session, t.term)); },
  'sch-claim-excel': () => excelNote('Claim Payment Report', ['Reg_Number', 'Surname', 'Sex', 'Age', 'ParentName', 'ClassName', 'Schoolname', 'SchoolType', 'ClaimAmount', 'FeeAmount', 'Period']),
  'sch-claim-summary': (el) => printIt('Claim Summary', claimSummaryData(BOOK, el.dataset.id)),
  'sch-claims-upload': () => claimUpload(),
  'sch-claims-file': (el) => claimUpload(readSchoolClaimFile(el.dataset.file)),
  'sch-claims-load': (el) => {
    const result = readSchoolClaimFile(el.dataset.file);
    if (result.bad.length) return;
    result.rows.forEach((r) => newClaim(r.s, `From ${result.name}`, { session: r.session, term: r.term }));
    changed(`${countOf(result.rows.length, 'claim')} sent for approval.`);
  },
  'sch-ded-open': (el) => deductionDialog(deductionById(el.dataset.id)),
  'sch-ded-new': () => deductionForm(),
  'sch-ded-school': (el) => deductionForm(Number(el.value || 0), '', dlgValue('dd-voucher')),
  'sch-ded-save': (el) => {
    const schoolId = Number(el.dataset.id);
    const voucher = dlgValue('dd-voucher');
    const t = currentTerm(BOOK);
    const error = !voucher ? 'Give the voucher number.' : usedVoucher(voucher) ? 'That voucher number is already used.' : '';
    if (error) { deductionForm(schoolId, error, voucher); return; }
    const rows = deductionPlan(BOOK, schoolId, t.session, t.term).filter((x) => x.amount > 0n).map((x) => ({ claim: x.claim.id, student: x.s.id, fee: x.fee, amount: x.amount, remark: '' }));
    if (!rows.length) return;
    newDeduction({ kind: 'voucher', school: schoolId, voucher, rows });
    changed('Sent for approval. Nothing is posted until it is approved.');
  },
  'sch-ded-approve': (el) => {
    const d = deductionById(el.dataset.id);
    confirmIdentity(`Pay ${naira(deductionTotal(d))} from ${countOf(d.rows.length, 'claim')} on voucher ${d.voucher}. It is posted at once.`, 'Approve and Post', () => {
      if (d.rows.some((r) => r.amount > claimLeft(BOOK, claimById_(r.claim)))) { toast('A claim no longer has that much left. Reject it and prepare it again.', 'error'); return; }
      approveDeduction(BOOK, d, ME.username, TODAY);
      changed('Paid from the claims and posted.');
    });
  },
  'sch-ded-reject': (el) => { const d = deductionById(el.dataset.id); askReason('Reject Deduction', 'It stays on record with your reason.', 'Reject', (reason) => { Object.assign(d, { status: 'rejected', reason }); changed('Rejected.', 'info'); }); },
  'sch-ded-reverse': (el) => askReversal(deductionById(el.dataset.id).voucher, deductionById(el.dataset.id)),
  'sch-ded-undo': (el) => { const d = deductionById(el.dataset.id); confirmIdentity(`Reverse ${d.voucher}. The money goes back to the claims.`, 'Approve Reversal', () => { reverseDeduction(BOOK, d, ME.username, TODAY); changed('Deduction reversed.'); }); },
  'sch-ded-keep': (el) => { const d = deductionById(el.dataset.id); askReason('Refuse the Reversal', 'The deduction stays as it is.', 'Refuse', () => { d.reversal = null; changed('Reversal refused.', 'info'); }); },
  'sch-reimb-upload': () => reimbUpload(),
  'sch-reimb-file': (el) => reimbUpload(readReimbFile(el.dataset.file)),
  'sch-reimb-load': (el) => {
    const result = readReimbFile(el.dataset.file);
    if (result.bad.length) return;
    const voucher = dlgValue('rb-voucher');
    if (!voucher || usedVoucher(voucher)) { dialogError('rb-error', 'Give a voucher number that is not used.'); return; }
    newDeduction({ kind: 'reimbursement', voucher, file: result.name, rows: result.rows.map((r) => ({ claim: r.c.id, student: r.s.id, fee: 0n, amount: r.value, remark: r.remark })) });
    changed('Sent for approval.');
  },
  'sch-status-of': (el) => { state.ui.schStatusOf = Number(el.value.slice(2)); render(); },
});
